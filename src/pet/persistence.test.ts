import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  exportSave,
  importSave,
  loadDiscoveredForms,
  loadFarm,
  retireToFarm,
  saveDiscoveredForms,
  saveFarm,
  wipeFarm,
} from "./persistence";
import { createPet } from "./state";
import type { AdultForm, FarmEntry, PetState } from "./types";

// The test env is plain node — no localStorage. Stub the methods used.
let store: Record<string, string>;

beforeEach(() => {
  store = {};
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => store[k] ?? null,
    setItem: (k: string, v: string) => {
      store[k] = v;
    },
    removeItem: (k: string) => {
      delete store[k];
    },
  };
});

afterEach(() => {
  delete (globalThis as { localStorage?: unknown }).localStorage;
});

const grave: FarmEntry = {
  name: "Sparky",
  form: "dog",
  finalStage: "adult",
  ageMs: 1000,
  hatchedAt: 0,
  retiredAt: 1000,
  passedAway: true,
  cause: "dysentery",
};

describe("persistence", () => {
  it("round-trips discovered forms", () => {
    const forms: AdultForm[] = ["dog", "ghost"];
    saveDiscoveredForms(forms);
    expect(loadDiscoveredForms()).toEqual(forms);
  });

  it("wipeFarm clears the archive but preserves discovered forms", () => {
    saveFarm([grave]);
    wipeFarm(["dog", "carrot"]);
    expect(loadFarm()).toEqual([]);
    expect(loadDiscoveredForms()).toEqual(["dog", "carrot"]);
  });

  it("export/import round-trips the farm and discovered forms onto a fresh device", () => {
    const pet: PetState = { ...createPet("Archibald", 1000), deadAt: 5000, causeOfDeath: "an empty bowl" };
    saveDiscoveredForms(["dog", "carrot"]);
    retireToFarm(pet, 6000);
    const code = exportSave();

    store = {};
    expect(importSave(code)).toBe(true);
    expect(loadFarm()[0].final?.name).toBe("Archibald");
    expect(loadDiscoveredForms().sort()).toEqual(["carrot", "dog"]);
  });

  it("burial carries the full final state into the farm entry", () => {
    const pet: PetState = {
      ...createPet("Archibald", 1000),
      stage: "adult",
      form: "gremlin",
      deadAt: 5000,
      causeOfDeath: "an empty bowl",
      health: 0,
      zeroHealthMs: 7_200_000,
    };
    const farm = retireToFarm(pet, 6000);
    expect(farm[0].final?.zeroHealthMs).toBe(7_200_000);
    expect(farm[0].final?.diag.some((d) => d.kind === "hatched")).toBe(true);
    expect(farm[0].retiredAt).toBe(5000); // dated to the death, not the burial
  });
});
