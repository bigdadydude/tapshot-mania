/**
 * Factory map replaceable texture slots.
 * Put custom artwork in `public/game/scenes/factory/` and set the slot URL below.
 * Any slot left `null` (or still loading) falls back to the built-in pseudo-3D renderer.
 */

export const FACTORY_ART_SPECS = {
  wall: { file: "wall.png", width: 1560, height: 2584, alpha: false },
  floor: { file: "floor.png", width: 1560, height: 794, alpha: false },
  conveyor: { file: "conveyor.png", width: 1560, height: 320, alpha: true },
  conveyorBelt: { file: "conveyor-belt.png", width: 512, height: 96, alpha: true },
  anvil: { file: "anvil.png", width: 460, height: 520, alpha: true },
  pressShaft: { file: "press-shaft.png", width: 220, height: 1200, alpha: true },
  pressHead: { file: "press-head.png", width: 460, height: 260, alpha: true },
  launcherLeft: { file: "launcher-left.png", width: 380, height: 320, alpha: true },
  launcherRight: { file: "launcher-right.png", width: 380, height: 320, alpha: true },
  mechRed: { file: "mech-red.png", width: 256, height: 256, alpha: true },
  mechYellow: { file: "mech-yellow.png", width: 256, height: 256, alpha: true },
  mechBlue: { file: "mech-blue.png", width: 256, height: 256, alpha: true },
  mine: { file: "mine.png", width: 192, height: 192, alpha: true },
  buttonPanel: { file: "button-panel.png", width: 1160, height: 280, alpha: true },
  buttonRed: { file: "button-red.png", width: 320, height: 200, alpha: true },
  buttonYellow: { file: "button-yellow.png", width: 320, height: 200, alpha: true },
  buttonBlue: { file: "button-blue.png", width: 320, height: 200, alpha: true },
} as const;

export type FactoryArtSlot = keyof typeof FACTORY_ART_SPECS;

/** Set any slot to `/game/scenes/factory/<file>` to override the built-in pseudo-3D draw. */
export const FACTORY_ART: Record<FactoryArtSlot, string | null> = {
  wall: "/game/scenes/factory/wall.jpg?v=2",
  floor: "/game/scenes/factory/floor.jpg?v=2",
  conveyor: null,       // conveyor.png — 1560 × 320, transparent
  conveyorBelt: null,   // conveyor-belt.png — 512 × 96, seamless horizontal tile
  anvil: null,          // anvil.png — 460 × 520, transparent
  pressShaft: null,     // press-shaft.png — 220 × 1200, transparent
  pressHead: "/game/scenes/factory/press-head.png",
  launcherLeft: "/game/scenes/factory/launcher-left.png",
  launcherRight: null,  // launcher-right.png — 380 × 320, transparent (mirrors left if null)
  mechRed: "/game/scenes/factory/mech-red.png",
  mechYellow: "/game/scenes/factory/mech-yellow.png",
  mechBlue: "/game/scenes/factory/mech-blue.png",
  mine: null,           // mine.png — 192 × 192, transparent
  buttonPanel: "/game/scenes/factory/button-panel.png",
  buttonRed: null,      // button-red.png — 320 × 200, transparent
  buttonYellow: null,   // button-yellow.png — 320 × 200, transparent
  buttonBlue: null,     // button-blue.png — 320 × 200, transparent
};

const cache = new Map<string, HTMLImageElement>();

export function factoryImage(slot: FactoryArtSlot): HTMLImageElement | null {
  const src = FACTORY_ART[slot];
  if (!src || typeof Image === "undefined") return null;
  let img = cache.get(src);
  if (!img) {
    img = new Image();
    img.decoding = "async";
    img.crossOrigin = "anonymous";
    img.src = src;
    cache.set(src, img);
  }
  return img.complete && img.naturalWidth > 0 ? img : null;
}

export function primeFactoryArt() {
  if (typeof Image === "undefined") return;
  for (const slot of Object.keys(FACTORY_ART) as FactoryArtSlot[]) {
    factoryImage(slot);
  }
}
