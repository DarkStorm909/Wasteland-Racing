import * as THREE from "three";
import { rimPars, rimApply, sssPars, sssApply } from "./shaders";

/** Uniforms shared by every patched material – updated once per frame by Game */
export const sharedUniforms = {
  rimEnabled: { value: 1 },
  scatteringEnabled: { value: 1 },
  uSunDirView: { value: new THREE.Vector3(0, 1, 0) },
  uSunColor: { value: new THREE.Color(1.0, 0.86, 0.66) },
};

type Shader = {
  uniforms: Record<string, THREE.IUniform>;
  vertexShader: string;
  fragmentShader: string;
};

export interface RimOptions {
  color: THREE.Color;
  power: number;
  strength: number;
}
export interface SSSOptions {
  color: THREE.Color;
  distortion: number;
  power: number;
  scale: number;
  ambient: number;
  thickness: number;
}

export function patchMaterial(
  mat: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial,
  key: string,
  opts: { rim?: RimOptions; sss?: SSSOptions },
) {
  mat.onBeforeCompile = (shader: Shader) => {
    let pars = "";
    let apply = "";
    if (opts.rim) {
      shader.uniforms.uRimEnabled = sharedUniforms.rimEnabled;
      shader.uniforms.uRimLightDirection = sharedUniforms.uSunDirView;
      shader.uniforms.uRimColor = { value: opts.rim.color };
      shader.uniforms.uRimPower = { value: opts.rim.power };
      shader.uniforms.uRimStrength = { value: opts.rim.strength };
      pars += "uniform float uRimEnabled;\n" + rimPars;
      apply += rimApply.replace("uRimStrength;", "uRimStrength * uRimEnabled;");
    }
    if (opts.sss) {
      shader.uniforms.uScatteringEnabled = sharedUniforms.scatteringEnabled;
      shader.uniforms.uSunDirView = sharedUniforms.uSunDirView;
      shader.uniforms.uSunColor = sharedUniforms.uSunColor;
      shader.uniforms.uSSSColor = { value: opts.sss.color };
      shader.uniforms.uSSSDistortion = { value: opts.sss.distortion };
      shader.uniforms.uSSSPower = { value: opts.sss.power };
      shader.uniforms.uSSSScale = { value: opts.sss.scale };
      shader.uniforms.uSSSAmbient = { value: opts.sss.ambient };
      shader.uniforms.uSSSThickness = { value: opts.sss.thickness };
      pars += "uniform float uScatteringEnabled;\n" + sssPars;
      apply += sssApply.replace(
        "float thick = uSSSThickness;",
        "float thick = uSSSThickness * uScatteringEnabled * (0.4 + 0.6 * abs(dot(normal, sL)));",
      );
    }
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\n" + pars)
      .replace(
        "#include <emissivemap_fragment>",
        "#include <emissivemap_fragment>\n" + apply,
      );
  };
  mat.customProgramCacheKey = () => key;
  return mat;
}

export const RIM_WARM: RimOptions = {
  color: new THREE.Color(1.0, 0.62, 0.32),
  power: 3.0,
  strength: 0.45,
};

/* ------------------------------------------------------------------ */
/*  Common reusable materials                                          */
/* ------------------------------------------------------------------ */
export function chromeMaterial() {
  return patchMaterial(
    new THREE.MeshStandardMaterial({
      color: 0xd8dade,
      metalness: 1,
      roughness: 0.14,
    }),
    "rim-chrome",
    { rim: { ...RIM_WARM, strength: 0.25 } },
  );
}
export function rustMaterial() {
  return patchMaterial(
    new THREE.MeshStandardMaterial({
      color: 0x5a2d12,
      metalness: 0.35,
      roughness: 0.9,
    }),
    "rim-rust",
    { rim: RIM_WARM },
  );
}
export function glassMaterial() {
  return new THREE.MeshPhysicalMaterial({
    color: 0x526064,
    metalness: 0.72,
    roughness: 0.14,
    transparent: true,
    opacity: 0.84,
    depthWrite: false,
    clearcoat: 1,
    clearcoatRoughness: 0.05,
    envMapIntensity: 1.5,
  });
}
