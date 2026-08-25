// Shared overlay infrastructure: MenuCtx, the Panel shell, in-scene game
// registration/stage-tap hooks, and small widgets used by more than one screen.

import type { FoodId, GameId, PetState, FarmEntry, AdultForm } from "../pet/types";
import type { DevAction } from "../pet/devtools";
import type { MatchResult } from "../pet/games";
import { buildCreatureCanvas, type Mood } from "../render/sprites";
import { iconEl } from "../render/icons";
import type { IconName } from "../render/icons";
import type { Scene } from "../render/scene";

export interface MenuCtx {
  pet(): PetState;
  farm(): FarmEntry[];
  discovered(): Set<AdultForm>;
  scene(): Scene;
  /** The .stage element — in-scene game controls overlay onto it. */
  stageEl(): HTMLElement;
  feed(food: FoodId): void;
  clean(): void;
  medicine(): void;
  discipline(): void;
  finishGame(game: GameId, won: MatchResult, line?: string | null, reach?: number): void;
  sayLine(text: string): void;
  sendToFarm(): void;
  exportSave(): string;
  importSave(code: string): boolean;
  reload(): void;
  resetFarm(): void;
  /** Pull a Dev Tools lever (timeline switch, forced event). */
  devAction(action: DevAction): void;
  /** Repaint the scene now — for cosmetic Dev levers (e.g. the season pin)
   *  that live outside PetState and so don't flow through devAction. */
  refresh(): void;
}

let root: HTMLElement;
export function initMenus(appRoot: HTMLElement): void {
  root = appRoot;
}

// --- Panel scaffold ---------------------------------------------------------
export interface Panel {
  overlay: HTMLDivElement;
  body: HTMLDivElement;
  close: () => void;
  onClose: (fn: () => void) => void;
  setTitle: (title: string, sub?: string) => void;
}

export function openPanel(title: string, sub?: string): Panel {
  const overlay = document.createElement("div");
  overlay.className = "overlay";
  overlay.innerHTML = `
    <div class="panel">
      <button class="panel-close" aria-label="Close">✕</button>
      <h2></h2>
      <p class="panel-sub"></p>
      <div class="panel-body"></div>
    </div>`;
  const closers: (() => void)[] = [];
  const close = () => {
    // Harmless if this panel was never a registered game (see cubeHum).
    activeGameClose = null;
    closers.forEach((f) => f());
    overlay.remove();
  };
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) close();
  });
  overlay.querySelector(".panel-close")!.addEventListener("click", close);
  const h2 = overlay.querySelector("h2")!;
  const subEl = overlay.querySelector<HTMLParagraphElement>(".panel-sub")!;
  const setTitle = (t: string, s?: string) => {
    h2.textContent = t;
    subEl.textContent = s ?? "";
    subEl.style.display = s ? "block" : "none";
  };
  setTitle(title, sub);
  root.appendChild(overlay);
  return {
    overlay,
    body: overlay.querySelector<HTMLDivElement>(".panel-body")!,
    close,
    onClose: (fn) => closers.push(fn),
    setTitle,
  };
}

export function tile(icon: IconName, name: string, onClick: () => void, note?: string): HTMLElement {
  const el = document.createElement("button");
  el.className = "tile";
  el.appendChild(iconEl(icon, 32));
  const nameEl = document.createElement("span");
  nameEl.className = "tile-name";
  nameEl.textContent = name;
  el.appendChild(nameEl);
  if (note) {
    const noteEl = document.createElement("span");
    noteEl.className = "tile-note";
    noteEl.textContent = note;
    el.appendChild(noteEl);
  }
  el.addEventListener("click", onClick);
  return el;
}

/** navigator.clipboard only exists in secure contexts (not plain-http LAN
 *  testing) — fall back to a detached textarea + execCommand there. Shared by
 *  the backup code copy and the debug report copy. */
export function copyText(text: string): void {
  if (navigator.clipboard) {
    navigator.clipboard.writeText(text);
    return;
  }
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.style.position = "fixed";
  ta.style.opacity = "0";
  document.body.appendChild(ta);
  ta.select();
  document.execCommand("copy");
  ta.remove();
}

// --- Active in-scene game tracking ------------------------------------------
// Stage-controls games (higher/lower, fetch, rps, hide & seek, would-you) render
// straight onto the stage with no backdrop of their own, so unlike a Panel there
// was nothing to tap-away or to force-closed when another nav button wants the
// stage. Every such game registers its own teardown here on start; whoever gets
// it back (a nav icon, a background tap) just calls closeActiveGame().
let activeGameClose: (() => void) | null = null;

/** Wrap a game's close/dismiss fn so it self-deregisters on every exit path
 *  (Done button, natural finish, or a forced close) and register it as the
 *  currently active game. Use the returned fn in place of the raw one. Also
 *  holds the pet centered on the stage for as long as the game's open, so
 *  prompts aren't playing out behind an idle wander off to a corner. */
export function registerActiveGame(ctx: MenuCtx, close: () => void): () => void {
  ctx.scene().setGameHold(true);
  const wrapped = () => {
    activeGameClose = null;
    ctx.scene().setGameHold(false);
    close();
  };
  activeGameClose = wrapped;
  return wrapped;
}

/** Force-close whatever in-scene game is currently running, if any. Safe to
 *  call when nothing's active. */
export function closeActiveGame(): void {
  activeGameClose?.();
}

/** Registered by the active in-scene game when it wants first look at a stage
 *  tap before the default "tap away dismisses the game" behavior — currently
 *  just hide & seek's guess phase, so tapping the hiding spot itself works.
 *  Coordinates are canvas-relative CSS px. Return true to consume the tap. */
let stageTapHandler: ((x: number, y: number) => boolean) | null = null;
export function setStageTapHandler(h: typeof stageTapHandler): void {
  stageTapHandler = h;
}

/** Offer a stage tap to the active game's handler, if any. Returns whether it
 *  was consumed — the caller should skip its own tap-away behavior if so. */
export function handleStageTap(x: number, y: number): boolean {
  return stageTapHandler?.(x, y) ?? false;
}

/** Compact control strip overlaid on the stage for in-scene games. Pass
 *  `bottom` to pin it low instead of up top (e.g. prompts within thumb reach). */
export function stageOverlay(
  ctx: MenuCtx,
  position: "top" | "bottom" = "top",
): { el: HTMLDivElement; close: () => void } {
  const el = document.createElement("div");
  el.className = position === "bottom" ? "stage-controls stage-controls-bottom" : "stage-controls";
  ctx.stageEl().appendChild(el);
  return { el, close: () => el.remove() };
}

/** Two strips: a display strip up top and a selector strip down at the bottom,
 *  within thumb reach. For games where the choices want to sit low. */
export function splitOverlay(ctx: MenuCtx): {
  top: HTMLDivElement;
  bottom: HTMLDivElement;
  close: () => void;
} {
  const top = document.createElement("div");
  top.className = "stage-controls";
  const bottom = document.createElement("div");
  bottom.className = "stage-controls stage-controls-bottom";
  ctx.stageEl().append(top, bottom);
  return {
    top,
    bottom,
    close: () => {
      top.remove();
      bottom.remove();
    },
  };
}

/** Small dismiss button for in-scene game loops ("that's enough for now"). */
export function doneButton(onClick: () => void): HTMLButtonElement {
  const b = document.createElement("button");
  b.className = "btn secondary btn-small";
  b.textContent = "Done";
  b.addEventListener("click", onClick);
  return b;
}

/** The small corner ✕ used by every in-scene game to bail mid-round. */
export function closeCorner(onClick: () => void): HTMLButtonElement {
  const b = document.createElement("button");
  b.className = "hl-close";
  b.setAttribute("aria-label", "Close");
  b.textContent = "✕";
  b.addEventListener("click", onClick);
  return b;
}

/** Whether an in-scene game can immediately offer another round. */
export function canReplay(ctx: MenuCtx): boolean {
  const p = ctx.pet();
  return p.deadAt === null && p.stage !== "egg" && !p.asleep;
}


export const STAGE_LABEL: Record<PetState["stage"], string> = {
  egg: "Egg",
  baby: "Baby",
  child: "Child",
  teen: "Teen",
  adult: "Adult",
};

export function portrait(key: string): HTMLCanvasElement {
  return critterCanvas(key, "neutral", 48);
}

/** A creature sprite scaled up (nearest-neighbor) into its own canvas. */
export function critterCanvas(key: string, mood: Mood, size: number): HTMLCanvasElement {
  const src = buildCreatureCanvas(key, mood);
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const cx = c.getContext("2d")!;
  cx.imageSmoothingEnabled = false;
  cx.drawImage(src, 0, 0, size, size);
  return c;
}
