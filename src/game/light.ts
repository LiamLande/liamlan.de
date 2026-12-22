import { Color, Vector3 } from 'three'

export const SUN = new Vector3(-0.35, 0.86, 0.5).normalize()
/** Colour of far-off air, matched to the sky just above the hills. */
export const HAZE = new Color(0.64, 0.69, 0.75)
export const HAZE_DENSITY = 0.00042
export const NOISE = /* glsl */ `
  float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
    return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
  float fbm(vec2 p){ return vn(p)*.5 + vn(p*2.03+7.)*.3 + vn(p*4.1+3.)*.2; }`

export const hash = (x: number, y: number) => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
  return s - Math.floor(s)
}
