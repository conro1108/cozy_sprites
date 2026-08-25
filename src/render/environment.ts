// The meadow itself, minus anything that moves: hill geometry, the sky's
// palettes and twilight ramps, cloud shapes, and the per-season ground colors.
// Pure data and pure functions — nothing here knows about the animation loop.

import type { SkyPhase } from "../pet/types";

export const SCENE_W = 112; // fixed content width; height adapts to the stage

// Distant hill ridge: a gently rolling line of evenly spaced, identical
// mounds — one soft cosine, so every peak has the same low, smooth crown.
// Rendered as solid columns down to the floor (see draw), so it reads as one
// continuous silhouette at the meadow's pixel density. HILL_MIN_H is the
// lowest point of that silhouette; the sky's horizon band is sized to match so
// the hills always mask it fully and no lighter seam shows in the valleys.
export const HILL_PERIOD = 38; // px between mound peaks (three across the 112px scene)
export const HILL_PEAK_X = 18; // x of the first peak (peaks at 18/56/94, edges in valleys)
export function hillHeightAt(x: number): number {
  const p = (2 * Math.PI * (x - HILL_PEAK_X)) / HILL_PERIOD;
  return 14 + 4 * Math.cos(p);
}
export const HILL_MIN_H = (() => {
  let min = Infinity;
  for (let x = 0; x < SCENE_W; x++) min = Math.min(min, hillHeightAt(x));
  return Math.floor(min);
})();

// Sun and moon as round pixel discs — half-widths per 1px row, same technique
// as the mushroom cap so the sky bodies read at the meadow's density instead of
// the old hard squares. The moon draws this disc twice: once lit, once in the
// sky color offset sideways to carve the crescent.
export const SUN_ROWS: [number, number][] = [
  [-4, 2],
  [-3, 3],
  [-2, 4],
  [-1, 4],
  [0, 4],
  [1, 4],
  [2, 4],
  [3, 3],
  [4, 2],
];
export const MOON_ROWS: [number, number][] = [
  [-3, 2],
  [-2, 3],
  [-1, 3],
  [0, 3],
  [1, 3],
  [2, 3],
  [3, 2],
];

// --- Twilight ----------------------------------------------------------------
// Dusk and dawn (the hour either side of night) trade the flat sky for a ramp:
// color stops from zenith (0) to horizon (1), interpolated one 1px row at a
// time. Rows, not a canvas gradient — browsers dither gradient fills, and at
// this buffer size the dither speckle survives the upscale and reads as noise.
// Dusk sinks the sun behind the right-hand hill peak and dawn floats it back up
// over the left one, so the sun tracks left→right across the day.
export type SkyStop = [number, [number, number, number]];
export const TWILIGHT_SKY: Record<"dusk" | "dawn", SkyStop[]> = {
  dusk: [
    [0, [43, 37, 82]], // the night indigo it's about to become
    [0.3, [82, 52, 110]],
    [0.55, [141, 72, 110]],
    [0.75, [206, 106, 86]],
    [0.9, [235, 150, 84]],
    [1, [246, 199, 120]], // molten gold on the horizon
  ],
  dawn: [
    [0, [38, 41, 92]], // the night, not quite let go
    [0.3, [77, 74, 134]],
    [0.55, [125, 98, 152]],
    [0.75, [206, 124, 138]],
    [0.9, [233, 163, 146]],
    [1, [246, 208, 168]], // pale peach, still cold out
  ],
};
export const TWILIGHT_CLOUD: Record<"dusk" | "dawn", string> = {
  dusk: "#f2a078", // lit from below, salmon
  dawn: "#eeb2b6", // barely pink
};
// dy hangs the sun off the floor line: the hill peaks reach 18px, so a sun
// centered just above that is bitten into by the ridge. The core has to fight
// the gradient's own glow at the horizon — a sun the same gold as the sky it
// sets into simply disappears — so dusk burns orange and dawn goes near-white.
export const TWILIGHT_SUN: Record<
  "dusk" | "dawn",
  { x: number; dy: number; core: string; rim: string; glow: string }
> = {
  dusk: { x: 94, dy: -21, core: "#ef6a3d", rim: "#ffb877", glow: "255,130,60" },
  dawn: {
    x: 18,
    dy: -18,
    core: "#ffdc8a",
    rim: "#fff6d4",
    glow: "255,205,150",
  },
};

/** The sky's color at row `y` of `h`, interpolated between the stops. */
export function twilightRow(stops: SkyStop[], y: number, h: number): string {
  const p = h > 1 ? y / (h - 1) : 0;
  let i = 1;
  while (i < stops.length - 1 && p > stops[i][0]) i++;
  const [p0, c0] = stops[i - 1];
  const [p1, c1] = stops[i];
  const k = p1 === p0 ? 0 : (p - p0) / (p1 - p0);
  const mix = (a: number, b: number) => Math.round(a + (b - a) * k);
  return `rgb(${mix(c0[0], c1[0])},${mix(c0[1], c1[1])},${mix(c0[2], c1[2])})`;
}

// Cloud variants — each a set of [dx, dy, w, h] puffs riding on a base, so none
// read flat. A drifting cloud re-rolls which variant (and how high it floats)
// every time it wraps the sky, so it's never the same two clouds twice.
export const CLOUD_SHAPES: [number, number, number, number][][] = [
  [
    [0, 2, 16, 3],
    [3, 0, 7, 3],
    [10, 1, 5, 2],
  ], // broad, three soft humps
  [
    [0, 2, 12, 3],
    [2, 0, 6, 3],
    [7, 0, 5, 3],
  ], // compact double puff
  [
    [1, 2, 9, 2],
    [2, 0, 6, 3],
    [4, -1, 3, 2],
  ], // tall little tuft
  [
    [0, 3, 17, 2],
    [1, 1, 5, 2],
    [6, 0, 6, 3],
    [12, 1, 5, 2],
  ], // long, rolling humps
];

/** Is the ground in darkness? Dawn is still night as far as the meadow's
 *  palette (and the pet's sleep) is concerned — only the sky knows better. */
export function isNightSky(sky: SkyPhase): boolean {
  return sky === "night" || sky === "dawn";
}

/** Cheap deterministic 0..1 hash of an integer — picks a cloud's look/height
 *  per drift cycle without any stored state. */
export function cloudHash(n: number): number {
  const s = Math.sin(n * 12.9898) * 43758.5453;
  return s - Math.floor(s);
}

// --- Seasons ------------------------------------------------------------------
// The meadow's ground palette per season (matches ui/season.ts's Season).
// The green seasons share one moonlit night ramp — moonlight flattens color
// anyway, and a full per-season night table isn't worth it for a scene most
// players see dimmed. Winter is the exception: snow can't read as green
// grass, so it gets its own night and dark rows, paler than the rest — snow
// glows under the moon. Summer is the meadow as it always was.
export type Season = "spring" | "summer" | "fall" | "winter";
export type GroundPalette = { hills: string; grass: string; tuft: string };
export const SEASON_GROUND: Record<Season, GroundPalette> = {
  spring: { hills: "#8ec572", grass: "#b2d878", tuft: "#98c463" },
  summer: { hills: "#7ab35e", grass: "#9cc85a", tuft: "#84b348" },
  fall: { hills: "#a89a52", grass: "#c9ae5c", tuft: "#a88e46" },
  // Winter hills sit halfway between the old pale blue and the snow ground, so
  // they read as snow-covered rises against the sky instead of dissolving into
  // it (the old #c2d4e2 was a hair off the day horizon band, #cfeef8).
  winter: { hills: "#d8e4ed", grass: "#edf3f7", tuft: "#d4e0e8" },
};

// The worn dirt patch is the same tan year-round (dirt is just dirt) — except
// in fall, when the whole meadow turns dirt-gold and the patch would vanish
// into it. Fall shows the damp, trodden earth *under* the dry grass instead,
// which reads dark against the gold.
export const DIRT = "#c9a96a";
export const FALL_DIRT = "#9c6d3c";
export const NIGHT_GROUND: GroundPalette = {
  hills: "#33484a",
  grass: "#3f5a3c",
  tuft: "#38503a",
};
export const DARK_GROUND: GroundPalette = {
  hills: "#22303a",
  grass: "#2c3c2c",
  tuft: "#26342a",
};
export const WINTER_NIGHT_GROUND: GroundPalette = {
  hills: "#45566a",
  grass: "#7d8ba0",
  tuft: "#6e7c92",
};
export const WINTER_DARK_GROUND: GroundPalette = {
  hills: "#2a3542",
  grass: "#4a5364",
  tuft: "#414a5a",
};

/** What each anchor in the flower patch grows this season (see flowerPatch). */
export type FlowerKind = "bloom" | "sprout" | "drytuft" | "berries" | "stubble";
