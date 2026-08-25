import { describe, expect, it } from "vitest";
import {
  ADULT_LIFESPAN_MS,
  AUTO_LEAVE_EXTRA_MS,
  DEATH_AFTER_ZERO_HEALTH_MS,
  MAX_HEARTS,
  PAT_SATIATION,
  TAP_ANNOY_THRESHOLD,
  TIMING,
  applyElapsedDecay,
  applyGameResult,
  createPet,
  discipline,
  feed,
  giveMedicine,
  pat,
  retirementPhase,
  stepEvents,
  tap,
} from "./state";
import type { PetState } from "./types";

const HOUR = 3_600_000;

/** Local wall-clock time on a fixed summer Monday (no DST transitions in
 *  June). isNight() runs on local hours, so every fixture is built this way —
 *  hour 30 rolls into the next day, which the Date constructor handles. */
function at(hour: number, minute = 0): number {
  return new Date(2026, 5, 15, hour, minute).getTime();
}

/** Mid-morning: deep in the day window, hours from either boundary. */
const T0 = at(10);

/** Advance a pet to a given stage for tests that need past-egg behavior. */
function asStage(pet: PetState, stage: PetState["stage"]): PetState {
  return { ...pet, stage, stageStartedAt: pet.lastUpdated };
}

describe("applyElapsedDecay", () => {
  it("decays energy over time once hatched", () => {
    const pet = asStage(createPet("Milo", T0), "child");
    const later = applyElapsedDecay(pet, T0 + 30 * 60_000);
    expect(later.energy).toBeLessThan(pet.energy);
  });

  it("clamps stats at zero after a long absence", () => {
    const pet = asStage(createPet("Milo", T0), "child");
    const later = applyElapsedDecay(pet, T0 + 5 * 24 * HOUR);
    expect(later.energy).toBe(0);
    expect(later.happiness).toBe(0);
    expect(later.deadAt).not.toBeNull();
  });
});

describe("starvation grace window", () => {
  const emptyBowl = () =>
    asStage({ ...createPet("Milo", T0), energy: 0, happiness: 4, health: 80 }, "adult");

  it("an hour at zero energy is not yet neglect", () => {
    const later = applyElapsedDecay(emptyBowl(), T0 + 1 * HOUR);
    expect(later.health).toBe(80);
    expect(later.hidden.careMistakes).toBe(0);
  });

  it("three hours at zero energy drains health and racks mistakes", () => {
    const later = applyElapsedDecay(emptyBowl(), T0 + 3 * HOUR);
    expect(later.health).toBeLessThan(60);
    expect(later.health).toBeGreaterThan(50);
    expect(later.hidden.careMistakes).toBeGreaterThanOrEqual(2.5);
    expect(later.hidden.careMistakes).toBeLessThanOrEqual(3.5);
  });
});

describe("night", () => {
  /** Tucked in properly at 10pm: fed, content, clean, well. */
  function tuckedIn(): PetState {
    return asStage(
      { ...createPet("Milo", at(22)), energy: 4, happiness: 4, health: 80, lightsOn: false, asleep: true },
      "adult",
    );
  }

  it("relights the lantern and wakes the pet on its own at dawn", () => {
    const later = applyElapsedDecay(tuckedIn(), at(32, 5)); // 8:05am next day
    expect(later.lightsOn).toBe(true);
    expect(later.asleep).toBe(false);
  });

  it("charges one care mistake — and some health — for a lights-on all-nighter", () => {
    const litAllNight = asStage(
      { ...createPet("Milo", at(19, 50)), energy: 4, happiness: 4, health: 100 },
      "adult",
    );
    const later = applyElapsedDecay(litAllNight, at(32, 10));
    expect(later.hidden.careMistakes).toBe(1);
    expect(later.health).toBeLessThan(92);
    expect(later.health).toBeGreaterThan(80);
  });
});

describe("stage advancement", () => {
  it("hatches egg → baby after the egg timer", () => {
    const later = applyElapsedDecay(createPet("Milo", T0), T0 + 61_000);
    expect(later.stage).toBe("baby");
  });

  it("assigns an adult form on crossing the teen boundary", () => {
    const teen = { ...asStage(createPet("Milo", T0), "teen"), stageElapsedMs: TIMING.teen - 1_000 };
    const later = applyElapsedDecay(teen, T0 + 2_000);
    expect(later.stage).toBe("adult");
    expect(later.form).not.toBeNull();
  });

  it("freezes stage progress while the pet sleeps", () => {
    const nightStart = at(22);
    const asleepChild = asStage({ ...createPet("Milo", nightStart), lightsOn: false, asleep: true }, "child");
    const later = applyElapsedDecay(asleepChild, nightStart + 90_000);
    expect(later.asleep).toBe(true);
    expect(later.stageElapsedMs).toBe(0);
  });
});

describe("feed", () => {
  it("restores energy, clamped to max", () => {
    const pet = asStage({ ...createPet("Milo", T0), energy: 1 }, "child");
    expect(feed(pet, "burger", T0).state.energy).toBe(3);
  });

  it("refuses a proper meal when already full", () => {
    const pet = asStage({ ...createPet("Milo", T0), energy: MAX_HEARTS }, "child");
    const { state, note } = feed(pet, "burger", T0);
    expect(note).toBe("full");
    expect(state.energy).toBe(MAX_HEARTS);
  });

  it("still accepts a treat when full", () => {
    const pet = asStage(createPet("Milo", T0), "child");
    const { note, state } = feed(pet, "cake", T0);
    expect(note).not.toBe("full");
    expect(state.hidden.cakeEaten).toBe(1);
  });

  it("dysentery blocks feeding outright — medicine first", () => {
    const runs = asStage({ ...createPet("Milo", T0), energy: 1, sick: true, illness: "dysentery" as const }, "adult");
    const { state, note } = feed(runs, "burger", T0);
    expect(note).toBe("toosick");
    expect(state.energy).toBe(1);
  });
});

describe("giveMedicine", () => {
  it("cures a sick pet", () => {
    const pet = asStage({ ...createPet("Milo", T0), sick: true, illness: "sniffles" as const }, "child");
    const { state, note } = giveMedicine(pet, T0);
    expect(state.sick).toBe(false);
    expect(state.illness).toBeNull();
    expect(note).toBe("cured");
  });

  it("is a care mistake when the pet is not sick", () => {
    const { note, state } = giveMedicine(asStage(createPet("Milo", T0), "child"), T0);
    expect(note).toBe("notneeded");
    expect(state.hidden.careMistakes).toBe(1);
  });
});

describe("death", () => {
  function doomed(t = T0): PetState {
    return asStage({ ...createPet("Milo", t), health: 0, energy: 0, happiness: 0 }, "child");
  }

  it("dies after sustained daytime at zero health, not immediately", () => {
    expect(applyElapsedDecay(doomed(), T0 + 30_000).deadAt).toBeNull();
    const later = applyElapsedDecay(doomed(), T0 + DEATH_AFTER_ZERO_HEALTH_MS + 60_000);
    expect(later.deadAt).not.toBeNull();
    expect(later.causeOfDeath).toBeTruthy();
  });

  it("never dies overnight — the doom clock waits for dawn", () => {
    const bedtimeDoom = doomed(at(21));
    expect(applyElapsedDecay(bedtimeDoom, at(31, 30)).deadAt).toBeNull(); // 7:30am
    expect(applyElapsedDecay(bedtimeDoom, at(35)).deadAt).not.toBeNull(); // 11am
  });

  it("dead pets no longer decay or act", () => {
    const dead = { ...doomed(), deadAt: T0, causeOfDeath: "dysentery" };
    const later = applyElapsedDecay(dead, T0 + 60 * 60_000);
    expect(later.stage).toBe("child");
    expect(feed(later, "burger", T0 + 61 * 60_000).note).toBe("cant");
    expect(stepEvents(later, 60_000, () => 0).events).toEqual([]);
  });
});

describe("retirement", () => {
  const adult = (t = T0) =>
    asStage({ ...createPet("Old Sport", t), energy: 4, happiness: 4, health: 100 }, "adult");

  it("phases: none → restless → ready as adult life accrues", () => {
    expect(retirementPhase(adult())).toBe("none");
    expect(retirementPhase({ ...adult(), adultLifeMs: ADULT_LIFESPAN_MS * 0.75 })).toBe("restless");
    expect(retirementPhase({ ...adult(), adultLifeMs: ADULT_LIFESPAN_MS })).toBe("ready");
  });

  it("a ready adult kept waiting long enough departs at dawn", () => {
    const waiting = {
      ...adult(at(22)),
      lightsOn: false,
      asleep: true,
      adultLifeMs: ADULT_LIFESPAN_MS + AUTO_LEAVE_EXTRA_MS,
    };
    const morning = applyElapsedDecay(waiting, at(32, 5));
    expect(morning.departedAt).not.toBeNull();
    expect(feed(morning, "burger", at(33)).note).toBe("cant");
    expect(stepEvents(morning, 60_000, () => 0).events).toEqual([]);
  });
});

describe("discipline", () => {
  it("rewards correct discipline of a fake call", () => {
    const pet = asStage({ ...createPet("Milo", T0), wantsAttention: true, fakeCall: true }, "teen");
    const { state, note } = discipline(pet, T0);
    expect(note).toBe("correct");
    expect(state.hidden.discipline).toBeGreaterThan(0);
    expect(state.wantsAttention).toBe(false);
  });

  it("penalises disciplining a genuine need", () => {
    const pet = asStage(
      { ...createPet("Milo", T0), energy: 0.5, wantsAttention: true, fakeCall: false, attentionWant: "snack" as const },
      "teen",
    );
    const { state, note } = discipline(pet, T0);
    expect(note).toBe("incorrect");
    expect(state.hidden.careMistakes).toBe(1);
  });
});

describe("tap", () => {
  it("reacts to the first poke, then ignores the next few", () => {
    const first = tap(asStage(createPet("Milo", T0), "child"), T0);
    expect(first.reaction).toBe("react");
    expect(tap(first.state, T0 + 100).reaction).toBe("ignore");
  });

  it("becomes annoyed after rapid taps", () => {
    let pet = asStage(createPet("Milo", T0), "child");
    let reaction = "";
    for (let i = 0; i < TAP_ANNOY_THRESHOLD; i++) {
      const r = tap(pet, T0 + i * 100);
      pet = r.state;
      reaction = r.reaction;
    }
    expect(reaction).toBe("annoyed");
  });
});

describe("pat", () => {
  it("a plain pat lifts happiness; a genuine pat call is answered", () => {
    const r = pat({ ...asStage(createPet("Milo", T0), "child"), happiness: 1 }, T0);
    expect(r.reaction).toBe("enjoyed");
    expect(r.state.happiness).toBeGreaterThan(1);
    const calling = asStage(
      { ...createPet("Milo", T0), wantsAttention: true, fakeCall: false, attentionWant: "pat" as const },
      "child",
    );
    expect(pat(calling, T0).reaction).toBe("answered");
    expect(pat(calling, T0).state.wantsAttention).toBe(false);
  });

  it("past satiation a pat stops paying — but never subtracts", () => {
    let pet: PetState = { ...asStage(createPet("Milo", T0), "child"), happiness: 1 };
    let last = pat(pet, T0);
    pet = last.state;
    for (let i = 1; i <= PAT_SATIATION; i++) {
      last = pat(pet, T0 + i * 100);
      pet = last.state;
    }
    expect(last.reaction).toBe("enough");
    const extra = pat(pet, pet.lastUpdated);
    expect(extra.reaction).toBe("enough");
    expect(extra.state.happiness).toBe(pet.happiness);
  });
});

describe("attention wants", () => {
  it("feeding satisfies a genuine snack call", () => {
    const pet = asStage(
      { ...createPet("Milo", T0), energy: 0.5, wantsAttention: true, fakeCall: false, attentionWant: "snack" as const },
      "child",
    );
    const { state, call } = feed(pet, "burger", T0);
    expect(call).toBe("satisfied");
    expect(state.wantsAttention).toBe(false);
  });

  it("a finished game satisfies a genuinely bored play call", () => {
    const pet = asStage(
      { ...createPet("Milo", T0), happiness: 0.5, wantsAttention: true, fakeCall: false, attentionWant: "play" as const },
      "child",
    );
    const { state, call } = applyGameResult(pet, "fetch", true, T0);
    expect(call).toBe("satisfied");
    expect(state.wantsAttention).toBe(false);
  });
});

describe("stepEvents", () => {
  it("spawns a poop when rng is favourable", () => {
    const { state, events } = stepEvents(asStage(createPet("Milo", T0), "baby"), 60_000, () => 0);
    expect(events).toContain("poop");
    expect(state.poops).toBe(1);
  });

  it("produces no events during the egg stage", () => {
    expect(stepEvents(createPet("Milo", T0), 60_000, () => 0).events).toEqual([]);
  });

  it("asleep is quiet time — no messes, plots, or demands", () => {
    const pet = {
      ...asStage(createPet("Milo", new Date(2026, 5, 16, 0).getTime()), "child"),
      lightsOn: false,
      asleep: true,
    };
    expect(stepEvents(pet, 1 * HOUR, () => 0).events).toEqual([]);
  });

  it("a long absence is replayed in slices — several messes, not one", () => {
    const pet = asStage(createPet("Milo", at(18)), "child");
    const { state, events } = stepEvents(pet, 8 * HOUR, () => 0);
    expect(state.poops).toBe(8);
    expect(events.filter((e) => e === "poop")).toHaveLength(8);
  });

  it("rolls no events across a night spent asleep, even after the dawn relight", () => {
    // applyElapsedDecay relights the lantern at dawn, so the state handed to
    // stepEvents claims the pet is awake; the night must still be judged as slept.
    const bedtime = at(22);
    const morning = at(32);
    const pet: PetState = { ...asStage(createPet("Milo", bedtime), "adult"), lightsOn: false, asleep: true };
    const decayed = applyElapsedDecay(pet, morning);
    expect(decayed.lightsOn).toBe(true);
    const { state, events } = stepEvents(decayed, morning - bedtime, () => 0, false);
    expect(events).toEqual([]);
    expect(state.poops).toBe(0);
    expect(state.hidden.careMistakes).toBe(0);
  });
});

describe("doom clock", () => {
  it("wipes once the pet is properly recovered", () => {
    const pet: PetState = { ...asStage(createPet("Milo", T0), "adult"), health: 60, zeroHealthMs: 1.5 * HOUR };
    expect(applyElapsedDecay(pet, T0 + 60_000).zeroHealthMs).toBe(0);
  });

  it("still kills after a full unbroken span at zero health", () => {
    const pet: PetState = { ...asStage(createPet("Milo", T0), "adult"), health: 0, energy: 0, happiness: 0 };
    expect(applyElapsedDecay(pet, T0 + DEATH_AFTER_ZERO_HEALTH_MS + 60_000).deadAt).not.toBeNull();
  });
});
