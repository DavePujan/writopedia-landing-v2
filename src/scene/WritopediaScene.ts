import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import {
  BACKGROUND_PLANE_TRACKS,
  CAMERA_TRACKS,
  LIGHT_TRACKS,
  SILK_WAVE_TRACKS,
  TWISTER_HERO_TRACKS,
  TWISTER_VORTEX_TRACKS,
  sampleTrack,
} from './keyframes';
import { createPostProcessing } from './postprocessing';

function createStudioEnvironment(
  renderer: THREE.WebGLRenderer,
  bgColor = '#09090b',
  boost = 1.0
): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(bgColor);

  const panelGeo = new THREE.PlaneGeometry(1, 1);
  const addSoftbox = (
    color: string,
    intensity: number,
    pos: [number, number, number],
    rot: [number, number, number],
    scale: [number, number, number]
  ) => {
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color).multiplyScalar(intensity * boost),
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(panelGeo, mat);
    mesh.position.set(...pos);
    mesh.rotation.set(...rot);
    mesh.scale.set(...scale);
    envScene.add(mesh);
  };

  addSoftbox('#f0f6ff', 3.0, [0, 8, 2], [Math.PI / 2, 0, 0], [10, 5, 1]);
  addSoftbox('#e5f0f6', 2.4, [8, 3, 5], [0, -Math.PI / 3, 0], [5, 7, 1]);
  addSoftbox('#ffdce4', 1.6, [-8, 1.5, 4], [0, Math.PI / 3, 0], [5, 6, 1]);
  addSoftbox('#ffffff', 1.8, [-3, -6, 4], [-Math.PI / 2.4, 0, 0], [7, 4, 1]);
  addSoftbox('#d8e8f8', 1.3, [0, 2, -9], [0, 0, 0], [12, 5, 1]);

  const rt = pmrem.fromScene(envScene, 0.04);
  panelGeo.dispose();
  envScene.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.material instanceof THREE.Material) {
      obj.material.dispose();
    }
  });
  pmrem.dispose();
  return rt.texture;
}

/** Creates a soft studio radial vignette backdrop texture matching shot-00.png */
function createStudioBackdropTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(256, 210, 20, 256, 256, 360);
  grad.addColorStop(0, '#dadadd');
  grad.addColorStop(0.5, '#b6b8bb');
  grad.addColorStop(1, '#8c8e91');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class WritopediaScene {
  private canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private cameraRig: THREE.Group;
  private camera: THREE.PerspectiveCamera;
  private post: ReturnType<typeof createPostProcessing>;
  private envTexture: THREE.Texture;
  private heroEnvTexture: THREE.Texture;
  private bgTexture: THREE.CanvasTexture;

  private bgPlane: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private topRightLight: THREE.PointLight;
  private pointLight1: THREE.PointLight;
  private pointLight2: THREE.PointLight;
  private pointLight3: THREE.PointLight;
  private waveKeyLight: THREE.DirectionalLight;
  private heroRimLight: THREE.DirectionalLight;

  private twisterHero: THREE.Group | null = null;
  private twisterHeroMat: THREE.MeshPhysicalMaterial | null = null;
  private twisterHeroMixer: THREE.AnimationMixer | null = null;

  private silkWave: THREE.Group | null = null;
  private silkWaveMat: THREE.MeshPhysicalMaterial | null = null;
  private silkWaveMixer: THREE.AnimationMixer | null = null;

  private twisterVortex: THREE.Group | null = null;
  private twisterVortexMat: THREE.MeshPhysicalMaterial | null = null;

  private clock = new THREE.Clock();
  private rafId: number | null = null;
  private scrollProgress = 0;
  private targetMouse = new THREE.Vector2(0.5, 0.5);
  private smoothMouse = new THREE.Vector2(0.5, 0.5);
  private lastWidth = 0;
  private lastHeight = 0;
  private wasAllHidden = false;
  private isDisposed = false;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: false,
      powerPreference: 'high-performance',
    });
    const isMobile = window.innerWidth < 768;
    this.renderer.setPixelRatio(
      isMobile ? Math.min(window.devicePixelRatio, 1.25) : Math.min(window.devicePixelRatio, 2)
    );
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#000000');
    this.scene.fog = new THREE.Fog('#000000', 10, 20);

    this.envTexture = createStudioEnvironment(this.renderer);
    this.heroEnvTexture = createStudioEnvironment(this.renderer, '#7c818a', 0.9);
    this.scene.environment = this.envTexture;

    this.cameraRig = new THREE.Group();
    this.scene.add(this.cameraRig);

    this.camera = new THREE.PerspectiveCamera(
      30,
      window.innerWidth / Math.max(1, window.innerHeight),
      0.1,
      1000
    );
    this.camera.position.set(0, -0.0214, 8.3919);
    this.cameraRig.add(this.camera);

    // Ambient + 4 keyframed ice-blue point lights + directional highlight for wave drapery
    const ambient = new THREE.AmbientLight('#ffffff', 1.4);
    this.scene.add(ambient);

    this.topRightLight = new THREE.PointLight('#e5f0f6', 10, 35.38, 1.77);
    this.pointLight1 = new THREE.PointLight('#e5f0f6', 17.49, 6.75, 0.33);
    this.pointLight2 = new THREE.PointLight('#e5f0f6', 25, 50.91, 0.22);
    this.pointLight3 = new THREE.PointLight('#e5f0f6', 25, 38.18, 0.99);
    this.waveKeyLight = new THREE.DirectionalLight('#ffdbe4', 0);
    this.waveKeyLight.position.set(4.5, 3.2, 6.0);
    this.heroRimLight = new THREE.DirectionalLight('#f4f7fc', 0.55);
    this.heroRimLight.position.set(-2.5, 3.5, 5.0);
    this.scene.add(
      this.topRightLight,
      this.pointLight1,
      this.pointLight2,
      this.pointLight3,
      this.waveKeyLight,
      this.heroRimLight
    );

    // Studio backdrop plane (exempt from distance fog, fades cleanly from gray -> charcoal -> black)
    this.bgTexture = createStudioBackdropTexture();
    const planeGeo = new THREE.PlaneGeometry(1, 1);
    const planeMat = new THREE.MeshBasicMaterial({
      map: this.bgTexture,
      color: new THREE.Color('#ffffff'),
      transparent: true,
      opacity: 1,
      fog: false,
      depthWrite: false,
    });
    this.bgPlane = new THREE.Mesh(planeGeo, planeMat);
    this.bgPlane.position.set(0, 0, -9.9019);
    this.bgPlane.scale.set(26.9809, 15.4459, 1);
    this.scene.add(this.bgPlane);

    this.post = createPostProcessing(this.renderer, this.scene, this.camera);

    this.handleResize();
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('pointermove', this.handlePointerMove, { passive: true });
  }

  async loadModels(): Promise<void> {
    const loader = new GLTFLoader();
    const dracoLoader = new DRACOLoader();
    dracoLoader.setDecoderPath('/draco/');
    loader.setDRACOLoader(dracoLoader);
    loader.setMeshoptDecoder(MeshoptDecoder);

    let heroGltf, waveGltf, vortexGltf;
    try {
      [heroGltf, waveGltf, vortexGltf] = await Promise.all([
        loader.loadAsync('/models/twrilling-twister-v4-optimize.glb'),
        loader.loadAsync('/models/wavy-gradient-one-v8-optimize.glb'),
        loader.loadAsync('/models/twrilling-twister-v5-optimize.glb'),
      ]);
    } finally {
      dracoLoader.dispose();
    }

    if (this.isDisposed) return;

    // 1. Primary Model Twister
    this.twisterHero = heroGltf.scene;
    this.twisterHero.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        this.twisterHeroMat = new THREE.MeshPhysicalMaterial({
          color: new THREE.Color('#be123c'),
          roughness: 0.32,
          metalness: 0.82,
          clearcoat: 0.9,
          clearcoatRoughness: 0.2638,
          sheen: 0.65,
          sheenRoughness: 0.3,
          sheenColor: new THREE.Color('#afc6df'),
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.88,
          depthWrite: false,
          envMap: this.heroEnvTexture,
          envMapIntensity: 0.8,
        });
        obj.material = this.twisterHeroMat;
      }
    });
    this.scene.add(this.twisterHero);

    if (heroGltf.animations.length > 0) {
      this.twisterHeroMixer = new THREE.AnimationMixer(this.twisterHero);
      const action = this.twisterHeroMixer.clipAction(heroGltf.animations[0]);
      action.timeScale = 0.7;
      action.play();
    }

    // 2. Secondary Model Wave (native Plane_044 morph-animated wave)
    this.silkWave = waveGltf.scene;
    this.silkWave.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        this.silkWaveMat = new THREE.MeshPhysicalMaterial({
          color: new THREE.Color('#e11d48'),
          roughness: 0.5432,
          metalness: 0.3997,
          clearcoat: 1.0,
          clearcoatRoughness: 0.4969,
          sheen: 0.303,
          sheenRoughness: 0.3045,
          sheenColor: new THREE.Color('#ffd6e2'),
          side: THREE.FrontSide,
          transparent: true,
          opacity: 0,
          envMapIntensity: 1.35,
          fog: false,
        });
        obj.material = this.silkWaveMat;
      }
    });
    this.silkWave.position.set(0, 0, 25.8145);
    this.silkWave.rotation.set(0, Math.PI / 2, Math.PI / 2);
    this.silkWave.scale.set(2.32526, 14.37686, 2.32526);
    this.silkWave.visible = false;
    this.scene.add(this.silkWave);

    if (waveGltf.animations.length > 0) {
      this.silkWaveMixer = new THREE.AnimationMixer(this.silkWave);
      const action = this.silkWaveMixer.clipAction(waveGltf.animations[0]);
      action.timeScale = 0.07;
      action.play();
    }

    // 3. Third Model Twister Clone (vortex at Ready to Scale & Footer)
    this.twisterVortex = vortexGltf.scene;
    this.twisterVortex.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        this.twisterVortexMat = new THREE.MeshPhysicalMaterial({
          color: new THREE.Color('#e11d48'),
          roughness: 0.3457,
          metalness: 0.8963,
          clearcoat: 1.0,
          clearcoatRoughness: 0.2464,
          sheen: 0.6025,
          sheenRoughness: 0.2606,
          sheenColor: new THREE.Color('#d2ebff'),
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0,
          envMapIntensity: 0.85,
        });
        obj.material = this.twisterVortexMat;
      }
    });
    this.twisterVortex.position.set(0, -0.0989, -16.7167);
    this.twisterVortex.rotation.set(Math.PI / 2, 0, 0);
    this.twisterVortex.visible = false;
    this.scene.add(this.twisterVortex);

    this.applyScrollState(this.scrollProgress);
  }

  setScrollProgress(progress: number): void {
    this.scrollProgress = Math.max(0, Math.min(1, progress));
  }

  start(): void {
    if (this.rafId !== null) return;
    this.clock.start();
    const tick = () => {
      if (this.isDisposed) return;
      const dt = Math.min(0.05, this.clock.getDelta());
      const elapsed = this.clock.elapsedTime;

      if (this.twisterHeroMixer) this.twisterHeroMixer.update(dt);
      if (this.silkWaveMixer) this.silkWaveMixer.update(dt);

      if (this.twisterVortex && this.twisterVortex.visible) {
        this.twisterVortex.rotation.z = Math.sin(elapsed * 0.35) * 0.08;
      }

      const damp = 1 - Math.exp(-5.0 * dt);
      this.smoothMouse.lerp(this.targetMouse, damp);

      const maxRot = 0.01745329;
      const targetRotY = (this.smoothMouse.x - 0.5) * -2 * maxRot;
      const targetRotX = (this.smoothMouse.y - 0.5) * 2 * maxRot;
      this.cameraRig.rotation.y += (targetRotY - this.cameraRig.rotation.y) * damp;
      this.cameraRig.rotation.x += (targetRotX - this.cameraRig.rotation.x) * damp;

      this.post.compositePass.uniforms.uMouse.value.copy(this.smoothMouse);
      this.post.compositePass.uniforms.uTime.value = elapsed;

      this.applyScrollState(this.scrollProgress);

      const anyVisible =
        this.bgPlane.visible ||
        Boolean(this.twisterHero?.visible) ||
        Boolean(this.silkWave?.visible) ||
        Boolean(this.twisterVortex?.visible);

      if (anyVisible || !this.wasAllHidden) {
        this.post.composer.render();
      }
      this.wasAllHidden = !anyVisible;

      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private applyScrollState(scrollNorm: number): void {
    const p = scrollNorm * 0.5;
    const isMobile = window.innerWidth < 768;

    this.cameraRig.position.z = sampleTrack(CAMERA_TRACKS.rigPosZ, p);
    this.camera.position.y = sampleTrack(
      isMobile ? CAMERA_TRACKS.mobilePosY : CAMERA_TRACKS.desktopPosY,
      p
    );
    this.camera.position.z = sampleTrack(
      isMobile ? CAMERA_TRACKS.mobilePosZ : CAMERA_TRACKS.desktopPosZ,
      p
    );

    // Background plane fades smoothly from studio gray (p=0..0.06) to charcoal (p=0.085) to black (p=0.125)
    const bgZ = sampleTrack(BACKGROUND_PLANE_TRACKS.posZ, p);
    this.bgPlane.position.z = bgZ;
    const bgFade = 1 - THREE.MathUtils.smoothstep(p, 0.03, 0.125);
    this.bgPlane.material.opacity = bgFade;
    this.bgPlane.visible = bgFade > 0.01;

    // Lights
    this.topRightLight.position.set(
      sampleTrack(LIGHT_TRACKS.topRight.posX, p),
      sampleTrack(LIGHT_TRACKS.topRight.posY, p),
      sampleTrack(LIGHT_TRACKS.topRight.posZ, p)
    );
    this.topRightLight.intensity = sampleTrack(LIGHT_TRACKS.topRight.intensity, p);
    this.topRightLight.distance = sampleTrack(LIGHT_TRACKS.topRight.distance, p);
    this.topRightLight.decay = sampleTrack(LIGHT_TRACKS.topRight.decay, p);

    this.pointLight1.position.set(
      sampleTrack(LIGHT_TRACKS.point1.posX, p),
      sampleTrack(LIGHT_TRACKS.point1.posY, p),
      sampleTrack(LIGHT_TRACKS.point1.posZ, p)
    );
    this.pointLight2.position.set(
      sampleTrack(LIGHT_TRACKS.point2.posX, p),
      sampleTrack(LIGHT_TRACKS.point2.posY, p),
      sampleTrack(LIGHT_TRACKS.point2.posZ, p)
    );
    this.pointLight3.position.set(
      sampleTrack(LIGHT_TRACKS.point3.posX, p),
      sampleTrack(LIGHT_TRACKS.point3.posY, p),
      sampleTrack(LIGHT_TRACKS.point3.posZ, p)
    );
    this.pointLight3.intensity = sampleTrack(LIGHT_TRACKS.point3.intensity, p);

    // Transition post-processing smoothly from luminous Hero studio blur to moody Wave/Vortex grading
    const heroFactor = 1 - THREE.MathUtils.smoothstep(p, 0.10, 0.20);
    if (this.post.compositePass.uniforms.uHeroFactor) {
      this.post.compositePass.uniforms.uHeroFactor.value = heroFactor;
    }
    this.heroRimLight.intensity = heroFactor * 0.55;

    // Primary Model Twister
    if (this.twisterHero && this.twisterHeroMat) {
      const visible = p <= 0.192;
      this.twisterHero.visible = visible;
      if (visible) {
        this.twisterHero.position.set(
          sampleTrack(TWISTER_HERO_TRACKS.posX, p),
          sampleTrack(TWISTER_HERO_TRACKS.posY, p),
          sampleTrack(TWISTER_HERO_TRACKS.posZ, p)
        );
        this.twisterHero.rotation.set(
          sampleTrack(TWISTER_HERO_TRACKS.rotX, p),
          sampleTrack(TWISTER_HERO_TRACKS.rotY, p),
          sampleTrack(TWISTER_HERO_TRACKS.rotZ, p)
        );
        this.twisterHero.scale.set(
          sampleTrack(TWISTER_HERO_TRACKS.scaleX, p),
          sampleTrack(TWISTER_HERO_TRACKS.scaleY, p),
          sampleTrack(TWISTER_HERO_TRACKS.scaleZ, p)
        );
        this.twisterHeroMat.roughness = sampleTrack(TWISTER_HERO_TRACKS.material.roughness, p);
        this.twisterHeroMat.opacity = sampleTrack(TWISTER_HERO_TRACKS.material.opacity, p) * 0.88;
        this.twisterHeroMat.metalness =
          sampleTrack(TWISTER_HERO_TRACKS.material.metalness, p) * 0.92;
        this.twisterHeroMat.sheen = sampleTrack(TWISTER_HERO_TRACKS.material.sheen, p);
        this.twisterHeroMat.sheenRoughness = sampleTrack(
          TWISTER_HERO_TRACKS.material.sheenRoughness,
          p
        );
        this.twisterHeroMat.clearcoatRoughness = sampleTrack(
          TWISTER_HERO_TRACKS.material.clearcoatRoughness,
          p
        );
      }
    }

    // Secondary Model Wave
    if (this.silkWave && this.silkWaveMat) {
      const waveOpacity = sampleTrack(SILK_WAVE_TRACKS.opacity, p);
      this.silkWave.visible = waveOpacity > 0.005;
      this.waveKeyLight.intensity = this.silkWave.visible ? waveOpacity * 1.8 : 0;
      if (this.silkWave.visible) {
        this.silkWave.position.z = sampleTrack(SILK_WAVE_TRACKS.posZ, p);
        this.silkWaveMat.opacity = waveOpacity;
      }
    }

    // Third Model Twister Clone
    if (this.twisterVortex && this.twisterVortexMat) {
      const vortexOpacity = sampleTrack(TWISTER_VORTEX_TRACKS.opacity, p);
      this.twisterVortex.visible = p >= 0.404 && vortexOpacity > 0.005;
      if (this.twisterVortex.visible) {
        this.twisterVortex.position.set(
          0,
          -0.0989,
          sampleTrack(TWISTER_VORTEX_TRACKS.posZ, p)
        );
        this.twisterVortex.rotation.set(
          Math.PI / 2,
          sampleTrack(TWISTER_VORTEX_TRACKS.rotY, p),
          0
        );
        this.twisterVortex.scale.set(
          sampleTrack(TWISTER_VORTEX_TRACKS.scaleX, p),
          sampleTrack(TWISTER_VORTEX_TRACKS.scaleY, p),
          sampleTrack(TWISTER_VORTEX_TRACKS.scaleZ, p)
        );
        this.twisterVortexMat.opacity = vortexOpacity;
      }
    }
  }

  private handlePointerMove = (e: PointerEvent) => {
    this.targetMouse.x = e.clientX / Math.max(1, window.innerWidth);
    this.targetMouse.y = 1.0 - e.clientY / Math.max(1, window.innerHeight);
  };

  private handleResize = () => {
    const w = window.innerWidth;
    const h = Math.max(1, window.innerHeight);
    const isMobile = w < 768;

    // Ignore mobile browser toolbar collapse/expand height jitter during touch scrolling
    if (isMobile && w === this.lastWidth && Math.abs(h - this.lastHeight) < 160) {
      return;
    }
    this.lastWidth = w;
    this.lastHeight = h;

    this.camera.aspect = w / h;
    this.camera.zoom = isMobile ? 0.7 : 1.0;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(
      isMobile ? Math.min(window.devicePixelRatio, 1.25) : Math.min(window.devicePixelRatio, 2)
    );
    this.renderer.setSize(w, h);
    this.post.resize(w, h);
    if (this.post.compositePass.uniforms.uSampleLimit) {
      this.post.compositePass.uniforms.uSampleLimit.value = isMobile ? 12 : 32;
    }
  };

  dispose(): void {
    this.isDisposed = true;
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('pointermove', this.handlePointerMove);

    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry?.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material?.dispose();
        }
      }
    });
    this.bgTexture.dispose();
    this.envTexture.dispose();
    this.heroEnvTexture.dispose();
    this.post.dispose();
    this.renderer.dispose();
  }
}
