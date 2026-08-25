// Collection & Farm: the pasture of retired sprites, their milling AI, the
// graveyard, and the discovered-forms grid.

import type { FarmEntry } from "../pet/types";
import { ADULTS, ADULT_ORDER } from "../pet/roster";
import { ageLabel } from "../pet/format";
import { formatDebugReport } from "../pet/debug";
import { iconEl, iconHTML, iconUrl } from "../render/icons";
import { propEl, propUrl, propSize, type PropName } from "../render/props";
import { festivalTonight } from "./festival";
import { openPanel, copyText, portrait, critterCanvas, STAGE_LABEL } from "./panel";
import type { MenuCtx } from "./panel";

/** One wandering resident of the pasture. `x` is its center and `b` its distance
 *  from the pasture floor (its depth); `tx/tb` are where it's ambling to.
 *  Grounded residents walk in discrete bursts — walk, stand, turn — while
 *  `floats` residents (ghost, cube) drift the old dreamy way. */
interface Grazer {
  fig: HTMLElement;
  x: number;
  b: number;
  tx: number;
  tb: number;
  chill: number; // ms left standing still before it picks a new spot
  floats: boolean;
  facing: 1 | -1; // 1 = facing right; applied as a scaleX flip
  pace: number; // personal walk-speed multiplier
}

/** A gathering point in the pasture — retirees drift over and hang out in a
 *  loose ring around it. `xf` is a fraction of the paddock width, `b` px from
 *  the floor, and rMin/rMax the ring they settle into. */
interface SocialSpot {
  xf: number;
  b: number;
  rMin: number;
  rMax: number;
}

/** Solid scenery the walkers get nudged out of (nobody stands in the fire,
 *  walks through the hay, or wades into the pond). `dx` offsets the center in
 *  px from the fractional anchor so wide shapes can be built from two lobes. */
interface Obstacle {
  xf: number;
  dx?: number;
  b: number;
  r: number;
}

// The pasture's furniture doubles as its social calendar: the picnic blanket,
// the campfire, the pond, the shade of the oak and the veggie garden are all
// places a little party might strike up.
const SOCIAL_SPOTS: SocialSpot[] = [
  { xf: 0.28, b: 72, rMin: 20, rMax: 34 }, // picnic blanket
  { xf: 0.57, b: 30, rMin: 20, rMax: 32 }, // campfire
  { xf: 0.82, b: 62, rMin: 24, rMax: 38 }, // pond
  { xf: 0.1, b: 112, rMin: 18, rMax: 28 }, // under the oak
  { xf: 0.42, b: 128, rMin: 26, rMax: 34 }, // around the garden bed
];
const CAMPFIRE_SPOT = SOCIAL_SPOTS[1]; // festival nights orbit the fire
const OBSTACLES: Obstacle[] = [
  { xf: 0.57, b: 28, r: 18 }, // the campfire itself
  { xf: 0.68, b: 96, r: 26 }, // the hay bale
  { xf: 0.82, dx: -18, b: 60, r: 26 }, // pond, west shore
  { xf: 0.82, dx: 18, b: 60, r: 26 }, // pond, east shore
  { xf: 0.1, b: 112, r: 12 }, // the oak's trunk
  { xf: 0.42, b: 128, r: 24 }, // the garden bed (nobody tramples the carrots)
  { xf: 0.9, b: 118, r: 10 }, // the scarecrow
  { xf: 0.47, b: 40, r: 12 }, // the fireside log
];

/** A little social sim: retirees roam the paddock in 2D (side to side *and* in
 *  depth), pause to loiter, and often wander over to hang out near a neighbor —
 *  while a separation pass keeps them from overlapping or walking through each
 *  other. Every so often a Stardew-style gathering starts: most of the paddock
 *  ambles over to the picnic, the campfire or the pond and loiters there
 *  together, trading little hearts and hums. Runs on rAF and self-stops once
 *  the pasture leaves the DOM, so closing or reopening the panel never leaves
 *  a loop running or stacks a second one. On festival nights the socializing
 *  runs hotter: gatherings come sooner, linger closer together in time, and
 *  lean heavily toward the campfire. */
function startMilling(pasture: HTMLElement, grazers: Grazer[], festival: boolean): void {
  const rand = (a: number, z: number) => a + Math.random() * (z - a);
  const clamp = (v: number, a: number, z: number) => (v < a ? a : v > z ? z : v);
  const SEP = 30; // min center-to-center gap at the same depth
  const WALK_SPEED = 0.045; // px per ms — a purposeful little trot
  const FLOAT_SPEED = 0.022; // ghosts and cubes drift, unhurried
  let last = performance.now();
  let inited = false;

  // A gathering is a small party (3–5), not the whole paddock: each member
  // gets an evenly spaced slot on a fixed ring around the spot, so groups
  // read as a neat circle instead of a blob.
  let gathering: SocialSpot | null = null;
  let party: Grazer[] = [];
  let partyBase = 0; // where slot 0 sits on the ring
  let gatherUntil = 0;
  let nextGather = last + (festival ? rand(2500, 7000) : rand(5000, 12000));
  let nextEmote = last + rand(2500, 6000);

  const bounds = () => {
    const W = pasture.clientWidth;
    const H = pasture.clientHeight;
    return { W, H, minB: 12, maxB: Math.max(40, H * 0.55), pad: 24 };
  };

  const obstacleX = (o: Obstacle, bn: ReturnType<typeof bounds>) => o.xf * bn.W + (o.dx ?? 0);

  // Shift a point out of every obstacle footprint. Applied to *targets* (not
  // just live positions) so nobody picks an unreachable spot inside the pond
  // and then jitters forever against its shore.
  const clearPoint = (p: { x: number; b: number }, bn: ReturnType<typeof bounds>) => {
    for (let pass = 0; pass < 3; pass++) {
      let moved = false;
      for (const o of OBSTACLES) {
        const ex = p.x - obstacleX(o, bn);
        const ey = (p.b - o.b) * 1.7;
        const dist = Math.hypot(ex, ey);
        if (dist < o.r) {
          const push = o.r - dist + 1;
          if (dist > 0.01) {
            p.x += (ex / dist) * push;
            p.b += (ey / dist / 1.7) * push;
          } else {
            p.x += o.r + 1; // dead center — pick a side
          }
          moved = true;
        }
      }
      if (!moved) break;
    }
    p.x = clamp(p.x, bn.pad, bn.W - bn.pad);
    p.b = clamp(p.b, bn.minB, bn.maxB);
  };

  const setTarget = (g: Grazer, x: number, b: number, bn: ReturnType<typeof bounds>) => {
    const t = { x: clamp(x, bn.pad, bn.W - bn.pad), b: clamp(b, bn.minB, bn.maxB) };
    clearPoint(t, bn);
    g.tx = t.x;
    g.tb = t.b;
  };

  // A party member's assigned seat: evenly spaced slots on a fixed ring.
  const slotTarget = (g: Grazer, bn: ReturnType<typeof bounds>) => {
    const spot = gathering!;
    const i = party.indexOf(g);
    const a = partyBase + (i / party.length) * Math.PI * 2;
    const r = (spot.rMin + spot.rMax) / 2;
    setTarget(
      g,
      spot.xf * bn.W + Math.cos(a) * r + rand(-3, 3),
      spot.b + Math.sin(a) * r * 0.55 + rand(-2, 2),
      bn,
    );
  };

  const retarget = (g: Grazer, bn: ReturnType<typeof bounds>) => {
    // Party members hold their seat — mostly they just keep standing there,
    // occasionally shuffling back onto their slot.
    if (gathering && party.includes(g)) {
      slotTarget(g, bn);
      return;
    }
    // Otherwise often go stand beside someone (a tidy gap apart, not on top
    // of them), or pick a fresh patch of grass.
    if (grazers.length > 1 && Math.random() < 0.45) {
      const friends = grazers.filter((f) => f !== g && !party.includes(f));
      if (friends.length > 0) {
        const friend = friends[Math.floor(Math.random() * friends.length)];
        const side = g.x < friend.x ? -1 : 1; // approach the nearer side
        setTarget(g, friend.x + side * (SEP + rand(2, 8)), friend.b + rand(-6, 6), bn);
        return;
      }
    }
    setTarget(g, rand(bn.pad, bn.W - bn.pad), rand(bn.minB, bn.maxB), bn);
  };

  // Face a point of interest (only when it's meaningfully to one side).
  const faceToward = (g: Grazer, x: number) => {
    if (Math.abs(x - g.x) > 3) g.facing = x > g.x ? 1 : -1;
  };

  const nearestNeighbour = (g: Grazer, within: number): Grazer | null => {
    let best: Grazer | null = null;
    let bestD = within;
    for (const o of grazers) {
      if (o === g) continue;
      const d = Math.hypot(o.x - g.x, (o.b - g.b) * 1.7);
      if (d < bestD) {
        best = o;
        bestD = d;
      }
    }
    return best;
  };

  // A tiny feeling, floated up from a chatting pair: heart, hummed note, sparkle.
  const emote = (g: Grazer) => {
    const roll = Math.random();
    const img = document.createElement("img");
    img.className = "emote";
    img.src = roll < 0.45 ? iconUrl("heart") : roll < 0.8 ? propUrl("note") : iconUrl("sparkle");
    img.style.left = `${g.x.toFixed(1)}px`;
    img.style.bottom = `${(g.b + 40).toFixed(1)}px`;
    img.style.zIndex = String(Math.round(1001 - g.b));
    img.addEventListener("animationend", () => img.remove());
    pasture.appendChild(img);
  };

  const frame = (now: number) => {
    if (!pasture.isConnected) return; // panel closed — stop the loop
    const dt = Math.min(50, now - last);
    last = now;
    const bn = bounds();
    if (bn.W === 0) {
      requestAnimationFrame(frame); // not laid out yet
      return;
    }
    if (!inited) {
      for (const g of grazers) {
        const p = { x: rand(bn.pad, bn.W - bn.pad), b: rand(bn.minB, bn.maxB) };
        clearPoint(p, bn); // nobody spawns inside the pond
        g.x = g.tx = p.x;
        g.b = g.tb = p.b;
        g.chill = rand(0, 1800);
      }
      inited = true;
      pasture.classList.add("ready"); // fade them in now that they're placed
    }

    // Social calendar: a small party forms now and then, breaks up later.
    if (gathering && now > gatherUntil) {
      gathering = null;
      party = [];
      nextGather = now + (festival ? rand(6000, 12000) : rand(9000, 20000));
    } else if (!gathering && now > nextGather && grazers.length >= 2) {
      gathering =
        festival && Math.random() < 0.5
          ? CAMPFIRE_SPOT
          : SOCIAL_SPOTS[Math.floor(Math.random() * SOCIAL_SPOTS.length)];
      gatherUntil = now + rand(12000, 22000);
      partyBase = rand(0, Math.PI * 2);
      const size = Math.min(grazers.length, 3 + (Math.random() < 0.4 ? 1 : 0) + (Math.random() < 0.15 ? 1 : 0));
      party = [...grazers].sort(() => Math.random() - 0.5).slice(0, size);
      for (const g of party) {
        slotTarget(g, bn);
        g.chill = rand(0, 900); // finish the current thought, then head over
      }
    }

    // Steer each toward its target (or count down its loiter). Grounded
    // residents move in discrete bursts: walk (hopping), arrive, turn toward
    // whatever's interesting, stand properly still, repeat. Floaters drift.
    for (const g of grazers) {
      if (g.chill > 0) {
        g.chill -= dt;
        g.fig.classList.remove("walking");
        continue;
      }
      const dx = g.tx - g.x;
      const db = g.tb - g.b;
      const d = Math.hypot(dx, db);
      if (d < 2) {
        // Arrived — hang out; party members settle in for a proper sit.
        const inParty = gathering !== null && party.includes(g);
        g.chill = inParty ? rand(3200, 8000) : rand(1800, 5000);
        if (g.floats) g.chill *= 0.45; // the restless dead (and geometry)
        g.fig.classList.remove("walking");
        // Turn toward the fire/friends — or whoever's standing closest.
        if (inParty && gathering) {
          faceToward(g, gathering.xf * bn.W);
        } else {
          const buddy = nearestNeighbour(g, 64);
          if (buddy) {
            faceToward(g, buddy.x);
            // ...and they often glance back. A small, complete interaction.
            if (buddy.chill > 0 && Math.random() < 0.6) faceToward(buddy, g.x);
          }
        }
        retarget(g, bn);
      } else {
        const speed = g.floats ? FLOAT_SPEED : WALK_SPEED * g.pace;
        const step = Math.min(d, speed * dt);
        g.x += (dx / d) * step;
        g.b += (db / d) * step;
        if (!g.floats) g.fig.classList.add("walking");
        if (Math.abs(dx) > 2) g.facing = dx > 0 ? 1 : -1; // face where you're going
      }
    }

    // Separation: push apart any pair whose footprints overlap. Depth counts
    // extra, so front/back neighbors may visually overlap (occlusion) but two
    // at the same depth never merge or pass through.
    for (let i = 0; i < grazers.length; i++) {
      for (let j = i + 1; j < grazers.length; j++) {
        const a = grazers[i];
        const c = grazers[j];
        const ex = a.x - c.x;
        const ey = (a.b - c.b) * 1.7;
        const dist = Math.hypot(ex, ey);
        if (dist < SEP && dist > 0.01) {
          const push = (SEP - dist) / 2;
          a.x += (ex / dist) * push;
          a.b += (ey / dist / 1.7) * push;
          c.x -= (ex / dist) * push;
          c.b -= (ey / dist / 1.7) * push;
        }
      }
    }

    // Nudge anyone out of solid scenery.
    for (const g of grazers) {
      for (const o of OBSTACLES) {
        const ex = g.x - obstacleX(o, bn);
        const ey = (g.b - o.b) * 1.7;
        const dist = Math.hypot(ex, ey);
        if (dist < o.r && dist > 0.01) {
          const push = o.r - dist;
          g.x += (ex / dist) * push;
          g.b += (ey / dist / 1.7) * push;
        }
      }
    }

    // Neighbors loitering together occasionally trade a little emote.
    if (now > nextEmote) {
      const gap = gathering ? rand(1400, 3200) : rand(3000, 7000);
      nextEmote = now + (festival ? gap * 0.7 : gap);
      outer: for (let i = 0; i < grazers.length; i++) {
        for (let j = i + 1; j < grazers.length; j++) {
          const a = grazers[i];
          const c = grazers[j];
          if (a.chill <= 0 || c.chill <= 0) continue;
          if (Math.hypot(a.x - c.x, (a.b - c.b) * 1.7) < 56) {
            emote(Math.random() < 0.5 ? a : c);
            break outer;
          }
        }
      }
    }

    // Clamp to the paddock and paint. Nearer (smaller b) sits lower and in
    // front; facing rides along as a flip on the fig's own transform.
    for (const g of grazers) {
      g.x = clamp(g.x, bn.pad, bn.W - bn.pad);
      g.b = clamp(g.b, bn.minB, bn.maxB);
      g.fig.style.left = `${g.x.toFixed(1)}px`;
      g.fig.style.bottom = `${g.b.toFixed(1)}px`;
      g.fig.style.zIndex = String(Math.round(1000 - g.b));
      g.fig.style.transform = `translateX(-50%) scaleX(${g.facing})`;
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

/** True for residents that hover rather than walk (they keep the dreamy bob). */
function floater(key: string): boolean {
  return key === "ghost" || key === "humcube" || key === "cosmos";
}

/** A pasture resident: just the roaming sprite — its story pops up on tap. */
function pastureCritter(key: string, name: string, onTap: () => void): HTMLElement {
  const fig = document.createElement("figure");
  fig.className = `critter ${floater(key) ? "floats" : "walks"}`;
  fig.setAttribute("role", "button");
  fig.setAttribute("aria-label", name);
  const cv = critterCanvas(key, "happy", 38);
  cv.style.animationDelay = `${(Math.random() * 2).toFixed(2)}s`; // desync the bob
  fig.appendChild(cv);
  fig.addEventListener("click", (e) => {
    e.stopPropagation(); // don't let the pasture click-to-dismiss swallow it
    onTap();
  });
  return fig;
}

/** A headstone engraved with the pet's full name — never truncated. */
function gravePlot(name: string, onTap: () => void): HTMLElement {
  const fig = document.createElement("figure");
  fig.className = "grave-plot";
  fig.setAttribute("role", "button");
  fig.setAttribute("aria-label", name);
  fig.appendChild(propEl("headstone", 3));
  const cap = document.createElement("figcaption");
  cap.textContent = name;
  fig.appendChild(cap);
  fig.addEventListener("click", (e) => {
    e.stopPropagation();
    onTap();
  });
  return fig;
}

/** The tap-for-info card: one strip under the pasture that fills with whoever
 *  was tapped. Tapping the same resident (or the grass, or ✕) dismisses it. */
interface FarmInfo {
  el: HTMLElement;
  show: (e: FarmEntry, fig: HTMLElement) => void;
  hide: () => void;
}

function farmInfoStrip(formName: (e: FarmEntry) => string): FarmInfo {
  const el = document.createElement("div");
  el.className = "farm-info";
  let selected: HTMLElement | null = null;
  let current: FarmEntry | null = null;

  const hide = () => {
    el.classList.remove("open");
    el.replaceChildren();
    selected?.classList.remove("selected");
    selected = null;
    current = null;
  };

  const show = (e: FarmEntry, fig: HTMLElement) => {
    if (current === e) {
      hide(); // second tap toggles off
      return;
    }
    selected?.classList.remove("selected");
    selected = fig;
    current = e;
    fig.classList.add("selected");
    el.replaceChildren();
    // Portrait shows the creature as it lived — even for the departed.
    const key = e.form ?? (e.finalStage === "egg" ? "egg" : e.finalStage);
    el.appendChild(critterCanvas(key, e.passedAway ? "neutral" : "happy", 44));
    const txt = document.createElement("div");
    txt.className = "farm-info-text";
    const nm = document.createElement("strong");
    nm.textContent = e.name;
    const detail = document.createElement("span");
    detail.textContent = e.passedAway
      ? `${formName(e)} · lived ${ageLabel(e.ageMs)} · died of ${e.cause ?? "unknown causes"}`
      : `${formName(e)} · lived ${ageLabel(e.ageMs)} · retired ${new Date(
          e.retiredAt,
        ).toLocaleDateString()}`;
    txt.append(nm, detail);
    el.appendChild(txt);
    // Only entries retired since diagnostics existed carry the full final
    // snapshot — see FarmEntry.final. Same diagnostic tool as the Backup
    // panel's, just scoped to whichever grave or resident was tapped.
    if (e.final) {
      const dbg = document.createElement("button");
      dbg.className = "farm-info-debug";
      dbg.textContent = "Debug report";
      dbg.addEventListener("click", (ev) => {
        ev.stopPropagation();
        copyText(formatDebugReport(e.final!));
        dbg.textContent = "Copied!";
      });
      el.appendChild(dbg);
    }
    const x = document.createElement("button");
    x.className = "farm-info-close";
    x.setAttribute("aria-label", "Close");
    x.textContent = "✕";
    x.addEventListener("click", hide);
    el.appendChild(x);
    el.classList.add("open");
  };

  return { el, show, hide };
}

/** Dress the paddock: sky and festival trimmings up top, a barn and fence on
 *  the horizon, and picnic/campfire/pond furniture down in the walkable band —
 *  depth-sorted with the same 1000 − bottom rule the walkers use. On festival
 *  nights the sky turns to dusk: moon and stars instead of sun and clouds,
 *  paper lanterns instead of bunting, and fireflies over the grass. */
function decoratePasture(pasture: HTMLElement, festival: boolean, onBarnTap?: () => void): void {
  const add = (
    name: PropName,
    cls: string,
    left: string,
    bottom: string,
    scale: number,
    z?: number,
  ) => {
    const el = propEl(name, scale);
    el.classList.add("prop");
    if (cls) el.classList.add(...cls.split(" "));
    el.style.left = left;
    el.style.bottom = bottom;
    if (z !== undefined) el.style.zIndex = String(z);
    pasture.appendChild(el);
    return el;
  };
  const band = (name: PropName, cls: string, left: string, b: number, scale = 3) =>
    add(name, cls, left, `${b}px`, scale, 1000 - b);

  // A tiled strip along the top edge — bunting by day, lanterns by night.
  const strip = (name: PropName, cls: string) => {
    const el = document.createElement("div");
    el.className = cls;
    const sz = propSize(name);
    el.style.backgroundImage = `url(${propUrl(name)})`;
    el.style.backgroundSize = `${sz.w * 3}px ${sz.h * 3}px`;
    el.style.height = `${sz.h * 3}px`;
    pasture.appendChild(el);
  };

  if (festival) {
    // Dusk sky: moon, a scatter of stars, lantern light, fireflies low over
    // the grass.
    pasture.classList.add("night");
    const moon = propEl("moon", 3);
    moon.classList.add("moon");
    pasture.appendChild(moon);
    for (let i = 0; i < 8; i++) {
      const star = document.createElement("div");
      star.className = "star";
      star.style.left = `${(4 + Math.random() * 92).toFixed(1)}%`;
      star.style.top = `${(5 + Math.random() * 30).toFixed(1)}%`;
      star.style.animationDelay = `${(Math.random() * 2.4).toFixed(2)}s`;
      pasture.appendChild(star);
    }
    strip("lanterns", "lantern-line");
    for (let i = 0; i < 3; i++) {
      const fly = document.createElement("div");
      fly.className = "firefly";
      fly.style.left = `${(10 + Math.random() * 80).toFixed(1)}%`;
      fly.style.bottom = `${(20 + Math.random() * 90).toFixed(0)}px`;
      fly.style.animationDuration = `${(4 + Math.random() * 4).toFixed(1)}s, ${(
        1.8 + Math.random()
      ).toFixed(1)}s`;
      pasture.appendChild(fly);
    }
  } else {
    // Sky: sun, drifting clouds, and bunting strung along the top for the vibe.
    const sun = propEl("sun", 3);
    sun.classList.add("sun");
    pasture.appendChild(sun);
    const cloudA = propEl("cloud", 2);
    cloudA.classList.add("prop", "cloud", "cloud-a");
    const cloudB = propEl("cloud", 3);
    cloudB.classList.add("prop", "cloud", "cloud-b");
    pasture.append(cloudA, cloudB);
    strip("bunting", "bunting");
  }

  // The horizon: a barn, a fence line, a far tree. The barn doubles as a
  // hidden "reset progress" switch — no visible affordance, you just have to
  // know to tap it.
  const barn = add("barn", "far", "14%", "57%", 3, 2);
  if (onBarnTap) {
    // .prop normally has pointer-events: none so taps fall through to the
    // grass — this class opts the barn back in so it can actually be tapped.
    barn.classList.add("barn-hotspot");
    barn.addEventListener("click", (e) => {
      e.stopPropagation(); // don't let the pasture click-to-dismiss swallow it
      onBarnTap();
    });
  }
  strip("fence", "fence-line");
  add("tree", "far", "92%", "53%", 3, 3);

  // The paddock floor. Upright furniture (campfire, hay) depth-sorts against
  // the walkers; flat ground cover (blanket, pond, flowers) sits at a low
  // fixed z so a sprite overlapping it always reads as standing on it, never
  // hidden behind it.
  const flat = (name: PropName, left: string, b: number, scale = 3) =>
    add(name, "", left, `${b}px`, scale, 600);
  flat("picnic", "28%", 64);
  band("campfire", "fire", "57%", 22);
  band("log", "", "47%", 40);
  flat("pond", "82%", 56);
  band("hay", "", "68%", 94);
  // The back of the paddock: a proper oak to loaf under, the veggie garden,
  // and a scarecrow keeping an eye on everyone.
  band("tree", "", "10%", 112, 4);
  flat("garden", "42%", 128);
  band("scarecrow", "", "90%", 118);
  flat("flowers", "8%", 24);
  flat("flowers", "45%", 98, 2);
  flat("flowers", "94%", 102, 2);
  flat("flowers", "22%", 138, 2);
  flat("tuft", "18%", 46, 2);
  flat("tuft", "38%", 14, 2);
  flat("tuft", "63%", 74, 2);
  flat("tuft", "88%", 20, 2);
  flat("tuft", "30%", 116, 2);
  flat("tuft", "58%", 134, 2);
}

export function openCollection(ctx: MenuCtx): void {
  const p = openPanel("Collection", "Adults you've discovered.");
  const discovered = ctx.discovered();

  const grid = document.createElement("div");
  // `centered` keeps a short final row (e.g. the lone secret) centered rather
  // than stranded at the left edge.
  grid.className = "tile-grid centered";
  for (const form of ADULT_ORDER) {
    const found = discovered.has(form);
    const def = ADULTS[form];
    // Hidden forms are never listed — not as a tile, not as a "???" slot, not
    // even once raised. The collection must not hint that they exist.
    if (def.hidden) continue;
    // Secret forms leave no trace until you've raised one.
    if (def.secret && !found) continue;
    const el = document.createElement("div");
    el.className = "tile";
    if (found) {
      // Discovered secrets wear a golden frame + star so they read as rare
      // catches, not just another face in the regular crew. The one ultra
      // secret gets a whole night-sky card of its own (see .tile.cosmic) — a
      // different order of rare, but the same star badge marks both.
      if (def.secret) {
        el.classList.add(def.ultra ? "cosmic" : "secret");
        const badge = document.createElement("span");
        badge.className = "secret-badge";
        badge.appendChild(iconEl("star", 16));
        el.appendChild(badge);
      }
      // Built with createElement — innerHTML += would re-serialize the canvas
      // and silently wipe its drawn bitmap.
      el.appendChild(portrait(form));
      // Wrapped so the cosmic card (see .tile.cosmic, full-width + row layout)
      // can lay portrait and text side by side without disturbing the
      // ordinary stacked-column tiles, which just see one extra flex item.
      const text = document.createElement("div");
      text.className = "tile-text";
      const name = document.createElement("span");
      name.className = "tile-name";
      name.textContent = def.name;
      const note = document.createElement("span");
      note.className = "tile-note";
      note.textContent = def.blurb;
      text.append(name, note);
      el.appendChild(text);
    } else {
      el.appendChild(iconEl("question", 32));
      el.insertAdjacentHTML(
        "beforeend",
        `<span class="tile-name">???</span><span class="tile-note">Undiscovered</span>`,
      );
    }
    grid.appendChild(el);
  }
  p.body.appendChild(grid);

  const farmSection = document.createElement("div");
  p.body.appendChild(farmSection);

  // Rebuilt in place after a reset so the reveal stays on this screen instead
  // of dumping the player back out to the sprite scene.
  const renderFarm = () => {
    farmSection.replaceChildren();
    const h = document.createElement("h2");
    h.innerHTML = `${iconHTML("barn", 18)} The Farm`;
    h.style.fontSize = "1.1rem";
    h.style.marginTop = "18px";
    farmSection.appendChild(h);
    // Always render the yard, even with nobody in it yet — the barn out on
    // the horizon is the (undocumented) way in to resetFarm(), so it has to
    // exist whether or not you've retired anyone.
    farmSection.appendChild(
      farmYard(ctx.farm(), () => confirmResetFarm(ctx, renderFarm)),
    );
  };
  renderFarm();
}

function confirmResetFarm(ctx: MenuCtx, onReset: () => void): void {
  const p = openPanel(
    "Reset the farm?",
    "This is permanent. Every retiree and gravestone is gone for good.",
  );
  const line = document.createElement("p");
  line.textContent =
    "Your Collection of discovered adults is kept — only the farm archive and graveyard are cleared.";
  line.style.fontStyle = "italic";
  const confirm = document.createElement("button");
  confirm.className = "btn danger";
  confirm.textContent = "Wipe the farm";
  confirm.addEventListener("click", () => {
    ctx.resetFarm();
    p.close();
    onReset();
  });
  const cancel = document.createElement("button");
  cancel.className = "btn secondary";
  cancel.textContent = "Never mind";
  cancel.addEventListener("click", p.close);
  p.body.append(line, confirm, cancel);
}

/** The farm as a little diorama: retirees loafing among the scenery, an info
 *  strip that fills in whoever you tap, and a fenced graveyard plot below with
 *  every headstone bearing its keeper's full name. */
function farmYard(farm: FarmEntry[], onBarnTap?: () => void): HTMLElement {
  const yard = document.createElement("div");
  yard.className = "farm-yard";

  const formName = (e: FarmEntry) =>
    e.form ? ADULTS[e.form].name : STAGE_LABEL[e.finalStage];
  const info = farmInfoStrip(formName);

  const festival = festivalTonight();
  const pasture = document.createElement("div");
  pasture.className = "pasture";
  decoratePasture(pasture, festival, onBarnTap);
  pasture.addEventListener("click", () => info.hide()); // tap the grass to dismiss

  const living = farm.filter((e) => !e.passedAway);
  if (living.length === 0) {
    const quiet = document.createElement("p");
    quiet.className = "pasture-empty";
    quiet.textContent = festival
      ? "Lanterns are lit, but nobody's home tonight."
      : "The pasture is quiet today.";
    pasture.appendChild(quiet);
  } else {
    const grazers: Grazer[] = [];
    for (const e of living) {
      const key = e.form ?? (e.finalStage === "egg" ? "egg" : e.finalStage);
      const fig = pastureCritter(key, e.name, () => info.show(e, fig));
      pasture.appendChild(fig);
      grazers.push({
        fig,
        x: 0,
        b: 0,
        tx: 0,
        tb: 0,
        chill: 0,
        floats: floater(key),
        facing: Math.random() < 0.5 ? -1 : 1,
        pace: 0.85 + Math.random() * 0.35,
      });
    }
    startMilling(pasture, grazers, festival);
  }
  yard.appendChild(pasture);
  yard.appendChild(info.el);

  const dead = farm.filter((e) => e.passedAway);
  if (dead.length > 0) {
    const graveyard = document.createElement("div");
    graveyard.className = "graveyard";
    graveyard.addEventListener("click", () => info.hide());
    const sign = document.createElement("span");
    sign.className = "graveyard-sign";
    sign.textContent = "Rest ye here";
    graveyard.appendChild(sign);
    for (const e of dead) {
      const fig = gravePlot(e.name, () => info.show(e, fig));
      graveyard.appendChild(fig);
    }
    yard.appendChild(graveyard);
  }

  return yard;
}
