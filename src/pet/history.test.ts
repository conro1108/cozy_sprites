import { describe, expect, it } from "vitest";
import { buildHistory } from "./history";
import { createPet } from "./state";
import type { DiagEvent, PetState } from "./types";

const T0 = new Date(2026, 0, 10, 9, 0, 0).getTime();
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** A pet whose whole recorded trail is exactly the events given. */
function withDiag(diag: DiagEvent[]): PetState {
  return { ...createPet("Milo", T0), diag, diagTotal: diag.length };
}

describe("buildHistory", () => {
  it("renders events in plain language rather than raw notes", () => {
    const pet = withDiag([
      { t: T0, kind: "fed", note: "cake" },
      { t: T0 + 1, kind: "played", note: "fetch win" },
      { t: T0 + 2, kind: "sick", note: "plague" },
      { t: T0 + 3, kind: "cleaned", note: "2 swept" },
    ]);
    const out = buildHistory(pet, {}, T0).flatMap((d) => d.rows.map((r) => r.text));
    expect(out).toContain("Fed a Cake");
    expect(out).toContain("Played Fetch — you won");
    expect(out).toContain("Came down with the plague");
    expect(out).toContain("Cleaned up 2 messes");
    expect(out.join("\n")).not.toContain("fetch win");
  });

  it("orders newest first and groups by day", () => {
    const pet = withDiag([
      { t: T0 - DAY, kind: "hatched" },
      { t: T0 - 2 * HOUR, kind: "zoomies" },
      { t: T0, kind: "poop" },
    ]);
    const days = buildHistory(pet, {}, T0);
    expect(days.map((d) => d.label)).toEqual(["Today", "Yesterday"]);
    expect(days[0].rows.map((r) => r.text)).toEqual(["Made a mess", "Got the zoomies"]);
    expect(days[1].rows.map((r) => r.text)).toEqual(["Hatched"]);
  });
});
