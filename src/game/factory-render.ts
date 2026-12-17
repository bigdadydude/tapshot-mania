import {
  factoryLayout,
  type FactoryColor,
  type FactoryState,
  type MechBall,
} from "./factory";
import { factoryImage, type FactoryArtSlot } from "./factory-art";
import type { World } from "./types";

const PALETTE: Record<
  FactoryColor,
  { main: string; hi: string; mid: string; lo: string; deep: string; glow: string; label: string; slot: FactoryArtSlot; btnSlot: FactoryArtSlot }
> = {
  red: {
    main: "#c82323",
    hi: "#ff9b8a",
    mid: "#dc2626",
    lo: "#6e1111",
    deep: "#320707",
    glow: "rgba(239,68,68,0.65)",
    label: "红",
    slot: "mechRed",
    btnSlot: "buttonRed",
  },
  yellow: {
    main: "#d49b08",
    hi: "#fff4a3",
    mid: "#eab308",
    lo: "#784906",
    deep: "#382003",
    glow: "rgba(250,204,21,0.65)",
    label: "黄",
    slot: "mechYellow",
    btnSlot: "buttonYellow",
  },
  blue: {
    main: "#1e56c8",
    hi: "#93c5fd",
    mid: "#2563eb",
    lo: "#132d73",
    deep: "#09153b",
    glow: "rgba(59,130,246,0.65)",
    label: "蓝",
    slot: "mechBlue",
    btnSlot: "buttonBlue",
  },
};

let grungeCanvas: HTMLCanvasElement | null = null;
let grungePattern: CanvasPattern | null = null;

/** Pre-baked tactile brushed-metal / concrete grit pattern for Symbian pre-rendered 3D feel. */
function getGrungePattern(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  if (grungePattern) return grungePattern;
  if (typeof document === "undefined") return null;
  if (!grungeCanvas) {
    const c = document.createElement("canvas");
    c.width = 96;
    c.height = 96;
    const g = c.getContext("2d");
    if (!g) return null;
    // Deterministic pseudo-random grit & horizontal brushed metal micro-scratches
    let seed = 0x51f2a9;
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 0xffffffff;
    };
    for (let i = 0; i < 650; i++) {
      const x = rnd() * 96;
      const y = rnd() * 96;
      const bright = rnd() > 0.52;
      g.fillStyle = bright ? `rgba(255,250,240,${0.03 + rnd() * 0.06})` : `rgba(0,0,0,${0.04 + rnd() * 0.09})`;
      g.fillRect(x, y, 1 + rnd() * 2.5, 1 + rnd() * 1.4);
    }
    for (let i = 0; i < 42; i++) {
      const y = rnd() * 96;
      g.fillStyle = rnd() > 0.5 ? "rgba(255,255,255,0.035)" : "rgba(0,0,0,0.055)";
      g.fillRect(0, y, 96, 1);
    }
    grungeCanvas = c;
  }
  grungePattern = ctx.createPattern(grungeCanvas, "repeat");
  return grungePattern;
}

function overlayGrunge(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, alpha = 0.55) {
  const pat = getGrungePattern(ctx);
  if (!pat) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = pat;
  ctx.fillRect(x, y, w, h);
  ctx.restore();
}

function drawHazardStripe(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  const baseGrad = ctx.createLinearGradient(0, y, 0, y + h);
  baseGrad.addColorStop(0, "#facc15");
  baseGrad.addColorStop(0.6, "#ca8a04");
  baseGrad.addColorStop(1, "#713f12");
  ctx.fillStyle = baseGrad;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = "#141417";
  const step = Math.max(10, h * 1.7);
  for (let sx = x - h; sx < x + w + h; sx += step) {
    ctx.beginPath();
    ctx.moveTo(sx, y + h);
    ctx.lineTo(sx + step * 0.46, y + h);
    ctx.lineTo(sx + step * 0.46 + h, y);
    ctx.lineTo(sx + h, y);
    ctx.closePath();
    ctx.fill();
  }
  overlayGrunge(ctx, x, y, w, h, 0.5);
  ctx.restore();
}

function drawRivet(ctx: CanvasRenderingContext2D, x: number, y: number, r = 2.4) {
  ctx.fillStyle = "#090c10";
  ctx.beginPath();
  ctx.arc(x + 0.7, y + 0.9, r, 0, Math.PI * 2);
  ctx.fill();
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r);
  g.addColorStop(0, "#cbd5e1");
  g.addColorStop(0.6, "#64748b");
  g.addColorStop(1, "#1e293b");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function drawLauncher(
  ctx: CanvasRenderingContext2D,
  world: World,
  y: number,
  side: -1 | 1,
  flame: number,
  charge: number,
  time: number,
  scale: number,
) {
  const anchorX = side < 0 ? -2 : world.w + 2;
  const spriteW = 114 * scale;
  const spriteH = 78 * scale;
  // Muzzle tip in screen space (aligned with launcher-left.png barrel tip)
  const muzzleX = side < 0 ? anchorX + spriteW * 0.9 : anchorX - spriteW * 0.9;
  const muzzleY = y + spriteH * 0.25;
  const recoil = flame * 7 * scale;
  const vib = charge > 0 ? Math.sin(time * 65) * 1.4 * charge : 0;

  ctx.save();

  // 1) Fire ONLY when launching a mechanical basketball (flame > 0)!
  if (flame > 0.02) {
    ctx.save();
    ctx.translate(muzzleX, muzzleY);
    const angle = side < 0 ? 0.5 : Math.PI - 0.5;
    ctx.rotate(angle);
    const flicker = 0.88 + Math.sin(time * 52 + side * 2) * 0.12;
    const flameLen = (48 + 92 * flame) * scale * flicker;
    const flameW = (14 + 22 * flame) * scale;

    // Hot atmospheric bloom
    const bloom = ctx.createRadialGradient(8 * scale, 0, 4, flameLen * 0.4, 0, flameLen);
    bloom.addColorStop(0, `rgba(255,245,200,${0.75 * flame})`);
    bloom.addColorStop(0.4, `rgba(251,146,60,${0.48 * flame})`);
    bloom.addColorStop(1, "rgba(234,88,12,0)");
    ctx.fillStyle = bloom;
    ctx.beginPath();
    ctx.arc(flameLen * 0.32, 0, flameLen, 0, Math.PI * 2);
    ctx.fill();

    // Roaring jet cone
    const grad = ctx.createLinearGradient(0, 0, flameLen, 0);
    grad.addColorStop(0, "rgba(255,255,255,0.98)");
    grad.addColorStop(0.24, "rgba(253,224,71,0.94)");
    grad.addColorStop(0.62, "rgba(234,88,12,0.72)");
    grad.addColorStop(1, "rgba(180,20,0,0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, -flameW * 0.5);
    ctx.quadraticCurveTo(flameLen * 0.55, -flameW * 0.85, flameLen, 0);
    ctx.quadraticCurveTo(flameLen * 0.55, flameW * 0.85, 0, flameW * 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  } else if (charge > 0.05) {
    // Pre-fire chamber charging glow inside muzzle (no flame yet!)
    const pulse = 0.55 + Math.sin(time * 28) * 0.45;
    const cg = ctx.createRadialGradient(muzzleX, muzzleY, 2, muzzleX, muzzleY, 22 * scale);
    cg.addColorStop(0, `rgba(255,90,60,${0.85 * charge * pulse})`);
    cg.addColorStop(1, "rgba(239,68,68,0)");
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(muzzleX, muzzleY, 22 * scale, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2) Heavy wall-mounted cannon sprite (anchored flush to left/right factory wall!)
  const tex = side < 0 ? factoryImage("launcherLeft") : (factoryImage("launcherRight") ?? factoryImage("launcherLeft"));
  if (tex) {
    const aspect = tex.naturalHeight / Math.max(1, tex.naturalWidth);
    const drawW = spriteW;
    const drawH = drawW * aspect;
    ctx.save();
    ctx.translate(anchorX - side * recoil, y + vib);
    if (side > 0 && !factoryImage("launcherRight")) ctx.scale(-1, 1);
    ctx.shadowColor = "rgba(0,0,0,0.72)";
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 6;
    ctx.drawImage(tex, 0, -drawH * 0.44, drawW, drawH);
    ctx.restore();
    ctx.restore();
    return;
  }

  // Fallback built-in wall-anchored articulated cannon
  ctx.translate(anchorX - side * recoil, y + vib);
  if (side > 0) ctx.scale(-1, 1);
  // Wall mounting steel bracket plate flush with wall
  ctx.fillStyle = "#1e2630";
  ctx.strokeStyle = "#090d12";
  ctx.lineWidth = 2;
  ctx.fillRect(0, -28 * scale, 16 * scale, 56 * scale);
  ctx.strokeRect(0, -28 * scale, 16 * scale, 56 * scale);
  drawRivet(ctx, 8 * scale, -20 * scale, 2.2 * scale);
  drawRivet(ctx, 8 * scale, 20 * scale, 2.2 * scale);
  // Articulated support strut
  ctx.strokeStyle = "#475569";
  ctx.lineWidth = 7 * scale;
  ctx.beginPath();
  ctx.moveTo(12 * scale, 10 * scale);
  ctx.lineTo(44 * scale, 6 * scale);
  ctx.stroke();

  ctx.translate(34 * scale, -2 * scale);
  ctx.rotate(0.48);
  const cyl = ctx.createLinearGradient(0, -18 * scale, 0, 18 * scale);
  cyl.addColorStop(0, "#11161d");
  cyl.addColorStop(0.28, "#64748b");
  cyl.addColorStop(0.55, "#334155");
  cyl.addColorStop(1, "#090d12");
  ctx.fillStyle = cyl;
  ctx.beginPath();
  ctx.roundRect(-22 * scale, -17 * scale, 72 * scale, 34 * scale, 5 * scale);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawHydraulicPress(
  ctx: CanvasRenderingContext2D,
  world: World,
  state: FactoryState,
  headY: number,
  anvilW: number,
) {
  const cx = world.w * 0.5;
  const shaftW = Math.max(26, anvilW * 0.3);
  const headW = anvilW * 0.98;
  const headH = Math.max(38, world.h * 0.056);
  const headTop = headY - headH;

  // Dynamic projected shadow onto the anvil below (gets darker & tighter as press drops)
  const lay = factoryLayout(world);
  const proximity = Math.max(0, Math.min(1, state.pressDrop));
  ctx.save();
  ctx.fillStyle = `rgba(0,0,0,${0.22 + proximity * 0.48})`;
  ctx.beginPath();
  ctx.ellipse(
    cx,
    lay.anvilY - 1,
    anvilW * (0.48 - proximity * 0.04),
    Math.max(4, 10 - proximity * 5),
    0,
    0,
    Math.PI * 2,
  );
  ctx.fill();
  ctx.restore();

  // 1) Vertical hydraulic piston shaft
  const shaftTex = factoryImage("pressShaft");
  const shaftH = Math.max(0, headTop + 6);
  if (shaftTex && shaftH > 0) {
    ctx.drawImage(shaftTex, cx - shaftW * 0.85, 0, shaftW * 1.7, shaftH);
  } else if (shaftH > 0) {
    // Turned chrome-steel cylinder lighting (classic pre-rendered 3D multi-band specular!)
    const shaftGrad = ctx.createLinearGradient(cx - shaftW * 0.5, 0, cx + shaftW * 0.5, 0);
    shaftGrad.addColorStop(0, "#0b0f14");
    shaftGrad.addColorStop(0.16, "#334155");
    shaftGrad.addColorStop(0.32, "#cbd5e1");
    shaftGrad.addColorStop(0.42, "#f8fafc");
    shaftGrad.addColorStop(0.56, "#475569");
    shaftGrad.addColorStop(0.82, "#1e293b");
    shaftGrad.addColorStop(1, "#070a0f");
    ctx.fillStyle = shaftGrad;
    ctx.fillRect(cx - shaftW * 0.5, 0, shaftW, shaftH);
    overlayGrunge(ctx, cx - shaftW * 0.5, 0, shaftW, shaftH, 0.35);

    // Horizontal grease rings / machined grooves on shaft
    ctx.fillStyle = "rgba(0,0,0,0.35)";
    for (let gy = 26; gy < shaftH - 20; gy += 38) {
      ctx.fillRect(cx - shaftW * 0.5, gy, shaftW, 3);
    }
    ctx.strokeStyle = "#05070a";
    ctx.lineWidth = 1.8;
    ctx.strokeRect(cx - shaftW * 0.5, 0, shaftW, shaftH);

    // Outer cast-iron guide sleeve housing above head
    const collarW = shaftW * 1.82;
    const collarH = Math.max(26, headH * 0.7);
    const collarY = headTop - collarH + 5;
    const collarGrad = ctx.createLinearGradient(cx - collarW * 0.5, 0, cx + collarW * 0.5, 0);
    collarGrad.addColorStop(0, "#0d1218");
    collarGrad.addColorStop(0.24, "#3b4757");
    collarGrad.addColorStop(0.45, "#64748b");
    collarGrad.addColorStop(0.75, "#1f2937");
    collarGrad.addColorStop(1, "#090d12");
    ctx.fillStyle = collarGrad;
    ctx.beginPath();
    ctx.roundRect(cx - collarW * 0.5, collarY, collarW, collarH, 4);
    ctx.fill();
    overlayGrunge(ctx, cx - collarW * 0.5, collarY, collarW, collarH, 0.6);
    ctx.strokeStyle = "#06090d";
    ctx.stroke();
    drawRivet(ctx, cx - collarW * 0.36, collarY + 8, 2.2);
    drawRivet(ctx, cx + collarW * 0.36, collarY + 8, 2.2);
    drawRivet(ctx, cx - collarW * 0.36, collarY + collarH - 9, 2.2);
    drawRivet(ctx, cx + collarW * 0.36, collarY + collarH - 9, 2.2);
  }

  // 2) Heavy imposing hydraulic press head (3D pre-rendered sprite or fallback)
  const headTex = factoryImage("pressHead");
  if (headTex) {
    const drawW = anvilW * 1.28;
    const drawH = drawW * (headTex.naturalHeight / Math.max(1, headTex.naturalWidth));
    const drawTop = headY - drawH + 4;
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.78)";
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 8;
    ctx.drawImage(headTex, cx - drawW * 0.5, drawTop, drawW, drawH);
    ctx.restore();

    // High-impact compression shockwave flash across anvil on slam
    if (state.pressImpact > 0.02) {
      const imp = state.pressImpact;
      const rx = anvilW * (0.55 + (1 - imp) * 0.95);
      ctx.save();
      ctx.strokeStyle = `rgba(254, 240, 138, ${imp * 0.85})`;
      ctx.lineWidth = 3 + imp * 4;
      ctx.beginPath();
      ctx.ellipse(cx, lay.anvilY - 2, rx, 6 + imp * 6, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    return;
  }

  // 3D beveled cast-iron crushing block
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.65)";
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 6;
  const headGrad = ctx.createLinearGradient(cx - headW * 0.5, headTop, cx + headW * 0.5, headTop);
  headGrad.addColorStop(0, "#10161d");
  headGrad.addColorStop(0.18, "#334155");
  headGrad.addColorStop(0.36, "#64748b");
  headGrad.addColorStop(0.68, "#283240");
  headGrad.addColorStop(1, "#0c1117");
  ctx.fillStyle = headGrad;
  ctx.beginPath();
  ctx.roundRect(cx - headW * 0.5, headTop, headW, headH, 5);
  ctx.fill();
  ctx.restore();

  overlayGrunge(ctx, cx - headW * 0.5, headTop, headW, headH, 0.65);

  // Top metallic bevel highlight & dark lower bevel lip
  ctx.fillStyle = "rgba(226,232,240,0.28)";
  ctx.fillRect(cx - headW * 0.48, headTop + 2, headW * 0.96, 3);
  ctx.fillStyle = "rgba(0,0,0,0.55)";
  ctx.fillRect(cx - headW * 0.48, headY - 4, headW * 0.96, 4);

  ctx.strokeStyle = "#06090d";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(cx - headW * 0.5, headTop, headW, headH, 5);
  ctx.stroke();

  // Hazard stripe across bottom rim
  drawHazardStripe(ctx, cx - headW * 0.46, headY - 11, headW * 0.92, 7);

  // Corner steel bolts
  drawRivet(ctx, cx - headW * 0.41, headTop + 11, 2.5);
  drawRivet(ctx, cx + headW * 0.41, headTop + 11, 2.5);

  // Recessed armored industrial status lamp
  const activeCrush = state.pressState !== "idle";
  const lampY = headTop + headH * 0.4;
  ctx.fillStyle = "#090d12";
  ctx.beginPath();
  ctx.arc(cx, lampY, 6.8, 0, Math.PI * 2);
  ctx.fill();
  const lampCol = activeCrush ? "#fde047" : state.beatPulse > 0.4 ? "#ef4444" : "#475569";
  ctx.save();
  if (activeCrush || state.beatPulse > 0.4) {
    ctx.shadowColor = lampCol;
    ctx.shadowBlur = 10;
  }
  ctx.fillStyle = lampCol;
  ctx.beginPath();
  ctx.arc(cx, lampY, 4.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.65)";
  ctx.beginPath();
  ctx.arc(cx - 1.4, lampY - 1.4, 1.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawFactoryBackdrop(ctx: CanvasRenderingContext2D, world: World, state: FactoryState, time: number) {
  const { w, h, floorY } = world;
  const lay = factoryLayout(world);
  const scale = Math.max(0.75, Math.min(1.25, w / 390));
  const vpX = w * 0.5;
  const vpY = h * 0.42;

  // 1) Warehouse deep 3D backdrop (custom texture or 1-point perspective pre-rendered fallback)
  const wallTex = factoryImage("wall");
  if (wallTex) {
    // Crop the upper warehouse & far-wall horizon cleanly into 0..floorY so floor.jpg handles the foreground apron
    const srcH = Math.round(wallTex.naturalHeight * 0.72);
    ctx.drawImage(wallTex, 0, 0, wallTex.naturalWidth, srcH, 0, 0, w, floorY + 4);
  } else {
    const wallGrad = ctx.createLinearGradient(0, 0, 0, floorY);
    wallGrad.addColorStop(0, "#0b1016");
    wallGrad.addColorStop(0.38, "#1b2430");
    wallGrad.addColorStop(0.78, "#252f3d");
    wallGrad.addColorStop(1, "#141a22");
    ctx.fillStyle = wallGrad;
    ctx.fillRect(0, 0, w, floorY);

    // 1-point perspective ceiling & side bay girders converging to vanishing point
    ctx.strokeStyle = "rgba(148,163,184,0.11)";
    ctx.lineWidth = 2;
    for (const sx of [0, w * 0.18, w * 0.36, w * 0.64, w * 0.82, w]) {
      ctx.beginPath();
      ctx.moveTo(sx, 0);
      ctx.lineTo(vpX + (sx - vpX) * 0.34, vpY);
      ctx.stroke();
    }

    // Corrugated steel wall ribs with alternating light/shadow bands
    const ribGap = Math.max(15, w / 22);
    for (let x = 0; x < w; x += ribGap) {
      ctx.fillStyle = "rgba(255,255,255,0.03)";
      ctx.fillRect(x, 0, ribGap * 0.35, floorY);
      ctx.fillStyle = "rgba(0,0,0,0.08)";
      ctx.fillRect(x + ribGap * 0.5, 0, ribGap * 0.35, floorY);
    }

    // Structural foreground-to-midground steel I-beam columns with 3D flange lighting
    const pillarW = Math.max(22, w * 0.062);
    for (const px of [w * 0.13, w * 0.87 - pillarW]) {
      const pg = ctx.createLinearGradient(px, 0, px + pillarW, 0);
      pg.addColorStop(0, "#0d1218");
      pg.addColorStop(0.3, "#334155");
      pg.addColorStop(0.55, "#1e293b");
      pg.addColorStop(1, "#090d12");
      ctx.fillStyle = pg;
      ctx.fillRect(px, 0, pillarW, floorY);
      overlayGrunge(ctx, px, 0, pillarW, floorY, 0.5);
    }

    // Overhead volumetric industrial fluorescent lamps
    for (const lx of [w * 0.24, w * 0.76]) {
      const cone = ctx.createRadialGradient(lx, h * 0.04, 4, lx, h * 0.16, w * 0.36);
      cone.addColorStop(0, "rgba(224,242,254,0.28)");
      cone.addColorStop(0.5, "rgba(186,230,253,0.08)");
      cone.addColorStop(1, "rgba(186,230,253,0)");
      ctx.fillStyle = cone;
      ctx.fillRect(lx - w * 0.36, 0, w * 0.72, h * 0.48);
      ctx.fillStyle = "#f0f9ff";
      ctx.fillRect(lx - 28 * scale, h * 0.03, 56 * scale, 5);
    }
    overlayGrunge(ctx, 0, 0, w, floorY, 0.4);
  }

  // Atmospheric cold sterile depth-of-field haze behind central press (high-tech authoritarian feel)
  const hazePulse = 0.09 + state.beatPulse * 0.05;
  const steamGrad = ctx.createRadialGradient(vpX, lay.beltY - 50, 14, vpX, lay.beltY - 50, w * 0.54);
  steamGrad.addColorStop(0, `rgba(186,210,235,${hazePulse})`);
  steamGrad.addColorStop(0.5, `rgba(220,38,38,${0.03 + state.beatPulse * 0.04})`);
  steamGrad.addColorStop(1, "rgba(15,23,42,0)");
  ctx.fillStyle = steamGrad;
  ctx.fillRect(0, lay.beltY - w * 0.56, w, w * 0.7);

  // 2) Factory concrete foreground floor (custom texture or 1-point perspective gritty concrete)
  const floorTex = factoryImage("floor");
  if (floorTex) {
    ctx.drawImage(floorTex, 0, floorY, w, h - floorY);
  } else {
    const floorGrad = ctx.createLinearGradient(0, floorY, 0, h);
    floorGrad.addColorStop(0, "#3b444f");
    floorGrad.addColorStop(0.18, "#2d3540");
    floorGrad.addColorStop(0.65, "#1f262f");
    floorGrad.addColorStop(1, "#12171d");
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, floorY, w, h - floorY);

    // Subtle overhead light reflection pool on concrete floor
    const refl = ctx.createRadialGradient(vpX, floorY + 28, 10, vpX, floorY + 40, w * 0.46);
    refl.addColorStop(0, "rgba(226,232,240,0.12)");
    refl.addColorStop(1, "rgba(226,232,240,0)");
    ctx.fillStyle = refl;
    ctx.fillRect(0, floorY, w, h - floorY);

    // 1-point perspective concrete slab joints converging upward to vanishing point
    ctx.strokeStyle = "rgba(8,12,18,0.58)";
    ctx.lineWidth = 1.6;
    for (let i = 1; i <= 5; i++) {
      const gx = (w * i) / 6;
      ctx.beginPath();
      ctx.moveTo(gx, floorY);
      ctx.lineTo(vpX + (gx - vpX) * 1.52, h);
      ctx.stroke();
    }
    // Horizontal receding slab lines
    for (const fy of [floorY + (h - floorY) * 0.24, floorY + (h - floorY) * 0.58]) {
      ctx.beginPath();
      ctx.moveTo(0, fy);
      ctx.lineTo(w, fy);
      ctx.stroke();
    }
    overlayGrunge(ctx, 0, floorY, w, h - floorY, 0.7);
    drawHazardStripe(ctx, 0, floorY, w, 6);
  }

  // Deep shadow strip where factory machinery meets the floor
  const floorAO = ctx.createLinearGradient(0, floorY - 12, 0, floorY + 26);
  floorAO.addColorStop(0, "rgba(0,0,0,0)");
  floorAO.addColorStop(0.45, "rgba(0,0,0,0.48)");
  floorAO.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = floorAO;
  ctx.fillRect(0, floorY - 12, w, 38);

  // 3) 3D Conveyor belt deck (top perspective surface + beveled front apron + rollers + legs)
  const beltTop = lay.beltY;
  const beltH = lay.beltH;
  const topDepth = Math.max(12, beltH * 0.62);
  const convTex = factoryImage("conveyor");
  if (convTex) {
    ctx.drawImage(convTex, 0, beltTop - topDepth, w, floorY - (beltTop - topDepth) + 6);
  } else {
    // Heavy steel stanchion legs with floor contact shadows
    for (const legX of [w * 0.11, w * 0.32, w * 0.68, w * 0.89]) {
      ctx.fillStyle = "rgba(0,0,0,0.5)";
      ctx.beginPath();
      ctx.ellipse(legX, floorY + 2, 16, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
      const lg = ctx.createLinearGradient(legX - 8, 0, legX + 8, 0);
      lg.addColorStop(0, "#0b0f14");
      lg.addColorStop(0.35, "#3b4757");
      lg.addColorStop(0.75, "#1a222d");
      lg.addColorStop(1, "#090c10");
      ctx.fillStyle = lg;
      ctx.fillRect(legX - 8, beltTop + beltH, 16, floorY - (beltTop + beltH) + 2);
      // Base foot flange
      ctx.fillRect(legX - 13, floorY - 4, 26, 6);
    }

    // 3D foreshortened top conveyor belt surface (receding rubber track!)
    const topGrad = ctx.createLinearGradient(0, beltTop - topDepth, 0, beltTop);
    topGrad.addColorStop(0, "#10151c");
    topGrad.addColorStop(0.55, "#28323e");
    topGrad.addColorStop(1, "#3b4757");
    ctx.fillStyle = topGrad;
    ctx.fillRect(0, beltTop - topDepth, w, topDepth);

    // Optional seamless belt texture or beat-stepped 3D perspective slats
    const beltTex = factoryImage("conveyorBelt");
    const dir = state.mech?.dir ?? 1;
    if (beltTex) {
      const tileW = Math.max(64, topDepth * 4);
      const shift = ((state.beltOffset * dir) % tileW + tileW) % tileW;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, beltTop - topDepth, w, topDepth);
      ctx.clip();
      for (let tx = -tileW + shift; tx < w + tileW; tx += tileW) {
        ctx.drawImage(beltTex, tx, beltTop - topDepth, tileW, topDepth);
      }
      ctx.restore();
    } else {
      const slatSpacing = Math.max(18, w * 0.056);
      const shift = ((state.beltOffset * dir) % slatSpacing + slatSpacing) % slatSpacing;
      for (let sx = -slatSpacing + shift; sx < w + slatSpacing; sx += slatSpacing) {
        // Slanted perspective rubber ribs receding slightly toward center vpX
        const topX = sx + (vpX - sx) * 0.08;
        ctx.strokeStyle = state.beatPulse > 0.35 ? "rgba(148,163,184,0.58)" : "rgba(100,116,139,0.4)";
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(topX, beltTop - topDepth + 1);
        ctx.lineTo(sx, beltTop);
        ctx.stroke();
        ctx.strokeStyle = "rgba(0,0,0,0.55)";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(topX + 2.5, beltTop - topDepth + 1);
        ctx.lineTo(sx + 2.5, beltTop);
        ctx.stroke();
      }
    }

    // Thick 3D steel front fascia of conveyor
    const fascia = ctx.createLinearGradient(0, beltTop, 0, beltTop + beltH);
    fascia.addColorStop(0, "#475569");
    fascia.addColorStop(0.22, "#27313d");
    fascia.addColorStop(0.78, "#161d26");
    fascia.addColorStop(1, "#090d12");
    ctx.fillStyle = fascia;
    ctx.fillRect(0, beltTop, w, beltH);
    overlayGrunge(ctx, 0, beltTop, w, beltH, 0.6);

    // Top specular edge & yellow hazard bottom rail
    ctx.fillStyle = "rgba(226,232,240,0.3)";
    ctx.fillRect(0, beltTop, w, 2);
    drawHazardStripe(ctx, 0, beltTop + beltH - 5, w, 5);

    // 3D shaded cylindrical steel rollers set into the side rail
    const rollerGap = Math.max(32, w * 0.11);
    for (let rx = rollerGap * 0.5; rx < w; rx += rollerGap) {
      const rr = beltH * 0.28;
      const ry = beltTop + beltH * 0.44;
      ctx.fillStyle = "#080b0f";
      ctx.beginPath();
      ctx.arc(rx, ry, rr + 1.5, 0, Math.PI * 2);
      ctx.fill();
      const rg = ctx.createRadialGradient(rx - rr * 0.35, ry - rr * 0.35, 1, rx, ry, rr);
      rg.addColorStop(0, "#cbd5e1");
      rg.addColorStop(0.55, "#475569");
      rg.addColorStop(1, "#0f172a");
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(rx, ry, rr, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 4) Central 3D steel anvil pedestal
  const anvilL = lay.anvilX - lay.anvilW * 0.5;
  const anvilTex = factoryImage("anvil");
  if (anvilTex) {
    ctx.drawImage(anvilTex, anvilL - 10, beltTop - topDepth - 4, lay.anvilW + 20, floorY - (beltTop - topDepth) + 12);
  } else {
    // Contact shadow on concrete floor
    ctx.fillStyle = "rgba(0,0,0,0.62)";
    ctx.beginPath();
    ctx.ellipse(lay.anvilX, floorY + 3, lay.anvilW * 0.56, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    // Heavy cast-iron pedestal column
    const pedGrad = ctx.createLinearGradient(anvilL + 4, 0, anvilL + lay.anvilW - 4, 0);
    pedGrad.addColorStop(0, "#0b1016");
    pedGrad.addColorStop(0.24, "#2d3744");
    pedGrad.addColorStop(0.5, "#3f4c5c");
    pedGrad.addColorStop(0.8, "#1b232d");
    pedGrad.addColorStop(1, "#090d12");
    ctx.fillStyle = pedGrad;
    ctx.fillRect(anvilL + 6, beltTop + beltH + 4, lay.anvilW - 12, floorY - (beltTop + beltH + 4) + 2);
    overlayGrunge(ctx, anvilL + 6, beltTop + beltH + 4, lay.anvilW - 12, floorY - (beltTop + beltH + 4), 0.65);

    // Base mounting flange with bolts
    ctx.fillStyle = "#1e2630";
    ctx.fillRect(anvilL - 2, floorY - 7, lay.anvilW + 4, 9);
    ctx.strokeStyle = "#080b0f";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(anvilL - 2, floorY - 7, lay.anvilW + 4, 9);
    drawRivet(ctx, anvilL + 6, floorY - 3, 2);
    drawRivet(ctx, anvilL + lay.anvilW - 6, floorY - 3, 2);

    // 3D foreshortened anvil striking top deck (trapezoid!)
    ctx.fillStyle = "#64748b";
    ctx.beginPath();
    ctx.moveTo(anvilL + 2, beltTop - topDepth - 2);
    ctx.lineTo(anvilL + lay.anvilW - 2, beltTop - topDepth - 2);
    ctx.lineTo(anvilL + lay.anvilW + 8, beltTop - 2);
    ctx.lineTo(anvilL - 8, beltTop - 2);
    ctx.closePath();
    ctx.fill();
    // Brushed top metal sheen
    const topSheen = ctx.createLinearGradient(anvilL, beltTop - topDepth, anvilL + lay.anvilW, beltTop);
    topSheen.addColorStop(0, "rgba(255,255,255,0.08)");
    topSheen.addColorStop(0.45, "rgba(255,255,255,0.34)");
    topSheen.addColorStop(1, "rgba(0,0,0,0.22)");
    ctx.fillStyle = topSheen;
    ctx.fill();

    // Thick 3D front anvil slab
    const slabGrad = ctx.createLinearGradient(anvilL - 8, 0, anvilL + lay.anvilW + 8, 0);
    slabGrad.addColorStop(0, "#11171f");
    slabGrad.addColorStop(0.25, "#3b4757");
    slabGrad.addColorStop(0.7, "#242e3b");
    slabGrad.addColorStop(1, "#0d1218");
    ctx.fillStyle = slabGrad;
    ctx.fillRect(anvilL - 8, beltTop - 2, lay.anvilW + 16, beltH + 10);
    overlayGrunge(ctx, anvilL - 8, beltTop - 2, lay.anvilW + 16, beltH + 10, 0.55);
    ctx.strokeStyle = "#080b0f";
    ctx.lineWidth = 2;
    ctx.strokeRect(anvilL - 8, beltTop - 2, lay.anvilW + 16, beltH + 10);

    // Specular edge & beat indicator lamps
    ctx.fillStyle = "rgba(241,245,249,0.45)";
    ctx.fillRect(anvilL - 6, beltTop - 1, lay.anvilW + 12, 2);
    for (let i = -1; i <= 1; i++) {
      const lit = (state.beatCount + i + 3) % 3 === 0;
      const lx = lay.anvilX + i * 18;
      const ly = beltTop + beltH + 20;
      ctx.fillStyle = "#090d12";
      ctx.beginPath();
      ctx.arc(lx, ly, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = lit ? "#fde047" : "#334155";
      ctx.beginPath();
      ctx.arc(lx, ly, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 5) Wall-anchored heavy launchers (upper left & upper right, fire ONLY on launch!)
  drawLauncher(
    ctx,
    world,
    lay.launchers.left.y,
    -1,
    state.launcherFlame.left,
    state.launcherCharge.left,
    time,
    scale,
  );
  drawLauncher(
    ctx,
    world,
    lay.launchers.right.y,
    1,
    state.launcherFlame.right,
    state.launcherCharge.right,
    time,
    scale,
  );

  // 6) Stun-crush target zone indicator when a mech ball is stunned
  if (state.mech?.phase === "stunned") {
    const cz = lay.crushZone;
    const pulse = 0.45 + Math.sin(time * 12) * 0.35;
    ctx.save();
    ctx.strokeStyle = `rgba(250, 204, 21, ${pulse})`;
    ctx.fillStyle = `rgba(250, 204, 21, ${pulse * 0.14})`;
    ctx.lineWidth = 2.5;
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    ctx.roundRect(cz.x, cz.y, cz.w, cz.h, 8);
    ctx.fill();
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = `rgba(254, 240, 138, ${0.75 + pulse * 0.25})`;
    ctx.font = `800 ${Math.round(12 * scale)}px system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.fillText("推入压扁 +8", lay.anvilX, cz.y - 6);
    ctx.restore();
  }

  // 7) Conveyor / diverting / crushing mech ball sits on the belt under the hydraulic press
  if (
    state.mech &&
    (state.mech.phase === "conveyor" || state.mech.phase === "diverting" || state.mech.phase === "crushing")
  ) {
    drawMechEntity(ctx, state.mech, time, true);
  }

  // 8) Hydraulic press (drawn over the conveyor mech ball, behind HUD/countdown!)
  const headY = lay.pressIdleY + (lay.pressCrushY - lay.pressIdleY) * state.pressDrop;
  drawHydraulicPress(ctx, world, state, headY, lay.anvilW);
}

function drawMechSphere(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: FactoryColor,
  spin: number,
  squashY = 1,
  stunned = false,
  time = 0,
  onBelt = false,
) {
  const pal = PALETTE[color];
  ctx.save();

  // Contact shadow when resting on conveyor belt or anvil
  if (onBelt) {
    ctx.fillStyle = "rgba(0,0,0,0.58)";
    ctx.beginPath();
    ctx.ellipse(x, y + r * 0.96, r * (0.95 + (1 - squashY) * 0.45), r * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.translate(x, y);
  if (squashY < 0.99) {
    const sx = 1 + (1 - squashY) * 0.58;
    ctx.translate(0, r * (1 - squashY));
    ctx.scale(sx, squashY);
  }

  const tex = factoryImage(pal.slot);
  if (tex) {
    ctx.save();
    ctx.rotate(spin);
    ctx.drawImage(tex, -r, -r, r * 2, r * 2);
    ctx.restore();
  } else {
    // Multi-light pre-rendered 3D armored metallic sphere
    const grad = ctx.createRadialGradient(-r * 0.36, -r * 0.38, r * 0.08, 0, 0, r * 1.06);
    grad.addColorStop(0, pal.hi);
    grad.addColorStop(0.28, pal.mid);
    grad.addColorStop(0.68, pal.lo);
    grad.addColorStop(1, pal.deep);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    // Rotating armored panels, bevel seams & central steel optic port
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.clip();

    overlayGrunge(ctx, -r, -r, r * 2, r * 2, 0.42);

    ctx.rotate(spin);
    // Recessed dark panel seams + subtle metallic edge highlight
    ctx.strokeStyle = "rgba(10,14,20,0.85)";
    ctx.lineWidth = Math.max(2.2, r * 0.13);
    ctx.beginPath();
    ctx.moveTo(-r, 0);
    ctx.lineTo(r, 0);
    ctx.moveTo(0, -r);
    ctx.lineTo(0, r);
    ctx.stroke();

    ctx.strokeStyle = "rgba(255,255,255,0.22)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-r, -1.5);
    ctx.lineTo(r, -1.5);
    ctx.moveTo(-1.5, -r);
    ctx.lineTo(-1.5, r);
    ctx.stroke();

    ctx.strokeStyle = "rgba(10,14,20,0.8)";
    ctx.lineWidth = Math.max(2, r * 0.11);
    ctx.beginPath();
    ctx.arc(-r * 0.85, 0, r * 0.72, -0.82, 0.82);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(r * 0.85, 0, r * 0.72, Math.PI - 0.82, Math.PI + 0.82);
    ctx.stroke();

    // Central armored steel housing & recessed glowing optic core
    ctx.fillStyle = "#1e2630";
    ctx.beginPath();
    ctx.roundRect(-r * 0.34, -r * 0.26, r * 0.68, r * 0.52, 3.5);
    ctx.fill();
    ctx.strokeStyle = "#94a3b8";
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = "#090d12";
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.17, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = stunned ? "#fde047" : "#f8fafc";
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 3D non-rotating world lighting pass: top-left specular crescent + cool bottom rim bounce
    const spec = ctx.createRadialGradient(-r * 0.38, -r * 0.42, r * 0.04, -r * 0.32, -r * 0.35, r * 0.48);
    spec.addColorStop(0, "rgba(255,255,255,0.68)");
    spec.addColorStop(0.5, "rgba(255,255,255,0.14)");
    spec.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = spec;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    // Cool steel bounce rim light on lower-right edge
    ctx.strokeStyle = "rgba(186,230,253,0.28)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, r - 1.5, 0.25, 1.35);
    ctx.stroke();

    // Crisp outer dark rim
    ctx.strokeStyle = "rgba(6,10,16,0.9)";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Stunned daze halo & spinning sparks
  if (stunned) {
    ctx.strokeStyle = "#fde047";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, -r * 1.18, r * 0.78, r * 0.24, 0, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 3; i++) {
      const a = time * 6.5 + (i * Math.PI * 2) / 3;
      const sx = Math.cos(a) * r * 0.78;
      const sy = -r * 1.18 + Math.sin(a) * r * 0.24;
      ctx.fillStyle = "#fef08a";
      ctx.beginPath();
      ctx.arc(sx, sy, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}

function drawMechEntity(ctx: CanvasRenderingContext2D, mech: MechBall, time: number, onBelt = false) {
  if (mech.phase === "active" && mech.color === "blue" && mech.split && mech.lobes) {
    const [a, b] = mech.lobes;
    ctx.save();
    if (mech.laserWarmup > 0) {
      const blink = Math.sin(time * 28) > 0 ? 0.85 : 0.35;
      ctx.strokeStyle = `rgba(248,113,113,${blink})`;
      ctx.lineWidth = 2.5;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.setLineDash([]);
    } else {
      const pulse = 0.85 + Math.sin(time * 42) * 0.15;
      ctx.shadowColor = "#ef4444";
      ctx.shadowBlur = 18;
      ctx.strokeStyle = `rgba(239,68,68,${0.9 * pulse})`;
      ctx.lineWidth = 9 * pulse;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.restore();

    drawMechSphere(ctx, a.x, a.y, a.r, "blue", mech.spin, 1, false, time, false);
    drawMechSphere(ctx, b.x, b.y, b.r, "blue", -mech.spin, 1, false, time, false);
    return;
  }

  if (mech.phase === "conveyor" && mech.progress > 0.55) {
    const urgency = Math.min(1, (mech.progress - 0.55) / 0.37);
    const pulse = 0.5 + Math.sin(time * (12 + urgency * 18)) * 0.5;
    ctx.save();
    ctx.strokeStyle = PALETTE[mech.color].hi;
    ctx.globalAlpha = 0.35 + pulse * 0.55;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(mech.x, mech.y, mech.r + 5 + pulse * 3, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  drawMechSphere(
    ctx,
    mech.x,
    mech.y,
    mech.r,
    mech.color,
    mech.spin,
    mech.squashY,
    mech.phase === "stunned",
    time,
    onBelt,
  );
}

function drawButtons(ctx: CanvasRenderingContext2D, world: World, state: FactoryState, time: number) {
  const lay = factoryLayout(world);
  const p = lay.buttonPanel;
  const panelTex = factoryImage("buttonPanel");

  ctx.save();
  // Grounded 3D floor contact shadow under the perspective button console
  ctx.fillStyle = "rgba(0,0,0,0.72)";
  ctx.beginPath();
  ctx.ellipse(p.x + p.w * 0.5, p.y + p.h * 0.72, p.w * 0.54, p.h * 0.42, 0, 0, Math.PI * 2);
  ctx.fill();

  const panelW = p.w * 1.08;
  const panelX = p.x - (panelW - p.w) * 0.5;
  const panelH = panelTex ? panelW * (panelTex.naturalHeight / Math.max(1, panelTex.naturalWidth)) : p.h * 1.18;
  const panelY = p.y + (p.h - panelH) * 0.5;

  if (panelTex) {
    ctx.drawImage(panelTex, panelX, panelY, panelW, panelH);
  } else {
    // Perspective trapezoid cast-yellow steel plinth fallback
    const bevel = 14;
    const topGrad = ctx.createLinearGradient(0, panelY, 0, panelY + panelH);
    topGrad.addColorStop(0, "#facc15");
    topGrad.addColorStop(0.65, "#ca8a04");
    topGrad.addColorStop(1, "#713f12");
    ctx.fillStyle = topGrad;
    ctx.beginPath();
    ctx.moveTo(panelX + bevel, panelY + 4);
    ctx.lineTo(panelX + panelW - bevel, panelY + 4);
    ctx.lineTo(panelX + panelW, panelY + panelH - 10);
    ctx.lineTo(panelX, panelY + panelH - 10);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#18181b";
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  const wantedColor = state.mech?.phase === "conveyor" ? state.mech.color : null;
  // Circular buttons aligned precisely with the 3 threaded circular sockets in button-panel.png
  const socketXs = [panelX + panelW * 0.252, panelX + panelW * 0.5, panelX + panelW * 0.748];
  const socketY = panelY + panelH * 0.375;
  const rx = panelW * 0.088;
  const ry = rx * 0.56; // Foreshortened circle matching floor one-point perspective!

  for (let i = 0; i < lay.buttons.length; i++) {
    const b = lay.buttons[i]!;
    const pal = PALETTE[b.color];
    const press = state.buttonPress[b.color];
    const wrong = state.buttonWrong[b.color];
    const isTarget = wantedColor === b.color;
    const cx = socketXs[i]!;
    const cy = socketY;
    const cylH = Math.max(2.5, 9.5 - press * 6.5);
    const topY = cy - cylH;
    const btnTex = factoryImage(pal.btnSlot);

    // Matching target pulse ring around the circular socket
    if (isTarget) {
      const pulse = 0.55 + Math.sin(time * 11) * 0.45;
      ctx.save();
      ctx.shadowColor = pal.hi;
      ctx.shadowBlur = 16 + pulse * 8;
      ctx.strokeStyle = pal.hi;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(cx, cy + 1, rx + 5, ry + 3.5, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    if (btnTex) {
      ctx.save();
      ctx.filter = wrong > 0 ? "brightness(1.45)" : press > 0.2 ? "brightness(0.85)" : "none";
      ctx.drawImage(btnTex, cx - rx * 1.15, topY - ry * 1.15, rx * 2.3, ry * 2.3 + cylH);
      ctx.restore();
      continue;
    }

    // 3D cylindrical side wall of the round button seated in the socket
    const sideGrad = ctx.createLinearGradient(cx - rx, 0, cx + rx, 0);
    sideGrad.addColorStop(0, pal.deep);
    sideGrad.addColorStop(0.32, pal.mid);
    sideGrad.addColorStop(0.65, pal.lo);
    sideGrad.addColorStop(1, pal.deep);
    ctx.fillStyle = sideGrad;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI);
    ctx.lineTo(cx - rx, topY);
    ctx.ellipse(cx, topY, rx, ry, 0, Math.PI, 0, true);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "rgba(0,0,0,0.65)";
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // 3D glossy perspective-round dome top cap
    const capGrad = ctx.createRadialGradient(cx - rx * 0.28, topY - ry * 0.28, 1.5, cx, topY, rx * 1.08);
    capGrad.addColorStop(0, wrong > 0 ? "#ffffff" : pal.hi);
    capGrad.addColorStop(0.42, pal.mid);
    capGrad.addColorStop(0.88, pal.lo);
    capGrad.addColorStop(1, pal.deep);
    ctx.fillStyle = capGrad;
    ctx.beginPath();
    ctx.ellipse(cx, topY, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.28)";
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Curved plastic specular highlight on upper-left rim
    ctx.fillStyle = "rgba(255,255,255,0.42)";
    ctx.beginPath();
    ctx.ellipse(cx - rx * 0.16, topY - ry * 0.24, rx * 0.52, ry * 0.36, -0.18, 0, Math.PI * 2);
    ctx.fill();

    // Subtle crisp center symbol (only shows ✕ on wrong press)
    if (wrong > 0) {
      ctx.fillStyle = "#ffffff";
      ctx.font = "900 13px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("✕", cx, topY);
    }
  }
  ctx.restore();
}

export function drawFactoryForeground(ctx: CanvasRenderingContext2D, world: World, state: FactoryState, time: number) {
  const mineTex = factoryImage("mine");

  // 1) Floating 3D naval-style red mines
  for (const m of state.mines) {
    ctx.save();
    ctx.translate(m.x, m.y);
    const pulse = 0.5 + Math.sin(time * 14 + m.id) * 0.5;
    ctx.globalAlpha = m.arm > 0 ? 0.55 : 1;

    // Danger halo
    ctx.strokeStyle = `rgba(239,68,68,${0.3 + pulse * 0.45})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, m.r + 5 + pulse * 3, 0, Math.PI * 2);
    ctx.stroke();

    if (mineTex) {
      ctx.rotate(time * 0.6 + m.id);
      ctx.drawImage(mineTex, -m.r * 1.35, -m.r * 1.35, m.r * 2.7, m.r * 2.7);
      ctx.restore();
      continue;
    }

    // 3D cast-iron spikes
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 + time * 0.9;
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * m.r * 0.65, Math.sin(a) * m.r * 0.65);
      ctx.lineTo(Math.cos(a) * (m.r + 5), Math.sin(a) * (m.r + 5));
      ctx.stroke();
      ctx.strokeStyle = "#94a3b8";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * m.r * 0.72, Math.sin(a) * m.r * 0.72);
      ctx.lineTo(Math.cos(a) * (m.r + 4), Math.sin(a) * (m.r + 4));
      ctx.stroke();
    }

    // 3D shaded cast-iron sphere
    const mg = ctx.createRadialGradient(-m.r * 0.35, -m.r * 0.35, 1, 0, 0, m.r);
    mg.addColorStop(0, "#64748b");
    mg.addColorStop(0.5, "#27272a");
    mg.addColorStop(1, "#09090b");
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.arc(0, 0, m.r, 0, Math.PI * 2);
    ctx.fill();

    // Glowing red glass core
    ctx.save();
    ctx.shadowColor = "#ef4444";
    ctx.shadowBlur = 10 * pulse;
    ctx.fillStyle = pulse > 0.45 ? "#ff4d4d" : "#991b1b";
    ctx.beginPath();
    ctx.arc(0, 0, m.r * 0.42, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.7)";
    ctx.beginPath();
    ctx.arc(-m.r * 0.14, -m.r * 0.14, m.r * 0.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.restore();
  }

  // 2) Active / stunned mechanical basketball in foreground (hidden during offscreen loading!)
  if (state.mech && (state.mech.phase === "active" || state.mech.phase === "stunned")) {
    drawMechEntity(ctx, state.mech, time, false);
  }

  // 3) Sparks & metallic debris
  for (const s of state.sparks) {
    const a = Math.max(0, s.life / s.maxLife);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.shadowColor = s.color;
    ctx.shadowBlur = 6;
    ctx.fillStyle = s.color;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.size * (0.5 + a * 0.5), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 4) Floor 3-color button console
  drawButtons(ctx, world, state, time);

  // 5) Subtle Symbian-era camera depth-of-field vignette around frame perimeter
  const vig = ctx.createRadialGradient(
    world.w * 0.5,
    world.h * 0.48,
    world.w * 0.34,
    world.w * 0.5,
    world.h * 0.48,
    world.h * 0.72,
  );
  vig.addColorStop(0, "rgba(0,0,0,0)");
  vig.addColorStop(1, "rgba(4,7,12,0.38)");
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, world.w, world.h);
}
