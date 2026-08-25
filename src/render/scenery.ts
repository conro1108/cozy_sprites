// Stateless props and backdrop for the meadow: fence, stump, lantern, sky,
// weather, flowers, and the small pickups/effects the acts scatter about.
// Every drawer takes the buffer's ctx (plus floorY / view where it needs
// them) and paints on the integer pixel grid — no scene state lives here.

import {
  SCENE_W,
  HILL_MIN_H,
  SUN_ROWS,
  MOON_ROWS,
  TWILIGHT_SKY,
  TWILIGHT_CLOUD,
  TWILIGHT_SUN,
  twilightRow,
  CLOUD_SHAPES,
  cloudHash,
  isNightSky,
  type FlowerKind,
} from "./environment";
import type { SceneView } from "./scene";

/** A pixel Z at unit size `s` (1 = 4×4) — kept small so it sits in the same
 *  register as the tiny hearts. The diagonal needs two steps to read as a Z
 *  and not an H. */
export function drawZ(ctx: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  ctx.fillStyle = "#e9e2ff";
  ctx.fillRect(x, y, 4 * s, s);
  ctx.fillRect(x + 2 * s, y + s, s, s);
  ctx.fillRect(x + s, y + 2 * s, s, s);
  ctx.fillRect(x, y + 3 * s, 4 * s, s);
}

export function drawTinyHeart(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.fillStyle = "#ff5c7a";
  ctx.fillRect(x, y, 1, 1);
  ctx.fillRect(x + 2, y, 1, 1);
  ctx.fillRect(x, y + 1, 3, 1);
  ctx.fillRect(x + 1, y + 2, 1, 1);
}

/** A little music note in warm gold — the sung counterpart to the Zzz. A
 *  single eighth note (♪) or a beamed pair (♫) for variety across the trail. */
export function drawNote(ctx: CanvasRenderingContext2D, x: number, y: number, beamed: boolean): void {
  ctx.fillStyle = "#ffdf7a";
  if (beamed) {
    ctx.fillRect(x, y, 6, 1); // beam across the top
    ctx.fillRect(x, y + 1, 1, 4); // left stem
    ctx.fillRect(x + 5, y + 1, 1, 4); // right stem
    ctx.fillRect(x - 1, y + 4, 2, 2); // left notehead
    ctx.fillRect(x + 4, y + 4, 2, 2); // right notehead
  } else {
    ctx.fillRect(x + 3, y, 1, 5); // stem
    ctx.fillRect(x + 4, y, 2, 1); // flag
    ctx.fillRect(x + 4, y + 1, 1, 1); // flag curl
    ctx.fillRect(x + 1, y + 4, 3, 2); // notehead
  }
}

export function drawFence(ctx: CanvasRenderingContext2D, floorY: number, dark: boolean, night: boolean): void {
  const FLOOR_Y = floorY;
  ctx.fillStyle = dark ? "#3a2f28" : night ? "#5c4a38" : "#a97b50";
  for (let x = 88; x <= 109; x += 7) {
    ctx.fillRect(x, FLOOR_Y - 8, 3, 14);
    ctx.fillStyle = dark ? "#332a24" : night ? "#524234" : "#96683f";
    ctx.fillRect(x, FLOOR_Y - 8, 3, 2); // post cap
    ctx.fillStyle = dark ? "#3a2f28" : night ? "#5c4a38" : "#a97b50";
  }
  ctx.fillRect(86, FLOOR_Y - 5, 26, 2);
  ctx.fillRect(86, FLOOR_Y + 1, 26, 2);
}

export function drawStump(ctx: CanvasRenderingContext2D, floorY: number, dark: boolean, night: boolean): void {
  const cx = 15; // footprint center — drives STUMP_SEAT_DX
  const top = floorY + 3; // the sawn cut; perched feet land here (STUMP_SEAT_TOP_DY)
  const bark = dark ? "#3f3128" : night ? "#5e4634" : "#8a5a3c";
  const barkDark = dark ? "#33281f" : night ? "#4e3a2c" : "#75482e";
  const wood = dark ? "#4f3e32" : night ? "#77593e" : "#c99a64";
  const ring = dark ? "#3f3126" : night ? "#5e4630" : "#a5764a";
  // Everything here is hand-placed on integer rows — fillRect only, no
  // ellipse — so the stump stays hard-edged pixel art like the rest of the
  // meadow. `oval` paints a run-length table of [dy, x, width] rows measured
  // from the cut, which is how the round shapes keep their crisp outline.
  const oval = (rows: [number, number, number][]) => {
    for (const [dy, x, w] of rows) ctx.fillRect(x, top + dy, w, 1);
  };

  // Trunk: a chunky bark barrel that splays into roots at its base.
  ctx.fillStyle = bark;
  ctx.fillRect(6, top + 1, 19, 9); // barrel
  ctx.fillStyle = barkDark;
  ctx.fillRect(10, top + 5, 1, 6); // grooves down the bark
  ctx.fillRect(15, top + 5, 1, 6);
  ctx.fillRect(20, top + 5, 1, 6);
  ctx.fillRect(6, top + 5, 1, 6); // shaded barrel edges
  ctx.fillRect(24, top + 5, 1, 6);

  // Roots: a few asymmetric humps of different widths spreading off the base
  // into the turf — a broad one sprawling left, a narrower one kicking right,
  // a small nub between, and one knuckly root crossing down in front. Warm
  // bark with barkDark seams, so it grips the grass instead of ending in a step.
  ctx.fillStyle = bark;
  // broad left root
  ctx.fillRect(4, top + 8, 3, 1);
  ctx.fillRect(3, top + 9, 5, 1);
  ctx.fillRect(2, top + 10, 7, 1);
  ctx.fillRect(3, top + 11, 5, 1);
  ctx.fillRect(4, top + 12, 3, 1);
  // narrower right root
  ctx.fillRect(22, top + 8, 3, 1);
  ctx.fillRect(22, top + 9, 5, 1);
  ctx.fillRect(22, top + 10, 6, 1);
  ctx.fillRect(24, top + 11, 3, 1);
  // small root nub tucked between, further back
  ctx.fillRect(17, top + 10, 5, 1);
  ctx.fillRect(18, top + 11, 3, 1);
  // the front root: knuckles down over the base into the grass
  ctx.fillRect(10, top + 9, 6, 1);
  ctx.fillRect(10, top + 10, 7, 1);
  ctx.fillRect(11, top + 11, 5, 1);
  ctx.fillRect(12, top + 12, 3, 1);
  ctx.fillRect(12, top + 13, 2, 1);
  ctx.fillStyle = barkDark;
  ctx.fillRect(9, top + 9, 1, 3);   // crevice between the left and front roots
  ctx.fillRect(16, top + 10, 1, 1); // front root's shaded right shoulder
  ctx.fillRect(15, top + 11, 1, 1);
  ctx.fillRect(22, top + 10, 1, 1); // crease between the nub and the right root
  ctx.fillRect(7, top + 10, 1, 1);  // little shadow within the left root

  // The sawn top: a fat bark-rimmed oval of pale wood. A shadow row under the
  // front lip lifts the seat proud of the barrel; a single growth ring and a
  // heartwood pith give it the classic cut-log read.
  ctx.fillStyle = bark;
  oval([
    [-4, 11, 9],
    [-3, 9, 13],
    [-2, 8, 15],
    [-1, 6, 19],
    [0, 6, 19],
    [1, 6, 19],
    [2, 7, 17],
    [3, 9, 13],
    [4, 11, 9],
  ]);
  ctx.fillStyle = barkDark;
  oval([[3, 9, 13]]); // the overhang's shadow
  ctx.fillStyle = wood;
  oval([
    [-3, 10, 11],
    [-2, 8, 15],
    [-1, 7, 17],
    [0, 7, 17],
    [1, 8, 15],
    [2, 10, 11],
  ]);
  ctx.fillStyle = ring;
  oval([
    [-2, 11, 9],
    [-1, 10, 11],
    [0, 11, 9],
  ]);
  ctx.fillStyle = wood;
  oval([
    [-2, 13, 5],
    [-1, 12, 7],
    [0, 13, 5],
  ]);
  ctx.fillStyle = ring;
  ctx.fillRect(cx - 1, top - 1, 2, 1); // heartwood pith
}

export function drawLantern(ctx: CanvasRenderingContext2D, floorY: number, t: number, dark: boolean, v: SceneView): void {
  const night = isNightSky(v.sky);
  const lx = 32;
  const top = floorY - 40; // taller: the lantern is the heart of the clearing
  const lit = v.lightsOn;
  // a soft halo right around the glass, day or night, whenever it's lit
  if (lit) {
    const g = ctx.createRadialGradient(lx + 1, top + 7, 2, lx + 1, top + 7, 16);
    g.addColorStop(0, night ? "rgba(255,223,142,0.55)" : "rgba(255,233,163,0.35)");
    g.addColorStop(1, "rgba(255,223,142,0)");
    ctx.fillStyle = g;
    ctx.fillRect(lx - 16, top - 10, 34, 34);
  }
  // post
  ctx.fillStyle = dark ? "#2e2620" : "#6e5138";
  ctx.fillRect(lx, top + 13, 3, 31);
  ctx.fillStyle = dark ? "#241f1a" : "#5c4230";
  ctx.fillRect(lx - 2, floorY + 2, 7, 2); // base plate
  // lantern box — bigger glass, proper frame
  ctx.fillStyle = dark ? "#241f1a" : "#4a3527";
  ctx.fillRect(lx - 3, top, 9, 13);
  ctx.fillStyle = lit ? (night ? "#ffdf8e" : "#f5e6bc") : "#3a3448";
  ctx.fillRect(lx - 2, top + 1, 7, 11);
  if (lit) {
    // the flame itself, flickering
    const fl = Math.sin(t * 7) > -0.6;
    ctx.fillStyle = "#fff3c8";
    ctx.fillRect(lx, top + (fl ? 4 : 5), 3, fl ? 5 : 4);
    ctx.fillStyle = "#ffb84a";
    ctx.fillRect(lx + 1, top + 7, 1, 2);
  }
  // cap + finial
  ctx.fillStyle = dark ? "#241f1a" : "#4a3527";
  ctx.fillRect(lx - 4, top - 2, 11, 2);
  ctx.fillRect(lx, top - 4, 3, 2);
}

/**
 * The sky, in four hours: flat blue by day, flat indigo by night, and a
 * painted ramp at dusk and dawn (TWILIGHT_SKY). The twilight sun hangs low
 * enough that the hills — drawn after this — bite into it, so it reads as
 * setting behind the ridge rather than pasted on it.
 */
export function drawSky(ctx: CanvasRenderingContext2D, floorY: number, view: SceneView, t: number, dark: boolean): void {
  const sky = view.sky;
  const FLOOR_Y = floorY;

  if (sky === "dusk" || sky === "dawn") {
    const stops = TWILIGHT_SKY[sky];
    for (let y = 0; y < FLOOR_Y; y++) {
      ctx.fillStyle = twilightRow(stops, y, FLOOR_Y);
      ctx.fillRect(0, y, SCENE_W, 1);
    }
    // The sun, half-drowned in the ridge, with the air glowing around it.
    const sun = TWILIGHT_SUN[sky];
    const cy = FLOOR_Y + sun.dy;
    const glow = ctx.createRadialGradient(sun.x, cy, 2, sun.x, cy, 34);
    glow.addColorStop(0, `rgba(${sun.glow},0.38)`);
    glow.addColorStop(1, `rgba(${sun.glow},0)`);
    ctx.fillStyle = glow;
    ctx.fillRect(sun.x - 34, cy - 34, 68, 68);
    ctx.fillStyle = sun.core;
    fillDisc(ctx, sun.x, cy, SUN_ROWS);
    ctx.fillStyle = sun.rim; // the lit upper edge
    ctx.fillRect(sun.x - 2, cy - 4, 5, 1);
    // First stars out / last stars left, depending which way the hour runs.
    ctx.fillStyle = sky === "dusk" ? "#d8d4f0" : "#cdd2ee";
    for (const [sx, sy] of [
      [22, 9],
      [58, 6],
      [74, 15],
    ]) {
      if (Math.sin(t * 1.4 + sx) > -0.1) ctx.fillRect(sx, sy, 1, 1);
    }
    ctx.fillStyle = TWILIGHT_CLOUD[sky]; // clouds lit from underneath
    drawClouds(ctx, t);
    return;
  }

  const night = sky === "night";
  // A wet day flattens the blue into overcast gray; night skies keep their
  // own colors and let the falling pixels carry the weather.
  const overcast = !night && view.weather && view.weather !== "clear";
  ctx.fillStyle = dark ? "#141232" : night ? "#2b2552" : overcast ? "#9cc0cd" : "#a8dcec";
  ctx.fillRect(0, 0, SCENE_W, FLOOR_Y);
  ctx.fillStyle = dark ? "#1d1940" : night ? "#3a3462" : overcast ? "#bcd6dd" : "#cfeef8";
  ctx.fillRect(0, FLOOR_Y - HILL_MIN_H, SCENE_W, HILL_MIN_H);

  if (night) {
    // moon + twinkling stars
    ctx.fillStyle = "#f3edd0";
    fillDisc(ctx, 92, 13, MOON_ROWS);
    // Carve the crescent: the same disc in the sky color, nudged right.
    ctx.fillStyle = dark ? "#141232" : "#2b2552";
    fillDisc(ctx, 95, 13, MOON_ROWS);
    ctx.fillStyle = "#fff";
    const stars = [
      [10, 14],
      [26, 30],
      [44, 10],
      [62, 24],
      [78, 42],
      [18, 46],
      [98, 34],
    ];
    for (const [sx, sy] of stars) {
      if (Math.sin(t * 2 + sx) > -0.3) ctx.fillRect(sx, sy, 1, 1);
    }
  } else if (overcast) {
    // No sun today — just heavier, grayer clouds sitting on the light.
    ctx.fillStyle = "#dde3e7";
    drawClouds(ctx, t);
  } else {
    // sun + drifting clouds
    ctx.fillStyle = "#ffe9a3";
    fillDisc(ctx, 94, 12, SUN_ROWS);
    ctx.fillStyle = "#fff2c8"; // top-left glint
    ctx.fillRect(91, 9, 3, 1);
    ctx.fillRect(92, 8, 2, 1);
    ctx.fillStyle = "#ffffff";
    drawClouds(ctx, t);
  }
}

/** Fill a round pixel disc from 1px rows (half-width per row). The current
 *  fill style is used, so the moon can paint one disc lit and another in the
 *  sky color to carve its crescent. */
export function fillDisc(ctx: CanvasRenderingContext2D, cx: number, cy: number, rows: [number, number][]): void {
  const rx = Math.round(cx);
  const ry = Math.round(cy);
  for (const [dy, hw] of rows) ctx.fillRect(rx - hw, ry + dy, hw * 2 + 1, 1);
}

/** Two clouds drifting at different speeds. Each wrap of the sky re-rolls the
 *  cloud's shape and height (keyed off the wrap count), so the sky keeps
 *  changing instead of looping the same pair. x is integer-snapped for crisp
 *  pixels; the two tracks keep to an upper and lower band so they don't stack. */
export function drawClouds(ctx: CanvasRenderingContext2D, t: number): void {
  const span = SCENE_W + 30;
  const tracks = [
    { speed: 3, phase: 0, yMin: 10, yRange: 14 }, // faster, high
    { speed: 2, phase: 60, yMin: 26, yRange: 20 }, // slower, low
  ];
  tracks.forEach((tr, k) => {
    const travel = t * tr.speed + tr.phase;
    const cycle = Math.floor(travel / span);
    const x = Math.round((travel % span) - 20);
    const shape = CLOUD_SHAPES[Math.floor(cloudHash(cycle * 2 + k * 101) * CLOUD_SHAPES.length)];
    const y = tr.yMin + Math.floor(cloudHash(cycle * 7 + k * 13) * tr.yRange);
    for (const [dx, dy, w, h] of shape) ctx.fillRect(x + dx, y + dy, w, h);
  });
}

/** Straight pixel rain: staggered 1×3 streaks at slightly varied speeds. */
export function drawRain(ctx: CanvasRenderingContext2D, sh: number, t: number): void {
  const H = sh;
  ctx.fillStyle = "rgba(182,212,236,0.7)";
  for (let i = 0; i < 26; i++) {
    const speed = 95 + (i % 5) * 9;
    const x = (i * 41 + 7) % SCENE_W;
    const y = Math.round((t * speed + i * 57) % (H + 8)) - 8;
    ctx.fillRect(x, y, 1, 3);
  }
}

/** Slow single-pixel snow, each flake on its own gentle sway. */
export function drawSnow(ctx: CanvasRenderingContext2D, sh: number, t: number): void {
  const H = sh;
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  for (let i = 0; i < 22; i++) {
    const speed = 11 + (i % 4) * 3;
    const drift = (t * speed + i * 61) % (H + 6);
    const x = Math.round((i * 47 + 11) % SCENE_W + Math.sin(t * 0.9 + i * 1.9) * 3);
    ctx.fillRect(((x % SCENE_W) + SCENE_W) % SCENE_W, Math.round(drift) - 6, 1, 1);
  }
}

export function drawMushroom(ctx: CanvasRenderingContext2D, floorY: number, view: SceneView, dark: boolean, night: boolean): void {
  const mx = 78;
  const my = floorY + 10;
  const cx = mx + 5; // cap center
  // stem
  ctx.fillStyle = dark ? "#8a8478" : "#f0e6d0";
  ctx.fillRect(mx + 3, my, 4, 6);
  // cap: a smooth dome built from single-pixel rows (the stump's oval
  // technique) so it reads at the same density as the stump/dirt patch,
  // instead of the old two flat blocks.
  ctx.fillStyle = dark ? "#7a3a34" : night ? "#a04a40" : "#d95848";
  // Half-widths ease up gently (2,3,4,5,6,6) so the crown rounds off instead
  // of coming to the old near-point.
  const capRows: [number, number][] = [
    [-7, 2],
    [-6, 3],
    [-5, 4],
    [-4, 5],
    [-3, 6],
    [-2, 6],
  ];
  for (const [dy, hw] of capRows) ctx.fillRect(cx - hw, my + dy, hw * 2 + 1, 1);
  ctx.fillStyle = dark ? "#5e2c28" : night ? "#853c34" : "#b8432f";
  ctx.fillRect(cx - 6, my - 1, 13, 1); // shadow where the rim overhangs the stem
  // spots — two rows apart so the cap doesn't read as mirror-symmetric, both
  // tucked inside the dome's red.
  ctx.fillStyle = dark ? "#b0a89a" : "#fdf3e0";
  ctx.fillRect(cx - 4, my - 5, 2, 2);
  ctx.fillRect(cx + 3, my - 3, 2, 2);
  // Winter settles a little snow on the crown (rows mirror capRows' top).
  if ((view.season ?? "summer") === "winter") {
    ctx.fillStyle = dark ? "#8a94a0" : "#f2f6f8";
    ctx.fillRect(cx - 2, my - 7, 5, 1);
    ctx.fillRect(cx - 3, my - 6, 7, 1);
    ctx.fillRect(cx - 4, my - 5, 1, 1);
    ctx.fillRect(cx + 4, my - 5, 1, 1);
  }
}

export function drawFlower(
  ctx: CanvasRenderingContext2D,
  view: SceneView,
  fx: number,
  fy: number,
  color: string,
  kind: FlowerKind,
  t: number,
  dark: boolean,
  night: boolean,
): void {
  const sway = Math.round(Math.sin(t * 1.5 + fx) * 0.6);
  switch (kind) {
    case "bloom": {
      const fall = (view.season ?? "summer") === "fall";
      ctx.fillStyle = dark ? "#2f4a34" : night ? "#4a6a48" : fall ? "#8a9448" : "#5aa85a";
      ctx.fillRect(fx + 1, fy, 1, 4);
      ctx.fillStyle = dark ? "#5c5468" : color;
      ctx.fillRect(fx + sway, fy - 3, 3, 3);
      ctx.fillStyle = dark ? "#78708a" : "#fff7dc";
      ctx.fillRect(fx + 1 + sway, fy - 2, 1, 1);
      return;
    }
    case "sprout": {
      // a new shoot: short stem, two seed leaves, bright growing tip
      ctx.fillStyle = dark ? "#2f4a34" : night ? "#4a6a48" : "#5aa85a";
      ctx.fillRect(fx + 1, fy + 1, 1, 3);
      ctx.fillRect(fx, fy + 1, 1, 1);
      ctx.fillRect(fx + 2, fy + 2, 1, 1);
      ctx.fillStyle = dark ? "#4a6248" : night ? "#5e7e56" : "#94d868";
      ctx.fillRect(fx + 1, fy, 1, 1);
      return;
    }
    case "drytuft": {
      // gone to seed: three dry stalks, the tall one still swaying
      ctx.fillStyle = dark ? "#453d2c" : night ? "#665a3a" : "#b3964a";
      ctx.fillRect(fx, fy + 1, 1, 3);
      ctx.fillRect(fx + 2, fy + 1, 1, 3);
      ctx.fillRect(fx + 1, fy - 1, 1, 5);
      ctx.fillStyle = dark ? "#57503a" : night ? "#837448" : "#e0c274";
      ctx.fillRect(fx, fy, 1, 1);
      ctx.fillRect(fx + 2, fy, 1, 1);
      ctx.fillRect(fx + 1 + sway, fy - 2, 1, 1);
      return;
    }
    case "berries": {
      // a bare twig hung with winterberries — warm red against the snow
      ctx.fillStyle = dark ? "#3f3126" : night ? "#5e4634" : "#6a4a34";
      ctx.fillRect(fx + 1, fy - 3, 1, 7);
      ctx.fillRect(fx, fy - 1, 1, 1);
      ctx.fillRect(fx + 2, fy, 1, 1);
      ctx.fillStyle = dark ? "#6e3038" : night ? "#9c4044" : "#d94a4a";
      ctx.fillRect(fx, fy - 2, 1, 1);
      ctx.fillRect(fx + 2, fy - 1, 1, 1);
      ctx.fillRect(fx + 1, fy - 4, 1, 1);
      return;
    }
    case "stubble": {
      // last year's stems poking through the snow
      ctx.fillStyle = dark ? "#4c4634" : night ? "#6e6448" : "#b3a26a";
      ctx.fillRect(fx, fy + 1, 1, 2);
      ctx.fillRect(fx + 2, fy, 1, 3);
      return;
    }
  }
}

/** Dysentery: a low, spread puddle instead of a tidy coil — wider footprint,
 *  a stray splatter or two, and a wet sheen catching the light. */
export function drawPoopPool(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.fillStyle = "#5c3f24";
  ctx.fillRect(x - 3, y + 1, 15, 2); // the spread base
  ctx.fillRect(x - 1, y, 11, 1); // slightly domed middle
  ctx.fillRect(x - 4, y + 2, 17, 1); // thin outer edge, seeping wider
  ctx.fillRect(x + 12, y, 2, 1); // stray splatter, downwind
  ctx.fillRect(x - 5, y + 1, 1, 1);
  ctx.fillStyle = "#7a5730"; // wet sheen
  ctx.fillRect(x + 1, y, 4, 1);
  ctx.fillRect(x + 6, y + 1, 3, 1);
}

/** A little broom standing on the ground at (x, y). `lean` tips the handle
 *  top by that many px (a stepped pixel diagonal — no rotation, so it stays
 *  on the grid); `squash` ∈ [0,1] presses the bristle fan into the floor,
 *  wider and shorter, as the stroke makes contact. */
export function drawBroom(ctx: CanvasRenderingContext2D, x: number, y: number, lean: number, squash: number): void {
  const bx = Math.round(x);
  const by = Math.round(y);
  const tip = Math.round(lean);
  // Handle: five 2×3 segments stepping from the bristle block up to the tip.
  ctx.fillStyle = "#8a5a3c";
  for (let i = 0; i < 5; i++) {
    const sx = bx + 4 + Math.round((tip * (i + 1)) / 5);
    ctx.fillRect(sx, by - 5 - (i + 1) * 3, 2, 3);
  }
  ctx.fillStyle = "#6e4630"; // knob at the top, catching the tilt
  ctx.fillRect(bx + 4 + tip, by - 21, 2, 2);
  // Bristle fan: squash widens it a px each side and shaves a row off.
  const sq = Math.round(squash);
  const fx = bx - sq;
  const fw = 8 + sq * 2;
  const fh = 7 - sq;
  ctx.fillStyle = "#e8c06a";
  ctx.fillRect(fx, by - 5 + sq, fw, fh);
  ctx.fillStyle = "#f6dfa0"; // light strands ride the fan
  ctx.fillRect(fx + 1, by - 5 + sq, 1, fh - 1);
  ctx.fillRect(fx + 4, by - 5 + sq, 1, fh - 1);
  ctx.fillRect(fx + fw - 2, by - 5 + sq, 1, fh - 1);
  ctx.fillStyle = "#caa050"; // worn tip line at the floor
  ctx.fillRect(fx, by + 2, fw, 1);
}

/** A puff of low dust flung forward from the bristles mid-stroke. */
export function drawSweepDust(ctx: CanvasRenderingContext2D, x: number, y: number, q: number): void {
  ctx.fillStyle = `rgba(240,236,220,${0.6 * (1 - q)})`;
  ctx.fillRect(Math.round(x + q * 7), Math.round(y - 1 - q * 3), 2, 2);
  ctx.fillRect(Math.round(x + 3 + q * 10), Math.round(y - q * 2), 1, 1);
  ctx.fillRect(Math.round(x + 1 + q * 4), Math.round(y + 1 - q * 4), 1, 1);
}

export function drawBall(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.fillStyle = "#a8d84a";
  ctx.fillRect(Math.round(x) - 2, Math.round(y) - 2, 4, 4);
  ctx.fillStyle = "#f0f8d0";
  ctx.fillRect(Math.round(x) - 1, Math.round(y) - 2, 1, 1);
}

/** A single sad sock — what fetch sometimes brings back instead of the ball. */
export function drawSock(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  const rx = Math.round(x);
  const ry = Math.round(y);
  ctx.fillStyle = "#e8e2d0"; // off-white knit
  ctx.fillRect(rx - 2, ry - 4, 4, 5);
  ctx.fillRect(rx - 2, ry + 1, 6, 3); // the foot
  ctx.fillStyle = "#d0492f"; // a jaunty red stripe
  ctx.fillRect(rx - 2, ry - 4, 4, 1);
}

/** A good stick — fetch's other wrong answer. Carried sideways, naturally. */
export function drawStick(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  const rx = Math.round(x);
  const ry = Math.round(y);
  ctx.fillStyle = "#8a5a3c";
  ctx.fillRect(rx - 5, ry, 10, 2);
  ctx.fillRect(rx + 1, ry - 2, 2, 2); // the fork
  ctx.fillStyle = "#5c3d22";
  ctx.fillRect(rx - 5, ry + 1, 10, 1);
}

/** A tiny floating "?" for moments of genuine bafflement. */
export function drawQuestionMark(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.fillStyle = "#fff7dc";
  ctx.fillRect(x - 1, y, 3, 1);
  ctx.fillRect(x + 1, y + 1, 1, 1);
  ctx.fillRect(x, y + 2, 1, 1);
  ctx.fillRect(x, y + 4, 1, 1);
}

export function drawSparkle(ctx: CanvasRenderingContext2D, x: number, y: number, phase: number): void {
  if (Math.sin(phase) < 0) return;
  ctx.fillStyle = "#fff7dc";
  ctx.fillRect(x, y - 1, 1, 3);
  ctx.fillRect(x - 1, y, 3, 1);
}

/**
 * The molehill a sleeping mole leaves on the surface: the earth it displaced,
 * piled up over the tunnel mouth. Grows with the dig, and the mouth of the
 * tunnel opens at the crest once it's most of the way down. Integer rows only
 * — this has to sit on the same pixel grid as the meadow it's made of.
 */
export function drawMolehill(ctx: CanvasRenderingContext2D, cx: number, soilY: number, p: number, dark: boolean, night: boolean): void {
  if (p <= 0) return;
  // Freshly turned earth, deliberately *not* the trodden dirt patch's color —
  // the mound sits directly on that patch, and matching it makes the molehill
  // disappear into the ground, which reads as the pet despawning rather than
  // digging in. Lighter than the patch so it catches the light as a raised heap.
  const soil = dark ? "#4c4234" : night ? "#6f5a42" : "#a67f47";
  const shade = dark ? "#332c22" : night ? "#54432f" : "#82602f";
  const crest = dark ? "#5d5142" : night ? "#846d51" : "#c49a5c";
  const mouth = dark ? "#15110c" : night ? "#241c12" : "#3b2b18";
  const h = Math.max(1, Math.round(p * 7));
  const baseHw = Math.round(4 + p * 6);
  // Domed, not a trapezoid: a linear taper builds a tent with straight sides
  // and a flat top, which reads as a pitched roof rather than a heap of loose
  // earth. Squaring the term rounds the shoulders and narrows the crest.
  const halfWidth = (i: number): number =>
    Math.max(0, Math.round(baseHw * (1 - (i / h) ** 2)));
  for (let i = 0; i < h; i++) {
    const y = soilY - 1 - i;
    const hw = halfWidth(i);
    // Base sits in its own shadow; the crest catches the light.
    ctx.fillStyle = i < 2 ? shade : i === h - 1 ? crest : soil;
    ctx.fillRect(cx - hw, y, hw * 2 + 1, 1);
  }
  // Crumbs of turned earth flung out around the base.
  ctx.fillStyle = shade;
  for (let k = 0; k < 4; k++) {
    const sx = cx + (k % 2 === 0 ? -1 : 1) * (baseHw + 1 + ((k * 3) % 3));
    if ((sx ^ soilY) & 1) ctx.fillRect(sx, soilY - 1, 1, 1);
  }
  // The tunnel mouth: sunk *into* the crest, never proud of it. Drawn only on
  // rows whose soil is wide enough to leave a lip of earth on either side, so
  // it reads as a hole in the mound instead of a box balanced on top of one.
  const open = Math.max(0, (p - 0.6) / 0.4);
  if (open > 0) {
    const hw = Math.round(open * 1.5);
    ctx.fillStyle = mouth;
    for (let i = h - 1; i >= 0 && i >= h - 2; i--) {
      if (halfWidth(i) <= hw) continue; // no lip left — would breach the side
      ctx.fillRect(cx - hw, soilY - 1 - i, hw * 2 + 1, 1);
    }
  }
}

/** Fraction of a sprite canvas above its first opaque pixel row — bodies sit
 *  at different heights in the 16×16 grid (baby is six empty rows deep), so
 *  the peek band has to find the actual head, not the grid top. */
export function spriteTopFraction(c: HTMLCanvasElement): number {
  const data = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
  for (let y = 0; y < c.height; y++) {
    for (let x = 0; x < c.width; x++) {
      if (data[(y * c.width + x) * 4 + 3] > 0) return y / c.height;
    }
  }
  return 0;
}

/** Fraction of a sprite canvas *below* its lowest opaque pixel row — the mirror
 *  of spriteTopFraction, scanning up from the bottom. Bodies leave a different
 *  number of empty rows under their feet (baby: one), so the perch lift reads
 *  this to plant each on the stump's cut instead of floating a fixed amount. */
export function spriteBottomFraction(c: HTMLCanvasElement): number {
  const data = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
  for (let y = c.height - 1; y >= 0; y--) {
    for (let x = 0; x < c.width; x++) {
      if (data[(y * c.width + x) * 4 + 3] > 0) return (c.height - 1 - y) / c.height;
    }
  }
  return 0;
}
