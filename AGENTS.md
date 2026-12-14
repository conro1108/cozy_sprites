# AGENTS.md

Cozy Sprites is a mobile-first pixel-art virtual pet (Tamagotchi-style). Raise
an egg through baby → child → teen → adult; care choices steer which of ten
adult personalities it becomes (six standard, three earnable secrets, one
pure-luck double-secret).

TypeScript + Vite, no framework. `src/pet/` is game logic and state, `src/render/`
draws sprites/scenes to canvas, `src/ui/` handles menus/audio/notifications.
Tests are Vitest, colocated as `*.test.ts`. Keep the suite small: one test per important flow in `src/pet/`, none for devtools, audio, rendering, or cosmetic date logic. Don't add edge-case tests; a small bug is cheaper than a big suite.

`npm run dev` / `npm test` / `npm run build`.

## Map — where to look

Every file opens with a header comment saying what it owns; read that before
grepping. Big data tables live apart from the logic that uses them.

| Want to change… | File |
|---|---|
| Stat decay, sleep, illness, death, feed/play/clean/discipline/pat/tap | `pet/state.ts` |
| Which adult form a pet becomes | `pet/evolution.ts` |
| Types, stages, illness defs | `pet/types.ts`; foods & forms in `pet/roster.ts` |
| What the pet says (selection logic) | `pet/dialogue.ts`; line banks in `pet/data/dialogue-{stages,adults,flavor}.ts` |
| Mini-game rules (pure, rng-injected) | `pet/games.ts`; Would-You-Rather prompts in `pet/data/would-you.ts` |
| Save/load/export | `pet/persistence.ts` |
| History screen data, memories, notification predictor | `pet/history.ts`, `pet/memories.ts`, `pet/schedule.ts` |
| Creature animation, wander, acts (fetch/rps/hide…), sprite quantization | `render/scene.ts` (`Scene` class) |
| Static backdrop/prop drawing (fence, stump, sky, flowers, poop, …) | `render/scenery.ts`; palettes & hill/sky tables in `render/environment.ts` |
| Pet pixel art per stage/form | `render/sprites.ts`; UI icons `render/icons.ts`; farm props `render/props.ts` |
| Game loop, tick, gestures, boot, wiring actions → state | `main.ts` |
| Overlay shell, `MenuCtx`, shared panel helpers | `ui/panel.ts` |
| Food/Care/Status/Help/Backup/History screens | `ui/menus.ts` |
| Play menu + the six game panels | `ui/games-ui.ts` |
| Collection / farm pasture | `ui/collection.ts` |
| Dev tools panel | `ui/devtools-ui.ts`; the levers it pulls in `pet/devtools.ts` |
| Sound, notifications, season/weather/festival | `ui/audio.ts`, `ui/notifications.ts`, `ui/{season,weather,festival}.ts` |
| Styling | `style.css` |

`SPEC.md` is the plain-language description of current behavior; `AREAS.md`
is unbuilt design notes.

## Sprite rendering — hard rule

Never draw sprite art with non-integer `ctx.scale()`/`ctx.rotate()` — on the
tiny scene buffer that resamples the 16×16 art off the pixel grid (unequal
eyes, outlines that double or vanish, sheared pixels). All creature
deformation (squash/tilt/flip) goes through `drawSpriteQuantized` in
`src/render/scene.ts`; read its docblock before changing animation or adding
draw paths. Squash must *thin* rows (±1px), never drop whole rows — 1px
features disappear otherwise. Unit tests can't catch visual regressions here:
for large rendering changes, verify with the `verify-heavy` skill (headless
browser screenshots) before calling them done.

## No live data migrations

Don't add backward-compat handling for old `PetState` shapes (e.g. `field ??
default` patterns in `persistence.ts` for newly-added fields). Export/import
is the only persistence boundary and is treated as atomic — there are no
in-flight saves on an old schema to upgrade. When adding a field, just add it
to the type and to `createPet`; skip the migration shim.
