"use client";

import { useEffect, useRef } from "react";
import * as maplibregl from "maplibre-gl";
import * as THREE from "three";
import { renderCloudTile } from "@/lib/cloudLayer";

export interface GlobePost {
  id: string;
  title: string;
  body: string;
  mood: string;
  tags: string[];
  kind?: "vent" | "positive";
  city?: string;
  country?: string;
  lat?: number | null;
  lon?: number | null;
  allowReplies: boolean;
  empathyCount: number;
  replyCount: number;
  createdAt: string;
  isMine: boolean;
  hasReacted: boolean;
  myThreadId: string | null;
}

export interface HoverPeekState {
  post: GlobePost;
  x: number;
  y: number;
}

const TO_RAD = Math.PI / 180;

function rnd(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967296;
}

function smooth(a: number, b: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

function sunNow(t = Date.now()) {
  const d = (t - 946728000000) / 864e5;
  const g = (357.529 + 0.98560028 * d) * TO_RAD;
  const q = 280.459 + 0.98564736 * d;
  const L =
    (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * TO_RAD;
  const e = (23.439 - 3.6e-7 * d) * TO_RAD;
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L));
  const dec = Math.asin(Math.sin(e) * Math.sin(L));
  const eot = 4 * ((((q - ra / TO_RAD) % 360) + 540) % 360 - 180);
  const utcH = (((t / 36e5) % 24) + 24) % 24;
  let lon = -15 * (utcH - 12 + eot / 60);
  lon = (((lon + 540) % 360) + 360) % 360 - 180;
  return { dec, lon };
}

function sunAt(lon: number, lat: number, s = sunNow()): number {
  const p = lat * TO_RAD;
  return (
    Math.sin(p) * Math.sin(s.dec) +
    Math.cos(p) * Math.cos(s.dec) * Math.cos((lon - s.lon) * TO_RAD)
  );
}

function nightView(): [number, number] {
  const lon = sunNow().lon + 180 + 38;
  return [(((lon % 360) + 540) % 360) - 180, 22];
}

function hashToCoords(id: string): [number, number] {
  const lon = rnd(id + ":lon") * 360 - 180;
  const lat = rnd(id + ":lat") * 116 - 58;
  return [lon, lat];
}

function basePostCoords(post: GlobePost): [number, number] {
  if (
    typeof post.lat === "number" &&
    typeof post.lon === "number" &&
    Number.isFinite(post.lat) &&
    Number.isFinite(post.lon)
  ) {
    return [post.lon, post.lat];
  }
  return hashToCoords(post.id);
}

function wind(lat: number): number {
  const a = Math.abs(lat);
  const mid = smooth(18, 30, a) * (1 - smooth(58, 68, a));
  return -0.6 * (1 - smooth(18, 30, a)) + mid - 0.25 * smooth(58, 68, a);
}

function cloudPosFromCoords(
  baseLon: number,
  baseLat: number,
  id: string,
  bornMs: number,
  t = Date.now()
): [number, number] {
  const sp = 0.8 + rnd(id) * 0.5;
  const ph = rnd(id + "p") * 6;
  const sec = Math.max(0, (t - bornMs) / 1000);
  const w = wind(baseLat) * sp;
  const j = w * 22 * Math.min(1, sec / 86400);
  const wx = 1.6 * (Math.sin(sec / (75 * sp) + ph) - Math.sin(ph));
  const wy =
    0.9 * (Math.sin(sec / (115 * sp) + ph * 1.7) - Math.sin(ph * 1.7));
  const lat = Math.max(-72, Math.min(72, baseLat + wy));
  const lon =
    baseLon + j + wx / Math.max(0.35, Math.cos(lat * TO_RAD));
  return [(((lon % 360) + 540) % 360) - 180, lat];
}

// Resolution of each generated cloud tile (soft fog, so this needn't be high)
const CLOUD_TILE_SIZE = 160;

// Flat 2D "sprite" ambient clouds were replaced by the real cloud layer on the
// globe. Flip to true to draw them again on top.
const SPRITE_AMBIENT_CLOUDS = false;

// Register NASA Blue Marble + Black Marble earth:// protocol once
let protocolRegistered = false;
const tileImgCache = new Map<string, Promise<ImageBitmap>>();
const BR = new Float32Array(256).map((_, v) =>
  Math.min(255, 255 * Math.pow(v / 255, 0.78) * 1.06)
);

let scratchCtx:
  | OffscreenCanvasRenderingContext2D
  | CanvasRenderingContext2D
  | null = null;

function getScratchCtx(size: number) {
  if (scratchCtx) return scratchCtx;
  if (typeof OffscreenCanvas !== "undefined") {
    scratchCtx = new OffscreenCanvas(size, size).getContext("2d", {
      willReadFrequently: true,
    });
  } else if (typeof document !== "undefined") {
    const cv = document.createElement("canvas");
    cv.width = size;
    cv.height = size;
    scratchCtx = cv.getContext("2d", { willReadFrequently: true });
  }
  return scratchCtx;
}

const fallbackCache: Partial<Record<"day" | "night", Promise<ImageBitmap>>> = {};

function fallbackTileBitmap(isNight: boolean): Promise<ImageBitmap> {
  const kind = isNight ? "night" : "day";
  const existing = fallbackCache[kind];
  if (existing) return existing;

  const S = 16;
  const img = new ImageData(S, S);
  const d = img.data;
  const [r, g, b] = isNight ? [2, 5, 14] : [12, 34, 72];
  for (let i = 0; i < S * S; i++) {
    d[i * 4] = r;
    d[i * 4 + 1] = g;
    d[i * 4 + 2] = b;
    d[i * 4 + 3] = 255;
  }
  const p = createImageBitmap(img);
  fallbackCache[kind] = p;
  return p;
}

async function nasaTile(
  layer: string,
  z: number,
  x: number,
  y: number
): Promise<ImageBitmap> {
  const key = `${layer}/${z}/${x}/${y}`;
  const cached = tileImgCache.get(key);
  if (cached) return cached;

  const isNight = layer === "VIIRS_Black_Marble";
  const p = fetch(`/api/earth-tile/${layer}/${z}/${x}/${y}`, {
    signal: AbortSignal.timeout(7000),
  })
    .then((r) => {
      if (!r.ok) throw new Error(String(r.status));
      return r.blob();
    })
    .then((b) => createImageBitmap(b))
    .catch(() => {
      tileImgCache.delete(key);
      return fallbackTileBitmap(isNight);
    });

  tileImgCache.set(key, p);
  if (tileImgCache.size > 450) {
    const firstKey = tileImgCache.keys().next().value;
    if (firstKey) tileImgCache.delete(firstKey);
  }
  return p;
}

function ensureEarthProtocol() {
  if (protocolRegistered || typeof window === "undefined") return;
  protocolRegistered = true;
  maplibregl.setWorkerUrl("/maplibre-gl-worker.mjs");
  maplibregl.setMaxParallelImageRequests(24);

  maplibregl.addProtocol("earth", async (params) => {
    const [z, x, y] = params.url
      .replace("earth://", "")
      .split("?")[0]
      .split("/")
      .map(Number);

    const [day, night] = await Promise.all([
      nasaTile("BlueMarble_NextGeneration", z, x, y),
      nasaTile("VIIRS_Black_Marble", z, x, y),
    ]);

    const S = 256;
    const g = getScratchCtx(S);
    if (!g) throw new Error("2d context unavailable");

    g.drawImage(day, 0, 0, S, S);
    const D = g.getImageData(0, 0, S, S);
    g.drawImage(night, 0, 0, S, S);
    const N = g.getImageData(0, 0, S, S);

    const out = new ImageData(S, S);
    const o = out.data;
    const dd = D.data;
    const nn = N.data;
    const sun = sunNow();
    const n2 = Math.pow(2, z);
    const sd = Math.sin(sun.dec);
    const cd = Math.cos(sun.dec);

    const cosCol = new Float32Array(S);
    for (let px = 0; px < S; px++) {
      cosCol[px] = Math.cos(
        (((x + (px + 0.5) / S) / n2) * 360 - 180 - sun.lon) * TO_RAD
      );
    }

    for (let py = 0; py < S; py++) {
      const lat = Math.atan(
        Math.sinh(Math.PI - (2 * Math.PI * (y + (py + 0.5) / S)) / n2)
      );
      const sp = Math.sin(lat) * sd;
      const cp = Math.cos(lat) * cd;

      for (let px = 0; px < S; px++) {
        const cz = sp + cp * cosCol[px];
        const i = (py * S + px) * 4;
        const tDay = smooth(-0.07, 0.0, cz);
        const light = 0.85 + 0.15 * smooth(0, 0.25, cz);
        const warm = Math.exp(-Math.pow((cz - 0.01) / 0.04, 2)) * 0.45;
        const dl = (dd[i] + dd[i + 1] + dd[i + 2]) / 765;
        const sea = (1 - dl) * (1 - dl);

        const r = BR[dd[i]] + 4 * sea;
        const gg = BR[dd[i + 1]] + 14 * sea;
        const b = BR[dd[i + 2]] + 30 * sea;
        const lum = (nn[i] + nn[i + 1] + nn[i + 2]) / 765;
        const nb = (1 - tDay) * (0.42 + 2.6 * lum * lum);

        const L = (r + gg + b) / 3;
        const sat = 1.14;
        const rd = L + (r - L) * sat;
        const gd = L + (gg - L) * sat;
        const bd = L + (b - L) * sat;

        const ocean = dd[i + 2] > dd[i] * 1.2 && dl < 0.33 ? 1 : 0;
        const glint =
          ocean *
          tDay *
          (Math.pow(Math.max(0, cz), 90) * 0.85 +
            Math.pow(Math.max(0, cz), 9) * 0.1);
        const moon = (1 - tDay) * 0.07;

        o[i] = Math.min(
          255,
          rd * light * tDay * (1 + warm * 0.4) +
            nn[i] * nb +
            dd[i] * moon * 0.55 +
            4 * (1 - tDay) +
            255 * glint
        );
        o[i + 1] = Math.min(
          255,
          gd * light * tDay * (1 + warm * 0.12) +
            nn[i + 1] * nb +
            dd[i + 1] * moon * 0.75 +
            7 * (1 - tDay) +
            246 * glint
        );
        o[i + 2] = Math.min(
          255,
          bd * light * tDay * (1 - warm * 0.2) +
            nn[i + 2] * nb +
            dd[i + 2] * moon * 1.1 +
            15 * (1 - tDay) +
            228 * glint
        );
        o[i + 3] = 255;
      }
    }

    return { data: await createImageBitmap(out) };
  });

  // Procedural cloud layer: a real raster layer on the globe (so it hugs the
  // Earth's surface and rotates with it), with soft fog, self-shading and
  // ground shadows baked in. See src/lib/cloudLayer.ts.
  maplibregl.addProtocol("clouds", async (params) => {
    const [z, x, y] = params.url
      .replace("clouds://", "")
      .split("?")[0]
      .split("/")
      .map(Number);

    await new Promise((r) => setTimeout(r, 0));
    const S = CLOUD_TILE_SIZE;
    const px = renderCloudTile(z, x, y, S, sunNow());
    return { data: await createImageBitmap(new ImageData(px, S, S)) };
  });
}

// Generate 8 rich, billowy FBM-noise cloud wisp textures × 3 lighting tints
function buildWispTextures() {
  const WISP = 160;
  const wisps: Record<"day" | "gold" | "night", HTMLCanvasElement[]> = {
    day: [],
    gold: [],
    night: [],
  };
  const tints: Record<"day" | "gold" | "night", [number, number, number]> = {
    day: [255, 255, 255],
    gold: [255, 218, 178],
    night: [165, 184, 218],
  };

  const N = 64;
  const grid = new Float32Array(N * N);

  for (let v = 0; v < 8; v++) {
    for (let i = 0; i < N * N; i++) grid[i] = rnd("g" + v + ":" + i);

    const vn = (x: number, y: number) => {
      const xi = Math.floor(x);
      const yi = Math.floor(y);
      const xf = x - xi;
      const yf = y - yi;
      const u = xf * xf * (3 - 2 * xf);
      const w = yf * yf * (3 - 2 * yf);
      const g = (a: number, b: number) =>
        grid[(((b % N) + N) % N) * N + (((a % N) + N) % N)];
      return (
        (g(xi, yi) * (1 - u) + g(xi + 1, yi) * u) * (1 - w) +
        (g(xi, yi + 1) * (1 - u) + g(xi + 1, yi + 1) * u) * w
      );
    };

    const fbm = (x: number, y: number) => {
      let s = 0;
      let a = 0.5;
      let f = 1;
      for (let o = 0; o < 5; o++) {
        s += a * vn(x * f, y * f);
        f *= 2.03;
        a *= 0.5;
      }
      return s;
    };

    const stretch = 0.52 + rnd("st" + v) * 0.28;
    const ox = rnd("ox" + v) * 40;
    const oy = rnd("oy" + v) * 40;
    const alpha = new Float32Array(WISP * WISP);
    const shade = new Float32Array(WISP * WISP);

    for (let y = 0; y < WISP; y++) {
      for (let x = 0; x < WISP; x++) {
        const nx = (x / WISP - 0.5) * 2;
        const ny = (y / WISP - 0.5) * 2 / stretch;
        const d = Math.hypot(nx, ny);
        const n = fbm(x / 18 + ox, y / 18 + oy);
        const a = Math.max(
          0,
          Math.min(1, (n * 1.55 - d * 0.88 + 0.02) * 3.0)
        );
        alpha[y * WISP + x] = Math.pow(a, 1.05);
        shade[y * WISP + x] = 0.86 + 0.14 * Math.min(1, n * 1.45);
      }
    }

    for (const name of ["day", "gold", "night"] as const) {
      const [R, G, B] = tints[name];
      const cv = document.createElement("canvas");
      cv.width = cv.height = WISP;
      const g = cv.getContext("2d");
      if (!g) continue;
      const img = g.createImageData(WISP, WISP);
      const d = img.data;
      for (let i = 0; i < WISP * WISP; i++) {
        d[i * 4] = R * shade[i];
        d[i * 4 + 1] = G * shade[i];
        d[i * 4 + 2] = B * shade[i];
        d[i * 4 + 3] = alpha[i] * 255;
      }
      g.putImageData(img, 0, 0);
      wisps[name].push(cv);
    }
  }
  return wisps;
}

const CLOUD_SYSTEMS: Array<[number, number]> = [
  [-124, 46],
  [-105, 36],
  [-82, 28],
  [-72, 42],
  [-52, 48],
  [-36, 35],
  [-18, 52],
  [-4, 44],
  [8, 50],
  [22, 46],
  [36, 56],
  [58, 52],
  [82, 48],
  [108, 36],
  [124, 32],
  [140, 36],
  [158, 42],
  [-155, 22],
  [-142, 34],
  [-98, 18],
  [-76, 8],
  [-62, -6],
  [-46, -22],
  [-58, -36],
  [-32, -16],
  [-12, 12],
  [4, 6],
  [20, -4],
  [36, -12],
  [26, -30],
  [48, -18],
  [62, 16],
  [76, 22],
  [88, 20],
  [98, 8],
  [110, -4],
  [126, 14],
  [142, -18],
  [152, -34],
  [172, -40],
  [-170, -24],
  [-28, 22],
  [-44, 28],
  [14, 34],
  [44, 28],
];

const AMBIENT_WISPS = CLOUD_SYSTEMS.flatMap(([hubLon, hubLat], hi) =>
  Array.from({ length: 9 }, (_, wi) => {
    const idx = hi * 9 + wi;
    const dLon = (rnd("dl" + idx) - 0.5) * 9.5;
    const dLat = (rnd("da" + idx) - 0.5) * 4.8;
    return {
      id: "ambient-" + idx,
      lon: hubLon + dLon,
      lat: Math.max(-68, Math.min(68, hubLat + dLat)),
      born: Date.now() - Math.floor(rnd("ab" + idx) * 86400000),
      v: Math.floor(rnd("av" + idx) * 8),
      sz: 0.72 + rnd("az" + idx) * 0.65,
      rot: rnd("ar" + idx) * Math.PI * 2,
      sp: 0.8 + rnd("as" + idx) * 0.5,
    };
  })
);

interface EarthGlobeProps {
  posts: GlobePost[];
  selectedPostId: string | null;
  flyTrigger: number;
  isLight: boolean;
  onSelectPost: (post: GlobePost) => void;
  onHoverPeek?: (peek: HoverPeekState | null) => void;
  onCoachAnchor?: (pos: { x: number; y: number } | null) => void;
}

export function EarthGlobe({
  posts,
  selectedPostId,
  flyTrigger,
  isLight,
  onSelectPost,
  onHoverPeek,
  onCoachAnchor,
}: EarthGlobeProps) {
  const starsContainerRef = useRef<HTMLDivElement | null>(null);
  const haloCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);

  const postsRef = useRef(posts);
  postsRef.current = posts;
  const selectedIdRef = useRef(selectedPostId);
  selectedIdRef.current = selectedPostId;
  const isLightRef = useRef(isLight);
  isLightRef.current = isLight;
  const onSelectRef = useRef(onSelectPost);
  onSelectRef.current = onSelectPost;
  const onHoverPeekRef = useRef(onHoverPeek);
  onHoverPeekRef.current = onHoverPeek;
  const onCoachAnchorRef = useRef(onCoachAnchor);
  onCoachAnchorRef.current = onCoachAnchor;

  const drawnRealRef = useRef<Array<{ x: number; y: number; post: GlobePost }>>(
    []
  );
  const hoveredIdRef = useRef<string | null>(null);

  // 1. Exact Portfolio Three.js 3D StarBackground (from Akshaanxh-Veer/space-portfolio)
  useEffect(() => {
    const container = starsContainerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(
      75,
      window.innerWidth / window.innerHeight,
      0.1,
      100
    );
    camera.position.z = 1;

    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.domElement.style.display = "block";
    container.appendChild(renderer.domElement);

    const count = 4000;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const u = Math.random();
      const v = Math.random();
      const theta = u * 2 * Math.PI;
      const phi = Math.acos(2 * v - 1);
      const r = 1.2 * Math.cbrt(Math.random());
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      positions[i * 3 + 2] = r * Math.cos(phi);
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));

    const material = new THREE.PointsMaterial({
      color: 0xffffff,
      size: 0.0024,
      sizeAttenuation: true,
      transparent: true,
      depthWrite: false,
    });

    const points = new THREE.Points(geometry, material);
    const group = new THREE.Group();
    group.rotation.z = Math.PI / 4;
    group.add(points);
    scene.add(group);

    let animId = 0;
    let lastTime = performance.now();

    function onResize() {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    }
    window.addEventListener("resize", onResize);

    function animate(now: number) {
      const delta = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;
      if (!isLightRef.current) {
        points.rotation.x -= delta / 10;
        points.rotation.y -= delta / 15;
        renderer.render(scene, camera);
      } else {
        renderer.clear();
      }
      animId = requestAnimationFrame(animate);
    }

    animId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener("resize", onResize);
      geometry.dispose();
      material.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // 2. MapLibre GL 3D Globe (NASA Blue/Black Marble + Procedural Cloud Layer + Message Glows)
  useEffect(() => {
    const container = mapContainerRef.current;
    const halo = haloCanvasRef.current;
    if (!container || !halo || mapRef.current) return;

    ensureEarthProtocol();
    const wisps = SPRITE_AMBIENT_CLOUDS
      ? buildWispTextures()
      : { day: [], gold: [], night: [] };
    const hg = halo.getContext("2d");

    const step = () => Math.floor(Date.now() / 6e5);
    const earthTiles = () => [`earth://{z}/{x}/{y}?t=${step()}`];
    const cloudTiles = () => [`clouds://{z}/{x}/{y}?t=${step()}`];

    const map = new maplibregl.Map({
      container,
      center: nightView(),
      zoom: 1.55,
      minZoom: 1,
      maxZoom: 5.8,
      attributionControl: { compact: true },
      style: {
        version: 8,
        projection: { type: "globe" },
        sources: {
          "earth-base": {
            type: "raster",
            tileSize: 512,
            maxzoom: 1,
            tiles: earthTiles(),
            attribution: "Earth: NASA Blue Marble & Black Marble",
          },
          clouds: {
            type: "raster",
            tileSize: 256,
            maxzoom: 4,
            tiles: cloudTiles(),
          },
        },
        sky: { "atmosphere-blend": 0 },
        layers: [
          {
            id: "earth-base",
            type: "raster",
            source: "earth-base",
            paint: { "raster-fade-duration": 150 },
          },
          {
            // Fog + cloud shadows, glued to the surface so they rotate with
            // the Earth. Thins out as you zoom in so the map stays readable.
            id: "clouds",
            type: "raster",
            source: "clouds",
            paint: {
              "raster-fade-duration": 300,
              "raster-opacity": [
                "interpolate",
                ["linear"],
                ["zoom"],
                0,
                1,
                3.2,
                0.95,
                5.8,
                0.28,
              ],
            },
          },
        ],
      },
    });

    // Progressive HD upgrade: 4 base tiles (z=1) render the globe immediately,
    // then full-res (tileSize: 192 -> z=3+) NASA tiles fade in right on top.
    let disposed = false;
    let hdAttached = false;
    const attachHdEarth = () => {
      if (disposed || hdAttached) return;
      hdAttached = true;
      clearTimeout(hdTimer);
      map.off("sourcedata", onBaseSourceData);
      const applyHd = () => {
        if (disposed) return;
        if (!map.getSource("earth")) {
          map.addSource("earth", {
            type: "raster",
            tileSize: 192,
            maxzoom: 8,
            tiles: earthTiles(),
            attribution: "Earth: NASA Blue Marble & Black Marble",
          });
        }
        if (!map.getLayer("earth")) {
          const beforeId = map.getLayer("borders")
            ? "borders"
            : map.getLayer("clouds")
            ? "clouds"
            : undefined;
          map.addLayer(
            {
              id: "earth",
              type: "raster",
              source: "earth",
              paint: { "raster-fade-duration": 350 },
            },
            beforeId
          );
        }
      };
      if (map.isStyleLoaded()) applyHd();
      else map.once("load", applyHd);
    };

    const onBaseSourceData = (e: maplibregl.MapSourceDataEvent) => {
      if (e.sourceId === "earth-base" && map.isSourceLoaded("earth-base")) {
        attachHdEarth();
      }
    };
    map.on("sourcedata", onBaseSourceData);
    const hdTimer = window.setTimeout(attachHdEarth, 900);

    // Load country borders lazily only when zoomed in so initial load never stalls
    let bordersAttached = false;
    const attachBordersIfZoomed = () => {
      if (bordersAttached || map.getZoom() < 2.2) return;
      bordersAttached = true;
      map.off("zoom", attachBordersIfZoomed);
      const add = () => {
        if (!map.getSource("omt")) {
          map.addSource("omt", {
            type: "vector",
            url: "https://tiles.openfreemap.org/planet",
          });
        }
        if (!map.getLayer("borders")) {
          map.addLayer(
            {
              id: "borders",
              type: "line",
              source: "omt",
              "source-layer": "boundary",
              minzoom: 2.5,
              filter: [
                "all",
                ["==", ["get", "admin_level"], 2],
                ["!=", ["get", "maritime"], 1],
              ],
              paint: {
                "line-color": "#ffffff",
                "line-opacity": 0.22,
                "line-width": 0.7,
              },
            },
            "clouds"
          );
        }
      };
      if (map.isStyleLoaded()) add();
      else map.once("load", add);
    };
    map.on("zoom", attachBordersIfZoomed);

    mapRef.current = map;

    const mist = document.createElement("canvas");
    mist.id = "mist";
    mist.style.cssText =
      "position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:2";
    map.getContainer().appendChild(mist);
    const mg = mist.getContext("2d");

    function sizeCanvases() {
      const d = Math.min(2, window.devicePixelRatio || 1);
      const el = map.getContainer();
      mist.width = Math.round(el.clientWidth * d);
      mist.height = Math.round(el.clientHeight * d);
      mg?.setTransform(d, 0, 0, d, 0, 0);

      if (halo) {
        halo.width = Math.round(window.innerWidth * d);
        halo.height = Math.round(window.innerHeight * d);
        hg?.setTransform(d, 0, 0, d, 0, 0);
      }
    }

    sizeCanvases();
    window.addEventListener("resize", sizeCanvases);
    map.on("resize", sizeCanvases);

    function getGlobeScreenGeometry() {
      const c = map.getCenter();
      const cp = map.project(c);
      let maxR = 0;
      const sign = c.lat >= 0 ? -1 : 1;
      for (let deg = 74; deg <= 89.5; deg += 0.25) {
        const pt = map.project([c.lng, c.lat + sign * deg]);
        const dist = Math.hypot(pt.x - cp.x, pt.y - cp.y);
        if (dist > maxR) maxR = dist;
      }
      for (let deg = 74; deg <= 89.5; deg += 0.25) {
        const pt = map.project([c.lng + deg, c.lat]);
        const dist = Math.hypot(pt.x - cp.x, pt.y - cp.y);
        if (dist > maxR) maxR = dist;
      }
      return { cx: cp.x, cy: cp.y, r: maxR };
    }

    function paintHalo() {
      if (!halo || !hg) return;
      const W = window.innerWidth;
      const H = window.innerHeight;
      hg.clearRect(0, 0, W, H);
      if (map.getZoom() > 4.5) return;

      const { cx, cy, r } = getGlobeScreenGeometry();
      if (!(r > 20)) return;

      const light = isLightRef.current;
      if (light) {
        const sh = hg.createRadialGradient(
          cx,
          cy + r * 1.08,
          0,
          cx,
          cy + r * 1.08,
          r * 0.95
        );
        sh.addColorStop(0, "rgba(40,45,60,.22)");
        sh.addColorStop(1, "rgba(40,45,60,0)");
        hg.save();
        hg.translate(cx, cy + r * 1.08);
        hg.scale(1, 0.18);
        hg.translate(-cx, -(cy + r * 1.08));
        hg.fillStyle = sh;
        hg.fillRect(cx - r, cy + r * 1.08 - r, r * 2, r * 2);
        hg.restore();
      }

      const baseSphere = hg.createRadialGradient(
        cx - r * 0.28,
        cy - r * 0.28,
        r * 0.08,
        cx,
        cy,
        r
      );
      baseSphere.addColorStop(0, "rgba(22, 56, 108, 0.96)");
      baseSphere.addColorStop(0.65, "rgba(10, 26, 56, 0.98)");
      baseSphere.addColorStop(1, "rgba(4, 11, 26, 1)");
      hg.fillStyle = baseSphere;
      hg.beginPath();
      hg.arc(cx, cy, r * 0.99, 0, Math.PI * 2);
      hg.fill();

      const g = hg.createRadialGradient(cx, cy, r * 0.96, cx, cy, r * 1.16);
      g.addColorStop(
        0,
        light ? "rgba(120,170,255,.55)" : "rgba(110,165,255,.78)"
      );
      g.addColorStop(
        0.18,
        light ? "rgba(140,185,255,.28)" : "rgba(90,145,255,.36)"
      );
      g.addColorStop(1, "rgba(80,130,255,0)");
      hg.fillStyle = g;
      hg.beginPath();
      hg.arc(cx, cy, r * 1.16, 0, Math.PI * 2);
      hg.fill();

      const g2 = hg.createRadialGradient(cx, cy, r, cx, cy, r * 1.58);
      g2.addColorStop(
        0,
        light ? "rgba(150,190,255,.10)" : "rgba(70,120,230,.14)"
      );
      g2.addColorStop(1, "rgba(70,120,230,0)");
      hg.fillStyle = g2;
      hg.beginPath();
      hg.arc(cx, cy, r * 1.58, 0, Math.PI * 2);
      hg.fill();
    }

    let sun = sunNow();
    const sunTimer = setInterval(() => {
      sun = sunNow();
    }, 60000);

    let shimmer: { id: string; t: number } | null = null;

    function paintSky() {
      paintHalo();
      if (!mg) return;
      const W = mist.clientWidth;
      const H = mist.clientHeight;
      mg.clearRect(0, 0, W, H);

      const z = map.getZoom();
      const globe = z < 5;
      const ctr = map.getCenter();
      const cl0 = ctr.lng * TO_RAD;
      const cp0 = ctr.lat * TO_RAD;
      const cx0 = Math.cos(cp0) * Math.cos(cl0);
      const cy0 = Math.cos(cp0) * Math.sin(cl0);
      const cz0 = Math.sin(cp0);
      const bounds = globe ? null : map.getBounds();

      const k = Math.max(0.16, Math.min(1, (z - 0.2) / 4.2));
      const base = 46 * k;
      const now2 = Date.now();

      const glowAt = (
        x: number,
        y: number,
        strength: number,
        scale = 0.52,
        warmTint = false
      ) => {
        const pr = Math.max(10, base * scale);
        mg.save();
        mg.globalCompositeOperation = "lighter";
        const grd = mg.createRadialGradient(x, y, 0, x, y, pr);
        grd.addColorStop(0, `rgba(255,250,234,${0.62 * strength})`);
        grd.addColorStop(
          0.3,
          warmTint
            ? `rgba(255,226,170,${0.34 * strength})`
            : `rgba(255,240,208,${0.26 * strength})`
        );
        grd.addColorStop(
          0.65,
          warmTint
            ? `rgba(244,190,130,${0.1 * strength})`
            : `rgba(220,234,255,${0.08 * strength})`
        );
        grd.addColorStop(1, "rgba(255,255,255,0)");
        mg.fillStyle = grd;
        mg.fillRect(x - pr, y - pr, pr * 2, pr * 2);
        mg.restore();
      };

      const { cx, cy } = getGlobeScreenGeometry();

      const drawWisp = (
        lon: number,
        lat: number,
        born: number,
        v: number,
        sz: number,
        rot: number,
        sp: number,
        alphaBoost: number
      ) => {
        const lo = lon * TO_RAD;
        const la = lat * TO_RAD;
        const cla = Math.cos(la);
        const x = cla * Math.cos(lo);
        const y = cla * Math.sin(lo);
        const zz = Math.sin(la);

        let edge = 1;
        let squash = 1;
        if (globe) {
          const d = x * cx0 + y * cy0 + zz * cz0;
          if (d < 0.25) return null;
          edge = d < 0.55 ? (d - 0.25) / 0.3 : 1;
          squash = Math.max(0.4, Math.pow(d, 0.85));
        } else if (bounds && !bounds.contains([lon, lat])) {
          return null;
        }

        const p = map.project([lon, lat]);
        if (p.x < -80 || p.y < -80 || p.x > W + 80 || p.y > H + 80) return null;

        const cz = sunAt(lon, lat, sun);
        const day = smooth(-0.07, 0.0, cz);
        const gold = Math.exp(-Math.pow((cz - 0.01) / 0.05, 2));

        const s = base * sz;
        const a = edge * alphaBoost;

        mg.save();
        mg.translate(p.x, p.y);
        if (squash < 0.995) {
          mg.rotate(Math.atan2(p.y - cy, p.x - cx));
          mg.scale(squash, 1);
        }
        mg.rotate(rot + ((now2 - born) / 1000) * 0.005 * (sp - 1.05));
        if (day > 0.02 && wisps.day[v]) {
          mg.globalAlpha = Math.min(1, a * 0.44 * day * (1 - gold * 0.5));
          mg.drawImage(wisps.day[v], -s, -s * 0.6, s * 2, s * 1.2);
        }
        if (day < 0.98 && wisps.night[v]) {
          mg.globalAlpha = Math.min(1, a * 0.26 * (1 - day));
          mg.drawImage(wisps.night[v], -s, -s * 0.6, s * 2, s * 1.2);
        }
        if (gold > 0.05 && wisps.gold[v]) {
          mg.globalAlpha = Math.min(1, a * 0.32 * gold);
          mg.drawImage(wisps.gold[v], -s, -s * 0.6, s * 2, s * 1.2);
        }
        mg.restore();

        return p;
      };

      // Message cloud: smooth overlapping puffs with a shaded underside, so it
      // blends into the globe's fog layer. Lies flat on the surface.
      const drawPuff = (
        lon: number,
        lat: number,
        id: string,
        sz: number
      ): { x: number; y: number } | null => {
        const lo = lon * TO_RAD;
        const la = lat * TO_RAD;
        const cla = Math.cos(la);
        let edge = 1;
        let squash = 1;
        if (globe) {
          const d =
            cla * Math.cos(lo) * cx0 +
            cla * Math.sin(lo) * cy0 +
            Math.sin(la) * cz0;
          if (d < 0.25) return null;
          edge = d < 0.55 ? (d - 0.25) / 0.3 : 1;
          squash = Math.max(0.4, Math.pow(d, 0.85));
        } else if (bounds && !bounds.contains([lon, lat])) {
          return null;
        }
        const p = map.project([lon, lat]);
        if (p.x < -120 || p.y < -120 || p.x > W + 120 || p.y > H + 120) {
          return null;
        }

        const cz = sunAt(lon, lat, sun);
        const day = smooth(-0.07, 0.0, cz);
        const gold = Math.exp(-Math.pow((cz - 0.01) / 0.05, 2));
        const lr = 150 + (255 - 150) * day;
        const lg = 170 + (255 - 170) * day;
        const lb = 210 + (255 - 210) * day;
        const wr = lr + (255 - lr) * gold * 0.6;
        const wg = lg + (226 - lg) * gold * 0.6;
        const wb = lb + (186 - lb) * gold * 0.6;

        const R = base * sz * 0.55;
        mg.save();
        mg.translate(p.x, p.y);
        if (squash < 0.995) {
          mg.rotate(Math.atan2(p.y - cy, p.x - cx));
          mg.scale(squash, 1);
        }

        const blob = (
          bx: number,
          by: number,
          br: number,
          rCol: number,
          gCol: number,
          bCol: number,
          a: number
        ) => {
          const grd = mg.createRadialGradient(bx, by, 0, bx, by, br);
          grd.addColorStop(
            0,
            `rgba(${rCol | 0},${gCol | 0},${bCol | 0},${a.toFixed(3)})`
          );
          grd.addColorStop(
            0.55,
            `rgba(${rCol | 0},${gCol | 0},${bCol | 0},${(a * 0.5).toFixed(3)})`
          );
          grd.addColorStop(
            1,
            `rgba(${rCol | 0},${gCol | 0},${bCol | 0},0)`
          );
          mg.fillStyle = grd;
          mg.fillRect(bx - br, by - br, br * 2, br * 2);
        };

        // Soft cast shadow on the surface below
        blob(
          R * 0.18,
          R * 0.3,
          R * 1.25,
          3,
          6,
          16,
          0.3 * edge * (0.4 + 0.6 * day)
        );

        const N = 6;
        for (let i = 0; i < N; i++) {
          const ang = rnd(id + "pa" + i) * Math.PI * 2;
          const dist = (0.15 + rnd(id + "pd" + i) * 0.55) * R;
          const br = (0.5 + rnd(id + "pr" + i) * 0.35) * R;
          blob(
            Math.cos(ang) * dist + R * 0.06,
            Math.sin(ang) * dist * 0.7 + R * 0.12,
            br,
            wr * 0.55,
            wg * 0.6,
            wb * 0.7,
            0.34 * edge
          );
        }
        for (let i = 0; i < N; i++) {
          const ang = rnd(id + "pa" + i) * Math.PI * 2;
          const dist = (0.15 + rnd(id + "pd" + i) * 0.55) * R;
          const br = (0.42 + rnd(id + "pr" + i) * 0.3) * R;
          blob(
            Math.cos(ang) * dist - R * 0.04,
            Math.sin(ang) * dist * 0.7 - R * 0.1,
            br,
            wr,
            wg,
            wb,
            0.44 * edge
          );
        }
        mg.restore();
        return p;
      };

      if (SPRITE_AMBIENT_CLOUDS) {
        for (const aw of AMBIENT_WISPS) {
          const [lon, lat] = cloudPosFromCoords(
            aw.lon,
            aw.lat,
            aw.id,
            aw.born,
            now2
          );
          drawWisp(lon, lat, aw.born, aw.v, aw.sz, aw.rot, aw.sp, 0.95);
        }
      }

      // Each real post is a soft cloud puff — the ONLY thing that glows
      const realDrawn: Array<{ x: number; y: number; post: GlobePost }> = [];
      for (const post of postsRef.current) {
        const [bLon, bLat] = basePostCoords(post);
        const born = new Date(post.createdAt).getTime();
        const [lon, lat] = cloudPosFromCoords(bLon, bLat, post.id, born, now2);
        const sz0 = 0.55 + rnd(post.id + "z") * 0.2;
        const p = drawPuff(lon, lat, post.id, sz0);
        if (p) {
          const isSelected = post.id === selectedIdRef.current;
          const isHovered = post.id === hoveredIdRef.current;
          const isPositive = post.kind === "positive";
          const needsHelp = !isPositive && post.allowReplies && post.replyCount === 0;
          if (isSelected || isHovered) {
            glowAt(p.x, p.y, 0.85 + 0.15 * Math.sin(now2 / 400), 0.72, true);
          } else {
            glowAt(
              p.x,
              p.y,
              (isPositive ? 0.72 : needsHelp ? 0.65 : 0.48) +
                0.14 * Math.sin(now2 / 750 + born),
              isPositive ? 0.58 : needsHelp ? 0.54 : 0.44,
              isPositive || needsHelp
            );
          }
          realDrawn.push({ x: p.x, y: p.y, post });
        }
      }

      if (!selectedIdRef.current && realDrawn.length > 0) {
        if (!shimmer || now2 - shimmer.t > 3800) {
          const cands = realDrawn.filter(
            (d) =>
              d.x > W * 0.15 &&
              d.x < W * 0.85 &&
              d.y > H * 0.18 &&
              d.y < H * 0.74
          );
          if (cands.length) {
            const pick = cands[Math.floor(Math.random() * cands.length)];
            shimmer = { id: pick.post.id, t: now2 };
          }
        }
        if (shimmer) {
          const kPulse = (now2 - shimmer.t) / 1800;
          const target = realDrawn.find((d) => d.post.id === shimmer?.id);
          if (kPulse < 1 && target) {
            glowAt(target.x, target.y, Math.sin(kPulse * Math.PI) * 0.75, 0.65);
          }
        }
      }

      if (onCoachAnchorRef.current) {
        if (!selectedIdRef.current && realDrawn.length > 0) {
          let bestAnchor: { x: number; y: number; d: number } | null = null;
          for (const item of realDrawn) {
            const d = Math.hypot(item.x - W / 2, item.y - H * 0.45);
            if (
              item.x > W * 0.15 &&
              item.x < W * 0.85 &&
              item.y > H * 0.2 &&
              item.y < H * 0.72 &&
              (!bestAnchor || d < bestAnchor.d)
            ) {
              bestAnchor = { x: item.x, y: item.y, d };
            }
          }
          onCoachAnchorRef.current(
            bestAnchor ? { x: bestAnchor.x, y: bestAnchor.y } : null
          );
        } else {
          onCoachAnchorRef.current(null);
        }
      }

      if (hoveredIdRef.current && onHoverPeekRef.current && !selectedIdRef.current) {
        const match = realDrawn.find((d) => d.post.id === hoveredIdRef.current);
        if (match) {
          onHoverPeekRef.current({ post: match.post, x: match.x, y: match.y });
        }
      }

      drawnRealRef.current = realDrawn;
      mg.globalAlpha = 1;
    }

    map.on("render", paintSky);

    map.on("mousemove", (e) => {
      if (selectedIdRef.current) {
        hoveredIdRef.current = null;
        onHoverPeekRef.current?.(null);
        return;
      }
      let best: { d: number; item: { x: number; y: number; post: GlobePost } } | null =
        null;
      for (const item of drawnRealRef.current) {
        const d = Math.hypot(item.x - e.point.x, item.y - e.point.y);
        if (d < 46 && (!best || d < best.d)) {
          best = { d, item };
        }
      }
      if (best) {
        hoveredIdRef.current = best.item.post.id;
        map.getCanvas().style.cursor = "pointer";
        onHoverPeekRef.current?.({
          post: best.item.post,
          x: best.item.x,
          y: best.item.y,
        });
      } else {
        hoveredIdRef.current = null;
        map.getCanvas().style.cursor = "grab";
        onHoverPeekRef.current?.(null);
      }
    });

    map.getContainer().addEventListener("mouseleave", () => {
      hoveredIdRef.current = null;
      onHoverPeekRef.current?.(null);
    });

    map.on("click", (e) => {
      let best: { d: number; post: GlobePost } | null = null;
      for (const item of drawnRealRef.current) {
        const d = Math.hypot(item.x - e.point.x, item.y - e.point.y);
        if (d < 48 && (!best || d < best.d)) {
          best = { d, post: item.post };
        }
      }
      if (best) {
        hoveredIdRef.current = null;
        onHoverPeekRef.current?.(null);
        const [bLon, bLat] = basePostCoords(best.post);
        const born = new Date(best.post.createdAt).getTime();
        const [lon, lat] = cloudPosFromCoords(bLon, bLat, best.post.id, born);
        map.flyTo({
          center: [lon, lat],
          zoom: Math.max(map.getZoom(), 2.4),
          speed: 0.9,
          essential: true,
        });
        onSelectRef.current(best.post);
      }
    });

    // Gentle slow Earth rotation (1 turn every 6 minutes, pauses when reading/dragging/hovering)
    const SPIN = 360 / 360;
    let lastSpin = 0;
    let loopId = 0;

    function loop(ts: number) {
      const dt = lastSpin ? Math.min(0.1, (ts - lastSpin) / 1000) : 0;
      lastSpin = ts;
      if (
        !document.hidden &&
        !selectedIdRef.current &&
        !hoveredIdRef.current &&
        !map.isMoving() &&
        !map.dragPan.isActive()
      ) {
        const z = map.getZoom();
        const c = map.getCenter();
        const speed = SPIN / Math.pow(2, Math.max(0, z - 1.6));
        map.jumpTo({ center: [c.lng + speed * dt, c.lat] });
      }
      if (!document.hidden && !map.isMoving()) {
        paintSky();
      }
      loopId = requestAnimationFrame(loop);
    }

    loopId = requestAnimationFrame(loop);

    return () => {
      disposed = true;
      clearTimeout(hdTimer);
      map.off("sourcedata", onBaseSourceData);
      cancelAnimationFrame(loopId);
      clearInterval(sunTimer);
      window.removeEventListener("resize", sizeCanvases);
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!selectedPostId || !mapRef.current || flyTrigger === 0) return;
    const post = postsRef.current.find((p) => p.id === selectedPostId);
    if (!post) return;
    const [bLon, bLat] = basePostCoords(post);
    const [lon, lat] = cloudPosFromCoords(
      bLon,
      bLat,
      post.id,
      new Date(post.createdAt).getTime()
    );
    mapRef.current.flyTo({
      center: [lon, lat],
      zoom: 2.6,
      speed: 0.85,
      essential: true,
    });
  }, [selectedPostId, flyTrigger]);

  return (
    <>
      <div
        className={`fixed inset-0 -z-10 transition-colors duration-700 ${
          isLight ? "sky-bg-light" : "sky-bg-dark"
        }`}
      />
      <div
        ref={starsContainerRef}
        className="pointer-events-none fixed inset-0 z-0 h-full w-full"
      />
      <canvas
        ref={haloCanvasRef}
        className="pointer-events-none fixed inset-0 z-0 h-full w-full"
      />
      <div ref={mapContainerRef} className="fixed inset-0 z-[1] h-full w-full" />
    </>
  );
}
