// Overlay screens: Food, Care, Status, Help, Backup, History. Pure view code —
// every state change goes back through the MenuCtx callbacks. Play, Collection
// and Dev Tools live in their own modules and are re-exported here for main.ts.

import { ILLNESSES } from "../pet/types";
import type { FoodId } from "../pet/types";
import { FOODS, FOOD_ORDER, ADULTS } from "../pet/roster";
import { ageLabel } from "../pet/format";
import { MAX_HEARTS, isNight, retirementPhase } from "../pet/state";
import { seasonToday } from "./season";
import { determineAdultForm } from "../pet/evolution";
import { farmConfirmLine, farewellWalkLine, describeCondition } from "../pet/dialogue";
import { buildHistory, historyTruncated, rowTime } from "../pet/history";
import { creatureKey } from "../render/sprites";
import { iconEl } from "../render/icons";
import type { IconName } from "../render/icons";
import { weatherToday } from "./weather";
import { sharePostcard } from "../render/postcard";
import { getNotifyPref, setNotifyPref } from "./notifications";
import type { NotifyPref } from "./notifications";
import { isMuted, setMuted, playSfx, unlockAudio } from "./audio";
import { openPanel, tile, copyText, STAGE_LABEL } from "./panel";
import type { MenuCtx, Panel } from "./panel";
import { openDevTools } from "./devtools-ui";
import { openCollection } from "./collection";

// Public surface for main.ts, so its single `./ui/menus` import keeps working.
export { initMenus, closeActiveGame, handleStageTap } from "./panel";
export type { MenuCtx } from "./panel";
export { openPlay } from "./games-ui";
export { openCollection, openDevTools };

const FOOD_ICONS: Record<FoodId, IconName> = {
  burger: "burger",
  cake: "cake",
  carrot: "carrot",
  salad: "salad",
  cube: "cube",
  soup: "soup",
};

export function openFood(ctx: MenuCtx): void {
  // Nudge toward the pot when soup would actually cure what's going around —
  // otherwise the folk remedy is a mechanic nobody ever discovers.
  const sick = ctx.pet();
  const soupHelps = sick.sick && sick.illness !== null && ILLNESSES[sick.illness].soupCure;
  const p = openPanel("Food", soupHelps ? "Something warm might help." : "What's on the menu?");
  const grid = document.createElement("div");
  grid.className = "tile-grid";
  for (const id of FOOD_ORDER) {
    const f = FOODS[id];
    grid.appendChild(
      tile(FOOD_ICONS[id], f.name, () => {
        ctx.feed(id);
        p.close();
      }),
    );
  }
  p.body.appendChild(grid);
}


// --- Care -------------------------------------------------------------------
export function openCare(ctx: MenuCtx): void {
  const p = openPanel("Care", "Look after your sprite.");
  const pet = ctx.pet();

  const grid = document.createElement("div");
  grid.className = "tile-grid centered";
  // Like the Food button, the label never advertises the pet's condition —
  // reading whether it's actually sick is part of the game.
  grid.appendChild(
    tile("pill", "Give Medicine", () => {
      ctx.medicine();
      p.close();
    }),
  );
  const young = pet.stage === "baby" || pet.stage === "egg";
  grid.appendChild(
    tile(
      "whistle",
      "Discipline",
      () => {
        ctx.discipline();
        p.close();
      },
      young ? "No effect yet" : undefined,
    ),
  );
  p.body.appendChild(grid);
}

/** The retirement walk: no danger styling, no dire warning — it asked to go. */
function confirmWalk(ctx: MenuCtx, p: Panel): void {
  const pet = ctx.pet();
  p.setTitle("Walk them to the farm?", `${pet.name} is ready. They've been ready.`);
  p.body.innerHTML = "";
  const line = document.createElement("p");
  line.textContent = farewellWalkLine(pet.form);
  line.style.fontStyle = "italic";
  const confirm = document.createElement("button");
  confirm.className = "btn";
  confirm.textContent = "Walk together";
  confirm.addEventListener("click", () => {
    ctx.sendToFarm();
    p.close();
  });
  const cancel = document.createElement("button");
  cancel.className = "btn secondary";
  cancel.textContent = "One more day";
  cancel.addEventListener("click", p.close);
  p.body.append(line, confirm, cancel);
}

function confirmFarm(ctx: MenuCtx, p: Panel): void {
  const pet = ctx.pet();
  const young = pet.stage !== "adult";
  p.setTitle(
    "Send to Farm?",
    young
      ? "This is permanent. It hasn't finished growing up."
      : "This is permanent. Your sprite retires forever.",
  );
  p.body.innerHTML = "";
  const line = document.createElement("p");
  line.textContent = farmConfirmLine(pet.stage);
  line.style.fontStyle = "italic";
  if (young) line.style.color = "#8a3320";
  const confirm = document.createElement("button");
  confirm.className = "btn danger";
  confirm.textContent = young ? "Do it anyway" : "Yes, send to the farm";
  confirm.addEventListener("click", () => {
    ctx.sendToFarm();
    p.close();
  });
  const cancel = document.createElement("button");
  cancel.className = "btn secondary";
  cancel.textContent = "Never mind";
  cancel.addEventListener("click", p.close);
  p.body.append(line, confirm, cancel);
}

// --- Status -----------------------------------------------------------------

export function openStatus(ctx: MenuCtx, now: number): void {
  const pet = ctx.pet();
  const p = openPanel(pet.name, "Status");
  const list = document.createElement("div");
  list.className = "stat-list";

  const formName = pet.form ? ADULTS[pet.form].name : STAGE_LABEL[pet.stage];
  const condition = describeCondition(pet, now);
  const rows: [string, string | HTMLElement][] = [
    ["Name", pet.name],
    ["Stage", pet.form ? `Adult · ${formName}` : STAGE_LABEL[pet.stage]],
    ["Age", ageLabel(now - pet.createdAt)],
    ["Weight", `${Math.round(pet.weight)}g`],
    ["Energy", heartBar(pet.energy)],
    ["Happiness", heartBar(pet.happiness)],
    ["Health", pctBar(pet.health)],
    ["Discipline", pctBar(pet.discipline, "var(--accent)")],
    ["Condition", condition],
  ];
  for (const [label, val] of rows) {
    const row = document.createElement("div");
    row.className = "row";
    const b = document.createElement("b");
    b.textContent = label;
    row.appendChild(b);
    if (typeof val === "string") {
      const span = document.createElement("span");
      span.textContent = val;
      row.appendChild(span);
    } else {
      row.appendChild(val);
    }
    list.appendChild(row);
  }
  p.body.appendChild(list);

  // Right below Condition, before the admin buttons — this reads as a fork in
  // the pet's fate, not a settings item. A ready retiree isn't "sent"
  // anywhere — you walk them over. Same destination, entirely different button.
  const ready = retirementPhase(pet) === "ready";
  const farmBtn = document.createElement("button");
  farmBtn.className = ready
    ? "btn btn-iconed farm-btn"
    : "btn danger-outline btn-iconed farm-btn";
  farmBtn.appendChild(iconEl("barn", 18));
  farmBtn.appendChild(document.createTextNode(ready ? "Walk them to the farm" : "Send to Farm…"));
  farmBtn.addEventListener("click", () => (ready ? confirmWalk(ctx, p) : confirmFarm(ctx, p)));
  p.body.appendChild(farmBtn);

  // The postcard: a shareable framed snapshot, hidden while it's still an egg
  // (nobody sends a postcard of an egg — the stamp is already one).
  if (pet.stage !== "egg" && !pet.deadAt) {
    const cardBtn = document.createElement("button");
    cardBtn.className = "btn secondary btn-iconed farm-btn";
    cardBtn.appendChild(iconEl("stamp", 18));
    cardBtn.appendChild(document.createTextNode("Send a postcard"));
    cardBtn.addEventListener("click", () => {
      cardBtn.disabled = true;
      void sharePostcard({
        key: creatureKey(pet.stage, pet.form),
        // It's a postcard. You smile for a postcard. (Unless you're asleep.)
        mood: pet.asleep ? "sleep" : "happy",
        name: pet.name,
        night: isNight(now),
        weather: weatherToday(),
        season: seasonToday(),
        // A teen posts as the specific adult it's leaning toward — the same
        // deterministic hint the live scene tints it with (see main's render).
        variant:
          pet.stage === "teen"
            ? determineAdultForm(pet.hidden, pet.health, () => 0, pet.name)
            : null,
      }).finally(() => {
        cardBtn.disabled = false;
      });
    });
    p.body.appendChild(cardBtn);
  }

  // "Collection", not "Collection & Farm" — keeps the farm a surprise
  // until a pet actually retires there.
  const adminRow = document.createElement("div");
  adminRow.className = "btn-pair";
  const coll = document.createElement("button");
  coll.className = "btn secondary btn-iconed";
  coll.appendChild(iconEl("book", 18));
  coll.appendChild(document.createTextNode("Collection"));
  coll.addEventListener("click", () => {
    p.close();
    openCollection(ctx);
  });
  const backup = document.createElement("button");
  backup.className = "btn secondary btn-iconed";
  backup.appendChild(iconEl("disk", 18));
  backup.appendChild(document.createTextNode("Backup save"));
  backup.addEventListener("click", () => {
    p.close();
    openBackup(ctx);
  });
  adminRow.append(coll, backup);
  p.body.appendChild(adminRow);

  p.body.appendChild(soundSettings());
  p.body.appendChild(notifySettings());

  // The margin dwellers: dev tools bottom-left, the manual bottom-right.
  // Both deliberately obscure — neither is part of the game proper.
  const footer = document.createElement("div");
  footer.className = "panel-footer";
  const gear = document.createElement("button");
  gear.className = "help-hidden";
  gear.textContent = "⚙";
  gear.setAttribute("aria-label", "Dev tools");
  gear.addEventListener("click", () => {
    p.close();
    openDevTools(ctx);
  });
  const help = document.createElement("button");
  help.className = "help-hidden";
  help.textContent = "?";
  help.setAttribute("aria-label", "About all this");
  help.addEventListener("click", () => {
    p.close();
    openHelp();
  });
  footer.append(gear, help);
  p.body.appendChild(footer);
}

/** Sound on/off. Borrows the notification toggle's chrome — same shape of
 *  decision, no reason to invent a second one. */
function soundSettings(): HTMLElement {
  const wrap = document.createElement("div");
  wrap.className = "notify-settings";
  const label = document.createElement("p");
  label.className = "muted";
  label.textContent = "Sound";
  const row = document.createElement("div");
  row.className = "notify-row";
  const paint = () => {
    row.querySelectorAll("button").forEach((b) => {
      b.classList.toggle("active", (b.dataset.on === "1") === !isMuted());
    });
  };
  for (const opt of [
    { on: false, text: "Off" },
    { on: true, text: "On" },
  ]) {
    const b = document.createElement("button");
    b.className = "notify-opt";
    b.dataset.on = opt.on ? "1" : "0";
    b.textContent = opt.text;
    b.addEventListener("click", () => {
      setMuted(!opt.on);
      paint();
      // Turning it on plays the proof. This click is a gesture, so it's also
      // the moment the audio context is allowed to wake up.
      if (opt.on) {
        unlockAudio();
        playSfx("happy");
      }
    });
    row.appendChild(b);
  }
  wrap.append(label, row);
  paint();
  return wrap;
}

function notifySettings(): HTMLElement {
  const wrap = document.createElement("div");
  wrap.className = "notify-settings";
  const label = document.createElement("p");
  label.className = "muted";
  label.textContent = "Notifications";
  const row = document.createElement("div");
  row.className = "notify-row";
  const options: { pref: NotifyPref; text: string }[] = [
    { pref: "off", text: "Off" },
    { pref: "dire", text: "Dire only" },
    { pref: "all", text: "Any care drop" },
  ];
  const paint = (active: NotifyPref) => {
    row.querySelectorAll("button").forEach((b) => {
      b.classList.toggle("active", b.dataset.pref === active);
    });
  };
  for (const o of options) {
    const b = document.createElement("button");
    b.className = "notify-opt";
    b.dataset.pref = o.pref;
    b.textContent = o.text;
    b.addEventListener("click", async () => {
      const effective = await setNotifyPref(o.pref);
      paint(effective);
      if (effective !== o.pref) {
        label.textContent = "Notifications (blocked by the browser)";
      }
    });
    row.appendChild(b);
  }
  wrap.append(label, row);
  paint(getNotifyPref());
  return wrap;
}

function heartBar(v: number): HTMLElement {
  // Match the home-screen care meters: a row of pixel-art hearts snapped to
  // half-heart steps (full / half / empty), not font glyphs.
  const el = document.createElement("span");
  el.className = "heart-meter";
  const q = Math.round(v * 2) / 2;
  for (let i = 0; i < MAX_HEARTS; i++) {
    const filled = q - i;
    const name = filled >= 1 ? "heart" : filled >= 0.5 ? "hearthalf" : "heartempty";
    el.appendChild(iconEl(name, 16));
  }
  return el;
}

function pctBar(v: number, fill = "var(--health)"): HTMLElement {
  // Same chrome as the home-screen health bar: square, bordered, tan track.
  // Health fills green to match home; discipline passes its own accent.
  const bar = document.createElement("div");
  bar.className = "bar";
  const span = document.createElement("span");
  span.style.width = `${Math.max(0, Math.min(100, v))}%`;
  span.style.background = fill;
  bar.appendChild(span);
  return bar;
}

// --- Help (deliberately vague — operations, not spoilers) ---------------------
export function openHelp(): void {
  const p = openPanel("A note", undefined);
  const body = document.createElement("div");
  body.className = "help-body";
  body.innerHTML = `
    <p>It eats when hungry. It plays when bored. It sleeps when the lantern is out.</p>
    <p>Messes fester. Illness lingers. Medicine works, when it's warranted.</p>
    <p>Some fusses are real. Some are theatre. Learn to tell the difference —
    it notices whether you can.</p>
    <p class="muted">Everything else, it will have to show you itself. What it becomes is
    a record of how it was raised. No, we won't be more specific.</p>`;
  p.body.appendChild(body);
}

// --- Collection & Farm ------------------------------------------------------

export function openBackup(ctx: MenuCtx): void {
  const p = openPanel("Backup", "Copy this code to save your progress elsewhere.");
  const ta = document.createElement("textarea");
  ta.className = "code";
  ta.readOnly = true;
  ta.value = ctx.exportSave();
  const copy = document.createElement("button");
  copy.className = "btn";
  copy.textContent = "Copy code";
  copy.addEventListener("click", () => {
    copyText(ta.value);
    copy.textContent = "Copied!";
  });

  const hr = document.createElement("p");
  hr.className = "muted";
  hr.textContent = "Paste a backup code below to restore (replaces current save):";
  const inp = document.createElement("textarea");
  inp.className = "code";
  inp.placeholder = "Paste code here…";
  const restore = document.createElement("button");
  restore.className = "btn secondary";
  restore.textContent = "Restore";
  restore.addEventListener("click", () => {
    if (ctx.importSave(inp.value)) {
      p.close();
      ctx.reload();
    } else {
      restore.textContent = "Invalid code";
    }
  });

  p.body.append(ta, copy, hr, inp, restore);
}

/** The pet's life, in plain language and in reverse — the diagnostic trail as
 *  something you'd actually read. Vitals (the hourly numbers) default on:
 *  they're what you want when you're asking "why did it get sick". */
export function openHistory(ctx: MenuCtx): void {
  const pet = ctx.pet();
  const p = openPanel(pet.name, "History");
  let showVitals = true;

  // Same chrome as the sound/notification toggles — same shape of decision.
  const toggle = document.createElement("div");
  toggle.className = "notify-settings";
  const toggleLabel = document.createElement("p");
  toggleLabel.className = "muted";
  toggleLabel.textContent = "Vitals";
  const toggleRow = document.createElement("div");
  toggleRow.className = "notify-row";

  const list = document.createElement("div");
  list.className = "history-list";

  const paint = () => {
    toggleRow.querySelectorAll("button").forEach((b) => {
      b.classList.toggle("active", (b.dataset.on === "1") === showVitals);
    });
    list.innerHTML = "";
    const days = buildHistory(ctx.pet(), { includeVitals: showVitals });
    if (days.length === 0) {
      const empty = document.createElement("p");
      empty.className = "muted history-empty";
      empty.textContent = "Nothing has happened yet.";
      list.appendChild(empty);
      return;
    }
    // The ring is capped (see state.ts) — if it has evicted anything, say so
    // rather than showing a trail that looks complete but isn't.
    if (historyTruncated(ctx.pet())) {
      const warn = document.createElement("p");
      warn.className = "muted history-truncated";
      warn.textContent = "Only the most recent events are kept — older ones have been forgotten.";
      list.appendChild(warn);
    }
    for (const day of days) {
      const head = document.createElement("h3");
      head.className = "history-day";
      head.textContent = day.label;
      list.appendChild(head);
      for (const row of day.rows) {
        const el = document.createElement("div");
        el.className = row.kind === "vitals" ? "history-row vitals" : "history-row";
        const time = document.createElement("span");
        time.className = "history-time";
        time.textContent = rowTime(row.t);
        const text = document.createElement("span");
        text.className = "history-text";
        text.textContent = row.text;
        el.append(time, text);
        list.appendChild(el);
      }
    }
  };

  for (const opt of [
    { on: true, text: "Show" },
    { on: false, text: "Hide" },
  ]) {
    const b = document.createElement("button");
    b.className = "notify-opt";
    b.dataset.on = opt.on ? "1" : "0";
    b.textContent = opt.text;
    b.addEventListener("click", () => {
      showVitals = opt.on;
      paint();
    });
    toggleRow.appendChild(b);
  }
  toggle.append(toggleLabel, toggleRow);

  const back = document.createElement("button");
  back.className = "btn secondary btn-small";
  back.textContent = "Back to Dev Tools";
  back.addEventListener("click", () => {
    p.close();
    openDevTools(ctx);
  });

  p.body.append(toggle, list, back);
  paint();
}
