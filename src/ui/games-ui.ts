// Play menu and the six games. Games run *in the scene*: these panels only
// collect input, then hand off to scene acts, and all result text comes out
// of the sprite's mouth.

import type { GameId } from "../pet/types";
import { ADULTS } from "../pet/roster";
import { favoriteGameLine } from "../pet/dialogue";
import { judgeHigherLower, judgeRps, rollCard, rpsAiMove, resolveFetch, rollFetchSpot, fetchSuccessHalfWidth, pickHideSpot, hideSeekLine, randomWouldYou, extendHum, humMatches, cubeHumLine, GAME_NAMES, CUBE_FACES, CUBE_HUM_TARGET } from "../pet/games";
import type { RpsMove, MatchResult } from "../pet/games";
import { iconEl, digitMaskUrl } from "../render/icons";
import type { IconName } from "../render/icons";
import { playSfx, playTone, playCubeClear } from "./audio";
import { openPanel, tile, registerActiveGame, stageOverlay, splitOverlay, doneButton, closeCorner, canReplay, setStageTapHandler } from "./panel";
import type { MenuCtx, Panel } from "./panel";

// --- Play (game picker) -----------------------------------------------------
const GAME_META: { id: GameId; icon: IconName; name: string }[] = (
  [
    { id: "higherlower", icon: "dice" },
    { id: "fetch", icon: "ball" },
    { id: "rps", icon: "rock" },
    { id: "hideseek", icon: "magnifying" },
    { id: "wouldyou", icon: "question" },
    { id: "cubehum", icon: "cube" },
  ] as { id: GameId; icon: IconName }[]
).map((g) => ({ ...g, name: GAME_NAMES[g.id] }));

export function openPlay(ctx: MenuCtx): void {
  const p = openPanel("Play", "Pick a game.");
  const grid = document.createElement("div");
  grid.className = "tile-grid";
  for (const g of GAME_META) {
    grid.appendChild(tile(g.icon, g.name, () => startGame(ctx, p, g.id)));
  }
  p.body.appendChild(grid);
}

function startGame(ctx: MenuCtx, p: Panel, game: GameId): void {
  // Picking this form's preferred game earns an excited word before play.
  const pet = ctx.pet();
  if (pet.stage === "adult" && pet.form && ADULTS[pet.form].preferredGame === game) {
    const line = favoriteGameLine(pet.form);
    if (line) ctx.sayLine(line);
  }
  switch (game) {
    case "higherlower":
      p.close();
      higherLower(ctx);
      break;
    case "fetch":
      p.close();
      fetchGame(ctx);
      break;
    case "rps":
      p.close();
      rps(ctx);
      break;
    case "hideseek":
      p.close();
      hideSeek(ctx);
      break;
    case "wouldyou":
      p.close();
      wouldYou(ctx);
      break;
    case "cubehum":
      p.close();
      cubeHum(ctx);
      break;
  }
}

// In-scene game shaped like rock-paper-scissors: the pet lays down its card
// first, you call whether yours will come up higher or lower, then a quick
// tumble flips your card to see if you were right. Played as a best-of-5: a row
// of pips tracks each call, and the final tally shows in the pips before the pet
// weighs in and you can go again. Numbers are drawn in the pixel digit font so
// the whole thing sits in the same style as the rest of the game.
const HL_ROUNDS = 5;

function higherLower(ctx: MenuCtx): void {
  // Display (cards, pips) up top over the pet; the selector sits down at the
  // bottom within thumb reach.
  const { top, bottom, close: rawClose } = splitOverlay(ctx);
  const close = registerActiveGame(ctx, rawClose);
  // A small corner close, not a full-width bar — you can bail mid-match, but the
  // match's own end screen is the usual way out.
  const closeBtn = closeCorner(close);

  const hint = document.createElement("p");
  hint.className = "stage-hint";

  // Best-of-5 progress: one pip per round, filled green (won) or red (lost).
  const pipRow = document.createElement("div");
  pipRow.className = "hl-pips";
  const pips: HTMLSpanElement[] = [];
  for (let i = 0; i < HL_ROUNDS; i++) {
    const pip = document.createElement("span");
    pip.className = "hl-pip";
    pips.push(pip);
    pipRow.appendChild(pip);
  }

  // Known card sits on the right; your revealed card on the left.
  const cards = document.createElement("div");
  cards.className = "hl-cards";
  const yours = makeCard("hl-yours");
  const theirs = makeCard("hl-theirs");
  const vs = document.createElement("span");
  vs.className = "hl-vs";
  vs.textContent = "vs";
  cards.append(yours.card, vs, theirs.card);

  const choices = document.createElement("div");
  choices.className = "game-choices";
  const higher = document.createElement("button");
  higher.className = "btn btn-small";
  higher.textContent = "▲ Higher";
  const lower = document.createElement("button");
  lower.className = "btn secondary btn-small";
  lower.textContent = "▼ Lower";
  choices.append(higher, lower);

  // The end-of-match beat: a short verdict line up top by the pips, and two
  // ways forward down at the bottom — go again, or call it. The emotion is
  // carried by the filled pips, the win/lose chime, and the pet — no bespoke
  // celebration graphic.
  const result = document.createElement("div");
  result.className = "hl-result";
  result.style.display = "none";
  const resultText = document.createElement("p");
  resultText.className = "stage-hint hl-result-text";
  result.append(resultText);

  const resultButtons = document.createElement("div");
  resultButtons.className = "game-choices";
  resultButtons.style.display = "none";
  const again = document.createElement("button");
  again.className = "btn btn-small";
  again.textContent = "Play again";
  again.addEventListener("click", () => startMatch());
  resultButtons.append(again, doneButton(close));

  let them = rollCard();
  let round = 0;
  let wins = 0;
  let rolling = false;

  const newRound = () => {
    them = rollCard();
    theirs.set(them);
    yours.card.classList.remove("won", "lost");
    yours.card.classList.add("facedown");
    yours.set("?");
    higher.disabled = false;
    lower.disabled = false;
    rolling = false;
    hint.textContent = `Round ${round + 1} of ${HL_ROUNDS} — higher or lower?`;
  };

  const startMatch = () => {
    round = 0;
    wins = 0;
    for (const pip of pips) pip.className = "hl-pip";
    result.style.display = "none";
    resultButtons.style.display = "none";
    cards.style.display = "";
    choices.style.display = "";
    pipRow.style.display = "";
    newRound();
  };

  const finishMatch = () => {
    const won = wins >= 3;
    cards.style.display = "none";
    choices.style.display = "none";
    hint.textContent = "";
    resultText.textContent = won
      ? `You win — ${wins} of ${HL_ROUNDS}`
      : `Beaten — ${wins} of ${HL_ROUNDS}`;
    result.classList.toggle("won", won);
    result.classList.toggle("lost", !won);
    result.style.display = "";
    resultButtons.style.display = "";
    playSfx(won ? "win" : "lose");
    // The pet weighs in on the whole match — voice and reward — via the same
    // finishGame handoff every game uses.
    ctx.finishGame("higherlower", won);
  };

  const guess = (isHigher: boolean) => {
    if (rolling || !top.isConnected) return;
    rolling = true;
    higher.disabled = true;
    lower.disabled = true;
    hint.textContent = isHigher ? "Higher…" : "Lower…";

    let mine = rollCard();
    while (mine === them) mine = rollCard(); // no ties — always a verdict
    const won = judgeHigherLower(them, isHigher, mine) === "win";

    // Flip your card over with a slot-machine tumble, then settle on the draw.
    playSfx("roll");
    yours.card.classList.remove("facedown");
    yours.card.classList.add("rolling");
    const tumble = setInterval(() => {
      yours.set(rollCard());
    }, 70);

    setTimeout(() => {
      clearInterval(tumble);
      if (!top.isConnected) return; // torn out mid-roll (sleep, death, restore)
      yours.set(mine);
      yours.card.classList.remove("rolling");
      yours.card.classList.add(won ? "won" : "lost");
      // A light per-round cue (not the big win/lose fanfare — that's saved for
      // the final tally) plus the pip filling in.
      playSfx(won ? "found" : "empty");
      pips[round].classList.add(won ? "won" : "lost");
      if (won) wins++;
      round++;

      setTimeout(() => {
        if (!top.isConnected) return;
        if (round >= HL_ROUNDS) finishMatch();
        else newRound();
      }, 900);
    }, 620);
  };

  higher.addEventListener("click", () => guess(true));
  lower.addEventListener("click", () => guess(false));
  startMatch();
  top.append(closeBtn, hint, pipRow, cards, result);
  bottom.append(choices, resultButtons);
}

/** A single Higher/Lower card. `set` swaps the pixel digit shown (or "?"). */
function makeCard(cls: string): { card: HTMLDivElement; set: (ch: string | number) => void } {
  const card = document.createElement("div");
  card.className = `hl-card ${cls}`;
  const num = document.createElement("span");
  num.className = "hl-num";
  card.appendChild(num);
  const set = (ch: string | number) => {
    num.style.setProperty("--m", `url("${digitMaskUrl(String(ch))}")`);
  };
  return { card, set };
}

// Panel-input game: the cube hums a growing sequence of its four faces; you hum
// it back. Match all the way to CUBE_HUM_TARGET to win. The verdict — like every
// game — comes out of the sprite's mouth via finishGame().
const CUBE_PAD_COLORS = ["#8f86c4", "#d6f2fa", "#6fb8cc", "#b3abe0"];

// In-scene game: hint and status up top over the pet, the 2x2 pad grid down
// at the bottom within thumb reach — same shape as higher/lower, rps, and
// would-you-rather.
function cubeHum(ctx: MenuCtx): void {
  const { top, bottom, close: rawClose } = splitOverlay(ctx);

  const closeBtn = document.createElement("button");
  closeBtn.className = "hl-close";
  closeBtn.setAttribute("aria-label", "Close");
  closeBtn.textContent = "✕";

  const info = document.createElement("p");
  info.className = "stage-hint";
  const status = document.createElement("div");
  status.className = "game-result";
  const pads = document.createElement("div");
  pads.className = "cube-pads";

  const padEls: HTMLButtonElement[] = [];
  for (let i = 0; i < CUBE_FACES; i++) {
    const b = document.createElement("button");
    b.className = "cube-pad";
    b.style.setProperty("--pad", CUBE_PAD_COLORS[i]);
    b.appendChild(iconEl("cube", 26));
    b.addEventListener("click", () => onTap(i));
    padEls.push(b);
    pads.appendChild(b);
  }

  let seq = extendHum([]);
  let input: number[] = [];
  let accepting = false;
  let resolved = false;
  let cleared = 0; // longest hum fully reproduced — drives the reward

  // Walking away (X button, tap-outside, another nav tap) shouldn't forfeit
  // rounds already cleared — credit whatever's banked, same scoring as a miss.
  const close = registerActiveGame(ctx, () => {
    if (!resolved) {
      resolved = true;
      const won = cleared >= CUBE_HUM_TARGET;
      ctx.finishGame("cubehum", won, cubeHumLine(won), cleared);
    }
    rawClose();
  });
  closeBtn.addEventListener("click", close);

  const flash = (i: number) => {
    const el = padEls[i];
    el.classList.add("lit");
    setTimeout(() => el.classList.remove("lit"), 260);
  };

  // Play the current sequence back to the player, then open the input window.
  const playSeq = () => {
    accepting = false;
    input = [];
    status.textContent = "Listen…";
    info.textContent = `A ${seq.length}-note hum.`;
    seq.forEach((face, idx) => {
      setTimeout(() => {
        // The strip can be torn out mid-hum (close, save restore) — don't keep
        // flashing a detached node or reopen input on a dead overlay.
        if (!top.isConnected || resolved) return;
        flash(face);
        playTone(face); // each face has its own pitch — the hum is a melody
        if (idx === seq.length - 1) {
          setTimeout(() => {
            if (!top.isConnected || resolved) return;
            accepting = true;
            status.textContent = "Hum it back.";
          }, 420);
        }
      }, 480 + idx * 520);
    });
  };

  const finishAndClose = () => {
    if (resolved) return;
    accepting = false;
    // The game only ever ends on a missed note — sound the broken chain.
    playSfx("cubewrong");
    // Clearing the target length means the cube was impressed; the reward keeps
    // climbing with `cleared` regardless (see cubeHumCredit / applyGameResult).
    const won = cleared >= CUBE_HUM_TARGET;
    status.textContent = won ? "…" : "✕";
    setTimeout(() => close(), 520);
  };

  const onTap = (face: number) => {
    if (!accepting || resolved) return;
    flash(face);
    input.push(face);
    if (!humMatches(seq, input)) {
      finishAndClose();
      return;
    }
    if (input.length === seq.length) {
      // Cleared this round. The hum is endless — it just keeps getting longer
      // until you miss, and every round cleared is worth a little more.
      cleared = seq.length;
      accepting = false;
      playTone(face); // echo the last note, same as every other tap
      status.textContent = "Yes. Again, longer.";
      seq = extendHum(seq);
      setTimeout(() => {
        // Let the echoed note finish before the round-complete flourish.
        if (top.isConnected && !resolved) playCubeClear(cleared);
      }, 180);
      setTimeout(() => {
        if (top.isConnected && !resolved) playSeq();
      }, 720);
    } else {
      playTone(face); // hum back the note you just pressed, in its own pitch
    }
  };

  top.append(closeBtn, info, status);
  bottom.append(pads);
  playSeq();
}

// In-scene game: throw meter over the stage, animation in the scene.
// Loops: after each throw plays out, the meter comes right back.
function fetchGame(ctx: MenuCtx): void {
  // Just the slider up top; the throw is a little ball you tap down low, so
  // nothing but a small ball ever sits over the pet.
  const { el: top, close: closeTop } = stageOverlay(ctx);
  const track = document.createElement("div");
  track.className = "throw-track";
  const sweet = document.createElement("div");
  sweet.className = "sweet";
  // Fresh sweet spot every throw — it moves and changes width, so some are
  // easy and some are tight. Draw the green to match exactly where we'll judge.
  const spot = rollFetchSpot();
  const hw = fetchSuccessHalfWidth(spot.span);
  sweet.style.left = `${(spot.center - hw) * 100}%`;
  sweet.style.width = `${hw * 2 * 100}%`;
  const marker = document.createElement("div");
  marker.className = "marker";
  track.append(sweet, marker);

  // The throw itself: a cute bobbing ball floating near the bottom.
  const ball = document.createElement("button");
  ball.className = "fetch-ball";
  ball.setAttribute("aria-label", "Throw the ball");
  ball.appendChild(iconEl("ball", 48));
  ctx.stageEl().appendChild(ball);
  const close = () => {
    closeTop();
    ball.remove();
  };

  let pos = 0;
  let dir = 1;
  let raf = 0;
  const animate = () => {
    // The overlay can be torn out from under us (death act, save restore) —
    // don't keep a zombie rAF loop mutating a detached node.
    if (!top.isConnected) return;
    pos += dir * 0.018;
    if (pos >= 1) {
      pos = 1;
      dir = -1;
    } else if (pos <= 0) {
      pos = 0;
      dir = 1;
    }
    marker.style.left = `calc(${pos * 100}% - 3px)`;
    raf = requestAnimationFrame(animate);
  };
  raf = requestAnimationFrame(animate);
  const dismiss = registerActiveGame(ctx, () => {
    cancelAnimationFrame(raf);
    close();
  });

  ball.addEventListener("click", () => {
    const res = resolveFetch(pos, undefined, ctx.pet().stage, spot);
    dismiss();
    playSfx("throw"); // the ball leaves your hand
    if (ctx.pet().form === "dog") playSfx("bark"); // fetch is its favorite game — it says so
    // The chase runs ~2.5s; when it comes back with a prize, chirp partway
    // through — well before the win/lose verdict lands at the animation's end.
    if (res.success) setTimeout(() => playSfx("fetchback"), 1700);
    // The whole point: you see the throw, the chase, and the (non-)return —
    // and the animation matches the variant (sock, over the fence, wrong way…).
    ctx.scene().playFetch(pos, res.variant, () => {
      ctx.finishGame("fetch", res.success, res.line);
      if (canReplay(ctx)) fetchGame(ctx);
    });
  });

  const hint = document.createElement("p");
  hint.className = "stage-hint";
  hint.textContent = "Tap the ball on the green.";
  top.append(closeCorner(dismiss), hint, track);
}

const RPS_ROUNDS = 3;
const RPS_WINS_NEEDED = 2; // best of 3 — majority of 3 rounds; short of that, the match ties

// In-scene game: pick a move down at the bottom, watch it fly up into the
// countdown at the sprite. Played as a best-of-3, same shape as
// higher/lower — a pip per round (green/red/yellow), then the pet weighs in
// once on the whole match and you can go again. A tied round still counts:
// if neither side reaches the win threshold across all 3 rounds, the match
// itself is a tie.
function rps(ctx: MenuCtx): void {
  const cheat = ctx.pet().form === "gremlin";
  // Display up top over the pet; the three moves sit in a selector strip down
  // at the bottom, within thumb reach — same shape as higher/lower's cards
  // and would-you-rather's answers.
  const { top, bottom, close: rawClose } = splitOverlay(ctx);
  const close = registerActiveGame(ctx, rawClose);
  const closeBtn = closeCorner(close);

  const hint = document.createElement("p");
  hint.className = "stage-hint";

  // Best-of-3 progress: one pip per round, filled green (won), red (lost),
  // or yellow (tied) — same component as higher/lower's match tally.
  const pipRow = document.createElement("div");
  pipRow.className = "hl-pips";
  const pips: HTMLSpanElement[] = [];
  for (let i = 0; i < RPS_ROUNDS; i++) {
    const pip = document.createElement("span");
    pip.className = "hl-pip";
    pips.push(pip);
    pipRow.appendChild(pip);
  }

  const choices = document.createElement("div");
  choices.className = "rps-choices";
  const moves: { m: RpsMove; icon: IconName; label: string }[] = [
    { m: "rock", icon: "rock", label: "Rock" },
    { m: "paper", icon: "paper", label: "Paper" },
    { m: "scissors", icon: "scissors", label: "Scissors" },
  ];

  // The end-of-match beat: a verdict line up top by the pips, and two ways
  // forward down at the bottom — same pattern as higher/lower.
  const result = document.createElement("div");
  result.className = "hl-result";
  result.style.display = "none";
  const resultText = document.createElement("p");
  resultText.className = "stage-hint hl-result-text";
  result.append(resultText);

  const resultButtons = document.createElement("div");
  resultButtons.className = "game-choices";
  resultButtons.style.display = "none";
  const again = document.createElement("button");
  again.className = "btn btn-small";
  again.textContent = "Play again";
  again.addEventListener("click", () => startMatch());
  resultButtons.append(again, doneButton(close));

  let round = 0; // rounds settled so far, decisive or tied
  let wins = 0;
  let losses = 0;
  let picked = false;

  const newRound = () => {
    picked = false;
    choices.classList.remove("rps-chosen");
    hint.textContent =
      round === 0 ? `Round 1 of ${RPS_ROUNDS} — choose your weapon.` : `Round ${round + 1} of ${RPS_ROUNDS} — choose again.`;
  };

  const startMatch = () => {
    round = 0;
    wins = 0;
    losses = 0;
    for (const pip of pips) pip.className = "hl-pip";
    result.style.display = "none";
    resultButtons.style.display = "none";
    choices.style.display = "";
    newRound();
  };

  const finishMatch = () => {
    // Neither side reaching the win threshold across all 3 rounds is a match
    // tie — the same "splits the difference" spirit as a single tied round.
    const won: MatchResult = wins >= RPS_WINS_NEEDED ? true : losses >= RPS_WINS_NEEDED ? false : "tie";
    choices.style.display = "none";
    hint.textContent = "";
    resultText.textContent =
      won === "tie" ? `Tied — ${wins} of ${round}` : won ? `You win — ${wins} of ${round}` : `Beaten — ${wins} of ${round}`;
    result.classList.toggle("won", won === true);
    result.classList.toggle("lost", won === false);
    result.classList.toggle("tied", won === "tie");
    result.style.display = "";
    resultButtons.style.display = "";
    playSfx(won === "tie" ? "tie" : won ? "win" : "lose");
    // The pet weighs in on the whole match, not each throw — same handoff
    // every other match-shaped game uses.
    ctx.finishGame("rps", won);
  };

  for (const { m, icon, label } of moves) {
    const b = document.createElement("button");
    b.className = "rps-choice";
    b.setAttribute("aria-label", label);
    b.appendChild(iconEl(icon, 30));
    b.addEventListener("click", () => {
      if (picked || !top.isConnected) return; // one throw per round — no double-taps mid-flight
      picked = true;
      choices.classList.add("rps-chosen");
      const ai = rpsAiMove(m, cheat);
      const outcome = judgeRps(m, ai);
      ctx.scene().playRps(m as IconName, ai as IconName, outcome, () => {
        if (!top.isConnected) return; // torn out mid-reveal (sleep, death, restore)
        if (outcome === "tie") {
          ctx.sayLine("A tie. How embarrassing for us both.");
        } else if (outcome === "lose" && cheat && Math.random() < 0.3) {
          // The pick-after-you animation already shows the cheat; this is
          // just an occasional confession, not every losing round.
          ctx.sayLine("I definitely cheated.");
        }
        const pipClass = outcome === "tie" ? "tied" : outcome === "win" ? "won" : "lost";
        pips[round].classList.add(pipClass);
        if (outcome === "win") wins++;
        else if (outcome === "lose") losses++;
        round++;
        // Play out all 3 rounds regardless of when the match is already
        // decided — same as higher/lower's full 5.
        if (round >= RPS_ROUNDS) {
          finishMatch();
        } else {
          newRound();
        }
      });
    });
    choices.appendChild(b);
  }

  startMatch();
  top.append(closeBtn, hint, pipRow, result);
  bottom.append(choices, resultButtons);
}

// In-scene game: the sprite actually vanishes, then pops out of its spot.
// Loops: after the reveal, one tap hides it again.
function hideSeek(ctx: MenuCtx): void {
  const spot = pickHideSpot();
  // Sometimes it hides… imperfectly, and a scrap of head stays showing at the
  // spot. A freebie round for anyone paying attention.
  const peek = Math.random() < 0.3 ? spot : null;
  playSfx("hide"); // scurries off
  ctx.scene().playHide(peek, () => {
    // Prompt up top over the pet; the guess itself is a tap on the scene, so
    // there's nothing to anchor at the bottom.
    const { el, close: rawClose } = stageOverlay(ctx);
    // Navigating away entirely (a nav tap, opening another panel) skips the
    // guess phase without resolving it. The creature is still off-scene then,
    // so bring it back — otherwise it's stuck invisible until the next round.
    let resolved = false;
    const close = registerActiveGame(ctx, () => {
      setStageTapHandler(null);
      rawClose();
      if (!resolved) ctx.scene().playReveal(spot);
    });
    const closeBtn = closeCorner(close);

    const hint = document.createElement("p");
    hint.className = "stage-hint";
    hint.textContent = "Where did it go? Tap the stump, flowers, fence, or mushroom.";

    const guess = (won: boolean) => {
      resolved = true;
      close();
      // Sound the reveal now, at the start of the ~1.4s pop-out — the
      // win/lose verdict still lands later, at the animation's end.
      playSfx(won ? "found" : "empty");
      ctx.scene().playReveal(spot, () => {
        ctx.finishGame("hideseek", won, hideSeekLine(won, spot));
        if (canReplay(ctx)) hideSeekAgain(ctx);
      });
    };

    // Any tap on the stage is the guess — landing on the real spot wins,
    // landing anywhere else (a wrong spot, empty grass) just loses. It never
    // falls through to "exit the game".
    setStageTapHandler((x, y) => {
      const s = ctx.scene().hideSpotAt(x, y);
      guess(s === spot);
      return true;
    });

    el.append(closeBtn, hint);
  });
}

/** The between-rounds beat: hide again, or call it. */
function hideSeekAgain(ctx: MenuCtx): void {
  const { el, close: rawClose } = stageOverlay(ctx, "bottom");
  const close = registerActiveGame(ctx, rawClose);
  const row = document.createElement("div");
  row.className = "game-choices";
  const again = document.createElement("button");
  again.className = "btn btn-small";
  again.textContent = "Hide again";
  again.addEventListener("click", () => {
    close();
    hideSeek(ctx);
  });
  row.append(again, doneButton(close));
  el.append(row);
}

// In-scene game: the question floats over the stage so the pet's judgment is
// visible the moment you answer — and the next question is one tap away.
function wouldYou(ctx: MenuCtx): void {
  // Prompt up top over the pet; the two answers sit down at the bottom, in reach.
  const { top, bottom, close: rawClose } = splitOverlay(ctx);
  const close = registerActiveGame(ctx, rawClose);
  const q = randomWouldYou();
  const hint = document.createElement("p");
  hint.className = "stage-hint";
  hint.textContent = "Would you rather…";
  const choices = document.createElement("div");
  choices.className = "game-choices";
  const answer = (judge: string) => {
    close();
    // Not win/lose — always a small happiness bump.
    ctx.finishGame("wouldyou", true, judge);
    if (canReplay(ctx)) wouldYou(ctx);
  };
  for (const [label, judge] of [
    [q.a, q.judgeA],
    [q.b, q.judgeB],
  ] as const) {
    const b = document.createElement("button");
    b.className = "btn secondary btn-small";
    b.textContent = label;
    b.addEventListener("click", () => answer(judge));
    choices.appendChild(b);
  }
  top.append(hint);
  bottom.append(choices, doneButton(close));
}
