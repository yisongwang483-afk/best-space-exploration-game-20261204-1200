// The screenshot scenes behind ?shot=start|play|scan|end. Each one plays the real rules
// forward from a fresh world, steered by a simple autopilot (fly to the nearest unscanned
// site, hold station inside its scan ring until the scan finishes, harvest a while, then
// move on), so the frame is what a real game looks like and the same seed always gives
// the same frame. The end scene stages a completed survey through the world's own
// stageVictory path.
import { FIELD, SCAN, STEP } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';

const START_SECONDS = 6;
const PLAY_SECONDS = 48;
const SCAN_SECONDS = 150;
const SAMPLE = STEP;

/** Pick the nearest unscanned site, or the nearest site with anything left to harvest.
 * Low on fuel, the autopilot heads home to Haven Ring instead. */
function nextTarget(state) {
  const ship = state.ship;
  if (state.fuel < 40 && !ship.docked) {
    return state.sites.find((s) => s.id === 'haven');
  }
  let best = null;
  let bestD = Infinity;
  for (const site of state.sites) {
    if (site.kind === 'station') continue;
    if (site.scanned && site.harvested >= 40) continue;
    const d = Math.hypot(site.x - ship.x, site.y - ship.y);
    if (d < bestD) { bestD = d; best = site; }
  }
  return best;
}

/**
 * Steer toward `target`: a desired velocity toward it (capped), minus the current
 * velocity, plus a push away from any asteroid close ahead. Inside a site's scan ring
 * the desired velocity is zero, so the ship holds station and scans.
 */
function autopilot(state, target) {
  const ship = state.ship;
  let tx = 0;
  let ty = 0;
  if (target) {
    const dx = target.x - ship.x;
    const dy = target.y - ship.y;
    const d = Math.hypot(dx, dy);
    // A station needs a close approach to dock; a survey site only needs its scan ring.
    const holdDist = target.kind === 'station' ? 36 : target.r + SCAN.reach - 12;
    const inRange = d < holdDist;
    if (!inRange) {
      const want = Math.min(150, d * 0.9);
      tx = (dx / d) * want;
      ty = (dy / d) * want;
    }
  }
  for (const rock of state.asteroids) {
    const dx = ship.x - rock.x;
    const dy = ship.y - rock.y;
    const d = Math.hypot(dx, dy);
    if (d < 110 && d > 1) {
      const push = (110 - d) * 2.2;
      tx += (dx / d) * push;
      ty += (dy / d) * push;
    }
  }
  let ax = tx - ship.vx;
  let ay = ty - ship.vy;
  const mag = Math.hypot(ax, ay);
  if (mag > 1) { ax /= mag; ay /= mag; }
  return { x: ax, y: ay };
}

function playFor(world, seconds, until) {
  const steps = Math.floor(seconds / SAMPLE);
  for (let i = 0; i < steps; i += 1) {
    if (world.state.status !== 'playing') break;
    if (until && until(world.state)) break;
    // Docked and refuelling: hold still until the tanks are nearly full.
    if (world.state.ship.docked && world.state.fuel < 100) {
      world.step(SAMPLE, { x: 0, y: 0 });
      continue;
    }
    const target = nextTarget(world.state);
    world.state.targetId = target ? target.id : null;
    world.step(SAMPLE, autopilot(world.state, target));
  }
}

/**
 * Set `world` to the named scene (start, play, scan or end; any other name is start)
 * and return the screen to draw over it, the best score to show, and the selected site.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'end') {
    world.stageVictory();
    return { screen: SCREEN_WIN, best: world.state.score, selected: world.siteById('haven') };
  }
  if (name === 'play') {
    playFor(world, PLAY_SECONDS);
    const target = nextTarget(world.state);
    return { screen: world.state.status === 'playing' ? SCREEN_PLAY : SCREEN_OVER, best: 0, selected: target };
  }
  if (name === 'scan') {
    playFor(world, SCAN_SECONDS, (state) => {
      const hollow = state.sites.find((s) => s.id === 'hollow');
      return hollow.scanned && hollow.harvested > 5;
    });
    const hollow = world.siteById('hollow');
    return { screen: world.state.status === 'playing' ? SCREEN_PLAY : SCREEN_OVER, best: 0, selected: hollow };
  }
  for (let i = 0; i < START_SECONDS / SAMPLE; i += 1) world.step(SAMPLE, { x: 0, y: 0 }, true);
  return { screen: SCREEN_TITLE, best: 0, selected: null };
}
