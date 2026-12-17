import { drawTrainSmoke, sootFilter } from "./train-smoke";
import { drawBlackHole } from "./black-hole-render";
import { drawCity } from "./city-render";
import { blueprintComboFlashAlpha, blueprintHudBar, drawBlueprint, drawBlueprintCodeBlocks } from "./blueprint";
import { drawTrainBackdrop, getTrainScroll } from "./train-bg";
import { drawTrainGantryWarnings } from "./train-gantry";
import { birdOwnsBall, drawBirds, drawEagleWarnings, type BirdState } from "./birds";
import type { Ball, Callout, Gfx, Hoop, NinjaCloneDraw, Particle, PrisonHud, TrailPt, World } from "./types";
import { DEFAULT_GFX, fireStage, isClothNet } from "./types";
import { artImage, ballImage, cloudImages, graffitiImage } from "./art";
import type { BallId } from "./balls";
import { DEFAULT_BALL } from "./balls";
import type { Chain } from "./chain";
import { gecko } from "./perf";
import { getScene, getSceneId, type GrafKey, type SceneId } from "./scenes";
import { clearSparseCodeRain, drawSparseCodeRain } from "./sparse-rain";
import { drawHackerPad, hackerPadLayout, type HackerDir } from "./hacker-pad";
import { drawMazePad, mazePadLayout, type MazeGravity } from "./maze-pad";
import {
  NET_COLS,
  NET_ROWS,
  RIM_RY,
  netNode,
  netNodeInFront,
  netRowBurn,
  netRowReleased,
} from "./net";
import { NET2_EDGES, net2Depth } from "./net2";
import { boardHeat, rimArmPoints } from "./rim-arm";

export { NET_COLS, NET_ROWS, NET_ROW_H, RIM_RY } from "./net";

/** When set, hoop/net/board render as bright neon green above the CRT wash. */
let neonGreenCourt = false;

const timeControlImages: Record<"button" | "circle", HTMLImageElement | null> = {
  button: null,
  circle: null,
};
let boltThunderImage: HTMLImageElement | null = null;
let boltThunderRequested = false;

function boltThunder() {
  if (boltThunderImage?.complete && boltThunderImage.naturalWidth > 0) return boltThunderImage;
  if (!boltThunderRequested) {
    boltThunderRequested = true;
    const image = new Image();
    image.decoding = "async";
    image.onload = () => { boltThunderImage = image; };
    image.src = "/game/balls/lightning-thunder.png";
  }
  return null;
}

let quantumAuraImage: HTMLImageElement | null = null;
let quantumAuraRequested = false;
const quantumFontImages: (HTMLImageElement | null)[] = [null, null, null, null, null];
const quantumFontRequested = [false, false, false, false, false];

function quantumAura() {
  if (quantumAuraImage?.complete && quantumAuraImage.naturalWidth > 0) return quantumAuraImage;
  if (!quantumAuraRequested) {
    quantumAuraRequested = true;
    const image = new Image();
    image.decoding = "async";
    image.onload = () => { quantumAuraImage = image; };
    image.src = "/game/balls/quantum-aura.png?v=3";
    quantumAuraImage = image;
  }
  return null;
}

function quantumFont(index: number) {
  const font = Math.max(0, Math.min(4, index));
  const cached = quantumFontImages[font];
  if (cached?.complete && cached.naturalWidth > 0) return cached;
  if (!quantumFontRequested[font]) {
    quantumFontRequested[font] = true;
    const image = new Image();
    image.decoding = "async";
    image.onload = () => { quantumFontImages[font] = image; };
    image.src = `/game/balls/quantum-font/ghost-font${font + 1}.png?v=1`;
    quantumFontImages[font] = image;
  }
  return null;
}

function quantumBaseTexture() {
  return ballImage("quantum");
}

const QUANTUM_AURA_BREATH_PERIOD = 2;
const QUANTUM_AURA_BREATH_AMPLITUDE = 0.35;

function drawQuantumBall(ctx: CanvasRenderingContext2D, ball: Ball, lit: boolean, time: number) {
  // Tunneling remains legible by disappearing on alternating phase frames.
  const visible = !ball.blink || Math.floor(time * 18) % 2 === 1;
  if (!visible) return;
  const texture = quantumBaseTexture();
  const { x, y, r, spin, squash } = ball;
  ctx.save();
  ctx.translate(x, y + (squash < 1 ? r * (1 - squash) : 0));
  ctx.scale(1 / squash, squash);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.clip();
  if (texture) {
    const flash = Math.floor(time * 18);
    ctx.save();
    if (ball.blink) {
      // Alternate cold blue and alert red phase frames during tunneling.
      ctx.filter = flash % 2 === 0
        ? "sepia(1) saturate(4.5) hue-rotate(315deg) brightness(1.12)"
        : "sepia(1) saturate(4.5) hue-rotate(145deg) brightness(1.12)";
    }
    ctx.rotate(spin);
    ctx.drawImage(texture, -r, -r, r * 2, r * 2);
    ctx.restore();

    const aura = quantumAura();
    if (aura) {
      ctx.save();
      ctx.globalCompositeOperation = "screen";
      const breath = 1 + QUANTUM_AURA_BREATH_AMPLITUDE * Math.sin(2 * Math.PI * time / QUANTUM_AURA_BREATH_PERIOD);
      const base = ball.blink ? 1 : 0.9;
      ctx.globalAlpha = Math.max(0, Math.min(1, base * breath));
      ctx.rotate(time * Math.PI * 6); // Aura only: three rotations per second.
      ctx.drawImage(aura, -r, -r, r * 2, r * 2);
      // When the first layer would exceed 1, keep the overflow as another
      // screen pass so the bright half of the breath stays visible.
      if (base * breath > 1) {
        ctx.globalAlpha = Math.min(1, base * breath - 1);
        ctx.drawImage(aura, -r, -r, r * 2, r * 2);
      }
      // A second low-opacity screen pass brightens luminous strokes without
      // flattening the source artwork into a solid white disk.
      ctx.globalAlpha = Math.max(0, Math.min(1, (ball.blink ? 0.48 : 0.28) * breath));
      ctx.drawImage(aura, -r, -r, r * 2, r * 2);
      ctx.restore();
    }

    if (ball.blink) {
      // Deliberately no ball-spin rotation: the glyph stays upright on screen.
      const flash = Math.floor(time * 18);
      const font = quantumFont(flash % 5);
      if (font) {
        ctx.save();
        ctx.globalCompositeOperation = "source-over";
        ctx.globalAlpha = 1;
        const size = r * 2.08;
        ctx.drawImage(font, -size / 2, -size / 2, size, size);
        ctx.restore();
      }
    }

    if (ball.blink) {
      // Fragment the visible phase frame into shifting signal bands, while the
      // neighboring null frames keep the actual teleport discontinuity sharp.
      const phase = Math.floor(time * 72);
      const bandH = Math.max(2, r * 0.13);
      ctx.save();
      ctx.globalCompositeOperation = "screen";
      for (let band = 0; band < 4; band += 1) {
        const bandY = -r + ((phase * 9 + band * r * 0.58) % (r * 2));
        const offset = ((phase + band * 7) % 2 ? 1 : -1) * r * (0.1 + band * 0.035);
        ctx.save();
        ctx.beginPath();
        ctx.rect(-r, bandY, r * 2, bandH);
        ctx.clip();
        ctx.globalAlpha = 0.5 - band * 0.065;
        ctx.filter = band % 2 ? "hue-rotate(135deg) saturate(2.6)" : "hue-rotate(-35deg) saturate(2.4)";
        ctx.translate(offset, 0);
        ctx.rotate(spin);
        ctx.drawImage(texture, -r, -r, r * 2, r * 2);
        ctx.restore();
      }
      ctx.filter = "none";
      ctx.globalAlpha = 0.42;
      ctx.fillStyle = "#b9f7ff";
      for (let line = 0; line < 3; line += 1) {
        const y = -r + ((phase * 5 + line * r * 0.68) % (r * 2));
        ctx.fillRect(-r * 0.94, y, r * 1.88, Math.max(1, r * 0.025));
      }
      ctx.restore();
    }
  }
  if (lit) {
    const shine = ctx.createRadialGradient(-r * 0.28, -r * 0.36, 0, 0, 0, r);
    shine.addColorStop(0, "rgba(255,255,255,0.26)");
    shine.addColorStop(1, "rgba(88,42,255,0)");
    ctx.fillStyle = shine;
    ctx.fillRect(-r, -r, r * 2, r * 2);
  }
  ctx.restore();
}

function timeControlImage(kind: "button" | "circle") {
  const cached = timeControlImages[kind];
  if (cached) return cached.complete && cached.naturalWidth > 0 ? cached : null;
  const image = new Image();
  image.decoding = "async";
  image.src = `/game/backforward-${kind}.png?v=2`;
  timeControlImages[kind] = image;
  return null;
}

const NEON_HOOP = {
	pad: "#3dff88",
	padHi: "#b8ffd4",
	padLo: "#1ad868",
	rim: "#8dffb8",
	rimHi: "#e0ffe8",
	rimLo: "#3cff8a",
	rimBack: "#28e070",
	net: "#9affc4",
	netChar: "#f0fff4",
	netHem: "#6affaa",
	netHemChar: "#d4ffe4",
	netHemFromRow: 4,
};

function hoopLook() {
	return neonGreenCourt ? NEON_HOOP : getScene().hoop;
}

/** Cached darken, scanline, and vignette layer for hacker awaken. */
let washShade: HTMLCanvasElement | null = null;
let washShadeKey = "";

function ensureWashShade(w: number, h: number) {
	const key = `${w | 0}x${h | 0}`;
	if (washShade && washShadeKey === key) return washShade;
	const canvas = document.createElement("canvas");
	canvas.width = Math.max(1, w | 0);
	canvas.height = Math.max(1, h | 0);
	const shade = canvas.getContext("2d");
	if (!shade) return null;
	const darken = shade.createLinearGradient(0, 0, 0, h);
	darken.addColorStop(0, "rgba(0, 0, 0, 0.05)");
	darken.addColorStop(0.45, "rgba(0, 0, 0, 0.35)");
	darken.addColorStop(1, "rgba(0, 0, 0, 0.92)");
	shade.fillStyle = darken;
	shade.fillRect(0, 0, w, h);
	const tile = document.createElement("canvas");
	tile.width = 1;
	tile.height = 3;
	const tileCtx = tile.getContext("2d");
	if (tileCtx) {
		tileCtx.fillStyle = "rgba(0, 0, 0, 0.42)";
		tileCtx.fillRect(0, 2, 1, 1);
		const scanlines = shade.createPattern(tile, "repeat");
		if (scanlines) {
			shade.fillStyle = scanlines;
			shade.fillRect(0, 0, w, h);
		}
	}
	const vignette = shade.createRadialGradient(w * 0.5, h * 0.42, h * 0.2, w * 0.5, h * 0.5, h * 0.78);
	vignette.addColorStop(0, "rgba(0, 0, 0, 0)");
	vignette.addColorStop(1, "rgba(0, 0, 0, 0.28)");
	shade.fillStyle = vignette;
	shade.fillRect(0, 0, w, h);
	washShade = canvas;
	washShadeKey = key;
	return canvas;
}

function applyGreenNightWash(ctx: CanvasRenderingContext2D, world: { w: number; h: number }) {
	ctx.save();
	ctx.globalCompositeOperation = "multiply";
	ctx.fillStyle = "#1aff6a";
	ctx.fillRect(0, 0, world.w, world.h);
	ctx.globalCompositeOperation = "source-over";
	const shade = ensureWashShade(world.w, world.h);
	if (shade) ctx.drawImage(shade, 0, 0, world.w, world.h);
	else {
		ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
		ctx.fillRect(0, 0, world.w, world.h);
	}
	ctx.restore();
}

export function drawScene(
  ctx: CanvasRenderingContext2D,
  world: World,
  hoop: Hoop,
  other: Hoop | null,
  ball: Ball,
  particles: Particle[],
  callouts: Callout[],
  combo: number,
  score: number,
  timer01: number,
  buzzer: boolean,
  time: number,
  shakeX: number,
  shakeY: number,
  showHud: boolean,
  burnFlash = 0,
  trail: TrailPt[] = [],
  whiteFlash = 0,
  comboHud = -1,
  comboBanner = "",
  cloudT = 0,
  cloudSx = 1,
  cloudSy = 1,
  graf: { show: GrafKey | null; incoming: { key: GrafKey; p: number } | null } | null = null,
  gfx: Gfx = DEFAULT_GFX,
  backdrop: "void" | SceneId = "street",
  ballId: BallId = DEFAULT_BALL,
  glassBase = -1,
  chain: Chain | null = null,
  prison: PrisonHud | null = null,
  ninjaClones: NinjaCloneDraw[] = [],
  champDoublePending = false,
  hole: { x: number; y: number; r: number; left?: number } | null = null,
  mazeHoles: { x: number; y: number; r: number }[] = [],
  antiCharge = -1,
  antimatter: { x: number; y: number; r: number; pct: number } | null = null,
  scoreOverride: string | null = null,
  boltCharge = -1,
  boltTrail: { x: number; y: number }[] = [],
  barLabel: string | null = null,
  scoreFlash = false,
  afterCourt?: ((ctx: CanvasRenderingContext2D) => void) | null,
  greenWash = false,
  afterWorld?: ((ctx: CanvasRenderingContext2D) => void) | null,
  hacker: { dir: HackerDir | null } | null = null,
  maze: { gravity: MazeGravity } | null = null,
  timeControl: { energy: number; active: boolean; disabled: boolean } | null = null,
  birds: BirdState | null = null,
  birdBaseBonus = 0,
  extraHoops: Hoop[] = [],
) {
	const birdHeld = birds !== null && birdOwnsBall(birds);
	ctx.save();
	ctx.translate(shakeX, shakeY);
	if (backdrop === "void") drawVoid(ctx, world);
	else if (backdrop === "overpass") drawCity(ctx, world, time, () => {
		if (gfx.clouds !== "off") drawSkyClouds(ctx, world, cloudT, 0, world.floorY * 0.4, cloudSx, cloudSy);
	});
	else if (backdrop === "blueprint") drawBlueprint(ctx, world, blueprintHudBar(world).bottom);
	else if (backdrop === "factory") { /* drawn in afterCourt via drawFactoryBackdrop */ }
	else if (backdrop === "train") {
		// Street sky sheet. Cloud size uses the street band. Trees still paint after both cloud passes.
		drawOpenSky(ctx, world, cloudT, cloudSx, cloudSy, false, 0, world.floorY, world.floorY);
		if (birds) drawBirds(ctx, birds, world.h, "cloud", gfx.clouds !== "off");
		const wallImg = artImage("wall");
		let cloudBot = world.floorY * 0.4;
		if (wallImg) {
			const layout = wallLayout(world, wallImg);
			cloudBot = Math.max(layout.skyBot, layout.oy + layout.dh * 0.32);
		}
		const paintClouds = gfx.clouds !== "off"
			? (which: "back" | "front") => {
				ctx.save();
				ctx.beginPath();
				ctx.rect(0, 0, world.w, world.floorY);
				ctx.clip();
				drawSkyClouds(ctx, world, cloudT, 0, cloudBot, cloudSx, cloudSy, which);
				ctx.restore();
			}
			: null;
		drawTrainBackdrop(ctx, world, paintClouds);
	}
	else if (backdrop === "street") {
		// Multi-layer day/night cycle: dynamic sky + celestial bodies behind wall & clouds,
		// then realistic multiply lighting + dusk raking sun / night court floodlights over wall & court.
		drawWall(ctx, world, cloudT, cloudSx, cloudSy, null, gfx.clouds !== "off", time);
		drawCourt(ctx, world);
		drawStreetDayCycle(ctx, world, time);
		drawGraffiti(ctx, world, graf);
	} else {
		drawWall(ctx, world, cloudT, cloudSx, cloudSy, graf, gfx.clouds !== "off");
		drawCourt(ctx, world);
	}
	afterCourt?.(ctx);
	if (birds) drawBirds(ctx, birds, world.h, "world", gfx.clouds !== "off");
	if (hole) drawBlackHole(ctx, hole, time);
	for (const pit of mazeHoles) drawMazePit(ctx, pit);
	if (antimatter) drawAntiMatter(ctx, antimatter, time);
	if (boltTrail.length > 1) drawBoltTrail(ctx, boltTrail, time);
	if (gfx.ballShadow && !birdHeld) drawGroundShadow(ctx, ball, world);
	if (chain) drawChain(ctx, chain, true);
	if (showHud && !greenWash) drawCountdown(ctx, world, timer01, buzzer, barLabel);
	const stands = [hoop, ...(other ? [other] : []), ...extraHoops];
	const nearest = stands.reduce((best,h) => Math.hypot(ball.x-h.x,ball.y-h.y) < Math.hypot(ball.x-best.x,ball.y-best.y) ? h : best, hoop);
	if (greenWash) {
		applyGreenNightWash(ctx, world);
		if (backdrop === "blueprint") drawBlueprintCodeBlocks(ctx, world, blueprintHudBar(world).bottom);
		drawSparseCodeRain(ctx, world, time);
		neonGreenCourt = true;
	}
	for (const h of stands) if (h !== nearest) drawHoopStack(ctx,h,world,null,combo,time,gfx.particles ? trail : [],gfx,ballId);
	drawHoopStack(ctx,nearest,world,birdHeld ? null : ball,combo,time,gfx.particles ? trail : [],gfx,ballId);
	neonGreenCourt = false;
	if (backdrop === "train") drawTrainSmoke(ctx, world);
	if (hacker) drawHackerPad(ctx, hackerPadLayout(world), hacker.dir);
	if (maze) drawMazePad(ctx, mazePadLayout(world), maze.gravity);
	if (timeControl) drawTimeRewindControl(ctx, world, timeControl.energy, timeControl.active, timeControl.disabled);
	if (ballId === "bolt" && boltCharge > 90) drawBoltWhitePulse(ctx, ball, time);
	for (const c of ninjaClones) {
		drawNinjaBall(
			ctx,
			{
				x: c.x,
				y: c.y,
				r: c.r,
				vx: 0,
				vy: 0,
				spin: ball.spin * 0.85,
				omega: 0,
				squash: 1,
				scored: false,
				hitRim: false,
				hitBoard: false,
			},
			gfx.ballShade,
			c.alpha,
			"gray",
		);
	}
	if (chain) drawChain(ctx, chain, false);
	if (gfx.particles) for (const p of particles) drawParticle(ctx, p);
	if (backdrop === "train") drawTrainGantryWarnings(ctx, world, getTrainScroll());
	const pops = prison?.mode === "shackle" ? callouts.filter((c) => c.kind === "tag") : callouts;
	drawScorePops(ctx, pops, world);
	if (buzzer && gfx.buzzerSpot) drawBuzzerSpot(ctx, world, ball);
	if (whiteFlash > 0 && gfx.flash) {
		ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(0.2, whiteFlash * 1.65)})`;
		ctx.fillRect(0, 0, world.w, world.h);
	}
	if (burnFlash > 0 && gfx.flash) {
		ctx.fillStyle = `rgba(255, 150, 40, ${Math.min(.42, burnFlash * 1.4)})`;
		ctx.fillRect(0, 0, world.w, world.h);
	}
	if (timeControl?.active) drawRewindScreenFx(ctx, world, time);
	afterWorld?.(ctx);
	if (greenWash && showHud) drawCountdown(ctx, world, timer01, buzzer, barLabel);
	ctx.restore();
	if (showHud) {
		drawHud(
			ctx,
			world,
			score,
			comboHud < 0 ? combo : comboHud,
			timer01,
			buzzer,
			pops,
			time,
			combo,
			comboBanner,
			glassBase,
			prison,
			champDoublePending,
			antiCharge,
			hole?.left ?? -1,
			scoreOverride,
			boltCharge,
			scoreFlash,
			ball.trafficNearMiss ?? 0,
			birdBaseBonus,
		);
	}
	if (birds) {
		ctx.save(); ctx.translate(shakeX, shakeY);
		drawEagleWarnings(ctx, birds);
		ctx.restore();
	}
	if (birds?.carrier !== null && birds?.carrier !== undefined) {
		ctx.save(); ctx.translate(shakeX, shakeY);
		drawBall(ctx, ball, combo, world, time, gfx.ballShade, ballId);
		drawBirds(ctx, birds, world.h, "carried");
		ctx.restore();
	}
}

function drawChain(ctx: CanvasRenderingContext2D, chain: Chain, backPass: boolean) {
	const nodes = chain.nodes;
	if (nodes.length < 2) return;
	const last = nodes.length - 1;
	const mid = Math.floor(nodes.length * 0.45);
	ctx.save();
	ctx.lineCap = "round";
	ctx.lineJoin = "round";
	for (let i = 0; i < nodes.length - 1; i++) {
		const isBack = i < mid;
		if (backPass !== isBack) continue;
		const a = nodes[i]!;
		const b = nodes[i + 1]!;
		const dx = b.x - a.x;
		const dy = b.y - a.y;
		const len = Math.hypot(dx, dy) || 1;
		const nx = -dy / len;
		const ny = dx / len;
		const thick = Math.max(2.4, chain.nodeR * 1.55);
		// Stop the last segment at the tip ball surface
		let x1 = a.x;
		let y1 = a.y;
		let x2 = b.x;
		let y2 = b.y;
		if (i === last - 1) {
			const shrink = chain.tipR * 0.92;
			x2 = b.x - (dx / len) * shrink;
			y2 = b.y - (dy / len) * shrink;
		}
		ctx.strokeStyle = "#1a1c20";
		ctx.lineWidth = thick + 1.6;
		ctx.beginPath();
		ctx.moveTo(x1, y1);
		ctx.lineTo(x2, y2);
		ctx.stroke();
		ctx.strokeStyle = i % 2 === 0 ? "#6e737a" : "#4d5259";
		ctx.lineWidth = thick;
		ctx.beginPath();
		ctx.moveTo(x1, y1);
		ctx.lineTo(x2, y2);
		ctx.stroke();
		ctx.strokeStyle = "rgba(220, 225, 232, 0.35)";
		ctx.lineWidth = Math.max(1, thick * 0.28);
		ctx.beginPath();
		ctx.moveTo(x1 + nx * thick * 0.22, y1 + ny * thick * 0.22);
		ctx.lineTo(x2 + nx * thick * 0.22, y2 + ny * thick * 0.22);
		ctx.stroke();
	}
	if (!backPass) {
		for (let i = 1; i < last; i++) {
			const n = nodes[i]!;
			const rr = chain.nodeR * 0.92;
			const g = ctx.createRadialGradient(n.x - rr * 0.25, n.y - rr * 0.3, rr * 0.1, n.x, n.y, rr);
			g.addColorStop(0, "#9aa1aa");
			g.addColorStop(0.55, "#5c626a");
			g.addColorStop(1, "#2a2e34");
			ctx.fillStyle = g;
			ctx.beginPath();
			ctx.arc(n.x, n.y, rr, 0, Math.PI * 2);
			ctx.fill();
			ctx.strokeStyle = "rgba(0,0,0,0.45)";
			ctx.lineWidth = 1;
			ctx.stroke();
		}
		const tip = nodes[last]!;
		const tr = chain.tipR;
		const iron = ctx.createRadialGradient(tip.x - tr * 0.32, tip.y - tr * 0.38, tr * 0.08, tip.x, tip.y, tr);
		iron.addColorStop(0, "#3a3a3a");
		iron.addColorStop(0.35, "#1a1a1a");
		iron.addColorStop(0.75, "#0a0a0a");
		iron.addColorStop(1, "#000000");
		ctx.fillStyle = iron;
		ctx.beginPath();
		ctx.arc(tip.x, tip.y, tr, 0, Math.PI * 2);
		ctx.fill();
		ctx.strokeStyle = "rgba(80, 80, 80, 0.7)";
		ctx.lineWidth = Math.max(1.2, tr * 0.06);
		ctx.stroke();
		const sheen = ctx.createRadialGradient(tip.x - tr * 0.35, tip.y - tr * 0.4, 0, tip.x - tr * 0.2, tip.y - tr * 0.25, tr * 0.55);
		sheen.addColorStop(0, "rgba(255,255,255,0.22)");
		sheen.addColorStop(0.4, "rgba(180,180,180,0.06)");
		sheen.addColorStop(1, "rgba(0,0,0,0)");
		ctx.fillStyle = sheen;
		ctx.beginPath();
		ctx.arc(tip.x, tip.y, tr, 0, Math.PI * 2);
		ctx.fill();

		const head = nodes[0]!;
		ctx.strokeStyle = "#3a3f46";
		ctx.lineWidth = Math.max(2.2, chain.nodeR * 0.9);
		ctx.beginPath();
		ctx.arc(head.x, head.y, chain.nodeR * 1.35, 0, Math.PI * 2);
		ctx.stroke();
		ctx.strokeStyle = "#8b929c";
		ctx.lineWidth = Math.max(1.4, chain.nodeR * 0.55);
		ctx.beginPath();
		ctx.arc(head.x, head.y, chain.nodeR * 1.35, 0, Math.PI * 2);
		ctx.stroke();
	}
	ctx.restore();
}

function drawBuzzerSpot(ctx: CanvasRenderingContext2D, world: World, ball: Ball) {
	const cx = Math.min(world.w, Math.max(0, ball.x));
	const cy = Math.min(world.h, Math.max(0, ball.y));
	const rad = ball.r * 5;
	ctx.save();
	ctx.beginPath();
	ctx.rect(0, 0, world.w, world.h);
	ctx.arc(cx, cy, rad, 0, Math.PI * 2, true);
	ctx.fillStyle = "rgba(4, 6, 12, 0.78)";
	ctx.fill("evenodd");
	ctx.restore();
}
function drawHoopStack(ctx: CanvasRenderingContext2D, hoop: Hoop, world: World, ball: Ball | null, combo: number, time: number, trail: TrailPt[] = [], gfx: Gfx = DEFAULT_GFX, ballId: BallId = DEFAULT_BALL) {
	const drawBallLayer = () => {
		if (!ball) return;
		if (gfx.particles) {
			drawMotionTrail(ctx, trail, ball, combo, time, ballId === "frost");
			drawBall(ctx, ball, combo, world, time, gfx.ballShade, ballId);
		} else {
			drawBall(ctx, ball, combo, world, time, gfx.ballShade, ballId);
		}
	};
	const alpha = hoop.fxAlpha ?? 1;
	if (alpha <= 0.02) {
		drawBallLayer();
		return;
	}
	const beginHoopFx = () => {
		ctx.save();
		if ((hoop.sootLeft ?? 0) > 0) ctx.filter = sootFilter(hoop.sootLeft);
		const scale = hoop.fxScale ?? 1;
		if (scale !== 1) {
			ctx.translate(hoop.x, hoop.y);
			ctx.scale(scale, scale);
			ctx.translate(-hoop.x, -hoop.y);
		}
		if (alpha < 0.999) ctx.globalAlpha = alpha;
		if (hoop.jolt > 0 && hoop.active) {
			const motion = hoopNetMotion(hoop, world, combo);
			ctx.translate(motion.pivotX, motion.pivotY);
			ctx.rotate(motion.angle);
			ctx.translate(-motion.pivotX, -motion.pivotY);
		}
	};
	beginHoopFx();
	if (!hoop.noBoard) drawBackboard(ctx, hoop, world, time, combo);
	drawRim(ctx, hoop, "back", combo);
	drawNet(ctx, hoop, "back", ball, combo, isClothNet(gfx.net));
	ctx.restore();
	// Ball stays in world space — hoop fade/scale must not suck it toward the rim.
	drawBallLayer();
	beginHoopFx();
	drawNet(ctx, hoop, "front", ball, combo, isClothNet(gfx.net));
	drawRim(ctx, hoop, "front", combo);
	if (hoop.frostLeft > 0) drawFrostVeil(ctx, hoop, world);
	ctx.restore();
}

function wallLayout(world: World, img: HTMLImageElement) {
	const { w, floorY } = world;
	const sw = img.naturalWidth;
	const sh = img.naturalHeight * 0.962;
	let scale = w / sw;
	if (sh * scale > floorY) scale = floorY / sh;
	const dw = sw * scale;
	const dh = sh * scale;
	const ox = (w - dw) * 0.5;
	const oy = floorY - dh;
	return {
		sw,
		sh,
		ox,
		oy,
		dw,
		dh,
		scale,
		skyTop: 0,
		skyBot: Math.max(0, oy),
	};
}

/** Street wall / graffiti sheet reference (1792×1634). Keep spray size+seat
 *  identical on taller prison walls instead of stretching to the full wall quad. */
const STREET_GRAF_W = 1792;
const STREET_GRAF_H = 1634;

function graffitiLayout(world: World) {
	const { w, floorY } = world;
	const sw = STREET_GRAF_W;
	const sh = STREET_GRAF_H * 0.962;
	let scale = w / sw;
	if (sh * scale > floorY) scale = floorY / sh;
	const dw = sw * scale;
	const dh = sh * scale;
	return {
		ox: (w - dw) * 0.5,
		oy: floorY - dh,
		dw,
		dh,
	};
}

let skyLayer: HTMLCanvasElement | null = null;
let wallLayer: HTMLCanvasElement | null = null;
let courtLayer: HTMLCanvasElement | null = null;
let skyLayerKey = "";
let wallLayerKey = "";
let courtLayerKey = "";

export function clearSceneLayers() {
	skyLayer = null;
	wallLayer = null;
	courtLayer = null;
	skyLayerKey = "";
	wallLayerKey = "";
	courtLayerKey = "";
	clearSparseCodeRain();
}

function layerCanvas(w: number, h: number) {
	const c = document.createElement("canvas");
	c.width = Math.max(1, Math.ceil(w));
	c.height = Math.max(1, Math.ceil(h));
	return c;
}

function ensureSkyLayer(world: World, layout: { skyTop: number; skyBot: number }) {
	const sky = artImage("sky");
	const key = `${world.w | 0}x${layout.skyBot | 0}:${sky?.naturalWidth || 0}`;
	if (skyLayer && skyLayerKey === key) return skyLayer;
	const { w } = world;
	const skyH = layout.skyBot - layout.skyTop;
	const c = layerCanvas(w, Math.max(1, skyH));
	const x = c.getContext("2d");
	if (!x) return null;
	x.imageSmoothingEnabled = true;
	x.imageSmoothingQuality = "medium";
	if (skyH > 1) {
		if (sky) {
			const iw = sky.naturalWidth;
			const ih = sky.naturalHeight;
			const sc = Math.max(w / iw, skyH / ih);
			const dw = iw * sc;
			const dh = ih * sc;
			x.drawImage(sky, 0, 0, iw, ih, (w - dw) * 0.5, skyH - dh, dw, dh);
		} else {
			const g = x.createLinearGradient(0, 0, 0, skyH);
			g.addColorStop(0, "#3f81d1");
			g.addColorStop(1, "#b7ddfb");
			x.fillStyle = g;
			x.fillRect(0, 0, w, skyH);
		}
	}
	skyLayer = c;
	skyLayerKey = key;
	return c;
}

function ensureWallLayer(world: World, layout: ReturnType<typeof wallLayout>, grafShow: GrafKey | null) {
	const img = artImage("wall");
	if (!img) return null;
	const key = `${world.w | 0}x${world.floorY | 0}:${img.naturalWidth}x${img.naturalHeight}:${grafShow || ""}`;
	if (wallLayer && wallLayerKey === key) return wallLayer;
	const c = layerCanvas(world.w, world.floorY);
	const x = c.getContext("2d");
	if (!x) return null;
	x.imageSmoothingEnabled = true;
	x.imageSmoothingQuality = "medium";
	x.drawImage(img, 0, 0, layout.sw, layout.sh, layout.ox, layout.oy, layout.dw, layout.dh);
	if (grafShow) {
		const spray = graffitiImage(grafShow);
		if (spray) {
			const g = graffitiLayout(world);
			const gsw = spray.naturalWidth;
			const gsh = spray.naturalHeight * 0.962;
			x.drawImage(spray, 0, 0, gsw, gsh, g.ox, g.oy, g.dw, g.dh);
		}
	}
	wallLayer = c;
	wallLayerKey = key;
	return c;
}

function ensureCourtLayer(world: World) {
	const img = artImage("court");
	if (!img) return null;
	const depth = world.h - world.floorY;
	const key = `${world.w | 0}x${depth | 0}:${img.naturalWidth}`;
	if (courtLayer && courtLayerKey === key) return courtLayer;
	const c = layerCanvas(world.w, Math.max(1, depth));
	const x = c.getContext("2d");
	if (!x) return null;
	x.imageSmoothingEnabled = true;
	x.imageSmoothingQuality = "medium";
	x.drawImage(img, 0, 0, world.w, depth);
	courtLayer = c;
	courtLayerKey = key;
	return c;
}

let fillRed: HTMLCanvasElement | null = null;
let fillRedId = "";

const YARD_TIMER_BASE = "/game/scenes/prison/timer-yard-base.png?v=6";
const YARD_TIMER_FILL = "/game/scenes/prison/timer-yard-fill.png?v=6";
const LOCK_TIMER_BASE = "/game/scenes/prison/timer-lockdown-base.png?v=1";
const LOCK_TIMER_FILL = "/game/scenes/prison/timer-lockdown-fill.png?v=1";
const INFRACTION_TIMER_BASE = "/game/scenes/prison/timer-Infraction-base.png?v=1";
const INFRACTION_TIMER_FILL = "/game/scenes/prison/timer-Infraction-fill.png?v=1";
const prisonTimerImgs: Record<string, HTMLImageElement | null> = {};

function ensurePrisonTimer(src: string) {
	const cached = prisonTimerImgs[src];
	if (cached && cached.complete && cached.naturalWidth > 0) return cached;
	if (!cached) {
		const img = new Image();
		img.decoding = "async";
		img.src = src;
		prisonTimerImgs[src] = img;
	}
	const img = prisonTimerImgs[src];
	return img && img.complete && img.naturalWidth > 0 ? img : null;
}

/** Preload all three pairs so art swaps stay seamless. */
function primePrisonTimers() {
	ensurePrisonTimer(YARD_TIMER_BASE);
	ensurePrisonTimer(YARD_TIMER_FILL);
	ensurePrisonTimer(LOCK_TIMER_BASE);
	ensurePrisonTimer(LOCK_TIMER_FILL);
	ensurePrisonTimer(INFRACTION_TIMER_BASE);
	ensurePrisonTimer(INFRACTION_TIMER_FILL);
}

function prisonBarPair(label: string | null): {
	base: string;
	fill: string;
} | null {
	if (label === "Yard Time") return { base: YARD_TIMER_BASE, fill: YARD_TIMER_FILL };
	if (label === "Lock Down") return { base: LOCK_TIMER_BASE, fill: LOCK_TIMER_FILL };
	if (label === "Infraction") return { base: INFRACTION_TIMER_BASE, fill: INFRACTION_TIMER_FILL };
	return null;
}

function timerFillRed(img: CanvasImageSource & { naturalWidth?: number; naturalHeight?: number }) {
	const width = img.naturalWidth ?? 0;
	const height = img.naturalHeight ?? 0;
	if (!width || !height) return null;
	const id = `${width}x${height}:${img instanceof HTMLImageElement ? img.src : "canvas"}`;
	if (fillRed && fillRedId === id) return fillRed;
	const c = document.createElement("canvas");
	c.width = width;
	c.height = height;
	const x = c.getContext("2d");
	if (!x) return null;
	// Preserve the fill artwork's alpha mask, then tint only its visible pixels.
	// Hue rotation was too subtle for the prison-specific green/blue source art.
	x.drawImage(img, 0, 0);
	x.globalCompositeOperation = "source-atop";
	x.fillStyle = "#ef2f22";
	x.fillRect(0, 0, width, height);
	x.globalCompositeOperation = "source-over";
	fillRed = c;
	fillRedId = id;
	return c;
}

const CLOUD_LAYERS = [
	// Far high-altitude layer: small airy ribbons & wisps, subtle opacity
	{ speed: 0.30, size0: 0.16, size1: 0.28, y0: 0.05, y1: 0.25, n: 2, alpha: 0.72, kinds: [2, 3] },
	// Mid-sky layer: distinct medium-large asymmetric cumulus, well separated
	{ speed: 0.58, size0: 0.38, size1: 0.58, y0: 0.36, y1: 0.56, n: 2, alpha: 0.88, kinds: [0, 1, 4] },
	// Near horizon layer: single grand heroic cloud bank peeking above wall/skyline (never piles up!)
	{ speed: 0.92, size0: 0.64, size1: 0.90, y0: 0.84, y1: 1.04, n: 1, alpha: 0.95, kinds: [0, 1, 4, 5] },
];

type SkyInst = {
	layer: number;
	kind: number;
	x: number;
	y01: number;
	h01: number;
	/** Train only: true draws the cloud in front of the mountains, still behind the trees. */
	overRidge: boolean;
};

let skyInsts: SkyInst[] | null = null;
let skyShiftPrev = 0;
let skyWorldW = 0;
let skySceneId = "";

function pickCloudKind(n: number, preferred?: readonly number[], avoid?: number) {
	const pool = preferred ? preferred.filter((k) => k < n) : [];
	const candidates = pool.length > 0 ? pool : Array.from({ length: n }, (_, i) => i);
	const filtered = candidates.length > 1 && avoid !== undefined ? candidates.filter((k) => k !== avoid) : candidates;
	return filtered[Math.floor(Math.random() * filtered.length)] ?? 0;
}

function rollInst(layer: number, nKind: number, avoidKind?: number): Omit<SkyInst, "x"> {
	const L = CLOUD_LAYERS[layer]!;
	return {
		layer,
		kind: pickCloudKind(nKind, L.kinds, avoidKind),
		y01: L.y0 + Math.random() * (L.y1 - L.y0),
		h01: L.size0 + Math.random() * (L.size1 - L.size0),
		overRidge: Math.random() < 0.5,
	};
}

function cloudSize(img: HTMLImageElement, band: number, h01: number) {
	const dh = band * h01;
	const aspect = img.naturalWidth / Math.max(1, img.naturalHeight);
	return { dw: dh * aspect, dh };
}

function drawSkyClouds(
	ctx: CanvasRenderingContext2D,
	world: World,
	cloudShift: number,
	skyTop: number,
	skyBot: number,
	sx = 1,
	sy = 1,
	which: "all" | "back" | "front" = "all",
) {
	const band = skyBot - skyTop;
	if (band < 10) return;
	const imgs = cloudImages();
	if (imgs.length === 0) return;
	const sceneId = getScene().id;
	const reset =
		!skyInsts ||
		skyWorldW !== world.w ||
		skySceneId !== sceneId ||
		cloudShift + 80 < skyShiftPrev ||
		skyInsts.some((c) => c.kind >= imgs.length);
	if (reset) {
		skyInsts = [];
		skyWorldW = world.w;
		skySceneId = sceneId;
		skyShiftPrev = cloudShift;
		CLOUD_LAYERS.forEach((L, layer) => {
			let prevKind: number | undefined;
			for (let i = 0; i < L.n; i++) {
				const inst = { ...rollInst(layer, imgs.length, prevKind), x: 0 };
				prevKind = inst.kind;
				const img = imgs[inst.kind] ?? imgs[0]!;
				const { dw } = cloudSize(img, band, inst.h01);
				// Evenly distribute horizontal slots across the sky so clouds never clump together
				const span = world.w + dw * 0.9;
				const slot = (i + 0.15 + Math.random() * 0.45) / Math.max(1, L.n);
				inst.x = slot * span - dw * 0.45;
				skyInsts!.push(inst);
			}
		});
	}
	const dx = cloudShift - skyShiftPrev;
	skyShiftPrev = cloudShift;
	ctx.save();
	// Crisp pixel-art clouds on Street; smooth volumetric clouds on Prison / City / Train
	const smoothClouds = sceneId !== "street";
	ctx.imageSmoothingEnabled = smoothClouds;
	if (smoothClouds) ctx.imageSmoothingQuality = "high";
	for (const inst of skyInsts!) {
		const img = imgs[inst.kind] ?? imgs[0]!;
		let { dw, dh } = cloudSize(img, band, inst.h01);
		inst.x += dx * CLOUD_LAYERS[inst.layer]!.speed;
		if (inst.x > world.w + dw * 0.55) {
			const sibling = skyInsts!.find((o) => o !== inst && o.layer === inst.layer);
			Object.assign(inst, rollInst(inst.layer, imgs.length, sibling?.kind));
			const next = imgs[inst.kind] ?? imgs[0]!;
			({ dw, dh } = cloudSize(next, band, inst.h01));
			// Ensure comfortable horizontal gap behind any sibling on the same layer
			const minLeadX = sibling ? Math.min(-dw * 0.85, sibling.x - dw - world.w * 0.35) : -dw * 0.85;
			inst.x = minLeadX;
		}
		const drawImg = imgs[inst.kind] ?? imgs[0]!;
		({ dw, dh } = cloudSize(drawImg, band, inst.h01));
		const depth = inst.overRidge ? "front" : "back";
		if (which !== "all" && which !== depth) continue;
		ctx.globalAlpha = CLOUD_LAYERS[inst.layer]!.alpha;
		if (Math.abs(sx - 1) > 0.004 || Math.abs(sy - 1) > 0.004) {
			ctx.save();
			ctx.translate(inst.x + dw * 0.5, skyTop + band * inst.y01);
			ctx.scale(sx, sy);
			ctx.drawImage(drawImg, -dw * 0.5, -dh * 0.5, dw, dh);
			ctx.restore();
		} else {
			ctx.drawImage(drawImg, inst.x, skyTop + band * inst.y01 - dh * 0.5, dw, dh);
		}
	}
	ctx.restore();
}

/** Street sky sheet plus the drifting cloud sprites. Callers choose the open band. */
function drawOpenSky(
	ctx: CanvasRenderingContext2D,
	world: World,
	cloudShift: number,
	cloudSx: number,
	cloudSy: number,
	drawClouds: boolean,
	skyTop: number,
	skyBot: number,
	cloudBot: number,
	streetTime: number | null = null,
) {
	const skyH = skyBot - skyTop;
	const sky = ensureSkyLayer(world, { skyTop, skyBot });
	if (sky && skyH > 1) ctx.drawImage(sky, 0, skyTop, world.w, skyH);
	// Prison overcast atmosphere: match the gloomy slate-gray sky to Prison's storm clouds!
	if (getScene().id === "prison" && skyH > 1) {
		ctx.save();
		const og = ctx.createLinearGradient(0, skyTop, 0, skyBot);
		og.addColorStop(0, "rgba(68, 78, 92, 0.86)");
		og.addColorStop(0.5, "rgba(104, 114, 128, 0.84)");
		og.addColorStop(1, "rgba(142, 152, 164, 0.80)");
		ctx.fillStyle = og;
		ctx.fillRect(0, skyTop, world.w, skyH);
		ctx.restore();
	}
	const horizonY = streetWallTop(world);
	if (streetTime !== null) {
		drawStreetSkyAtmosphere(ctx, world, streetTime, skyTop, horizonY, skyBot);
	}
	if (drawClouds) drawSkyClouds(ctx, world, cloudShift, skyTop, Math.max(cloudBot, horizonY), cloudSx, cloudSy);
	if (streetTime !== null) {
		drawStreetCloudGrade(ctx, world, streetTime, skyTop, skyBot);
	}
}

function clipSpray(
	ctx: CanvasRenderingContext2D,
	x: number,
	y: number,
	w: number,
	h: number,
	p: number,
	erase: boolean,
) {
	const rows = 14;
	const rh = h / rows;
	ctx.beginPath();
	if (!erase) {
		for (let i = 0; i < rows; i++) {
			const local = Math.max(0, Math.min(1, (p - i / rows) * rows));
			if (local <= 0) continue;
			if (i % 2 === 0) ctx.rect(x, y + i * rh, w * local, rh + 0.8);
			else ctx.rect(x + w * (1 - local), y + i * rh, w * local, rh + 0.8);
		}
	} else {
		for (let i = 0; i < rows; i++) {
			const fromBottom = rows - 1 - i;
			const localE = Math.max(0, Math.min(1, (p - fromBottom / rows) * rows));
			const vis = 1 - localE;
			if (vis <= 0) continue;
			if (i % 2 === 0) ctx.rect(x, y + i * rh, w * vis, rh + 0.8);
			else ctx.rect(x + w * (1 - vis), y + i * rh, w * vis, rh + 0.8);
		}
	}
	ctx.clip();
}

function drawVoid(ctx: CanvasRenderingContext2D, world: World) {
	const { w, h, floorY } = world;
	ctx.fillStyle = "#e8e4db";
	ctx.fillRect(0, 0, w, floorY);
	ctx.fillStyle = "#d2ccc2";
	ctx.fillRect(0, floorY, w, h - floorY);
	ctx.save();
	ctx.strokeStyle = "rgba(40, 44, 50, 0.1)";
	ctx.lineWidth = 1;
	ctx.beginPath();
	const step = 36;
	for (let x = 0; x <= w; x += step) {
		ctx.moveTo(x + 0.5, 0);
		ctx.lineTo(x + 0.5, h);
	}
	for (let y = 0; y <= h; y += step) {
		ctx.moveTo(0, y + 0.5);
		ctx.lineTo(w, y + 0.5);
	}
	ctx.stroke();
	ctx.beginPath();
	ctx.strokeStyle = "rgba(40, 44, 50, 0.35)";
	ctx.lineWidth = 2;
	ctx.moveTo(0, floorY);
	ctx.lineTo(w, floorY);
	ctx.stroke();
	ctx.restore();
}

function drawWall(
	ctx: CanvasRenderingContext2D,
	world: World,
	time = 0,
	cloudSx = 1,
	cloudSy = 1,
	graf: { show: GrafKey | null; incoming: { key: GrafKey; p: number } | null } | null = null,
	drawClouds = true,
	streetDayTime: number | null = null,
) {
	const { w, floorY } = world;
	ctx.fillStyle = "#6a7380";
	ctx.fillRect(0, 0, w, floorY);
	const img = artImage("wall");
	if (img) {
		ctx.save();
		ctx.beginPath();
		ctx.rect(0, 0, w, floorY);
		ctx.clip();
		const layout = wallLayout(world, img);
		// Sky fills behind the full wall quad so PNG alpha (open sky + glass) shows through.
		const skyBot = Math.max(layout.skyBot, layout.oy + layout.dh);
		// Drift clouds through the open sky + tower window band (opaque masonry covers the rest).
		const cloudBot = Math.max(layout.skyBot, layout.oy + layout.dh * 0.32);
		drawOpenSky(ctx, world, time, cloudSx, cloudSy, drawClouds, 0, skyBot, cloudBot, streetDayTime);
		const wall = ensureWallLayer(world, layout, graf?.show ?? null);
		if (wall) ctx.drawImage(wall, 0, 0, w, floorY);
		else {
			ctx.imageSmoothingEnabled = true;
			ctx.imageSmoothingQuality = "medium";
			ctx.drawImage(img, 0, 0, layout.sw, layout.sh, layout.ox, layout.oy, layout.dw, layout.dh);
		}
		if (graf) drawGraffitiInClip(ctx, world, graf, true);
		ctx.restore();
		return;
	}
	ctx.fillStyle = "#2f6a4a";
	ctx.fillRect(0, Math.max(0, floorY * 0.28), w, floorY);
}

/** Street: graffiti above day-cycle tint. Prison: still drawn inside drawWall clip. */
function drawGraffiti(
	ctx: CanvasRenderingContext2D,
	world: World,
	graf: { show: GrafKey | null; incoming: { key: GrafKey; p: number } | null } | null,
) {
	if (!graf || (!graf.show && !graf.incoming)) return;
	const { w, floorY } = world;
	ctx.save();
	ctx.beginPath();
	ctx.rect(0, 0, w, floorY);
	ctx.clip();
	drawGraffitiInClip(ctx, world, graf, false);
	ctx.restore();
}

function drawGraffitiInClip(
	ctx: CanvasRenderingContext2D,
	world: World,
	graf: { show: GrafKey | null; incoming: { key: GrafKey; p: number } | null },
	/** When true, settled spray is already baked into the wall layer — only paint incoming. */
	skipSettled: boolean,
) {
	const g = graffitiLayout(world);
	if (!skipSettled && graf.show) {
		const spray = graffitiImage(graf.show);
		if (spray) {
			const gsw = spray.naturalWidth;
			const gsh = spray.naturalHeight * 0.962;
			ctx.imageSmoothingEnabled = true;
			ctx.imageSmoothingQuality = "medium";
			ctx.drawImage(spray, 0, 0, gsw, gsh, g.ox, g.oy, g.dw, g.dh);
		}
	}
	if (graf.incoming) {
		const spray = graffitiImage(graf.incoming.key);
		if (spray) {
			ctx.save();
			clipSpray(ctx, g.ox, g.oy, g.dw, g.dh, graf.incoming.p, false);
			const gsw = spray.naturalWidth;
			const gsh = spray.naturalHeight * 0.962;
			ctx.imageSmoothingEnabled = true;
			ctx.imageSmoothingQuality = "medium";
			ctx.drawImage(spray, 0, 0, gsw, gsh, g.ox, g.oy, g.dw, g.dh);
			ctx.restore();
		}
	}
}
function drawCourt(ctx: CanvasRenderingContext2D, world: World) {
	const { w, h, floorY } = world;
	const depth = h - floorY;
	ctx.fillStyle = "#7d8b94";
	ctx.fillRect(0, floorY, w, depth);
	const cached = ensureCourtLayer(world);
	if (cached) {
		ctx.drawImage(cached, 0, floorY, w, depth);
	} else {
		const img = artImage("court");
		ctx.save();
		ctx.beginPath();
		ctx.rect(0, floorY, w, depth);
		ctx.clip();
		if (img) {
			ctx.imageSmoothingEnabled = true;
			ctx.imageSmoothingQuality = "medium";
			ctx.drawImage(img, 0, floorY, w, depth);
		}
		ctx.restore();
	}
	ctx.fillStyle = "rgba(28, 32, 38, 0.42)";
	ctx.fillRect(0, floorY, w, 2);
}

/** Full street day cycle length (seconds): day → golden dusk → midnight floodlights → dawn. */
const STREET_DAY_PERIOD = 90;

type StreetDayPhase = {
	u: number;
	/** 0..1 golden-hour sunset intensity (peaks around u = 0.40). */
	dusk: number;
	/** 0..1 deep midnight intensity (peaks around u = 0.68). */
	night: number;
	/** 0..1 soft rose-gold dawn intensity (peaks around u = 0.90). */
	dawn: number;
};

function smoothPulse(u: number, rise0: number, peak0: number, peak1: number, fall1: number) {
	const sm = (t: number) => {
		const c = Math.max(0, Math.min(1, t));
		return c * c * (3 - 2 * c);
	};
	if (u <= rise0 || u >= fall1) return 0;
	if (u < peak0) return sm((u - rise0) / Math.max(0.001, peak0 - rise0));
	if (u <= peak1) return 1;
	return 1 - sm((u - peak1) / Math.max(0.001, fall1 - peak1));
}

function streetDayPhase(time: number): StreetDayPhase {
	const u = (((time % STREET_DAY_PERIOD) + STREET_DAY_PERIOD) % STREET_DAY_PERIOD) / STREET_DAY_PERIOD;
	return {
		u,
		dusk: smoothPulse(u, 0.24, 0.37, 0.45, 0.58),
		night: smoothPulse(u, 0.48, 0.60, 0.78, 0.90),
		dawn: smoothPulse(u, 0.80, 0.88, 0.93, 1.0),
	};
}

/** Deterministic starfield for street midnight sky. */
const STREET_STARS = Array.from({ length: 34 }, (_, i) => {
	const s1 = Math.sin((i + 1) * 127.1) * 43758.5453;
	const s2 = Math.sin((i + 1) * 311.7) * 43758.5453;
	const s3 = Math.sin((i + 1) * 74.7) * 43758.5453;
	return {
		x: s1 - Math.floor(s1),
		y: 0.04 + (s2 - Math.floor(s2)) * 0.86,
		r: 0.85 + (s3 - Math.floor(s3)) * 1.45,
		phase: i * 1.73,
	};
});

/** Exact Y coordinate of the Street brick wall coping stone, derived from the live wall layout. */
function streetWallTop(world: World): number {
	const img = artImage("wall");
	if (img) {
		const lay = wallLayout(world, img);
		// Street wall image has open sky at the top and opaque brick coping below `skyBot` (~0.455 * floorY)
		if (lay.skyBot > 12) return lay.skyBot;
		// When scene.sky.bottom is 0 (wall image baked with sky-transparent PNG), find exact brick line (~0.468 * floorY)
		return Math.max(world.floorY * 0.468, lay.oy + lay.dh * 0.455);
	}
	return world.floorY * 0.468;
}

/**
 * Unified East (right) → West (left) celestial trajectory shared by BOTH the Sun and the Moon!
 * p = 0: rising at East horizon (right); p = 0.5: highest zenith (center); p = 1: setting at West horizon (left).
 */
function celestialArc(p: number, w: number, skyTop: number, horizonY: number) {
	const t = Math.max(0, Math.min(1, p));
	const band = Math.max(24, horizonY - skyTop);
	const x = w * (0.90 - t * 0.80);
	// Smooth sinusoidal elevation arc along the ecliptic
	const elev = Math.sin(t * Math.PI);
	const y = horizonY + 14 - elev * (band * 0.78);
	return { x, y, elev };
}

let moonSpriteCache: HTMLCanvasElement | null = null;

/** Offscreen pre-rendered photographic lunar disc with subtle maria craters and realistic curved 3D terminator shadow. */
function getRealisticMoonSprite(): HTMLCanvasElement | null {
	if (moonSpriteCache) return moonSpriteCache;
	if (typeof document === "undefined") return null;
	const sz = 96;
	const c = document.createElement("canvas");
	c.width = sz;
	c.height = sz;
	const g = c.getContext("2d");
	if (!g) return null;
	const id = g.createImageData(sz, sz);
	const d = id.data;
	const cx = sz * 0.5, cy = sz * 0.5, rad = sz * 0.44;
	const hash2 = (x: number, y: number) => {
		const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
		return n - Math.floor(n);
	};
	const vnoise = (x: number, y: number) => {
		const ix = Math.floor(x), iy = Math.floor(y);
		const fx = x - ix, fy = y - iy;
		const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
		const a = hash2(ix, iy), b = hash2(ix + 1, iy);
		const e = hash2(ix, iy + 1), f = hash2(ix + 1, iy + 1);
		return a + (b - a) * ux + (e - a) * uy + (a - b - e + f) * ux * uy;
	};
	for (let y = 0; y < sz; y++) {
		for (let x = 0; x < sz; x++) {
			const dx = (x - cx) / rad;
			const dy = (y - cy) / rad;
			const r2 = dx * dx + dy * dy;
			if (r2 >= 1.04) continue;
			const r = Math.sqrt(r2);
			const edgeAlpha = Math.max(0, Math.min(1, (1.02 - r) / 0.08));
			// 3D sphere normal
			const nz = Math.sqrt(Math.max(0, 1 - Math.min(1, r2)));
			// Sunlight hitting the moon from lower-left-front (natural waxing/waning gibbous phase)
			const ndl = dx * -0.58 + dy * -0.18 + nz * 0.78;
			// Soft realistic terminator shadow (NOT a harsh flat cartoon crescent!)
			const phaseLit = Math.max(0, Math.min(1, (ndl + 0.08) / 0.34));
			// Subtle lunar maria & highland albedo variation
			const maria =
				vnoise(dx * 2.8 + 4.1, dy * 2.8 + 2.3) * 0.55 +
				vnoise(dx * 6.4 + 1.2, dy * 6.4 + 7.8) * 0.30 +
				vnoise(dx * 13.0 + 3.4, dy * 13.0 + 5.1) * 0.15;
			const albedo = 0.72 + (maria - 0.45) * 0.38;
			// Limb darkening & subtle earthshine on the shadow side
			const limb = 0.78 + nz * 0.22;
			const lit = Math.max(0.06, phaseLit * albedo * limb);
			const p = (y * sz + x) * 4;
			// Cool silver-ivory lunar tones
			d[p] = Math.round(Math.min(255, lit * 238 + (1 - phaseLit) * 18));
			d[p + 1] = Math.round(Math.min(255, lit * 242 + (1 - phaseLit) * 24));
			d[p + 2] = Math.round(Math.min(255, lit * 252 + (1 - phaseLit) * 40));
			d[p + 3] = Math.round(edgeAlpha * (0.14 + phaseLit * 0.84) * 255);
		}
	}
	g.putImageData(id, 0, 0);
	moonSpriteCache = c;
	return moonSpriteCache;
}

/**
 * Sky-only atmosphere drawn behind the brick wall & clouds:
 * Unified East→West ecliptic arc shared by both realistic atmospheric Sun and photographic Moon,
 * plus sunset horizon scattering, deep midnight indigo + twinkling starfield, and soft dawn.
 */
function drawStreetSkyAtmosphere(
	ctx: CanvasRenderingContext2D,
	world: World,
	time: number,
	skyTop: number,
	horizonY: number,
	fillBot: number,
) {
	const { dusk, night, dawn, u } = streetDayPhase(time);
	const { w } = world;
	const band = Math.max(1, horizonY - skyTop);
	const fullH = Math.max(band, fillBot - skyTop);
	ctx.save();

	// 1) Sunset multi-stop horizon sky
	if (dusk > 0.01) {
		const g = ctx.createLinearGradient(0, skyTop, 0, horizonY);
		g.addColorStop(0, `rgba(38, 28, 78, ${0.72 * dusk})`);
		g.addColorStop(0.42, `rgba(176, 68, 72, ${0.76 * dusk})`);
		g.addColorStop(0.76, `rgba(242, 134, 58, ${0.84 * dusk})`);
		g.addColorStop(1, `rgba(255, 204, 114, ${0.90 * dusk})`);
		ctx.fillStyle = g;
		ctx.fillRect(0, skyTop, w, fullH);
	}

	// 2) Deep midnight sky + twinkling starfield
	if (night > 0.01) {
		const g = ctx.createLinearGradient(0, skyTop, 0, horizonY);
		g.addColorStop(0, `rgba(7, 11, 26, ${0.92 * night})`);
		g.addColorStop(0.62, `rgba(15, 24, 52, ${0.88 * night})`);
		g.addColorStop(1, `rgba(26, 36, 68, ${0.82 * night})`);
		ctx.fillStyle = g;
		ctx.fillRect(0, skyTop, w, fullH);

		for (const st of STREET_STARS) {
			const tw = 0.42 + 0.58 * Math.sin(time * 2.2 + st.phase);
			ctx.fillStyle = `rgba(226, 238, 255, ${night * tw * 0.78})`;
			ctx.beginPath();
			ctx.arc(st.x * w, skyTop + st.y * band * 0.94, st.r * 0.9, 0, Math.PI * 2);
			ctx.fill();
		}
	}

	// 3) Soft dawn rose-peach glow rising on East (right) horizon
	if (dawn > 0.01) {
		const g = ctx.createLinearGradient(0, skyTop, 0, horizonY);
		g.addColorStop(0, `rgba(54, 82, 146, ${0.34 * dawn})`);
		g.addColorStop(0.6, `rgba(218, 132, 142, ${0.44 * dawn})`);
		g.addColorStop(1, `rgba(255, 204, 152, ${0.62 * dawn})`);
		ctx.fillStyle = g;
		ctx.fillRect(0, skyTop, w, fullH);
	}

	// 4) Realistic Atmospheric SUN along the unified East(right) → West(left) arc (u ∈ [0, 0.52])
	if (u <= 0.54) {
		const sunP = Math.max(0, Math.min(1, u / 0.52));
		const pos = celestialArc(sunP, w, skyTop, horizonY);
		const vis = Math.min(1, pos.elev * 3.4);
		if (vis > 0.02) {
			// Horizon warmth increases smoothly as sun nears dawn/sunset
			const lowWarmth = Math.max(0, 1 - pos.elev * 1.45);
			const sunR = Math.max(14, w * 0.048);

			// Wide atmospheric Mie scattering bloom (no harsh cartoon flat circle!)
			const outer = ctx.createRadialGradient(pos.x, pos.y, sunR * 0.15, pos.x, pos.y, sunR * 5.2);
			outer.addColorStop(0, `rgba(255, 250, 232, ${0.58 * vis})`);
			outer.addColorStop(0.22, `rgba(255, ${Math.round(228 - lowWarmth * 78)}, ${Math.round(170 - lowWarmth * 110)}, ${0.42 * vis})`);
			outer.addColorStop(0.55, `rgba(255, ${Math.round(182 - lowWarmth * 72)}, ${Math.round(112 - lowWarmth * 75)}, ${0.16 * vis})`);
			outer.addColorStop(1, "rgba(255, 120, 50, 0)");
			ctx.fillStyle = outer;
			ctx.beginPath();
			ctx.arc(pos.x, pos.y, sunR * 5.2, 0, Math.PI * 2);
			ctx.fill();

			// Soft blurred solar core (blends organically into atmospheric glare)
			const core = ctx.createRadialGradient(pos.x, pos.y, 0, pos.x, pos.y, sunR * 1.35);
			core.addColorStop(0, `rgba(255, 253, 245, ${0.92 * vis})`);
			core.addColorStop(0.55, `rgba(255, ${Math.round(240 - lowWarmth * 46)}, ${Math.round(200 - lowWarmth * 92)}, ${0.65 * vis})`);
			core.addColorStop(1, "rgba(255, 190, 110, 0)");
			ctx.fillStyle = core;
			ctx.beginPath();
			ctx.arc(pos.x, pos.y, sunR * 1.35, 0, Math.PI * 2);
			ctx.fill();

			// Horizontal sunset refraction glow hugging the wall horizon when sun is low
			if (lowWarmth > 0.15) {
				const hGlow = ctx.createRadialGradient(pos.x, horizonY, 6, pos.x, horizonY, w * 0.48);
				hGlow.addColorStop(0, `rgba(255, 186, 98, ${0.42 * lowWarmth * vis})`);
				hGlow.addColorStop(1, "rgba(255, 120, 50, 0)");
				ctx.fillStyle = hGlow;
				ctx.fillRect(0, horizonY - band * 0.35, w, band * 0.45);
			}
		}
	}

	// 5) Realistic Photographic MOON along the EXACT SAME East(right) → West(left) arc (u ∈ [0.48, 1.0])
	if (u >= 0.48) {
		const moonP = Math.max(0, Math.min(1, (u - 0.48) / 0.52));
		const pos = celestialArc(moonP, w, skyTop, horizonY);
		const vis = Math.min(1, pos.elev * 3.2) * Math.max(night, 0.25);
		if (vis > 0.02) {
			const moonR = Math.max(13, w * 0.044);
			// Soft silver Rayleigh atmospheric lunar glow
			const mGlow = ctx.createRadialGradient(pos.x, pos.y, moonR * 0.3, pos.x, pos.y, moonR * 3.8);
			mGlow.addColorStop(0, `rgba(214, 230, 255, ${0.28 * vis})`);
			mGlow.addColorStop(0.45, `rgba(130, 165, 235, ${0.10 * vis})`);
			mGlow.addColorStop(1, "rgba(80, 110, 200, 0)");
			ctx.fillStyle = mGlow;
			ctx.beginPath();
			ctx.arc(pos.x, pos.y, moonR * 3.8, 0, Math.PI * 2);
			ctx.fill();

			const moonImg = getRealisticMoonSprite();
			if (moonImg) {
				ctx.save();
				ctx.globalAlpha = Math.min(0.94, vis * 0.96);
				ctx.imageSmoothingEnabled = true;
				ctx.imageSmoothingQuality = "high";
				ctx.drawImage(moonImg, pos.x - moonR * 1.15, pos.y - moonR * 1.15, moonR * 2.3, moonR * 2.3);
				ctx.restore();
			}
		}
	}

	ctx.restore();
}

/** Atmospheric color grade over clouds only so clouds reflect dusk warmth & night dimness instead of glowing bright white. */
function drawStreetCloudGrade(
	ctx: CanvasRenderingContext2D,
	world: World,
	time: number,
	skyTop: number,
	skyBot: number,
) {
	const { dusk, night, dawn } = streetDayPhase(time);
	if (dusk < 0.01 && night < 0.01 && dawn < 0.01) return;
	const { w } = world;
	const band = Math.max(1, skyBot - skyTop);
	ctx.save();
	ctx.globalCompositeOperation = "multiply";
	if (dusk > 0.01) {
		const g = ctx.createLinearGradient(0, skyTop, 0, skyBot);
		g.addColorStop(0, `rgba(225, 162, 192, ${0.56 * dusk})`);
		g.addColorStop(1, `rgba(255, 178, 114, ${0.74 * dusk})`);
		ctx.fillStyle = g;
		ctx.fillRect(0, skyTop, w, band);
	}
	if (night > 0.01) {
		ctx.fillStyle = `rgba(54, 70, 118, ${0.80 * night})`;
		ctx.fillRect(0, skyTop, w, band);
	}
	if (dawn > 0.01) {
		ctx.fillStyle = `rgba(255, 204, 184, ${0.46 * dawn})`;
		ctx.fillRect(0, skyTop, w, band);
	}
	ctx.restore();
}

/**
 * Multi-layer physical street lighting over wall & court (ball & HUD drawn later):
 * - Strictly aligned to exact brick wall coping (`streetWallTop`) so there is ZERO half-lit band seam!
 * - Multiply shadow grading keeps brick & asphalt textures sharp.
 * - Dusk golden rim glow & warm sunlit wash; Night uniform cool nocturnal depth + balanced full-court overhead sodium lighting.
 */
function drawStreetDayCycle(ctx: CanvasRenderingContext2D, world: World, time: number) {
	const { dusk, night, dawn } = streetDayPhase(time);
	if (dusk < 0.008 && night < 0.008 && dawn < 0.008) return;
	const { w, h, floorY } = world;
	// Align strictly to the brick coping line so the multiply lighting starts flush with the wall and never spills into the sky.
	const wallTop = Math.max(0, streetWallTop(world));

	ctx.save();

	// 1) Uniform multiply ambient grading across the entire wall & court
	ctx.globalCompositeOperation = "multiply";
	if (dusk > 0.01) {
		const g = ctx.createLinearGradient(0, wallTop, 0, h);
		g.addColorStop(0, `rgba(246, 174, 128, ${0.56 * dusk})`);
		g.addColorStop(0.62, `rgba(202, 124, 116, ${0.60 * dusk})`);
		g.addColorStop(1, `rgba(146, 98, 122, ${0.66 * dusk})`);
		ctx.fillStyle = g;
		ctx.fillRect(0, wallTop, w, h - wallTop);
	}
	if (night > 0.01) {
		const g = ctx.createLinearGradient(0, wallTop, 0, h);
		g.addColorStop(0, `rgba(42, 56, 102, ${0.84 * night})`);
		g.addColorStop(0.68, `rgba(34, 46, 86, ${0.86 * night})`);
		g.addColorStop(1, `rgba(24, 32, 64, ${0.90 * night})`);
		ctx.fillStyle = g;
		ctx.fillRect(0, wallTop, w, h - wallTop);
	}
	if (dawn > 0.01) {
		ctx.fillStyle = `rgba(235, 198, 212, ${0.36 * dawn})`;
		ctx.fillRect(0, wallTop, w, h - wallTop);
	}

	// 2) Dusk warm golden horizon bounce across coping & court
	if (dusk > 0.02) {
		ctx.globalCompositeOperation = "screen";
		const sunPool = ctx.createRadialGradient(w * 0.32, floorY * 0.72, 18, w * 0.42, floorY * 0.78, w * 0.78);
		sunPool.addColorStop(0, `rgba(255, 184, 104, ${0.20 * dusk})`);
		sunPool.addColorStop(1, "rgba(255, 140, 60, 0)");
		ctx.fillStyle = sunPool;
		ctx.fillRect(0, wallTop, w, h - wallTop);
	}

	// 3) Nighttime balanced overhead streetball court sodium lighting (smooth full-height illumination, no half-wall split!)
	if (night > 0.03) {
		ctx.globalCompositeOperation = "screen";
		// Broad smooth overhead court light pool spanning both the brick wall and asphalt floor uniformly
		const courtLight = ctx.createRadialGradient(w * 0.5, floorY * 0.86, 20, w * 0.5, floorY * 0.82, w * 0.82);
		courtLight.addColorStop(0, `rgba(255, 224, 156, ${0.26 * night})`);
		courtLight.addColorStop(0.55, `rgba(255, 198, 120, ${0.12 * night})`);
		courtLight.addColorStop(1, "rgba(255, 180, 90, 0)");
		ctx.fillStyle = courtLight;
		ctx.fillRect(0, wallTop, w, h - wallTop);
	}

	ctx.restore();
}

function drawCourtLines(
	ctx: CanvasRenderingContext2D,
	dx: number,
	dy: number,
	dw: number,
	dh: number,
) {
	const map = (u: number, v: number) => ({ x: dx + u * dw, y: dy + v * dh, v });
	const widthAt = (v: number) => dh * (0.038 + 0.1 * Math.max(0, Math.min(1, v)) ** 1.35);
	const fillRibbon = (pts: { x: number; y: number; v: number }[], closed: boolean) => {
		const n = pts.length;
		if (n < 2) return;
		const L: { x: number; y: number }[] = [];
		const R: { x: number; y: number }[] = [];
		for (let i = 0; i < n; i++) {
			const b = pts[i]!;
			const a = pts[closed ? (i - 1 + n) % n : Math.max(0, i - 1)]!;
			const c = pts[closed ? (i + 1) % n : Math.min(n - 1, i + 1)]!;
			let tx = c.x - a.x;
			let ty = c.y - a.y;
			if (!closed && i === 0) {
				tx = c.x - b.x;
				ty = c.y - b.y;
			} else if (!closed && i === n - 1) {
				tx = b.x - a.x;
				ty = b.y - a.y;
			}
			const len = Math.hypot(tx, ty) || 1;
			const nx = -ty / len;
			const ny = tx / len;
			const half = widthAt(b.v) * 0.5;
			L.push({ x: b.x + nx * half, y: b.y + ny * half });
			R.push({ x: b.x - nx * half, y: b.y - ny * half });
		}
		ctx.beginPath();
		ctx.moveTo(L[0]!.x, L[0]!.y);
		for (let i = 1; i < n; i++) ctx.lineTo(L[i]!.x, L[i]!.y);
		for (let i = n - 1; i >= 0; i--) ctx.lineTo(R[i]!.x, R[i]!.y);
		ctx.closePath();
		ctx.fill();
	};
	ctx.save();
	ctx.fillStyle = "#f4f6f8";
	for (const v of [0.055, 0.175, 0.455, 0.605, 0.965]) {
		fillRibbon([map(-0.04, v), map(0.5, v), map(1.04, v)], false);
	}
	const ellipse = (cx: number, cy: number, rx: number, ry: number) => {
		const pts: { x: number; y: number; v: number }[] = [];
		const segs = 72;
		for (let i = 0; i < segs; i++) {
			const t = (i / segs) * Math.PI * 2;
			const u = cx + Math.cos(t) * rx;
			const v = cy + Math.sin(t) * ry;
			pts.push(map(u, v));
		}
		fillRibbon(pts, true);
	};
	ellipse(0.5, 0.5, 0.498, 0.385);
	ellipse(0.5, 0.455, 0.3, 0.25);
	ctx.restore();
}

function doodleSpeckle(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string, count: number) {
	ctx.save();
	ctx.fillStyle = color;
	for (let i = 0; i < count; i++) {
		const px = x + (i * 131 + 17) % 997 / 997 * w;
		const py = y + (i * 179 + 31) % 991 / 991 * h;
		const s = 1 + i % 3;
		ctx.globalAlpha = .045 + i % 5 * .012;
		ctx.fillRect(px, py, s * 4, s);
	}
	ctx.restore();
}
function boardGeom(hoop: Hoop, world: World) {
  const visW = Math.max(10, world.w * 0.052 * (2 / 3));
  const gap = Math.max(10, hoop.inner * 0.48);
  const innerEdge =
    hoop.side < 0 ? hoop.x - hoop.inner - gap : hoop.x + hoop.inner + gap;
  const topLen = world.h * 0.182;
  const visY = hoop.y - topLen;
  const armH = Math.max(10, hoop.tube * 2.1);
  const armTop = hoop.y - armH * 0.42;
  const boardBotY = hoop.y + armH * 0.62;
  const above = Math.max(8, armH * 0.55);
  const below = Math.max(5, armH * 0.28);
  const padY = armTop - above;
  const padH = boardBotY + below - padY;
  const bh = padY + padH - visY;
  return {
    bh,
    visW,
    visX: hoop.side < 0 ? innerEdge - visW : innerEdge,
    visY,
    innerEdge,
    gap,
    padH,
    padY,
    topLen,
    armH,
    armTop,
    boardBotY,
  };
}
export { boardGeom };

/** Support brace + wall bar — matches drawBackboard geometry for collision. */
export function braceColliders(hoop: Hoop, world: World) {
  const g = boardGeom(hoop, world);
  const left = hoop.side < 0;
  const boardBack = left ? g.visX : g.visX + g.visW;
  const wallX = left ? -Math.max(90, world.w * 0.42) : world.w + Math.max(90, world.w * 0.42);
  const halfW = Math.max(3.6, g.visW * 0.42) * 0.5;
  const braceY = g.visY + g.bh * 0.14;
  return [
    { x0: boardBack, y0: braceY, x1: wallX, y1: braceY, halfW },
    { x0: boardBack, y0: hoop.y + 2, x1: wallX, y1: hoop.y + g.padH * 0.85, halfW },
  ] as const;
}

function bracePivot(hoop: Hoop, world: World) {
  const g = boardGeom(hoop, world);
  const left = hoop.side < 0;
  const boardBack = left ? g.visX : g.visX + g.visW;
  const wallX = left ? -Math.max(90, world.w * 0.42) : world.w + Math.max(90, world.w * 0.42);
  const x0 = boardBack;
  const y0 = hoop.y + 2;
  const x1 = wallX;
  const y1 = hoop.y + g.padH * 0.85;
  const edge = left ? 0 : world.w;
  const dx = x1 - x0;
  const t = Math.abs(dx) < 0.0001 ? 0 : (edge - x0) / dx;
  return { x: edge, y: y0 + (y1 - y0) * t };
}

/** Same support motion drives both the rendered stand and the net's inertia. */
export function hoopNetMotion(h: Hoop, world: World, combo: number) {
  const pivot = bracePivot(h, world);
  if (!(h.jolt > 0 && h.active)) return { angle: 0, pivotX: pivot.x, pivotY: pivot.y, accelX: 0, accelY: 0 };
  const stage = fireStage(combo), boost = stage >= 4 ? 1.7 : stage >= 3 ? 1.35 : 1;
  const elapsed = (1 - h.jolt) * .28, omega = Math.PI * 2 * 11;
  const amplitude = h.joltDir * -h.side * boost * .024 * (h.joltPower ?? 1);
  const angle = amplitude * h.jolt * Math.sin(elapsed * omega);
  const angularAccel = amplitude * (-2 * omega / .28 * Math.cos(elapsed * omega)
    - h.jolt * omega * omega * Math.sin(elapsed * omega));
  return { angle, pivotX: pivot.x, pivotY: pivot.y,
    accelX: angularAccel * (h.y + h.inner * .7 - pivot.y),
    accelY: -angularAccel * (h.x - pivot.x) };
}
function drawBackboard(ctx: CanvasRenderingContext2D, hoop: Hoop, world: World, _time: number, _combo: number) {
  const blueprint = getSceneId() === "blueprint";
  const ch = blueprint ? 0 : boardHeat(hoop);
  const fr = blueprint ? 0 : hoop.frostLeft > 0 ? Math.min(0.92, 0.4 + hoop.frost * 0.16) : 0;
  const { bh, visW, visX, visY, padH, padY, armH, armTop, boardBotY } = boardGeom(hoop, world);
  const yy = visY + (ch > 0.4 ? (ch - 0.4) * 10 : 0);
  const padDrawY = padY + (ch > 0.4 ? (ch - 0.4) * 10 : 0);
  const left = hoop.side < 0;
  const boardFace = left ? visX + visW : visX;
  const boardBack = left ? visX : visX + visW;
  const steel = blueprint ? "#ffffff" : mixHex("#1e242c", "#3a3632", ch);
  const steelHi = blueprint ? "#ffffff" : mixHex("#3a4450", "#4a443e", ch);

  const braceW = Math.max(3.6, visW * 0.42);
  const wallX = left ? -Math.max(90, world.w * 0.42) : world.w + Math.max(90, world.w * 0.42);
  const braceY = yy + bh * 0.14;
  const barLeft = Math.min(boardBack, wallX);
  const barW = Math.abs(wallX - boardBack);
  ctx.fillStyle = steel;
  ctx.fillRect(barLeft, braceY - braceW * 0.5, barW, braceW);
  ctx.fillStyle = steelHi;
  ctx.fillRect(barLeft, braceY - braceW * 0.5, barW, Math.max(1.4, braceW * 0.35));
  const drawBrace = (x0: number, y0: number, x1: number, y1: number) => {
    const dx = x1 - x0;
    const dyb = y1 - y0;
    const len = Math.hypot(dx, dyb) || 1;
    const nx = (-dyb / len) * (braceW * 0.5);
    const ny = (dx / len) * (braceW * 0.5);
    ctx.beginPath();
    ctx.moveTo(x0 + nx, y0 + ny);
    ctx.lineTo(x1 + nx, y1 + ny);
    ctx.lineTo(x1 - nx, y1 - ny);
    ctx.lineTo(x0 - nx, y0 - ny);
    ctx.closePath();
    ctx.fillStyle = steel;
    ctx.fill();
    ctx.fillStyle = steelHi;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1 + nx * 0.15, y1 + ny * 0.15);
    ctx.lineTo(x1 - nx * 0.35, y1 - ny * 0.35);
    ctx.closePath();
    ctx.fill();
  };
  drawBrace(
    boardBack,
    hoop.y + 2,
    wallX,
    hoop.y + padH * 0.85,
  );

  const boardBase = neonGreenCourt
    ? "#b8ffe0"
    : mixHex("#ffffff", "#3a3632", Math.min(1, ch * 1.12));
  const board = neonGreenCourt
    ? boardBase
    : fr > 0
      ? mixHex(rgbToHex(boardBase), "#7ec8ff", fr)
      : boardBase;
  ctx.fillStyle = board;
  ctx.fillRect(visX, yy, visW, Math.max(1, padDrawY - yy));
  const look = hoopLook();
  const greenBase = neonGreenCourt ? look.pad : mixHex(look.pad, "#3a3632", Math.min(1, ch * 1.05));
  const greenHiBase = neonGreenCourt ? look.padHi : mixHex(look.padHi, "#4a423c", Math.min(1, ch * 1.05));
  const greenLoBase = neonGreenCourt ? look.padLo : mixHex(look.padLo, "#2a2624", Math.min(1, ch * 1.05));
  const green = neonGreenCourt ? greenBase : fr > 0 ? mixHex(rgbToHex(greenBase), "#5aa8e8", fr * 0.7) : greenBase;
  const greenHi = neonGreenCourt ? greenHiBase : fr > 0 ? mixHex(rgbToHex(greenHiBase), "#9ad4ff", fr * 0.65) : greenHiBase;
  const greenLo = neonGreenCourt ? greenLoBase : fr > 0 ? mixHex(rgbToHex(greenLoBase), "#3a7ab0", fr * 0.7) : greenLoBase;
  ctx.fillStyle = green;
  ctx.fillRect(visX - 0.5, padDrawY, visW + 1, padH);
  ctx.fillStyle = greenHi;
  ctx.fillRect(visX - 0.5, padDrawY, visW + 1, Math.max(1.6, padH * 0.16));
  ctx.fillStyle = greenLo;
  ctx.fillRect(visX - 0.5, padDrawY + padH - 2, visW + 1, 2);

  const orangeBase = neonGreenCourt ? look.rim : mixHex(look.rim, "#4a4038", ch);
  const orangeHiBase = neonGreenCourt ? look.rimHi : mixHex(look.rimHi, "#6a625c", ch);
  const orangeLoBase = neonGreenCourt ? look.rimLo : mixHex(look.rimLo, "#3a3632", ch);
  const orange = neonGreenCourt ? orangeBase : fr > 0 ? mixHex(rgbToHex(orangeBase), "#6eb0e8", fr * 0.85) : orangeBase;
  const orangeHi = neonGreenCourt ? orangeHiBase : fr > 0 ? mixHex(rgbToHex(orangeHiBase), "#a8d8ff", fr * 0.8) : orangeHiBase;
  const orangeLo = neonGreenCourt ? orangeLoBase : fr > 0 ? mixHex(rgbToHex(orangeLoBase), "#3a6a98", fr * 0.85) : orangeLoBase;
  const arm = rimArmPoints(hoop, {innerEdge: boardFace, armTop, armH, boardBotY});
  const attach = arm[1]!.x;
  const dy = arm[0]!.y - armTop;
  const rimBotY = arm[2]!.y - dy;
  ctx.beginPath();
  ctx.moveTo(arm[0]!.x, arm[0]!.y);
  for (let i = 1; i < arm.length; i++) ctx.lineTo(arm[i]!.x, arm[i]!.y);
  ctx.closePath();
  ctx.fillStyle = orange;
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(boardFace, armTop + dy);
  ctx.lineTo(attach, armTop + dy);
  ctx.lineTo(attach, armTop + dy + Math.max(2.2, hoop.tube * 0.4));
  ctx.lineTo(boardFace, armTop + dy + Math.max(2.2, hoop.tube * 0.4));
  ctx.closePath();
  ctx.fillStyle = orangeHi;
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(boardFace, boardBotY + dy - 2);
  ctx.lineTo(attach, rimBotY + dy - 1.4);
  ctx.lineTo(attach, rimBotY + dy);
  ctx.lineTo(boardFace, boardBotY + dy);
  ctx.closePath();
  ctx.fillStyle = orangeLo;
  ctx.fill();

  if (!neonGreenCourt && ch > 0.04 && ch < 0.62) {
    ctx.fillStyle = `rgba(255, 110, 24, ${(0.62 - ch) * 0.42})`;
    ctx.fillRect(visX, yy, visW, Math.max(0, padDrawY - yy));
  }
  if (!neonGreenCourt && ch > 0.5) {
    ctx.fillStyle = `rgba(40,38,36,${(ch - 0.5) * 0.55})`;
    for (let i = 0; i < 5; i++)
      ctx.fillRect(
        visX + ((i * 37) % Math.max(4, visW - 4)),
        yy + 8 + ((i * 53) % Math.max(8, padDrawY - yy - 16)),
        2.2,
        5 + (i % 3),
      );
  }
}
function drawRim(ctx: CanvasRenderingContext2D, hoop: Hoop, part: "back" | "front", combo: number) {
	const { x, y, inner, tube } = hoop;
	const blueprint = getSceneId() === "blueprint";
	const ch = blueprint ? 0 : hoopHeat(hoop, combo);
	const fr = blueprint ? 0 : hoop.frostLeft > 0 ? Math.min(0.9, 0.45 + hoop.frost * 0.14) : 0;
	const rx = inner;
	const ry = inner * RIM_RY;
	const tw = Math.max(3.2, tube * 1.18);
	const look = hoopLook();
	ctx.save();
	ctx.lineCap = "round";
	ctx.lineJoin = "round";
	if (part === "back") {
		ctx.lineWidth = tw;
		const rimBack = neonGreenCourt ? look.rimBack : mixHex(look.rimBack, "#4a4038", ch);
		ctx.strokeStyle = !neonGreenCourt && fr > 0 ? mixHex(rgbToHex(rimBack), "#7ec8ff", fr) : rimBack;
		ctx.beginPath();
		ctx.ellipse(x, y, rx, ry, 0, Math.PI, Math.PI * 2);
		ctx.stroke();
	} else {
		ctx.lineWidth = tw;
		if (neonGreenCourt) {
			ctx.strokeStyle = look.rimHi;
		} else if (gecko) {
			const rimG = mixHex(look.rimHi, "#6a625c", ch);
			ctx.strokeStyle = fr > 0 ? mixHex(rgbToHex(rimG), "#9ad4ff", fr) : rimG;
		} else {
			const metal = ctx.createLinearGradient(x - rx, y, x + rx, y + ry);
			const c0 = mixHex(look.rimLo, "#4a4038", ch);
			const c1 = mixHex(look.rimHi, "#8a8078", ch);
			const c2 = mixHex(look.rim, "#6a625c", ch);
			const c3 = mixHex(look.rimBack, "#3a3632", ch);
			metal.addColorStop(0, fr > 0 ? mixHex(rgbToHex(c0), "#5a9ad0", fr) : c0);
			metal.addColorStop(.32, fr > 0 ? mixHex(rgbToHex(c1), "#b8e0ff", fr) : c1);
			metal.addColorStop(.62, fr > 0 ? mixHex(rgbToHex(c2), "#7ec8ff", fr) : c2);
			metal.addColorStop(1, fr > 0 ? mixHex(rgbToHex(c3), "#3a6a98", fr) : c3);
			ctx.strokeStyle = metal;
		}
		ctx.beginPath();
		ctx.ellipse(x, y, rx, ry, 0, -.12, Math.PI + .12, false);
		ctx.stroke();
	}
	ctx.restore();
}
function drawNet2(ctx: CanvasRenderingContext2D, hoop: Hoop, layer: "back" | "front", combo: number) {
	if (hoop.netShattered || !hoop.net.length || hoop.char >= .98) return;
	const look = hoopLook(), heat = hoopHeat(hoop, combo), ch = hoop.char;
	ctx.save();
	const alpha = ctx.globalAlpha;
	ctx.lineCap = "round";
	ctx.lineJoin = "round";
	ctx.lineWidth = 1.2;
	for (let row = 0; row < NET_ROWS; row++) {
		const burn = netRowBurn(ch, row);
		if (burn >= 1) continue;
		const lower = row >= look.netHemFromRow;
		ctx.strokeStyle = mixHex(lower ? look.netHem : look.net, lower ? look.netHemChar : look.netChar,
			Math.min(1, Math.max(heat, ch, burn) * 1.08));
		if (hoop.frostLeft > 0) { ctx.strokeStyle = layer === "front" ? "#d5f7ff" : "#71cbe8"; ctx.lineWidth = 2; }
		ctx.globalAlpha = alpha
			* (burn > 0 ? Math.max(.08, 1 - burn) : 1)
			* (ch > .5 ? Math.max(.12, 1 - (ch - .5) / .5) : 1);
		ctx.beginPath();
		for (const edge of NET2_EDGES) {
			if (Math.floor(edge.a / NET_COLS) !== row || netRowReleased(ch, Math.floor(edge.b / NET_COLS))) continue;
			const a = hoop.net[edge.a]!, b = hoop.net[edge.b]!;
			const za = net2Depth(hoop, edge.a), zb = net2Depth(hoop, edge.b);
			const frontA = za >= 0, frontB = zb >= 0, front = layer === "front";
			if (frontA === frontB) {
				if (frontA !== front) continue;
				ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
			} else {
				// Split at the depth boundary instead of assigning the entire edge to one layer.
				const t = za / (za - zb), x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t;
				const p = frontA === front ? a : b;
				ctx.moveTo(p.x, p.y); ctx.lineTo(x, y);
			}
		}
		ctx.stroke();
	}
	ctx.restore();
}

function drawNet(ctx: CanvasRenderingContext2D, hoop: Hoop, layer: "back" | "front", ball: Ball | null, combo: number, cloth = false) {
	if (hoop.netShattered) return;
	if (cloth) { drawNet2(ctx, hoop, layer, combo); return; }
	if (hoop.net.length === 0) return;
	const ch = hoop.char;
	if (ch >= .98) return;
	const points = [];
	for (let y = 0; y < 6; y++) {
		const row = [];
		for (let x = 0; x < 9; x++) row.push(netRowReleased(ch, y) ? void 0 : netNode(hoop, y, x));
		points.push(row);
	}
	const heat = hoopHeat(hoop, combo);
	const look = hoopLook();
	ctx.save();
	ctx.lineCap = "butt";
	ctx.lineJoin = "miter";
	for (let y = 0; y < 6; y++) {
		const burn = netRowBurn(ch, y);
		if (burn >= 1) continue;
		const fade = burn > 0 ? Math.max(.08, 1 - burn) : 1;
		const lower = y >= look.netHemFromRow;
		const white = mixHex(look.net, look.netChar, Math.min(1, Math.max(heat, ch, burn) * 1.08));
		const hem = mixHex(look.netHem, look.netHemChar, Math.min(1, Math.max(heat, ch, burn) * 1.08));
		ctx.strokeStyle = lower ? hem : white;
		ctx.globalAlpha = (ch > .5 ? Math.max(.12, 1 - (ch - .5) / .5) : 1) * fade;
		ctx.lineWidth = 1.2;
		if (hoop.frostLeft > 0) { ctx.strokeStyle = layer === "front" ? "#d5f7ff" : "#71cbe8"; ctx.lineWidth = 2; }
		ctx.beginPath();
		for (let x = 0; x < 9; x++) {
			const p = points[y][x];
			if (!p) continue;
			const add = (
				p2: NonNullable<ReturnType<typeof netNode>>,
				c0: number,
				c1: number,
			) => {
				const aFront = netNodeInFront(p, ball, c0, hoop);
				const bFront = netNodeInFront(p2, ball, c1, hoop);
				const frontEdge = aFront && bFront;
				if (layer === "front") {
					if (!frontEdge) return;
				} else if (frontEdge) return;
				if (Math.abs(p2.y - p.y) < .7) return;
				ctx.moveTo(p.x, p.y);
				ctx.lineTo(p2.x, p2.y);
			};
			if (y + 1 < 6 && points[y + 1]![x]) add(points[y + 1]![x]!, x, x);
			const x2 = (x + 1) % 9;
			if (y + 1 < 6 && points[y + 1]![x2]) add(points[y + 1]![x2]!, x, x2);
		}
		ctx.stroke();
	}
	ctx.restore();
}
function drawGroundShadow(ctx: CanvasRenderingContext2D, ball: Ball, world: World) {
	const lift = Math.max(0, world.floorY - (ball.y + ball.r));
	const t = Math.max(.12, Math.min(1, 1 - lift / (world.h * .62)));
	const sy = world.floorY + 4;
	ctx.save();
	ctx.fillStyle = `rgba(6, 10, 18, ${.16 + .5 * t * t})`;
	ctx.beginPath();
	ctx.ellipse(ball.x, sy, ball.r * (0.55 + 0.45 * t), ball.r * (0.12 + 0.14 * t), 0, 0, Math.PI * 2);
	ctx.fill();
	ctx.restore();
}
function drawGlassBall(ctx: CanvasRenderingContext2D, ball: Ball) {
	const { x, y, r, squash } = ball;
	ctx.save();
	ctx.translate(x, y + (squash < 1 ? r * (1 - squash) : 0));
	ctx.scale(1 / squash, squash);
	ctx.beginPath();
	ctx.arc(0, 0, r, 0, Math.PI * 2);
	ctx.clip();
	const body = ctx.createRadialGradient(-r * 0.22, -r * 0.3, r * 0.06, r * 0.08, r * 0.16, r);
	body.addColorStop(0, "rgba(245, 252, 255, 0.72)");
	body.addColorStop(0.28, "rgba(170, 214, 230, 0.32)");
	body.addColorStop(0.7, "rgba(90, 150, 175, 0.28)");
	body.addColorStop(1, "rgba(36, 78, 96, 0.5)");
	ctx.fillStyle = body;
	ctx.fillRect(-r - 1, -r - 1, r * 2 + 2, r * 2 + 2);
	const rim = ctx.createRadialGradient(0, 0, r * 0.72, 0, 0, r);
	rim.addColorStop(0, "rgba(255,255,255,0)");
	rim.addColorStop(0.65, "rgba(220, 240, 250, 0.08)");
	rim.addColorStop(1, "rgba(20, 50, 70, 0.42)");
	ctx.fillStyle = rim;
	ctx.beginPath();
	ctx.arc(0, 0, r, 0, Math.PI * 2);
	ctx.fill();
	const spec = ctx.createRadialGradient(-r * 0.34, -r * 0.42, 0, -r * 0.28, -r * 0.34, r * 0.48);
	spec.addColorStop(0, "rgba(255, 255, 255, 0.9)");
	spec.addColorStop(0.16, "rgba(255, 255, 255, 0.35)");
	spec.addColorStop(0.42, "rgba(180, 220, 240, 0.08)");
	spec.addColorStop(1, "rgba(255, 255, 255, 0)");
	ctx.fillStyle = spec;
	ctx.beginPath();
	ctx.arc(0, 0, r, 0, Math.PI * 2);
	ctx.fill();
	ctx.restore();
	ctx.save();
	ctx.strokeStyle = "rgba(210, 235, 245, 0.55)";
	ctx.lineWidth = Math.max(1.2, r * 0.06);
	ctx.beginPath();
	ctx.arc(x, y, r - 0.6, 0, Math.PI * 2);
	ctx.stroke();
	ctx.restore();
}

function drawPrisonBall(ctx: CanvasRenderingContext2D, ball: Ball, lit: boolean) {
	const { x, y, r, spin, squash } = ball;
	ctx.save();
	ctx.translate(x, y + (squash < 1 ? r * (1 - squash) : 0));
	ctx.scale(1 / squash, squash);
	ctx.beginPath();
	ctx.arc(0, 0, r, 0, Math.PI * 2);
	ctx.clip();

	ctx.save();
	ctx.rotate(spin);
	const stripes = 10;
	for (let i = 0; i < stripes; i++) {
		const t0 = (i / stripes) * Math.PI * 2 - Math.PI;
		const t1 = ((i + 1) / stripes) * Math.PI * 2 - Math.PI;
		ctx.beginPath();
		ctx.moveTo(0, 0);
		ctx.arc(0, 0, r + 1, t0, t1);
		ctx.closePath();
		ctx.fillStyle = i % 2 === 0 ? "#f2f2f0" : "#141618";
		ctx.fill();
	}
	ctx.strokeStyle = "rgba(0,0,0,0.35)";
	ctx.lineWidth = Math.max(1, r * 0.045);
	ctx.beginPath();
	ctx.arc(0, 0, r * 0.42, 0, Math.PI * 2);
	ctx.stroke();
	ctx.beginPath();
	ctx.moveTo(-r, 0);
	ctx.lineTo(r, 0);
	ctx.moveTo(0, -r);
	ctx.lineTo(0, r);
	ctx.stroke();
	ctx.restore();

	// Hannibal-style muzzle stays camera-facing
	const mw = r * 1.05;
	const mh = r * 0.78;
	const my = r * 0.06;
	ctx.fillStyle = "#5a4030";
	ctx.beginPath();
	ctx.moveTo(-mw * 0.48, my - mh * 0.2);
	ctx.lineTo(mw * 0.48, my - mh * 0.2);
	ctx.lineTo(mw * 0.42, my + mh * 0.48);
	ctx.quadraticCurveTo(0, my + mh * 0.62, -mw * 0.42, my + mh * 0.48);
	ctx.closePath();
	ctx.fill();
	ctx.strokeStyle = "#2a1c14";
	ctx.lineWidth = Math.max(1.2, r * 0.05);
	ctx.stroke();

	ctx.fillStyle = "#3d2a1e";
	ctx.fillRect(-mw * 0.34, my - mh * 0.08, mw * 0.68, mh * 0.42);
	ctx.strokeStyle = "#1c120c";
	ctx.strokeRect(-mw * 0.34, my - mh * 0.08, mw * 0.68, mh * 0.42);

	const bars = 5;
	for (let i = 0; i < bars; i++) {
		const bx = -mw * 0.28 + (i / (bars - 1)) * mw * 0.56;
		ctx.strokeStyle = "#c5ccd4";
		ctx.lineWidth = Math.max(1.4, r * 0.055);
		ctx.beginPath();
		ctx.moveTo(bx, my - mh * 0.02);
		ctx.lineTo(bx, my + mh * 0.3);
		ctx.stroke();
		ctx.strokeStyle = "rgba(255,255,255,0.35)";
		ctx.lineWidth = Math.max(0.6, r * 0.02);
		ctx.beginPath();
		ctx.moveTo(bx - r * 0.015, my);
		ctx.lineTo(bx - r * 0.015, my + mh * 0.26);
		ctx.stroke();
	}

	ctx.strokeStyle = "#6b4a36";
	ctx.lineWidth = Math.max(1.5, r * 0.06);
	ctx.beginPath();
	ctx.moveTo(-mw * 0.5, my - mh * 0.05);
	ctx.quadraticCurveTo(-r * 0.95, -r * 0.15, -r * 0.72, -r * 0.55);
	ctx.moveTo(mw * 0.5, my - mh * 0.05);
	ctx.quadraticCurveTo(r * 0.95, -r * 0.15, r * 0.72, -r * 0.55);
	ctx.stroke();

	for (const sx of [-mw * 0.4, mw * 0.4]) {
		ctx.fillStyle = "#9aa3ad";
		ctx.beginPath();
		ctx.arc(sx, my - mh * 0.12, r * 0.07, 0, Math.PI * 2);
		ctx.fill();
	}

	if (lit) {
		const shade = ctx.createRadialGradient(0, 0, r * 0.5, 0, 0, r);
		shade.addColorStop(0, "rgba(0,0,0,0)");
		shade.addColorStop(1, "rgba(0,0,0,0.38)");
		ctx.fillStyle = shade;
		ctx.beginPath();
		ctx.arc(0, 0, r, 0, Math.PI * 2);
		ctx.fill();
		const spec = ctx.createRadialGradient(-r * 0.3, -r * 0.4, 0, -r * 0.2, -r * 0.3, r * 0.5);
		spec.addColorStop(0, "rgba(255,255,255,0.28)");
		spec.addColorStop(1, "rgba(255,255,255,0)");
		ctx.fillStyle = spec;
		ctx.beginPath();
		ctx.arc(0, 0, r, 0, Math.PI * 2);
		ctx.fill();
	}
	ctx.restore();
}

function drawNinjaBall(
  ctx: CanvasRenderingContext2D,
  ball: Ball,
  lit: boolean,
  alpha = 1,
  tone: "purple" | "gray" = "purple",
) {
  const { x, y, r, spin, squash } = ball;
  const gray = tone === "gray";
  const texture = ballImage("ninja");
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.translate(x, y + (squash < 1 ? r * (1 - squash) : 0));
  ctx.scale(1 / squash, squash);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.clip();
  if (texture) {
    ctx.save();
    ctx.rotate(spin);
    if (gray) ctx.filter = "grayscale(1) contrast(0.88)";
    ctx.drawImage(texture, -r, -r, r * 2, r * 2);
    ctx.restore();
  } else {
    const skin = ctx.createRadialGradient(-r * 0.28, -r * 0.34, r * 0.08, r * 0.12, r * 0.18, r * 1.08);
    skin.addColorStop(0, gray ? "#d4d4d8" : "#c9b6ff");
    skin.addColorStop(0.4, gray ? "#9a9aa2" : "#7c4dff");
    skin.addColorStop(1, gray ? "#4a4a52" : "#3b1a9e");
    ctx.fillStyle = skin;
    ctx.fillRect(-r - 1, -r - 1, r * 2 + 2, r * 2 + 2);
  }
  if (lit) {
    const shade = ctx.createRadialGradient(0, 0, r * 0.48, 0, 0, r);
    shade.addColorStop(0, "rgba(0,0,0,0)");
    shade.addColorStop(1, gray ? "rgba(12,12,16,0.35)" : "rgba(20,8,50,0.3)");
    ctx.fillStyle = shade;
    ctx.fillRect(-r, -r, r * 2, r * 2);
    const spec = ctx.createRadialGradient(-r * 0.3, -r * 0.38, 0, -r * 0.2, -r * 0.28, r * 0.48);
    spec.addColorStop(0, "rgba(255,255,255,0.32)");
    spec.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = spec;
    ctx.fillRect(-r, -r, r * 2, r * 2);
  }
  ctx.restore();
}

function drawFrostVeil(ctx: CanvasRenderingContext2D, hoop: Hoop, world: World) {
	const g = boardGeom(hoop, world);
	const a = Math.min(0.42, 0.18 + hoop.frost * 0.07);
	ctx.save();
	ctx.fillStyle = `rgba(120, 190, 255, ${a})`;
	ctx.fillRect(g.visX - 1, g.visY - 2, g.visW + 2, g.padY + g.padH - g.visY + 6);
	const glow = ctx.createRadialGradient(hoop.x, hoop.y, hoop.inner * 0.2, hoop.x, hoop.y, hoop.inner * 2.2);
	glow.addColorStop(0, `rgba(180, 220, 255, ${a * 0.55})`);
	glow.addColorStop(1, "rgba(120, 190, 255, 0)");
	ctx.fillStyle = glow;
	ctx.beginPath();
	ctx.arc(hoop.x, hoop.y, hoop.inner * 2.2, 0, Math.PI * 2);
	ctx.fill();
	ctx.restore();
}

function drawIceBall(ctx: CanvasRenderingContext2D, ball: Ball, lit: boolean) {
	const { x, y, r, spin, squash } = ball;
	ctx.save();
	ctx.translate(x, y + (squash < 1 ? r * (1 - squash) : 0));
	ctx.scale(1 / squash, squash);
	ctx.beginPath();
	ctx.arc(0, 0, r, 0, Math.PI * 2);
	ctx.clip();
	ctx.save();
	ctx.rotate(spin);
	const texture = ballImage("frost");
	if (texture) {
		ctx.drawImage(texture, -r, -r, r * 2, r * 2);
	} else {
		const skin = ctx.createRadialGradient(-r * 0.28, -r * 0.34, r * 0.08, r * 0.12, r * 0.18, r * 1.08);
		skin.addColorStop(0, "#e8f6ff");
		skin.addColorStop(0.4, "#7ec8ff");
		skin.addColorStop(1, "#2a6a9e");
		ctx.fillStyle = skin;
		ctx.fillRect(-r - 1, -r - 1, r * 2 + 2, r * 2 + 2);
		ctx.strokeStyle = "rgba(20, 50, 80, 0.45)";
		ctx.lineWidth = Math.max(1.2, r * 0.06);
		ctx.beginPath();
		ctx.arc(0, 0, r * 0.42, 0, Math.PI * 2);
		ctx.stroke();
		ctx.beginPath();
		ctx.moveTo(-r, 0);
		ctx.lineTo(r, 0);
		ctx.moveTo(0, -r);
		ctx.lineTo(0, r);
		ctx.stroke();
	}
	ctx.restore();
	if (lit) {
		const shade = ctx.createRadialGradient(0, 0, r * 0.48, 0, 0, r);
		shade.addColorStop(0, "rgba(0,0,0,0)");
		shade.addColorStop(1, "rgba(10, 40, 70, 0.38)");
		ctx.fillStyle = shade;
		ctx.beginPath();
		ctx.arc(0, 0, r, 0, Math.PI * 2);
		ctx.fill();
		const spec = ctx.createRadialGradient(-r * 0.3, -r * 0.38, 0, -r * 0.2, -r * 0.28, r * 0.48);
		spec.addColorStop(0, "rgba(255,255,255,0.55)");
		spec.addColorStop(1, "rgba(255,255,255,0)");
		ctx.fillStyle = spec;
		ctx.beginPath();
		ctx.arc(0, 0, r, 0, Math.PI * 2);
		ctx.fill();
	}
	ctx.restore();
}

function drawChampBall(ctx: CanvasRenderingContext2D, ball: Ball, lit: boolean) {
	const { x, y, r, spin, squash } = ball;
	ctx.save();
	ctx.translate(x, y + (squash < 1 ? r * (1 - squash) : 0));
	ctx.scale(1 / squash, squash);
	ctx.beginPath();
	ctx.arc(0, 0, r, 0, Math.PI * 2);
	ctx.clip();
	ctx.save();
	ctx.rotate(spin);
	const texture = ballImage("champ");
	if (texture) {
		ctx.drawImage(texture, -r, -r, r * 2, r * 2);
	} else {
		// Keep the old procedural look only while the supplied texture is loading.
		ctx.fillStyle = "#c62828";
		ctx.fillRect(-r - 1, -r - 1, r + 1, r * 2 + 2);
		ctx.fillStyle = "#1565c0";
		ctx.fillRect(0, -r - 1, r + 1, r * 2 + 2);
		const seam = ctx.createRadialGradient(-r * 0.2, -r * 0.28, r * 0.1, 0, 0, r * 1.05);
		seam.addColorStop(0, "rgba(255,255,255,0.22)");
		seam.addColorStop(0.55, "rgba(0,0,0,0)");
		seam.addColorStop(1, "rgba(0,0,0,0.28)");
		ctx.fillStyle = seam;
		ctx.fillRect(-r - 1, -r - 1, r * 2 + 2, r * 2 + 2);
		ctx.strokeStyle = "rgba(255, 236, 180, 0.85)";
		ctx.lineWidth = Math.max(1.4, r * 0.07);
		ctx.beginPath();
		ctx.moveTo(0, -r);
		ctx.lineTo(0, r);
		ctx.stroke();
		ctx.beginPath();
		ctx.arc(0, 0, r * 0.55, -Math.PI * 0.55, Math.PI * 0.55);
		ctx.stroke();
		ctx.beginPath();
		ctx.arc(0, 0, r * 0.55, Math.PI * 0.45, Math.PI * 1.55);
		ctx.stroke();
	}
	ctx.restore();
	if (lit) {
		const shade = ctx.createRadialGradient(0, 0, r * 0.5, 0, 0, r);
		shade.addColorStop(0, "rgba(0,0,0,0)");
		shade.addColorStop(1, "rgba(8, 12, 28, 0.42)");
		ctx.fillStyle = shade;
		ctx.beginPath();
		ctx.arc(0, 0, r, 0, Math.PI * 2);
		ctx.fill();
		const spec = ctx.createRadialGradient(-r * 0.32, -r * 0.4, 0, -r * 0.22, -r * 0.3, r * 0.5);
		spec.addColorStop(0, "rgba(255,255,255,0.55)");
		spec.addColorStop(1, "rgba(255,255,255,0)");
		ctx.fillStyle = spec;
		ctx.beginPath();
		ctx.arc(0, 0, r, 0, Math.PI * 2);
		ctx.fill();
	}
	ctx.restore();
}

function drawAntiBall(ctx: CanvasRenderingContext2D, ball: Ball, lit: boolean, time = 0) {
	const { x, y, r, spin, squash } = ball;
	ctx.save();
	ctx.translate(x, y + (squash < 1 ? r * (1 - squash) : 0));
	ctx.scale(1 / squash, squash);
	ctx.beginPath();
	ctx.arc(0, 0, r, 0, Math.PI * 2);
	ctx.clip();
	ctx.save();
	ctx.rotate(spin);
	const texture = ballImage("anti2");
	if (texture) {
		ctx.drawImage(texture, -r, -r, r * 2, r * 2);
		ctx.restore();
	} else {
	// Keep the old procedural look only while the supplied texture is loading.
	const skin = ctx.createRadialGradient(-r * 0.25, -r * 0.3, r * 0.06, r * 0.1, r * 0.15, r * 1.1);
	skin.addColorStop(0, "#b8f0ff");
	skin.addColorStop(0.35, "#5a7dff");
	skin.addColorStop(0.7, "#2a1a6e");
	skin.addColorStop(1, "#0a0618");
	ctx.fillStyle = skin;
	ctx.fillRect(-r - 1, -r - 1, r * 2 + 2, r * 2 + 2);
	ctx.strokeStyle = "rgba(180, 255, 255, 0.55)";
	ctx.lineWidth = Math.max(1.2, r * 0.06);
	ctx.beginPath();
	ctx.arc(0, 0, r * 0.45, 0, Math.PI * 2);
	ctx.stroke();
	ctx.beginPath();
	ctx.ellipse(0, 0, r * 0.72, r * 0.28, time * 0.9, 0, Math.PI * 2);
	ctx.stroke();
	ctx.restore();
	}
	if (lit) {
		const shade = ctx.createRadialGradient(0, 0, r * 0.4, 0, 0, r);
		shade.addColorStop(0, "rgba(0,0,0,0)");
		shade.addColorStop(1, "rgba(4, 2, 20, 0.5)");
		ctx.fillStyle = shade;
		ctx.beginPath();
		ctx.arc(0, 0, r, 0, Math.PI * 2);
		ctx.fill();
		const spec = ctx.createRadialGradient(-r * 0.3, -r * 0.38, 0, -r * 0.2, -r * 0.28, r * 0.45);
		spec.addColorStop(0, "rgba(220, 255, 255, 0.55)");
		spec.addColorStop(1, "rgba(255,255,255,0)");
		ctx.fillStyle = spec;
		ctx.beginPath();
		ctx.arc(0, 0, r, 0, Math.PI * 2);
		ctx.fill();
	}
	ctx.restore();
}

function drawAntiMatter(
	ctx: CanvasRenderingContext2D,
	m: { x: number; y: number; r: number; pct: number },
	time: number,
) {
	const { x, y, r, pct } = m;
	ctx.save();
	const pulse = 1 + Math.sin(time * 5.5) * 0.08;
	const rr = r * pulse;
	const glow = ctx.createRadialGradient(x, y, rr * 0.15, x, y, rr * 1.8);
	glow.addColorStop(0, "rgba(200, 120, 255, 0.55)");
	glow.addColorStop(0.5, "rgba(80, 40, 160, 0.28)");
	glow.addColorStop(1, "rgba(0,0,0,0)");
	ctx.fillStyle = glow;
	ctx.beginPath();
	ctx.arc(x, y, rr * 1.8, 0, Math.PI * 2);
	ctx.fill();
	const core = ctx.createRadialGradient(x - rr * 0.2, y - rr * 0.25, 0, x, y, rr);
	core.addColorStop(0, "#f0e6ff");
	core.addColorStop(0.45, "#a56bff");
	core.addColorStop(1, "#2a1058");
	ctx.fillStyle = core;
	ctx.beginPath();
	ctx.arc(x, y, rr, 0, Math.PI * 2);
	ctx.fill();
	ctx.fillStyle = "rgba(255,255,255,0.92)";
	ctx.font = `800 ${Math.max(11, Math.floor(rr * 0.85))}px 'Noto Sans SC', sans-serif`;
	ctx.textAlign = "center";
	ctx.textBaseline = "middle";
	ctx.fillText(`${pct}%`, x, y + 0.5);
	ctx.restore();
}

function drawMazePit(ctx: CanvasRenderingContext2D, pit: { x: number; y: number; r: number }) {
	// A trap is deliberately plain: a hard-edged, opaque hole in the court.
	ctx.save();
	ctx.fillStyle = "#000";
	ctx.beginPath();
	ctx.arc(pit.x, pit.y, pit.r, 0, Math.PI * 2);
	ctx.fill();
	ctx.restore();
}

function drawYellowBall(ctx: CanvasRenderingContext2D, ball: Ball, lit: boolean) {
	const { x, y, r, spin, squash } = ball;
	ctx.save();
	ctx.translate(x, y + (squash < 1 ? r * (1 - squash) : 0));
	ctx.scale(1 / squash, squash);
	const texture = ballImage("rubber");
	if (texture) {
		ctx.save();
		ctx.beginPath();
		ctx.arc(0, 0, r, 0, Math.PI * 2);
		ctx.clip();
		ctx.rotate(spin);
		ctx.drawImage(texture, -r, -r, r * 2, r * 2);
		ctx.restore();
		if (lit) {
			const shade = ctx.createRadialGradient(0, 0, r * 0.45, 0, 0, r);
			shade.addColorStop(0, "rgba(0,0,0,0)");
			shade.addColorStop(1, "rgba(120,70,0,0.28)");
			ctx.fillStyle = shade;
			ctx.beginPath();
			ctx.arc(0, 0, r, 0, Math.PI * 2);
			ctx.fill();
			const spec = ctx.createRadialGradient(-r * 0.32, -r * 0.38, 0, -r * 0.22, -r * 0.28, r * 0.5);
			spec.addColorStop(0, "rgba(255,255,255,0.55)");
			spec.addColorStop(0.35, "rgba(255,255,220,0.12)");
			spec.addColorStop(1, "rgba(255,255,255,0)");
			ctx.fillStyle = spec;
			ctx.beginPath();
			ctx.arc(0, 0, r, 0, Math.PI * 2);
			ctx.fill();
		}
		ctx.restore();
		return;
	}
	// Keep the old procedural look only while the supplied texture is loading.
	const skin = ctx.createRadialGradient(-r * 0.28, -r * 0.32, r * 0.06, r * 0.1, r * 0.15, r * 1.05);
	skin.addColorStop(0, "#ffe566");
	skin.addColorStop(0.45, "#ffd000");
	skin.addColorStop(1, "#e6a800");
	ctx.fillStyle = skin;
	ctx.beginPath();
	ctx.arc(0, 0, r, 0, Math.PI * 2);
	ctx.fill();
	if (lit) {
		const shade = ctx.createRadialGradient(0, 0, r * 0.45, 0, 0, r);
		shade.addColorStop(0, "rgba(0,0,0,0)");
		shade.addColorStop(1, "rgba(120,70,0,0.28)");
		ctx.fillStyle = shade;
		ctx.beginPath();
		ctx.arc(0, 0, r, 0, Math.PI * 2);
		ctx.fill();
		const spec = ctx.createRadialGradient(-r * 0.32, -r * 0.38, 0, -r * 0.22, -r * 0.28, r * 0.5);
		spec.addColorStop(0, "rgba(255,255,255,0.55)");
		spec.addColorStop(0.35, "rgba(255,255,220,0.12)");
		spec.addColorStop(1, "rgba(255,255,255,0)");
		ctx.fillStyle = spec;
		ctx.beginPath();
		ctx.arc(0, 0, r, 0, Math.PI * 2);
		ctx.fill();
	}
	ctx.restore();
}


function drawTimeRewindControl(ctx: CanvasRenderingContext2D, world: World, energy: number, active: boolean, disabled: boolean) {
  const r = Math.max(31, Math.min(46, world.w * 0.09));
  const x = world.w * 0.5;
  const y = world.floorY + (world.h - world.floorY) * 0.54;
  const pct = Math.max(0, Math.min(1, energy / 100));
  const button = timeControlImage("button");
  const circle = timeControlImage("circle");
  // Keeping both supplied layers independent lets the ring be cropped as charge.
  const scale = active ? 1.1 : 1;
  const d = r * 2 * scale;
  ctx.save();
  ctx.globalAlpha = disabled ? 0.38 : 1;
  if (button) ctx.drawImage(button, x - d / 2, y - d / 2, d, d);
  if (circle && pct > 0.002) {
    // Start at 12 o'clock and reveal the authored ring clockwise as energy increases.
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.arc(x, y, r * scale + 2, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * pct, false);
    ctx.closePath();
    ctx.clip();
    ctx.drawImage(circle, x - d / 2, y - d / 2, d, d);
    ctx.restore();
  }
  ctx.restore();
}


function drawRewindScreenFx(ctx: CanvasRenderingContext2D, world: World, time: number) {
  ctx.save();
  // Saturation blend removes color while preserving the game artwork's luminance.
  ctx.globalCompositeOperation = "saturation";
  ctx.fillStyle = "#808080";
  ctx.fillRect(0, 0, world.w, world.h);
  ctx.globalCompositeOperation = "source-over";
  ctx.fillStyle = "rgba(10, 12, 15, 0.16)";
  ctx.fillRect(0, 0, world.w, world.h);
  // CRT scanlines and shifting horizontal noise make the rewind read as recorded footage.
  ctx.fillStyle = "rgba(0, 0, 0, 0.17)";
  for (let y = 0; y < world.h; y += 4) ctx.fillRect(0, y, world.w, 1);
  for (let y = 0; y < world.h; y += 18) {
    const shift = Math.sin(y * 0.13 + time * 38) * Math.max(5, world.w * 0.018);
    ctx.fillStyle = "rgba(220, 230, 240, 0.045)";
    ctx.fillRect(Math.max(0, shift), y, world.w, 2);
  }
  ctx.restore();
}

function boltFillColor(pct: number) {
	if (pct >= 70) return "#2ee66a";
	if (pct >= 35) return "#f5d000";
	return "#e53935";
}

function drawBoltBattery(ctx: CanvasRenderingContext2D, world: World, charge: number) {
	const pct = Math.max(0, Math.min(100, charge));
	const g = hudGeom(world);
	const x = Math.max(12, Math.floor(world.w * 0.035));
	const y = g.scoreY + 6;
	const bw = Math.max(78, Math.floor(world.w * 0.22));
	const bh = Math.max(22, Math.floor(world.h * 0.028));
	const r = Math.max(5, bh * 0.35);
	const tip = Math.max(5, Math.floor(bh * 0.34));
	ctx.save();
	// Battery body fill by level
	const fillW = Math.max(0, (bw - 4) * (pct / 100));
	ctx.beginPath();
	ctx.roundRect(x, y, bw, bh, r);
	ctx.clip();
	ctx.fillStyle = "rgba(12,14,18,0.45)";
	ctx.fillRect(x, y, bw, bh);
	ctx.fillStyle = boltFillColor(pct);
	ctx.fillRect(x + 2, y + 2, fillW, bh - 4);
	ctx.restore();

	ctx.save();
	ctx.strokeStyle = "#ffffff";
	ctx.lineWidth = Math.max(2, bh * 0.12);
	ctx.beginPath();
	ctx.roundRect(x, y, bw, bh, r);
	ctx.stroke();
	// Positive tip
	ctx.fillStyle = "#ffffff";
	ctx.beginPath();
	ctx.roundRect(x + bw + 1, y + bh * 0.28, tip, bh * 0.44, Math.max(2, tip * 0.35));
	ctx.fill();
	// Centered white %
	ctx.textAlign = "center";
	ctx.textBaseline = "middle";
	ctx.font = `800 ${Math.max(12, Math.floor(bh * 0.72))}px 'Noto Sans SC', Impact, sans-serif`;
	ctx.lineWidth = Math.max(3, bh * 0.14);
	ctx.strokeStyle = "rgba(18,22,30,0.55)";
	ctx.fillStyle = "#ffffff";
	const label = `${Math.floor(pct)}%`;
	ctx.strokeText(label, x + bw * 0.5, y + bh * 0.52);
	ctx.fillText(label, x + bw * 0.5, y + bh * 0.52);
	ctx.restore();
}

function drawBoltTrail(ctx: CanvasRenderingContext2D, pts: { x: number; y: number }[], time: number) {
	if (pts.length < 2) return;
	ctx.save();
	ctx.lineCap = "round";
	ctx.lineJoin = "round";
	ctx.strokeStyle = "rgba(180, 230, 255, 0.35)";
	ctx.lineWidth = 10;
	ctx.beginPath();
	ctx.moveTo(pts[0]!.x, pts[0]!.y);
	for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i]!.x, pts[i]!.y);
	ctx.stroke();
	ctx.strokeStyle = `rgba(255, 255, 120, ${0.75 + 0.2 * Math.sin(time * 40)})`;
	ctx.lineWidth = 3.2;
	ctx.beginPath();
	ctx.moveTo(pts[0]!.x, pts[0]!.y);
	for (let i = 1; i < pts.length; i++) {
		const p = pts[i]!;
		const wobble = (i % 2 === 0 ? 1 : -1) * (4 + (i % 3));
		ctx.lineTo(p.x + wobble, p.y);
	}
	ctx.stroke();
	ctx.strokeStyle = "#ffffff";
	ctx.lineWidth = 1.2;
	ctx.stroke();
	ctx.restore();
}

function drawBoltWhitePulse(ctx: CanvasRenderingContext2D, ball: Ball, time: number) {
  const thunder = boltThunder();
  if (!thunder) return;
  const pulse = 0.56 + 0.44 * Math.sin(time * 8.8);
  const { r, squash, spin } = ball;
  ctx.save();
  ctx.translate(ball.x, ball.y + (squash < 1 ? r * (1 - squash) : 0));
  ctx.scale(1 / squash, squash);
  // The supplied art is an internal lightning area, not a full-ball white wash.
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.globalCompositeOperation = "screen";
  // Full breathing cycle: completely dark at the trough, then a sharp charged glow.
  const breath = Math.pow(0.5 + 0.5 * Math.sin(time * 4.4 - Math.PI / 2), 1.65);
  ctx.globalAlpha = breath;
  ctx.shadowColor = `rgba(210, 250, 255, ${breath})`;
  ctx.shadowBlur = r * (0.1 + breath * 0.55);
  ctx.rotate(spin);
  ctx.drawImage(thunder, -r, -r, r * 2, r * 2);
  ctx.globalAlpha = breath * (0.7 + pulse * 0.3);
  ctx.drawImage(thunder, -r, -r, r * 2, r * 2);
  ctx.restore();
}
function drawBoltBall(ctx: CanvasRenderingContext2D, ball: Ball, lit: boolean, _time: number) {
  const { x, y, r, spin, squash } = ball;
  ctx.save();
  ctx.translate(x, y + (squash < 1 ? r * (1 - squash) : 0));
  ctx.scale(1 / squash, squash);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.clip();
  const texture = ballImage("bolt");
  if (texture) {
    ctx.save();
    ctx.rotate(spin);
    ctx.drawImage(texture, -r, -r, r * 2, r * 2);
    ctx.restore();
    // Keep the source artwork spherical instead of looking like a flat sticker.
    if (lit) {
      const shade = ctx.createRadialGradient(r * 0.12, r * 0.1, r * 0.25, 0, 0, r);
      shade.addColorStop(0, "rgba(0,0,0,0)");
      shade.addColorStop(0.7, "rgba(9,18,54,0.05)");
      shade.addColorStop(1, "rgba(3,8,28,0.3)");
      ctx.fillStyle = shade;
      ctx.fillRect(-r, -r, r * 2, r * 2);
      const shine = ctx.createRadialGradient(-r * 0.32, -r * 0.42, 0, -r * 0.22, -r * 0.3, r * 0.55);
      shine.addColorStop(0, "rgba(255,255,255,0.34)");
      shine.addColorStop(0.35, "rgba(190,230,255,0.08)");
      shine.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = shine;
      ctx.fillRect(-r, -r, r * 2, r * 2);
    }
  } else {
    // Keep the old procedural look only while the supplied texture is loading.
    const skin = ctx.createRadialGradient(-r * 0.28, -r * 0.32, r * 0.06, r * 0.1, r * 0.15, r * 1.05);
    skin.addColorStop(0, "#fff7a8");
    skin.addColorStop(0.4, "#ffe14a");
    skin.addColorStop(0.75, "#5ad0ff");
    skin.addColorStop(1, "#2a6dff");
    ctx.fillStyle = skin;
    ctx.fillRect(-r, -r, r * 2, r * 2);
  }
  ctx.restore();
}

/** Draw the active ball kit at an arbitrary point (cinematics / overlays). */
export function paintBallSprite(
	ctx: CanvasRenderingContext2D,
	x: number,
	y: number,
	r: number,
	spin: number,
	ballId: BallId,
	time = 0,
) {
	drawBall(
		ctx,
		{
			x,
			y,
			r,
			vx: 0,
			vy: 0,
			spin,
			omega: 0,
			squash: 1,
			scored: false,
			hitRim: false,
			hitBoard: false,
		},
		0,
		{ w: 1, h: 1, ox: 0, oy: 0, cssW: 1, cssH: 1, floorY: 1, ballR: r, hoopInner: r, tube: 1 },
		time,
		true,
		ballId,
	);
}

function drawRainBall(ctx: CanvasRenderingContext2D, ball: Ball, lit: boolean) {
	const { x, y, r, spin, squash } = ball;
	ctx.save();
	ctx.translate(x, y + (squash < 1 ? r * (1 - squash) : 0));
	ctx.scale(1 / squash, squash);
	const texture = ballImage("rain");
	if (texture) {
		ctx.save();
		ctx.beginPath();
		ctx.arc(0, 0, r, 0, Math.PI * 2);
		ctx.clip();
		ctx.rotate(spin);
		ctx.drawImage(texture, -r, -r, r * 2, r * 2);
		ctx.restore();
	} else {
	// Keep the old procedural look only while the supplied texture is loading.
	const skin = ctx.createRadialGradient(-r * 0.28, -r * 0.34, r * 0.08, 0, 0, r * 1.05);
	skin.addColorStop(0, "#f2fff6");
	skin.addColorStop(0.35, "#8dffb8");
	skin.addColorStop(0.75, "#3dff88");
	skin.addColorStop(1, "#18c060");
	ctx.fillStyle = skin;
	ctx.beginPath();
	ctx.arc(0, 0, r, 0, Math.PI * 2);
	ctx.fill();
	ctx.save();
	ctx.rotate(spin);
	ctx.strokeStyle = "rgba(255,255,255,0.55)";
	ctx.lineWidth = Math.max(1.4, r * 0.08);
	ctx.beginPath();
	ctx.arc(0, 0, r * 0.72, -0.4, 2.4);
	ctx.stroke();
	ctx.restore();
	}
	// The old broad white glare would wash out the supplied binary texture; keep it only for the loading fallback.
	if (lit && !texture) {
		const highlight = ctx.createRadialGradient(-r * 0.3, -r * 0.35, 0, 0, 0, r);
		highlight.addColorStop(0, "rgba(255,255,255,0.85)");
		highlight.addColorStop(1, "rgba(0,0,0,0)");
		ctx.fillStyle = highlight;
		ctx.beginPath();
		ctx.arc(0, 0, r, 0, Math.PI * 2);
		ctx.fill();
	}
	ctx.restore();
}


function drawMazeBall(ctx: CanvasRenderingContext2D, ball: Ball, lit: boolean) {
	const { x, y, r, spin, squash } = ball;
	ctx.save();
	ctx.translate(x, y + (squash < 1 ? r * (1 - squash) : 0));
	ctx.scale(1 / squash, squash);
	const skin = ctx.createRadialGradient(-r * 0.34, -r * 0.42, r * 0.06, r * 0.08, r * 0.14, r * 1.08);
	skin.addColorStop(0, "#ffffff");
	skin.addColorStop(0.22, "#dce5ea");
	skin.addColorStop(0.52, "#84949e");
	skin.addColorStop(0.78, "#38464f");
	skin.addColorStop(1, "#12191f");
	ctx.fillStyle = skin;
	ctx.beginPath();
	ctx.arc(0, 0, r, 0, Math.PI * 2);
	ctx.fill();
	ctx.save();
	ctx.rotate(spin);
	ctx.strokeStyle = "rgba(238,248,255,0.72)";
	ctx.lineWidth = Math.max(1.2, r * 0.055);
	ctx.beginPath();
	ctx.arc(0, 0, r * 0.7, -0.55, 2.55);
	ctx.stroke();
	ctx.beginPath();
	ctx.moveTo(-r * 0.84, 0);
	ctx.quadraticCurveTo(0, r * 0.22, r * 0.84, 0);
	ctx.stroke();
	ctx.restore();
	if (lit) {
		const shine = ctx.createRadialGradient(-r * 0.34, -r * 0.42, 0, -r * 0.16, -r * 0.2, r * 0.7);
		shine.addColorStop(0, "rgba(255,255,255,0.88)");
		shine.addColorStop(0.24, "rgba(255,255,255,0.3)");
		shine.addColorStop(1, "rgba(255,255,255,0)");
		ctx.fillStyle = shine;
		ctx.beginPath();
		ctx.arc(0, 0, r, 0, Math.PI * 2);
		ctx.fill();
	}
	ctx.restore();
}

function drawBall(ctx: CanvasRenderingContext2D, ball: Ball, combo: number, _world: World, time = 0, lit = true, ballId: BallId = DEFAULT_BALL) {
	ctx.save();
	if ((ball.sootLeft ?? 0) > 0) ctx.filter = sootFilter(ball.sootLeft);
	drawBallBody(ctx, ball, combo, _world, time, lit, ballId);
	ctx.restore();
}
function drawBallBody(ctx: CanvasRenderingContext2D, ball: Ball, combo: number, _world: World, time = 0, lit = true, ballId: BallId = DEFAULT_BALL) {
  if (ball.trafficSafe && Math.floor(time * 10) % 2 === 0) {
    ctx.save();
    ctx.translate(ball.x, ball.y + (ball.squash < 1 ? ball.r * (1 - ball.squash) : 0));
    ctx.scale(1 / ball.squash, ball.squash);
    ctx.fillStyle = "#ffffff";
    ctx.beginPath(); ctx.arc(0, 0, ball.r, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    return;
  }
	if (ballId === "maze") {
		if (!ball.trafficSafe && ball.blink && Math.floor(time * 12) % 2 === 0) return;
		drawMazeBall(ctx, ball, lit);
		return;
	}
	if (ballId === "quantum") {
		drawQuantumBall(ctx, ball, lit, time);
		return;
	}
	if (ballId === "prison") {
		drawPrisonBall(ctx, ball, lit);
		return;
	}
	if (ballId === "ninja") {
		drawNinjaBall(ctx, ball, lit, 1);
		return;
	}
	if (ballId === "rubber") {
		drawYellowBall(ctx, ball, lit);
		return;
	}
	if (ballId === "frost") {
		drawIceBall(ctx, ball, lit);
		return;
	}
	if (ballId === "bolt") {
		drawBoltBall(ctx, ball, lit, time);
		return;
	}
	if (ballId === "champ") {
		drawChampBall(ctx, ball, lit);
		return;
	}
	if (ballId === "anti" || ballId === "anti2") {
		drawAntiBall(ctx, ball, lit, time);
		return;
	}
	if (neonGreenCourt || ballId === "rain") {
		drawRainBall(ctx, ball, lit);
		return;
	}
	if (ballId === "glass") {
		const img = ballImage("glass");
		if (!img) {
			drawGlassBall(ctx, ball);
			return;
		}
		const { x, y, r, spin, squash } = ball;
		ctx.save();
		ctx.translate(x, y + (squash < 1 ? r * (1 - squash) : 0));
		ctx.scale(1 / squash, squash);
		ctx.beginPath();
		ctx.arc(0, 0, r, 0, Math.PI * 2);
		ctx.clip();
		ctx.rotate(spin);
		ctx.drawImage(img, -r, -r, r * 2, r * 2);
		ctx.restore();
		return;
	}
	const { x, y, r, spin, squash } = ball;
	const stage = fireStage(combo);
	if (lit && stage === 3) {
		const glowR = r * 1.7;
		const glow = ctx.createRadialGradient(x, y, r * .2, x, y, glowR);
		glow.addColorStop(0, "rgba(255,170,40,0.22)");
		glow.addColorStop(1, "rgba(255,80,0,0)");
		ctx.fillStyle = glow;
		ctx.beginPath();
		ctx.arc(x, y, glowR, 0, Math.PI * 2);
		ctx.fill();
		drawSparks(ctx, x, y, r, time);
	}
	ctx.save();
	ctx.translate(x, y + (squash < 1 ? r * (1 - squash) : 0));
	ctx.scale(1 / squash, squash);
	ctx.beginPath();
	ctx.arc(0, 0, r, 0, Math.PI * 2);
	ctx.clip();
	const ballImg = ballImage(ballId);
	if (ballImg) {
		ctx.save();
		ctx.rotate(spin);
		ctx.drawImage(ballImg, -r, -r, r * 2, r * 2);
		ctx.restore();
	} else {
		const skin = ctx.createRadialGradient(-r * .32, -r * .4, r * .08, r * .1, r * .2, r * 1.15);
		skin.addColorStop(0, "#d4783a");
		skin.addColorStop(.45, "#b4541c");
		skin.addColorStop(1, "#6a2a0c");
		ctx.fillStyle = skin;
		ctx.fillRect(-r - 1, -r - 1, r * 2 + 2, r * 2 + 2);
	}
	if (stage >= 4) {
		ctx.fillStyle = "rgba(10, 6, 4, 0.58)";
		ctx.fillRect(-r - 1, -r - 1, r * 2 + 2, r * 2 + 2);
	}
	if (lit) {
		const form = ctx.createRadialGradient(r * .22, r * .38, r * .05, r * .1, r * .22, r * 1.05);
		form.addColorStop(0, ballImg ? "rgba(40, 12, 4, 0.16)" : "rgba(40, 12, 4, 0.38)");
		form.addColorStop(.55, "rgba(40, 12, 4, 0.05)");
		form.addColorStop(1, "rgba(40, 12, 4, 0)");
		ctx.fillStyle = form;
		ctx.fillRect(-r - 1, -r - 1, r * 2 + 2, r * 2 + 2);
		const shade = ctx.createRadialGradient(0, 0, r * .62, 0, 0, r);
		shade.addColorStop(0, "rgba(0,0,0,0)");
		shade.addColorStop(.72, "rgba(50, 18, 6, 0.03)");
		shade.addColorStop(1, ballImg ? "rgba(28, 10, 4, 0.28)" : "rgba(28, 10, 4, 0.5)");
		ctx.fillStyle = shade;
		ctx.beginPath();
		ctx.arc(0, 0, r, 0, Math.PI * 2);
		ctx.fill();
		const spec = ctx.createRadialGradient(-r * .34, -r * .44, 0, -r * .28, -r * .36, r * .52);
		spec.addColorStop(0, ballImg ? "rgba(255, 255, 255, 0.32)" : "rgba(255, 255, 255, 0.62)");
		spec.addColorStop(.18, "rgba(255, 236, 210, 0.16)");
		spec.addColorStop(.45, "rgba(255, 200, 140, 0.04)");
		spec.addColorStop(1, "rgba(255, 180, 100, 0)");
		ctx.fillStyle = spec;
		ctx.beginPath();
		ctx.arc(0, 0, r, 0, Math.PI * 2);
		ctx.fill();
	}
	ctx.restore();
	if (lit && stage === 3) {
		ctx.save();
		ctx.strokeStyle = "rgba(255, 210, 80, 0.95)";
		ctx.lineWidth = 3.1;
		ctx.shadowColor = "rgba(255, 150, 30, 0.95)";
		ctx.shadowBlur = 16;
		ctx.beginPath();
		ctx.arc(x, y, r + 1.4, 0, Math.PI * 2);
		ctx.stroke();
		ctx.restore();
	} else if (lit && stage >= 4) {
		ctx.save();
		ctx.strokeStyle = "rgba(255, 255, 255, 0.95)";
		ctx.lineWidth = 2.8;
		ctx.shadowColor = "rgba(255, 255, 255, 0.8)";
		ctx.shadowBlur = 11;
		ctx.beginPath();
		ctx.arc(x, y, r + 1.5, 0, Math.PI * 2);
		ctx.stroke();
		ctx.restore();
	}
}
function clipTrail(pts: TrailPt[], maxLen: number) {
	if (pts.length < 2) return pts;
	const out = [pts[pts.length - 1]];
	let acc = 0;
	for (let i = pts.length - 2; i >= 0; i--) {
		const a = out[0];
		const b = pts[i];
		const d = Math.hypot(a.x - b.x, a.y - b.y);
		if (acc + d >= maxLen) {
			const t = Math.max(0, (maxLen - acc) / (d || 1));
			out.unshift({
				x: a.x + (b.x - a.x) * t,
				y: a.y + (b.y - a.y) * t
			});
			break;
		}
		acc += d;
		out.unshift(b);
	}
	return out;
}
function hash01(i: number, k: number) {
	const n = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
	return n - Math.floor(n);
}
function catmull(p0: TrailPt, p1: TrailPt, p2: TrailPt, p3: TrailPt, t: number) {
	const t2 = t * t;
	const t3 = t2 * t;
	return {
		x: .5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
		y: .5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3)
	};
}
function igniteRgb(u: number): [number, number, number] {
	const stops: [number, [number, number, number]][] = [
		[0, [
			16,
			14,
			12
		]],
		[.22, [
			150,
			28,
			12
		]],
		[.48, [
			255,
			48,
			16
		]],
		[.72, [
			255,
			210,
			60
		]],
		[1, [
			255,
			252,
			240
		]]
	];
	for (let i = 0; i < stops.length - 1; i++) {
		const a = stops[i];
		const b = stops[i + 1];
		if (u >= a[0] && u <= b[0]) {
			const t = (u - a[0]) / (b[0] - a[0] || 1);
			return [
				a[1][0] + (b[1][0] - a[1][0]) * t,
				a[1][1] + (b[1][1] - a[1][1]) * t,
				a[1][2] + (b[1][2] - a[1][2]) * t
			];
		}
	}
	return stops[stops.length - 1]![1];
}
function blazeRgb(u: number): [number, number, number] {
	const stops: [number, [number, number, number]][] = [
		[0, [
			220,
			28,
			14
		]],
		[.3, [
			255,
			86,
			22
		]],
		[.55, [
			255,
			196,
			64
		]],
		[.8, [
			255,
			244,
			196
		]],
		[1, [
			255,
			255,
			252
		]]
	];
	for (let i = 0; i < stops.length - 1; i++) {
		const a = stops[i];
		const b = stops[i + 1];
		if (u >= a[0] && u <= b[0]) {
			const t = (u - a[0]) / (b[0] - a[0] || 1);
			return [
				a[1][0] + (b[1][0] - a[1][0]) * t,
				a[1][1] + (b[1][1] - a[1][1]) * t,
				a[1][2] + (b[1][2] - a[1][2]) * t
			];
		}
	}
	return stops[stops.length - 1]![1];
}
function wispColor(stage: number, u: number): [number, number, number] {
	if (stage <= 1) return [
		236,
		232,
		224
	];
	if (stage === 2) return [
		28,
		26,
		24
	];
	if (stage === 3) return igniteRgb(u);
	return blazeRgb(u);
}
const blobCache = new Map<string, HTMLCanvasElement>();

function softBlob(cr: number, cg: number, cb: number, fuzzy = false) {
	const key = `${cr | 0},${cg | 0},${cb | 0}:${fuzzy ? 1 : 0}`;
	const hit = blobCache.get(key);
	if (hit) return hit;
	const c = document.createElement("canvas");
	c.width = 64;
	c.height = 64;
	const x = c.getContext("2d");
	if (!x) return c;
	const inner = fuzzy ? 1 : 3;
	const mid = fuzzy ? 0.22 : 0.4;
	const g = x.createRadialGradient(32, 32, inner, 32, 32, 30);
	g.addColorStop(0, `rgba(${cr | 0},${cg | 0},${cb | 0},1)`);
	g.addColorStop(mid, `rgba(${cr | 0},${cg | 0},${cb | 0},${fuzzy ? 0.22 : 0.42})`);
	g.addColorStop(1, `rgba(${cr | 0},${cg | 0},${cb | 0},0)`);
	x.fillStyle = g;
	x.beginPath();
	x.arc(32, 32, 30, 0, Math.PI * 2);
	x.fill();
	blobCache.set(key, c);
	return c;
}

function stampBlob(ctx: CanvasRenderingContext2D, x: number, y: number, rad: number, cr: number, cg: number, cb: number, alpha: number, fuzzy = false) {
	ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
	const img = softBlob(cr, cg, cb, fuzzy);
	const s = rad * 2;
	ctx.drawImage(img, x - rad, y - rad, s, s);
	ctx.globalAlpha = 1;
}

function drawWisp(ctx: CanvasRenderingContext2D, x: number, y: number, rad: number, cr: number, cg: number, cb: number, alpha: number, _grain: number) {
	stampBlob(ctx, x, y, rad, cr, cg, cb, alpha);
}
function drawOrbitWisps(ctx: CanvasRenderingContext2D, ball: Ball, stage: number, time: number, icy = false) {
	const n = stage === 1 ? 3 : stage === 2 ? 4 : 5;
	const { x, y, r } = ball;
	ctx.save();
	for (let i = 0; i < n; i++) {
		const wob = Math.sin(time * (1.4 + i * .21) + i * 1.7);
		const ang = time * (.85 + i * .13) + i * 2.15 + wob * .4;
		const d = r * (.55 + .7 * (.5 + .5 * Math.sin(time * 1.6 + i * 1.1)));
		const px = x + Math.cos(ang) * d;
		const py = y + Math.sin(ang) * d * .78;
		const u = .35 + .5 * (.5 + .5 * Math.sin(time * 2.2 + i));
		const rgb = icy
			? ([180 + u * 50, 210 + u * 30, 255] as [number, number, number])
			: wispColor(stage, u);
		const rad = r * (stage === 1 ? .2 : .26) * (.75 + .35 * hash01(i, 2));
		const a = stage === 1 ? .22 : .32;
		if (!gecko && stage >= 3 && u > .55 && !icy) ctx.globalCompositeOperation = "lighter";
		else ctx.globalCompositeOperation = "source-over";
		drawWisp(ctx, px, py, rad, rgb[0], rgb[1], rgb[2], a, i + 11);
	}
	ctx.restore();
}
function drawMotionTrail(ctx: CanvasRenderingContext2D, trail: TrailPt[], ball: Ball, combo: number, time = 0, icy = false) {
	const stage = fireStage(combo);
	if (stage < 1) return;
	if (Math.hypot(ball.vx, ball.vy) < 108) {
		drawOrbitWisps(ctx, ball, stage, time, icy);
		return;
	}
	const r = ball.r;
	const maxMul = stage === 1 ? 1.35 : stage === 2 ? 2.2 : stage === 3 ? 2.8 : 3.55;
	const pts = clipTrail(trail.concat({ x: ball.x, y: ball.y }), r * 2 * maxMul);
	if (pts.length < 2) return;
	const n = pts.length;
	const stamps: { x: number; y: number; u: number }[] = [];
	for (let i = 0; i < n - 1; i++) {
		const p0 = pts[Math.max(0, i - 1)]!;
		const p1 = pts[i]!;
		const p2 = pts[i + 1]!;
		const p3 = pts[Math.min(n - 1, i + 2)]!;
		const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
		const steps = Math.max(1, Math.min(4, Math.ceil(dist / (r * 0.32))));
		for (let s = 0; s < steps; s++) {
			const t = s / steps;
			const p = catmull(p0, p1, p2, p3, t);
			if (Math.hypot(p.x - ball.x, p.y - ball.y) < r * 0.22) continue;
			stamps.push({ x: p.x, y: p.y, u: (i + t) / (n - 1) });
		}
	}
	const tailW = stage === 1 ? 0.42 : stage === 2 ? 0.5 : stage === 3 ? 0.72 : 0.78;
	const headW = stage === 1 ? 0.72 : stage === 2 ? 0.78 : 1;
	ctx.save();
	for (let i = 0; i < stamps.length; i++) {
		const p = stamps[i]!;
		const u = p.u;
		const fuzzy = u < 0.62;
		const bloom = 1 + (1 - u) * (stage >= 4 ? 0.55 : stage >= 3 ? 0.42 : 0.22);
		const rad = r * (tailW + u * (headW - tailW)) * bloom;
		const a0 = (stage >= 3 ? 0.035 : 0.08) + u * (stage >= 3 ? 0.26 : 0.28);
		let cr: number;
		let cg: number;
		let cb: number;
		if (icy) {
			if (stage === 1) {
				cr = 236;
				cg = 244;
				cb = 255;
			} else if (stage === 2) {
				cr = 200;
				cg = 220;
				cb = 240;
			} else if (stage === 3) {
				cr = 170 + u * 40;
				cg = 210 + u * 20;
				cb = 255;
			} else {
				cr = 140 + u * 50;
				cg = 190 + u * 30;
				cb = 255;
			}
		} else if (stage === 1) {
			cr = 236;
			cg = 232;
			cb = 224;
		} else if (stage === 2) {
			cr = 28;
			cg = 26;
			cb = 24;
		} else if (stage === 3) {
			const rgb = igniteRgb(u);
			cr = rgb[0];
			cg = rgb[1];
			cb = rgb[2];
		} else {
			const rgb = blazeRgb(u);
			cr = rgb[0];
			cg = rgb[1];
			cb = rgb[2];
		}
		if (!gecko && stage >= 3 && u > 0.5 && !icy) ctx.globalCompositeOperation = "lighter";
		else ctx.globalCompositeOperation = "source-over";
		stampBlob(ctx, p.x, p.y, rad, cr, cg, cb, a0, fuzzy);
	}
	ctx.restore();
}
function hoopHeat(h: Hoop, _combo?: number) {
	const sear = h.sear >= 3 ? .9 : h.sear >= 2 ? .55 : h.sear >= 1 ? .32 : 0;
	const burn = h.burning ? Math.min(.92, .48 + h.char * .46) : 0;
	return Math.max(sear, burn);
}
function drawSparks(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, time: number) {
	for (let i = 0; i < 5; i++) {
		const a = time * 5.5 + i * 1.3;
		const d = r * (.85 + .35 * Math.sin(time * 9 + i));
		ctx.save();
		ctx.globalAlpha = .45 + .35 * Math.sin(time * 13 + i);
		ctx.fillStyle = i % 2 === 0 ? "#ffd27a" : "#ff9a3a";
		ctx.beginPath();
		ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d * .7, 1.4 + i % 3 * .5, 0, Math.PI * 2);
		ctx.fill();
		ctx.restore();
	}
}
function drawParticle(ctx: CanvasRenderingContext2D, p: Particle) {
	const t = p.life / p.max;
	if (p.iceShard) {
		ctx.save(); ctx.translate(p.x,p.y); ctx.rotate(p.spin);
		ctx.fillStyle = `rgba(185,237,255,${t})`;
		ctx.strokeStyle = `rgba(244,253,255,${t})`;
		ctx.lineWidth = .8; ctx.beginPath();
		ctx.moveTo(-p.size*.7,0); ctx.lineTo(0,-p.size*.4);
		ctx.lineTo(p.size*.6,p.size*.2); ctx.lineTo(0,p.size*.5);
		ctx.closePath();ctx.fill();ctx.stroke();ctx.restore();return;
	}
	ctx.fillStyle = p.hue >= 80 ? `rgba(220,235,255,${t * 0.85})` : p.hue < 6 ? `rgba(42,38,34,${t})` : p.hue < 14 ? `rgba(138,134,128,${t})` : p.hue < 30 ? `rgba(240,162,74,${t})` : `rgba(232,93,18,${t})`;
	ctx.beginPath();
	ctx.arc(p.x, p.y, p.size / 2, 0, Math.PI * 2);
	ctx.fill();
}
function mixHex(a: string, b: string, t: number) {
	const tt = Math.max(0, Math.min(1, t));
	const pa = parseColor(a);
	const pb = parseColor(b);
	return `rgb(${Math.round(pa[0] + (pb[0] - pa[0]) * tt)},${Math.round(pa[1] + (pb[1] - pa[1]) * tt)},${Math.round(pa[2] + (pb[2] - pa[2]) * tt)})`;
}

function parseColor(c: string): [number, number, number] {
	if (c.startsWith("#")) {
		const n = parseInt(c.slice(1), 16);
		if (Number.isFinite(n)) return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
	}
	const m = c.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/i);
	if (m) return [Number(m[1]), Number(m[2]), Number(m[3])];
	return [0, 0, 0];
}

function rgbToHex(c: string) {
	const [r, g, b] = parseColor(c);
	const h = (n: number) => Math.max(0, Math.min(255, n | 0)).toString(16).padStart(2, "0");
	return `#${h(r)}${h(g)}${h(b)}`;
}
function drawScorePops(ctx: CanvasRenderingContext2D, callouts: Callout[], world: World) {
	for (const c of callouts) {
		if (c.kind !== "score" && c.kind !== "base") continue;
		const p = 1 - c.life / c.max;
		let a;
		if (p < .2) a = p / .2;
		else if (p < .62) a = 1;
		else a = Math.max(0, 1 - (p - .62) / .38);
		const ease = 1 - (1 - p) * (1 - p);
		const size = Math.max(22, Math.floor(world.w * .072));
		const cap = c.capY ?? 8;
		const travel = Math.min(36, Math.max(12, c.y - cap - size));
		const y = Math.max(cap + size * .55, c.y - travel * ease);
		ctx.save();
		ctx.globalAlpha = a;
		ctx.font = `800 ${size}px 'Noto Sans SC', Impact, sans-serif`;
		ctx.textAlign = "center";
		ctx.textBaseline = "middle";
		ctx.lineWidth = Math.max(5, size * .18);
		ctx.strokeStyle = "rgba(18,22,30,0.55)";
		ctx.fillStyle = c.kind === "base" ? "#e11d2e" : "#ffffff";
		ctx.strokeText(c.text, c.x, y);
		ctx.fillText(c.text, c.x, y);
		ctx.restore();
	}
}
function hudGeom(world: World) {
	const bar = blueprintHudBar(world);
	const scoreY = 14;
	const comboSize = Math.max(16, Math.floor(world.w * .048));
	const comboY = scoreY + bar.scoreSize + Math.floor((bar.comboSlot - comboSize) / 2);
	return {
		scoreSize: bar.scoreSize,
		scoreY,
		comboSlot: bar.comboSlot,
		comboSize,
		comboY,
		barH: bar.barH,
		barY: bar.barY,
		barW: bar.barW,
		tagY: bar.bottom + 8
	};
}

function drawCountdown(
	ctx: CanvasRenderingContext2D,
	world: World,
	timer01: number,
	buzzer: boolean,
	barLabel: string | null = null,
) {
	const { w } = world;
	const g = hudGeom(world);
	const fill = Math.max(0, Math.min(1, timer01));
	const pair = prisonBarPair(barLabel);
	if (pair) primePrisonTimers();
	const baseImg = pair
		? ensurePrisonTimer(pair.base) || artImage("timerBase")
		: artImage("timerBase");
	const fillImg = pair
		? ensurePrisonTimer(pair.fill) || artImage("timerFill")
		: artImage("timerFill");
	// Prison letter bars already spell the label — no extra text.
	const drawTextLabel = Boolean(barLabel) && !pair;
	if (baseImg && fillImg) {
		const dw = g.barW;
		// Same plate size for Yard / Lock / Infraction so art swaps don't jump.
		const dh = pair ? Math.floor(dw * (367 / 1817)) : g.barH;
		const bx = (w - dw) / 2;
		const by = g.barY;
		// Full base always on; only the fill is clipped by remaining cool-down.
		// Art swaps share timer01 (street cool-down) → time stays continuous.
		ctx.drawImage(baseImg, bx, by, dw, dh);
		if (fill > 0.004) {
			ctx.save();
			ctx.beginPath();
			ctx.rect(bx, by, dw * fill, dh);
			ctx.clip();
			const danger = buzzer ? 1 : fill >= 0.4 ? 0 : Math.min(1, Math.pow((0.4 - fill) / 0.2, 0.55));
			ctx.drawImage(fillImg, bx, by, dw, dh);
			if (danger > 0) {
				const red = timerFillRed(fillImg);
				if (red) {
					ctx.globalAlpha = danger;
					ctx.drawImage(red, bx, by, dw, dh);
					ctx.globalAlpha = 1;
				} else if (!gecko) {
					ctx.filter = `hue-rotate(${Math.round(danger * 172)}deg) saturate(${(1 + danger * 0.85).toFixed(2)})`;
					ctx.drawImage(fillImg, bx, by, dw, dh);
					ctx.filter = "none";
				}
			}
			ctx.restore();
		}
		if (drawTextLabel && barLabel) {
			const labelSize = Math.max(11, Math.floor(w * 0.028));
			ctx.save();
			ctx.font = `800 ${labelSize}px 'Segoe UI', 'Noto Sans SC', sans-serif`;
			ctx.textAlign = "center";
			ctx.textBaseline = "middle";
			ctx.lineWidth = Math.max(3, labelSize * 0.2);
			ctx.strokeStyle = "rgba(18,22,30,0.55)";
			ctx.fillStyle = "#f7f4ef";
			ctx.strokeText(barLabel, w / 2, by + dh * 0.52);
			ctx.fillText(barLabel, w / 2, by + dh * 0.52);
			ctx.restore();
		}
		return;
	}
}
function drawHud(
	ctx: CanvasRenderingContext2D,
	world: World,
	score: number,
	combo: number,
	timer01: number,
	buzzer: boolean,
	callouts: Callout[],
	time = 0,
	heat = combo,
	comboBanner = "",
	glassBase = -1,
	prison: PrisonHud | null = null,
	champDoublePending = false,
	antiCharge = -1,
	antiHoleLeft = -1,
	scoreOverride: string | null = null,
	boltCharge = -1,
	scoreFlash = false,
	trafficNearMiss = 0,
	birdBaseBonus = 0,
) {
	const { w } = world;
	const g = hudGeom(world);
	const shackled = prison?.mode === "shackle";
	ctx.save();
	ctx.textAlign = "center";
	ctx.textBaseline = "top";
	const scoreFont = scoreOverride
		? Math.max(26, Math.floor(g.scoreSize * (scoreOverride.length > 8 ? 0.42 : 0.58)))
		: g.scoreSize;
	ctx.font = `900 ${scoreFont}px 'Noto Sans SC', Impact, sans-serif`;
	ctx.lineWidth = Math.max(6, scoreFont * 0.12);
	ctx.strokeStyle = "rgba(18,22,30,0.55)";
	ctx.fillStyle = "#f7f4ef";
	if (!shackled) {
		const scoreText = scoreOverride ?? String(score);
		const flashA =
			scoreFlash && scoreOverride
				? 0.42 + 0.58 * (0.5 + 0.5 * Math.sin(time * 9.5))
				: 1;
		ctx.save();
		ctx.globalAlpha = flashA;
		ctx.strokeText(scoreText, w / 2, g.scoreY);
		ctx.fillText(scoreText, w / 2, g.scoreY);
		ctx.restore();
	}
	if (prison) {
		const label = Math.max(11, Math.floor(w * 0.032));
		const num = Math.max(22, Math.floor(w * 0.068));
		const x = Math.max(12, Math.floor(w * 0.035));
		if (shackled) {
			ctx.save();
			ctx.textAlign = "left";
			ctx.textBaseline = "top";
			ctx.strokeStyle = "rgba(18,22,30,0.55)";
			ctx.fillStyle = "#d8dde6";
			ctx.font = `700 ${label}px 'Noto Sans SC', sans-serif`;
			ctx.lineWidth = Math.max(3, label * 0.18);
			ctx.strokeText("目标", x, g.scoreY + 4);
			ctx.fillText("目标", x, g.scoreY + 4);
			ctx.font = `900 ${num}px 'Noto Sans SC', Impact, sans-serif`;
			ctx.lineWidth = Math.max(4, num * 0.12);
			ctx.fillStyle = "#f7f4ef";
			const val = String(prison.target);
			ctx.strokeText(val, x, g.scoreY + 4 + label + 1);
			ctx.fillText(val, x, g.scoreY + 4 + label + 1);
			ctx.restore();
		}
	} else if (glassBase >= 0) {
		const label = Math.max(11, Math.floor(w * 0.032));
		const num = Math.max(22, Math.floor(w * 0.068));
		const x = Math.max(12, Math.floor(w * 0.035));
		ctx.save();
		ctx.textAlign = "left";
		ctx.textBaseline = "top";
		ctx.strokeStyle = "rgba(18,22,30,0.55)";
		ctx.fillStyle = "#e11d2e";
		ctx.font = `700 ${label}px 'Noto Sans SC', sans-serif`;
		ctx.lineWidth = Math.max(3, label * 0.18);
		ctx.strokeText("基础", x, g.scoreY + 4);
		ctx.fillText("基础", x, g.scoreY + 4);
		ctx.font = `900 ${num}px 'Noto Sans SC', Impact, sans-serif`;
		ctx.lineWidth = Math.max(4, num * 0.12);
		ctx.strokeText(String(glassBase), x, g.scoreY + 4 + label + 1);
		ctx.fillText(String(glassBase), x, g.scoreY + 4 + label + 1);
		ctx.restore();
	} else if (champDoublePending) {
		const label = Math.max(11, Math.floor(w * 0.032));
		const num = Math.max(22, Math.floor(w * 0.068));
		const x = Math.max(12, Math.floor(w * 0.035));
		ctx.save();
		ctx.textAlign = "left";
		ctx.textBaseline = "top";
		ctx.strokeStyle = "rgba(18,22,30,0.55)";
		ctx.fillStyle = "#90caf9";
		ctx.font = `700 ${label}px 'Noto Sans SC', sans-serif`;
		ctx.lineWidth = Math.max(3, label * 0.18);
		ctx.strokeText("下一球", x, g.scoreY + 4);
		ctx.fillText("下一球", x, g.scoreY + 4);
		ctx.font = `900 ${num}px 'Noto Sans SC', Impact, sans-serif`;
		ctx.lineWidth = Math.max(4, num * 0.12);
		ctx.fillStyle = "#ff8a80";
		const bonusText = "×2";
		ctx.strokeText(bonusText, x, g.scoreY + 4 + label + 1);
		ctx.fillText(bonusText, x, g.scoreY + 4 + label + 1);
		ctx.restore();
	} else if (antiHoleLeft >= 0) {
		const label = Math.max(11, Math.floor(w * 0.032));
		const num = Math.max(22, Math.floor(w * 0.068));
		const x = Math.max(12, Math.floor(w * 0.035));
		ctx.save();
		ctx.textAlign = "left";
		ctx.textBaseline = "top";
		ctx.strokeStyle = "rgba(18,22,30,0.55)";
		ctx.fillStyle = "#ce93ff";
		ctx.font = `700 ${label}px 'Noto Sans SC', sans-serif`;
		ctx.lineWidth = Math.max(3, label * 0.18);
		ctx.strokeText("黑洞", x, g.scoreY + 4);
		ctx.fillText("黑洞", x, g.scoreY + 4);
		ctx.font = `900 ${num}px 'Noto Sans SC', Impact, sans-serif`;
		ctx.lineWidth = Math.max(4, num * 0.12);
		ctx.fillStyle = "#f3e5f5";
		const t = `${Math.ceil(antiHoleLeft)}s`;
		ctx.strokeText(t, x, g.scoreY + 4 + label + 1);
		ctx.fillText(t, x, g.scoreY + 4 + label + 1);
		ctx.restore();
	} else if (antiCharge >= 0) {
		const label = Math.max(11, Math.floor(w * 0.032));
		const num = Math.max(22, Math.floor(w * 0.068));
		const x = Math.max(12, Math.floor(w * 0.035));
		ctx.save();
		ctx.textAlign = "left";
		ctx.textBaseline = "top";
		ctx.strokeStyle = "rgba(18,22,30,0.55)";
		ctx.fillStyle = "#b39ddb";
		ctx.font = `700 ${label}px 'Noto Sans SC', sans-serif`;
		ctx.lineWidth = Math.max(3, label * 0.18);
		ctx.strokeText("反能", x, g.scoreY + 4);
		ctx.fillText("反能", x, g.scoreY + 4);
		ctx.font = `900 ${num}px 'Noto Sans SC', Impact, sans-serif`;
		ctx.lineWidth = Math.max(4, num * 0.12);
		ctx.fillStyle = "#e1bee7";
		const pct = `${Math.floor(antiCharge)}%`;
		ctx.strokeText(pct, x, g.scoreY + 4 + label + 1);
		ctx.fillText(pct, x, g.scoreY + 4 + label + 1);
		ctx.restore();
	} else if (boltCharge >= 0) {
		drawBoltBattery(ctx, world, boltCharge);
	}
	let tag = null;
	for (const c of callouts) if (c.kind === "tag") tag = c;
	ctx.save();
	const blueprintComboGlow = getSceneId() === "blueprint" ? blueprintComboFlashAlpha() : 0;
	if (blueprintComboGlow > 0) {
		ctx.shadowColor = "#a6ffd0";
		ctx.shadowBlur = 24 * blueprintComboGlow;
	}
	if (trafficNearMiss > 0 || birdBaseBonus > 0) {
		// Keep the avoidance base bonus on the combo baseline, even after combo expires.
		const comboText = comboBanner || (combo >= 2 ? `连击×${combo}` : "");
		const bonuses = [trafficNearMiss > 0 ? `擦车而过 ×${trafficNearMiss}` : "", birdBaseBonus > 0 ? `基础 +${birdBaseBonus}` : ""].filter(Boolean).join("  ·  ");
		const text = `${comboText ? `${comboText}  ·  ` : ""}${bonuses}`;
		ctx.save();
		ctx.font = `800 ${g.comboSize}px 'Noto Sans SC', sans-serif`;
		ctx.textAlign = "center";
		ctx.lineWidth = 4;
		ctx.strokeStyle = "rgba(18,22,30,0.55)";
		ctx.fillStyle = "#f7f4ef";
		ctx.strokeText(text, w / 2, g.comboY, w * 0.92);
		ctx.fillText(text, w / 2, g.comboY, w * 0.92);
		ctx.restore();
	} else if (comboBanner) {
		ctx.save();
		ctx.font = `800 ${g.comboSize}px 'Noto Sans SC', sans-serif`;
		ctx.textAlign = "center";
		ctx.lineWidth = 4;
		ctx.strokeStyle = "rgba(18,22,30,0.55)";
		ctx.fillStyle = "#f7f4ef";
		ctx.strokeText(comboBanner, w / 2, g.comboY);
		ctx.fillText(comboBanner, w / 2, g.comboY);
		ctx.restore();
	} else if (combo >= 1 && (shackled || combo >= 2 || blueprintComboGlow > 0)) {
		ctx.save();
		const stage = fireStage(heat);
		if (!shackled && stage >= 3) {
			const mag = stage >= 4 ? 3.8 : 1.2;
			const freq = stage >= 4 ? 36 : 14;
			ctx.translate(Math.sin(time * freq) * mag, Math.cos(time * freq * 1.35) * mag * .72);
		}
		const comboSize = shackled ? g.scoreSize : g.comboSize;
		const comboY = shackled ? g.scoreY : g.comboY;
		ctx.font = `800 ${comboSize}px 'Noto Sans SC', ${shackled ? "Impact, " : ""}sans-serif`;
		ctx.textAlign = "center";
		ctx.lineWidth = shackled ? Math.max(6, comboSize * 0.12) : 4;
		ctx.strokeStyle = "rgba(18,22,30,0.55)";
		ctx.fillStyle = shackled
			? "#f7f4ef"
			: stage >= 4
				? "#ff3b2e"
				: stage >= 3
					? "#ffd54a"
					: stage >= 2
						? "#c8c3bb"
						: "#f7f4ef";
		ctx.strokeText(`连击×${combo}`, w / 2, comboY);
		ctx.fillText(`连击×${combo}`, w / 2, comboY);
		ctx.restore();
	}
	ctx.restore();
	if (tag) {
		const t = tag.life / tag.max;
		const isBreak = tag.text.includes("中断");
		const tagSize = isBreak ? Math.max(16, Math.floor(w * .048)) : Math.min(g.scoreSize - 2, Math.max(26, Math.floor(w * .112)));
		ctx.save();
		ctx.globalAlpha = Math.min(1, t * 1.8);
		ctx.font = `800 ${tagSize}px 'Noto Sans SC', Impact, sans-serif`;
		ctx.textAlign = "center";
		ctx.textBaseline = "top";
		ctx.lineWidth = 5;
		ctx.strokeStyle = "rgba(20,24,32,0.55)";
		ctx.fillStyle = isBreak ? "#f7f4ef" : "#ffe082";
		ctx.strokeText(tag.text, w / 2, g.tagY);
		ctx.fillText(tag.text, w / 2, g.tagY);
		ctx.restore();
	}
	ctx.restore();
}
function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
	const rr = Math.min(r, w / 2, h / 2);
	ctx.beginPath();
	ctx.moveTo(x + rr, y);
	ctx.arcTo(x + w, y, x + w, y + h, rr);
	ctx.arcTo(x + w, y + h, x, y + h, rr);
	ctx.arcTo(x, y + h, x, y, rr);
	ctx.arcTo(x, y, x + w, y, rr);
	ctx.closePath();
}

export function drawBoot(ctx: CanvasRenderingContext2D, cssW: number, cssH: number, pct: number) {
	const p = Math.max(0, Math.min(1, pct));
	ctx.fillStyle = "#1b2430";
	ctx.fillRect(0, 0, cssW, cssH);
	ctx.save();
	ctx.textAlign = "center";
	ctx.textBaseline = "middle";
	const title = Math.max(36, Math.floor(cssW * 0.12));
	ctx.font = `900 ${title}px 'Noto Sans SC', Impact, sans-serif`;
	ctx.fillStyle = "#f7f4ef";
	ctx.fillText("投球", cssW / 2, cssH * 0.42);
	const barW = Math.min(320, cssW * 0.64);
	const barH = 16;
	const bx = (cssW - barW) / 2;
	const by = cssH * 0.52;
	roundRect(ctx, bx, by, barW, barH, barH / 2);
	ctx.fillStyle = "rgba(12, 16, 22, 0.85)";
	ctx.fill();
	const fw = Math.max(barH, barW * p);
	if (p > 0) {
		roundRect(ctx, bx, by, fw, barH, barH / 2);
		ctx.fillStyle = "#3c8fe0";
		ctx.fill();
	}
	ctx.font = `800 ${Math.max(14, Math.floor(cssW * 0.045))}px 'Noto Sans SC', sans-serif`;
	ctx.fillStyle = "#f7f4ef";
	ctx.fillText(`${Math.floor(p * 100)}%`, cssW / 2, by + barH + 22);
	ctx.restore();
}
