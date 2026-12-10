/**
 * Keyframe tracks extracted from the reference scene-state timeline (0.0 -> 0.5).
 * Normalized timeline position `p` maps page scroll [0..1] to [0..0.5].
 */

export interface Keyframe<T = number> {
  p: number;
  v: T;
}

export function sampleTrack(keys: Keyframe<number>[], p: number): number {
  if (keys.length === 0) return 0;
  if (p <= keys[0].p) return keys[0].v;
  if (p >= keys[keys.length - 1].p) return keys[keys.length - 1].v;

  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i];
    const b = keys[i + 1];
    if (p >= a.p && p <= b.p) {
      const span = b.p - a.p;
      if (span <= 1e-6) return b.v;
      const t = (p - a.p) / span;
      // Smoothstep-style cubic ease matching Bezier handles [1,1,0,0]
      const eased = t * t * (3 - 2 * t);
      return a.v + (b.v - a.v) * eased;
    }
  }
  return keys[keys.length - 1].v;
}

export const CAMERA_TRACKS = {
  rigPosZ: [
    { p: 0, v: 0 },
    { p: 0.498, v: -0.3266 },
  ],
  desktopPosY: [
    { p: 0, v: -0.0214 },
    { p: 0.498, v: -0.0214 },
    { p: 0.596, v: 0.3218 },
  ],
  desktopPosZ: [
    { p: 0, v: 8.3919 },
    { p: 0.498, v: 8.0692 },
  ],
  mobilePosY: [
    { p: 0, v: -0.0214 },
    { p: 0.498, v: -0.0214 },
    { p: 0.596, v: 0.1927 },
  ],
  mobilePosZ: [
    { p: 0, v: 8.3919 },
    { p: 0.498, v: 8.1812 },
  ],
};

export const BACKGROUND_PLANE_TRACKS = {
  posZ: [
    { p: 0.085, v: -9.9019 },
    { p: 0.11, v: -11.3291 },
    { p: 0.129, v: -60.7319 },
  ],
};

export const LIGHT_TRACKS = {
  topRight: {
    posX: [{ p: 0, v: 2.4958 }, { p: 0.101, v: 14.9164 }],
    posY: [{ p: 0, v: 2.109 }, { p: 0.099, v: -2.4681 }],
    posZ: [{ p: 0, v: -1.152 }, { p: 0.099, v: -6.8344 }],
    intensity: [{ p: 0, v: 10 }, { p: 0.099, v: 0 }],
    distance: [{ p: 0, v: 35.38 }, { p: 0.099, v: 23.24 }],
    decay: [{ p: 0, v: 1.77 }, { p: 0.099, v: 1.33 }],
  },
  point1: {
    posX: [{ p: 0, v: -0.4375 }, { p: 0.1, v: -1.4964 }, { p: 0.499, v: -4.422 }],
    posY: [{ p: 0, v: 2.8089 }, { p: 0.1, v: 2.1962 }, { p: 0.499, v: 2.1962 }],
    posZ: [{ p: 0, v: -2.5374 }, { p: 0.1, v: 1.2498 }, { p: 0.499, v: 5.6177 }],
  },
  point2: {
    posX: [{ p: 0, v: 9.864 }, { p: 0.099, v: -19.304 }, { p: 0.499, v: -2.8489 }],
    posY: [{ p: 0, v: 2.85 }, { p: 0.099, v: 2.5239 }, { p: 0.499, v: 2.5239 }],
    posZ: [{ p: 0, v: -5.6672 }, { p: 0.099, v: -25.888 }, { p: 0.499, v: -0.0882 }],
  },
  point3: {
    posX: [
      { p: 0, v: -15.1291 },
      { p: 0.095, v: 13.4777 },
      { p: 0.115, v: 13.4777 },
      { p: 0.329, v: -10.9293 },
    ],
    posY: [
      { p: 0, v: 6.6045 },
      { p: 0.095, v: -1.1006 },
      { p: 0.115, v: -1.1006 },
      { p: 0.329, v: 5.4976 },
    ],
    posZ: [
      { p: 0, v: 4.0464 },
      { p: 0.095, v: -6.2031 },
      { p: 0.115, v: -6.2031 },
      { p: 0.329, v: -16.5974 },
    ],
    intensity: [{ p: 0, v: 25 }, { p: 0.053, v: 10 }, { p: 0.092, v: 0 }],
  },
};

export const TWISTER_HERO_TRACKS = {
  posX: [
    { p: 0, v: 0.0079 },
    { p: 0.1, v: 5.2026 },
    { p: 0.178, v: 5.203 },
    { p: 0.191, v: 20.4758 },
  ],
  posY: [
    { p: 0, v: -0.1238 },
    { p: 0.1, v: 0.0158 },
    { p: 0.178, v: 5.9805 },
    { p: 0.191, v: 5.9806 },
  ],
  posZ: [
    { p: 0, v: -5.347 },
    { p: 0.1, v: -2.8992 },
    { p: 0.178, v: -3.9659 },
    { p: 0.191, v: -3.9596 },
  ],
  rotX: [{ p: 0, v: 0.0195 }, { p: 0.1, v: -1.0265 }],
  rotY: [{ p: 0, v: 0.0311 }, { p: 0.1, v: -0.0002 }],
  rotZ: [{ p: 0, v: -0.0042 }, { p: 0.1, v: -0.0003 }],
  scaleX: [
    { p: 0, v: 1.4725 },
    { p: 0.1, v: 3.4837 },
    { p: 0.178, v: 3.3575 },
    { p: 0.191, v: 0.1279 },
  ],
  scaleY: [
    { p: 0, v: 1.4725 },
    { p: 0.1, v: 3.6143 },
    { p: 0.178, v: 3.4833 },
    { p: 0.191, v: 0.1327 },
  ],
  scaleZ: [
    { p: 0, v: 0.2191 },
    { p: 0.1, v: 2.9602 },
    { p: 0.178, v: 2.2149 },
    { p: 0.191, v: 0.0844 },
  ],
  material: {
    roughness: [
      { p: 0, v: 0.2936 },
      { p: 0.1, v: 0.448 },
      { p: 0.123, v: 0.1972 },
      { p: 0.497, v: 0.2 },
    ],
    opacity: [{ p: 0, v: 1 }, { p: 0.1, v: 0.7 }],
    metalness: [{ p: 0, v: 0.8836 }, { p: 0.1, v: 0.7137 }],
    sheen: [{ p: 0, v: 0.5986 }, { p: 0.102, v: 0.3069 }],
    sheenRoughness: [{ p: 0, v: 0.2978 }, { p: 0.102, v: 0.359 }],
    clearcoatRoughness: [{ p: 0, v: 0.2638 }, { p: 0.102, v: 0.7024 }],
  },
};

export const SILK_WAVE_TRACKS = {
  posZ: [
    { p: 0.228, v: 26.7068 },
    { p: 0.278, v: 23.5461 },
    { p: 0.342, v: 23.281 },
    { p: 0.376, v: 26.3207 },
  ],
  opacity: [
    { p: 0.233, v: 0 },
    { p: 0.273, v: 1 },
    { p: 0.343, v: 1 },
    { p: 0.375, v: 0 },
  ],
};

export const TWISTER_VORTEX_TRACKS = {
  posZ: [{ p: 0.404, v: -16.7167 }, { p: 0.499, v: 2.8144 }],
  rotY: [{ p: 0.404, v: 0 }, { p: 0.499, v: -3.1486 }],
  scaleX: [{ p: 0.404, v: 1.1759 }, { p: 0.499, v: 1.6707 }],
  scaleY: [{ p: 0.404, v: 1.1759 }, { p: 0.499, v: 1.1276 }],
  scaleZ: [{ p: 0.404, v: 1.1759 }, { p: 0.499, v: 1.5626 }],
  opacity: [{ p: 0.462, v: 0 }, { p: 0.49, v: 0.8 }],
};
