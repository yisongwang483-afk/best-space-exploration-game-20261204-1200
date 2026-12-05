// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the backdrop
// colour. A pre-rendered starfield and nebula sit behind the chart; planets, the ship and
// the HUD are drawn fresh each frame. Canvas text for the HUD, the discovery log and the
// panels. Text that holds a number is rebuilt only when the number changes, so a frame
// allocates nothing it can avoid.
import { FIELD, FLARE, FONT, PALETTE, SCAN, SHIP, STAR } from './config.js';
import { createRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

const PANEL = { width: 640, top: 150, line: 30, bottom: 64 };
const LOG = { x: 1002, y: 66, width: 264, maxEntries: 6, entryGap: 46 };

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const fuelLabel = cachedLabel('FUEL ');
  const hullLabel = cachedLabel('HULL ');
  const he3Label = cachedLabel('He-3 ');
  const alloyLabel = cachedLabel('ALLOY ');
  const dataLabel = cachedLabel('DATA ');
  const creditsLabel = cachedLabel('CR ');
  const sitesLabel = cachedLabel('SITES ');
  const scoreLabel = cachedLabel('SCORE ');

  // The background is painted once, at boot, onto an offscreen canvas: 150 stars and
  // three soft nebulae, seeded so every run looks the same.
  const bg = document.createElement('canvas');
  bg.width = FIELD.width;
  bg.height = FIELD.height;
  {
    const b = bg.getContext('2d');
    const rnd = createRandom(20261205);
    const grad = b.createLinearGradient(0, 0, 0, FIELD.height);
    grad.addColorStop(0, '#0a0e1e');
    grad.addColorStop(0.55, '#070a16');
    grad.addColorStop(1, '#05070f');
    b.fillStyle = grad;
    b.fillRect(0, 0, FIELD.width, FIELD.height);
    const nebulae = [
      { x: 980, y: 560, r: 260, c: 'rgba(64, 80, 160, 0.16)' },
      { x: 180, y: 560, r: 220, c: 'rgba(120, 60, 140, 0.13)' },
      { x: 700, y: 90, r: 200, c: 'rgba(40, 110, 130, 0.12)' },
    ];
    for (const n of nebulae) {
      const g = b.createRadialGradient(n.x, n.y, 0, n.x, n.y, n.r);
      g.addColorStop(0, n.c);
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      b.fillStyle = g;
      b.fillRect(n.x - n.r, n.y - n.r, n.r * 2, n.r * 2);
    }
    for (let i = 0; i < 170; i += 1) {
      const x = rnd() * FIELD.width;
      const y = 60 + rnd() * (FIELD.height - 70);
      const r = rnd() * 1.4 + 0.3;
      const a = 0.35 + rnd() * 0.65;
      b.fillStyle = `rgba(230, 238, 255, ${a})`;
      b.beginPath();
      b.arc(x, y, r, 0, Math.PI * 2);
      b.fill();
    }
    // A few brighter stars with a cross sparkle.
    for (let i = 0; i < 14; i += 1) {
      const x = rnd() * FIELD.width;
      const y = 60 + rnd() * (FIELD.height - 70);
      const r = 1.6 + rnd() * 1.2;
      b.strokeStyle = 'rgba(220, 232, 255, 0.7)';
      b.lineWidth = 1;
      b.beginPath();
      b.moveTo(x - r * 3, y); b.lineTo(x + r * 3, y);
      b.moveTo(x, y - r * 3); b.lineTo(x, y + r * 3);
      b.stroke();
      b.fillStyle = 'rgba(255, 255, 255, 0.9)';
      b.beginPath();
      b.arc(x, y, r, 0, Math.PI * 2);
      b.fill();
    }
  }

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, weight) {
    const key = `${weight || ''}${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight ? `${weight} ` : ''}${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function wrapLines(value, maxWidth, size, weight) {
    const key = `${weight || ''}${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight ? `${weight} ` : ''}${size}px ${FONT}`);
    context.font = fonts.get(key);
    const words = String(value).split(' ');
    const lines = [];
    let line = '';
    for (const word of words) {
      const test = line ? `${line} ${word}` : word;
      if (context.measureText(test).width > maxWidth && line) {
        lines.push(line);
        line = word;
      } else line = test;
    }
    if (line) lines.push(line);
    return lines;
  }

  function circle(x, y, r, color) {
    context.fillStyle = color;
    context.beginPath();
    context.arc(x, y, r, 0, Math.PI * 2);
    context.fill();
  }

  function drawStar(state) {
    // Flare glow: the star burns brighter while a flare is active.
    const flare = state.flare.phase === 'active' ? 1 : state.flare.phase === 'warn' ? 0.5 : 0;
    const glow = context.createRadialGradient(STAR.x, STAR.y, 0, STAR.x, STAR.y, STAR.r + 70 + flare * 60);
    glow.addColorStop(0, flare ? 'rgba(255, 120, 60, 0.85)' : 'rgba(255, 179, 71, 0.75)');
    glow.addColorStop(0.5, 'rgba(255, 140, 60, 0.18)');
    glow.addColorStop(1, 'rgba(255, 140, 60, 0)');
    context.fillStyle = glow;
    context.beginPath();
    context.arc(STAR.x, STAR.y, STAR.r + 70 + flare * 60, 0, Math.PI * 2);
    context.fill();
    const body = context.createRadialGradient(STAR.x - 10, STAR.y - 12, 4, STAR.x, STAR.y, STAR.r);
    body.addColorStop(0, '#fff3c4');
    body.addColorStop(0.55, '#ffb347');
    body.addColorStop(1, '#e5533d');
    context.fillStyle = body;
    context.beginPath();
    context.arc(STAR.x, STAR.y, STAR.r, 0, Math.PI * 2);
    context.fill();
    if (state.flare.phase !== 'calm') {
      context.strokeStyle = flare ? 'rgba(255, 90, 50, 0.8)' : 'rgba(255, 180, 80, 0.55)';
      context.lineWidth = 2;
      context.setLineDash([10, 8]);
      context.beginPath();
      context.arc(STAR.x, STAR.y, STAR.r + FLARE.radius, 0, Math.PI * 2);
      context.stroke();
      context.setLineDash([]);
    }
    text('AURELINE', STAR.x, STAR.y + STAR.r + 22, 14, PALETTE.muted, 'center', '600');
  }

  function drawOrbits(state) {
    context.strokeStyle = 'rgba(140, 170, 255, 0.10)';
    context.lineWidth = 1;
    context.setLineDash([3, 9]);
    for (const site of state.sites) {
      const r = Math.hypot(site.x - STAR.x, site.y - STAR.y);
      context.beginPath();
      context.arc(STAR.x, STAR.y, r, 0, Math.PI * 2);
      context.stroke();
    }
    context.setLineDash([]);
  }

  function drawSite(site, state) {
    if (site.kind === 'station') {
      // Haven Ring: a ring station with spokes and a docking beacon.
      context.strokeStyle = site.scanned ? PALETTE.accent : '#9fb4d8';
      context.lineWidth = 5;
      context.beginPath();
      context.arc(site.x, site.y, site.r, 0, Math.PI * 2);
      context.stroke();
      context.lineWidth = 2;
      context.beginPath();
      context.arc(site.x, site.y, site.r * 0.55, 0, Math.PI * 2);
      context.stroke();
      for (let i = 0; i < 4; i += 1) {
        const a = (i / 4) * Math.PI * 2 + 0.4;
        context.beginPath();
        context.moveTo(site.x + Math.cos(a) * site.r * 0.55, site.y + Math.sin(a) * site.r * 0.55);
        context.lineTo(site.x + Math.cos(a) * site.r, site.y + Math.sin(a) * site.r);
        context.stroke();
      }
      const pulse = 0.5 + 0.5 * Math.sin(state.elapsed * 2.4);
      circle(site.x, site.y, 4 + pulse * 2, `rgba(255, 209, 102, ${0.5 + pulse * 0.5})`);
    } else if (site.kind === 'derelict') {
      // The Hollow Signal: a dark ark with a blinking beacon.
      context.save();
      context.translate(site.x, site.y);
      context.rotate(-0.5);
      context.fillStyle = '#3a2f1c';
      context.fillRect(-16, -6, 32, 12);
      context.fillStyle = '#c9a86a';
      context.fillRect(-22, -3, 8, 6);
      context.fillRect(10, -9, 12, 18);
      context.restore();
      const pulse = 0.5 + 0.5 * Math.sin(state.elapsed * 3);
      circle(site.x + 14, site.y - 12, 3, `rgba(255, 120, 90, ${0.4 + pulse * 0.6})`);
    } else {
      // A planet: gradient sphere, night terminator, thin atmosphere.
      const g = context.createRadialGradient(
        site.x - site.r * 0.35, site.y - site.r * 0.4, site.r * 0.1,
        site.x, site.y, site.r,
      );
      g.addColorStop(0, site.color);
      g.addColorStop(0.7, site.color2);
      g.addColorStop(1, '#0a0c14');
      context.fillStyle = g;
      context.beginPath();
      context.arc(site.x, site.y, site.r, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = site.color;
      context.globalAlpha = 0.35;
      context.lineWidth = 2;
      context.beginPath();
      context.arc(site.x, site.y, site.r + 3, 0, Math.PI * 2);
      context.stroke();
      context.globalAlpha = 1;
      if (site.id === 'glasmere') {
        // Ice rings.
        context.strokeStyle = 'rgba(200, 230, 245, 0.4)';
        context.lineWidth = 3;
        context.beginPath();
        context.ellipse(site.x, site.y, site.r + 12, (site.r + 12) * 0.28, -0.4, 0, Math.PI * 2);
        context.stroke();
      }
      if (site.id === 'cinder') {
        // Lava cracks.
        context.strokeStyle = 'rgba(255, 200, 80, 0.75)';
        context.lineWidth = 1.5;
        context.beginPath();
        context.moveTo(site.x - 12, site.y - 6);
        context.lineTo(site.x - 2, site.y + 2);
        context.lineTo(site.x + 8, site.y - 4);
        context.moveTo(site.x - 4, site.y + 12);
        context.lineTo(site.x + 6, site.y + 14);
        context.stroke();
      }
    }

    // Name label, and what the survey found once scanned.
    const labelY = site.y + site.r + 20;
    text(site.name, site.x, labelY, 14, site.scanned ? PALETTE.accent : PALETTE.text, 'center', '600');
    if (site.kind !== 'station') {
      if (site.scanned) {
        const res = site.resource === 'he3' ? 'He-3' : site.resource === 'alloy' ? 'ALLOY' : 'DATA';
        const left = Math.max(0, Math.round(40 - site.harvested));
        text(`${res} · ${left} left`, site.x, labelY + 16, 12, PALETTE.muted, 'center');
      } else if (site.scanProgress > 0) {
        text(`SCANNING ${Math.round(site.scanProgress * 100)}%`, site.x, labelY + 16, 12, PALETTE.accent, 'center', '600');
      } else {
        text('UNSCANNED', site.x, labelY + 16, 12, 'rgba(147, 161, 196, 0.75)', 'center');
      }
    }

    // Scan progress ring around the site while scanning.
    if (!site.scanned && site.scanProgress > 0) {
      context.strokeStyle = PALETTE.accent;
      context.lineWidth = 3;
      context.beginPath();
      context.arc(site.x, site.y, site.r + 9, -Math.PI / 2, -Math.PI / 2 + site.scanProgress * Math.PI * 2);
      context.stroke();
    }
    // A scanned site wears a small gold diamond.
    if (site.scanned) {
      context.fillStyle = PALETTE.accent;
      context.save();
      context.translate(site.x, site.y - site.r - 12);
      context.rotate(Math.PI / 4);
      context.fillRect(-4, -4, 8, 8);
      context.restore();
    }
  }

  function drawAsteroids(state) {
    context.fillStyle = '#6d7688';
    context.strokeStyle = '#8b93a3';
    context.lineWidth = 1;
    for (const rock of state.asteroids) {
      context.beginPath();
      for (let i = 0; i < rock.verts.length; i += 1) {
        const v = rock.verts[i];
        const a = v.a + rock.rot;
        const px = rock.x + Math.cos(a) * v.d;
        const py = rock.y + Math.sin(a) * v.d;
        if (i === 0) context.moveTo(px, py);
        else context.lineTo(px, py);
      }
      context.closePath();
      context.fill();
      context.stroke();
    }
  }

  function drawShip(state) {
    const ship = state.ship;
    // Nav line to the targeted site.
    if (state.targetId) {
      const target = state.sites.find((s) => s.id === state.targetId);
      if (target) {
        context.strokeStyle = 'rgba(255, 209, 102, 0.55)';
        context.lineWidth = 1.5;
        context.setLineDash([6, 6]);
        context.beginPath();
        context.moveTo(ship.x, ship.y);
        context.lineTo(target.x, target.y);
        context.stroke();
        context.setLineDash([]);
        const d = Math.hypot(target.x - ship.x, target.y - ship.y);
        const midX = (ship.x + target.x) / 2;
        const midY = (ship.y + target.y) / 2 - 10;
        text(`${target.name} · ${Math.round(d * 1.4)} km`, midX, midY, 13, PALETTE.accent, 'center', '600');
      }
    }
    // Scan/harvest reach ring while a site is close.
    const near = state.sites.find((s) => s.kind !== 'station'
      && Math.hypot(ship.x - s.x, ship.y - s.y) < s.r + SCAN.reach + 30);
    if (near) {
      context.strokeStyle = near.scanned ? 'rgba(126, 224, 129, 0.35)' : 'rgba(255, 209, 102, 0.4)';
      context.lineWidth = 1.5;
      context.setLineDash([4, 6]);
      context.beginPath();
      context.arc(near.x, near.y, near.r + SCAN.reach, 0, Math.PI * 2);
      context.stroke();
      context.setLineDash([]);
    }
    // The ship: a dart with a cockpit and an engine flame while thrusting.
    context.save();
    context.translate(ship.x, ship.y);
    context.rotate(ship.angle);
    if (ship.thrusting) {
      const flick = 10 + Math.random() * 8;
      context.fillStyle = 'rgba(255, 170, 60, 0.9)';
      context.beginPath();
      context.moveTo(-SHIP.radius * 0.7, 5);
      context.lineTo(-SHIP.radius - flick, 0);
      context.lineTo(-SHIP.radius * 0.7, -5);
      context.closePath();
      context.fill();
    }
    const hull = context.createLinearGradient(-SHIP.radius, 0, SHIP.radius, 0);
    hull.addColorStop(0, '#5a6f96');
    hull.addColorStop(0.6, '#dfe8f8');
    hull.addColorStop(1, '#9fb4d8');
    context.fillStyle = hull;
    context.beginPath();
    context.moveTo(SHIP.radius + 4, 0);
    context.lineTo(-SHIP.radius * 0.8, 9);
    context.lineTo(-SHIP.radius * 0.4, 0);
    context.lineTo(-SHIP.radius * 0.8, -9);
    context.closePath();
    context.fill();
    context.fillStyle = '#1b2a4a';
    context.beginPath();
    context.arc(4, 0, 3.5, 0, Math.PI * 2);
    context.fill();
    context.restore();
    if (ship.docked) {
      text('DOCKED — refuelling · repairing', ship.x, ship.y + 30, 12, PALETTE.fuel, 'center', '600');
    }
  }

  function resourceChip(x, label, color) {
    text(label, x, 36, 16, color, 'left', '700');
    return x + context.measureText(label).width + 22;
  }

  function drawHud(state) {
    context.fillStyle = PALETTE.hud;
    context.fillRect(0, 0, FIELD.width, 56);
    context.fillStyle = PALETTE.hudBorder;
    context.fillRect(0, 56, FIELD.width, 1);
    text('AURELINE DRIFT', 20, 36, 18, PALETTE.text, 'left', '800');
    let x = 210;
    x = resourceChip(x, fuelLabel(Math.round(state.fuel)), state.fuel < 25 ? PALETTE.hull : PALETTE.fuel);
    x = resourceChip(x, hullLabel(Math.round(state.hull)), state.hull < 30 ? PALETTE.hull : PALETTE.text);
    x = resourceChip(x, he3Label(Math.round(state.resources.he3)), PALETTE.he3);
    x = resourceChip(x, alloyLabel(Math.round(state.resources.alloy)), PALETTE.alloy);
    x = resourceChip(x, dataLabel(Math.round(state.resources.data)), PALETTE.data);
    x = resourceChip(x, creditsLabel(Math.round(state.resources.credits)), PALETTE.credits);
    const clock = state.sol ? `Sol ${state.sol}` : '';
    text(clock, FIELD.width - 150, 36, 16, PALETTE.text, 'left', '700');
    text(sitesLabel(`${state.scannedCount}/6`), FIELD.width - 78, 36, 16, PALETTE.accent, 'left', '700');

    // Flare banner.
    if (state.flare.phase === 'warn') {
      context.fillStyle = 'rgba(255, 120, 40, 0.16)';
      context.fillRect(430, 64, 420, 30);
      text('SOLAR FLARE INCOMING — KEEP CLEAR OF THE STAR', 640, 85, 15, '#ffb347', 'center', '700');
    } else if (state.flare.phase === 'active') {
      context.fillStyle = 'rgba(255, 60, 30, 0.2)';
      context.fillRect(430, 64, 420, 30);
      text('SOLAR FLARE ACTIVE — THE STAR BURNS', 640, 85, 15, '#ff8a7a', 'center', '700');
    }
  }

  function drawLog(state) {
    const height = 8 + 24 + LOG.maxEntries * LOG.entryGap;
    context.fillStyle = PALETTE.logBg;
    context.fillRect(LOG.x, LOG.y, LOG.width, height);
    context.strokeStyle = PALETTE.hudBorder;
    context.lineWidth = 1;
    context.strokeRect(LOG.x, LOG.y, LOG.width, height);
    text('DISCOVERY LOG', LOG.x + 12, LOG.y + 22, 13, PALETTE.accent, 'left', '700');
    const entries = state.log.slice(0, LOG.maxEntries);
    for (let i = 0; i < entries.length; i += 1) {
      const entry = entries[i];
      const y = LOG.y + 44 + i * LOG.entryGap;
      text(entry.clock, LOG.x + 12, y, 11, PALETTE.muted, 'left', '600');
      const lines = wrapLines(entry.text, LOG.width - 24, 12.5);
      text(lines[0] || '', LOG.x + 12, y + 15, 12.5, i === 0 ? PALETTE.text : 'rgba(232, 238, 252, 0.75)', 'left');
      if (lines[1]) text(lines[1], LOG.x + 12, y + 30, 12.5, 'rgba(232, 238, 252, 0.75)', 'left');
    }
    if (entries.length === 0) {
      text('No discoveries yet. Fly to a world', LOG.x + 12, LOG.y + 60, 12.5, PALETTE.muted, 'left');
      text('and hold station to scan it.', LOG.x + 12, LOG.y + 78, 12.5, PALETTE.muted, 'left');
    }
  }

  function drawObjective(state, selected) {
    if (!selected) {
      const y0 = FIELD.height - 118;
      context.fillStyle = PALETTE.logBg;
      context.fillRect(16, y0, 420, 102);
      context.strokeStyle = PALETTE.hudBorder;
      context.strokeRect(16, y0, 420, 102);
      const goal = state.scannedCount >= 6
        ? 'All sites charted — return to Haven Ring!'
        : `Survey the system: ${state.scannedCount} of 6 sites charted`;
      text(goal, 30, y0 + 24, 15, PALETTE.accent, 'left', '700');
      text('Click a world to set a course for it.', 30, y0 + 48, 13, PALETTE.text, 'left');
      text('WASD / arrows to fly · P pause · M mute', 30, y0 + 70, 12, PALETTE.muted, 'left');
      text(scoreLabel(Math.round(state.score)), FIELD.width - 20, FIELD.height - 20, 15, PALETTE.muted, 'right', '600');
      return;
    }
    const descLines = wrapLines(`${selected.name} — ${selected.desc}`, 392, 13).slice(0, 2);
    const d = Math.hypot(state.ship.x - selected.x, state.ship.y - selected.y);
    const inRange = d < selected.r + SCAN.reach;
    const status = selected.kind === 'station'
      ? (state.ship.docked ? 'DOCKED' : 'Home station — refuel & repair')
      : selected.scanned
        ? (selected.harvested >= 40 ? 'Depleted' : inRange ? 'HARVESTING…' : `${selected.resourceLabel} — fly closer to harvest`)
        : inRange
          ? `SCANNING… ${Math.round(selected.scanProgress * 100)}%`
          : `${selected.resourceLabel} — fly closer to scan`;
    const height = 24 + 22 + descLines.length * 18 + 22 + 20 + 16;
    const y0 = FIELD.height - 16 - height;
    context.fillStyle = PALETTE.logBg;
    context.fillRect(16, y0, 420, height);
    context.strokeStyle = PALETTE.hudBorder;
    context.strokeRect(16, y0, 420, height);
    const goal = state.scannedCount >= 6
      ? 'All sites charted — return to Haven Ring!'
      : `Survey the system: ${state.scannedCount} of 6 sites charted`;
    text(goal, 30, y0 + 24, 15, PALETTE.accent, 'left', '700');
    for (let i = 0; i < descLines.length; i += 1) {
      text(descLines[i], 30, y0 + 46 + i * 18, 13, PALETTE.text, 'left');
    }
    const statusY = y0 + 46 + descLines.length * 18 + 12;
    text(status, 30, statusY, 13, inRange ? PALETTE.fuel : PALETTE.muted, 'left', '600');
    text(`Distance ${Math.round(d * 1.4)} km`, 30, statusY + 20, 12, PALETTE.muted, 'left');
    text(scoreLabel(Math.round(state.score)), FIELD.width - 20, FIELD.height - 20, 15, PALETTE.muted, 'right', '600');
  }

  function drawField(state) {
    context.drawImage(bg, 0, 0);
    drawOrbits(state);
    drawStar(state);
    for (const site of state.sites) drawSite(site, state);
    drawAsteroids(state);
    drawShip(state);
  }

  function drawPanel(title, lines, prompt, accent) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(8, 12, 26, 0.92)';
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = PALETTE.hudBorder;
    context.lineWidth = 1;
    context.strokeRect(x, y, PANEL.width, height);
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 72, 44, accent || PALETTE.text, 'center', '800');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 19, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 34, 20, PALETTE.accent, 'center', '600');
  }

  /** Paint one frame: the chart, then the HUD, the log and the objective card, or a panel. */
  function draw(state, screen, best, selected) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawField(state);
    if (screen === SCREEN_TITLE) {
      drawHud(state);
      drawLog(state);
      drawObjective(state, null);
      const lines = [
        'Chart all six survey sites in the Aureline system,',
        'then bring the survey home to Haven Ring.',
        'Fly with WASD or arrow keys. Click a world to set a course.',
        'Hold station near a world to scan it — then harvest what it holds.',
        'Mind fuel and hull. Solar flares burn near the star.',
        '',
        `Best survey score ${best}`,
      ];
      drawPanel('AURELINE DRIFT', lines, 'Press Space or click to launch');
      return;
    }
    drawHud(state);
    drawLog(state);
    drawObjective(state, selected);
    if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['The survey waits. The star does not.'], 'Press P to resume');
    } else if (screen === SCREEN_OVER) {
      const reason = state.lostReason === 'stranded'
        ? 'Out of fuel, adrift between the worlds.'
        : 'Hull breached. The survey ship is lost.';
      drawPanel('Mission lost', [reason, `Survey score ${Math.round(state.score)} · Best ${best}`, ''], 'Press Space or click to try again');
    } else if (screen === SCREEN_WIN) {
      const lines = [
        `All six sites charted in ${state.sol} sols.`,
        `Data ${Math.round(state.resources.data)} · Helium-3 ${Math.round(state.resources.he3)} · Alloy ${Math.round(state.resources.alloy)}`,
        `Credits earned ${Math.round(state.resources.credits)} · Hull ${Math.round(state.hull)}% · Fuel ${Math.round(state.fuel)}%`,
        `Survey score ${Math.round(state.score)} · Best ${best}`,
        '',
        'The Aureline system is charted. The survey is yours.',
      ];
      drawPanel('SURVEY COMPLETE', lines, 'Press Space or click to fly again', PALETTE.accent);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return {
    draw,
    /** Convert client (CSS pixel) coordinates to field coordinates. */
    toField(clientX, clientY) {
      const rect = canvas.getBoundingClientRect();
      const kx = canvas.width / rect.width;
      const ky = canvas.height / rect.height;
      return {
        x: ((clientX - rect.left) * kx - view.x) / view.scale,
        y: ((clientY - rect.top) * ky - view.y) / view.scale,
      };
    },
  };
}
