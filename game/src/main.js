// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between five screens: title, play, paused, game over and mission
// complete. Clicking a world sets it as the nav target and shows its survey card.
// ?seed=N fixes the layout. ?shot=start|play|scan|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_FLARE_START, EVENT_FLARE_WARN, EVENT_HARVEST, EVENT_HIT, EVENT_OVER, EVENT_SCAN, EVENT_WIN } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, scene.selected);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  const audio = createAudio();
  let screen = SCREEN_TITLE;
  let best = readBest();
  let selected = null;
  let accumulator = 0;
  let last = performance.now();
  let harvestSoundAt = 0;

  // Screen readers (and anyone watching the page's text) hear the screen changes and each scan.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    audio.unlock();
    world.reset();
    selected = null;
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Survey launched. Chart all six sites, then return to Haven Ring.');
  }

  function endGame(won) {
    screen = won ? SCREEN_WIN : SCREEN_OVER;
    if (world.state.score > best) {
      best = Math.round(world.state.score);
      saveBest(best);
    }
    if (won) {
      audio.win();
      announce(`Survey complete. Score ${Math.round(world.state.score)}. Best ${best}.`);
    } else {
      audio.lose();
      announce(`Mission lost. Score ${Math.round(world.state.score)}. Best ${best}.`);
    }
  }

  /** A click on a world selects it as the nav target; anywhere else clears the target. */
  function handleClick() {
    const click = input.takeClick();
    if (!click) return;
    const point = renderer.toField(click.x, click.y);
    let hit = null;
    let hitD = Infinity;
    for (const site of world.state.sites) {
      const d = Math.hypot(point.x - site.x, point.y - site.y);
      if (d < site.r + 26 && d < hitD) { hitD = d; hit = site; }
    }
    if (hit) {
      selected = hit;
      world.state.targetId = hit.id;
      audio.confirm();
      announce(`${hit.name}. ${hit.desc}`);
    } else {
      selected = null;
      world.state.targetId = null;
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_CONFIRM) {
      audio.unlock();
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN) startGame();
      else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    }
    if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
    handleClick();
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      // The chart drifts behind the title: asteroids move, the star burns.
      world.step(STEP, { x: 0, y: 0 }, true);
      return;
    }
    const events = world.step(STEP, input.thrust());
    if (events & EVENT_SCAN) {
      audio.scanDone();
      announce(`${world.state.lastScanned} charted. ${world.state.scannedCount} of 6 sites.`);
    }
    if (events & EVENT_HARVEST) {
      if (performance.now() - harvestSoundAt > 700) {
        harvestSoundAt = performance.now();
        audio.harvest();
      }
    }
    if (events & EVENT_HIT) {
      audio.hit();
      announce(`Hull hit. Hull ${Math.round(world.state.hull)}%.`);
    }
    if (events & EVENT_FLARE_WARN) {
      audio.flareWarn();
      announce('Warning: solar flare building. Keep clear of the star.');
    }
    if (events & EVENT_FLARE_START) announce('Solar flare active.');
    if (events & EVENT_WIN) endGame(true);
    else if (events & EVENT_OVER) endGame(false);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, selected);
  }

  // Leaving the tab pauses a running game rather than letting the ship drift unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Aureline Drift. Press Space or click to launch the survey.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
