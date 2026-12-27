import * as THREE from "three";
import {
  BloomEffect,
  Effect,
  EffectAttribute,
  EffectComposer,
  EffectPass,
  RenderPass,
  SMAAEffect,
  SMAAPreset,
  ToneMappingEffect,
  ToneMappingMode,
} from "postprocessing";
import { N8AOPostPass } from "n8ao";
import { volumetricFogFragment } from "./shaders";
import { createFogNoiseTexture } from "./textures";

/** Ray-marched height fog with wind-blown noise and sun in-scattering */
export class VolumetricFogEffect extends Effect {
  private camera: THREE.PerspectiveCamera;
  constructor(
    camera: THREE.PerspectiveCamera,
    sunDir: THREE.Vector3,
    sunColor: THREE.Color,
  ) {
    super("VolumetricFogEffect", volumetricFogFragment, {
      attributes: EffectAttribute.DEPTH,
      uniforms: new Map<string, THREE.Uniform>([
        ["uProjInv", new THREE.Uniform(new THREE.Matrix4())],
        ["uCamWorld", new THREE.Uniform(new THREE.Matrix4())],
        ["uCamPos", new THREE.Uniform(new THREE.Vector3())],
        ["uSunDir", new THREE.Uniform(sunDir.clone())],
        ["uSunColor", new THREE.Uniform(sunColor.clone())],
        ["uFogColor", new THREE.Uniform(new THREE.Color("#c9956a"))],
        ["uDensity", new THREE.Uniform(0.0045)],
        ["uHeightFalloff", new THREE.Uniform(0.07)],
        ["uFogTime", new THREE.Uniform(0)],
        ["uFogSteps", new THREE.Uniform(18)],
        ["uNoise", new THREE.Uniform(createFogNoiseTexture())],
      ]),
    });
    this.camera = camera;
  }
  set density(v: number) {
    this.uniforms.get("uDensity")!.value = v;
  }
  get density(): number {
    return this.uniforms.get("uDensity")!.value as number;
  }
  update(
    _renderer: THREE.WebGLRenderer,
    _inputBuffer: THREE.WebGLRenderTarget,
    deltaTime = 0.016,
  ) {
    const cam = this.camera;
    (this.uniforms.get("uProjInv")!.value as THREE.Matrix4).copy(
      cam.projectionMatrixInverse,
    );
    (this.uniforms.get("uCamWorld")!.value as THREE.Matrix4).copy(
      cam.matrixWorld,
    );
    (
      this.uniforms.get("uCamPos")!.value as THREE.Vector3
    ).setFromMatrixPosition(cam.matrixWorld);
    this.uniforms.get("uFogTime")!.value =
      (this.uniforms.get("uFogTime")!.value as number) + deltaTime;
  }
}

export interface PostFXOptions {
  ao: boolean;
  smaa: boolean;
}

export class PostFX {
  composer: EffectComposer;
  fog: VolumetricFogEffect;
  bloom: BloomEffect;
  ao: N8AOPostPass | null = null;
  tone: ToneMappingEffect;
  fogPass: EffectPass;
  bloomPass: EffectPass;
  colorPass: EffectPass;
  aaPass: EffectPass | null = null;

  constructor(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    sunDir: THREE.Vector3,
    sunColor: THREE.Color,
    opts: PostFXOptions,
  ) {
    const size = renderer.getSize(new THREE.Vector2());
    this.composer = new EffectComposer(renderer, {
      frameBufferType: THREE.HalfFloatType,
      multisampling: 0,
    });
    this.composer.addPass(new RenderPass(scene, camera));

    if (opts.ao) {
      // Ambient occlusion darkens every gap between panels, wheels and ground
      this.ao = new N8AOPostPass(scene, camera, size.x, size.y);
      this.ao.configuration.aoRadius = 1.6;
      this.ao.configuration.distanceFalloff = 0.8;
      this.ao.configuration.intensity = 2.0;
      this.ao.configuration.halfRes = true;
      this.ao.configuration.color = new THREE.Color(0x120a05);
      this.ao.configuration.transparencyAware = false;
      this.ao.setQualityMode("Low");
      this.composer.addPass(this.ao);
    }

    this.fog = new VolumetricFogEffect(camera, sunDir, sunColor);
    this.fogPass = new EffectPass(camera, this.fog);
    this.composer.addPass(this.fogPass);

    // Emissive bloom (HDR threshold so only nitro flames, lights & sun glints glow)
    this.bloom = new BloomEffect({
      intensity: 0.73,
      luminanceThreshold: 1.15,
      luminanceSmoothing: 0.3,
      mipmapBlur: true,
      radius: 0.7,
    });
    // ACES filmic tone curve
    this.tone = new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC });
    this.bloomPass = new EffectPass(camera, this.bloom);
    this.composer.addPass(this.bloomPass);
    this.colorPass = new EffectPass(camera, this.tone);
    this.composer.addPass(this.colorPass);

    if (opts.smaa) {
      this.aaPass = new EffectPass(
        camera,
        new SMAAEffect({ preset: SMAAPreset.HIGH }),
      );
      this.composer.addPass(this.aaPass);
    }
  }

  setSize(w: number, h: number) {
    this.composer.setSize(w, h);
  }

  render(dt: number) {
    this.composer.render(dt);
  }

  dispose() {
    this.composer.dispose();
  }
}
