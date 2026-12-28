import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import type { GraphicsQuality } from '../config/GameConfig';

export interface ColorGradingSettings {
  exposure: number; // 0.65 - 1.35 (default 0.96)
  contrast: number; // 0.85 - 1.25 (default 1.04)
  saturation: number; // 0.70 - 1.35 (default 1.06)
  temperature: number; // -0.25 (cool) to +0.25 (warm), default 0.0
}

export const DEFAULT_COLOR_GRADING: ColorGradingSettings = {
  exposure: 0.96,
  contrast: 1.04,
  saturation: 1.06,
  temperature: 0.0,
};

const ColorGradingShader = {
  uniforms: {
    tDiffuse: { value: null },
    uContrast: { value: DEFAULT_COLOR_GRADING.contrast },
    uSaturation: { value: DEFAULT_COLOR_GRADING.saturation },
    uTemperature: { value: DEFAULT_COLOR_GRADING.temperature },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uContrast;
    uniform float uSaturation;
    uniform float uTemperature;
    varying vec2 vUv;

    void main() {
      vec4 tex = texture2D(tDiffuse, vUv);
      vec3 col = tex.rgb;

      col.r *= 1.0 + uTemperature * 0.22;
      col.b *= 1.0 - uTemperature * 0.22;

      float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(lum), col, uSaturation);

      col = (col - 0.5) * uContrast + 0.5;
      gl_FragColor = vec4(clamp(col, 0.0, 1.0), tex.a);
    }
  `,
};

export function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export class GameRenderer {
  public readonly renderer: THREE.WebGLRenderer;
  public readonly isSoftwareGl: boolean;

  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private gradingPass: ShaderPass | null = null;
  private usePostProcessing = false;
  private colorGrading: ColorGradingSettings = { ...DEFAULT_COLOR_GRADING };

  constructor(container: HTMLElement, width: number, height: number) {
    this.isSoftwareGl = detectSoftwareWebGL();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });

    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = this.colorGrading.exposure;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.appendChild(this.renderer.domElement);
  }

  public getColorGrading(): ColorGradingSettings {
    return { ...this.colorGrading };
  }

  public setColorGrading(partial: Partial<ColorGradingSettings>): void {
    this.colorGrading = { ...this.colorGrading, ...partial };
    this.renderer.toneMappingExposure = THREE.MathUtils.clamp(
      this.colorGrading.exposure,
      0.65,
      1.35,
    );
    if (this.gradingPass) {
      this.gradingPass.uniforms.uContrast.value = this.colorGrading.contrast;
      this.gradingPass.uniforms.uSaturation.value = this.colorGrading.saturation;
      this.gradingPass.uniforms.uTemperature.value = this.colorGrading.temperature;
    }
  }

  public configurePostProcessing(
    scene: THREE.Scene,
    camera: THREE.Camera,
    width: number,
    height: number,
    quality: GraphicsQuality,
  ): void {
    if (this.isSoftwareGl || quality !== 'high') {
      this.usePostProcessing = false;
      this.renderer.setPixelRatio(
        this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, quality === 'high' ? 2 : 1.25),
      );
      return;
    }

    if (!this.composer) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(scene, camera));
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(Math.floor(width * 0.5), Math.floor(height * 0.5)),
        0.22,
        0.24,
        1.25,
      );
      this.composer.addPass(this.bloomPass);
      this.gradingPass = new ShaderPass(ColorGradingShader);
      this.composer.addPass(this.gradingPass);
      // OutputPass must remain last so tone mapping and sRGB conversion happen
      // after grading, not before it.
      this.composer.addPass(new OutputPass());
      this.setColorGrading(this.colorGrading);
    }

    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.composer.setSize(width, height);
    this.usePostProcessing = true;
  }

  public render(scene: THREE.Scene, camera: THREE.Camera): void {
    if (this.usePostProcessing && this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(scene, camera);
    }
  }

  public resize(width: number, height: number): void {
    this.renderer.setSize(width, height);
    if (this.composer) {
      this.composer.setSize(width, height);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(Math.floor(width * 0.5), Math.floor(height * 0.5));
    }
  }

  public getMaxAnisotropy(): number {
    return this.renderer.capabilities.getMaxAnisotropy();
  }

  public dispose(): void {
    this.composer?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement) {
      this.renderer.domElement.parentElement.removeChild(this.renderer.domElement);
    }
  }
}
