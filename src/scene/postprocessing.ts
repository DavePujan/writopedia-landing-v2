import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

/**
 * Single-pass composite post-processing shader:
 * - Smooth 2D Vogel-disk optical radial blur outside mouse focus radius (zero ring ghosts)
 * - Subtle saturation & contrast grading
 * - Film grain noise
 * - Soft edge vignette
 */
const RadialBlurCompositeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uMouse: { value: new THREE.Vector2(0.5, 0.5) },
    uAspect: { value: 16 / 9 },
    uHeroFactor: { value: 1.0 },
    uSampleLimit: { value: 32 },
    uRadius: { value: 0.14 },
    uBlurStrength: { value: 0.045 },
    uTime: { value: 0 },
    uNoiseOpacity: { value: 0.11 },
    uVignetteOffset: { value: 0.2048 },
    uVignetteOpacity: { value: 0.42 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec2 uMouse;
    uniform float uAspect;
    uniform float uHeroFactor;
    uniform float uSampleLimit;
    uniform float uRadius;
    uniform float uBlurStrength;
    uniform float uTime;
    uniform float uNoiseOpacity;
    uniform float uVignetteOffset;
    uniform float uVignetteOpacity;
    varying vec2 vUv;

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    void main() {
      vec4 baseColor = texture2D(tDiffuse, vUv);
      vec2 deltaMouse = vUv - uMouse;
      float heroAspect = max(1.0, uAspect * 0.72);
      float aspectScale = mix(uAspect, heroAspect, uHeroFactor);
      float dist = length(vec2(deltaMouse.x * aspectScale, deltaMouse.y));
      float activeRadius = mix(uRadius, 0.06, uHeroFactor);
      float activeStrength = mix(uBlurStrength, 0.2, uHeroFactor);
      float maxCap = mix(0.032, 0.075, uHeroFactor);
      vec4 color;

      if (dist <= activeRadius) {
        color = baseColor;
      } else {
        vec4 blurred = vec4(0.0);
        float totalWeight = 0.0;
        const int SAMPLES = 32;
        const float GOLDEN_ANGLE = 2.39996323;
        float maxRadius = min(maxCap, activeStrength * (dist - activeRadius));
        float sigma = max(maxRadius * 0.48, 0.0001);
        float sampleCount = max(1.0, uSampleLimit);
        for (int i = 0; i < 32; i++) {
          if (i >= int(sampleCount)) break;
          float t = (float(i) + 0.5) / sampleCount;
          float r = sqrt(t) * maxRadius;
          float angle = float(i) * GOLDEN_ANGLE;
          vec2 offset = vec2(cos(angle) / uAspect, sin(angle)) * r;
          vec2 sampleUv = clamp(vUv + offset, 0.001, 0.999);
          float w = mix(1.0 - t * 0.45, exp(-0.5 * (r * r) / (sigma * sigma)), uHeroFactor);
          blurred += texture2D(tDiffuse, sampleUv) * w;
          totalWeight += w;
        }
        color = blurred / max(totalWeight, 0.0001);
      }

      // Subtle desaturation (-0.08..-0.10)
      float luma = dot(color.rgb, vec3(0.2126, 0.7152, 0.0722));
      color.rgb = mix(vec3(luma), color.rgb, mix(0.92, 0.90, uHeroFactor));

      // Vignette (soft studio edge in hero, deeper moody edge in darker sections)
      vec2 vigUv = (vUv - 0.5) * 2.0;
      float vigDist = length(vigUv);
      float vigStart = mix(0.45, 0.55, uHeroFactor) + uVignetteOffset;
      float vigEnd = mix(1.55, 1.65, uHeroFactor);
      float vig = smoothstep(vigStart, vigEnd, vigDist);
      float vigDark = mix(0.8, 0.62, uHeroFactor);
      float vigOpacity = mix(uVignetteOpacity, 0.22, uHeroFactor);
      color.rgb = mix(color.rgb, color.rgb * (1.0 - vig * vigDark), vigOpacity);

      // Film grain: SoftLight in hero, original crisp velvet grain in wave/vortex
      float g = hash12(vUv * 1200.0 + fract(uTime * 17.0) * 100.0);
      vec3 rawGrain = clamp(color.rgb + (g - 0.5) * uNoiseOpacity, 0.0, 1.0);
      vec3 softLight = mix(
        color.rgb - (1.0 - 2.0 * g) * color.rgb * (1.0 - color.rgb),
        color.rgb + (2.0 * g - 1.0) * (sqrt(max(color.rgb, vec3(0.0))) - color.rgb),
        step(0.5, g)
      );
      vec3 softGrain = clamp(mix(color.rgb, softLight, 0.16), 0.0, 1.0);
      color.rgb = mix(rawGrain, softGrain, uHeroFactor);

      gl_FragColor = vec4(color.rgb, 1.0);
    }
  `,
};

export function createPostProcessing(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera
) {
  const composer = new EffectComposer(renderer);
  const renderPass = new RenderPass(scene, camera);
  const compositePass = new ShaderPass(RadialBlurCompositeShader);

  composer.addPass(renderPass);
  composer.addPass(compositePass);

  return {
    composer,
    compositePass,
    resize(width: number, height: number) {
      composer.setSize(width, height);
      compositePass.uniforms.uAspect.value = width / Math.max(1, height);
    },
    dispose() {
      composer.dispose();
    },
  };
}
