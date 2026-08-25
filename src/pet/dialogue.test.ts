import { describe, expect, it } from "vitest";
import { describeCondition, isDying, pickLine, speakChance } from "./dialogue";
import type { Category } from "./dialogue";
import { createPet } from "./state";
import type { PetState } from "./types";

const T0 = 1_700_000_000_000;

function petAt(stage: PetState["stage"], form: PetState["form"] = null): PetState {
  return { ...createPet("Milo", T0), stage, form };
}

/** Every line a (state, category) can produce, by sweeping the rng. 97 is
 *  prime and larger than any bank, so every index gets hit. */
function allLines(state: PetState, category: Category): Set<string> {
  const out = new Set<string>();
  for (let i = 0; i < 97; i++) {
    const line = pickLine(state, category, () => i / 97);
    if (line !== null) out.add(line);
  }
  return out;
}

it("always speaks for important feedback", () => {
  expect(speakChance(petAt("teen"), "sick")).toBe(1);
  expect(speakChance(petAt("teen"), "win")).toBe(1);
  expect(speakChance(petAt("adult", "ghost"), "call")).toBe(1);
});

it("young stages never fall through to the grown-up voice on common categories", () => {
  // A formless adult resolves straight to the GENERAL bank.
  const general = petAt("adult");
  const stages: PetState["stage"][] = ["baby", "child", "teen"];
  const categories: Category[] = ["pat", "pat_enough", "win", "lose", "annoyed", "medicine", "feed"];
  for (const stage of stages) {
    for (const cat of categories) {
      const own = allLines(petAt(stage), cat);
      expect(own.size, `${stage}/${cat} has no lines of its own`).toBeGreaterThan(0);
      expect(own, `${stage}/${cat} fell through to the GENERAL bank`).not.toEqual(allLines(general, cat));
    }
  }
});

it("describeCondition names the illness, and it outranks an empty bowl", () => {
  const p: PetState = { ...petAt("child"), sick: true, illness: "plague", energy: 0 };
  expect(describeCondition(p, T0)).toContain("the plague");
});

it("dying dialogue triggers on low health or an active doom clock, but never after death", () => {
  expect(isDying({ ...petAt("adult"), health: 10 })).toBe(true);
  expect(isDying({ ...petAt("adult"), health: 50, zeroHealthMs: 1 })).toBe(true);
  expect(isDying({ ...petAt("adult"), health: 50 })).toBe(false);
  expect(isDying({ ...petAt("adult"), health: 0, deadAt: T0 })).toBe(false);
});

it("pickLine falls back to the general bank for uncovered categories", () => {
  expect(pickLine(petAt("adult", "ghost"), "clean", () => 0)).toBeTruthy();
});
