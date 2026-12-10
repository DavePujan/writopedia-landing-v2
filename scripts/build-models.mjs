import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';

if (typeof globalThis.FileReader === 'undefined') {
  globalThis.FileReader = class FileReader {
    readAsArrayBuffer(blob) {
      blob.arrayBuffer().then((buf) => {
        this.result = buf;
        if (typeof this.onloadend === 'function') this.onloadend({ target: this });
        if (typeof this.onload === 'function') this.onload({ target: this });
      });
    }
    readAsDataURL(blob) {
      blob.arrayBuffer().then((buf) => {
        const b64 = Buffer.from(buf).toString('base64');
        this.result = `data:${blob.type || 'application/octet-stream'};base64,${b64}`;
        if (typeof this.onloadend === 'function') this.onloadend({ target: this });
        if (typeof this.onload === 'function') this.onload({ target: this });
      });
    }
  };
}

const OUT_DIR = path.resolve('public/models');
fs.mkdirSync(OUT_DIR, { recursive: true });

function exportGLB(root, animations, outFile) {
  return new Promise((resolve, reject) => {
    const exporter = new GLTFExporter();
    exporter.parse(
      root,
      (result) => {
        const buf = Buffer.from(result);
        fs.writeFileSync(outFile, buf);
        console.log(`Exported ${path.basename(outFile)} (${(buf.length / 1024).toFixed(1)} KB)`);
        resolve();
      },
      (err) => reject(err),
      { binary: true, animations }
    );
  });
}

function buildParametricGrid(uSegs, vSegs, closedU, closedV, evalFn) {
  const cols = uSegs + 1;
  const rows = vSegs + 1;
  const positions = new Float32Array(cols * rows * 3);
  const indices = [];

  for (let iv = 0; iv < rows; iv++) {
    const v = iv / vSegs;
    for (let iu = 0; iu < cols; iu++) {
      const u = iu / uSegs;
      const [x, y, z] = evalFn(u, v);
      const idx = (iv * cols + iu) * 3;
      positions[idx] = x;
      positions[idx + 1] = y;
      positions[idx + 2] = z;
    }
  }

  for (let iv = 0; iv < vSegs; iv++) {
    for (let iu = 0; iu < uSegs; iu++) {
      const a = iv * cols + iu;
      const b = iv * cols + (iu + 1);
      const c = (iv + 1) * cols + iu;
      const d = (iv + 1) * cols + (iu + 1);
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  if (closedU || closedV) {
    const norm = geo.getAttribute('normal');
    if (closedU) {
      for (let iv = 0; iv < rows; iv++) {
        const i0 = iv * cols;
        const i1 = iv * cols + uSegs;
        const nx = norm.getX(i0) + norm.getX(i1);
        const ny = norm.getY(i0) + norm.getY(i1);
        const nz = norm.getZ(i0) + norm.getZ(i1);
        const len = Math.hypot(nx, ny, nz) || 1;
        norm.setXYZ(i0, nx / len, ny / len, nz / len);
        norm.setXYZ(i1, nx / len, ny / len, nz / len);
      }
    }
    if (closedV) {
      for (let iu = 0; iu < cols; iu++) {
        const i0 = iu;
        const i1 = vSegs * cols + iu;
        const nx = norm.getX(i0) + norm.getX(i1);
        const ny = norm.getY(i0) + norm.getY(i1);
        const nz = norm.getZ(i0) + norm.getZ(i1);
        const len = Math.hypot(nx, ny, nz) || 1;
        norm.setXYZ(i0, nx / len, ny / len, nz / len);
        norm.setXYZ(i1, nx / len, ny / len, nz / len);
      }
    }
    norm.needsUpdate = true;
  }

  return geo;
}

/**
 * 1. twister-hero.glb
 * Smooth sculpted crimson-rose Mobius/helical torus with delicate concentric micro-flutes
 * and an inner folded crescent notch matching shot-00.png.
 */
async function buildTwisterHero() {
  const geo = buildParametricGrid(220, 110, true, true, (u, v) => {
    const theta = u * Math.PI * 2;
    const phi = v * Math.PI * 2;

    // Gentle 1-turn Mobius-style twist with smooth sculptural lobe flare
    const twist = theta * 1.0 + 0.55 * Math.sin(theta + 0.4);
    const p = phi + twist;

    // Delicate micro-ribbing concentrated on outer sculpted crest (soft & silky, not harsh)
    const crestMask = Math.pow(Math.max(0, Math.sin(phi + 0.4)), 2.2);
    const microRibs = 0.011 * Math.sin(phi * 48.0 + Math.sin(theta) * 1.2) * crestMask;

    // Sculpted asymmetrical crescent cross-section
    const lobe = 0.085 * Math.cos(2.0 * p - 0.3) + 0.03 * Math.sin(3.0 * p);
    const majorR = 0.76 + 0.08 * Math.cos(theta - 0.7) - 0.045 * Math.cos(2.0 * theta);
    const rx = (0.37 + lobe + microRibs) * (0.94 + 0.14 * Math.sin(theta + 0.6));
    const ry = (0.23 + 0.6 * lobe + microRibs) * (0.92 + 0.16 * Math.cos(theta - 0.2));

    const r = majorR + Math.cos(p) * rx;
    const x = r * Math.cos(theta);
    const z = r * Math.sin(theta);
    const y = Math.sin(p) * ry + 0.11 * Math.sin(theta * 2.0 - 0.3);

    return [x, y, z];
  });

  const mat = new THREE.MeshPhysicalMaterial({
    name: 'Metal First',
    color: new THREE.Color('#c81942'),
    roughness: 0.29,
    metalness: 0.72,
    clearcoat: 0.85,
    clearcoatRoughness: 0.24,
    sheen: 0.7,
    sheenRoughness: 0.28,
    sheenColor: new THREE.Color('#f7c6d4'),
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.92,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'SHAPE_ONE';
  mesh.position.set(0.0047, -0.0237, 0.0163);
  mesh.quaternion.set(-0.00335, -0.75479, -0.01228, 0.65585).normalize();
  mesh.scale.set(1.0472, 3.4255, 1.0558);

  const rotat = new THREE.Group();
  rotat.name = 'ROTAT';
  rotat.add(mesh);

  const empty = new THREE.Group();
  empty.name = 'Empty_019';
  empty.quaternion.set(0.70172, 0, 0, 0.71246).normalize();
  empty.scale.set(1.0328, 1.0328, 1.0328);
  empty.add(rotat);

  const root = new THREE.Group();
  root.name = 'TwisterHeroRoot';
  root.add(empty);

  const times = [0, 2.7777, 5.5555, 8.3333];
  const quats = [
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, 0)),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0, (Math.PI * 2) / 3, 0)),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0, (Math.PI * 4) / 3, 0)),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI * 2, 0)),
  ];
  const values = quats.flatMap((q) => [q.x, q.y, q.z, q.w]);
  const track = new THREE.QuaternionKeyframeTrack('ROTAT.quaternion', times, values);
  const clip = new THREE.AnimationClip('Animation', 8.3333, [track]);

  await exportGLB(root, [clip], path.join(OUT_DIR, 'twister-hero.glb'));
}

/**
 * 2. silk-wave.glb
 * Broad, sculptural diagonal liquid-silk folds (80x80 grid, 20 seamless morph targets)
 * matching the deep burgundy valleys and luminous rose crests in shot-6500.png & shot-7900.png.
 */
async function buildSilkWave() {
  const segs = 80;
  const size = 2.0;

  const waveHeight = (u, v, phase) => {
    const p = phase * Math.PI * 2;
    // Strong diagonal drapery ridges + secondary cross-undulations
    const diag1 = 0.42 * Math.sin(u * Math.PI * 2.4 - v * Math.PI * 1.9 + p);
    const diag2 = 0.28 * Math.cos(u * Math.PI * 1.3 + v * Math.PI * 2.5 - p);
    const ripple = 0.14 * Math.sin(u * Math.PI * 3.8 - v * Math.PI * 3.1 + p * 2.0);
    const swell = 0.18 * Math.sin((u + v) * Math.PI * 1.2 - p);
    return diag1 + diag2 + ripple + swell;
  };

  const baseGeo = buildParametricGrid(segs, segs, false, false, (u, v) => [
    (u - 0.5) * size,
    waveHeight(u, v, 0),
    (v - 0.5) * size,
  ]);

  const numTargets = 20;
  const morphPositions = [];
  const morphNormals = [];

  for (let t = 0; t < numTargets; t++) {
    const phase = t / numTargets;
    const targetGeo = buildParametricGrid(segs, segs, false, false, (u, v) => [
      (u - 0.5) * size,
      waveHeight(u, v, phase),
      (v - 0.5) * size,
    ]);
    morphPositions.push(targetGeo.getAttribute('position'));
    morphNormals.push(targetGeo.getAttribute('normal'));
  }

  baseGeo.morphAttributes.position = morphPositions;
  baseGeo.morphAttributes.normal = morphNormals;

  const mat = new THREE.MeshPhysicalMaterial({
    name: 'Metal Second',
    color: new THREE.Color('#7a0e29'),
    roughness: 0.46,
    metalness: 0.36,
    clearcoat: 1,
    clearcoatRoughness: 0.38,
    sheen: 0.45,
    sheenRoughness: 0.32,
    sheenColor: new THREE.Color('#ffd6e2'),
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0,
  });

  const mesh = new THREE.Mesh(baseGeo, mat);
  mesh.name = 'Plane_044';
  mesh.updateMorphTargets();

  const root = new THREE.Group();
  root.name = 'SilkWaveRoot';
  root.add(mesh);

  const duration = 0.833333;
  const times = [];
  const weights = [];
  for (let i = 0; i <= numTargets; i++) {
    times.push((i / numTargets) * duration);
    const active = i % numTargets;
    for (let k = 0; k < numTargets; k++) {
      weights.push(k === active ? 1 : 0);
    }
  }
  const morphTrack = new THREE.NumberKeyframeTrack('Plane_044.morphTargetInfluences', times, weights);
  const clip = new THREE.AnimationClip('Animation', duration, [morphTrack]);

  await exportGLB(root, [clip], path.join(OUT_DIR, 'silk-wave.glb'));
}

/**
 * 3. twister-vortex.glb
 * Glossy sculpted dual-wing crimson vortex with subtle fine rim flutes
 * matching shot-11400.png & shot-12000.png.
 */
async function buildTwisterVortex() {
  const geo = buildParametricGrid(220, 110, true, true, (u, v) => {
    const theta = u * Math.PI * 2;
    const phi = v * Math.PI * 2;

    const spiral = theta * 1.5 + 0.75 * Math.sin(theta * 2.0);
    const p = phi + spiral;

    // Fine subtle edge grooves along outer crest (like shot-11400 top-left)
    const outerArc = Math.pow(Math.max(0, Math.cos(phi)), 2.5);
    const ribs = 0.012 * Math.sin(phi * 44.0 + theta * 2.0) * outerArc;

    const blade = 0.14 * Math.cos(2.0 * p) + 0.065 * Math.sin(3.0 * p);
    const majorR = 0.72 + 0.15 * Math.sin(theta * 2.0 + 0.5) + 0.06 * Math.cos(theta);
    const rx = (0.37 + blade + ribs) * (0.86 + 0.26 * Math.cos(theta - 0.8));
    const ry = (0.23 + 0.68 * blade + ribs) * (0.86 + 0.24 * Math.sin(theta + 0.4));

    const r = majorR + Math.cos(p) * rx;
    const x = r * Math.cos(theta);
    const z = r * Math.sin(theta);
    const y = Math.sin(p) * ry + 0.17 * Math.sin(theta * 2.0 + 0.9);

    return [x, y, z];
  });

  const mat = new THREE.MeshPhysicalMaterial({
    name: 'Metal Third',
    color: new THREE.Color('#b8143b'),
    roughness: 0.34,
    metalness: 0.82,
    clearcoat: 1,
    clearcoatRoughness: 0.24,
    sheen: 0.65,
    sheenRoughness: 0.26,
    sheenColor: new THREE.Color('#e6f2ff'),
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'SHAPE_TWO_002';
  mesh.scale.set(1.1759, 3.5962, 1.1759);

  const root = new THREE.Group();
  root.name = 'TwisterVortexRoot';
  root.add(mesh);

  await exportGLB(root, [], path.join(OUT_DIR, 'twister-vortex.glb'));
}

async function main() {
  await buildTwisterHero();
  await buildSilkWave();
  await buildTwisterVortex();
  console.log('Refined 3D GLB models generated successfully.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
