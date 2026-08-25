// The habitat: a cozy garden clearing drawn to a low-res buffer and scaled up
// crisply (CSS image-rendering: pixelated). Runs its own rAF animation loop and
// a small "act" system for scripted moments (cleaning, fetch, hide & seek,
// rock-paper-scissors, death), plus an ambient layer: the creature wanders the
// clearing, pauses at props, idles with per-personality motion, and now and
// then does a rare celebratory flourish.
//
// The buffer height adapts to the container's aspect ratio so the scene fills
// the stage right up to the HUD and nav — no letterbox bars.
//
// RENDERING RULE: never draw the creature (or any 16×16 sprite art) through
// ctx.scale()/ctx.rotate() with non-integer factors. At this buffer size that
// resamples the art off the pixel grid — eyes come out unequal, 1px outlines
// double or vanish, rotation shears stray pixels. All creature deformation
// (squash, tilt, flip) must go through drawSpriteQuantized, which keeps every
// blit integer-aligned. See its docblock before touching any of this.

import { CELL, buildCreatureFrames, type SpriteFrame } from "./sprites";
import type { Mood } from "./sprites";
import type { AdultForm, SkyPhase } from "../pet/types";
import { iconCanvas } from "./icons";
import type { IconName } from "./icons";
import { HIDE_SPOTS, type FetchVariant, type HideSpot } from "../pet/games";
import {
  SCENE_W,
  hillHeightAt,
  isNightSky,
  SEASON_GROUND,
  DIRT,
  FALL_DIRT,
  NIGHT_GROUND,
  DARK_GROUND,
  WINTER_NIGHT_GROUND,
  WINTER_DARK_GROUND,
  type Season,
  type FlowerKind,
} from "./environment";
import {
  drawFence,
  drawStump,
  drawLantern,
  drawSky,
  drawRain,
  drawSnow,
  drawMushroom,
  drawFlower,
  drawPoopPool,
  drawBroom,
  drawSweepDust,
  drawBall,
  drawSock,
  drawStick,
  drawQuestionMark,
  drawSparkle,
  drawTinyHeart,
  drawNote,
  drawZ,
  drawMolehill,
  spriteTopFraction,
  spriteBottomFraction,
} from "./scenery";

export { SCENE_W } from "./environment";


const GRASS_DEPTH = 42; // grass below the horizon (floor sits this far up)
const CREATURE_X = 56; // resting center

// Fetch timing: the throw+chase+return always takes FETCH_DURATION; variants
// that come home holding something other than the ball get FETCH_HOLD_MS
// tacked on at the end as a beat to actually look at it before the verdict.
const FETCH_DURATION = 2500;
const FETCH_HOLD_MS = 1000;
const FETCH_HOLD_VARIANTS: ReadonlySet<FetchVariant> = new Set(["sock", "stick", "cube"]);

// Rock-paper-scissors reveal geometry (see drawRps).
const RPS_ICON_SZ = 20;
const RPS_PLAYER_X = 14;
const RPS_ICON_Y = 26;


export interface SceneView {
  key: string; // creature key
  mood: Mood;
  poops: number;
  /** The sky overhead. Dusk paints as day + a sunset, dawn as night + a
   *  sunrise — see isNightSky, which is what the meadow's palette keys off. */
  sky: SkyPhase;
  asleep: boolean;
  lightsOn: boolean;
  /** Teen "audition" leaning — tints the sprite with an adult-hint accent. */
  variant?: AdultForm | null;
  /** A discipline-worthy fake call: the pet is visibly throwing a tantrum. */
  tantrum?: boolean;
  /** A rare, brief burst of energy: the pet dashes around the clearing. */
  zoomies?: boolean;
  /** 0..1 — how energetic the creature is. Old-timers rest more, walk slower. */
  activity?: number;
  /** Dysentery, or a bad-diet mess still on the floor: the messes render as
   *  wet diarrhea pools, not tidy coils. */
  runny?: boolean;
  /** Today's weather (see ui/weather.ts). Cosmetic only: an overcast day sky
   *  and falling rain/snow. Absent or "clear" draws the meadow as ever. */
  weather?: "clear" | "rain" | "snow";
  /** The season (see ui/season.ts). Cosmetic only: redresses the ground
   *  palette and the flower patch. Absent reads as summer — the meadow as it
   *  always was. */
  season?: Season;
}

type Pulse = "none" | "happy" | "shake" | "evolve" | "eat" | "nudge" | "love";

interface Act {
  type: "clean" | "fetch" | "hide" | "reveal" | "rps" | "death" | "poop";
  start: number;
  duration: number;
  data: Record<string, unknown>;
  onDone?: () => void;
  finished: boolean;
}

// --- Ambient wander ----------------------------------------------------------
// The clearing is a ground *plane*, not a line: every wander target has a depth
// (dy) as well as a sideways offset, and everything that stands on the grass —
// props, poops, the creature — is depth-sorted and drawn back-to-front. That's
// what lets the sprite duck behind the stump or wade *into* the flowers.
type WanderPhase =
  | "dwell"
  | "walk"
  | "zoom" // the zoomies: a fast, giddy dash from spot to spot
  | "interact"
  | "yawn"
  | "rest"
  | "sitdown" // hopping up onto the stump, mushy settle
  | "sit" // perched on the stump, breathing
  | "situp"; // hopping back down
interface WanderTarget {
  dx: number; // offset from CREATURE_X
  dy: number; // depth offset from the resting line (- = toward the hills)
  prop: string | null; // a prop to react to on arrival
}
// Where the creature likes to potter off to. Props get a little reaction, and
// their dy values are tuned against the props' sort anchors (behind the
// mushroom, tucked behind the stump, in among the front flowers).
const WANDER_TARGETS: WanderTarget[] = [
  { dx: 22, dy: 4, prop: "mushroom" },
  { dx: 8, dy: 18, prop: "flowers" },
  { dx: -22, dy: -4, prop: "lantern" },
  { dx: -36, dy: 0, prop: "stump" },
  { dx: -14, dy: 12, prop: null },
  { dx: 16, dy: -6, prop: null },
  { dx: 30, dy: 16, prop: null },
  { dx: 0, dy: 0, prop: null },
];
const WALK_SPEED = 16; // px / second
const ZOOM_SPEED = 110; // px / second — the zoomies, a proper blur
const FLOURISH_DUR = 1.7; // seconds
const EVOLVE_DUR = 1.4; // seconds — the shared age-up transformation

// The stump doubles as a seat. Perching lifts the sprite so its *real* feet
// rest on the sawn top (which sits just above the floor line at the stump's x).
// The lift is derived per-sprite in seatBob() from each body's empty bottom
// rows — a fixed constant floated the shorter bodies above the wood.
const STUMP_SEAT_DX = 15 - CREATURE_X; // stump center, relative to rest
const STUMP_SEAT_TOP_DY = 3; // sawn cut, floor-relative (mirrors drawStump)

/** The plop: a deep squash on contact, a small rebound past true, settle.
 *  q runs 0..1 over the plop; ≥1 means it's over. */
function plopSquash(q: number): { sx: number; sy: number } {
  if (q >= 1 || q < 0) return { sx: 1, sy: 1 };
  const dip = Math.sin(Math.min(q / 0.5, 1) * Math.PI) * 0.24;
  const over = q > 0.5 ? Math.sin(((q - 0.5) / 0.5) * Math.PI) * 0.07 : 0;
  return { sx: 1 + dip * 0.8 - over * 0.5, sy: 1 - dip + over };
}

/** Periodic quirk window: returns progress 0..1 while inside the window that
 *  opens for `dur` seconds every `period` seconds (phase-shifted), else -1. */
function quirk(t: number, period: number, dur: number, offset = 0): number {
  const c = (t + offset) % period;
  return c < dur ? c / dur : -1;
}

// Standing still should read as a quiet breathe, not constant rocking — every
// per-form idle motion gets damped by this before it hits the canvas.
const IDLE_WIGGLE_SCALE = 0.5;

// Idle song cadence. Randomized per-firing rather than a fixed metronome, so
// it never settles into a beat the player can predict.
const SONG_PERIOD_MIN = 32; // seconds, shortest gap between idle songs
const SONG_PERIOD_MAX = 58; // seconds, longest gap
const SONG_DUR = 2.8; // how long the notes drift up

function randomSongInterval(): number {
  return SONG_PERIOD_MIN + Math.random() * (SONG_PERIOD_MAX - SONG_PERIOD_MIN);
}

/** The trot: the bounce every creature uses when it's actually going
 *  somewhere — shared so carried objects can ride the same rhythm. */
export function trotBob(t: number): number {
  return -Math.abs(Math.sin(t * 9)) * 2.6;
}

/** A depth-sortable drawable: `y` is where it meets the ground. */
interface Layer {
  y: number;
  draw: () => void;
}

export class Scene {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private view: SceneView = {
    key: "egg",
    mood: "neutral",
    poops: 0,
    sky: "day",
    asleep: false,
    lightsOn: true,
  };
  private creatureCanvas: HTMLCanvasElement;
  private frames: Record<SpriteFrame, HTMLCanvasElement>;
  private creatureCacheKey = "";
  private mirrorCache = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>();

  private altFrame = false; // per-frame: use the alt pose (dog's tail, flipped)
  private forceGlance: -1 | 0 | 1 = 0; // per-frame: a quirk overrides the gaze
  private extraAlpha = 1; // per-frame: ghost flicker translucency
  private spinFlip: 1 | -1 = 1; // per-frame: flourish twirl shows the mirrored side
  private patSquintUntil = 0; // eyes held shut until this time (a savoured pat)
  private crackEyeUntil = 0; // one eye held open until this time (poked mid-sleep)
  private settleStart = -Infinity; // last time it stopped moving → plop squish
  private raf = 0;
  private t0 = performance.now();
  private pulse: Pulse = "none";
  private pulseStart = 0;
  private act: Act | null = null;
  private hidden = false; // creature is off hiding (hide & seek)
  private peekSpot: string | null = null; // imperfect hide: head pokes out here
  private peekTopFrac = 0; // sprite-canvas fraction above the first opaque row
  private curDx = 0; // creature's current x offset (for bubble anchoring)
  private curDy = 0; // creature's current depth offset (for sorting/anchoring)
  private facing: 1 | -1 = 1; // 1 = facing right; mirrors the sprite when -1
  private prevPosDx = 0; // last positional dx, to derive facing from movement

  // Adaptive sizing.
  private sh = 132; // scene buffer height
  private floorY = 90; // horizon within the buffer
  private ro: ResizeObserver | null = null;

  // Ambient wander state.
  private wanderPhase: WanderPhase = "dwell";
  private wanderX = 0;
  private wanderY = 0; // depth position on the ground plane
  private wanderTargetX = 0;
  private wanderTargetY = 0;
  private wanderUntil = 0;
  private wanderProp: string | null = null;
  private phaseStart = 0; // when the current yawn/rest began (for easing)
  private lastFrame = 0;
  // True for the duration of a stage-controls minigame overlay (fetch's aim
  // phase, rps, cube hum, …) — walks the creature back to center and holds it
  // there instead of wandering off, so choice prompts don't play out behind
  // an empty corner of the clearing. The per-form idle bob keeps running,
  // same as any other "dwell".
  private gameHold = false;

  // Where each mess landed on the ground plane (index-matched to view.poops).
  // yOffset is relative to floorY, not an absolute canvas y — the scene's
  // aspect (and so floorY) can change after a resize/rotation, and a stored
  // absolute y would then float free of the horizon (see drawPoop callers).
  private poopSpots: { x: number; yOffset: number }[] = [];

  // Flourish (rare easter-egg animation).
  private flourishStart = -Infinity;

  // Age-up: a shared evolve burst that plays over every stage boundary.
  private evolveStart = -Infinity;
  // White-silhouette cache for the evolve flash, keyed by source frame so a
  // rebuilt sprite drops its stale whitened copy for free.
  private whiteCache = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>();

  // Fraction of the sprite grid empty *below* its lowest opaque row — the seat
  // lift reads this so each body's feet land on the wood (see seatBob). Cached
  // on sprite swap, like creatureCacheKey; scanning pixels every frame is silly.
  private seatBottomFrac = 0;

  // When the pet last fell asleep — eases the settle-down and times the Zzz.
  private sleepStart = -Infinity;
  // …and when it last woke. Only the mole cares: it has to climb back out of
  // its burrow, and without this it would pop out of the ground instantly.
  private wakeStart = -Infinity;

  // Idle singing: music notes float up like the Zzz, and a callback fires the
  // sound once as the window opens. nextSongAt is a scene-clock deadline,
  // rerolled to a fresh random interval every time it fires.
  private singHandler: (() => void) | null = null;
  private nextSongAt = -1; // -1 = not yet scheduled (set on first update())
  private songWindowStart = -Infinity;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d")!;
    this.ctx.imageSmoothingEnabled = false;
    this.resize();
    this.frames = buildCreatureFrames("egg", "neutral");
    this.creatureCanvas = this.frames.base;
    // Keep the buffer aspect matched to the element so nothing letterboxes.
    if (typeof ResizeObserver !== "undefined") {
      this.ro = new ResizeObserver(() => this.resize());
      this.ro.observe(canvas);
    }
  }

  /** Match the buffer height to the element's aspect ratio (fills the stage). */
  private resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const ratio = rect.width > 0 ? rect.height / rect.width : 132 / SCENE_W;
    this.sh = Math.max(124, Math.min(240, Math.round(SCENE_W * ratio)));
    this.floorY = this.sh - GRASS_DEPTH;
    this.canvas.width = SCENE_W;
    this.canvas.height = this.sh;
    this.ctx.imageSmoothingEnabled = false;
  }

  update(view: SceneView): void {
    if (view.asleep && !this.view.asleep) {
      // The mole walks back to center before settling (see updateWander),
      // which stamps sleepStart itself on arrival; stamping it here too
      // would start the settle/burrow animation early, before it's home.
      if (view.key !== "mole" || (this.wanderX === 0 && this.wanderY === 0)) {
        this.sleepStart = performance.now();
      }
    }
    if (!view.asleep && this.view.asleep) this.wakeStart = performance.now();
    this.view = view;
    const cacheKey = `${view.key}:${view.mood}:${view.variant ?? ""}`;
    if (cacheKey !== this.creatureCacheKey) {
      this.frames = buildCreatureFrames(view.key, view.mood, view.variant);
      this.creatureCanvas = this.frames.base;
      this.creatureCacheKey = cacheKey;
      this.seatBottomFrac = spriteBottomFraction(this.creatureCanvas);
    }
  }

  triggerPulse(p: Pulse): void {
    this.pulse = p;
    this.pulseStart = performance.now();
  }

  /** A brief, contented eye-close — the pet savouring a good pat. Shown instead
   *  of narrating it. Refreshing it (rubbing) keeps the eyes shut until you stop. */
  patSquint(): void {
    if (this.busy() || this.hidden) return;
    this.patSquintUntil = performance.now() + 750;
  }

  /** Poked while asleep: one eye cracks open for a moment, unimpressed. */
  crackEye(): void {
    if (this.hidden) return;
    this.crackEyeUntil = performance.now() + 900;
  }

  /** Register the sound to play when the pet strikes up an idle song. Kept as
   *  a callback so the render layer never has to import the audio module. */
  onIdleSong(handler: () => void): void {
    this.singHandler = handler;
  }

  /** A rare celebratory flourish (main fires this roughly once an hour). */
  triggerFlourish(): void {
    if (this.busy() || this.hidden) return;
    // Skip while asleep, still an egg, or mid-tantrum — the tantrum animation
    // takes priority in ambientMotion, so a flourish would just be lost.
    if (this.view.asleep || this.view.key === "egg" || this.view.tantrum) return;
    this.flourishStart = performance.now();
    // Break off any wander so the flourish plays from where it stands.
    this.wanderPhase = "dwell";
    this.wanderUntil = performance.now() + FLOURISH_DUR * 1000 + 400;
  }

  private flourishing(): boolean {
    return (performance.now() - this.flourishStart) / 1000 < FLOURISH_DUR;
  }

  /** The age-up: anticipation, a white-silhouette flash that hides the sprite
   *  swap, a sparkle burst, and a settle. main fires this on every stage
   *  boundary; safe to call mid-wander or mid-perch — it takes over the body. */
  triggerEvolve(): void {
    if (this.hidden) return;
    this.evolveStart = performance.now();
    // Drop any wander/perch and hold it centered-in-place through the transform.
    this.wanderPhase = "dwell";
    this.wanderUntil = performance.now() + EVOLVE_DUR * 1000 + 400;
  }

  private evolving(): boolean {
    return (performance.now() - this.evolveStart) / 1000 < EVOLVE_DUR;
  }

  /** 0..1 over the evolve. */
  private evolveP(): number {
    return Math.min(1, (performance.now() - this.evolveStart) / (EVOLVE_DUR * 1000));
  }

  // --- Acts ------------------------------------------------------------------
  private startAct(
    type: Act["type"],
    duration: number,
    data: Record<string, unknown> = {},
    onDone?: () => void,
  ): void {
    // Acts take the stage: reset the wander so choreography starts from center.
    this.wanderPhase = "dwell";
    this.wanderX = 0;
    this.wanderY = 0;
    this.wanderTargetX = 0;
    this.wanderTargetY = 0;
    this.wanderUntil = performance.now() + 1500;
    this.flourishStart = -Infinity;
    this.act = { type, start: performance.now(), duration, data, onDone, finished: false };
  }

  /** Broom tours the floor, sweeping up each mess in turn (sparkles in its
   *  wake). Snapshots the mess positions *now* — this runs before state zeroes
   *  the poop count, so poopSpots still holds where everything landed. */
  playClean(onDone?: () => void): void {
    const spots = this.poopSpots
      .slice(0, 4)
      .map((s) => ({ x: s.x, yOffset: s.yOffset }))
      .sort((a, b) => a.x - b.x); // sweep left → right
    // Longer floors take longer: a beat of lead-in plus time per mess.
    const dur = spots.length > 0 ? 500 + spots.length * 450 : 900;
    const dx = this.wanderX;
    const dy = this.wanderY;
    this.startAct("clean", dur, { spots, cleanedAt: spots.map(() => -1), dx, dy }, onDone);
    // The broom sweeps the floor; the pet just watches from where it stands —
    // don't let startAct snap it to center (mirrors playPoop).
    this.wanderX = dx;
    this.wanderY = dy;
    this.wanderTargetX = dx;
    this.wanderTargetY = dy;
  }

  /** Ball arcs out (power 0..1); the variant decides how it (doesn't) come back. */
  playFetch(power: number, variant: FetchVariant, onDone?: () => void): void {
    // Throws go either way — except over-the-fence, which needs the fence (right).
    const dir = variant === "overfence" ? 1 : Math.random() < 0.5 ? 1 : -1;
    const dist = (18 + power * 34) * dir;
    const arc = 18 + Math.random() * 16; // randomized throw height
    const lateral = (Math.random() - 0.5) * 10; // slight sideways curve
    // Coming home with the wrong thing in its mouth is the whole joke — give
    // it a beat longer to actually land before the verdict cuts in.
    const duration = FETCH_HOLD_VARIANTS.has(variant) ? FETCH_DURATION + FETCH_HOLD_MS : FETCH_DURATION;
    this.startAct("fetch", duration, { dist, variant, arc, lateral }, onDone);
  }

  /** Nature calls: squat, tremble, produce. The mess lands where it stands. */
  playPoop(onDone?: () => void): void {
    if (this.busy() || this.hidden || this.view.asleep || this.view.key === "egg") {
      onDone?.();
      return;
    }
    const dx = this.wanderX;
    const dy = this.wanderY;
    this.startAct("poop", 1100, { dx, dy }, onDone);
    // Poop where it stands — don't let startAct snap it back to center.
    this.wanderX = dx;
    this.wanderY = dy;
    this.wanderTargetX = dx;
    this.wanderTargetY = dy;
  }

  /** Poof — the creature vanishes to go hide. Stays hidden until reveal.
   *  Pass `peekAt` (a hide spot) for an imperfect hide: the top of its head
   *  stays visible there the whole time. A gift to the seeker. */
  playHide(peekAt: string | null = null, onDone?: () => void): void {
    this.peekSpot = peekAt;
    if (peekAt) this.peekTopFrac = spriteTopFraction(this.creatureCanvas);
    this.startAct("hide", 500, {}, () => {
      this.hidden = true;
      onDone?.();
    });
  }

  /** Creature pops out from the actual hiding spot, then returns to center. */
  playReveal(spot: string, onDone?: () => void): void {
    this.hidden = false;
    this.peekSpot = null;
    const pos = this.hideSpotPos(spot);
    // Depth offset of the spot relative to the resting line, so the pop-out
    // happens *at* the spot's depth and the trot home walks back forward.
    const dy = pos.y - this.floorY - 9;
    this.startAct("reveal", 1400, { x: pos.x, dy }, onDone);
  }

  /**
   * Fists pump the countdown, both moves reveal, then the outcome plays out:
   * the winning move slides over and flattens the loser (ties bounce apart).
   * `outcome` is from the player's side: "win" = player's move wins.
   */
  playRps(
    player: IconName,
    pet: IconName,
    outcome: "win" | "lose" | "tie",
    onDone?: () => void,
  ): void {
    this.startAct("rps", 3200, { player, pet, outcome }, onDone);
  }

  /** The pet lies down, fades, and a little spirit floats up. */
  playDeath(onDone?: () => void): void {
    this.startAct("death", 3000, {}, onDone);
  }

  /** True while a scripted act is running (main can defer input). */
  busy(): boolean {
    return this.act !== null && !this.act.finished;
  }

  /** Toggle the minigame hold — call with true when a stage-controls game
   *  overlay opens, false when it closes. Doesn't affect acts (fetch's
   *  throw, rps's reveal, hide/seek…), which already choreograph their own
   *  position. */
  setGameHold(active: boolean): void {
    this.gameHold = active;
  }

  /** Where a hide-and-seek reveal pops out, in scene coords (floor-relative).
   *  Depths sit just behind each spot's prop sort anchor, so "behind the
   *  fence" genuinely pops out *behind* the fence. `peek` is where the crown
   *  of an imperfectly hidden head sits — just clear of that spot's cover
   *  (the stump's sawn top, the fence rail, the mushroom cap, the blooms). */
  private hideSpotPos(spot: string): { x: number; y: number; peek: number } {
    const f = this.floorY;
    const spots: Record<string, { x: number; y: number; peek: number }> = {
      "behind the stump": { x: 16, y: f + 10, peek: f - 7 },
      "in the flowers": { x: 68, y: f + 26, peek: f + 14 },
      "behind the fence": { x: 98, y: f + 2, peek: f - 13 },
      "under the mushroom": { x: 82, y: f + 14, peek: f - 1 },
    };
    return spots[spot] ?? { x: CREATURE_X, y: f + 10, peek: f - 7 };
  }

  /**
   * CSS-pixel position (relative to the canvas element) of the point just
   * above the creature's head — where speech bubbles should point.
   */
  creatureAnchor(): { x: number; y: number } {
    const cw = CELL * 3 * this.depthScale(this.curDy);
    const sx = CREATURE_X + this.curDx;
    // Just above the sprite's head, wherever it currently roams on the plane.
    const sy = this.floorY + this.curDy + 16 - cw;
    return this.toScreen(sx, sy);
  }

  /** CSS-pixel bounding box (relative to the canvas element) the creature
   *  currently occupies, padded a little for forgiving touch — lets a pat or
   *  poke gesture be gated to the pet itself instead of the whole stage. */
  creatureBounds(): { x: number; y: number; width: number; height: number } {
    const pad = 10; // scene px of slack around the sprite, each side
    const cw = CELL * 3 * this.depthScale(this.curDy);
    const cx = CREATURE_X + this.curDx;
    const topY = this.floorY + this.curDy + 16 - cw;
    const topLeft = this.toScreen(cx - cw / 2 - pad, topY - pad);
    const bottomRight = this.toScreen(cx + cw / 2 + pad, topY + cw + pad);
    return {
      x: topLeft.x,
      y: topLeft.y,
      width: bottomRight.x - topLeft.x,
      height: bottomRight.y - topLeft.y,
    };
  }

  /** Which hide-and-seek spot (if any) a canvas-relative tap lands nearest —
   *  lets the player guess by tapping the prop itself, not just a text list.
   *  Taps out on the open grass, past every spot's radius, match nothing. */
  hideSpotAt(cx: number, cy: number): HideSpot | null {
    const { scale } = this.screenTransform();
    const maxDist = 22 * scale; // scene-px radius, converted to CSS px
    let best: HideSpot | null = null;
    let bestDist = Infinity;
    for (const spot of HIDE_SPOTS) {
      const pos = this.hideSpotPos(spot);
      const screen = this.toScreen(pos.x, pos.y);
      const d = Math.hypot(cx - screen.x, cy - screen.y);
      if (d < bestDist) {
        bestDist = d;
        best = spot;
      }
    }
    return bestDist <= maxDist ? best : null;
  }

  /** Uniform scene→CSS scale factor and origin offset — shared by toScreen and
   *  anything sizing on-screen hit targets to match the rendered scene. */
  private screenTransform(): { scale: number; ox: number; oy: number } {
    const rect = this.canvas.getBoundingClientRect();
    const scale = Math.max(rect.width / SCENE_W, rect.height / this.sh);
    return { scale, ox: (rect.width - SCENE_W * scale) / 2, oy: (rect.height - this.sh * scale) / 2 };
  }

  /** Internal scene coords → CSS pixels relative to the canvas element.
   *  Mirrors the canvas's object-fit: cover scaling (max, with negative crop
   *  offsets) — contain math drifts whenever the buffer-height clamp in
   *  resize() keeps the aspect from matching exactly. */
  private toScreen(sx: number, sy: number): { x: number; y: number } {
    const { scale, ox, oy } = this.screenTransform();
    return { x: ox + sx * scale, y: oy + sy * scale };
  }

  /** Perspective: things nearer the camera (dy > 0) draw a touch larger. */
  private depthScale(dy: number): number {
    return 1 + dy * 0.007;
  }

  start(): void {
    const loop = () => {
      this.draw(performance.now());
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop(): void {
    cancelAnimationFrame(this.raf);
    this.ro?.disconnect();
  }

  // --- Drawing ----------------------------------------------------------------
  private draw(now: number): void {
    const ctx = this.ctx;
    const t = (now - this.t0) / 1000;
    const v = this.view;
    const night = isNightSky(v.sky);
    const dark = night && !v.lightsOn;
    const FLOOR_Y = this.floorY;
    const SCENE_H = this.sh;

    drawSky(this.ctx, this.floorY, this.view, t, dark);

    // --- Distant hills ----------------------------------------------------------
    // A rolling ridge of soft, symmetric mounds (see hillHeightAt) drawn as
    // solid 1px-wide columns down to the floor — single-toned so it stays quiet
    // background rather than reading as a hard-edged prop.
    const season: Season = v.season ?? "summer";
    const winter = season === "winter";
    const ground = dark
      ? winter
        ? WINTER_DARK_GROUND
        : DARK_GROUND
      : night
        ? winter
          ? WINTER_NIGHT_GROUND
          : NIGHT_GROUND
        : SEASON_GROUND[season];
    ctx.fillStyle = ground.hills;
    for (let x = 0; x < SCENE_W; x++) {
      const h = Math.round(hillHeightAt(x));
      ctx.fillRect(x, FLOOR_Y - h, 1, h);
    }

    // --- Grass -------------------------------------------------------------------
    ctx.fillStyle = ground.grass;
    ctx.fillRect(0, FLOOR_Y, SCENE_W, SCENE_H - FLOOR_Y);
    // tufts (in winter the same marks read as dimples in the snow)
    ctx.fillStyle = ground.tuft;
    for (let i = 0; i < 14; i++) {
      const gx = (i * 37) % SCENE_W;
      const gy = FLOOR_Y + 4 + ((i * 13) % (SCENE_H - FLOOR_Y - 8));
      ctx.fillRect(gx, gy, 2, 1);
      ctx.fillRect(gx + 1, gy - 1, 1, 1);
    }
    // Fall only: a few dropped leaves in among the tufts.
    if (season === "fall" && !night) {
      for (let i = 0; i < 9; i++) {
        const lx = (i * 41 + 11) % SCENE_W;
        const ly = FLOOR_Y + 3 + ((i * 17 + 5) % (SCENE_H - FLOOR_Y - 6));
        ctx.fillStyle = i % 2 ? "#c9673a" : "#a84f2c";
        ctx.fillRect(lx, ly, i % 3 ? 1 : 2, 1);
      }
    }
    // Worn dirt patch where the creature stands. Built from integer rows (no
    // ellipse) so it matches the meadow's hard-edged pixels — but its rim is
    // stippled, dirt fading to grass in a checkerboard, so it reads as trodden
    // ground rather than a drawn oval competing with the props. Dirt keeps its
    // tan through snow and dry grass alike; only fall darkens it (see DIRT).
    ctx.fillStyle = dark ? "#3a3228" : night ? "#5c4c38" : season === "fall" ? FALL_DIRT : DIRT;
    const dcx = CREATURE_X;
    const dcy = FLOOR_Y + 12;
    const dirtRim: [number, number][] = [
      [-6, 10], [-5, 15], [-4, 19], [-3, 21], [-2, 23], [-1, 25],
      [0, 26], [1, 25], [2, 23], [3, 21], [4, 18], [5, 15], [6, 10],
    ];
    for (const [dy, hw] of dirtRim) {
      const y = dcy + dy;
      const core = hw - 3;
      ctx.fillRect(dcx - core, y, core * 2 + 1, 1); // solid trodden center
      for (let k = core + 1; k <= hw; k++) {
        // stipple the outer few px so the edge wears into the grass
        if (((dcx - k) ^ y) & 1) ctx.fillRect(dcx - k, y, 1, 1);
        if (((dcx + k) ^ y) & 1) ctx.fillRect(dcx + k, y, 1, 1);
      }
    }

    // --- The ground plane: depth-sorted, drawn back-to-front --------------------
    // Everything standing on the grass sorts by where it meets the ground, so
    // the creature can wander behind the stump or in front of the flowers.
    const layers: Layer[] = [
      { y: FLOOR_Y + 4, draw: () => drawFence(this.ctx, this.floorY, dark, night) },
      { y: FLOOR_Y + 13, draw: () => drawStump(this.ctx, this.floorY, dark, night) },
      { y: FLOOR_Y + 4, draw: () => drawLantern(this.ctx, this.floorY, t, dark, v) },
      { y: FLOOR_Y + 16, draw: () => drawMushroom(this.ctx, this.floorY, this.view, dark, night) },
    ];
    for (const [fx, fy, color, kind] of this.flowerPatch(season)) {
      layers.push({ y: fy + 4, draw: () => drawFlower(this.ctx, this.view, fx, fy, color, kind, t, dark, night) });
    }
    this.syncPoopSpots();
    for (const spot of this.poopSpots.slice(0, 4)) {
      const py = FLOOR_Y + spot.yOffset;
      layers.push({ y: py + 3, draw: () => this.drawPoop(spot.x, py) });
    }
    // The creature (plus any act fx) sorts at last frame's ground point — one
    // frame of lag is invisible at walking speed.
    // While perched on the stump the creature must sort *in front of* it
    // (its ground anchor alone would tuck it behind the seat it's sitting on).
    const seated =
      this.wanderPhase === "sitdown" || this.wanderPhase === "sit" || this.wanderPhase === "situp";
    layers.push({ y: FLOOR_Y + 9 + this.curDy + (seated ? 6 : 0), draw: () => this.runAct(now, t) });
    layers.sort((a, b) => a.y - b.y);
    for (const layer of layers) layer.draw();

    // --- Weather -----------------------------------------------------------------
    // Rain/snow falls in front of the whole clearing. Drawn before the night
    // dim, so after lights-out the weather fades with everything else.
    if (v.weather === "rain") drawRain(this.ctx, this.sh, t);
    else if (v.weather === "snow") drawSnow(this.ctx, this.sh, t);

    // --- Night dim + fireflies -----------------------------------------------------
    if (dark) {
      ctx.fillStyle = "rgba(20,16,40,0.35)";
      ctx.fillRect(0, 0, SCENE_W, SCENE_H);
      ctx.fillStyle = "#e8ffa0";
      for (let i = 0; i < 5; i++) {
        const fx = 20 + ((i * 23 + Math.sin(t * 0.7 + i * 2) * 10 + t * 3) % (SCENE_W - 30));
        const fy = FLOOR_Y - 20 + Math.sin(t * 1.3 + i * 1.7) * 12;
        if (Math.sin(t * 3 + i * 2.4) > 0.2) ctx.fillRect(Math.round(fx), Math.round(fy), 1, 1);
      }
    }
    // Twilight wash. The meadow keeps its day palette at dusk and its night one
    // at dawn — a single low-alpha pass over the whole scene is what sells the
    // hour, and costs a lot less than a third color ramp for every prop.
    if (v.sky === "dusk" || v.sky === "dawn") {
      ctx.fillStyle = v.sky === "dusk" ? "rgba(255,132,58,0.18)" : "rgba(255,150,170,0.12)";
      ctx.fillRect(0, 0, SCENE_W, SCENE_H);
    }

    // Warm lantern glow washing over the clearing when lit at night
    if (night && v.lightsOn) {
      const g = ctx.createRadialGradient(33, FLOOR_Y - 33, 5, 33, FLOOR_Y - 33, 85);
      g.addColorStop(0, "rgba(255,220,150,0.45)");
      g.addColorStop(0.5, "rgba(255,220,150,0.18)");
      g.addColorStop(1, "rgba(255,220,150,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, SCENE_W, SCENE_H);
    }

    // Sleeping: a lazy trail of Zs drifts up off the sleeper. Drawn after the
    // night dim so they stay soft and readable in the dark.
    if (v.asleep && !this.hidden && v.key !== "egg") {
      const settled = (now - this.sleepStart) / 1000 > 0.8;
      if (settled) {
        const cx = CREATURE_X + this.curDx;
        const headY = FLOOR_Y + this.curDy - 14;
        for (let i = 0; i < 3; i++) {
          const q = (t * 0.3 + i / 3) % 1; // each Z on its own staggered loop
          const zx = cx + 8 + q * 8 + Math.sin(q * Math.PI * 2 + i * 2.1) * 1.5;
          const zy = headY - q * 16;
          const fadeIn = Math.min(1, q / 0.12);
          ctx.globalAlpha = fadeIn * Math.max(0, 1 - Math.max(0, q - 0.5) * 2);
          drawZ(this.ctx, Math.round(zx), Math.round(zy), 1);
        }
        ctx.globalAlpha = 1;
      }
    }

    // The "love" pulse floats a few little hearts up off the creature.
    const lp = (now - this.pulseStart) / 1000;
    if (this.pulse === "love" && lp < 1.2) {
      const cx = CREATURE_X + this.curDx;
      const headY = FLOOR_Y + this.curDy - 26;
      for (let i = 0; i < 3; i++) {
        const q = lp - i * 0.18;
        if (q < 0 || q > 0.9) continue;
        const hx = cx - 7 + i * 7 + Math.sin(q * 5 + i * 2) * 2;
        const hy = headY - q * 16;
        ctx.globalAlpha = Math.max(0, 1 - q * 1.1);
        drawTinyHeart(this.ctx, Math.round(hx), Math.round(hy));
      }
      ctx.globalAlpha = 1;
    }

    // The idle song: now and then the buddy hums a little tune — music notes
    // drift up like the Zzz, and (via the sing handler) a soft pentatonic
    // phrase plays once as the window opens. Suppressed whenever it wouldn't
    // ring true: asleep, hiding, still an egg, mid-act/flourish/age-up, having
    // a tantrum, plainly sad, or mid-minigame (would sing over its own hum/rps cue).
    if (
      !v.asleep &&
      !this.hidden &&
      v.key !== "egg" &&
      !v.tantrum &&
      v.mood !== "sad" &&
      !this.busy() &&
      !this.flourishing() &&
      !this.evolving() &&
      !this.gameHold
    ) {
      // The countdown only runs while eligible, so a long nap doesn't spend
      // down a song that was due mid-sleep.
      if (this.nextSongAt < 0) this.nextSongAt = t + randomSongInterval();
      if (t >= this.nextSongAt) {
        this.songWindowStart = t;
        this.singHandler?.();
        this.nextSongAt = t + randomSongInterval();
      }
      const elapsed = t - this.songWindowStart;
      const qs = elapsed >= 0 && elapsed < SONG_DUR ? elapsed / SONG_DUR : -1;
      if (qs >= 0) {
        const cx = CREATURE_X + this.curDx;
        const headY = FLOOR_Y + this.curDy - 20;
        for (let i = 0; i < 3; i++) {
          const q = qs - i * 0.2; // each note trails the one before it
          if (q < 0 || q > 1) continue;
          const nx = cx + 6 + i * 6 + Math.sin(q * Math.PI * 3 + i * 1.7) * 3;
          const ny = headY - q * 22;
          const fadeIn = Math.min(1, q / 0.12);
          ctx.globalAlpha = fadeIn * Math.max(0, 1 - Math.max(0, q - 0.55) * 2.2);
          drawNote(this.ctx, Math.round(nx), Math.round(ny), i % 2 === 1);
        }
        ctx.globalAlpha = 1;
      }
    }
  }

  // --- Weather ---------------------------------------------------------------
  // Both draw the whole sky-to-grass column in deterministic streams keyed off
  // t alone — no stored particle state, integer-snapped like everything else.

  /** Flower positions — returned so each can be depth-sorted individually.
   *  The season redresses the patch on the same six anchors (so wander
   *  targets and hide spots stay honest): spring swaps alternate blooms for
   *  new sprouts, fall for gone-to-seed tufts, and winter grows berry twigs
   *  over stubble poking through the snow. */
  private flowerPatch(season: Season): [number, number, string, FlowerKind][] {
    const H = this.sh;
    const spots: [number, number][] = [
      [60, H - 18],
      [66, H - 12],
      [72, H - 20],
      [90, H - 16],
      [24, H - 10],
      [10, H - 20],
    ];
    // Bloom colors cycle around the patch; each season blooms in its own key.
    const blooms: Record<Season, [string, string, string]> = {
      spring: ["#f7f2df", "#ffd884", "#f2b8cc"], // blossom-pale: white, butter, pink
      summer: ["#f2a0bc", "#ffd884", "#e88aa8"],
      fall: ["#d0603a", "#e8b04a", "#b8542e"], // rust and goldenrod
      winter: ["#f2a0bc", "#ffd884", "#e88aa8"], // unused — nothing blooms
    };
    const alternate: Record<Season, FlowerKind> = {
      spring: "sprout",
      summer: "bloom",
      fall: "drytuft",
      winter: "berries",
    };
    return spots.map(([x, y], i) => {
      const kind =
        i % 2 === 0 ? alternate[season] : season === "winter" ? "stubble" : "bloom";
      return [x, y, blooms[season][i % 3], kind];
    });
  }

  /** Keep the recorded mess positions in step with the pet's poop count.
   *  New messes appear wherever the creature currently stands (jittered so a
   *  restored save with several poops doesn't stack them). */
  private syncPoopSpots(): void {
    const want = this.view.poops;
    if (this.poopSpots.length > want) this.poopSpots.length = want;
    while (this.poopSpots.length < want) {
      const behind = -this.facing * (5 + Math.random() * 4);
      const x = Math.max(
        6,
        Math.min(SCENE_W - 12, CREATURE_X + this.curDx + behind + (Math.random() - 0.5) * 10),
      );
      const yOffset = Math.max(
        4,
        Math.min(this.sh - this.floorY - 6, this.curDy + 8 + (Math.random() - 0.5) * 8),
      );
      this.poopSpots.push({ x, yOffset });
    }
  }

  private drawPoop(x: number, y: number): void {
    if (this.view.runny) {
      drawPoopPool(this.ctx, x, y);
      return;
    }
    const ctx = this.ctx;
    ctx.fillStyle = "#6b4a2a";
    ctx.fillRect(x, y, 8, 3);
    ctx.fillRect(x + 1, y - 2, 6, 2);
    ctx.fillRect(x + 2, y - 4, 4, 2);
    ctx.fillStyle = "#8a6a3a";
    ctx.fillRect(x + 2, y - 3, 2, 1);
  }

  /** An imperfect hide: the creature crouches fully behind the spot's cover
   *  and just the crown of its head clears it, bobbing gently. The sprite is
   *  sunk so its first opaque row rides at the spot's `peek` line, and a
   *  fixed clip band cuts everything below — the cover does the rest. */
  private drawPeek(t: number): void {
    const pos = this.hideSpotPos(this.peekSpot!);
    const dy = pos.y - this.floorY - 9;
    const cw = CELL * 3 * this.depthScale(dy);
    // Rest position of the sprite's first opaque row (mirrors drawCreature:
    // sprite top = floorY + dy - cw + 12, plus the sprite's empty top rows).
    const headTopRest = this.floorY + dy - cw + 12 + this.peekTopFrac * cw;
    // Sink the whole sprite so that row sits at the peek line; the bob is
    // mostly-down so the head rises into view and ducks nearly out of it.
    const bob = pos.peek - headTopRest + Math.sin(t * 2.5) * 1.5 + 1;
    const ctx = this.ctx;
    ctx.save();
    ctx.beginPath();
    ctx.rect(Math.round(pos.x - cw / 2), Math.round(pos.peek) - 2, Math.round(cw), 7);
    ctx.clip();
    this.drawCreature(t, pos.x - CREATURE_X, 1, bob, undefined, undefined, dy);
    ctx.restore();
  }

  // --- Act orchestration -------------------------------------------------------
  private runAct(now: number, t: number): void {
    const act = this.act;
    const FLOOR_Y = this.floorY;
    if (!act) {
      // Idle: advance the ambient wander and draw the creature where it roams.
      if (!this.hidden) {
        this.updateWander(now);
        this.drawCreature(t, this.wanderX, 1, null, undefined, undefined, this.wanderY);
        if (this.evolving()) this.drawEvolveBurst(t);
        // The humming cube's pulse throws a little light around.
        if (this.view.key === "humcube" && quirk(t, 16.5, 1.8) >= 0) {
          const hx = Math.round(CREATURE_X + this.curDx);
          const hy = Math.round(FLOOR_Y + this.curDy - 20);
          drawSparkle(this.ctx, hx - 10, hy + 4, t * 6);
          drawSparkle(this.ctx, hx + 10, hy, t * 6 + 1.6);
          drawSparkle(this.ctx, hx + 4, hy - 6, t * 6 + 3.1);
        }
      } else if (this.peekSpot) {
        this.drawPeek(t);
      }
      return;
    }
    const p = Math.min(1, (now - act.start) / act.duration);

    switch (act.type) {
      case "clean": {
        const cdx = act.data.dx as number;
        const cdy = act.data.dy as number;
        if (!this.hidden) this.drawCreature(t, cdx, 1, null, undefined, undefined, cdy);
        const spots = act.data.spots as { x: number; yOffset: number }[];
        const cleanedAt = act.data.cleanedAt as number[];
        const n = spots.length;

        // The scrubbing stroke everything shares: the broom jabs forward and
        // eases back (phase φ), leaning its handle against the direction it's
        // pushing, lifting slightly on the backswing, and pressing the fan
        // into the floor at the front of each push.
        const phi = p * Math.PI * 10; // ~5 strokes over the act
        const jab = Math.sin(phi) * 3;
        const push = Math.cos(phi); // stroke velocity: + pushing, − returning
        const lean = -push * 3; // handle trails the push
        const lift = Math.max(0, -push) * 2; // backswing skims off the floor
        const press = Math.max(0, push); // contact pressure while pushing

        if (n === 0) {
          // Nothing on the floor — a token flourish across the grass.
          const bx = 4 + p * (SCENE_W - 10) + jab;
          const by = this.sh - 14 - lift;
          drawBroom(this.ctx, bx, by, lean, press);
          if (push > 0.3) drawSweepDust(this.ctx, bx + 8, by + 1, 1 - push);
          for (let i = 0; i < 4; i++) {
            drawSparkle(this.ctx, 
              Math.round(bx - 6 - i * 9),
              this.sh - 12 - ((i * 5) % 8),
              t * 6 + i,
            );
          }
          break;
        }

        // The broom walks a path: lead-in → each mess (L→R) → exit. Segments
        // share the timeline equally, so a mess is swept the moment the broom
        // reaches its waypoint.
        const segs = n + 1;
        const way = (i: number): { x: number; y: number } => {
          if (i === 0) return { x: spots[0].x - 16, y: FLOOR_Y + spots[0].yOffset + 4 };
          if (i >= segs)
            return { x: spots[n - 1].x + 16, y: FLOOR_Y + spots[n - 1].yOffset };
          const s = spots[i - 1];
          return { x: s.x, y: FLOOR_Y + s.yOffset };
        };
        const seg = Math.min(segs - 1, Math.floor(p * segs));
        const q = p * segs - seg;
        const ease = q * q * (3 - 2 * q);
        const a = way(seg);
        const b = way(seg + 1);
        const bx = a.x + (b.x - a.x) * ease + jab;
        const by = a.y + (b.y - a.y) * ease - lift;

        // Mark each mess swept as the broom arrives at its waypoint.
        for (let i = 0; i < n; i++) {
          if (cleanedAt[i] < 0 && p >= (i + 1) / segs) cleanedAt[i] = p;
        }

        // Messes ahead of the broom stay put. A reached mess gets shoved: it
        // skids off in the sweep direction, flattening as it goes, THEN the
        // sparkles take over where it used to sit — cause before effect.
        for (let i = 0; i < n; i++) {
          const sx = spots[i].x;
          const sy = FLOOR_Y + spots[i].yOffset;
          const since = p - cleanedAt[i];
          if (cleanedAt[i] < 0) {
            this.drawPoop(sx, sy);
          } else if (since < 0.08) {
            // The shove: slide right, squash down to a skidding smear.
            const d = since / 0.08;
            const px = Math.round(sx + d * 12);
            const h = Math.max(1, Math.round(3 - d * 2));
            const w = Math.max(3, Math.round(8 - d * 4));
            const ctx = this.ctx;
            ctx.fillStyle = "#6b4a2a";
            ctx.fillRect(px, sy + (3 - h), w, h);
            if (d < 0.5) ctx.fillRect(px + 1, sy - 2 + (3 - h), w - 3, 1);
          } else if (since < 0.35) {
            for (let k = 0; k < 4; k++) {
              drawSparkle(this.ctx, sx + (k % 2 ? 5 : 1), sy - ((k * 3) % 7), t * 8 + i + k);
            }
          }
        }

        drawBroom(this.ctx, bx, by, lean, press);
        if (push > 0.3) drawSweepDust(this.ctx, bx + 8, by + 1, 1 - push);
        break;
      }

      case "fetch": {
        this.drawFetch(act, p, t);
        break;
      }

      case "hide": {
        // poof: creature shrinks into a dust cloud
        const scale = 1 - p;
        if (scale > 0.05) this.drawCreature(t, 0, scale, null);
        const ctx = this.ctx;
        ctx.fillStyle = `rgba(240,236,220,${0.7 * (1 - p)})`;
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2 + p * 2;
          ctx.fillRect(
            Math.round(CREATURE_X + Math.cos(a) * (6 + p * 14)),
            Math.round(FLOOR_Y - 8 + Math.sin(a) * (4 + p * 8)),
            2,
            2,
          );
        }
        break;
      }

      case "reveal": {
        const spotX = act.data.x as number;
        const spotDy = act.data.dy as number;
        const spotDx = spotX - CREATURE_X;
        if (p < 0.45) {
          // pop out of the hiding spot — at the spot's actual depth
          const q = p / 0.45;
          const hop = Math.sin(q * Math.PI) * 6;
          this.drawCreature(t, spotDx, 0.4 + q * 0.6, -hop, undefined, undefined, spotDy);
        } else {
          // trot back to center, forward out of the scenery
          const q = (p - 0.45) / 0.55;
          const dx = spotDx * (1 - q);
          const dy = spotDy * (1 - q);
          const hop = Math.abs(Math.sin(q * Math.PI * 4)) * 2;
          this.drawCreature(t, dx, 1, -hop, undefined, undefined, dy);
        }
        break;
      }

      case "rps": {
        this.drawCreature(t, 0, 1, null);
        this.drawRps(act, p);
        break;
      }

      case "poop": {
        // Squat low, tremble with effort, then pop back up relieved.
        const dx = act.data.dx as number;
        const dy = act.data.dy as number;
        const squat =
          p < 0.75
            ? 1 - Math.min(p / 0.15, 1) * 0.3
            : 0.7 + ((p - 0.75) / 0.25) * 0.3;
        const jitter = p > 0.15 && p < 0.75 ? Math.sin(p * 46) * 0.7 : 0;
        this.drawCreature(t, dx + jitter, 1, 0, 1.08, squat, dy);
        // little effort marks over its head
        if (p > 0.25 && p < 0.7) {
          const ctx = this.ctx;
          ctx.fillStyle = "#fff7dc";
          const hx = CREATURE_X + dx;
          const hy = FLOOR_Y + dy - 20;
          if (Math.sin(t * 10) > 0) {
            ctx.fillRect(hx - 8, hy, 1, 2);
            ctx.fillRect(hx + 8, hy + 2, 1, 2);
          }
        }
        break;
      }

      case "death": {
        const ctx = this.ctx;
        if (p < 0.4) {
          // lie down slowly
          const q = p / 0.4;
          this.drawCreature(t, 0, 1, null, 1 - q * 0.5, 1 - q * 0.6);
        } else {
          // faded body + a little spirit floats up
          ctx.globalAlpha = 0.35;
          this.drawCreature(t, 0, 1, null, 0.5, 0.4);
          ctx.globalAlpha = 1;
          const q = (p - 0.4) / 0.6;
          const gy = FLOOR_Y - 10 - q * 44;
          ctx.globalAlpha = Math.max(0, 0.9 - q);
          ctx.fillStyle = "#f2f6ff";
          const gx = CREATURE_X + Math.sin(q * Math.PI * 3) * 4;
          ctx.fillRect(Math.round(gx) - 3, Math.round(gy) - 4, 6, 7);
          ctx.fillRect(Math.round(gx) - 4, Math.round(gy) - 2, 8, 4);
          ctx.fillStyle = "#3a2b3f";
          ctx.fillRect(Math.round(gx) - 2, Math.round(gy) - 2, 1, 2);
          ctx.fillRect(Math.round(gx) + 1, Math.round(gy) - 2, 1, 2);
          ctx.globalAlpha = 1;
        }
        break;
      }
    }

    if (p >= 1 && !act.finished) {
      act.finished = true;
      this.act = null;
      if (act.type === "poop" || act.type === "clean") {
        // Stay where it, uh, was. Take a slightly embarrassed beat.
        this.wanderX = act.data.dx as number;
        this.wanderY = act.data.dy as number;
        this.wanderTargetX = this.wanderX;
        this.wanderTargetY = this.wanderY;
      } else {
        // Settle back to center and take a beat before wandering again —
        // arriving home from an act lands with a plop.
        this.wanderX = 0;
        this.wanderY = 0;
        this.settleStart = now;
      }
      this.wanderPhase = "dwell";
      this.wanderUntil = now + 1200;
      act.onDone?.();
    }
  }

  /** Fetch choreography — each variant reads distinctly (see FetchVariant). */
  private drawFetch(act: Act, p: number, t: number): void {
    const FLOOR_Y = this.floorY;
    const dist = act.data.dist as number; // signed: negative throws go left
    const variant = act.data.variant as FetchVariant;
    const arc = act.data.arc as number;
    const lateral = act.data.lateral as number;
    const dir = Math.sign(dist) || 1;
    const targetX = CREATURE_X + dist;
    // The chase/return choreography below is all authored against the base
    // 2500ms timeline; hold variants get extra real time tacked on at the
    // end (see FETCH_HOLD_MS), so their thresholds run off `cp` — the same
    // curve, just clamped at 1 once the base timeline elapses, holding the
    // final pose (object in mouth, home) for the remaining hold beat.
    const cp = Math.min(1, (p * act.duration) / FETCH_DURATION);
    let dx = 0;
    let ball: { x: number; y: number } | null = null;
    let sock: { x: number; y: number } | null = null;
    let stick: { x: number; y: number } | null = null;

    const throwArc = (q: number) => ({
      x: CREATURE_X + q * dist + Math.sin(q * Math.PI) * lateral,
      y: FLOOR_Y - 6 - Math.sin(q * Math.PI) * (arc + 8),
    });
    // Where a carried object sits on the trot home: in the mouth — front of
    // the face (it runs back facing -dir), riding the same trot as the body.
    const mouth = (extraY = 0) => ({
      x: CREATURE_X + dx - 6 * dir,
      y: FLOOR_Y - 8 + trotBob(t) + extraY,
    });

    switch (variant) {
      case "overfence": {
        // The ball keeps climbing and sails off past the fence, gone.
        const bx = CREATURE_X + p * (dist + 60);
        const by = FLOOR_Y - 6 - Math.sin(Math.min(p * 1.5, 1) * Math.PI) * arc - p * 60;
        if (by > -6) ball = { x: bx, y: by };
        // trots out a little, then stops and watches it leave
        dx = Math.min(p / 0.35, 1) * (dist * 0.45);
        this.drawCreature(t, dx, 1, null);
        break;
      }

      case "wrongway": {
        if (p < 0.22) {
          const a = throwArc(p / 0.22);
          ball = a;
          this.drawCreature(t, 0, 1, null);
        } else {
          // sprints off in the *opposite* direction, fully committed
          const q = (p - 0.22) / 0.78;
          ball = { x: targetX, y: FLOOR_Y + 8 };
          dx = -dir * q * 42;
          this.drawCreature(t, dx, 1, -Math.abs(Math.sin(q * Math.PI * 6)) * 3);
        }
        break;
      }

      case "distracted": {
        if (p < 0.2) {
          const a = throwArc(p / 0.2);
          ball = a;
          this.drawCreature(t, 0, 1, null);
        } else {
          // ambles halfway, then just… stops. Sits down, even.
          const q = (p - 0.2) / 0.8;
          ball = { x: targetX, y: FLOOR_Y + 8 };
          dx = Math.min(q * 2, 1) * (dist * 0.4);
          const squash = q > 0.5 ? 1 - (q - 0.5) * 0.5 : 1;
          this.drawCreature(t, dx, 1, null, 1, squash);
        }
        break;
      }

      case "sock":
      case "stick": {
        // Full chase, but returns with the wrong object held proudly in its
        // mouth — then holds there a beat once home (see cp above).
        if (cp < 0.22) {
          ball = throwArc(cp / 0.22);
        } else if (cp < 0.5) {
          const q = (cp - 0.22) / 0.28;
          dx = q * dist;
          ball = { x: targetX, y: FLOOR_Y + 8 };
        } else if (cp < 0.66) {
          dx = dist;
          ball = { x: targetX, y: FLOOR_Y + 8 };
        } else {
          const q = (cp - 0.66) / 0.34;
          dx = (1 - q) * dist;
          if (variant === "sock") sock = mouth();
          else stick = mouth(2);
        }
        this.drawCreature(t, dx, 1, null);
        break;
      }

      case "whichway": {
        // The throw looks normal — then the ball simply stops existing. The
        // chase becomes a search: whipping side to side, hopping, no leads.
        if (p < 0.22) {
          ball = throwArc(p / 0.22);
          this.drawCreature(t, 0, 1, null);
        } else if (p < 0.45) {
          const q = (p - 0.22) / 0.23;
          dx = q * dist;
          this.drawCreature(t, dx, 1, null);
        } else {
          const q = (p - 0.45) / 0.55;
          dx = dist + Math.sin(q * Math.PI * 5) * 9; // facing flips with each whip
          const hop = Math.abs(Math.sin(q * Math.PI * 9)) * 2;
          this.drawCreature(t, dx, 1, -hop);
          if (Math.sin(t * 6) > -0.2) {
            drawQuestionMark(this.ctx, Math.round(CREATURE_X + dx), FLOOR_Y - 26);
          }
        }
        break;
      }

      case "cube": {
        // Normal chase out — but what comes back, slowly, reverently, hums —
        // then holds there once home, humming, a beat longer (see cp above).
        if (cp < 0.22) {
          ball = throwArc(cp / 0.22);
          this.drawCreature(t, 0, 1, null);
        } else if (cp < 0.48) {
          const q = (cp - 0.22) / 0.26;
          dx = q * dist;
          ball = { x: targetX, y: FLOOR_Y + 8 };
          this.drawCreature(t, dx, 1, null);
        } else if (cp < 0.62) {
          // a long, still moment at the ball. Something is decided.
          dx = dist;
          this.drawCreature(t, dx, 1, null);
        } else {
          // the slow walk home. The ball is gone. The cube is here.
          const q = (cp - 0.62) / 0.38;
          dx = (1 - q) * dist;
          this.drawCreature(t, dx, 1, null);
          const cx = CREATURE_X + dx + 7 * dir;
          const cy = FLOOR_Y + 1;
          this.ctx.drawImage(iconCanvas("cube"), Math.round(cx) - 4, Math.round(cy) - 5, 9, 9);
          drawSparkle(this.ctx, Math.round(cx) + 5, Math.round(cy) - 6, t * 5);
          drawSparkle(this.ctx, Math.round(cx) - 6, Math.round(cy) - 2, t * 5 + 2);
        }
        break;
      }

      case "epic": {
        // Runs out, leaps, snatches it mid-air, trots back triumphant.
        if (p < 0.35) {
          const q = p / 0.35;
          const a = throwArc(q);
          ball = a;
          dx = q * dist;
          this.drawCreature(t, dx, 1, -Math.abs(Math.sin(q * Math.PI * 3)) * 3);
        } else if (p < 0.45) {
          // the catch — a big hop up to the ball
          const q = (p - 0.35) / 0.1;
          const hop = Math.sin(q * Math.PI) * 12;
          dx = dist;
          ball = { x: targetX, y: FLOOR_Y - 6 - hop };
          this.drawCreature(t, dx, 1, -hop);
        } else {
          const q = (p - 0.45) / 0.55;
          dx = (1 - q) * dist;
          const hop = Math.abs(Math.sin(q * Math.PI * 3)) * 3;
          // Carried home in the mouth, riding the victory bounce.
          ball = { x: CREATURE_X + dx - 6 * dir, y: FLOOR_Y - 8 - hop };
          this.drawCreature(t, dx, 1, -hop);
        }
        break;
      }

      default: {
        // "return": chase, sniff, bring it back.
        if (p < 0.25) {
          ball = throwArc(p / 0.25);
        } else if (p < 0.55) {
          const q = (p - 0.25) / 0.3;
          dx = q * dist;
          ball = { x: targetX, y: FLOOR_Y + 8 };
        } else if (p < 0.7) {
          dx = dist;
          ball = { x: targetX, y: FLOOR_Y + 8 };
        } else {
          const q = (p - 0.7) / 0.3;
          dx = (1 - q) * dist;
          ball = mouth(); // trots it back in its mouth, not dragging it behind
        }
        this.drawCreature(t, dx, 1, null);
        break;
      }
    }

    if (ball) drawBall(this.ctx, ball.x, ball.y);
    if (sock) drawSock(this.ctx, sock.x, sock.y);
    if (stick) drawStick(this.ctx, stick.x, stick.y);
  }

  /**
   * The RPS ceremony: fists pump the count, moves reveal, then the winning
   * move slides across and flattens the loser — rock crushes, scissors cut,
   * paper covers. Ties knock together and bounce apart.
   */
  private drawRps(act: Act, p: number): void {
    const ctx = this.ctx;
    const player = act.data.player as IconName;
    const pet = act.data.pet as IconName;
    const outcome = act.data.outcome as "win" | "lose" | "tie";
    const SZ = RPS_ICON_SZ;
    const PX = RPS_PLAYER_X; // player's side
    const EX = 78; // pet's side
    const IY = RPS_ICON_Y;

    if (p < 0.42) {
      // countdown: two fists pump in sync
      const bob = Math.abs(Math.sin(p * Math.PI * 7)) * 6;
      ctx.drawImage(iconCanvas("fist"), PX, Math.round(IY + bob), SZ, SZ);
      ctx.drawImage(iconCanvas("fist"), EX, Math.round(IY + bob), SZ, SZ);
      return;
    }
    if (p < 0.58 || outcome === "tie") {
      // the reveal — for ties, a bump and a mutual recoil
      let nudge = 0;
      if (outcome === "tie" && p >= 0.58) {
        const q = (p - 0.58) / 0.42;
        nudge = Math.sin(Math.min(q * 2, 1) * Math.PI) * 8;
      }
      ctx.drawImage(iconCanvas(player), Math.round(PX + nudge), IY, SZ, SZ);
      ctx.drawImage(iconCanvas(pet), Math.round(EX - nudge), IY, SZ, SZ);
      return;
    }

    // Someone won: the winner lunges across; the loser crumples and drops.
    const q = (p - 0.58) / 0.42;
    const playerWon = outcome === "win";
    const [winIcon, winX0, loseIcon, loseX] = playerWon
      ? ([player, PX, pet, EX] as const)
      : ([pet, EX, player, PX] as const);
    const lunge = Math.min(1, q / 0.5);
    const winX = winX0 + (loseX - winX0) * lunge * lunge; // accelerating lunge

    if (q <= 0.5) {
      ctx.drawImage(iconCanvas(loseIcon), loseX, IY, SZ, SZ);
    } else {
      // contact: the loser tips over, fades, and slides off the bottom
      const f = (q - 0.5) / 0.5;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - f * 1.3);
      ctx.translate(loseX + SZ / 2, IY + SZ / 2 + f * 26);
      ctx.rotate(f * 1.4);
      ctx.drawImage(iconCanvas(loseIcon), -SZ / 2, -SZ / 2, SZ, SZ);
      ctx.restore();
    }
    ctx.drawImage(iconCanvas(winIcon), Math.round(winX), IY, SZ, SZ);
  }

  // --- Ambient wander ----------------------------------------------------------
  /** Stroll the clearing: dwell, walk to a spot, react to a prop, repeat. */
  private updateWander(now: number): void {
    const dt = this.lastFrame ? Math.min(0.05, (now - this.lastFrame) / 1000) : 0;
    this.lastFrame = now;
    const v = this.view;
    // Egg stays put; tantrum, flourish and the age-up suspend wandering.
    if (v.key === "egg" || v.tantrum || this.flourishing() || this.evolving()) {
      if (v.key === "egg") {
        this.wanderX = 0;
        this.wanderY = 0;
      }
      return;
    }
    if (this.gameHold) {
      // Walk back to center and hold — same straight-line homing the
      // asleep mole uses below, just without a destination reaction.
      if (this.wanderX !== 0 || this.wanderY !== 0) {
        this.wanderPhase = "walk";
        const step = WALK_SPEED * dt;
        const remaining = Math.hypot(this.wanderX, this.wanderY);
        if (remaining <= step + 0.4) {
          this.wanderX = 0;
          this.wanderY = 0;
          this.wanderPhase = "dwell";
          this.settleStart = now; // arrived: plop
        } else {
          this.wanderX -= (this.wanderX / remaining) * step;
          this.wanderY -= (this.wanderY / remaining) * step;
        }
      } else {
        this.wanderPhase = "dwell";
      }
      return;
    }
    if (v.asleep) {
      // Every other creature just settles wherever it already was. The mole
      // digs into a molehill that has to land in the same spot every time, so
      // it walks back to center first instead of burrowing in wherever it
      // happened to be wandering — see ambientMotion's matching walk-phase
      // exception, and burrowAmount, which won't start the dig until
      // sleepStart is stamped below on arrival.
      if (v.key === "mole" && (this.wanderX !== 0 || this.wanderY !== 0)) {
        this.wanderPhase = "walk";
        const step = WALK_SPEED * dt;
        const remaining = Math.hypot(this.wanderX, this.wanderY);
        if (remaining <= step + 0.4) {
          this.wanderX = 0;
          this.wanderY = 0;
          this.sleepStart = now;
          // Home — hand off from the walk-cycle to the settle/burrow animation
          // (ambientMotion keys off "walk" to tell the two apart), and land on
          // "dwell" rather than leftover state so waking resumes cleanly.
          this.wanderPhase = "dwell";
        } else {
          this.wanderX -= (this.wanderX / remaining) * step;
          this.wanderY -= (this.wanderY / remaining) * step;
        }
      }
      return;
    }

    // The zoomies override the ordinary cadence entirely: a giddy dash from
    // spot to spot, picking a new one the instant it arrives, for as long as
    // the burst lasts. It ends the moment the flag drops, settling with the
    // same plop a normal walk gets when it arrives somewhere.
    if (v.zoomies) {
      if (this.wanderPhase !== "zoom") {
        this.wanderPhase = "zoom";
        this.pickZoomTarget();
      }
      const step = ZOOM_SPEED * dt;
      const dxDiff = this.wanderTargetX - this.wanderX;
      const dyDiff = this.wanderTargetY - this.wanderY;
      const remaining = Math.hypot(dxDiff, dyDiff);
      if (remaining <= step + 0.4) {
        this.wanderX = this.wanderTargetX;
        this.wanderY = this.wanderTargetY;
        this.pickZoomTarget();
      } else {
        this.wanderX += (dxDiff / remaining) * step;
        this.wanderY += (dyDiff / remaining) * step;
      }
      return;
    }
    if (this.wanderPhase === "zoom") {
      this.wanderPhase = "dwell";
      this.wanderUntil = now + 600;
      this.settleStart = now; // skidded to a stop: plop
    }

    // Older creatures dwell longer, walk slower, and flop down more often.
    const activity = v.activity ?? 1;
    const dwellFor = () => (5000 + Math.random() * 5500) * (2 - activity);

    switch (this.wanderPhase) {
      case "dwell": {
        if (now >= this.wanderUntil) {
          // A little of the "stay put" bias from the overcorrected version,
          // halved rather than fully reverted or reapplied.
          if (Math.random() < 0.22 + 0.13 * (1 - activity)) {
            this.wanderUntil = now + dwellFor();
            break;
          }
          if (Math.random() < 0.11 + 0.53 * (1 - activity)) {
            // Take a breather: a big yawn, then blob down for a while.
            this.wanderPhase = "yawn";
            this.phaseStart = now;
            this.wanderUntil = now + 1100;
            break;
          }
          if (Math.random() < 0.14) {
            // Off to perch on the stump for a spell.
            this.wanderTargetX = STUMP_SEAT_DX;
            this.wanderTargetY = 0;
            this.wanderProp = "seat";
            this.wanderPhase = "walk";
            break;
          }
          const target = WANDER_TARGETS[Math.floor(Math.random() * WANDER_TARGETS.length)];
          this.wanderTargetX = target.dx;
          this.wanderTargetY = target.dy;
          this.wanderProp = target.prop;
          this.wanderPhase = "walk";
        }
        break;
      }
      case "walk": {
        // Walk the ground plane as a straight line in (x, depth).
        const step = WALK_SPEED * (0.55 + 0.45 * activity) * dt;
        const dxDiff = this.wanderTargetX - this.wanderX;
        const dyDiff = this.wanderTargetY - this.wanderY;
        const remaining = Math.hypot(dxDiff, dyDiff);
        if (remaining <= step + 0.4) {
          this.wanderX = this.wanderTargetX;
          this.wanderY = this.wanderTargetY;
          if (this.wanderProp === "seat") {
            this.wanderPhase = "sitdown";
            this.phaseStart = now;
            this.wanderUntil = now + 560;
          } else if (this.wanderProp) {
            this.wanderPhase = "interact";
            this.wanderUntil = now + 1200;
          } else {
            this.wanderPhase = "dwell";
            this.wanderUntil = now + dwellFor();
            this.settleStart = now; // arrived: plop down into the grass
          }
        } else {
          this.wanderX += (dxDiff / remaining) * step;
          this.wanderY += (dyDiff / remaining) * step;
        }
        break;
      }
      case "interact": {
        if (now >= this.wanderUntil) {
          this.wanderPhase = "dwell";
          this.wanderUntil = now + dwellFor();
        }
        break;
      }
      case "sitdown": {
        if (now >= this.wanderUntil) {
          this.wanderPhase = "sit";
          this.wanderUntil = now + (3600 + Math.random() * 4600) * (2 - activity);
        }
        break;
      }
      case "sit": {
        if (now >= this.wanderUntil) {
          this.wanderPhase = "situp";
          this.phaseStart = now;
          this.wanderUntil = now + 480;
        }
        break;
      }
      case "situp": {
        if (now >= this.wanderUntil) {
          this.wanderPhase = "dwell";
          this.wanderUntil = now + dwellFor();
          this.settleStart = now; // landed: plop
        }
        break;
      }
      case "yawn": {
        if (now >= this.wanderUntil) {
          // Most yawns settle into a proper rest; some are just yawns.
          if (Math.random() < 0.75) {
            this.wanderPhase = "rest";
            this.phaseStart = now;
            this.wanderUntil = now + (4000 + Math.random() * 5000) * (2 - activity);
          } else {
            this.wanderPhase = "dwell";
            this.wanderUntil = now + dwellFor();
          }
        }
        break;
      }
      case "rest": {
        if (now >= this.wanderUntil) {
          this.wanderPhase = "dwell";
          this.wanderUntil = now + dwellFor();
        }
        break;
      }
    }
  }

  /** A fresh spot to dash to mid-zoomies. Reuses the ordinary wander spots but
   *  ignores their prop — the zoomies never stop to sniff anything. */
  private pickZoomTarget(): void {
    const target = WANDER_TARGETS[Math.floor(Math.random() * WANDER_TARGETS.length)];
    this.wanderTargetX = target.dx;
    this.wanderTargetY = target.dy;
  }

  /** The bob (negative = up) that rests the creature's *real* feet on the
   *  stump's sawn top. Feet sit `12 - squashY·cw·bottomFrac` px below the
   *  ground line (bottomFrac = empty rows under the sprite); we want them at
   *  the cut, `STUMP_SEAT_TOP_DY` px below it. Squash is folded in so the plop
   *  keeps the feet planted instead of sinking through the wood. Pure math on
   *  cached inputs — could be unit-tested. */
  private seatBob(squashY: number, cw: number): number {
    const footBelowGround = 12 - squashY * cw * this.seatBottomFrac;
    return STUMP_SEAT_TOP_DY - footBelowGround;
  }

  /**
   * The ambient (non-act) motion of the creature: tantrum, flourish, walking,
   * prop reaction, or a per-personality idle. Returns bob + deformations.
   */
  private ambientMotion(
    t: number,
    key: string,
  ): { bob: number; dx: number; sx: number; sy: number; rot: number } {
    const v = this.view;
    const m = { bob: 0, dx: 0, sx: 1, sy: 1, rot: 0 };

    // The age-up owns the body outright — nothing else gets a say while it runs.
    if (this.evolving()) return this.evolveMotion();
    if (v.asleep && !(v.key === "mole" && this.wanderPhase === "walk")) {
      // Settle down into the grass like a little loaf, breathing slowly —
      // unmistakably asleep, not just standing there with its eyes shut. (A
      // mole mid-walk back to its molehill falls through to the ordinary
      // walk-cycle animation below instead — see updateWander.)
      const settle = Math.min(1, (performance.now() - this.sleepStart) / 700);
      m.sy = 1 - settle * (0.16 - Math.sin(t * 1.1) * 0.015);
      m.sx = 1 + settle * 0.1;
      m.bob = settle * 2;
      return m;
    }
    if (v.tantrum) {
      // Unmistakably throwing a fit: fast little stomps, jitter, a jerky lean.
      m.bob = -Math.abs(Math.sin(t * 14)) * 3;
      m.dx = Math.sin(t * 22) * 2;
      m.sy = 1 + Math.sin(t * 14) * 0.06;
      m.rot = Math.sin(t * 18) * 0.05;
      return m;
    }
    if (this.flourishing()) return this.flourishMotion(t, key);
    if (this.wanderPhase === "yawn") {
      // a huge stretch up onto tiptoes, then a slump back down
      const q = Math.min(1, (performance.now() - this.phaseStart) / 1100);
      const env = Math.sin(q * Math.PI);
      m.sy = 1 + env * 0.22;
      m.sx = 1 - env * 0.12;
      m.bob = -env * 2.5;
      m.rot = -env * 0.06;
      return m;
    }
    if (this.wanderPhase === "rest") {
      // blobbed down flat, breathing slowly. Bliss.
      const settle = Math.min(1, (performance.now() - this.phaseStart) / 600);
      m.sy = 1 - settle * (0.22 - Math.sin(t * 1.1) * 0.015);
      m.sx = 1 + settle * 0.14;
      m.bob = settle * 2.5;
      return m;
    }
    if (this.wanderPhase === "walk") {
      if (key === "cosmos") {
        // Stars don't hop. It glides: held aloft, leaning into the drift,
        // shimmering all the way (the resting shimmer lives in idleMotion,
        // which a walking creature never reaches).
        m.bob = -3 + Math.sin(t * 2.2) * 1.2;
        m.rot = this.facing * 0.08;
        this.extraAlpha = 0.82 + 0.18 * Math.sin(t * 2.2);
        return m;
      }
      // a clean hop along the ground — no side-to-side rock, just bounce,
      // with a touch of squash-stretch to sell the airborne moment
      const phase = Math.abs(Math.sin(t * 9));
      m.bob = -phase * 3;
      m.sy = 1 + phase * 0.1;
      m.sx = 1 - phase * 0.06;
      m.rot = this.facing * 0.05; // leans into where it's going
      return m;
    }
    if (this.wanderPhase === "zoom") {
      if (key === "cosmos") {
        // Zoomies for a star are a shooting star: a hard lean, held higher
        // aloft, points flaring as fast as they can flicker.
        m.bob = -5 + Math.sin(t * 3.2) * 1.2;
        m.rot = this.facing * 0.16;
        this.altFrame = Math.sin(t * 24) > 0;
        this.extraAlpha = 0.7 + 0.3 * Math.sin(t * 9);
        return m;
      }
      // The zoomies: the same trot, cranked — a much faster, bouncier blur.
      const phase = Math.abs(Math.sin(t * 22));
      m.bob = -phase * 4;
      m.sy = 1 + phase * 0.16;
      m.sx = 1 - phase * 0.1;
      m.rot = this.facing * 0.09;
      return m;
    }
    if (this.wanderPhase === "interact") {
      // lean in and give it a proper investigative sniff
      m.rot = 0.06;
      m.bob = 1 + Math.sin(t * 8) * 0.7;
      m.sy = 1 + Math.sin(t * 8) * 0.02;
      return m;
    }
    // The perch lift is per-sprite (seatBob); wanderY is 0 while seated, so cw
    // matches the fixed-y stump exactly and the feet don't desync from it.
    const seatCw = CELL * 3 * this.depthScale(this.wanderY);
    if (this.wanderPhase === "sitdown") {
      // Hop up onto the stump, then the mushy settle onto the cut.
      const q = Math.min(1, (performance.now() - this.phaseStart) / 560);
      if (q < 0.45) {
        const a = q / 0.45; // airborne: an eager little arc up
        m.sy = 1.06;
        m.sx = 0.96;
        m.bob = this.seatBob(m.sy, seatCw) * a - Math.sin(a * Math.PI) * 7;
      } else {
        const p = plopSquash((q - 0.45) / 0.55); // contact: the mush
        m.sy = p.sy;
        m.sx = p.sx;
        m.bob = this.seatBob(m.sy, seatCw);
      }
      return m;
    }
    if (this.wanderPhase === "sit") {
      // Perched: settled into a soft loaf, breathing, tail going if it has one.
      m.sy = 0.86 + Math.sin(t * 1.4) * 0.018;
      m.sx = 1.1;
      m.bob = this.seatBob(m.sy, seatCw);
      if (key === "dog" && quirk(t, 13.5, 1.6, 1.3) >= 0) {
        this.altFrame = Math.sin(t * 16) > 0; // a lazy seated wag
      }
      return m;
    }
    if (this.wanderPhase === "situp") {
      // Hop down off the stump; the landing plop happens back in dwell.
      const q = Math.min(1, (performance.now() - this.phaseStart) / 480);
      m.sy = 1.05;
      m.sx = 0.97;
      m.bob = this.seatBob(m.sy, seatCw) * (1 - q) - Math.sin(q * Math.PI) * 6;
      return m;
    }
    const idle = this.idleMotion(t, key);
    // A fresh arrival plops: deep squash, small rebound, settle.
    const sq = (performance.now() - this.settleStart) / 380;
    if (sq < 1) {
      const p = plopSquash(sq);
      idle.sy *= p.sy;
      idle.sx *= p.sx;
    }
    return idle;
  }

  /** Per-creature idle: same clearing, very different body language. On top
   *  of each form's continuous idle, a signature move plays every several
   *  seconds (periods are staggered so no two moves sync up). */
  private idleMotion(
    t: number,
    key: string,
  ): { bob: number; dx: number; sx: number; sy: number; rot: number } {
    const m = { bob: 0, dx: 0, sx: 1, sy: 1, rot: 0 };
    let q: number;
    switch (key) {
      case "dog":
        m.bob = -Math.abs(Math.sin(t * 3)) * 2.6; // eager little bounces
        if ((q = quirk(t, 15.5, 1.5)) >= 0) {
          // The wag: tail thumps up and down, hindquarters can't stay still.
          const env = Math.sin(q * Math.PI);
          this.altFrame = Math.sin(t * 20) > 0;
          m.dx = Math.sin(t * 17) * 1.1 * env;
          m.bob = -Math.abs(Math.sin(t * 6)) * 2 * env;
        }
        break;
      case "blob":
        m.bob = Math.sin(t * 1.6) * 0.8;
        m.sy = 1 + Math.sin(t * 3) * 0.05; // gelatinous wobble
        m.sx = 1 - Math.sin(t * 3) * 0.04;
        if ((q = quirk(t, 22.5, 2.4)) >= 0) {
          // The melt: slumps into a puddle of itself, quivers, reforms.
          const env = Math.sin(q * Math.PI);
          m.sy *= 1 - env * 0.34;
          m.sx *= 1 + env * 0.4;
          m.bob += env * 3;
          if (q > 0.7) m.sy *= 1 + Math.sin(t * 22) * 0.03; // the jiggly reform
        }
        break;
      case "gremlin":
        m.bob = Math.sin(t * 2.4) * 1.4;
        m.dx = Math.sin(t * 5.5) * 0.6; // twitchy, up to something
        if ((q = quirk(t, 17.5, 1.3)) >= 0) {
          // The case-of-the-place: eyes dart one way, then the other.
          this.forceGlance = q < 0.5 ? -1 : 1;
          m.dx += (q < 0.5 ? -1 : 1) * 1.2;
          m.rot = (q < 0.5 ? -1 : 1) * 0.05;
        }
        break;
      case "scholar":
        m.bob = Math.sin(t * 1.4) * 0.9;
        m.rot = Math.sin(t * 0.8) * 0.03; // a contemplative nod
        if ((q = quirk(t, 20.5, 1.7)) >= 0) {
          // A thought lands: two slow, convinced nods at the middle distance.
          m.rot += Math.sin(q * Math.PI * 2) * 0.09;
          m.bob += Math.sin(q * Math.PI * 2) * 1.2;
          this.forceGlance = 1;
        }
        break;
      case "office":
        m.bob = Math.sin(t * 1.1) * 0.6;
        m.sy = 0.98; // a permanent, weary slump
        if ((q = quirk(t, 24.5, 2.5)) >= 0) {
          // The sigh: a long inhale up, held, then everything lets go.
          m.sy *= 1 + Math.sin(q * Math.PI * 2) * 0.055;
          m.bob += -Math.sin(q * Math.PI * 2) * 1.6;
          m.rot = q > 0.5 ? Math.sin((q - 0.5) * Math.PI * 2) * 0.05 : 0;
        }
        break;
      case "menace":
        m.bob = Math.sin(t * 1.0) * 0.7;
        m.rot = Math.sin(t * 0.6) * 0.02; // haughtily still, chin up
        if ((q = quirk(t, 21.5, 2.0)) >= 0) {
          // The appraisal: a slow head-tilt, a long sideways look, judgment.
          m.rot += Math.sin(q * Math.PI) * 0.13;
          this.forceGlance = -1;
        }
        break;
      case "ghost":
        m.bob = Math.sin(t * 1.6) * 3 - 5; // hovers off the grass
        m.dx = Math.sin(t * 0.8) * 1.5; // drifting, never quite anchored
        if ((q = quirk(t, 18.5, 1.4)) >= 0) {
          // The flicker: briefly less here than usual.
          this.extraAlpha = 0.45 + 0.55 * Math.abs(Math.cos(q * Math.PI * 3));
        }
        break;
      case "humcube":
        m.bob = Math.sin(t * 1.3) * 1.0;
        if ((q = quirk(t, 16.5, 1.8)) >= 0) {
          // The hum, visible: the whole lattice pulses in time.
          const env = Math.sin(q * Math.PI);
          m.sy *= 1 + Math.sin(t * 14) * 0.035 * env;
          m.sx *= 1 - Math.sin(t * 14) * 0.03 * env;
        }
        break;
      case "carrot":
        m.bob = Math.sin(t * 2.4) * 1.2;
        m.rot = Math.sin(t * 1.7) * 0.05; // teetering on its tip, serenely
        if ((q = quirk(t, 16.9, 0.9)) >= 0) {
          // The greens shake themselves out, like a tiny wet dog.
          m.rot += Math.sin(t * 30) * 0.06 * Math.sin(q * Math.PI);
          m.bob -= Math.sin(q * Math.PI) * 1.2;
        }
        break;
      case "cosmos":
        m.bob = Math.sin(t * 1.15) * 1.6 - 3; // held a little aloft, drifting
        m.dx = Math.sin(t * 0.6) * 1.2; // never quite anchored to the ground
        // The shimmer: the whole star breathes like far starlight, always —
        // and the body pulses in the same phase, swelling as it brightens.
        m.sy = 1 + Math.sin(t * 2.2) * 0.025;
        m.sx = 1 - Math.sin(t * 2.2) * 0.02;
        this.extraAlpha = 0.82 + 0.18 * Math.sin(t * 2.2);
        if ((q = quirk(t, 16.7, 1.2)) >= 0) {
          // The deep twinkle: brightness dives and spikes while the diagonal
          // glints flick on and off — the points seem to spin.
          this.extraAlpha = 0.55 + 0.45 * Math.abs(Math.cos(q * Math.PI * 3));
          this.altFrame = Math.sin(t * 14) > 0;
        }
        break;
      case "mole":
        m.bob = Math.sin(t * 3.4) * 0.5; // small and quick — the claws never stop
        if ((q = quirk(t, 19.5, 2)) >= 0) {
          // Surfacing: rises up out of the work, squints at the daylight, thinks
          // better of the whole thing, and sinks back into the tunnel.
          const env = Math.sin(q * Math.PI);
          m.bob -= env * 2.6;
          m.sy *= 1 + env * 0.05;
          this.forceGlance = 1;
        }
        break;
      case "baby":
        m.bob = Math.sin(t * 2.6) * 1.6;
        m.dx = Math.sin(t * 6) * 0.5; // a delighted wiggle
        if ((q = quirk(t, 12.5, 1.2)) >= 0) {
          // Sheer joy arrives and must be bounced out.
          m.bob = -Math.abs(Math.sin(t * 11)) * 3.2 * Math.sin(q * Math.PI);
        }
        break;
      case "child":
        m.bob = -Math.abs(Math.sin(t * 2.2)) * 1.6; // can't stop hopping
        if ((q = quirk(t, 19.5, 1.2)) >= 0) {
          // A hop with a cheeky half-twirl out and back — the full 360 stays
          // reserved for the happy pulse, so a spin still means something.
          const env = Math.sin(q * Math.PI);
          m.rot = env * Math.PI; // out to a half-turn, then unwound
          m.bob -= env * 5;
        }
        break;
      case "teen":
        m.bob = Math.sin(t * 1.2) * 0.8;
        m.rot = 0.04; // a practiced slouch
        if ((q = quirk(t, 25.5, 1.3)) >= 0) {
          // The hair flip: up, back, and returned to the slouch, unbothered.
          m.rot -= Math.sin(q * Math.PI) * 0.13;
          m.bob -= Math.sin(q * Math.PI) * 2;
        }
        break;
      default:
        m.bob = Math.sin(t * 2) * 1.5;
    }
    m.bob *= IDLE_WIGGLE_SCALE;
    m.dx *= IDLE_WIGGLE_SCALE;
    m.rot *= IDLE_WIGGLE_SCALE;
    m.sx = 1 + (m.sx - 1) * IDLE_WIGGLE_SCALE;
    m.sy = 1 + (m.sy - 1) * IDLE_WIGGLE_SCALE;
    return m;
  }

  /** The rare flourish — a joyful spin/hop, flavoured a little by personality. */
  private flourishMotion(
    t: number,
    key: string,
  ): { bob: number; dx: number; sx: number; sy: number; rot: number } {
    const p = Math.min(1, (performance.now() - this.flourishStart) / (FLOURISH_DUR * 1000));
    const env = Math.sin(p * Math.PI); // 0→1→0 over the flourish
    const m = { bob: 0, dx: 0, sx: 1, sy: 1, rot: 0 };
    // A double hop for everyone…
    m.bob = -Math.abs(Math.sin(p * Math.PI * 2)) * 10 * env;
    // The quantized renderer has no real rotation — rot is a small-angle
    // per-row shear (see drawSpriteQuantized), and a full 2π through it
    // smears the rows across the scene. So the "spin" is a pixel-art
    // pirouette instead: thin to a sliver, show the mirrored side, back.
    const twirl = () => {
      const turn = Math.cos(p * Math.PI * 2);
      m.sx = Math.max(0.15, Math.abs(turn));
      if (turn < 0) this.spinFlip = -1;
    };
    switch (key) {
      case "dog":
      case "child":
        twirl(); // an exuberant full spin
        break;
      case "gremlin":
        m.dx = Math.sin(p * Math.PI * 12) * 4 * env; // a gleeful shimmy
        m.rot = Math.sin(p * Math.PI * 6) * 0.2;
        break;
      case "blob":
        m.sy = 1 + Math.sin(p * Math.PI * 3) * 0.25 * env; // big squash bounce
        m.sx = 1 - Math.sin(p * Math.PI * 3) * 0.18 * env;
        break;
      case "ghost":
        m.dx = Math.sin(p * Math.PI * 2) * 8; // a slow spectral loop
        m.bob = -env * 14 + Math.sin(t * 3) * 2;
        break;
      case "menace":
      case "office":
        m.rot = Math.sin(p * Math.PI * 2) * 0.25; // a dignified little sway
        break;
      default:
        twirl();
    }
    return m;
  }

  /** The age-up body shape: coil down (anticipation), spring up tall through
   *  the flash, then plop back to itself. The white flash + burst are drawn
   *  separately; this just deforms the body so the swap doesn't pop. */
  private evolveMotion(): { bob: number; dx: number; sx: number; sy: number; rot: number } {
    const p = this.evolveP();
    const m = { bob: 0, dx: 0, sx: 1, sy: 1, rot: 0 };
    if (p < 0.35) {
      const a = p / 0.35; // gather: squash down and widen
      m.sy = 1 - a * 0.24;
      m.sx = 1 + a * 0.18;
      m.bob = a * 3;
      m.rot = Math.sin(a * Math.PI * 3) * 0.04; // a held shiver
    } else if (p < 0.6) {
      const env = Math.sin(((p - 0.35) / 0.25) * Math.PI); // launch up and back
      m.sy = 1 + env * 0.3;
      m.sx = 1 - env * 0.16;
      m.bob = -env * 10;
    } else {
      const s = plopSquash((p - 0.6) / 0.4); // arrive: the new form settles in
      m.sy = s.sy;
      m.sx = s.sx;
    }
    return m;
  }

  /**
   * Draw the creature. `dxAct` shifts it, `scaleMul` scales it (acts),
   * `hopY` overrides bob, `deathSquashX/Y` deform for the death pose, and
   * `dy` places it in depth on the ground plane (perspective-scales it too).
   * When idle (no act, no hop override) the ambient motion layer drives it.
   */
  private drawCreature(
    t: number,
    dxAct: number,
    scaleMul: number,
    hopY: number | null,
    deathSquashX?: number,
    deathSquashY?: number,
    dy = 0,
  ): void {
    const ctx = this.ctx;
    const v = this.view;
    const night = isNightSky(v.sky);
    const dark = night && !v.lightsOn;
    const scale = 3 * scaleMul * this.depthScale(dy);
    // Round to a whole buffer pixel like the translate origin below — dy (and
    // so depthScale) crawls continuously while walking, and drawing a
    // fractional-width sprite every frame is what reads as fuzzy on the move;
    // idle rarely triggers it since dy sits still.
    const cw = Math.round(CELL * scale);
    const isGhost = v.key === "ghost";
    const ambient = this.act === null && hopY === null;

    // Per-frame micro-animation flags; motion code below may raise them.
    this.altFrame = false;
    this.forceGlance = 0;
    this.extraAlpha = 1;
    this.spinFlip = 1;

    // Face the way we're moving. Facing derives from *positional* movement
    // only — ambient jitter (tantrum shimmy, shake pulses) never flips it.
    const step = dxAct - this.prevPosDx;
    if (Math.abs(step) > 0.12) {
      this.facing = step > 0 ? 1 : -1;
    }
    this.prevPosDx = dxAct;

    // Idle bob + pulse-driven transforms.
    let bob = hopY !== null ? hopY : Math.sin(t * 2) * 1.5;
    let squashY = deathSquashY ?? 1;
    let squashX = deathSquashX ?? 1;
    let dx = dxAct;
    let rot = 0;

    if (ambient) {
      const m = this.ambientMotion(t, v.key);
      bob = m.bob;
      dx += m.dx;
      squashX *= m.sx;
      squashY *= m.sy;
      rot += m.rot;
    } else {
      // Act context. Any leg of choreography that's actually traveling gets
      // the trot: bounce, a lean into the direction, squash on each landing —
      // so chases and carries read as running, not sliding.
      const moving = hopY === null && !v.asleep && Math.abs(step) > 0.2;
      if (moving) {
        const ph = Math.abs(Math.sin(t * 9));
        bob = trotBob(t);
        squashY *= 1 + ph * 0.08;
        squashX *= 1 - ph * 0.05;
        rot += this.facing * 0.05;
      }
      if (v.asleep) {
        bob = 2;
        squashY = 0.86 + Math.sin(t * 1.1) * 0.015;
        squashX = 1.1;
      }
      if (isGhost && hopY === null && !moving) {
        bob = Math.sin(t * 1.6) * 3 - 5;
      }
    }

    const pdt = (performance.now() - this.pulseStart) / 1000;
    if (this.pulse !== "none" && pdt < 0.6 && !this.evolving()) {
      const p = pdt / 0.6;
      if (this.pulse === "happy" || this.pulse === "eat" || this.pulse === "love") {
        bob -= Math.abs(Math.sin(p * Math.PI * 3)) * 6;
        squashY *= 1 + Math.sin(p * Math.PI * 2) * 0.08;
      } else if (this.pulse === "shake") {
        dx += Math.sin(p * Math.PI * 8) * 4;
      } else if (this.pulse === "nudge") {
        // the smallest acknowledgment: a single squish, no fanfare
        squashY *= 1 - Math.sin(p * Math.PI) * 0.08;
        squashX *= 1 + Math.sin(p * Math.PI) * 0.05;
      } else if (this.pulse === "evolve") {
        rot = Math.sin(p * Math.PI * 6) * 0.15;
        squashX *= 1 + Math.sin(p * Math.PI * 4) * 0.1;
      }
    } else if (v.key === "egg" && ambient) {
      // Egg rocks periodically.
      rot = Math.sin(t * 1.5) * 0.06;
    }

    this.curDx = dx;
    this.curDy = dy;
    const groundY = this.floorY + dy;

    // A mole doesn't sleep on the grass — it digs in. Once the loaf-settle has
    // landed it sinks straight down through the floor, clipped at the soil line
    // so it vanishes into the earth rather than drawing over the meadow, and the
    // displaced dirt piles into a molehill on top. The Zzz are anchored to the
    // ground rather than the sprite, so they go on drifting up out of the mound
    // and the burrow still reads as sleep and not as a pet that despawned.
    const burrow = v.key === "mole" ? this.burrowAmount() : 0;
    const soilY = Math.round(groundY + 12); // where the feet meet the earth
    bob += burrow * (cw + 2);

    // --- Face life: quirk-driven glances only (no idle blink/glance jitter) -
    let sprite = this.creatureCanvas;
    if (v.asleep) {
      if (performance.now() < this.crackEyeUntil) {
        sprite = this.frames.peek; // poked — one eye cracks open
      }
    } else if (v.key !== "egg") {
      if (performance.now() < this.patSquintUntil) {
        sprite = this.frames.blink; // eyes shut, savouring the pat
      } else if (this.altFrame) {
        sprite = this.frames.alt;
      } else if (this.forceGlance !== 0) {
        sprite = this.forceGlance === -1 ? this.frames.glanceL : this.frames.glanceR;
      }
    }

    // Soft shadow (fainter under a hovering ghost). While perched, the ground
    // shadow would fall through the stump's trunk — so blend it into a small
    // contact shadow on the sawn top, following the feet up off the grass
    // (sitdown/situp) and settling onto the wood (sit). `s` runs 0 = on the
    // grass → 1 = resting on the cut, read straight off how far the seat lift
    // has carried the feet.
    const shW = cw * squashX * (isGhost ? 0.5 : 0.7);
    // Moonlit ground gives a softer, cooler-toned shadow than daylight's hard black.
    const shRgb = dark ? "12,10,36" : "0,0,0";
    // Nothing casts a shadow on ground it's underneath — fade it out as it digs.
    const shMul = (dark ? 0.65 : 1) * (1 - burrow);
    const seated =
      ambient &&
      (this.wanderPhase === "sitdown" ||
        this.wanderPhase === "sit" ||
        this.wanderPhase === "situp");
    if (seated) {
      const sb = this.seatBob(squashY, cw);
      const s = sb !== 0 ? Math.max(0, Math.min(1, bob / sb)) : 1;
      if (s < 1) {
        // still near the grass: a ground shadow that shrinks and fades away
        ctx.fillStyle = `rgba(${shRgb},${0.3 * shMul * (1 - s)})`;
        const w = shW * (1 - s * 0.45);
        ctx.fillRect(Math.round(CREATURE_X + dx - w / 2), Math.round(groundY + 6), Math.round(w), 3);
      }
      if (s > 0) {
        // landed on the cut: a small contact shadow, hard-edged like the wood
        // it sits on and tucked inside the rim, right under the feet
        ctx.fillStyle = `rgba(${shRgb},${0.22 * shMul * s})`;
        const scx = Math.round(CREATURE_X + dx);
        const sy = this.floorY + STUMP_SEAT_TOP_DY;
        ctx.fillRect(scx - 4, sy - 1, 9, 1);
        ctx.fillRect(scx - 5, sy, 11, 1);
      }
    } else {
      ctx.fillStyle = isGhost
        ? `rgba(${shRgb},${0.16 * shMul})`
        : `rgba(${shRgb},${0.3 * shMul})`;
      ctx.fillRect(
        Math.round(CREATURE_X + dx - shW / 2),
        Math.round(groundY + 6),
        Math.round(shW),
        3,
      );
    }

    const baseY = groundY - cw + 12;
    // The egg never travels, so it never flips.
    const flip = v.key === "egg" ? 1 : this.facing * this.spinFlip;
    // Snap the draw origin to the buffer's integer pixel grid. Drawing the
    // 3×-scaled sprite at a fractional origin makes its pixels crawl frame to
    // frame (a shimmer) — invisible while it's traveling across the scene, but
    // the *only* motion when it's idling in place, where it reads as jitter.
    const cx = Math.round(CREATURE_X + dx);
    // Anchor at the feet so vertical squash reads as sitting into the ground
    // instead of floating up off it.
    const feetY = Math.round(baseY + cw + bob);
    // Clip to the soil line while it's underground: the sprite is *below* the
    // meadow now, and without this it would draw straight over the grass.
    if (burrow > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, SCENE_W, soilY);
      ctx.clip();
    }
    this.drawSpriteQuantized(
      sprite,
      cx,
      feetY,
      cw * squashX,
      cw * squashY,
      rot,
      flip,
      this.extraAlpha, // ghost flicker
    );
    // The evolve flash: a pure-white silhouette bloomed over the sprite at the
    // peak of the transform — whatever the frame, old or new, it's just white,
    // so the stage swap underneath never shows.
    const flash = this.evolveFlash();
    if (flash > 0) {
      this.drawSpriteQuantized(
        this.whiteFrame(sprite),
        cx,
        feetY,
        cw * squashX,
        cw * squashY,
        rot,
        flip,
        this.extraAlpha * flash,
      );
    }
    // Drop the soil-line clip, then pile the earth on top of it.
    if (burrow > 0) {
      ctx.restore();
      drawMolehill(this.ctx, cx, soilY, burrow, dark, night);
    }
  }

  /**
   * How far the mole is into the earth: 0 = standing on the grass, 1 = fully
   * under, with only its molehill left on the surface. It digs in a beat after
   * the loaf-settle lands (so you see it flatten, *then* dig), and climbs back
   * out a little quicker than it went down.
   */
  private burrowAmount(): number {
    // Still walking back to the molehill — sleepStart hasn't been stamped for
    // this nap yet (see updateWander), so the elapsed-since-sleep math below
    // would divide against whatever it was left at (or -Infinity, the very
    // first nap), reading as "long since asleep" and popping it underground
    // before it's even home.
    if (this.wanderPhase === "walk") return 0;
    const ease = (q: number): number => {
      const c = Math.max(0, Math.min(1, q));
      return c * c * (3 - 2 * c);
    };
    const since = (performance.now() - (this.view.asleep ? this.sleepStart : this.wakeStart)) / 1000;
    // wakeStart is -Infinity until the first wake, which lands this at 0 — an
    // awake mole that has never slept is simply on the surface, as it should be.
    return this.view.asleep ? ease((since - 0.7) / 1.2) : ease(1 - since / 0.8);
  }

  /**
   * Draw a sprite frame deformed only on the pixel grid. Continuous
   * ctx.scale/rotate resamples the 16×16 art off-grid at this buffer size —
   * one eye lands on 3 buffer px while its twin gets 2, and rotation shears
   * stray pixels off the outline. Instead, every source row is drawn as its
   * own strip: squash varies strip heights by ±1px (no row of anatomy can
   * ever drop out), each strip is an integer-aligned axis-aligned drawImage
   * (nearest-neighbor sampling of those is mirror-symmetric, so paired
   * features like eyes always come out equal), and rotation becomes an
   * integer per-row shear — the pixel-art lean. `cx` is the horizontal
   * center, `feetY` the bottom edge, `w`/`h` the desired size in buffer px.
   */
  private drawSpriteQuantized(
    sprite: HTMLCanvasElement,
    cx: number,
    feetY: number,
    w: number,
    h: number,
    rot: number,
    flip: number,
    alpha: number,
  ): void {
    const ctx = this.ctx;
    const src = flip < 0 ? this.mirrorFrame(sprite) : sprite;
    const sw = src.width;
    const sh = src.height;
    const dw = Math.max(1, Math.round(w));
    const dh = Math.max(1, Math.round(h));
    const left = Math.round(cx - dw / 2);
    const top = feetY - dh;
    const prevAlpha = ctx.globalAlpha;
    if (alpha < 1) ctx.globalAlpha = prevAlpha * alpha;
    // The shear only reads as a lean at small angles — clamp so no caller
    // can ever smear the rows across the scene (a spin must be a flip
    // sequence instead; see flourishMotion's twirl).
    const lean = Math.max(-0.35, Math.min(0.35, rot));
    if (lean === 0 && dh >= sh) {
      ctx.drawImage(src, left, top, dw, dh);
    } else {
      // Rotation is world-space (never mirrored with the sprite), matching
      // the old ctx.rotate-before-flip order — callers bake facing into rot.
      const pivot = top + dh / 2;
      for (let r = 0; r < sh; r++) {
        const y0 = Math.round((r * dh) / sh);
        const y1 = Math.round(((r + 1) * dh) / sh);
        if (y1 <= y0) continue; // only when squashed below 1px per row
        const shear = lean ? Math.round(-lean * (top + (y0 + y1) / 2 - pivot)) : 0;
        ctx.drawImage(src, 0, r, sw, 1, left + shear, top + y0, dw, y1 - y0);
      }
    }
    ctx.globalAlpha = prevAlpha;
  }

  /** A horizontally mirrored copy of a sprite frame, cached per source —
   *  flipping via a prebuilt canvas keeps the scene draw free of transforms,
   *  so every blit stays on the integer pixel grid. */
  private mirrorFrame(src: HTMLCanvasElement): HTMLCanvasElement {
    let m = this.mirrorCache.get(src);
    if (!m) {
      m = document.createElement("canvas");
      m.width = src.width;
      m.height = src.height;
      const c = m.getContext("2d")!;
      c.translate(src.width, 0);
      c.scale(-1, 1);
      c.drawImage(src, 0, 0);
      this.mirrorCache.set(src, m);
    }
    return m;
  }

  /** Whitness of the evolve flash, 0..1, peaking as the new form springs up. */
  private evolveFlash(): number {
    if (!this.evolving()) return 0;
    const p = this.evolveP();
    if (p < 0.2 || p > 0.72) return 0;
    return Math.sin(((p - 0.2) / 0.52) * Math.PI); // 0→1→0 across the peak
  }

  /** A pure-white copy of a sprite frame (its silhouette), cached per source. */
  private whiteFrame(src: HTMLCanvasElement): HTMLCanvasElement {
    let w = this.whiteCache.get(src);
    if (!w) {
      w = document.createElement("canvas");
      w.width = src.width;
      w.height = src.height;
      const c = w.getContext("2d")!;
      c.drawImage(src, 0, 0);
      c.globalCompositeOperation = "source-atop"; // paint only where opaque
      c.fillStyle = "#ffffff";
      c.fillRect(0, 0, w.width, w.height);
      this.whiteCache.set(src, w);
    }
    return w;
  }

  /** The evolve sparkle burst: a ring of sparks that blooms outward and up as
   *  the new form settles, drawn over the creature. */
  private drawEvolveBurst(t: number): void {
    const p = this.evolveP();
    if (p < 0.4) return;
    const q = (p - 0.4) / 0.6; // 0→1 through the settle
    const cx = CREATURE_X + this.curDx;
    const cy = this.floorY + this.curDy - 14;
    const n = 7;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + p * 1.5;
      const r = 4 + q * 16;
      drawSparkle(this.ctx, 
        Math.round(cx + Math.cos(a) * r),
        Math.round(cy + Math.sin(a) * r * 0.7 - q * 4),
        t * 6 + i,
      );
    }
  }
}
