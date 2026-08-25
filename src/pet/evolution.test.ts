import { describe, expect, it } from "vitest";
import { determineAdultForm } from "./evolution";
import { emptyHidden } from "./types";
import type { HiddenStats } from "./types";

function hidden(overrides: Partial<HiddenStats>): HiddenStats {
  return { ...emptyHidden(), ...overrides };
}

describe("determineAdultForm", () => {
  // A fixed rng of 0 pins tie-breaks to the top scorer *and* skips the 1%
  // cosmic override, so these upbringing tests stay deterministic.
  const NO_LUCK = () => 0;

  it("defaults to the office creature from a blank slate", () => {
    expect(determineAdultForm(emptyHidden(), 100, NO_LUCK)).toBe("office");
  });

  it("produces a dog from lots of fetch and good care", () => {
    const h = hidden({
      gamePlays: { ...emptyHidden().gamePlays, fetch: 10 },
      careMistakes: 0,
    });
    expect(determineAdultForm(h, 90, NO_LUCK)).toBe("dog");
  });

  it("produces a blob from heavy cake consumption", () => {
    const h = hidden({ cakeEaten: 12, careMistakes: 3 });
    expect(determineAdultForm(h, 70, NO_LUCK)).toBe("blob");
  });

  it("produces a gremlin from sustained care mistakes and no discipline", () => {
    const h = hidden({ careMistakes: 8, discipline: 0 });
    expect(determineAdultForm(h, 50, NO_LUCK)).toBe("gremlin");
  });

  it("produces a scholar from high discipline and no cake", () => {
    const h = hidden({
      discipline: 80,
      cakeEaten: 0,
      gamePlays: { ...emptyHidden().gamePlays, higherlower: 8 },
    });
    expect(determineAdultForm(h, 90, NO_LUCK)).toBe("scholar");
  });

  it("produces the secret ghost from dominant night care", () => {
    const h = hidden({ nightCare: 12 });
    expect(determineAdultForm(h, 80, NO_LUCK)).toBe("ghost");
  });

  it("produces the secret humming cube from a devoted, calm cube diet + its game", () => {
    const h = hidden({
      cubeEaten: 10,
      careMistakes: 0,
      gamePlays: { ...emptyHidden().gamePlays, cubehum: 8 },
    });
    expect(determineAdultForm(h, 90, NO_LUCK)).toBe("humcube");
  });

  it("produces the secret carrot from a perfectly pure carrot diet", () => {
    const h = hidden({ carrotEaten: 6, mealsEaten: 6 });
    expect(determineAdultForm(h, 90, NO_LUCK)).toBe("carrot");
  });

  it("hands any non-gremlin a 1% cosmic upset, no matter how it was raised", () => {
    expect(determineAdultForm(emptyHidden(), 100, () => 0.995)).toBe("cosmos");
    const h = hidden({ careMistakes: 8, discipline: 0 });
    expect(determineAdultForm(h, 50, () => 0.999)).toBe("gremlin");
  });

  it("name overrides: Poppy is always the dog, Connor is always the mole", () => {
    expect(determineAdultForm(emptyHidden(), 100, () => 0.999, " poppy ")).toBe("dog");
    expect(determineAdultForm(emptyHidden(), 100, () => 0.999, "CONNOR")).toBe("mole");
    expect(determineAdultForm(emptyHidden(), 100, NO_LUCK, "Connors")).not.toBe("mole");
  });
});
