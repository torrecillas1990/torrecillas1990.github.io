// FUENTE COMPLEMENTARIA DE EDIFICIOS 3D: Overture Maps Foundation (PMTiles + MVT Protobuf Vanilla JS)
// - Lee teselas vectoriales directamente por rangos HTTP (PMTiles) sin saturar Overpass API.
// - Enriquece alturas y plantas reales de edificios OSM/Catastro que carecían de altura explícita,
//   y añade edificios faltantes (con degradación silenciosa si el endpoint no está disponible).
(function (GW) {
  'use strict';

  let pmtilesInstance = null;
  let overtureDisabledUntil = 0;
  const tileBuildingsCache = new Map();
  const MAX_OVERTURE_TILE_CACHE = 24;

  // ---------------------------------------------------------------------------
  // Decodificador Protobuf / Mapbox Vector Tile (MVT) ligero en Vanilla JS puro
  // ---------------------------------------------------------------------------
  function readVarint(buf, state) {
    let result = 0;
    let shift = 0;
    while (state.pos < buf.length) {
      const b = buf[state.pos++];
      result |= (b & 0x7f) << shift;
      if ((b & 0x80) === 0) return result >>> 0;
      shift += 7;
      if (shift > 35) break;
    }
    return result >>> 0;
  }

  function readZigZag(u) {
    return (u >>> 1) ^ -(u & 1);
  }

  function readDoubleLE(buf, pos) {
    const dv = new DataView(buf.buffer, buf.byteOffset + pos, 8);
    return dv.getFloat64(0, true);
  }

  function readFloatLE(buf, pos) {
    const dv = new DataView(buf.buffer, buf.byteOffset + pos, 4);
    return dv.getFloat32(0, true);
  }

  function skipField(buf, state, wireType) {
    if (wireType === 0) readVarint(buf, state);
    else if (wireType === 1) state.pos += 8;
    else if (wireType === 2) {
      const len = readVarint(buf, state);
      state.pos += len;
    } else if (wireType === 5) state.pos += 4;
    else state.pos = buf.length;
  }

  function decodeUtf8(bytes) {
    if (typeof TextDecoder !== 'undefined') {
      return new TextDecoder('utf-8').decode(bytes);
    }
    let s = '';
    for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return s;
  }

  function parseMvtValue(buf, start, end) {
    const st = { pos: start };
    while (st.pos < end) {
      const tag = readVarint(buf, st);
      const field = tag >>> 3;
      const wire = tag & 7;
      if (field === 1 && wire === 2) {
        const len = readVarint(buf, st);
        const val = decodeUtf8(buf.subarray(st.pos, st.pos + len));
        st.pos += len;
        return val;
      } else if (field === 2 && wire === 5) {
        const val = readFloatLE(buf, st.pos);
        st.pos += 4;
        return val;
      } else if (field === 3 && wire === 1) {
        const val = readDoubleLE(buf, st.pos);
        st.pos += 8;
        return val;
      } else if ((field === 4 || field === 5) && wire === 0) {
        return readVarint(buf, st);
      } else if (field === 6 && wire === 0) {
        return readZigZag(readVarint(buf, st));
      } else if (field === 7 && wire === 0) {
        return readVarint(buf, st) !== 0;
      } else {
        skipField(buf, st, wire);
      }
    }
    return null;
  }

  function decodePolygonRings(geomInts) {
    const rings = [];
    let curRing = null;
    let cx = 0, cy = 0;
    let i = 0;
    while (i < geomInts.length) {
      const cmdInt = geomInts[i++];
      const cmd = cmdInt & 0x7;
      const count = cmdInt >>> 3;
      if (cmd === 1) {
        for (let k = 0; k < count && i + 1 < geomInts.length; k++) {
          cx += readZigZag(geomInts[i++]);
          cy += readZigZag(geomInts[i++]);
          if (curRing && curRing.length >= 3) rings.push(curRing);
          curRing = [[cx, cy]];
        }
      } else if (cmd === 2) {
        for (let k = 0; k < count && i + 1 < geomInts.length; k++) {
          cx += readZigZag(geomInts[i++]);
          cy += readZigZag(geomInts[i++]);
          if (curRing) curRing.push([cx, cy]);
        }
      } else if (cmd === 7) {
        if (curRing && curRing.length >= 3) rings.push(curRing);
        curRing = null;
      }
    }
    if (curRing && curRing.length >= 3) rings.push(curRing);
    return rings;
  }

  function parseMvtFeature(buf, start, end, keys, values) {
    const st = { pos: start };
    let id = 0;
    let type = 0;
    const tagInts = [];
    const geomInts = [];

    while (st.pos < end) {
      const tag = readVarint(buf, st);
      const field = tag >>> 3;
      const wire = tag & 7;
      if (field === 1 && wire === 0) {
        id = readVarint(buf, st);
      } else if (field === 2 && wire === 2) {
        const len = readVarint(buf, st);
        const lim = st.pos + len;
        while (st.pos < lim) tagInts.push(readVarint(buf, st));
      } else if (field === 3 && wire === 0) {
        type = readVarint(buf, st);
      } else if (field === 4 && wire === 2) {
        const len = readVarint(buf, st);
        const lim = st.pos + len;
        while (st.pos < lim) geomInts.push(readVarint(buf, st));
      } else {
        skipField(buf, st, wire);
      }
    }

    if (type !== 3 || geomInts.length === 0) return null; // Solo polígonos
    const props = {};
    for (let i = 0; i + 1 < tagInts.length; i += 2) {
      const k = keys[tagInts[i]];
      const v = values[tagInts[i + 1]];
      if (k !== undefined && v !== undefined) props[k] = v;
    }
    return { id: id, props: props, rings: decodePolygonRings(geomInts) };
  }

  function parseMvtBuildingLayer(uint8) {
    const st = { pos: 0 };
    const out = [];
    while (st.pos < uint8.length) {
      const tag = readVarint(uint8, st);
      const field = tag >>> 3;
      const wire = tag & 7;
      if (field === 3 && wire === 2) {
        const len = readVarint(uint8, st);
        const layerEnd = st.pos + len;
        const lst = { pos: st.pos };
        let layerName = '';
        let extent = 4096;
        const keys = [];
        const values = [];
        const featSlices = [];

        while (lst.pos < layerEnd) {
          const lt = readVarint(uint8, lst);
          const lf = lt >>> 3;
          const lw = lt & 7;
          if (lf === 1 && lw === 2) {
            const sl = readVarint(uint8, lst);
            layerName = decodeUtf8(uint8.subarray(lst.pos, lst.pos + sl));
            lst.pos += sl;
          } else if (lf === 2 && lw === 2) {
            const fl = readVarint(uint8, lst);
            featSlices.push([lst.pos, lst.pos + fl]);
            lst.pos += fl;
          } else if (lf === 3 && lw === 2) {
            const kl = readVarint(uint8, lst);
            keys.push(decodeUtf8(uint8.subarray(lst.pos, lst.pos + kl)));
            lst.pos += kl;
          } else if (lf === 4 && lw === 2) {
            const vl = readVarint(uint8, lst);
            values.push(parseMvtValue(uint8, lst.pos, lst.pos + vl));
            lst.pos += vl;
          } else if (lf === 5 && lw === 0) {
            extent = readVarint(uint8, lst) || 4096;
          } else {
            skipField(uint8, lst, lw);
          }
        }

        if (layerName === 'building' || layerName === 'buildings') {
          for (let i = 0; i < featSlices.length; i++) {
            const f = parseMvtFeature(uint8, featSlices[i][0], featSlices[i][1], keys, values);
            if (f) {
              f.extent = extent;
              out.push(f);
            }
          }
        }
        st.pos = layerEnd;
      } else {
        skipField(uint8, st, wire);
      }
    }
    return out;
  }

  function tileXYToLatLon(tx, ty, z) {
    const n = Math.pow(2, z);
    const lon = (tx / n) * 360 - 180;
    const latRad = Math.atan(Math.sinh(Math.PI * (1 - (2 * ty) / n)));
    return { lat: (latRad * 180) / Math.PI, lon: lon };
  }

  function latLonToTile(lat, lon, z) {
    const n = Math.pow(2, z);
    const latRad = (lat * Math.PI) / 180;
    const x = Math.floor(((lon + 180) / 360) * n);
    const y = Math.floor(((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n);
    return { x: x, y: y };
  }

  function getPmTiles() {
    if (pmtilesInstance) return pmtilesInstance;
    if (typeof window === 'undefined' || !window.pmtiles || !window.pmtiles.PMTiles) return null;
    const url = GW.CONFIG && GW.CONFIG.OVERTURE_BUILDINGS_PMTILES_URL;
    if (!url) return null;
    pmtilesInstance = new window.pmtiles.PMTiles(url);
    return pmtilesInstance;
  }

  async function fetchOvertureBuildings(projection, signal) {
    if (Date.now() < overtureDisabledUntil) return [];
    const pm = getPmTiles();
    if (!pm || !projection || !projection.bounds) return [];
    if (signal && signal.aborted) return [];

    const z = 14;
    const b = projection.bounds;
    const nw = latLonToTile(b.maxLat, b.minLon, z);
    const se = latLonToTile(b.minLat, b.maxLon, z);

    const tiles = [];
    for (let ty = nw.y; ty <= se.y; ty++) {
      for (let tx = nw.x; tx <= se.x; tx++) {
        tiles.push({ x: tx, y: ty });
      }
    }
    if (tiles.length > 4) tiles.length = 4;

    const results = [];
    let failedAny = false;

    for (let i = 0; i < tiles.length; i++) {
      if (signal && signal.aborted) return [];
      const t = tiles[i];
      const tKey = z + '_' + t.x + '_' + t.y;
      let feats = tileBuildingsCache.get(tKey);

      if (!feats) {
        try {
          const timeoutP = new Promise(function (_, reject) {
            setTimeout(function () { reject(new Error('Timeout Overture PMTiles')); }, 5500);
          });
          const res = await Promise.race([pm.getZxy(z, t.x, t.y, signal), timeoutP]);
          if (res && res.data) {
            feats = parseMvtBuildingLayer(new Uint8Array(res.data));
          } else {
            feats = [];
          }
          if (tileBuildingsCache.size >= MAX_OVERTURE_TILE_CACHE) {
            tileBuildingsCache.delete(tileBuildingsCache.keys().next().value);
          }
          tileBuildingsCache.set(tKey, feats);
        } catch (err) {
          failedAny = true;
          overtureDisabledUntil = Date.now() + 120000;
          console.warn('[Overture PMTiles] Desactivado temporalmente:', err && err.message ? err.message : err);
          return [];
        }
      }

      for (let fIdx = 0; fIdx < feats.length; fIdx++) {
        const feat = feats[fIdx];
        if (!feat.rings || feat.rings.length === 0) continue;
        const ext = feat.extent || 4096;
        const rawOuter = [];
        const r0 = feat.rings[0];
        for (let k = 0; k < r0.length; k++) {
          const ll = tileXYToLatLon(t.x + r0[k][0] / ext, t.y + r0[k][1] / ext, z);
          rawOuter.push(projection.latLonToXZ(ll.lat, ll.lon));
        }
        let outerRing = GW.Geo.cleanPolygonRing(rawOuter, 0.18);
        if (outerRing.length < 3) continue;
        outerRing = GW.Geo.ensureWinding(outerRing, true);
        const area = Math.abs(GW.Geo.signedAreaXZ(outerRing));
        if (area < 8) continue;

        let sx = 0, sz = 0;
        for (let k = 0; k < outerRing.length; k++) { sx += outerRing[k].x; sz += outerRing[k].z; }
        const cx = sx / outerRing.length;
        const cz = sz / outerRing.length;
        if (cx < b.minX || cx >= b.maxX || cz < b.minZ || cz >= b.maxZ) continue;

        const p = feat.props || {};
        const hVal = Number(p.height);
        const fVal = Number(p.num_floors);
        const hasExplicitHeight = Number.isFinite(hVal) && hVal >= 2.5 && hVal <= 350;
        const floors = (Number.isFinite(fVal) && fVal >= 1 && fVal <= 90)
          ? Math.round(fVal)
          : (hasExplicitHeight ? Math.max(1, Math.round(hVal / GW.CONFIG.DEFAULT_FLOOR_HEIGHT)) : 2);
        const heightMeters = hasExplicitHeight
          ? hVal
          : (GW.CONFIG.GROUND_FLOOR_EXTRA + floors * GW.CONFIG.DEFAULT_FLOOR_HEIGHT);
        const cll = projection.xzToLatLon(cx, cz);

        results.push({
          id: 'ov_' + t.x + '_' + t.y + '_' + (feat.id || fIdx),
          rc: null,
          source: 'overture',
          name: p.name || p.class || 'Edificio Overture',
          hasExplicitName: Boolean(p.name),
          hasExplicitHeight: hasExplicitHeight || (Number.isFinite(fVal) && fVal >= 1),
          use: p.subtype || p.class || 'Residencial',
          tags: {
            building: p.class || p.subtype || 'yes',
            'roof:shape': p.roof_shape || null
          },
          floors: floors,
          heightMeters: heightMeters,
          areaM2: Math.round(area),
          outerRing: outerRing,
          holes: [],
          fotoFachadaUrl: null,
          centroid: { x: cx, z: cz, lat: cll.lat, lon: cll.lon }
        });
      }
    }

    return failedAny ? [] : results;
  }

  /**
   * Fusiona edificios de Overture Maps con la lista base de Catastro/OSM:
   * - Enriquece la altura/plantas de edificios existentes que no tenían altura real.
   * - Añade edificios de Overture que no existían en Catastro/OSM.
   */
  function mergeBuildingsWithOverture(baseBuildings, overtureBuildings) {
    if (!overtureBuildings || overtureBuildings.length === 0) {
      return { buildings: baseBuildings || [], enrichedCount: 0, addedCount: 0 };
    }
    const base = (baseBuildings || []).slice();
    const baseBoxes = base.map(function (b) { return GW.Geo.computeBBoxXZ(b.outerRing); });
    let enrichedCount = 0;
    let addedCount = 0;

    for (let i = 0; i < overtureBuildings.length; i++) {
      const ov = overtureBuildings[i];
      const cx = ov.centroid.x;
      const cz = ov.centroid.z;
      let matchedBase = null;

      for (let j = 0; j < base.length; j++) {
        const bb = baseBoxes[j];
        if (cx >= bb.minX && cx <= bb.maxX && cz >= bb.minZ && cz <= bb.maxZ) {
          if (GW.Geo.pointInPolygonXZ(cx, cz, base[j].outerRing)) {
            matchedBase = base[j];
            break;
          }
        }
      }

      if (matchedBase) {
        // Si Overture aporta altura explícita y el edificio base parece tener altura genérica, enriquecerlo
        if (ov.hasExplicitHeight && (!matchedBase.tags || !matchedBase.tags['building:levels'])) {
          matchedBase.heightMeters = ov.heightMeters;
          matchedBase.floors = ov.floors;
          enrichedCount++;
        }
      } else {
        base.push(ov);
        baseBoxes.push(GW.Geo.computeBBoxXZ(ov.outerRing));
        addedCount++;
      }
    }

    return { buildings: base, enrichedCount: enrichedCount, addedCount: addedCount };
  }

  GW.Sources = GW.Sources || {};
  GW.Sources.OvertureBuildings = {
    fetchOvertureBuildings: fetchOvertureBuildings,
    mergeBuildingsWithOverture: mergeBuildingsWithOverture
  };
})(window.GeoWorld = window.GeoWorld || {});
