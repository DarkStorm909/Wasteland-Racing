declare module "n8ao" {
  import { Pass } from "postprocessing";
  import * as THREE from "three";

  export interface N8AOConfiguration {
    aoSamples: number;
    denoiseSamples: number;
    denoiseRadius: number;
    denoiseIterations: number;
    aoRadius: number;
    distanceFalloff: number;
    intensity: number;
    color: THREE.Color;
    halfRes: boolean;
    screenSpaceRadius: boolean;
    gammaCorrection: boolean;
    transparencyAware: boolean;
    accumulate: boolean;
    neuralDenoise: boolean;
    depthMips: boolean;
    [key: string]: unknown;
  }

  export class N8AOPostPass extends Pass {
    constructor(
      scene: THREE.Scene,
      camera: THREE.Camera,
      width?: number,
      height?: number,
    );
    configuration: N8AOConfiguration;
    setQualityMode(
      mode: "Performance" | "Low" | "Medium" | "High" | "Ultra" | string,
    ): void;
    setSize(width: number, height: number): void;
  }
}
