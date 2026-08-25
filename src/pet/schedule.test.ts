import { describe, expect, it } from "vitest";
import { createPet, applyElapsedDecay, ADULT_LIFESPAN_MS } from "./state";
import { predictNotifications } from "./schedule";
import type { PetState } from "./types";

const HOUR = 3_600_000;

/** Local wall-clock on a fixed summer Monday (no DST); isNight() reads local hours. */
function at(hour: number, minute = 0): number {
  return new Date(2026, 5, 15, hour, minute).getTime();
}
const T0 = at(10);

function adult(now: number, over: Partial<PetState> = {}): PetState {
  return { ...createPet("Milo", now), stage: "adult", form: "dog", stageStartedAt: now, ...over };
}

describe("predictNotifications", () => {
  it("schedules 'getting hungry' when energy will fall to one heart", () => {
    const pet = adult(T0, { energy: 3 });
    const hungry = predictNotifications(pet, T0).filter((n) => n.body === "Milo is getting hungry.");
    expect(hungry).toHaveLength(1);
    expect(hungry[0].kind).toBe("care");
    expect(hungry[0].t).toBeGreaterThan(T0 + 1.5 * HOUR);
    expect(hungry[0].t).toBeLessThan(T0 + 2 * HOUR);
    expect(applyElapsedDecay(pet, hungry[0].t).energy).toBeLessThanOrEqual(1);
  });

  it("schedules the bedtime nudge at nightfall while the lantern is lit", () => {
    const pet = adult(at(18), { energy: 4, lightsOn: true });
    const bed = predictNotifications(pet, at(18)).filter((n) => n.body === "Milo is sleepy — lights out?");
    expect(bed.length).toBeGreaterThanOrEqual(1);
    expect(bed[0].t).toBeGreaterThan(at(19, 55));
    expect(bed[0].t).toBeLessThanOrEqual(at(20, 1));
  });

  it("schedules 'ready for the farm' as the retirement clock tops out", () => {
    const pet = adult(T0, {
      energy: 4,
      happiness: 4,
      health: 90,
      adultLifeMs: ADULT_LIFESPAN_MS - 10 * 60_000,
    });
    const ready = predictNotifications(pet, T0).filter((n) => n.body === "Milo is ready for the farm.");
    expect(ready).toHaveLength(1);
    expect(ready[0].t).toBeGreaterThan(T0);
  });

  it("returns nothing for a pet that is already gone", () => {
    expect(predictNotifications(adult(T0, { deadAt: T0 }), T0)).toEqual([]);
    expect(predictNotifications(adult(T0, { departedAt: T0 }), T0)).toEqual([]);
  });
});
