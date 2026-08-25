import { describe, expect, it } from "vitest";
import {
  judgeHigherLower,
  judgeRps,
  resolveFetch,
  rpsAiMove,
  extendHum,
  humMatches,
  spriteWon,
  CUBE_FACES,
} from "./games";

describe("spriteWon", () => {
  it("inverts the player's result in adversarial games, shares it otherwise", () => {
    expect(spriteWon("rps", true)).toBe(false);
    expect(spriteWon("hideseek", false)).toBe(true);
    expect(spriteWon("fetch", true)).toBe(true);
    expect(spriteWon("cubehum", false)).toBe(false);
  });
});

describe("judgeRps", () => {
  it("rock beats scissors", () => {
    expect(judgeRps("rock", "scissors")).toBe("win");
  });
  it("a cheating AI always beats the player", () => {
    expect(judgeRps("rock", rpsAiMove("rock", true))).toBe("lose");
    expect(judgeRps("scissors", rpsAiMove("scissors", true))).toBe("lose");
  });
});

describe("judgeHigherLower", () => {
  it("rewards a correct higher guess", () => {
    expect(judgeHigherLower(3, true, 7)).toBe("win");
  });
  it("punishes a wrong lower guess", () => {
    expect(judgeHigherLower(3, false, 7)).toBe("lose");
  });
});

describe("resolveFetch", () => {
  it("succeeds near the sweet spot", () => {
    expect(resolveFetch(0.6, () => 0).success).toBe(true);
  });
  it("fails at the edges", () => {
    expect(resolveFetch(0.05, () => 0).success).toBe(false);
  });
  it("babies fumble even a perfect throw, ordinarily", () => {
    expect(resolveFetch(0.6, () => 0, "baby").success).toBe(false);
    expect(resolveFetch(0.6, () => 0, "adult").success).toBe(true);
  });
});

describe("The Cube's Hum", () => {
  it("extends the hum by exactly one valid face", () => {
    const seq = extendHum([1, 2], () => 0.5);
    expect(seq).toHaveLength(3);
    expect(seq.slice(0, 2)).toEqual([1, 2]);
    expect(seq[2]).toBeGreaterThanOrEqual(0);
    expect(seq[2]).toBeLessThan(CUBE_FACES);
  });

  it("treats a correct prefix as still-alive but a wrong note as a miss", () => {
    const seq = [0, 3, 1];
    expect(humMatches(seq, [0, 3])).toBe(true);
    expect(humMatches(seq, [0, 2])).toBe(false);
    expect(humMatches(seq, [0, 3, 1, 0])).toBe(false);
  });
});
