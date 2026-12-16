import React, { useEffect, useRef, useState } from 'react';

type LatLon = [number, number]; // [lat, lon] in degrees

// Geographic continent polygons [lat, lon] for crisp land-only dot-matrix projection
const AFRICA_POLY: LatLon[] = [
  [35.8, -5.8], [36.8, 3.0], [37.3, 10.5], [33.0, 12.0], [31.5, 20.0],
  [32.8, 22.0], [31.3, 32.5], [28.0, 34.5], [22.0, 36.8], [15.5, 39.5],
  [12.0, 43.5], [11.8, 51.3], [4.5, 48.0], [-1.0, 41.5], [-4.5, 39.5],
  [-10.5, 40.5], [-16.0, 40.0], [-20.0, 34.8], [-26.0, 32.9], [-28.5, 32.5],
  [-33.8, 25.6], [-34.8, 20.0], [-33.9, 18.4], [-28.5, 16.5], [-22.0, 14.2],
  [-17.0, 11.8], [-12.5, 13.4], [-6.0, 12.2], [-1.5, 9.3], [2.0, 9.7],
  [4.0, 9.2], [4.5, 5.8], [6.4, 3.4], [5.5, -0.2], [4.8, -4.0],
  [4.5, -7.5], [7.0, -11.5], [11.0, -15.5], [14.7, -17.5], [19.0, -16.2],
  [24.0, -15.8], [28.0, -13.0], [32.0, -9.5], [35.0, -6.2],
];

const MADAGASCAR_POLY: LatLon[] = [
  [-12.0, 49.3], [-15.5, 50.2], [-20.0, 48.8], [-25.2, 47.0],
  [-25.5, 44.5], [-21.5, 43.3], [-16.0, 44.8], [-13.5, 48.0],
];

const EUROPE_POLY: LatLon[] = [
  [36.0, -9.0], [37.0, -5.5], [36.8, -2.0], [41.5, 2.0], [43.3, 5.4],
  [44.4, 8.9], [41.9, 12.5], [38.0, 15.8], [40.5, 18.0], [45.0, 14.0],
  [42.0, 19.3], [37.5, 23.5], [40.5, 26.5], [43.5, 28.5], [46.5, 31.0],
  [47.0, 39.0], [55.0, 42.0], [65.0, 42.0], [69.0, 32.0], [71.0, 26.0],
  [68.0, 16.0], [63.5, 9.5], [59.0, 5.5], [57.5, 10.5], [54.0, 9.0],
  [52.5, 4.5], [51.0, 2.0], [48.5, -4.5], [43.5, -1.8], [43.0, -9.2],
  [38.7, -9.4],
];

const UK_POLY: LatLon[] = [
  [50.2, -5.5], [51.5, 1.4], [54.5, -0.5], [58.5, -3.0], [57.5, -6.5],
  [54.0, -4.5], [52.0, -5.2],
];

const ASIA_POLY: LatLon[] = [
  [41.0, 29.0], [37.0, 27.5], [36.5, 36.0], [31.2, 34.2], [29.5, 35.0],
  [21.5, 39.0], [12.8, 43.5], [15.0, 52.0], [22.5, 59.8], [26.0, 56.2],
  [25.0, 62.0], [24.8, 67.0], [20.0, 72.8], [8.1, 77.5], [13.0, 80.3],
  [21.5, 88.0], [22.0, 91.5], [16.5, 96.2], [7.5, 99.5], [1.3, 103.8],
  [6.5, 102.0], [10.5, 104.5], [9.0, 105.5], [14.0, 109.2], [21.0, 107.0],
  [23.0, 116.5], [31.0, 122.0], [35.0, 120.5], [39.5, 122.0], [35.0, 129.0],
  [42.0, 131.0], [50.0, 140.5], [60.0, 165.0], [66.5, 178.0], [71.0, 140.0],
  [73.5, 105.0], [72.0, 75.0], [68.0, 58.0], [64.0, 42.0], [55.0, 42.0],
  [47.0, 39.0], [43.0, 41.0], [41.5, 36.0],
];

const JAPAN_POLY: LatLon[] = [
  [31.5, 130.5], [34.5, 136.5], [36.0, 140.5], [41.5, 141.5], [45.0, 142.0],
  [42.5, 140.0], [38.0, 139.0], [35.0, 133.0], [33.0, 130.0],
];

const INDONESIA_POLY: LatLon[] = [
  [5.5, 95.3], [1.0, 103.0], [-6.0, 106.0], [-8.5, 115.0], [-8.2, 120.0],
  [-6.5, 116.0], [-3.0, 106.0], [1.5, 98.0],
];

const NORTH_AMERICA_POLY: LatLon[] = [
  [70.0, -162.0], [65.5, -168.0], [60.0, -165.0], [55.0, -160.0], [59.0, -140.0],
  [55.0, -133.0], [48.5, -124.8], [40.0, -124.2], [32.5, -117.1], [23.0, -110.0],
  [18.0, -103.0], [14.5, -92.2], [8.5, -83.0], [9.0, -77.5], [11.5, -83.5],
  [18.0, -88.0], [21.5, -87.0], [20.0, -96.5], [26.0, -97.2], [29.5, -90.0],
  [25.2, -80.3], [32.0, -80.8], [38.0, -75.2], [41.0, -70.0], [45.0, -67.0],
  [47.0, -53.0], [53.0, -56.0], [60.0, -64.5], [63.0, -78.0], [68.0, -82.0],
  [71.5, -95.0], [70.5, -125.0],
];

const GREENLAND_POLY: LatLon[] = [
  [60.0, -44.0], [66.0, -36.0], [75.0, -19.0], [82.0, -25.0], [81.5, -52.0],
  [76.0, -68.0], [68.0, -53.0],
];

const SOUTH_AMERICA_POLY: LatLon[] = [
  [12.0, -72.0], [10.5, -62.0], [6.5, -54.0], [1.5, -50.0], [-5.5, -35.2],
  [-13.0, -38.5], [-23.0, -43.0], [-34.0, -53.5], [-41.0, -64.0], [-52.0, -68.5],
  [-55.0, -68.0], [-50.0, -75.0], [-42.0, -74.0], [-33.0, -71.7], [-20.0, -70.2],
  [-12.0, -77.2], [-5.0, -81.2], [2.0, -78.0], [8.5, -77.5],
];

const AUSTRALIA_POLY: LatLon[] = [
  [-12.5, 131.0], [-12.0, 136.8], [-15.5, 136.5], [-12.5, 142.5], [-20.0, 149.0],
  [-28.0, 153.6], [-37.5, 150.0], [-38.5, 144.5], [-35.0, 136.0], [-32.0, 128.0],
  [-34.5, 115.2], [-27.0, 113.8], [-21.5, 114.2], [-16.5, 122.5], [-14.0, 126.5],
];

const OTHER_CONTINENTS: LatLon[][] = [
  EUROPE_POLY,
  UK_POLY,
  ASIA_POLY,
  JAPAN_POLY,
  INDONESIA_POLY,
  NORTH_AMERICA_POLY,
  GREENLAND_POLY,
  SOUTH_AMERICA_POLY,
  AUSTRALIA_POLY,
];

function pointInPolygon(lat: number, lon: number, poly: LatLon[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const yi = poly[i][0];
    const xi = poly[i][1];
    const yj = poly[j][0];
    const xj = poly[j][1];
    const intersect =
      yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

interface LandDot {
  lat: number;
  lon: number;
  isAfrica: boolean;
}

interface HubNode {
  lat: number;
  lon: number;
  name: string;
  isAfrica: boolean;
}

const HUBS: HubNode[] = [
  { lat: 5.36, lon: -4.01, name: 'Abidjan', isAfrica: true },      // 0
  { lat: 14.71, lon: -17.46, name: 'Dakar', isAfrica: true },     // 1
  { lat: 5.60, lon: -0.18, name: 'Accra', isAfrica: true },       // 2
  { lat: 6.52, lon: 3.38, name: 'Lagos', isAfrica: true },        // 3
  { lat: 4.05, lon: 9.77, name: 'Douala', isAfrica: true },       // 4
  { lat: -1.29, lon: 36.82, name: 'Nairobi', isAfrica: true },    // 5
  { lat: -26.20, lon: 28.04, name: 'Johannesburg', isAfrica: true }, // 6
  { lat: 33.57, lon: -7.59, name: 'Casablanca', isAfrica: true }, // 7
  { lat: 48.86, lon: 2.35, name: 'Paris', isAfrica: false },      // 8
  { lat: 51.51, lon: -0.12, name: 'Londres', isAfrica: false },   // 9
  { lat: 40.71, lon: -74.00, name: 'New York', isAfrica: false }, // 10
];

const ARC_PAIRS: [number, number][] = [
  [0, 1], // Abidjan - Dakar
  [0, 3], // Abidjan - Lagos
  [2, 5], // Accra - Nairobi
  [3, 6], // Lagos - Johannesburg
  [1, 7], // Dakar - Casablanca
  [0, 8], // Abidjan - Paris (diaspora)
  [3, 9], // Lagos - Londres (diaspora)
  [1, 10], // Dakar - New York (diaspora)
];

export const RotatingGlobe: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // High-density Fibonacci sphere lattice filtered strictly to land polygons
    const totalSamples = 6400;
    const landDots: LandDot[] = [];
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));

    for (let i = 0; i < totalSamples; i++) {
      const y = 1 - (i / (totalSamples - 1)) * 2;
      const latRad = Math.asin(y);
      const lonRad = ((goldenAngle * i) % (Math.PI * 2)) - Math.PI;
      const latDeg = (latRad * 180) / Math.PI;
      const lonDeg = (lonRad * 180) / Math.PI;

      const inAfrica =
        pointInPolygon(latDeg, lonDeg, AFRICA_POLY) ||
        pointInPolygon(latDeg, lonDeg, MADAGASCAR_POLY);

      if (inAfrica) {
        landDots.push({ lat: latRad, lon: lonRad, isAfrica: true });
        continue;
      }

      let inOther = false;
      for (let c = 0; c < OTHER_CONTINENTS.length; c++) {
        if (pointInPolygon(latDeg, lonDeg, OTHER_CONTINENTS[c])) {
          inOther = true;
          break;
        }
      }
      if (inOther) {
        landDots.push({ lat: latRad, lon: lonRad, isAfrica: false });
      }
    }

    // Orientation state: start centered toward Africa (-0.22 rad lon, slight downward tilt)
    let rotY = -0.22;
    let tiltX = 0.22;
    let velY = 0;
    let velX = 0;
    let isPointerDown = false;
    let lastPointerX = 0;
    let lastPointerY = 0;
    let lastDragAt = 0;

    const onPointerDown = (e: PointerEvent) => {
      isPointerDown = true;
      lastPointerX = e.clientX;
      lastPointerY = e.clientY;
      velY = 0;
      velX = 0;
      setDragging(true);
      canvas.setPointerCapture(e.pointerId);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!isPointerDown) return;
      const dx = e.clientX - lastPointerX;
      const dy = e.clientY - lastPointerY;
      lastPointerX = e.clientX;
      lastPointerY = e.clientY;
      lastDragAt = performance.now();

      const sens = 0.0052;
      rotY += dx * sens;
      tiltX = Math.max(-0.55, Math.min(0.75, tiltX + dy * sens));
      velY = dx * sens * 0.65;
      velX = dy * sens * 0.45;
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!isPointerDown) return;
      isPointerDown = false;
      setDragging(false);
      lastDragAt = performance.now();
      if (canvas.hasPointerCapture(e.pointerId)) {
        canvas.releasePointerCapture(e.pointerId);
      }
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerUp);

    const project = (
      lat: number,
      lon: number,
      radius: number,
      cx: number,
      cy: number,
      currentRotY: number,
      currentTiltX: number
    ) => {
      const phi = lat;
      const theta = lon + currentRotY;
      const x0 = radius * Math.cos(phi) * Math.sin(theta);
      const y0 = -radius * Math.sin(phi);
      const z0 = radius * Math.cos(phi) * Math.cos(theta);

      const cosT = Math.cos(currentTiltX);
      const sinT = Math.sin(currentTiltX);
      const y1 = y0 * cosT - z0 * sinT;
      const z1 = y0 * sinT + z0 * cosT;

      return { x: cx + x0, y: cy + y1, z: z1 };
    };

    const draw = (timeMs: number) => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cssW = canvas.clientWidth || 760;
      const cssH = canvas.clientHeight || 330;
      if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
        canvas.width = Math.round(cssW * dpr);
        canvas.height = Math.round(cssH * dpr);
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, cssW, cssH);

      const radius = Math.min(cssW * 0.43, cssH * 0.96, 310);
      const cx = cssW / 2;
      const cy = radius + 24;

      // Outer atmospheric violet rim halo
      const halo = ctx.createRadialGradient(cx, cy, radius * 0.72, cx, cy, radius * 1.24);
      halo.addColorStop(0, 'rgba(138, 76, 243, 0.25)');
      halo.addColorStop(0.55, 'rgba(167, 139, 250, 0.1)');
      halo.addColorStop(1, 'rgba(10, 12, 16, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 1.24, 0, Math.PI * 2);
      ctx.fill();

      // Deep ocean sphere body
      const sphereGrad = ctx.createRadialGradient(
        cx - radius * 0.22,
        cy - radius * 0.35,
        radius * 0.08,
        cx,
        cy,
        radius
      );
      sphereGrad.addColorStop(0, '#1E1733');
      sphereGrad.addColorStop(0.58, '#100E1B');
      sphereGrad.addColorStop(1, '#08090F');
      ctx.fillStyle = sphereGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fill();

      // Subtle latitude / longitude graticule lines for 3D depth
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.clip();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.038)';
      ctx.lineWidth = 0.8;

      for (let latDeg = -60; latDeg <= 60; latDeg += 30) {
        ctx.beginPath();
        let started = false;
        for (let lonDeg = -180; lonDeg <= 180; lonDeg += 8) {
          const p = project((latDeg * Math.PI) / 180, (lonDeg * Math.PI) / 180, radius * 0.992, cx, cy, rotY, tiltX);
          if (p.z < 0) {
            started = false;
            continue;
          }
          if (!started) {
            ctx.moveTo(p.x, p.y);
            started = true;
          } else {
            ctx.lineTo(p.x, p.y);
          }
        }
        ctx.stroke();
      }
      ctx.restore();

      // Crisp horizon rim
      ctx.strokeStyle = 'rgba(180, 148, 255, 0.24)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.stroke();

      // Draw back-hemisphere faint continent dots first (very subtle depth cue)
      for (let i = 0; i < landDots.length; i++) {
        const pt = landDots[i];
        const p = project(pt.lat, pt.lon, radius * 0.988, cx, cy, rotY, tiltX);
        if (p.z >= 0) continue;
        ctx.fillStyle = pt.isAfrica ? 'rgba(208, 184, 255, 0.09)' : 'rgba(255, 255, 255, 0.035)';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 1.0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Draw front-hemisphere landmass dots (Other continents subdued, Africa highlighted)
      for (let i = 0; i < landDots.length; i++) {
        const pt = landDots[i];
        const p = project(pt.lat, pt.lon, radius * 0.992, cx, cy, rotY, tiltX);
        if (p.z < -radius * 0.02) continue;

        const depth = Math.max(0, Math.min(1, (p.z + radius * 0.05) / (radius * 1.05)));
        if (pt.isAfrica) {
          // Bright crisp dots making Africa unmistakably prominent
          ctx.fillStyle = `rgba(255, 255, 255, ${(0.42 + depth * 0.56).toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, 1.45 + depth * 0.72, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // Clearly visible rest of the world in muted cool violet-slate dot-matrix
          ctx.fillStyle = `rgba(206, 192, 245, ${(0.12 + depth * 0.24).toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, 1.05 + depth * 0.35, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Draw glowing connection arcs (African hubs + diaspora routes)
      ARC_PAIRS.forEach(([aIdx, bIdx], idx) => {
        const a = HUBS[aIdx];
        const b = HUBS[bIdx];
        const pa = project((a.lat * Math.PI) / 180, (a.lon * Math.PI) / 180, radius * 0.995, cx, cy, rotY, tiltX);
        const pb = project((b.lat * Math.PI) / 180, (b.lon * Math.PI) / 180, radius * 0.995, cx, cy, rotY, tiltX);
        if (pa.z < -20 && pb.z < -20) return;

        const dist = Math.hypot(pb.x - pa.x, pb.y - pa.y);
        const midX = (pa.x + pb.x) / 2;
        const midY = (pa.y + pb.y) / 2 - Math.min(95, dist * 0.38);

        const isDiaspora = !a.isAfrica || !b.isAfrica;
        ctx.strokeStyle = isDiaspora ? 'rgba(245, 185, 66, 0.32)' : 'rgba(168, 121, 250, 0.56)';
        ctx.lineWidth = isDiaspora ? 1.0 : 1.3;
        ctx.beginPath();
        ctx.moveTo(pa.x, pa.y);
        ctx.quadraticCurveTo(midX, midY, pb.x, pb.y);
        ctx.stroke();

        // Moving golden/white pulse along arc
        const t = prefersReduced ? 0.5 : ((timeMs * 0.00038 + idx * 0.19) % 1);
        const mt = 1 - t;
        const px = mt * mt * pa.x + 2 * mt * t * midX + t * t * pb.x;
        const py = mt * mt * pa.y + 2 * mt * t * midY + t * t * pb.y;

        ctx.fillStyle = isDiaspora ? 'rgba(251, 191, 36, 0.95)' : '#FFFFFF';
        ctx.beginPath();
        ctx.arc(px, py, 2.2, 0, Math.PI * 2);
        ctx.fill();
      });

      // Hub nodes
      HUBS.forEach((hub, idx) => {
        const p = project((hub.lat * Math.PI) / 180, (hub.lon * Math.PI) / 180, radius * 0.996, cx, cy, rotY, tiltX);
        if (p.z < 5) return;
        const pulse = prefersReduced ? 1 : 0.78 + 0.3 * Math.sin(timeMs * 0.0038 + idx);

        ctx.fillStyle = hub.isAfrica
          ? `rgba(251, 191, 36, ${(0.34 * pulse).toFixed(2)})`
          : `rgba(138, 76, 243, ${(0.34 * pulse).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, (hub.isAfrica ? 7.5 : 5.5) * pulse, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = hub.isAfrica ? '#FBBF24' : '#C4B5FD';
        ctx.beginPath();
        ctx.arc(p.x, p.y, hub.isAfrica ? 2.5 : 1.9, 0, Math.PI * 2);
        ctx.fill();
      });

      ctx.restore();
    };

    let animId = 0;
    let lastTime = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(48, now - lastTime);
      lastTime = now;

      if (!isPointerDown) {
        if (Math.abs(velY) > 0.0001 || Math.abs(velX) > 0.0001) {
          rotY += velY;
          tiltX = Math.max(-0.55, Math.min(0.75, tiltX + velX));
          velY *= 0.93;
          velX *= 0.93;
        } else if (!prefersReduced && now - lastDragAt > 600) {
          rotY += dt * 0.00018;
        }
      }

      draw(now);
      animId = requestAnimationFrame(tick);
    };

    draw(performance.now());
    animId = requestAnimationFrame(tick);

    return () => {
      if (animId) cancelAnimationFrame(animId);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerUp);
    };
  }, []);

  return (
    <div className="vl-globe-stage">
      <canvas
        ref={canvasRef}
        className={`vl-globe-canvas ${dragging ? 'is-dragging' : ''}`}
        aria-label="Globe terrestre interactif mettant l'Afrique en évidence — glissez pour faire tourner"
        role="img"
      />
      <div className="vl-globe-fade" aria-hidden="true" />
      <div className="vl-globe-hint" aria-hidden="true">
        Glissez pour faire tourner le globe
      </div>
    </div>
  );
};
