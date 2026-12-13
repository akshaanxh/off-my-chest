"use client";

import { useEffect, useRef } from "react";
import * as maplibregl from "maplibre-gl";

export interface GlobePost {
  id: string;
  title: string;
  body: string;
  mood: string;
  tags: string[];
  allowReplies: boolean;
  empathyCount: number;
  replyCount: number;
  createdAt: string;
  isMine: boolean;
  hasReacted: boolean;
  myThreadId: string | null;
}

function hashToCoords(id: string): [number, number] {
  let h1 = 2166136261;
  let h2 = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h1 ^= id.charCodeAt(i);
    h1 = Math.imul(h1, 16777619);
    h2 ^= id.charCodeAt(id.length - 1 - i);
    h2 = Math.imul(h2, 16777619);
  }
  const lng = ((Math.abs(h1) % 36000) / 100) - 180;
  const lat = ((Math.abs(h2) % 12000) / 100) - 60;
  return [lng, lat];
}

function createCloudSvgElement(
  isPicked: boolean,
  isMine: boolean,
  hasReplies: boolean
): HTMLDivElement {
  const wrap = document.createElement("div");
  wrap.className = `cloud-marker relative select-none ${isPicked ? "picked" : ""}`;
  wrap.style.width = "62px";
  wrap.style.height = "42px";

  const glowColor = isMine
    ? "rgba(244, 196, 134, 0.9)"
    : hasReplies
      ? "rgba(154, 209, 194, 0.85)"
      : "rgba(255, 255, 255, 0.88)";

  wrap.innerHTML = `
    <svg viewBox="0 0 80 54" width="62" height="42" style="overflow:visible; filter: drop-shadow(3px 8px 6px rgba(0,0,0,0.45));">
      <path
        d="M20 42h40a12 12 0 0 0 2-23.8A16 16 0 0 0 31 12a14 14 0 0 0-13.5 10.5A10 10 0 0 0 20 42Z"
        fill="rgba(255,255,255,0.92)"
        stroke="${glowColor}"
        stroke-width="${isPicked ? "2.4" : "1.2"}"
      />
      <path
        d="M24 38h33a9 9 0 0 0 1-17.9 12 12 0 0 0-23-4.6 10.5 10.5 0 0 0-10.2 7.8A7.5 7.5 0 0 0 24 38Z"
        fill="rgba(255,255,255,0.98)"
      />
    </svg>
  `;
  return wrap;
}

interface EarthGlobeProps {
  posts: GlobePost[];
  selectedPostId: string | null;
  flyTrigger: number;
  isLight: boolean;
  onSelectPost: (post: GlobePost) => void;
}

export function EarthGlobe({
  posts,
  selectedPostId,
  flyTrigger,
  isLight,
  onSelectPost,
}: EarthGlobeProps) {
  const spaceCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const haloCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const mistCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<Map<string, maplibregl.Marker>>(new Map());
  const isInteractingRef = useRef(false);
  const onSelectRef = useRef(onSelectPost);
  onSelectRef.current = onSelectPost;

  // 1. Starfield (#space) & Atmospheric Halo (#halo) & Drifting Mist (#mist)
  useEffect(() => {
    const spaceCanvas = spaceCanvasRef.current;
    const haloCanvas = haloCanvasRef.current;
    const mistCanvas = mistCanvasRef.current;
    if (!spaceCanvas || !haloCanvas || !mistCanvas) return;

    const sCtx = spaceCanvas.getContext("2d");
    const hCtx = haloCanvas.getContext("2d");
    const mCtx = mistCanvas.getContext("2d");
    if (!sCtx || !hCtx || !mCtx) return;

    let animId = 0;
    let width = window.innerWidth;
    let height = window.innerHeight;

    const stars = Array.from({ length: 160 }, () => ({
      x: Math.random(),
      y: Math.random(),
      r: Math.random() * 1.3 + 0.3,
      phase: Math.random() * Math.PI * 2,
      speed: 0.008 + Math.random() * 0.015,
    }));

    const mistPuffs = Array.from({ length: 9 }, (_, i) => ({
      x: (i / 9) * 1.2 - 0.1,
      y: 0.2 + Math.random() * 0.6,
      rx: 120 + Math.random() * 160,
      ry: 40 + Math.random() * 60,
      vx: 0.00012 + Math.random() * 0.00018,
      alpha: 0.03 + Math.random() * 0.04,
    }));

    function resize() {
      width = window.innerWidth;
      height = window.innerHeight;
      if (spaceCanvas) {
        spaceCanvas.width = width;
        spaceCanvas.height = height;
      }
      if (haloCanvas) {
        haloCanvas.width = width;
        haloCanvas.height = height;
      }
      if (mistCanvas) {
        mistCanvas.width = width;
        mistCanvas.height = height;
      }
    }

    resize();
    window.addEventListener("resize", resize);

    function drawFrame() {
      const cx = width / 2;
      const cy = height / 2;
      const radius = Math.min(width, height) * 0.36;

      // Space stars (dark mode only)
      sCtx!.clearRect(0, 0, width, height);
      if (!isLight) {
        for (const st of stars) {
          st.phase += st.speed;
          const alpha = 0.25 + 0.55 * ((Math.sin(st.phase) + 1) / 2);
          sCtx!.fillStyle = `rgba(241, 244, 248, ${alpha.toFixed(2)})`;
          sCtx!.beginPath();
          sCtx!.arc(st.x * width, st.y * height, st.r, 0, Math.PI * 2);
          sCtx!.fill();
        }
      }

      // Atmospheric Halo & Light-mode ground shadow
      hCtx!.clearRect(0, 0, width, height);
      if (isLight) {
        const shadowGrad = hCtx!.createRadialGradient(
          cx,
          cy + radius * 1.08,
          radius * 0.08,
          cx,
          cy + radius * 1.08,
          radius * 0.9
        );
        shadowGrad.addColorStop(0, "rgba(20, 40, 70, 0.22)");
        shadowGrad.addColorStop(1, "rgba(20, 40, 70, 0)");
        hCtx!.save();
        hCtx!.translate(cx, cy + radius * 1.08);
        hCtx!.scale(1.3, 0.22);
        hCtx!.translate(-cx, -(cy + radius * 1.08));
        hCtx!.fillStyle = shadowGrad;
        hCtx!.beginPath();
        hCtx!.arc(cx, cy + radius * 1.08, radius * 0.9, 0, Math.PI * 2);
        hCtx!.fill();
        hCtx!.restore();
      } else {
        const haloGrad = hCtx!.createRadialGradient(
          cx,
          cy,
          radius * 0.78,
          cx,
          cy,
          radius * 1.48
        );
        haloGrad.addColorStop(0, "rgba(62, 130, 247, 0.24)");
        haloGrad.addColorStop(0.55, "rgba(40, 90, 190, 0.1)");
        haloGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
        hCtx!.fillStyle = haloGrad;
        hCtx!.fillRect(0, 0, width, height);
      }

      // Drifting macro mist (#mist)
      mCtx!.clearRect(0, 0, width, height);
      for (const puff of mistPuffs) {
        puff.x += puff.vx;
        if (puff.x > 1.25) puff.x = -0.25;
        const px = puff.x * width;
        const py = puff.y * height;
        const g = mCtx!.createRadialGradient(px, py, 10, px, py, puff.rx);
        g.addColorStop(
          0,
          isLight
            ? `rgba(255, 255, 255, ${(puff.alpha * 1.4).toFixed(3)})`
            : `rgba(220, 234, 255, ${puff.alpha.toFixed(3)})`
        );
        g.addColorStop(1, "rgba(255, 255, 255, 0)");
        mCtx!.save();
        mCtx!.translate(px, py);
        mCtx!.scale(1, puff.ry / puff.rx);
        mCtx!.translate(-px, -py);
        mCtx!.fillStyle = g;
        mCtx!.beginPath();
        mCtx!.arc(px, py, puff.rx, 0, Math.PI * 2);
        mCtx!.fill();
        mCtx!.restore();
      }

      animId = requestAnimationFrame(drawFrame);
    }

    animId = requestAnimationFrame(drawFrame);
    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener("resize", resize);
    };
  }, [isLight]);

  // 2. Initialize MapLibre GL 3D Globe
  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container || mapRef.current) return;

    const map = new maplibregl.Map({
      container,
      center: [20, 18],
      zoom: 1.55,
      minZoom: 0.9,
      maxZoom: 5.5,
      attributionControl: { compact: true },
      style: {
        version: 8,
        projection: { type: "globe" },
        sources: {
          earth: {
            type: "raster",
            tiles: [
              "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
            ],
            tileSize: 256,
            maxzoom: 8,
            attribution: "© Esri, Maxar, Earthstar Geographics",
          },
        },
        layers: [
          {
            id: "earth-layer",
            type: "raster",
            source: "earth",
            paint: {
              "raster-brightness-min": 0.0,
              "raster-brightness-max": 0.72,
              "raster-saturation": -0.15,
              "raster-contrast": 0.12,
            },
          },
        ],
      },
    });

    map.on("mousedown", () => {
      isInteractingRef.current = true;
    });
    map.on("touchstart", () => {
      isInteractingRef.current = true;
    });
    map.on("dragend", () => {
      setTimeout(() => {
        isInteractingRef.current = false;
      }, 2500);
    });

    mapRef.current = map;

    const spinTimer = setInterval(() => {
      if (!mapRef.current || isInteractingRef.current) return;
      const center = mapRef.current.getCenter();
      mapRef.current.setCenter([center.lng + 0.06, center.lat]);
    }, 50);

    return () => {
      clearInterval(spinTimer);
      markersRef.current.forEach((m) => m.remove());
      markersRef.current.clear();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Update Earth brightness for Dark vs Light mode
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.isStyleLoaded()) return;
    if (map.getLayer("earth-layer")) {
      map.setPaintProperty(
        "earth-layer",
        "raster-brightness-max",
        isLight ? 1.0 : 0.72
      );
    }
  }, [isLight]);

  // 3. Sync Floating Cloud Markers for every Post
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const activeIds = new Set(posts.map((p) => p.id));

    // Remove old markers
    for (const [id, marker] of markersRef.current.entries()) {
      if (!activeIds.has(id)) {
        marker.remove();
        markersRef.current.delete(id);
      }
    }

    // Add or update markers
    for (const post of posts) {
      const isPicked = post.id === selectedPostId;
      const existing = markersRef.current.get(post.id);
      if (existing) {
        const el = existing.getElement();
        if (isPicked) el.classList.add("picked");
        else el.classList.remove("picked");
        continue;
      }

      const [lng, lat] = hashToCoords(post.id);
      const el = createCloudSvgElement(
        isPicked,
        post.isMine,
        post.replyCount > 0
      );
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        isInteractingRef.current = true;
        map.flyTo({
          center: [lng, lat],
          zoom: Math.max(map.getZoom(), 2.4),
          speed: 0.9,
          essential: true,
        });
        onSelectRef.current(post);
      });

      const marker = new maplibregl.Marker({ element: el, anchor: "center" })
        .setLngLat([lng, lat])
        .addTo(map);

      markersRef.current.set(post.id, marker);
    }
  }, [posts, selectedPostId]);

  // 4. Fly to selected post when triggered externally (e.g. "random cloud")
  useEffect(() => {
    if (!selectedPostId || !mapRef.current || flyTrigger === 0) return;
    const [lng, lat] = hashToCoords(selectedPostId);
    isInteractingRef.current = true;
    mapRef.current.flyTo({
      center: [lng, lat],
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
      <canvas
        ref={spaceCanvasRef}
        className="pointer-events-none fixed inset-0 z-0"
      />
      <canvas
        ref={haloCanvasRef}
        className="pointer-events-none fixed inset-0 z-0"
      />
      <div ref={mapContainerRef} className="fixed inset-0 z-[1] h-full w-full" />
      <canvas
        ref={mistCanvasRef}
        className="pointer-events-none fixed inset-0 z-[2]"
      />
    </>
  );
}
