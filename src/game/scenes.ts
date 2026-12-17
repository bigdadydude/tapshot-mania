export type SceneId = "street" | "prison" | "overpass" | "train" | "blueprint" | "factory";
export type TrafficTextures = {
  /** Transparent side views facing right; null uses the built-in drawing. */
  sedan: string | null;
  suv: string | null;
  truck: string | null;
  taxi?: string | null;
  van?: string | null;
  bus?: string | null;
  semi?: string | null;
  /** Optional graffiti/decal, clipped to the container side panel. */
  containerGraffiti?: string | null;
  /** Full-width bridge fascia; its top edge is the vehicle wheel baseline. */
  bridge: string | null;
};
export type GrafKey = "start" | "score500" | "ignite" | "blaze" | "combo50";

export type ScenePack = {
  id: SceneId;
  index: number;
  name: string;
  traffic?: { textures: TrafficTextures };
  /** When set, this scene always boots with that stage modifier. */
  defaultModifier?: "none" | "ghost-rings" | "grave-hands" | "yard-lights";
  wall: { src: string; fallback: string };
  court: { src: string; fallback: string };
  skyArt: { src: string; fallback: string };
  /** Optional full-frame corner props; drawn above sky/clouds when set. */
  towers?: { src: string; fallback: string };
  clouds: string[];
  timer: { base: string; fill: string };
  graffiti: Record<GrafKey, { src: string; fallback: string }>;
  /** Fraction of the full wall texture height that is open sky (above the copestone). */
  sky: { top: number; bottom: number };
  hoop: {
    pad: string;
    padHi: string;
    padLo: string;
    /** Rim tube / arm metal. */
    rim: string;
    rimHi: string;
    rimLo: string;
    rimBack: string;
    net: string;
    netChar: string;
    netHem: string;
    netHemChar: string;
    netHemFromRow: number;
  };
  sfx: {
    rim: string[];
    net: string[];
    bounce: string[];
    board: string[];
    bgm: string;
    over: string;
    buzzer: string;
    combo: string;
    combo2: string;
  };
};

const STREET_SFX: ScenePack["sfx"] = {
  rim: [
    "/game/scenes/street/sfx/rim-1.mp3",
    "/game/scenes/street/sfx/rim-2.mp3",
    "/game/scenes/street/sfx/rim-3.mp3",
    "/game/scenes/street/sfx/rim-4.mp3",
    "/game/scenes/street/sfx/rim-5.mp3",
  ],
  net: [
    "/game/scenes/street/sfx/net-1.mp3?v=2",
    "/game/scenes/street/sfx/net-2.mp3?v=2",
    "/game/scenes/street/sfx/net-3.mp3?v=2",
  ],
  bounce: [
    "/game/scenes/street/sfx/bounce-1.mp3",
    "/game/scenes/street/sfx/bounce-2.mp3",
    "/game/scenes/street/sfx/bounce-3.mp3",
    "/game/scenes/street/sfx/bounce-4.mp3",
  ],
  board: ["/game/scenes/street/sfx/board.mp3"],
  bgm: "/game/scenes/street/sfx/bgm.mp3",
  over: "/game/scenes/street/sfx/over.wav",
  buzzer: "/game/scenes/street/sfx/buzzer.mp3",
  combo: "/game/scenes/street/sfx/combo.mp3",
  combo2: "/game/scenes/street/sfx/combo-2.mp3",
};

const STREET_GRAF: ScenePack["graffiti"] = {
  start: {
    src: "/game/scenes/street/graffiti-start.webp",
    fallback: "/game/scenes/street/graffiti-start.png",
  },
  score500: {
    src: "/game/scenes/street/graffiti-score.webp",
    fallback: "/game/scenes/street/graffiti-score.png",
  },
  ignite: {
    src: "/game/scenes/street/graffiti-ignite.webp?v=2",
    fallback: "/game/scenes/street/graffiti-ignite.png?v=2",
  },
  blaze: {
    src: "/game/scenes/street/graffiti-blaze.webp",
    fallback: "/game/scenes/street/graffiti-blaze.png",
  },
  combo50: {
    src: "/game/scenes/street/graffiti-combo30.webp",
    fallback: "/game/scenes/street/graffiti-combo30.png",
  },
};

const STREET: ScenePack = {
  id: "street",
  index: 1,
  name: "街头",
  wall: {
    src: "/game/scenes/street/wall.webp?v=3",
    fallback: "/game/scenes/street/wall.jpg?v=3",
  },
  court: {
    src: "/game/scenes/street/court.webp?v=2",
    fallback: "/game/scenes/street/court.jpg?v=2",
  },
  skyArt: {
    src: "/game/scenes/street/sky.webp?v=2",
    fallback: "/game/scenes/street/sky.jpg?v=2",
  },
  clouds: [
    "/game/scenes/street/clouds/cloud-1.png?v=3",
    "/game/scenes/street/clouds/cloud-2.png?v=3",
    "/game/scenes/street/clouds/cloud-3.png?v=3",
    "/game/scenes/street/clouds/cloud-4.png?v=3",
    "/game/scenes/street/clouds/cloud-5.png?v=3",
    "/game/scenes/street/clouds/cloud-6.png?v=3",
  ],
  timer: {
    base: "/game/scenes/street/timer-base.png?v=1",
    fill: "/game/scenes/street/timer-fill.png?v=1",
  },
  graffiti: STREET_GRAF,
  sky: { top: 0, bottom: 0 },
  hoop: {
    pad: "#1b4e32",
    padHi: "#2d6d48",
    padLo: "#123826",
    rim: "#e24a28",
    rimHi: "#f07a4a",
    rimLo: "#b83218",
    rimBack: "#c43820",
    net: "#ffffff",
    netChar: "#1a1714",
    netHem: "#d42c28",
    netHemChar: "#2a1614",
    netHemFromRow: 3,
  },
  sfx: STREET_SFX,
};

/** Same wall/court layout as street; sky/clouds reuse street pack. */
const PRISON: ScenePack = {
  id: "prison",
  index: 2,
  name: "监狱",
  defaultModifier: "yard-lights",
  wall: {
    src: "/game/scenes/prison/wall.png?v=6",
    fallback: "/game/scenes/prison/wall.png?v=6",
  },
  court: {
    src: "/game/scenes/prison/court.jpg?v=2",
    fallback: "/game/scenes/prison/court.jpg?v=2",
  },
  skyArt: {
    src: "/game/scenes/street/sky.webp?v=2",
    fallback: "/game/scenes/street/sky.jpg?v=2",
  },
  clouds: [
    "/game/scenes/prison/clouds/cloud-1.png?v=2",
    "/game/scenes/prison/clouds/cloud-2.png?v=2",
    "/game/scenes/prison/clouds/cloud-3.png?v=2",
    "/game/scenes/prison/clouds/cloud-4.png?v=2",
    "/game/scenes/prison/clouds/cloud-5.png?v=2",
    "/game/scenes/prison/clouds/cloud-6.png?v=2",
  ],
  timer: {
    base: "/game/scenes/prison/timer-yard-base.png?v=6",
    fill: "/game/scenes/prison/timer-yard-fill.png?v=6",
  },
  graffiti: STREET_GRAF,
  sky: { top: 0, bottom: 0 },
  hoop: {
    pad: "#2a3038",
    padHi: "#3d4652",
    padLo: "#1a1e24",
    rim: "#1a1a1a",
    rimHi: "#2e2e2e",
    rimLo: "#0a0a0a",
    rimBack: "#141414",
    net: "#ffffff",
    netChar: "#1a1714",
    netHem: "#0a0a0a",
    netHemChar: "#050505",
    netHemFromRow: 3,
  },
  sfx: STREET_SFX,
};

const CITY_CLOUDS = [
  "/game/scenes/city/clouds/cloud-1.png?v=2",
  "/game/scenes/city/clouds/cloud-2.png?v=2",
  "/game/scenes/city/clouds/cloud-3.png?v=2",
  "/game/scenes/city/clouds/cloud-4.png?v=2",
  "/game/scenes/city/clouds/cloud-5.png?v=2",
  "/game/scenes/city/clouds/cloud-6.png?v=2",
];

const OVERPASS: ScenePack = {
  ...STREET,
  id: "overpass",
  index: 3,
  name: "都市",
  clouds: CITY_CLOUDS,
  traffic: {
    textures: { sedan: null, suv: null, truck: null, bridge: null },
  },
};

/** Same asset shell as street. The moving roof is drawn by train-bg.ts. */
const TRAIN: ScenePack = {
  ...STREET,
  id: "train",
  index: 4,
  name: "列车",
  clouds: CITY_CLOUDS,
};

/** Same shot shell as street. The grid and blocks are drawn by blueprint.ts. */
const BLUEPRINT: ScenePack = {
  ...STREET,
  id: "blueprint",
  index: 5,
  name: "蓝图",
  hoop: {
    pad: "#ffffff",
    padHi: "#ffffff",
    padLo: "#ffffff",
    rim: "#ffffff",
    rimHi: "#ffffff",
    rimLo: "#ffffff",
    rimBack: "#ffffff",
    net: "#ffffff",
    netChar: "#ffffff",
    netHem: "#ffffff",
    netHemChar: "#ffffff",
    netHemFromRow: 3,
  },
};

/** Same shot shell as street. The industrial floor, press, and mech balls are drawn by factory-render.ts. */
const FACTORY: ScenePack = {
  ...STREET,
  id: "factory",
  index: 6,
  name: "工厂",
  hoop: {
    pad: "#29323e",
    padHi: "#475569",
    padLo: "#141a22",
    rim: "#eab308",
    rimHi: "#fde047",
    rimLo: "#a16207",
    rimBack: "#ca8a04",
    net: "#e2e8f0",
    netChar: "#1e293b",
    netHem: "#ef4444",
    netHemChar: "#450a0a",
    netHemFromRow: 3,
  },
};

export const SCENES: ScenePack[] = [STREET, PRISON, OVERPASS, TRAIN, BLUEPRINT, FACTORY];

const BY_ID: Record<SceneId, ScenePack> = {
  street: STREET,
  prison: PRISON,
  overpass: OVERPASS,
  train: TRAIN,
  blueprint: BLUEPRINT,
  factory: FACTORY,
};

let current: SceneId = "street";

export function getScene(): ScenePack {
  return BY_ID[current];
}

export function getSceneId(): SceneId {
  return current;
}

export function setScene(id: SceneId) {
  if (!BY_ID[id]) return;
  current = id;
}

export const SCENE_LABELS: { id: SceneId; name: string }[] = SCENES.map((s) => ({
  id: s.id,
  name: s.name,
}));
