// Dialogue banks + selection. Voice shifts by life stage and adult form.
// Tone: cute, dry, occasionally macabre, sometimes sincere.
// House rule: profanity caps out at "hell", used sparingly.

import { ILLNESSES } from "./types";
import type { AdultForm, AttentionWant, IllnessId, PetState, Stage } from "./types";
import { OVERWEIGHT, UNDERWEIGHT } from "./state";
import type { Bank } from "./data/dialogue-stages";
import { EGG, BABY, CHILD, TEEN, GENERAL } from "./data/dialogue-stages";
import { ADULT } from "./data/dialogue-adults";
import {
  FORM_FAVGAME, TEEN_FLICKER, CALL_WANT_LINES, CALL_SATISFIED_LINES, CALL_SPOILED_LINES,
  CALL_WRONG_LINES, ILLNESS_TEMPLATES, DYING_SICK, DYING_HUNGRY, DYING_LONELY, DYING_GENERIC,
  RARE_IDLE, RAIN_LINES, SNOW_LINES, FORM_WEATHER, SEASON_LINES, FORM_SEASON, FARM_CONFIRM,
  RESTLESS_LINES, READY_LINES, FAREWELL_WALK_LINES, FORM_RETIRE, DEPARTED_NOTES, EPITAPHS,
} from "./data/dialogue-flavor";
import type { Season, RetireBeat } from "./data/dialogue-flavor";

export type Category =
  | "hatch"
  | "idle"
  | "tap"
  | "annoyed"
  | "shush" // poked again while asleep — knock it off
  | "pat" // held/rubbed, not poked — always welcome
  | "pat_enough" // patted past the point of diminishing returns
  | "feed"
  | "feed_favorite"
  | "feed_disliked"
  | "full"
  | "poop"
  | "poop_bad" // a bad-quality mess — only GENERAL defines it, everyone else falls through
  | "cake"
  | "carrot"
  | "cube"
  | "soup"
  | "soup_cure" // soup fed to a soup-curable illness — the folk remedy landing
  | "nap_cure" // woke up cured after a daytime lie-down (the vapors)
  | "medicine"
  | "dose" // first plague shot: cured of nothing yet
  | "clean"
  | "clean_nothing" // sweeping a floor with nothing on it
  | "sick"
  | "win"
  | "lose"
  | "call"
  | "discipline_correct"
  | "discipline_incorrect"
  | "sleep"
  | "wake"
  | "farm";

function bankForStage(stage: Stage): Bank {
  switch (stage) {
    case "egg":
      return EGG;
    case "baby":
      return BABY;
    case "child":
      return CHILD;
    case "teen":
      return TEEN;
    default:
      return GENERAL;
  }
}

export function pickLine(
  state: PetState,
  category: Category,
  rng: () => number = Math.random,
): string | null {
  // Adult voice takes priority, then stage voice, then the general bank.
  const sources: Bank[] = [];
  if (state.stage === "adult" && state.form) sources.push(ADULT[state.form]);
  sources.push(bankForStage(state.stage));
  sources.push(GENERAL);

  for (const bank of sources) {
    const lines = bank[category];
    if (lines && lines.length) return lines[Math.floor(rng() * lines.length)];
  }
  return null;
}

// --- Favorite-game excitement -------------------------------------------------
export function favoriteGameLine(
  form: AdultForm,
  rng: () => number = Math.random,
): string | null {
  const bank = FORM_FAVGAME[form];
  if (!bank || !bank.length) return null;
  return bank[Math.floor(rng() * bank.length)];
}

/** Occasionally the pet leaks a candidate-adult flavour line during Teen
 *  ("The Audition") — a teen-voiced hint, not the adult's own words. */
export function teenFlickerLine(
  leaning: AdultForm,
  rng: () => number = Math.random,
): string | null {
  const bank = TEEN_FLICKER[leaning];
  if (!bank || !bank.length) return null;
  return bank[Math.floor(rng() * bank.length)];
}

// --- Chattiness --------------------------------------------------------------
// Not every interaction earns a line (design note: less noise, more charm).
// Important feedback always speaks; routine chatter rolls against a per-stage /
// per-form talkativeness.

const ALWAYS_SPEAK: ReadonlySet<Category> = new Set([
  "hatch",
  "sick",
  "medicine",
  "soup_cure",
  "dose",
  "call",
  "clean_nothing", // the joke only lands if it actually comments
  "win",
  "lose",
  "full",
  "annoyed",
  "shush",
  "feed_favorite",
  "feed_disliked",
  "discipline_correct",
  "discipline_incorrect",
  "farm",
]);

// Tuned down from the first pass — routine chatter was landing too often and
// crowding out the moments that matter. Important feedback still always speaks
// (see ALWAYS_SPEAK); these only govern incidental idle/tap/feed lines.
const STAGE_CHATTINESS: Record<Stage, number> = {
  egg: 0.28,
  baby: 0.36,
  child: 0.5, // still the chatty kid, relatively
  teen: 0.22, // won't talk to you
  adult: 0.38, // overridden per form below
};

const FORM_CHATTINESS: Record<AdultForm, number> = {
  dog: 0.62,
  blob: 0.5,
  gremlin: 0.45,
  scholar: 0.4,
  office: 0.28,
  menace: 0.4,
  ghost: 0.18,
  humcube: 0.2, // quiet and cryptic, like the ghost — speaks when it matters
  carrot: 0.45, // evangelical about the lifestyle
  cosmos: 0.19, // speaks rarely, from very far away
  mole: 0.35, // heads-down; surfaces to comment, then goes back under
};

export function speakChance(state: PetState, category: Category): number {
  if (ALWAYS_SPEAK.has(category)) return 1;
  if (state.stage === "adult" && state.form) return FORM_CHATTINESS[state.form];
  return STAGE_CHATTINESS[state.stage];
}

export function shouldSpeak(
  state: PetState,
  category: Category,
  rng: () => number = Math.random,
): boolean {
  return rng() < speakChance(state, category);
}

// --- Attention calls ----------------------------------------------------------
export function attentionCallLine(
  want: AttentionWant | null,
  rng: () => number = Math.random,
): string {
  const bank = CALL_WANT_LINES[want ?? "pat"];
  return bank[Math.floor(rng() * bank.length)];
}

export function attentionSatisfiedLine(
  want: AttentionWant,
  rng: () => number = Math.random,
): string {
  const bank = CALL_SATISFIED_LINES[want];
  return bank[Math.floor(rng() * bank.length)];
}

export function attentionSpoiledLine(rng: () => number = Math.random): string {
  return CALL_SPOILED_LINES[Math.floor(rng() * CALL_SPOILED_LINES.length)];
}

export function attentionWrongLine(
  want: AttentionWant,
  rng: () => number = Math.random,
): string {
  const bank = CALL_WRONG_LINES[want];
  return bank[Math.floor(rng() * bank.length)];
}

export function illnessAnnouncement(
  name: string,
  illness: IllnessId,
  rng: () => number = Math.random,
): string {
  const t = ILLNESS_TEMPLATES[Math.floor(rng() * ILLNESS_TEMPLATES.length)];
  return t(name, ILLNESSES[illness].label);
}

// --- Dying dialogue ------------------------------------------------------------
/** True when the pet should be speaking its dying dialogue. */
export function isDying(state: PetState): boolean {
  return state.deadAt === null && (state.health <= 15 || state.zeroHealthMs > 0);
}

export function dyingLine(
  state: PetState,
  rng: () => number = Math.random,
): string {
  const bank = state.sick
    ? DYING_SICK
    : state.energy <= 0.5
      ? DYING_HUNGRY
      : state.happiness <= 0.5
        ? DYING_LONELY
        : DYING_GENERIC;
  return bank[Math.floor(rng() * bank.length)];
}

// --- Rare idle easter eggs ------------------------------------------------------
// Once in a while the idle chatter drops a reference for the household. Rolled
// at low odds by the idle loop, never labeled, never repeated on demand.
export const RARE_IDLE_CHANCE = 0.07;

export function rareIdleLine(rng: () => number = Math.random): string {
  return RARE_IDLE[Math.floor(rng() * RARE_IDLE.length)];
}

// --- Weather small talk -------------------------------------------------------
// On a wet day the idle chatter sometimes turns to the sky. General voice,
// child-and-up — a baby has no opinions on meteorology yet.
export const WEATHER_LINE_CHANCE = 0.15;

export function weatherLine(
  kind: "rain" | "snow",
  form: AdultForm | null = null,
  rng: () => number = Math.random,
): string {
  const general = kind === "snow" ? SNOW_LINES : RAIN_LINES;
  const formBank = form ? FORM_WEATHER[form]?.[kind] : undefined;
  const bank = formBank && formBank.length ? [...formBank, ...general] : general;
  return bank[Math.floor(rng() * bank.length)];
}

// --- Seasonal small talk ------------------------------------------------------
// The season gets the odd remark on a *clear* day — wet days already have the
// weather bank to talk about (snow implies winter, so this is the dry-winter
// voice, not a second snow line). Same general voice, child-and-up.
export const SEASON_LINE_CHANCE = 0.12;

export function seasonLine(
  season: Season,
  form: AdultForm | null = null,
  rng: () => number = Math.random,
): string {
  const formBank = form ? FORM_SEASON[form]?.[season] : undefined;
  const bank = formBank && formBank.length ? [...formBank, ...SEASON_LINES[season]] : SEASON_LINES[season];
  return bank[Math.floor(rng() * bank.length)];
}

export function farmConfirmLine(
  stage: Stage,
  rng: () => number = Math.random,
): string {
  const lines = FARM_CONFIRM[stage];
  return lines[Math.floor(rng() * lines.length)];
}

// --- Retirement (the long goodbye) -------------------------------------------
/** Pool a form's lines for a retirement beat with the general fallback bank. */
function retirePool(form: AdultForm | null, beat: RetireBeat, general: string[]): string[] {
  const formBank = form ? FORM_RETIRE[form]?.[beat] : undefined;
  return formBank && formBank.length ? [...formBank, ...general] : general;
}

export function retirementLine(
  phase: "restless" | "ready",
  form: AdultForm | null = null,
  rng: () => number = Math.random,
): string {
  const bank = retirePool(form, phase, phase === "ready" ? READY_LINES : RESTLESS_LINES);
  return bank[Math.floor(rng() * bank.length)];
}

export function farewellWalkLine(
  form: AdultForm | null = null,
  rng: () => number = Math.random,
): string {
  const bank = retirePool(form, "farewell", FAREWELL_WALK_LINES);
  return bank[Math.floor(rng() * bank.length)];
}

export function departedNote(
  form: AdultForm | null = null,
  rng: () => number = Math.random,
): string {
  const bank = retirePool(form, "departed", DEPARTED_NOTES);
  return bank[Math.floor(rng() * bank.length)];
}

// --- Memorial copy ------------------------------------------------------------
export function memorialLine(name: string, cause: string | null): string {
  return cause ? `${name} has died of ${cause}.` : `${name} has died.`;
}

export function epitaph(rng: () => number = Math.random): string {
  return EPITAPHS[Math.floor(rng() * EPITAPHS.length)];
}

// --- Status "Condition" flavour ---------------------------------------------
// A light, honest read of how the pet is doing right now, for the Status panel.
// Cute where it can be, plain where it must be (illness stays legible). The word
// is picked deterministically from the pet + a slow time bucket, so it holds
// steady across quick re-opens but drifts every few minutes — alive, not
// flickering. Priority runs most-urgent first: an illness outranks an empty
// bowl outranks a good mood.
const CONDITION_DRIFT_MS = 4 * 60_000;

// Weight climbs fast (feeding) and drains slow (0.15/hr drift), so it sits
// above OVERWEIGHT for long stretches on a well-fed pet. The sickness/game-joy
// mechanics still use OVERWEIGHT itself — this margin only keeps the *label*
// from dominating the Condition row every time a pet is a bit chonky.
const CONDITION_OVERWEIGHT = OVERWEIGHT + 3;

function conditionPick(pet: PetState, now: number, key: string, opts: string[]): string {
  // FNV-1a over (key + pet id), seeded by the slow time bucket. Stable and cheap.
  let h = (2166136261 ^ Math.floor(now / CONDITION_DRIFT_MS)) >>> 0;
  const s = key + pet.createdAt;
  for (let i = 0; i < s.length; i++) {
    h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  }
  return opts[(h >>> 0) % opts.length];
}

export function describeCondition(pet: PetState, now: number): string {
  const pick = (key: string, opts: string[]): string => conditionPick(pet, now, key, opts);

  if (pet.stage === "egg") {
    return pick("egg", ["Incubating", "Forming", "Becoming", "Almost someone", "Cooking quietly"]);
  }
  if (pet.sick) {
    if (!pet.illness) return "Feeling poorly"; // legacy saves: sick with no named illness
    const verb = pick("sickverb", ["Has", "Fighting", "Down with", "Nursing"]);
    return `${verb} ${ILLNESSES[pet.illness].label}`;
  }
  if (pet.asleep) {
    // Always overnight sleep (see isNight()), never a daytime nap — don't say "nap".
    return pick("asleep", [
      "Dreaming", "Fast asleep", "Sound asleep",
      "Off with the fairies", "Dreaming of snacks",
    ]);
  }
  if (pet.energy <= 0) {
    return pick("starving", ["Starving", "Famished", "Running on empty", "Absolutely ravenous"]);
  }
  if (pet.happiness <= 0) {
    return pick("miserable", ["Miserable", "Heartbroken", "Inconsolable", "In a proper sulk"]);
  }
  if (pet.health < 40) {
    return pick("rundown", ["Run down", "Under the weather", "Peaky", "A bit fragile"]);
  }
  if (pet.energy <= 1) {
    return pick("hungry", ["Hungry", "Rumbly", "Thinking about lunch", "Bowl-eyed"]);
  }
  if (pet.happiness <= 1) {
    return pick("bored", ["Bored", "Glum", "Restless", "Sulking", "Understimulated"]);
  }
  if (pet.wantsAttention && !pet.fakeCall) {
    return pick("needy", ["Needy", "Dramatic", "Fishing for attention", "Making a scene"]);
  }
  if (pet.zoomies) {
    return pick("zoomies", ["Has the zoomies", "Zooming", "Absolutely sending it", "Vibrating with energy"]);
  }
  if (pet.poops >= 2) {
    return pick("messy", ["Living in filth", "Surrounded by mess", "Unimpressed by the floor"]);
  }
  if (pet.energy <= 2) {
    return pick("peckish", ["Peckish", "Could eat", "Snackish", "Slightly rumbly"]);
  }
  if (pet.weight >= CONDITION_OVERWEIGHT) {
    return pick("chonky", ["Well-fed", "Chonky", "Rotund", "Pleasantly round", "Ate well"]);
  }
  if (pet.weight <= UNDERWEIGHT) {
    return pick("slight", ["Slight", "Needs a good meal", "All skin and pixels"]);
  }
  if (pet.happiness >= 3.5 && pet.health > 60) {
    return pick("thriving", [
      "Thriving", "Delighted", "Living the dream", "Blissful",
      "On top of the world", "Content beyond words",
    ]);
  }
  return pick("well", ["Well", "Content", "Perfectly fine", "Vibing", "At peace", "Happily unremarkable"]);
}
