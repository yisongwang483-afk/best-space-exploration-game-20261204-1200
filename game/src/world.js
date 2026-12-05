// The game's rules and state, with no drawing and no browser in it: the survey ship's
// thrust physics, the six survey sites and the home station, scanning and harvesting,
// drifting asteroids, the star's solar flare cycle, the discovery log, and the win/lose
// conditions. step() advances one fixed step and returns what happened as bit flags, so
// the caller can react (and play sounds) without the world knowing about screens or audio.
// Nothing here allocates after createWorld returns.
import {
  ASTEROID, DOCK, FIELD, FLARE, HARVEST, SCAN, SHIP, SITES, SOL_SECONDS, STAR,
} from './config.js';

export const EVENT_SCAN = 1;
export const EVENT_HARVEST = 2;
export const EVENT_HIT = 4;
export const EVENT_FLARE_WARN = 8;
export const EVENT_FLARE_START = 16;
export const EVENT_WIN = 32;
export const EVENT_OVER = 64;
export const EVENT_LOG = 128;

const TWO_PI = Math.PI * 2;

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

export function createWorld(random) {
  const ship = {
    x: 0, y: 0, vx: 0, vy: 0, angle: -Math.PI / 2, thrusting: false, docked: false,
  };
  const sites = SITES.map((s) => ({
    ...s, scanned: false, scanProgress: 0, harvested: 0, harvestTick: 0,
  }));
  const asteroids = [];
  for (let index = 0; index < ASTEROID.count; index += 1) {
    const angle = random() * TWO_PI;
    const radius = ASTEROID.minRadius + random() * (ASTEROID.maxRadius - ASTEROID.minRadius);
    asteroids.push({
      x: 820 + random() * 380, y: 240 + random() * 420,
      vx: Math.cos(angle) * ASTEROID.maxSpeed * (0.3 + random() * 0.7),
      vy: Math.sin(angle) * ASTEROID.maxSpeed * (0.3 + random() * 0.7),
      r: radius, rot: random() * TWO_PI, rotSpeed: (random() - 0.5) * 0.8,
      verts: Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * TWO_PI;
        return { a, d: radius * (0.72 + random() * 0.4) };
      }),
    });
  }
  const state = {
    ship, sites, asteroids,
    fuel: SHIP.fuelMax, hull: SHIP.hullMax,
    resources: { he3: 0, alloy: 0, data: 0, credits: 0 },
    log: [], elapsed: 0, sol: 1,
    flare: { phase: 'calm', timer: FLARE.calmSeconds },
    targetId: null, scannedCount: 0, lastScanned: '',
    status: 'playing', lostReason: '',
    score: 0,
  };

  function clockText() {
    const total = state.elapsed;
    const sol = 1 + Math.floor(total / SOL_SECONDS);
    const inSol = total % SOL_SECONDS;
    const hh = Math.floor(inSol / SOL_SECONDS * 24);
    const mm = Math.floor((inSol / SOL_SECONDS * 24 - hh) * 60);
    return { sol, text: `Sol ${sol} · ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}` };
  }

  function addLog(text) {
    const { text: clock } = clockText();
    state.log.unshift({ clock, text });
    if (state.log.length > 8) state.log.length = 8;
    return EVENT_LOG;
  }

  function siteById(id) {
    for (const site of sites) if (site.id === id) return site;
    return null;
  }

  function reset() {
    ship.x = 168;
    ship.y = 200;
    ship.vx = 0;
    ship.vy = 0;
    ship.angle = -Math.PI / 2;
    ship.thrusting = false;
    ship.docked = false;
    for (const site of sites) {
      site.scanned = false;
      site.scanProgress = 0;
      site.harvested = 0;
      site.harvestTick = 0;
    }
    for (const rock of asteroids) {
      rock.x = 820 + random() * 380;
      rock.y = 240 + random() * 420;
    }
    state.fuel = SHIP.fuelMax;
    state.hull = SHIP.hullMax;
    state.resources.he3 = 0;
    state.resources.alloy = 0;
    state.resources.data = 0;
    state.resources.credits = 0;
    state.log = [];
    state.elapsed = 0;
    state.sol = 1;
    state.flare.phase = 'calm';
    state.flare.timer = FLARE.calmSeconds;
    state.targetId = null;
    state.scannedCount = 0;
    state.lastScanned = '';
    state.status = 'playing';
    state.lostReason = '';
    state.score = 0;
    addLog('Survey launched from Haven Ring. Six sites to chart in the Aureline system.');
  }

  function completeScan(site) {
    site.scanned = true;
    site.scanProgress = 1;
    const isDerelict = site.id === 'hollow';
    const data = isDerelict ? SCAN.derelictData : SCAN.dataPerSite;
    const credits = isDerelict ? SCAN.derelictCredits : SCAN.creditsPerSite;
    state.resources.data += data;
    state.resources.credits += credits;
    state.scannedCount += 1;
    state.score += data + credits;
    state.lastScanned = site.name;
    addLog(`${site.flavor} (+${data} data, +${credits} cr)`);
    return EVENT_SCAN;
  }

  /**
   * One fixed step. `thrust` is {x, y} in [-1, 1] (keyboard or autopilot steering).
   * Scanning and harvesting happen automatically while the ship holds station in range.
   * With `harmless` set (the title screen's backdrop) nothing can hurt the ship and the
   * mission can neither be won nor lost.
   */
  function step(dt, thrust, harmless) {
    if (state.status !== 'playing') return 0;
    let events = 0;
    state.elapsed += dt;
    state.sol = 1 + Math.floor(state.elapsed / SOL_SECONDS);

    // --- ship physics ---
    const mag = Math.hypot(thrust.x, thrust.y);
    ship.thrusting = mag > 0.1 && state.fuel > 0;
    if (ship.thrusting) {
      const nx = thrust.x / Math.max(1, mag);
      const ny = thrust.y / Math.max(1, mag);
      ship.vx += nx * SHIP.accel * dt;
      ship.vy += ny * SHIP.accel * dt;
      ship.angle = Math.atan2(ship.vy, ship.vx);
      state.fuel = Math.max(0, state.fuel - SHIP.fuelDrain * dt);
    }
    const drag = Math.max(0, 1 - SHIP.drag * dt);
    ship.vx *= drag;
    ship.vy *= drag;
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > SHIP.maxSpeed) {
      ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
      ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
    }
    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;
    // The chart's edge is a soft wall: bounce gently back in.
    if (ship.x < 16) { ship.x = 16; ship.vx = Math.abs(ship.vx) * 0.5; }
    if (ship.x > FIELD.width - 16) { ship.x = FIELD.width - 16; ship.vx = -Math.abs(ship.vx) * 0.5; }
    if (ship.y < 72) { ship.y = 72; ship.vy = Math.abs(ship.vy) * 0.5; }
    if (ship.y > FIELD.height - 16) { ship.y = FIELD.height - 16; ship.vy = -Math.abs(ship.vy) * 0.5; }

    // --- docking at Haven Ring: refuel and repair ---
    const haven = siteById('haven');
    const havenDist = dist(ship.x, ship.y, haven.x, haven.y);
    ship.docked = havenDist < DOCK.radius;
    if (ship.docked) {
      state.fuel = Math.min(SHIP.fuelMax, state.fuel + DOCK.fuelPerSecond * dt);
      state.hull = Math.min(SHIP.hullMax, state.hull + DOCK.hullPerSecond * dt);
    }

    // --- scanning and harvesting ---
    for (const site of sites) {
      if (site.kind === 'station') continue;
      const d = dist(ship.x, ship.y, site.x, site.y);
      const inRange = d < site.r + SCAN.reach;
      if (!inRange) {
        // A half-finished scan decays slowly when the ship leaves.
        if (!site.scanned && site.scanProgress > 0) site.scanProgress = Math.max(0, site.scanProgress - dt * 0.1);
        continue;
      }
      if (!site.scanned) {
        site.scanProgress += dt / SCAN.seconds;
        if (site.scanProgress >= 1) events |= completeScan(site);
      } else if (site.harvested < HARVEST.cap) {
        site.harvestTick += dt;
        if (site.harvestTick >= 0.5) {
          site.harvestTick -= 0.5;
          const gain = Math.min(HARVEST.perSecond * 0.5, HARVEST.cap - site.harvested);
          site.harvested += gain;
          if (site.resource === 'he3') state.resources.he3 += gain;
          else if (site.resource === 'alloy') state.resources.alloy += gain;
          else if (site.resource === 'data') state.resources.data += gain;
          state.score += gain;
          events |= EVENT_HARVEST;
        }
      }
    }

    // --- asteroids drift and bump the ship ---
    for (const rock of asteroids) {
      rock.x += rock.vx * dt;
      rock.y += rock.vy * dt;
      rock.rot += rock.rotSpeed * dt;
      if (rock.x < 700) { rock.x = 700; rock.vx = Math.abs(rock.vx); }
      if (rock.x > FIELD.width - 10) { rock.x = FIELD.width - 10; rock.vx = -Math.abs(rock.vx); }
      if (rock.y < 200) { rock.y = 200; rock.vy = Math.abs(rock.vy); }
      if (rock.y > FIELD.height - 10) { rock.y = FIELD.height - 10; rock.vy = -Math.abs(rock.vy); }
      const d = dist(ship.x, ship.y, rock.x, rock.y);
      if (d < rock.r + SHIP.radius) {
        // Shove the ship away and dent the hull; a short grace keeps one rock from
        // shredding the hull in a single pass.
        const nx = (ship.x - rock.x) / Math.max(1, d);
        const ny = (ship.y - rock.y) / Math.max(1, d);
        ship.x = rock.x + nx * (rock.r + SHIP.radius + 2);
        ship.y = rock.y + ny * (rock.r + SHIP.radius + 2);
        ship.vx = nx * 120;
        ship.vy = ny * 120;
        if (!harmless && (!rock.cooldown || rock.cooldown <= 0)) {
          state.hull = Math.max(0, state.hull - ASTEROID.hullDamage);
          rock.cooldown = 1.2;
          events |= EVENT_HIT;
        }
      }
      if (rock.cooldown > 0) rock.cooldown -= dt;
    }

    // --- solar flare cycle ---
    const flare = state.flare;
    flare.timer -= dt;
    if (flare.phase === 'calm' && flare.timer <= 0) {
      flare.phase = 'warn';
      flare.timer = FLARE.warnSeconds;
      events |= EVENT_FLARE_WARN;
      events |= addLog('WARNING: solar flare building on Aureline. Keep clear of the star.');
    } else if (flare.phase === 'warn' && flare.timer <= 0) {
      flare.phase = 'active';
      flare.timer = FLARE.activeSeconds;
      events |= EVENT_FLARE_START;
    } else if (flare.phase === 'active') {
      const starDist = dist(ship.x, ship.y, STAR.x, STAR.y);
      if (!harmless && starDist < STAR.r + FLARE.radius) {
        state.hull = Math.max(0, state.hull - FLARE.hullPerSecond * dt);
      }
      if (flare.timer <= 0) {
        flare.phase = 'calm';
        flare.timer = FLARE.calmSeconds;
        events |= addLog('Solar flare passed. The star settles back to a steady burn.');
      }
    }

    // --- win / lose ---
    if (harmless) return events;
    if (state.scannedCount >= 6 && ship.docked) {
      state.status = 'won';
      state.score += Math.round(state.fuel) + Math.round(state.hull);
      events |= EVENT_WIN;
      events |= addLog('Survey complete. All six sites charted — the Aureline system is yours.');
    } else if (state.hull <= 0) {
      state.status = 'lost';
      state.lostReason = 'destroyed';
      events |= EVENT_OVER;
    } else if (state.fuel <= 0 && !ship.docked && speed < 4) {
      state.status = 'lost';
      state.lostReason = 'stranded';
      events |= EVENT_OVER;
    }
    return events;
  }

  /**
   * Stage a completed mission through the real scan path (used by the end screenshot):
   * every site scanned, its log written, the ship docked at Haven Ring.
   */
  function stageVictory() {
    reset();
    state.elapsed = 214;
    state.sol = 1 + Math.floor(state.elapsed / SOL_SECONDS);
    for (const site of sites) {
      if (site.kind === 'station') continue;
      completeScan(site);
      site.harvested = HARVEST.cap;
      if (site.resource === 'he3') state.resources.he3 += HARVEST.cap;
      else if (site.resource === 'alloy') state.resources.alloy += HARVEST.cap;
      else if (site.resource === 'data') state.resources.data += HARVEST.cap;
    }
    state.fuel = 78;
    state.hull = 92;
    ship.x = 168;
    ship.y = 200;
    ship.vx = 0;
    ship.vy = 0;
    ship.docked = true;
    state.status = 'won';
    state.score = Math.round(state.resources.data + state.resources.credits
      + state.resources.he3 + state.resources.alloy + state.fuel + state.hull);
    state.log.unshift({ clock: 'Sol 6 · 09:41', text: 'Survey complete. All six sites charted — the Aureline system is yours.' });
  }

  reset();
  return { state, reset, step, siteById, clockText, stageVictory };
}
