// Dev Tools panel: the gear in the Status margin. Session-only drawer state
// lives here.

import { ILLNESSES } from "../pet/types";
import type { GameId, IllnessId, AdultForm, Stage } from "../pet/types";
import { ADULTS, ADULT_ORDER } from "../pet/roster";
import { formatDebugReport } from "../pet/debug";
import { TIMELINE_SPEED, getSkyMode } from "../pet/state";
import type { SkyMode } from "../pet/state";
import { getSeasonMode, setSeasonMode } from "./season";
import type { SeasonMode } from "./season";
import { DEV_STAT_RANGE } from "../pet/devtools";
import type { DevAction, DevHidden, DevStat } from "../pet/devtools";
import { explainForms, mostPlayed } from "../pet/evolution";
import type { FormBreakdown } from "../pet/evolution";
import { GAME_NAMES } from "../pet/games";
import { openPanel, copyText, portrait } from "./panel";
import type { MenuCtx } from "./panel";
import { openHistory } from "./menus";

// --- Dev Tools ---------------------------------------------------------------
// The gear in the Status margin. Timeline switching, loaded dice for every
// event the game normally rolls for, and the diagnostic views (History, the
// debug report) that used to hide in the Backup panel.

/** Which Dev Tools drawers were left open. Session-only, like the sky pin —
 *  remembered here because the force-event levers close the whole panel, and
 *  re-hunting your drawer on every reopen would get old fast. */
const devOpenDrawers = new Set<string>();

export function openDevTools(ctx: MenuCtx): void {
  const p = openPanel("Dev Tools", "Levers behind the meadow.");

  // Each lever family folds into its own drawer, so the panel reads as a short
  // table of contents instead of one endless scroll. Native <details> — the
  // toggle behavior and keyboard handling come free.
  const drawer = (title: string, build: (body: HTMLElement) => void) => {
    const d = document.createElement("details");
    d.className = "dev-drawer";
    d.open = devOpenDrawers.has(title);
    const sum = document.createElement("summary");
    sum.textContent = title;
    const body = document.createElement("div");
    body.className = "dev-drawer-body";
    build(body);
    d.addEventListener("toggle", () => {
      if (d.open) devOpenDrawers.add(title);
      else devOpenDrawers.delete(title);
    });
    d.append(sum, body);
    p.body.appendChild(d);
  };

  const hint = (parent: HTMLElement, text: string) => {
    const el = document.createElement("p");
    el.className = "muted";
    el.textContent = text;
    parent.appendChild(el);
  };

  // A plain read-only "label : value" row, repainted from live state.
  const readRow = (parent: HTMLElement, label: string, value: () => string) => {
    const row = document.createElement("div");
    row.className = "dev-stat";
    const name = document.createElement("span");
    name.className = "dev-stat-label";
    name.textContent = label;
    const val = document.createElement("span");
    val.className = "dev-stat-value";
    repaints.push(() => {
      val.textContent = value();
    });
    row.append(name, val);
    parent.appendChild(row);
  };

  drawer("Timeline, sky & season", (body) => {
    // Timeline: real wall-clock pacing, or everything at demo speed.
    const tlWrap = document.createElement("div");
    tlWrap.className = "notify-settings";
    const tlLabel = document.createElement("p");
    tlLabel.className = "muted";
    tlLabel.textContent = `Timeline — demo runs game-time ${TIMELINE_SPEED.demo}× faster`;
    const tlRow = document.createElement("div");
    tlRow.className = "notify-row";
    const paintTimeline = () => {
      const active = ctx.pet().timeline === "demo" ? "demo" : "real";
      tlRow.querySelectorAll("button").forEach((b) => {
        b.classList.toggle("active", b.dataset.tl === active);
      });
    };
    for (const t of ["real", "demo"] as const) {
      const b = document.createElement("button");
      b.className = "notify-opt";
      b.dataset.tl = t;
      b.textContent = t === "real" ? "Real" : "Demo";
      b.addEventListener("click", () => {
        ctx.devAction({ type: "timeline", timeline: t });
        paintTimeline();
      });
      tlRow.appendChild(b);
    }
    tlWrap.append(tlLabel, tlRow);
    body.appendChild(tlWrap);
    paintTimeline();

    // Sky: pin an hour instead of waiting for it. Session-only — it isn't
    // saved, so a reload hands the clock back. Dusk still counts as day and
    // dawn as night: pinning them repaints the sky without touching sleep.
    const skyWrap = document.createElement("div");
    skyWrap.className = "notify-settings";
    const skyLabel = document.createElement("p");
    skyLabel.className = "muted";
    skyLabel.textContent = "Sky";
    const skyRow = document.createElement("div");
    skyRow.className = "notify-row";
    const paintSky = () => {
      skyRow.querySelectorAll("button").forEach((b) => {
        b.classList.toggle("active", b.dataset.sky === getSkyMode());
      });
    };
    const SKY_LABELS: Record<SkyMode, string> = {
      auto: "Clock",
      day: "Day",
      dusk: "Dusk",
      night: "Night",
      dawn: "Dawn",
    };
    for (const m of ["auto", "day", "dusk", "night", "dawn"] as const) {
      const b = document.createElement("button");
      b.className = "notify-opt";
      b.dataset.sky = m;
      b.textContent = SKY_LABELS[m];
      b.addEventListener("click", () => {
        ctx.devAction({ type: "sky", mode: m });
        paintSky();
      });
      skyRow.appendChild(b);
    }
    skyWrap.append(skyLabel, skyRow);
    body.appendChild(skyWrap);
    paintSky();

    // Season: pin the meadow to a season instead of the calendar. Unlike the
    // sky, this one persists (it's a localStorage override, see season.ts), so
    // a pinned season survives reload until set back to Clock. Purely cosmetic
    // — it doesn't touch PetState, so it repaints via refresh() not devAction.
    const seasonWrap = document.createElement("div");
    seasonWrap.className = "notify-settings";
    const seasonLabel = document.createElement("p");
    seasonLabel.className = "muted";
    seasonLabel.textContent = "Season";
    const seasonRow = document.createElement("div");
    seasonRow.className = "notify-row";
    const paintSeason = () => {
      seasonRow.querySelectorAll("button").forEach((b) => {
        b.classList.toggle("active", b.dataset.season === getSeasonMode());
      });
    };
    const SEASON_LABELS: Record<SeasonMode, string> = {
      auto: "Clock",
      spring: "Spring",
      summer: "Summer",
      fall: "Fall",
      winter: "Winter",
    };
    for (const m of ["auto", "spring", "summer", "fall", "winter"] as const) {
      const b = document.createElement("button");
      b.className = "notify-opt";
      b.dataset.season = m;
      b.textContent = SEASON_LABELS[m];
      b.addEventListener("click", () => {
        setSeasonMode(m);
        ctx.refresh();
        paintSeason();
      });
      seasonRow.appendChild(b);
    }
    seasonWrap.append(seasonLabel, seasonRow);
    body.appendChild(seasonWrap);
    paintSeason();
  });

  drawer("Become", (body) => {
    // Pick the body outright — any stage, any adult. Selection closes the
    // panel so the transformation flash plays on the stage underneath; the
    // current body is highlighted so you know where you're jumping from.
    hint(body, "Swap the body — stats and history stay put.");
    const pet = ctx.pet();
    const stageRow = document.createElement("div");
    stageRow.className = "notify-row";
    const STAGES: { id: Exclude<Stage, "adult">; label: string }[] = [
      { id: "egg", label: "Egg" },
      { id: "baby", label: "Baby" },
      { id: "child", label: "Child" },
      { id: "teen", label: "Teen" },
    ];
    for (const { id, label } of STAGES) {
      const b = document.createElement("button");
      b.className = "notify-opt";
      b.classList.toggle("active", pet.stage === id);
      b.textContent = label;
      b.addEventListener("click", () => {
        p.close();
        ctx.devAction({ type: "become", stage: id });
      });
      stageRow.appendChild(b);
    }
    body.appendChild(stageRow);

    const forms = document.createElement("div");
    forms.className = "dev-grid dev-form-grid";
    // `hidden` forms (the mole) keep their no-in-game-trace promise even here —
    // a dev panel is still a screen, and the only way in is still the name.
    for (const f of ADULT_ORDER.filter((f) => !ADULTS[f].hidden)) {
      const b = document.createElement("button");
      b.className = "btn secondary btn-small dev-form-btn";
      b.classList.toggle("active", pet.stage === "adult" && pet.form === f);
      b.title = ADULTS[f].name;
      b.appendChild(portrait(f));
      b.addEventListener("click", () => {
        p.close();
        ctx.devAction({ type: "become", stage: "adult", form: f });
      });
      forms.appendChild(b);
    }
    body.appendChild(forms);
  });

  // Stat levers stay in the panel (you're dialing a number in, not watching a
  // moment) — every tap repaints all the readouts from the fresh state.
  const repaints: (() => void)[] = [];
  const repaintAll = () => repaints.forEach((f) => f());
  const r1 = (v: number) => Math.round(v * 10) / 10;

  const leverRow = (
    parent: HTMLElement,
    label: string,
    current: () => number,
    buttons: { text: string; target: () => number }[],
    dispatch: (value: number) => void,
  ) => {
    const row = document.createElement("div");
    row.className = "dev-stat";
    const name = document.createElement("span");
    name.className = "dev-stat-label";
    name.textContent = label;
    const value = document.createElement("span");
    value.className = "dev-stat-value";
    repaints.push(() => {
      value.textContent = String(r1(current()));
    });
    row.appendChild(name);
    for (const { text, target } of buttons) {
      const b = document.createElement("button");
      b.className = "btn secondary btn-small dev-step";
      b.textContent = text;
      b.setAttribute("aria-label", `${text} ${label}`);
      b.addEventListener("click", () => {
        dispatch(target());
        repaintAll();
      });
      // The readout sits between the − and + steppers.
      if (text === "−") row.append(b, value);
      else row.appendChild(b);
    }
    parent.appendChild(row);
  };

  drawer("Set a stat", (body) => {
    const stats = document.createElement("div");
    stats.className = "dev-stats";
    const statRow = (stat: DevStat, label: string, step: number) => {
      const current = () => ctx.pet()[stat];
      const { min, max } = DEV_STAT_RANGE[stat];
      leverRow(
        stats,
        label,
        current,
        [
          { text: "min", target: () => min },
          { text: "−", target: () => current() - step },
          { text: "+", target: () => current() + step },
          { text: "max", target: () => max },
        ],
        (value) => ctx.devAction({ type: "stat", stat, value }),
      );
    };
    statRow("energy", "Energy", 0.5);
    statRow("happiness", "Happiness", 0.5);
    statRow("health", "Health", 10);
    statRow("discipline", "Discipline", 10);
    statRow("weight", "Weight", 1);
    body.appendChild(stats);
  });

  // The hidden ledger: evolution's actual inputs (see determineAdultForm)
  // plus the care-mistake counter — nudged, not set, since they're tallies.
  drawer("Hidden ledger", (body) => {
    const ledger = document.createElement("div");
    ledger.className = "dev-stats";
    const hiddenRow = (stat: DevHidden, label: string) => {
      const current = () => ctx.pet().hidden[stat];
      leverRow(
        ledger,
        label,
        current,
        [
          { text: "−", target: () => -1 },
          { text: "+", target: () => 1 },
        ],
        (delta) => ctx.devAction({ type: "hidden", stat, delta }),
      );
    };
    hiddenRow("careMistakes", "Care mistakes");
    hiddenRow("discipline", "Discipline (hidden)");
    hiddenRow("nightCare", "Night care");
    hiddenRow("cakeEaten", "Cake eaten");
    hiddenRow("cubeEaten", "Cubes eaten");
    hiddenRow("carrotEaten", "Carrots eaten");
    body.appendChild(ledger);

    // Read-only mirror of evolution.ts: the game tally that feeds the
    // "favorite game" input — a tally, not a lever, so it's shown, not stepped.
    hint(body, "Game plays — the favorite counts only if one game leads outright.");
    const plays = document.createElement("div");
    plays.className = "dev-stats";
    const gameIds = Object.keys(GAME_NAMES) as GameId[];
    for (const g of gameIds) {
      readRow(plays, GAME_NAMES[g], () => {
        const { game, count, unique } = mostPlayed(ctx.pet().hidden.gamePlays);
        const n = ctx.pet().hidden.gamePlays[g];
        const isTop = unique && count > 0 && game === g;
        return isTop ? `${n} ★` : String(n);
      });
    }
    body.appendChild(plays);
  });

  // Read-only mirror of evolution.ts: the live per-form scores the ledger
  // above produces. Purely diagnostic — it never dispatches, it just reflects
  // whatever the levers set, so you can watch the projected adult move as you tune.
  drawer("Evolution", (body) => {
    hint(body, "Live form scores — the leader wins; a face within 0.5 (≈) ties and breaks at random. Tap a face for its breakdown.");
    const board = document.createElement("div");
    board.className = "dev-stats dev-scoreboard";
    // A sprite leaderboard. `hidden` forms (the mole) stay out — a dev panel is
    // still a screen, and its no-in-game-trace promise holds here too, same as
    // the Become grid. Each face is a tappable card that folds open a full
    // term-by-term breakdown; on repaint we refresh scores, re-render any open
    // breakdown, and re-sort the pack so it always ranks top-to-bottom live.
    const rankable = ADULT_ORDER.filter((f) => !ADULTS[f].hidden);

    // Render one form's breakdown into its detail panel — every term, even the
    // inactive ones (dimmed, worth 0), so you can see what *could* move it.
    const paintDetail = (host: HTMLElement, bd: FormBreakdown) => {
      host.replaceChildren();
      for (const t of bd.terms) {
        const row = document.createElement("div");
        row.className = "dev-term";
        row.classList.toggle("inactive", !t.active);
        const label = document.createElement("span");
        label.className = "dev-term-label";
        label.textContent = t.label;
        const val = document.createElement("span");
        val.className = "dev-term-value";
        const n = r1(t.value);
        val.textContent = n > 0 ? `+${n}` : String(n); // signed; −0 never shows
        row.append(label, val);
        host.appendChild(row);
        if (t.hint) {
          const hintEl = document.createElement("p");
          hintEl.className = "dev-term-hint";
          hintEl.textContent = t.hint;
          host.appendChild(hintEl);
        }
      }
      for (const note of bd.notes) {
        const noteEl = document.createElement("p");
        noteEl.className = "dev-term-hint dev-term-note";
        noteEl.textContent = note;
        host.appendChild(noteEl);
      }
    };

    const cards = new Map<AdultForm, { entry: HTMLElement; value: HTMLElement; detail: HTMLElement }>();
    for (const form of rankable) {
      const entry = document.createElement("div");
      entry.className = "dev-score-entry";
      const card = document.createElement("button");
      card.type = "button";
      card.className = "dev-stat dev-score-card";
      const face = portrait(form);
      face.className = "dev-score-face";
      const name = document.createElement("span");
      name.className = "dev-stat-label";
      name.textContent = ADULTS[form].name;
      const value = document.createElement("span");
      value.className = "dev-stat-value";
      const caret = document.createElement("span");
      caret.className = "dev-score-caret";
      caret.textContent = "▾";
      card.append(face, name, value, caret);
      const detail = document.createElement("div");
      detail.className = "dev-score-detail";
      card.addEventListener("click", () => {
        const open = entry.classList.toggle("open");
        if (open) paintDetail(detail, explainForms(ctx.pet().hidden, ctx.pet().health)[form]);
      });
      entry.append(card, detail);
      board.appendChild(entry);
      cards.set(form, { entry, value, detail });
    }
    repaints.push(() => {
      const table = explainForms(ctx.pet().hidden, ctx.pet().health);
      const top = Math.max(...rankable.map((f) => table[f].total));
      for (const form of rankable) {
        const { entry, value, detail } = cards.get(form)!;
        const v = table[form].total;
        const leader = v === top;
        value.textContent = `${r1(v)}${leader ? " ★" : top - v < 0.5 ? " ≈" : ""}`;
        entry.classList.toggle("leader", leader);
        // Keep an already-open breakdown current as levers move.
        if (entry.classList.contains("open")) paintDetail(detail, table[form]);
      }
      // Re-append in descending score order (ties keep ADULT_ORDER's order,
      // since sort is stable) so the board reads as a live ranking.
      [...rankable]
        .sort((a, b) => table[b].total - table[a].total)
        .forEach((f) => board.appendChild(cards.get(f)!.entry));
    });
    body.appendChild(board);
  });
  repaintAll();

  // Forced events close the panel — the payoff (the squat, the call bubble,
  // the evolution flash) plays out on the stage underneath.
  const devBtn = (grid: HTMLElement, text: string, action: DevAction) => {
    const b = document.createElement("button");
    b.className = "btn secondary btn-small";
    b.textContent = text;
    b.addEventListener("click", () => {
      p.close();
      ctx.devAction(action);
    });
    grid.appendChild(b);
  };

  drawer("Force an event", (body) => {
    const events = document.createElement("div");
    events.className = "dev-grid";
    devBtn(events, "Mess", { type: "poop", bad: false });
    devBtn(events, "Bad mess", { type: "poop", bad: true });
    devBtn(events, "Attention call", { type: "call", fake: false });
    devBtn(events, "Fake call", { type: "call", fake: true });
    devBtn(events, "Zoomies", { type: "zoomies" });
    devBtn(events, "Grow up", { type: "grow" });
    devBtn(events, "Ready to retire", { type: "retire-ready" });
    body.appendChild(events);
  });

  drawer("Inflict an illness", (body) => {
    const illnesses = document.createElement("div");
    illnesses.className = "dev-grid";
    for (const id of Object.keys(ILLNESSES) as IllnessId[]) {
      // ILLNESSES[id].label is lowercase for mid-sentence prose ("caught the
      // sniffles"); every other button on this screen is capitalized.
      const label = ILLNESSES[id].label;
      devBtn(illnesses, label[0].toUpperCase() + label.slice(1), { type: "illness", illness: id });
    }
    body.appendChild(illnesses);
  });

  // Two views onto the same diagnostic trail, both deliberately understated —
  // neither is a save format. History reads it in plain language, in-game; the
  // debug report dumps it verbatim for pasting somewhere else.
  const footerLabel = document.createElement("p");
  footerLabel.className = "muted";
  footerLabel.textContent = "For explaining what happened, in detail:";
  p.body.appendChild(footerLabel);
  const debugRow = document.createElement("div");
  debugRow.className = "btn-pair dev-tools-footer";
  const historyBtn = document.createElement("button");
  historyBtn.className = "btn secondary btn-small";
  historyBtn.textContent = "History";
  historyBtn.addEventListener("click", () => {
    p.close();
    openHistory(ctx);
  });
  const debugBtn = document.createElement("button");
  debugBtn.className = "btn secondary btn-small";
  debugBtn.textContent = "Copy debug report";
  debugBtn.addEventListener("click", () => {
    copyText(formatDebugReport(ctx.pet()));
    debugBtn.textContent = "Copied!";
  });
  debugRow.append(historyBtn, debugBtn);
  p.body.appendChild(debugRow);
}

// --- Backup -----------------------------------------------------------------
