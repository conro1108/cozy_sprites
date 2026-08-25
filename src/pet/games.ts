// Mini-game logic. Kept pure and rng-injectable; the UI owns presentation.

import type { GameId, Stage } from "./types";

// --- Who won, from the sprite's side of the table ----------------------------
// Every game reports the *player's* result (`won`), but the sprite's feelings —
// happiness credit, its reaction line, the happy bounce — key off *its* outcome.
// Stances: fetch is played WITH the sprite and higher/lower and the cube's hum
// are the two of you vs. the roll/the cube, so its result is the shared one.
// RPS and hide-and-seek are played AGAINST it, so its result is the inverse.
// (Would You Rather has no result at all; callers pass won=false.)

const AGAINST_THE_SPRITE: ReadonlySet<GameId> = new Set(["rps", "hideseek"]);

export function spriteWon(game: GameId, playerWon: boolean): boolean {
  return AGAINST_THE_SPRITE.has(game) ? !playerWon : playerWon;
}

/** Display names, shared by the Play menu's tiles and the history diary so a
 *  game is called the same thing wherever it's named. */
export const GAME_NAMES: Record<GameId, string> = {
  higherlower: "Higher / Lower",
  fetch: "Fetch",
  rps: "Rock Paper Scissors",
  hideseek: "Hide & Seek",
  wouldyou: "Would You Rather",
  cubehum: "The Cube's Hum",
};

export type RpsMove = "rock" | "paper" | "scissors";
export type Outcome = "win" | "lose" | "tie";

/** A finished mini-game's overall result. Every game but RPS is strictly
 *  win/lose; RPS's best-of-N can end with neither side taking the majority,
 *  which reads as a match tie rather than a coin-flip winner. */
export type MatchResult = boolean | "tie";

const BEATS: Record<RpsMove, RpsMove> = {
  rock: "scissors",
  paper: "rock",
  scissors: "paper",
};

export function judgeRps(player: RpsMove, ai: RpsMove): Outcome {
  if (player === ai) return "tie";
  return BEATS[player] === ai ? "win" : "lose";
}

/** A fair AI move, or a cheating one that always beats the player (Gremlin). */
export function rpsAiMove(
  player: RpsMove,
  cheat: boolean,
  rng: () => number = Math.random,
): RpsMove {
  if (cheat) {
    // Pick the move that beats the player.
    return (Object.keys(BEATS) as RpsMove[]).find((m) => BEATS[m] === player)!;
  }
  const moves: RpsMove[] = ["rock", "paper", "scissors"];
  return moves[Math.floor(rng() * moves.length)];
}

// --- Higher or Lower --------------------------------------------------------
export function rollCard(rng: () => number = Math.random): number {
  return 1 + Math.floor(rng() * 9); // 1..9
}

export function judgeHigherLower(
  prev: number,
  guessHigher: boolean,
  next: number,
): Outcome {
  if (next === prev) return "tie"; // push, re-draw in UI
  const wentHigher = next > prev;
  return wentHigher === guessHigher ? "win" : "lose";
}

// --- Fetch ------------------------------------------------------------------
/**
 * How the fetch plays out on screen. Each variant has its own animation in the
 * scene and its own set of lines, so the words always match what you just saw.
 */
export type FetchVariant =
  | "return" // trots the ball back
  | "epic" // a heroic mid-air catch
  | "wrongway" // sprints off in the wrong direction
  | "overfence" // the ball sails over the fence, gone
  | "sock" // comes back with… a sock
  | "stick" // comes back with a stick. A good stick.
  | "whichway" // loses track of the ball entirely. Which way did it go??
  | "distracted" // never even commits to the chase
  | "cube"; // returns holding the cube. You threw a ball.

export interface FetchResult {
  success: boolean;
  variant: FetchVariant;
  /** Null roughly 30% of the time regardless of variant — every outcome has
   *  lines available (see FETCH_LINES), but always speaking would mean the
   *  same handful of quips on repeat every session. Letting the animation
   *  carry it alone sometimes keeps it from feeling scripted. */
  line: string | null;
}

// How often a fetch result stays silent even though it has lines available.
const FETCH_SILENCE_CHANCE = 0.3;

/** Pick a line, or nothing — see FetchResult.line. (>1-chance rather than
 *  <chance so the tests' rng:()=>0 stays on the "has a line" path, matching
 *  the rest of this file's convention.) */
function maybeLine(pool: string[], rng: () => number): string | null {
  if (rng() > 1 - FETCH_SILENCE_CHANCE) return null;
  return pick(pool, rng);
}

/** Where the throw meter's forgiving zone sits, and how forgiving it is.
 *  `center` is its midpoint (0..1 along the track); `span` is the distance
 *  from center at which throw quality decays to zero — bigger span = wider,
 *  easier zone. Rolled fresh each throw so no two feel the same. */
export interface FetchSpot {
  center: number;
  span: number;
}

// The old fixed behavior, kept as the default so callers (and tests) that
// don't pass a spot get exactly the previous scoring: a zone centered at 0.6.
export const DEFAULT_FETCH_SPOT: FetchSpot = { center: 0.6, span: 0.5 };

// The visible green band reaches this fraction of `span` on each side of
// center — and that's exactly the adult success radius, so what you see is
// what's judged.
const SUCCESS_HALF_PER_SPAN = 0.55;

// The original fixed green band spanned 30% of the track (half-width 0.15).
// Rolled widths scale off this so the zone is never much wider than it used to
// be, only equal-to or narrower.
const BASE_HALF_WIDTH = 0.15;

/** Half-width of the *visible* green band for a given span: the adult success
 *  band is center ± this, so "stop in the green" is an honest promise. */
export function fetchSuccessHalfWidth(span: number): number {
  return SUCCESS_HALF_PER_SPAN * span;
}

/** Roll a fresh sweet spot. Difficulty (how wide the green is) and position
 *  (where it sits) both vary, so some throws are gimmes and some are tight.
 *  Width ranges 0.5x–1.15x of the original fixed band. */
export function rollFetchSpot(rng: () => number = Math.random): FetchSpot {
  const hw = BASE_HALF_WIDTH * (0.5 + rng() * 0.65); // 0.5x .. 1.15x
  const span = hw / SUCCESS_HALF_PER_SPAN; // invert so the band == what we judge
  // Keep the whole green band on the track (center stays hw away from each end).
  const center = hw + rng() * (1 - 2 * hw);
  return { center, span };
}

// Young pets are simply worse at fetch — a baby mostly gets distracted, a
// child fumbles a lot, and a teen can't be bothered to fully commit.
const STAGE_FUMBLE: Record<Stage, number> = {
  egg: 1, // never reachable (Play is gated), but total fumble if it were
  baby: 0.6, // a baby cannot fetch. It can only participate.
  child: 0.2,
  teen: 0.05,
  adult: 0,
};

/** power 0..1 (how close to the sweet spot the throw meter stopped). */
export function resolveFetch(
  power: number,
  rng: () => number = Math.random,
  stage: Stage = "adult",
  spot: FetchSpot = DEFAULT_FETCH_SPOT,
): FetchResult {
  // Very rarely the ball simply… isn't what comes back — independent of
  // throw quality, so even a perfect throw can get this surprise. Kept well
  // below sock's worst-case rate (P(miss) × sock's 8% share of the fail
  // pool) so it reads as the rarest thing fetch can produce, not just the
  // rarest miss. (rng>0.985 rather than <0.015 so the tests' rng:()=>0
  // stays on the ordinary path.)
  if (rng() > 0.985) {
    return { success: true, variant: "cube", line: maybeLine(FETCH_LINES.cube, rng) };
  }
  // Distance from the (possibly-moved) sweet spot; edges fumble. Youth fumbles
  // more. A wider span forgives more, so the same throw can pass an easy zone
  // and miss a tight one. (Default spot reproduces the old center-0.6 scoring.)
  // Babies can't reliably fetch, but they should land one occasionally rather
  // than fumbling every single throw — a small flat chance of success cuts
  // through the fumble penalty regardless of how good the throw was. (>0.88
  // rather than <0.12 so the tests' rng:()=>0 stays on the ordinary path.)
  const babyLucky = stage === "baby" && rng() > 0.88;
  const quality = 1 - Math.abs(power - spot.center) / spot.span - STAGE_FUMBLE[stage];
  if (quality > 0.45 || babyLucky) {
    const variant: FetchVariant = quality > 0.45 && rng() < 0.22 ? "epic" : "return";
    return { success: true, variant, line: maybeLine(FETCH_LINES[variant], rng) };
  }
  const variant = pickFail(rng());
  return { success: false, variant, line: maybeLine(FETCH_LINES[variant], rng) };
}

// Weighted fail pool, in three tiers: the ordinary misses (wrongway,
// whichway, distracted) carry the game; overfence and stick are a rung
// rarer; sock is the rarest miss. (The cube is rarer still — see its own
// flat, quality-independent roll above.)
const FAIL_WEIGHTS: [FetchVariant, number][] = [
  ["wrongway", 0.22],
  ["whichway", 0.22],
  ["distracted", 0.22],
  ["overfence", 0.13],
  ["stick", 0.13],
  ["sock", 0.08],
];

function pickFail(roll: number): FetchVariant {
  let acc = 0;
  for (const [variant, w] of FAIL_WEIGHTS) {
    acc += w;
    if (roll < acc) return variant;
  }
  return FAIL_WEIGHTS[FAIL_WEIGHTS.length - 1][0];
}

// Every variant has lines to draw from (see maybeLine for how often they
// actually get used) — but only lines that are a genuine reaction, never
// ones that just narrate the action the scene already played out ("lay down
// halfway", "watched it sail over the fence").
const FETCH_LINES: Record<FetchVariant, string[]> = {
  return: [
    "Retrieved it. Flawless.",
    "Got it!",
    "Perfect return.",
    "Delivered. Slightly damp. You're welcome.",
  ],
  epic: [
    "Caught it on the first bounce. Legend.",
    "Snatched it out of the air. Unreal.",
    "It never stood a chance.",
  ],
  wrongway: [
    "Went the wrong way. Fully committed.",
    "That direction felt right at the time.",
  ],
  overfence: [
    "The ball has emigrated.",
    "It's the neighbor's ball now.",
    "Physics happened. Not my fault.",
  ],
  sock: [
    "Returned with one damp sock. Whose?",
    "A sock. Bold substitution. No regrets.",
  ],
  stick: [
    "Found a stick. The ball is dead to me.",
    "Behold: stick.",
    "The ball was unavailable. The stick volunteered.",
  ],
  whichway: [
    "Which way did it go??",
    "It vanished. Genuinely gone.",
    "I looked away for one second.",
    "The grass ate it. I checked everywhere.",
  ],
  distracted: [
    "Found a beetle instead. The beetle is furious.",
    "A smell called. I had to take it.",
    "The ball can wait. This cannot.",
  ],
  cube: [
    "This is not the ball. It is better. It is the cube.",
    "The cube wished to be fetched. Who am I to argue.",
  ],
};

// --- Hide and Seek ----------------------------------------------------------
export const HIDE_SPOTS = ["behind the stump", "in the flowers", "behind the fence", "under the mushroom"] as const;
export type HideSpot = (typeof HIDE_SPOTS)[number];

export function pickHideSpot(rng: () => number = Math.random): HideSpot {
  return HIDE_SPOTS[Math.floor(rng() * HIDE_SPOTS.length)];
}

const HIDE_FOUND_LINES = [
  "You found me. Unsettling.",
  "How?! I was so quiet.",
  "Fine. Found. This changes nothing.",
  "I let you win. Remember that.",
  "Impossible. I was one with the scenery.",
  "Noted: you can be relied upon to find things.",
  "Okay, that was genuinely impressive. Forget I said that.",
];

const HIDE_LOST_LINES: ((spot: HideSpot) => string)[] = [
  (s) => `I was ${s}. The whole time.`,
  (s) => `I was ${s}. I could hear you guessing.`,
  (s) => `Wrong. I was ${s}. Try to act less surprised.`,
  (s) => `I was ${s}, breathing extremely quietly.`,
  (s) => `You checked everywhere except ${s}. Astonishing.`,
  (s) => `I was ${s}. I nearly fell asleep waiting.`,
  (s) => `I was ${s}. The mushroom saw everything.`,
];

// --- The Cube's Hum ---------------------------------------------------------
// A memory game (Simon-style). The cube hums a growing sequence of its four
// faces; you hum it back. Match all the way to the target length to win.
// "You cannot out-hum the cube. No one can." — you, occasionally, can.
export const CUBE_FACES = 4;
// You can hum forever — it only ends when you miss. Clearing this many rounds is
// the point where the cube is *impressed* (a "win" verdict); the reward itself
// keeps climbing past it (see cubeHumCredit).
export const CUBE_HUM_TARGET = 4;

/** Grow the hum by one more face. The cube never repeats itself the easy way. */
export function extendHum(seq: number[], rng: () => number = Math.random): number[] {
  return [...seq, Math.floor(rng() * CUBE_FACES)];
}

/** Play credit (happiness hearts) earned for reaching `rounds` cleared hums.
 *  Endless game: the farther you get, the more it's worth. Zero rounds still
 *  pays a small "thanks for trying" bump; a long run nearly fills the meter. */
export function cubeHumCredit(rounds: number): number {
  const gain = 0.4 + Math.max(0, rounds) * 0.35;
  return Math.min(3, gain);
}

/** Did the player's taps reproduce the hum exactly (so far)? Prefix input is
 *  "not wrong yet"; only a mismatched face or a completed full-length hum
 *  resolves the round — see cubeHum() in menus.ts. */
export function humMatches(seq: number[], input: number[]): boolean {
  if (input.length > seq.length) return false;
  return input.every((f, i) => f === seq[i]);
}

const CUBE_HUM_WIN = [
  "You hummed it back. The cube is pleased. The cube is rarely pleased.",
  "Correct. The angles align.",
  "You heard it. Most don't.",
  "The hum lives in you now. Sorry.",
  "Perfect recall. The cube keeps its own notes on you.",
];

const CUBE_HUM_LOSE = [
  "Close. The cube forgives. The cube also remembers.",
  "A wrong note. It hums on regardless.",
  "Not quite. The seventh face is not for you yet.",
  "You lost the thread. The cube did not.",
  "The hum went somewhere you couldn't follow. It's fine. It's fine.",
];

export function cubeHumLine(won: boolean, rng: () => number = Math.random): string {
  return pick(won ? CUBE_HUM_WIN : CUBE_HUM_LOSE, rng);
}

/** How often the reveal earns the withering classic. Rare, for comedy. */
export const HIDE_AMATEUR_CHANCE = 0.08;

/** The post-reveal remark. "Amateur." is saved for rare occasions. */
export function hideSeekLine(
  found: boolean,
  spot: HideSpot,
  rng: () => number = Math.random,
): string {
  if (found) return pick(HIDE_FOUND_LINES, rng);
  if (rng() < HIDE_AMATEUR_CHANCE) return `I was ${spot}. Amateur.`;
  return pick(HIDE_LOST_LINES, rng)(spot);
}

// --- Would You Rather -------------------------------------------------------
import { WOULD_YOU, type WouldYou } from "./data/would-you";
export type { WouldYou } from "./data/would-you";

export function randomWouldYou(rng: () => number = Math.random): WouldYou {
  return pick(WOULD_YOU, rng);
}

function pick<T>(arr: readonly T[], rng: () => number): T {
  return arr[Math.floor(rng() * arr.length)];
}
