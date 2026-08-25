import { describe, expect, it } from "vitest";
import { eligibleMemories, memoryChance, memoryLine, MEMORY_MIN_AGE_MS } from "./memories";
import { createPet } from "./state";
import type { DiagEvent, PetState } from "./types";

const T0 = new Date(2026, 0, 10, 9, 0, 0).getTime();
const NOW = T0 + 10 * 24 * 3_600_000; // ten days on: everything below is "old"
const RECENT = NOW - MEMORY_MIN_AGE_MS / 2; // too fresh to be a memory yet

/** A grown pet with exactly the trail given. */
function adult(diag: DiagEvent[], patch: Partial<PetState> = {}): PetState {
  return { ...createPet("Milo", T0), stage: "adult", form: "scholar", diag, diagTotal: diag.length, ...patch };
}

function kinds(pet: PetState): string[] {
  return eligibleMemories(pet, NOW).map((c) => c.kind);
}

describe("memories", () => {
  it("is empty before adulthood — a memory needs a life behind it", () => {
    const pet = adult([{ t: T0, kind: "cured", note: "plague (medicine)" }], { stage: "teen", form: null });
    expect(eligibleMemories(pet, NOW)).toEqual([]);
    expect(memoryChance(pet)).toBe(0);
  });

  it("remembers a survived illness, but only once it's had time to settle", () => {
    const old = adult([{ t: T0, kind: "cured", note: "dysentery (medicine)" }]);
    expect(kinds(old)).toContain("illness");
    const fresh = adult([{ t: RECENT, kind: "cured", note: "dysentery (medicine)" }]);
    expect(kinds(fresh)).not.toContain("illness");
  });

  it("memoryLine returns null when there is nothing to retell", () => {
    const pet = adult([], { stage: "child", form: null });
    expect(memoryLine(pet, NOW)).toBeNull();
  });
});
