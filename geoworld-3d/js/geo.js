// Utilidades geodésicas: ENU local (+X Este, +Y Arriba, -Z Norte), WGS84 <-> UTM ETRS89 y limpieza de polígonos
(function (GW) {
  'use strict';

  const DEG2RAD = Math.PI / 180;
  const RAD2DEG = 180 / Math.PI;

  const WGS84_A = 6378137.0;
  const WGS84_F = 1 / 298.257223563;
  const WGS84_E2 = WGS84_F * (2 - WGS84_F);
  const WGS84_EP2 = WGS84_E2 / (1 - WGS84_E2);
  const UTM_K0 = 0.9996;

  class LocalProjection {
    constructor(originLat, originLon, radiusMeters) {
      this.originLat = originLat;
      this.originLon = originLon;
      this.radiusMeters = radiusMeters || 220;

      const latRad = originLat * DEG2RAD;
      this.metersPerDegLat =
        111132.92 - 559.82 * Math.cos(2 * latRad) + 1.175 * Math.cos(4 * latRad);
      this.metersPerDegLon =
        111412.84 * Math.cos(latRad) - 93.5 * Math.cos(3 * latRad);

      const dLat = this.radiusMeters / this.metersPerDegLat;
      const dLon = this.radiusMeters / this.metersPerDegLon;

      this.bounds = {
        minLat: originLat - dLat,
        maxLat: originLat + dLat,
        minLon: originLon - dLon,
        maxLon: originLon + dLon,
        minX: -this.radiusMeters,
        maxX: this.radiusMeters,
        minZ: -this.radiusMeters, // Norte
        maxZ: this.radiusMeters,  // Sur
        sizeMeters: this.radiusMeters * 2
      };

      this.utmZone = Math.floor((originLon + 180) / 6) + 1;
      this.epsgCode = 25800 + this.utmZone; // 25829, 25830, 25831
    }

    latLonToXZ(lat, lon) {
      return {
        x: (lon - this.originLon) * this.metersPerDegLon,
        z: -(lat - this.originLat) * this.metersPerDegLat
      };
    }

    xzToLatLon(x, z) {
      return {
        lat: this.originLat - z / this.metersPerDegLat,
        lon: this.originLon + x / this.metersPerDegLon
      };
    }

    xzToOrthoUV(x, z) {
      return {
        u: (x - this.bounds.minX) / this.bounds.sizeMeters,
        v: (this.bounds.maxZ - z) / this.bounds.sizeMeters
      };
    }

    isInside(x, z, margin) {
      const m = margin || 0;
      return (
        x >= this.bounds.minX - m &&
        x <= this.bounds.maxX + m &&
        z >= this.bounds.minZ - m &&
        z <= this.bounds.maxZ + m
      );
    }

    getUTMBBox() {
      const sw = latLonToUTM(this.bounds.minLat, this.bounds.minLon, this.utmZone);
      const ne = latLonToUTM(this.bounds.maxLat, this.bounds.maxLon, this.utmZone);
      return {
        minE: Math.min(sw.easting, ne.easting),
        minN: Math.min(sw.northing, ne.northing),
        maxE: Math.max(sw.easting, ne.easting),
        maxN: Math.max(sw.northing, ne.northing),
        zone: this.utmZone,
        epsg: this.epsgCode
      };
    }
  }

  function latLonToUTM(lat, lon, forceZone) {
    const zone = forceZone != null ? forceZone : Math.floor((lon + 180) / 6) + 1;
    const lon0 = ((zone - 1) * 6 - 180 + 3) * DEG2RAD;
    const phi = lat * DEG2RAD;
    const lam = lon * DEG2RAD;

    const sinP = Math.sin(phi);
    const cosP = Math.cos(phi);
    const tanP = Math.tan(phi);

    const N = WGS84_A / Math.sqrt(1 - WGS84_E2 * sinP * sinP);
    const T = tanP * tanP;
    const C = WGS84_EP2 * cosP * cosP;
    const A = cosP * (lam - lon0);

    const e2 = WGS84_E2;
    const e4 = e2 * e2;
    const e6 = e4 * e2;

    const M =
      WGS84_A *
      ((1 - e2 / 4 - (3 * e4) / 64 - (5 * e6) / 256) * phi -
        ((3 * e2) / 8 + (3 * e4) / 32 + (45 * e6) / 1024) * Math.sin(2 * phi) +
        ((15 * e4) / 256 + (45 * e6) / 1024) * Math.sin(4 * phi) -
        ((35 * e6) / 3072) * Math.sin(6 * phi));

    const easting =
      500000 +
      UTM_K0 *
        N *
        (A +
          ((1 - T + C) * Math.pow(A, 3)) / 6 +
          ((5 - 18 * T + T * T + 72 * C - 58 * WGS84_EP2) * Math.pow(A, 5)) / 120);

    let northing =
      UTM_K0 *
      (M +
        N *
          tanP *
          ((A * A) / 2 +
            ((5 - T + 9 * C + 4 * C * C) * Math.pow(A, 4)) / 24 +
            ((61 - 58 * T + T * T + 600 * C - 330 * WGS84_EP2) * Math.pow(A, 6)) / 720));

    if (lat < 0) northing += 10000000;
    return { easting: easting, northing: northing, zone: zone };
  }

  function utmToLatLon(easting, northing, zone, northern) {
    const isNorth = northern !== false;
    const x = easting - 500000.0;
    const y = isNorth ? northing : northing - 10000000.0;

    const e2 = WGS84_E2;
    const e4 = e2 * e2;
    const e6 = e4 * e2;
    const e1 = (1 - Math.sqrt(1 - e2)) / (1 + Math.sqrt(1 - e2));

    const M = y / UTM_K0;
    const mu = M / (WGS84_A * (1 - e2 / 4 - (3 * e4) / 64 - (5 * e6) / 256));

    const phi1 =
      mu +
      ((3 * e1) / 2 - (27 * Math.pow(e1, 3)) / 32) * Math.sin(2 * mu) +
      ((21 * e1 * e1) / 16 - (55 * Math.pow(e1, 4)) / 32) * Math.sin(4 * mu) +
      ((151 * Math.pow(e1, 3)) / 96) * Math.sin(6 * mu) +
      ((1097 * Math.pow(e1, 4)) / 512) * Math.sin(8 * mu);

    const sinP1 = Math.sin(phi1);
    const cosP1 = Math.cos(phi1);
    const tanP1 = Math.tan(phi1);

    const N1 = WGS84_A / Math.sqrt(1 - e2 * sinP1 * sinP1);
    const T1 = tanP1 * tanP1;
    const C1 = WGS84_EP2 * cosP1 * cosP1;
    const R1 = (WGS84_A * (1 - e2)) / Math.pow(1 - e2 * sinP1 * sinP1, 1.5);
    const D = x / (N1 * UTM_K0);

    const latRad =
      phi1 -
      ((N1 * tanP1) / R1) *
        ((D * D) / 2 -
          ((5 + 3 * T1 + 10 * C1 - 4 * C1 * C1 - 9 * WGS84_EP2) * Math.pow(D, 4)) / 24 +
          ((61 + 90 * T1 + 298 * C1 + 45 * T1 * T1 - 252 * WGS84_EP2 - 3 * C1 * C1) *
            Math.pow(D, 6)) /
            720);

    const lon0 = ((zone - 1) * 6 - 180 + 3) * DEG2RAD;
    const lonRad =
      lon0 +
      (D -
        ((1 + 2 * T1 + C1) * Math.pow(D, 3)) / 6 +
        ((5 - 2 * C1 + 28 * T1 - 3 * C1 * C1 + 8 * WGS84_EP2 + 24 * T1 * T1) *
          Math.pow(D, 5)) /
          120) /
        cosP1;

    return { lat: latRad * RAD2DEG, lon: lonRad * RAD2DEG };
  }

  function signedAreaXZ(ring) {
    let sum = 0;
    const n = ring.length;
    for (let i = 0; i < n; i++) {
      const a = ring[i];
      const b = ring[(i + 1) % n];
      sum += a.x * b.z - b.x * a.z;
    }
    return sum * 0.5;
  }

  function cleanPolygonRing(points, eps) {
    const tol = eps || 0.15;
    if (!Array.isArray(points) || points.length < 3) return [];

    const dedup = [];
    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      if (!Number.isFinite(p.x) || !Number.isFinite(p.z)) continue;
      const prev = dedup[dedup.length - 1];
      if (!prev || Math.hypot(p.x - prev.x, p.z - prev.z) > tol) {
        dedup.push({ x: p.x, z: p.z });
      }
    }
    if (dedup.length > 1) {
      const first = dedup[0];
      const last = dedup[dedup.length - 1];
      if (Math.hypot(first.x - last.x, first.z - last.z) <= tol) {
        dedup.pop();
      }
    }
    if (dedup.length < 3) return [];

    const cleaned = [];
    const n = dedup.length;
    for (let i = 0; i < n; i++) {
      const prev = dedup[(i - 1 + n) % n];
      const curr = dedup[i];
      const next = dedup[(i + 1) % n];
      const ux = curr.x - prev.x;
      const uz = curr.z - prev.z;
      const vx = next.x - curr.x;
      const vz = next.z - curr.z;
      const lenU = Math.hypot(ux, uz);
      const lenV = Math.hypot(vx, vz);
      if (lenU < tol || lenV < tol) continue;
      const cross = Math.abs(ux * vz - uz * vx) / (lenU * lenV);
      const dot = (ux * vx + uz * vz) / (lenU * lenV);
      if (cross < 0.015 && dot > 0.99) continue;
      cleaned.push(curr);
    }

    return cleaned.length >= 3 ? cleaned : dedup;
  }

  function ensureWinding(ring, wantPositive) {
    const area = signedAreaXZ(ring);
    if ((wantPositive && area < 0) || (!wantPositive && area > 0)) {
      return ring.slice().reverse();
    }
    return ring;
  }

  function azimuthToDirXZ(azimuthDeg) {
    const rad = azimuthDeg * DEG2RAD;
    return { x: Math.sin(rad), z: -Math.cos(rad) };
  }

  function dirXZToAzimuth(x, z) {
    let deg = Math.atan2(x, -z) * RAD2DEG;
    if (deg < 0) deg += 360;
    return deg;
  }

  function formatCardinal(deg) {
    const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];
    const idx = Math.round((((deg % 360) + 360) % 360) / 45) % 8;
    return Math.round(deg) + '° (' + dirs[idx] + ')';
  }

  function pointInPolygonXZ(px, pz, ring) {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const xi = ring[i].x, zi = ring[i].z;
      const xj = ring[j].x, zj = ring[j].z;
      const intersect = ((zi > pz) !== (zj > pz)) &&
        (px < ((xj - xi) * (pz - zi)) / (zj - zi + 1e-12) + xi);
      if (intersect) inside = !inside;
    }
    return inside;
  }

  function computeBBoxXZ(ring) {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (let i = 0; i < ring.length; i++) {
      const p = ring[i];
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.z < minZ) minZ = p.z;
      if (p.z > maxZ) maxZ = p.z;
    }
    return { minX: minX, maxX: maxX, minZ: minZ, maxZ: maxZ };
  }

  GW.Geo = {
    LocalProjection: LocalProjection,
    latLonToUTM: latLonToUTM,
    utmToLatLon: utmToLatLon,
    signedAreaXZ: signedAreaXZ,
    cleanPolygonRing: cleanPolygonRing,
    ensureWinding: ensureWinding,
    azimuthToDirXZ: azimuthToDirXZ,
    dirXZToAzimuth: dirXZToAzimuth,
    formatCardinal: formatCardinal,
    pointInPolygonXZ: pointInPolygonXZ,
    computeBBoxXZ: computeBBoxXZ
  };
})(window.GeoWorld = window.GeoWorld || {});
