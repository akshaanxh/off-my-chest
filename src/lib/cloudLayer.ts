/**
 * Procedural cloud layer for the globe.
 *
 * Every pixel is computed from its true position on the sphere (3D gradient
 * noise sampled at the unit vector for that lat/lon), so the texture is
 * seamless across tiles, has no pole/dateline pinching, and — because it is
 * rendered as a real raster layer on the MapLibre globe — it is glued to the
 * Earth's surface and rotates, curves and foreshortens with it.
 *
 * Each tile bakes three things into one RGBA image:
 *   1. Cloud body   – billowy, domain-warped fBM, stretched east-west like
 *                     real weather bands, with latitude-dependent coverage.
 *   2. Self shading – clouds are darker/bluer where the sunward side is
 *                     denser, giving a soft, shadowy, volumetric belly.
 *   3. Ground shadow – a displaced, blurrier copy of the cloud field that
 *                     darkens the Earth beneath (day side only).
 *
 * Message clouds are NOT part of this layer; they are drawn on top and are
 * the only things that glow.
 */

const TO_RAD = Math.PI / 180;

// ---------------------------------------------------------------------------
// Seeded 3D gradient (Perlin) noise
// ---------------------------------------------------------------------------

const PERM = (() => {
  const p = new Uint8Array(256);
  for (let i = 0; i < 256; i++) p[i] = i;
  let s = 1337;
  for (let i = 255; i > 0; i--) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const j = s % (i + 1);
    const t = p[i];
    p[i] = p[j];
    p[j] = t;
  }
  const out = new Uint8Array(512);
  for (let i = 0; i < 512; i++) out[i] = p[i & 255];
  return out;
})();

function fade(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function grad(h: number, x: number, y: number, z: number): number {
  const k = h & 15;
  const u = k < 8 ? x : y;
  const v = k < 4 ? y : k === 12 || k === 14 ? x : z;
  return ((k & 1) === 0 ? u : -u) + ((k & 2) === 0 ? v : -v);
}

function perlin(x: number, y: number, z: number): number {
  const fx = Math.floor(x);
  const fy = Math.floor(y);
  const fz = Math.floor(z);
  const X = fx & 255;
  const Y = fy & 255;
  const Z = fz & 255;
  x -= fx;
  y -= fy;
  z -= fz;
  const u = fade(x);
  const v = fade(y);
  const w = fade(z);

  const A = PERM[X] + Y;
  const AA = PERM[A] + Z;
  const AB = PERM[A + 1] + Z;
  const B = PERM[X + 1] + Y;
  const BA = PERM[B] + Z;
  const BB = PERM[B + 1] + Z;

  const g000 = grad(PERM[AA], x, y, z);
  const g100 = grad(PERM[BA], x - 1, y, z);
  const g010 = grad(PERM[AB], x, y - 1, z);
  const g110 = grad(PERM[BB], x - 1, y - 1, z);
  const g001 = grad(PERM[AA + 1], x, y, z - 1);
  const g101 = grad(PERM[BA + 1], x - 1, y, z - 1);
  const g011 = grad(PERM[AB + 1], x, y - 1, z - 1);
  const g111 = grad(PERM[BB + 1], x - 1, y - 1, z - 1);

  const x00 = g000 + u * (g100 - g000);
  const x10 = g010 + u * (g110 - g010);
  const x01 = g001 + u * (g101 - g001);
  const x11 = g011 + u * (g111 - g011);
  const y0 = x00 + v * (x10 - x00);
  const y1 = x01 + v * (x11 - x01);
  return y0 + w * (y1 - y0);
}

function fbm(x: number, y: number, z: number, octaves: number): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let f = 1;
  for (let o = 0; o < octaves; o++) {
    sum += amp * perlin(x * f, y * f, z * f);
    norm += amp;
    f *= 2.03;
    amp *= 0.48;
  }
  return sum / norm;
}

// ---------------------------------------------------------------------------
// Cloud density field
// ---------------------------------------------------------------------------

function smooth(a: number, b: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** Zonal cloudiness: ITCZ + mid-latitude storm tracks, clearer subtropics. */
function coverageAt(latDeg: number): number {
  const a = Math.abs(latDeg);
  const itcz = Math.exp(-Math.pow(a / 11, 2)) * 0.1;
  const storm = Math.exp(-Math.pow((a - 50) / 13, 2)) * 0.13;
  const dry = Math.exp(-Math.pow((a - 25) / 7, 2)) * 0.1;
  return 0.5 + itcz + storm - dry;
}

const FREQ = 2.15;
const NS_STRETCH = 1.42;
const WARP = 0.85;

function density(
  x: number,
  y: number,
  z: number,
  cover: number,
  wx: number,
  wy: number,
  octaves: number
): number {
  const px = x * FREQ + wx * WARP;
  const py = y * FREQ + wy * WARP;
  const pz = z * FREQ * NS_STRETCH + (wx - wy) * WARP * 0.55;
  const n = fbm(px, py, pz, octaves) * 0.5 + 0.5;
  const thr = 0.51 - (cover - 0.5) * 0.92;
  // Billowy cloud puffs with soft, smoky edges
  return Math.pow(smooth(thr - 0.14, thr + 0.24, n), 0.88);
}

// ---------------------------------------------------------------------------
// Tile renderer
// ---------------------------------------------------------------------------

export interface SunState {
  dec: number;
  lon: number;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/**
 * Render one Web-Mercator tile of clouds + cloud shadows.
 * Returns straight (non-premultiplied) RGBA, S×S.
 */
export function renderCloudTile(
  z: number,
  tx: number,
  ty: number,
  S: number,
  sun: SunState
): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(new ArrayBuffer(S * S * 4));
  const n2 = Math.pow(2, z);

  const sdx = Math.cos(sun.dec) * Math.cos(sun.lon * TO_RAD);
  const sdy = Math.cos(sun.dec) * Math.sin(sun.lon * TO_RAD);
  const sdz = Math.sin(sun.dec);

  const cosL = new Float32Array(S);
  const sinL = new Float32Array(S);
  for (let px = 0; px < S; px++) {
    const lon = (((tx + (px + 0.5) / S) / n2) * 360 - 180) * TO_RAD;
    cosL[px] = Math.cos(lon);
    sinL[px] = Math.sin(lon);
  }

  for (let py = 0; py < S; py++) {
    const lat = Math.atan(
      Math.sinh(Math.PI - (2 * Math.PI * (ty + (py + 0.5) / S)) / n2)
    );
    const cl = Math.cos(lat);
    const vz = Math.sin(lat);
    const cover = coverageAt(lat / TO_RAD);

    for (let px = 0; px < S; px++) {
      const vx = cl * cosL[px];
      const vy = cl * sinL[px];

      const cz = vx * sdx + vy * sdy + vz * sdz;
      let tx2 = sdx - cz * vx;
      let ty2 = sdy - cz * vy;
      let tz2 = sdz - cz * vz;
      const tl = Math.hypot(tx2, ty2, tz2) || 1;
      tx2 /= tl;
      ty2 /= tl;
      tz2 /= tl;

      const wx = perlin(vx * 1.4 + 5.2, vy * 1.4 + 1.3, vz * 1.4 + 8.1);
      const wy = perlin(vx * 1.4 + 9.7, vy * 1.4 + 4.4, vz * 1.4 + 2.9);

      // 1. Cloud body + smoky atmospheric fog veil
      const body = density(vx, vy, vz, cover, wx, wy, 5);
      const smokeNoise =
        fbm(vx * 1.15 + wy * 0.45 + 3.1, vy * 1.15 - wx * 0.45 + 7.4, vz * 1.15 + 1.8, 3) *
          0.5 +
        0.5;
      const smoke = 0.22 * smooth(0.32, 0.78, smokeNoise);
      const haze = 0.14 * smooth(-0.2, 0.6, wy);
      const fog = Math.min(0.34, smoke + haze);
      const D = body + (1 - body) * fog;

      // 2. Self-shading
      const e = 0.05;
      const Dsun = density(
        vx + tx2 * e,
        vy + ty2 * e,
        vz + tz2 * e,
        cover,
        wx,
        wy,
        3
      );

      // 3. Ground shadow
      const off = 0.05 * (1 + (1 - Math.max(0, cz)) * 0.9);
      const Dsh = density(
        vx - tx2 * off,
        vy - ty2 * off,
        vz - tz2 * off,
        cover,
        wx,
        wy,
        2
      );

      const dayEarth = smooth(-0.07, 0.0, cz);
      const dayCloud = smooth(-0.14, 0.03, cz);
      const gold = Math.exp(-Math.pow((cz - 0.03) / 0.13, 2));

      let shade = 0.8 + 2.6 * (D - Dsun);
      shade -= 0.38 * D * D;
      shade = Math.max(0.45, Math.min(1, shade));
      const sN = (shade - 0.45) / 0.55;

      // Day colour: crisp sunlit cloud tops + soft smoky blue-grey belly
      let dr = lerp(124, 255, sN);
      let dg = lerp(140, 255, sN);
      let db = lerp(172, 255, sN);
      dr = lerp(dr, dr * 1.0 + 10, gold * 0.55);
      dg = lerp(dg, dg * 0.9, gold * 0.55);
      db = lerp(db, db * 0.68, gold * 0.55);

      // Night colour: moonlit smoky blue-grey mist
      const nr = lerp(24, 108, sN * 0.85);
      const ng = lerp(34, 130, sN * 0.85);
      const nb = lerp(58, 178, sN * 0.85);

      const cr = lerp(nr, dr, dayCloud);
      const cg = lerp(ng, dg, dayCloud);
      const cb = lerp(nb, db, dayCloud);

      const ac = D * lerp(0.78, 0.97, dayCloud);

      const as = Dsh * 0.7 * dayEarth * (1 - 0.55 * D);
      const sr = 6;
      const sg = 12;
      const sb = 30;

      const A = ac + as * (1 - ac);
      const i = (py * S + px) * 4;
      if (A > 0.002) {
        const wc = ac / A;
        const ws = (as * (1 - ac)) / A;
        out[i] = cr * wc + sr * ws;
        out[i + 1] = cg * wc + sg * ws;
        out[i + 2] = cb * wc + sb * ws;
        out[i + 3] = A * 255;
      }
    }
  }

  return out;
}
