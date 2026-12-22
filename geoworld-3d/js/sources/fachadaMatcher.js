// FUENTE 5: Motor de emparejamiento geométrico (Foto + GPS + Brújula + FOV -> Pared exacta) + Lector EXIF puro JS
(function (GW) {
  'use strict';

  function matchCameraToWall(params) {
    const camLat = params.camLat;
    const camLon = params.camLon;
    const azimuthDeg = params.azimuthDeg;
    const fovDeg = params.fovDeg || 55;
    const maxDist = params.maxDist || 110;
    const projection = params.projection;
    const wallCatalog = params.wallCatalog;

    const camXZ = projection.latLonToXZ(camLat, camLon);
    const centerDir = GW.Geo.azimuthToDirXZ(azimuthDeg);

    const rayCount = 19;
    const halfFov = fovDeg * 0.5;
    const wallScores = new Map();
    let centerHit = null;

    for (let i = 0; i < rayCount; i++) {
      const t = rayCount === 1 ? 0 : (i / (rayCount - 1)) * 2 - 1;
      const rayAngle = azimuthDeg + t * halfFov;
      const rayDir = GW.Geo.azimuthToDirXZ(rayAngle);
      const weight = Math.exp(-2.2 * t * t);

      let closest = null;
      for (let w = 0; w < wallCatalog.length; w++) {
        const wall = wallCatalog[w];
        const hit = intersectRaySegment2D(camXZ, rayDir, wall.p0, wall.p1);
        if (!hit || hit.dist < 0.8 || hit.dist > maxDist) continue;

        if (!closest || hit.dist < closest.dist) {
          const facingDot = -(rayDir.x * wall.normal.x + rayDir.z * wall.normal.z);
          closest = {
            wall: wall,
            dist: hit.dist,
            u: hit.u,
            hitPoint: hit.point,
            facingDot: facingDot
          };
        }
      }

      if (closest && closest.facingDot > 0.2) {
        const prev = wallScores.get(closest.wall.wallUid) || {
          wall: closest.wall,
          score: 0,
          hits: 0,
          minDist: Infinity,
          bestHit: closest
        };
        prev.score += (weight * closest.facingDot) / (1 + closest.dist * 0.025);
        prev.hits += 1;
        if (closest.dist < prev.minDist) {
          prev.minDist = closest.dist;
          prev.bestHit = closest;
        }
        wallScores.set(closest.wall.wallUid, prev);

        if (i === Math.floor(rayCount / 2)) {
          centerHit = closest;
        }
      }
    }

    if (wallScores.size === 0) {
      return {
        matched: false,
        camXZ: camXZ,
        centerDir: centerDir,
        reason: 'Ninguna fachada frontal encontrada dentro del cono de visión (revisa GPS o brújula).'
      };
    }

    let winner = null;
    wallScores.forEach(function (entry) {
      if (!winner || entry.score > winner.score) winner = entry;
    });

    if (centerHit && centerHit.wall.wallUid === winner.wall.wallUid) {
      winner.bestHit = centerHit;
    }

    const wall = winner.wall;
    const incidenceCos = Math.max(0, Math.min(1, -(centerDir.x * wall.normal.x + centerDir.z * wall.normal.z)));
    const incidenceAngleDeg = (Math.acos(incidenceCos) * 180) / Math.PI;
    const wallAzimuthDeg = GW.Geo.dirXZToAzimuth(wall.normal.x, wall.normal.z);

    return {
      matched: true,
      camXZ: camXZ,
      centerDir: centerDir,
      wall: wall,
      hitPoint: winner.bestHit.hitPoint,
      distanceMeters: winner.bestHit.dist,
      incidenceAngleDeg: incidenceAngleDeg,
      wallAzimuthDeg: wallAzimuthDeg,
      coveragePct: Math.round((winner.hits / rayCount) * 100),
      confidence: Math.min(99, Math.round(winner.bestHit.facingDot * 65 + (winner.hits / rayCount) * 35))
    };
  }

  function intersectRaySegment2D(origin, dir, p0, p1) {
    const vx = p1.x - p0.x;
    const vz = p1.z - p0.z;
    const denom = dir.x * vz - dir.z * vx;
    if (Math.abs(denom) < 1e-8) return null;

    const qpx = p0.x - origin.x;
    const qpz = p0.z - origin.z;

    const t = (qpx * vz - qpz * vx) / denom;
    const u = (qpx * dir.z - qpz * dir.x) / denom;

    if (t >= 0 && u >= 0 && u <= 1) {
      return {
        dist: t,
        u: u,
        point: { x: origin.x + dir.x * t, z: origin.z + dir.z * t }
      };
    }
    return null;
  }

  async function extractExifGpsAndCompass(file) {
    try {
      const buffer = await file.arrayBuffer();
      const view = new DataView(buffer);
      if (view.byteLength < 12 || view.getUint16(0, false) !== 0xffd8) return null;

      let offset = 2;
      while (offset + 4 < view.byteLength) {
        const marker = view.getUint16(offset, false);
        offset += 2;
        if (marker === 0xffe1) {
          const length = view.getUint16(offset, false);
          if (readAscii(view, offset + 2, 4) !== 'Exif') {
            offset += length;
            continue;
          }
          const tiffStart = offset + 8;
          const littleEndian = view.getUint16(tiffStart, false) === 0x4949;
          const firstIfdOffset = view.getUint32(tiffStart + 4, littleEndian);
          const ifd0 = tiffStart + firstIfdOffset;

          const gpsIfdPointer = findTagValue(view, ifd0, littleEndian, 0x8825);
          if (!gpsIfdPointer) return null;

          const gpsIfd = tiffStart + gpsIfdPointer;
          const latRef = readGpsAscii(view, gpsIfd, littleEndian, 0x0001);
          const latVals = readGpsRationals(view, gpsIfd, tiffStart, littleEndian, 0x0002, 3);
          const lonRef = readGpsAscii(view, gpsIfd, littleEndian, 0x0003);
          const lonVals = readGpsRationals(view, gpsIfd, tiffStart, littleEndian, 0x0004, 3);
          const dirVal = readGpsRationals(view, gpsIfd, tiffStart, littleEndian, 0x0011, 1);

          let lat = null, lon = null, compass = null;
          if (latVals && latVals.length === 3) {
            lat = latVals[0] + latVals[1] / 60 + latVals[2] / 3600;
            if (latRef === 'S') lat = -lat;
          }
          if (lonVals && lonVals.length === 3) {
            lon = lonVals[0] + lonVals[1] / 60 + lonVals[2] / 3600;
            if (lonRef === 'W') lon = -lon;
          }
          if (dirVal && dirVal.length === 1 && Number.isFinite(dirVal[0])) {
            compass = ((dirVal[0] % 360) + 360) % 360;
          }

          return (lat !== null && lon !== null) || compass !== null
            ? { lat: lat, lon: lon, compass: compass }
            : null;
        } else if ((marker & 0xff00) !== 0xff00) {
          break;
        } else {
          const size = view.getUint16(offset, false);
          offset += size;
        }
      }
    } catch (err) {
      console.warn('[EXIF] Error leyendo metadatos:', err);
    }
    return null;
  }

  function readAscii(view, start, len) {
    let out = '';
    for (let i = 0; i < len && start + i < view.byteLength; i++) {
      out += String.fromCharCode(view.getUint8(start + i));
    }
    return out;
  }

  function findTagEntry(view, ifdOffset, littleEndian, targetTag) {
    if (ifdOffset + 2 > view.byteLength) return null;
    const count = view.getUint16(ifdOffset, littleEndian);
    for (let i = 0; i < count; i++) {
      const entry = ifdOffset + 2 + i * 12;
      if (entry + 12 > view.byteLength) break;
      if (view.getUint16(entry, littleEndian) === targetTag) return entry;
    }
    return null;
  }

  function findTagValue(view, ifdOffset, littleEndian, targetTag) {
    const entry = findTagEntry(view, ifdOffset, littleEndian, targetTag);
    return entry ? view.getUint32(entry + 8, littleEndian) : null;
  }

  function readGpsAscii(view, ifdOffset, littleEndian, targetTag) {
    const entry = findTagEntry(view, ifdOffset, littleEndian, targetTag);
    return entry ? String.fromCharCode(view.getUint8(entry + 8)) : null;
  }

  function readGpsRationals(view, ifdOffset, tiffStart, littleEndian, targetTag, expectedCount) {
    const entry = findTagEntry(view, ifdOffset, littleEndian, targetTag);
    if (!entry) return null;
    const valOffset = tiffStart + view.getUint32(entry + 8, littleEndian);
    const out = [];
    for (let i = 0; i < expectedCount; i++) {
      const pos = valOffset + i * 8;
      if (pos + 8 > view.byteLength) return null;
      const num = view.getUint32(pos, littleEndian);
      const den = view.getUint32(pos + 4, littleEndian);
      out.push(den ? num / den : 0);
    }
    return out;
  }

  GW.Sources = GW.Sources || {};
  GW.Sources.FachadaMatcher = {
    matchCameraToWall: matchCameraToWall,
    extractExifGpsAndCompass: extractExifGpsAndCompass
  };
})(window.GeoWorld = window.GeoWorld || {});
