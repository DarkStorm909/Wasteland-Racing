export const effectLabels = {
  sand: "Procedural sand",
  normals: "Rock normal maps",
  materials: "Metal roughness",
  shadows: "Soft shadows",
  ao: "Ambient occlusion",
  rim: "Fresnel rim light",
  sss: "Subsurface scattering",
  reflections: "Planar reflections",
  caustics: "Water caustics",
  clouds: "Volumetric clouds",
  fog: "Volumetric fog",
  bloom: "Exhaust bloom",
  filmic: "ACES filmic tone",
} as const;
export type EffectKey = keyof typeof effectLabels;
export type Effects = Record<EffectKey, boolean>;
export type Quality = "cinematic" | "balanced" | "performance";
export type Finish = "graphite" | "oxide" | "bone";
export interface Settings {
  quality: Quality;
  shaders: boolean;
  effects: Effects;
  sound: boolean;
  volume: number;
  autoGas: boolean;
  assist: boolean;
  sensitivity: number;
  landscape: boolean;
  touch: "auto" | "on" | "off";
  finish: Finish;
}
export const finishes: { id: Finish; label: string; color: string }[] = [
  { id: "graphite", label: "Burnt graphite", color: "#4d504b" },
  { id: "oxide", label: "Iron oxide", color: "#9f4e31" },
  { id: "bone", label: "Desert bone", color: "#c0ad88" },
];
export const isTouch = () =>
  navigator.maxTouchPoints > 0 || matchMedia("(pointer: coarse)").matches;
export function presetEffects(q: Quality): Effects {
  const e = Object.fromEntries(
    Object.keys(effectLabels).map((k) => [k, true]),
  ) as Effects;
  if (q === "balanced") e.ao = false;
  if (q === "performance") e.ao = e.clouds = e.fog = e.reflections = false;
  return e;
}
export function defaults(): Settings {
  const quality = isTouch() ? "balanced" : "cinematic";
  return {
    quality,
    shaders: true,
    effects: presetEffects(quality),
    sound: true,
    volume: 0.5,
    autoGas: true,
    assist: true,
    sensitivity: 1,
    landscape: true,
    touch: "auto",
    finish: "graphite",
  };
}
export function loadSettings(): Settings {
  const base = defaults();
  try {
    const data = JSON.parse(localStorage.getItem("wf-settings-v2") || "{}");
    if (!data || typeof data !== "object") return base;
    const restored = { ...base, effects: { ...base.effects } };
    for (const key of [
      "sound",
      "shaders",
      "autoGas",
      "assist",
      "landscape",
    ] as const)
      if (typeof data[key] === "boolean") restored[key] = data[key];
    for (const key of Object.keys(effectLabels) as EffectKey[])
      if (typeof data.effects?.[key] === "boolean")
        restored.effects[key] = data.effects[key];
    if (["cinematic", "balanced", "performance"].includes(data.quality))
      restored.quality = data.quality;
    if (["graphite", "oxide", "bone"].includes(data.finish))
      restored.finish = data.finish;
    if (["auto", "on", "off"].includes(data.touch)) restored.touch = data.touch;
    if (Number.isFinite(data.volume))
      restored.volume = Math.max(0, Math.min(1, data.volume));
    if (Number.isFinite(data.sensitivity))
      restored.sensitivity = Math.max(0.5, Math.min(1.7, data.sensitivity));
    return restored;
  } catch {
    return base;
  }
}
export function saveSettings(s: Settings) {
  try {
    localStorage.setItem("wf-settings-v2", JSON.stringify(s));
  } catch {
    /* Private browsing. */
  }
}
export function bestScore() {
  try {
    return Math.max(
      0,
      Number(localStorage.getItem("wasteland-fury-best")) || 0,
    );
  } catch {
    return 0;
  }
}
