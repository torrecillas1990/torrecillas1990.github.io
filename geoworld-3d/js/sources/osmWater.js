// DETECTOR DE HIDROLOGÍA Y ACONDICIONAMIENTO DEL TERRENO (Ríos, Lagos, Pantanos, Mar y Playas)
// - Extrae de la consulta Overpass combinada: ríos, canales, riberas, lagos, embalses/pantanos,
//   línea de costa (regla OSM derecha = mar), bahías, playas/arenales y piscinas.
// - Fusiona la geometría vectorial OSM con detección cromática de IGN PNOA + filtro de cota DEM
//   para capturar también puertos, calas y playas sin etiquetar, excluyendo edificios y calles.
// - Acondiciona físicamente el Modelo Digital del Terreno (ElevationSampler):
//   * Mar/Puertos: lámina exacta a 0.0 m y fondo marino tallado suavemente según distancia a la costa.
//   * Lagos/Pantanos: lámina perfectamente plana (percentil 20 de la orilla) y cubeta tallada.
//   * Ríos/Canales: perfil longitudinal suavizado, plano transversalmente y cauce tallado con taludes.
//   * Playas: pendiente suave y continua de arena desde el paseo marítimo hasta el nivel del mar (0.0 m).
(function (GW) {
  'use strict';

  const WATER_CLASS = {
    LAND: 0,
    SEA: 1,
    LAKE: 2,
    RIVER: 3,
    BEACH: 4,
    POOL: 5
  };

  const WATERWAY_HALF_WIDTH = {
    river: 11.5,
    canal: 5.5,
    stream: 2.8,
    drain: 2.0,
    dock: 10.0
  };

  function stitchWaysToRings(wayNodeLists, nodeMap, projection) {
    const rings = [];
    const unused = wayNodeLists.map(function (list) { return list.slice(); });

    while (unused.length > 0) {
      let chain = unused.shift();
      let changed = true;
      while (changed && chain[0] !== chain[chain.length - 1]) {
        changed = false;
        for (let i = 0; i < unused.length; i++) {
          const seg = unused[i];
          const end = chain[chain.length - 1];
          if (seg[0] === end) {
            chain = chain.concat(seg.slice(1));
            unused.splice(i, 1);
            changed = true;
            break;
          } else if (seg[seg.length - 1] === end) {
            chain = chain.concat(seg.slice(0, -1).reverse());
            unused.splice(i, 1);
            changed = true;
            break;
          }
        }
      }

      if (chain.length >= 4) {
        const pts = [];
        for (let k = 0; k < chain.length; k++) {
          const n = nodeMap.get(chain[k]);
          if (n) pts.push(projection.latLonToXZ(n.lat, n.lon));
        }
        if (pts.length >= 3) rings.push(pts);
      }
    }
    return rings;
  }

  function classifyOsmPolygonTags(tags) {
    if (!tags) return 0;
    const nat = String(tags.natural || '').toLowerCase();
    const wat = String(tags.water || '').toLowerCase();
    const ww = String(tags.waterway || '').toLowerCase();
    const lu = String(tags.landuse || '').toLowerCase();
    const lei = String(tags.leisure || '').toLowerCase();

    if (nat === 'beach' || nat === 'sand' || nat === 'shingle') return WATER_CLASS.BEACH;
    if (lei === 'swimming_pool' || wat === 'pool') return WATER_CLASS.POOL;
    if (nat === 'bay' || wat === 'harbour' || wat === 'bay' || wat === 'sea' || wat === 'ocean') return WATER_CLASS.SEA;
    if (ww === 'riverbank' || ww === 'dock' || wat === 'river' || wat === 'canal' || wat === 'stream' || wat === 'oxbow') {
      return WATER_CLASS.RIVER;
    }
    if (lu === 'reservoir' || lu === 'basin' || nat === 'water' || wat === 'lake' || wat === 'reservoir' || wat === 'pond' || wat === 'basin' || wat === 'lagoon') {
      return WATER_CLASS.LAKE;
    }
    return 0;
  }

  /**
   * Extrae todas las entidades hidrológicas y playas del JSON combinado de Overpass.
   */
  function parseOsmHydrologyFromData(data, projection) {
    const out = {
      polygons: [],     // [{ cls, outer, holes, bbox, name }]
      riverLines: [],   // [{ points, halfWidth, bbox, name }]
      coastlines: [],   // [{ points, bbox }]
      piers: [],        // [{ points, width, kind, surface, name }]
      pierPolygons: [], // [{ outer, holes, bbox, kind, surface, name }]
      marinaPolygons: [] // [{ outer, holes, bbox, name }]
    };
    if (!data || !data.elements || !projection) return out;

    const elements = data.elements;
    const nodeMap = new Map();
    const wayMap = new Map();
    for (let i = 0; i < elements.length; i++) {
      const el = elements[i];
      if (el.type === 'node') nodeMap.set(el.id, el);
      else if (el.type === 'way') wayMap.set(el.id, el);
    }

    const usedRelWayIds = new Set();

    // 1. Multipolígonos (ríos anchos, lagos/pantanos con islas, playas)
    for (let i = 0; i < elements.length; i++) {
      const el = elements[i];
      if (el.type !== 'relation' || !el.members || !el.tags) continue;
      const mmRel = String(el.tags.man_made || '').toLowerCase();
      const isPierRel = (mmRel === 'pier' || mmRel === 'breakwater' || mmRel === 'quay');
      const isMarinaRel = (String(el.tags.leisure || '').toLowerCase() === 'marina' || Boolean(el.tags.harbour));
      const cls = classifyOsmPolygonTags(el.tags);
      if (cls === 0 && !isPierRel && !isMarinaRel) continue;

      const outerWays = [];
      const innerWays = [];
      for (let m = 0; m < el.members.length; m++) {
        const mem = el.members[m];
        if (mem.type !== 'way') continue;
        const w = wayMap.get(mem.ref);
        if (!w || !w.nodes) continue;
        usedRelWayIds.add(w.id);
        if (mem.role === 'inner') innerWays.push(w.nodes);
        else outerWays.push(w.nodes);
      }

      const outerRings = stitchWaysToRings(outerWays, nodeMap, projection);
      const innerRings = stitchWaysToRings(innerWays, nodeMap, projection);

      for (let r = 0; r < outerRings.length; r++) {
        const ring = outerRings[r];
        if (ring.length < 3) continue;
        if (isPierRel) {
          out.pierPolygons.push({
            outer: ring,
            holes: innerRings,
            bbox: GW.Geo.computeBBoxXZ(ring),
            kind: mmRel,
            surface: String(el.tags.surface || '').toLowerCase(),
            name: el.tags.name || ''
          });
        } else {
          if (isMarinaRel) {
            out.marinaPolygons.push({
              outer: ring,
              holes: innerRings,
              bbox: GW.Geo.computeBBoxXZ(ring),
              name: el.tags.name || ''
            });
          }
          if (cls !== 0) {
            out.polygons.push({
              cls: cls,
              outer: ring,
              holes: innerRings,
              bbox: GW.Geo.computeBBoxXZ(ring),
              name: el.tags.name || ''
            });
          }
        }
      }
    }

    // 2. Ways cerrados (polígonos) y lineales (ríos/canales y líneas de costa)
    for (let i = 0; i < elements.length; i++) {
      const el = elements[i];
      if (el.type !== 'way' || !el.tags || !el.nodes || el.nodes.length < 2) continue;
      const tags = el.tags;

      // Muelles, pantalanes, espigones y diques portuarios (OSM man_made=pier|jetty|quay|breakwater|groyne)
      const mmWay = String(tags.man_made || '').toLowerCase();
      if (mmWay === 'pier' || mmWay === 'jetty' || mmWay === 'quay' || mmWay === 'breakwater' || mmWay === 'groyne') {
        const isClosedMM = el.nodes.length >= 4 && el.nodes[0] === el.nodes[el.nodes.length - 1];
        const ptsMM = [];
        const limitK = isClosedMM ? el.nodes.length - 1 : el.nodes.length;
        for (let k = 0; k < limitK; k++) {
          const n = nodeMap.get(el.nodes[k]);
          if (n) ptsMM.push(projection.latLonToXZ(n.lat, n.lon));
        }
        if (isClosedMM && ptsMM.length >= 3 && !usedRelWayIds.has(el.id)) {
          const cleanRing = GW.Geo.cleanPolygonRing(ptsMM, 0.2);
          if (cleanRing.length >= 3 && Math.abs(GW.Geo.signedAreaXZ(cleanRing)) >= 6) {
            out.pierPolygons.push({
              outer: GW.Geo.ensureWinding(cleanRing, true),
              holes: [],
              bbox: GW.Geo.computeBBoxXZ(cleanRing),
              kind: mmWay,
              surface: String(tags.surface || '').toLowerCase(),
              name: tags.name || ''
            });
          }
        } else if (!isClosedMM && ptsMM.length >= 2) {
          const expW = parseFloat(String(tags.width || '').replace(/[^\d.]/g, ''));
          const defW = mmWay === 'breakwater' ? 6.2 : (mmWay === 'quay' ? 5.0 : (mmWay === 'groyne' ? 3.2 : 3.4));
          out.piers.push({
            points: ptsMM,
            width: Number.isFinite(expW) && expW >= 1.2 ? Math.min(24, expW) : defW,
            kind: mmWay,
            surface: String(tags.surface || '').toLowerCase(),
            name: tags.name || ''
          });
        }
        continue;
      }

      // Línea de costa (regla OSM: tierra a la izquierda, mar a la derecha)
      if (tags.natural === 'coastline') {
        const pts = [];
        for (let k = 0; k < el.nodes.length; k++) {
          const n = nodeMap.get(el.nodes[k]);
          if (n) pts.push(projection.latLonToXZ(n.lat, n.lon));
        }
        if (pts.length >= 2) {
          out.coastlines.push({ points: pts, bbox: GW.Geo.computeBBoxXZ(pts) });
        }
        continue;
      }

      const isClosed = el.nodes.length >= 4 && el.nodes[0] === el.nodes[el.nodes.length - 1];
      const polyCls = classifyOsmPolygonTags(tags);

      const isMarinaWay = isClosed && (
        String(tags.leisure || '').toLowerCase() === 'marina' ||
        Boolean(tags.harbour) ||
        String(tags.water || '').toLowerCase() === 'harbour' ||
        String(tags.waterway || '').toLowerCase() === 'dock'
      );
      if (isMarinaWay && !usedRelWayIds.has(el.id)) {
        const mPts = [];
        for (let k = 0; k < el.nodes.length - 1; k++) {
          const n = nodeMap.get(el.nodes[k]);
          if (n) mPts.push(projection.latLonToXZ(n.lat, n.lon));
        }
        if (mPts.length >= 3) {
          out.marinaPolygons.push({
            outer: mPts,
            holes: [],
            bbox: GW.Geo.computeBBoxXZ(mPts),
            name: tags.name || ''
          });
        }
      }

      if (polyCls !== 0 && isClosed && !usedRelWayIds.has(el.id)) {
        const pts = [];
        for (let k = 0; k < el.nodes.length - 1; k++) {
          const n = nodeMap.get(el.nodes[k]);
          if (n) pts.push(projection.latLonToXZ(n.lat, n.lon));
        }
        if (pts.length >= 3) {
          out.polygons.push({
            cls: polyCls,
            outer: pts,
            holes: [],
            bbox: GW.Geo.computeBBoxXZ(pts),
            name: tags.name || ''
          });
        }
        continue;
      }

      // Cauce lineal (waterway=river/canal/stream/drain)
      const ww = String(tags.waterway || '').toLowerCase();
      if (WATERWAY_HALF_WIDTH[ww] && !isClosed) {
        const pts = [];
        for (let k = 0; k < el.nodes.length; k++) {
          const n = nodeMap.get(el.nodes[k]);
          if (n) pts.push(projection.latLonToXZ(n.lat, n.lon));
        }
        if (pts.length >= 2) {
          const explicitW = parseFloat(String(tags.width || '').replace(/[^\d.]/g, ''));
          const halfW = Number.isFinite(explicitW) && explicitW > 1.5
            ? Math.min(45, explicitW * 0.5)
            : WATERWAY_HALF_WIDTH[ww];
          out.riverLines.push({
            points: pts,
            halfWidth: halfW,
            bbox: GW.Geo.computeBBoxXZ(pts),
            name: tags.name || ''
          });
        }
      }
    }

    return out;
  }

  function pointInPolyWithHoles(x, z, poly) {
    const bb = poly.bbox;
    if (x < bb.minX || x > bb.maxX || z < bb.minZ || z > bb.maxZ) return false;
    if (!GW.Geo.pointInPolygonXZ(x, z, poly.outer)) return false;
    const holes = poly.holes || [];
    for (let i = 0; i < holes.length; i++) {
      if (GW.Geo.pointInPolygonXZ(x, z, holes[i])) return false;
    }
    return true;
  }

  function distSqPointToSegment(px, pz, ax, az, bx, bz) {
    const abx = bx - ax;
    const abz = bz - az;
    const lenSq = abx * abx + abz * abz;
    if (lenSq < 1e-8) {
      const dx = px - ax, dz = pz - az;
      return { distSq: dx * dx + dz * dz, cx: ax, cz: az };
    }
    let t = ((px - ax) * abx + (pz - az) * abz) / lenSq;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
    const cx = ax + abx * t;
    const cz = az + abz * t;
    const dx = px - cx;
    const dz = pz - cz;
    return { distSq: dx * dx + dz * dz, cx: cx, cz: cz };
  }

  /**
   * Transformada de distancia Chamfer 2-pasadas (euclídea aproximada en metros, < 1.5 ms en 128×128).
   */
  function computeDistanceField(grid, N, cellSizeMeters, targetPredicate) {
    const INF = 1e6;
    const dist = new Float32Array(N * N);
    const ortho = cellSizeMeters;
    const diag = cellSizeMeters * 1.41421356;

    for (let i = 0; i < N * N; i++) {
      dist[i] = targetPredicate(grid[i]) ? 0 : INF;
    }

    // Pasada adelante (arriba-izq -> abajo-der)
    for (let r = 0; r < N; r++) {
      const row = r * N;
      for (let c = 0; c < N; c++) {
        let d = dist[row + c];
        if (d === 0) continue;
        if (c > 0 && dist[row + c - 1] + ortho < d) d = dist[row + c - 1] + ortho;
        if (r > 0) {
          const up = row - N + c;
          if (dist[up] + ortho < d) d = dist[up] + ortho;
          if (c > 0 && dist[up - 1] + diag < d) d = dist[up - 1] + diag;
          if (c < N - 1 && dist[up + 1] + diag < d) d = dist[up + 1] + diag;
        }
        dist[row + c] = d;
      }
    }

    // Pasada atrás (abajo-der -> arriba-izq)
    for (let r = N - 1; r >= 0; r--) {
      const row = r * N;
      for (let c = N - 1; c >= 0; c--) {
        let d = dist[row + c];
        if (d === 0) continue;
        if (c < N - 1 && dist[row + c + 1] + ortho < d) d = dist[row + c + 1] + ortho;
        if (r < N - 1) {
          const dn = row + N + c;
          if (dist[dn] + ortho < d) d = dist[dn] + ortho;
          if (c > 0 && dist[dn - 1] + diag < d) d = dist[dn - 1] + diag;
          if (c < N - 1 && dist[dn + 1] + diag < d) d = dist[dn + 1] + diag;
        }
        dist[row + c] = d;
      }
    }

    return dist;
  }

  function isWaterClass(c) {
    return c === WATER_CLASS.SEA || c === WATER_CLASS.LAKE || c === WATER_CLASS.RIVER || c === WATER_CLASS.POOL;
  }

  /**
   * Analiza el sector completo (OSM + PNOA + DEM), acondiciona físicamente el ElevationSampler
   * y devuelve la estructura de hidrología lista para Terreno 3D, Agua 3D, Vegetación y Calles/Puentes.
   */
  function buildAndConditionTerrain(projection, rawSampler, ortoData, osmHydro, buildings, streets) {
    const N = 128;
    const b = projection.bounds;
    const cellSize = b.sizeMeters / (N - 1);
    const total = N * N;

    const typeGrid = new Uint8Array(total);
    const buildingMask = new Uint8Array(total);
    const roadMask = new Uint8Array(total);
    const rawElev = new Float32Array(total);

    // 1. Precalcular máscaras de edificios y calles no-puente (para no inundar manzanas ni calzadas)
    const bList = (buildings || []).map(function (bld) {
      return { ring: bld.outerRing, box: GW.Geo.computeBBoxXZ(bld.outerRing) };
    });

    for (let i = 0; i < bList.length; i++) {
      const bb = bList[i].box;
      const c0 = Math.max(0, Math.floor((bb.minX - b.minX) / cellSize));
      const c1 = Math.min(N - 1, Math.ceil((bb.maxX - b.minX) / cellSize));
      const r0 = Math.max(0, Math.floor((bb.minZ - b.minZ) / cellSize));
      const r1 = Math.min(N - 1, Math.ceil((bb.maxZ - b.minZ) / cellSize));
      for (let r = r0; r <= r1; r++) {
        const wz = b.minZ + r * cellSize;
        for (let c = c0; c <= c1; c++) {
          const wx = b.minX + c * cellSize;
          if (GW.Geo.pointInPolygonXZ(wx, wz, bList[i].ring)) {
            buildingMask[r * N + c] = 1;
          }
        }
      }
    }

    const sList = streets || [];
    for (let i = 0; i < sList.length; i++) {
      const st = sList[i];
      if (st.bridge) continue; // Los puentes sí pasan por encima del agua
      const pts = st.points;
      if (!pts || pts.length < 2) continue;
      const hw = Math.max(2.2, (st.width || 5) * 0.52);
      const hwSq = hw * hw;
      for (let k = 0; k < pts.length - 1; k++) {
        const a = pts[k], p2 = pts[k + 1];
        const minX = Math.min(a.x, p2.x) - hw;
        const maxX = Math.max(a.x, p2.x) + hw;
        const minZ = Math.min(a.z, p2.z) - hw;
        const maxZ = Math.max(a.z, p2.z) + hw;
        const c0 = Math.max(0, Math.floor((minX - b.minX) / cellSize));
        const c1 = Math.min(N - 1, Math.ceil((maxX - b.minX) / cellSize));
        const r0 = Math.max(0, Math.floor((minZ - b.minZ) / cellSize));
        const r1 = Math.min(N - 1, Math.ceil((maxZ - b.minZ) / cellSize));
        for (let r = r0; r <= r1; r++) {
          const wz = b.minZ + r * cellSize;
          for (let c = c0; c <= c1; c++) {
            const wx = b.minX + c * cellSize;
            if (distSqPointToSegment(wx, wz, a.x, a.z, p2.x, p2.z).distSq <= hwSq) {
              roadMask[r * N + c] = 1;
            }
          }
        }
      }
    }

    // Muestrear elevación DEM bruta en la rejilla 128×128
    for (let r = 0; r < N; r++) {
      const wz = b.minZ + r * cellSize;
      for (let c = 0; c < N; c++) {
        const wx = b.minX + c * cellSize;
        rawElev[r * N + c] = rawSampler.getRawElevation(wx, wz);
      }
    }

    // 2. Rasterizar polígonos vectoriales OSM (orden de prioridad: playa -> lago -> río -> mar -> piscina)
    const hydro = osmHydro || { polygons: [], riverLines: [], coastlines: [] };
    const order = [WATER_CLASS.BEACH, WATER_CLASS.LAKE, WATER_CLASS.RIVER, WATER_CLASS.SEA, WATER_CLASS.POOL];

    for (let oi = 0; oi < order.length; oi++) {
      const targetCls = order[oi];
      for (let p = 0; p < hydro.polygons.length; p++) {
        const poly = hydro.polygons[p];
        if (poly.cls !== targetCls) continue;
        const bb = poly.bbox;
        const c0 = Math.max(0, Math.floor((bb.minX - b.minX) / cellSize));
        const c1 = Math.min(N - 1, Math.ceil((bb.maxX - b.minX) / cellSize));
        const r0 = Math.max(0, Math.floor((bb.minZ - b.minZ) / cellSize));
        const r1 = Math.min(N - 1, Math.ceil((bb.maxZ - b.minZ) / cellSize));
        for (let r = r0; r <= r1; r++) {
          const wz = b.minZ + r * cellSize;
          for (let c = c0; c <= c1; c++) {
            const idx = r * N + c;
            if (buildingMask[idx]) continue;
            const wx = b.minX + c * cellSize;
            if (pointInPolyWithHoles(wx, wz, poly)) {
              typeGrid[idx] = targetCls;
            }
          }
        }
      }
    }

    // 3. Rasterizar cauces lineales OSM (waterway=river/canal/stream)
    for (let i = 0; i < hydro.riverLines.length; i++) {
      const rl = hydro.riverLines[i];
      const hw = rl.halfWidth;
      const hwSq = hw * hw;
      const pts = rl.points;
      for (let k = 0; k < pts.length - 1; k++) {
        const a = pts[k], p2 = pts[k + 1];
        const c0 = Math.max(0, Math.floor((Math.min(a.x, p2.x) - hw - b.minX) / cellSize));
        const c1 = Math.min(N - 1, Math.ceil((Math.max(a.x, p2.x) + hw - b.minX) / cellSize));
        const r0 = Math.max(0, Math.floor((Math.min(a.z, p2.z) - hw - b.minZ) / cellSize));
        const r1 = Math.min(N - 1, Math.ceil((Math.max(a.z, p2.z) + hw - b.minZ) / cellSize));
        for (let r = r0; r <= r1; r++) {
          const wz = b.minZ + r * cellSize;
          for (let c = c0; c <= c1; c++) {
            const idx = r * N + c;
            if (buildingMask[idx] || typeGrid[idx] === WATER_CLASS.SEA || typeGrid[idx] === WATER_CLASS.LAKE) continue;
            const wx = b.minX + c * cellSize;
            if (distSqPointToSegment(wx, wz, a.x, a.z, p2.x, p2.z).distSq <= hwSq) {
              typeGrid[idx] = WATER_CLASS.RIVER;
            }
          }
        }
      }
    }

    // 4. Líneas de costa OSM (natural=coastline): en OSM la tierra va a la IZQUIERDA y el mar a la DERECHA.
    //    En ENU (+X Este, -Z Norte): normal a la derecha del segmento (dx, dz) es (-dz, dx).
    if (hydro.coastlines.length > 0) {
      const coastSegs = [];
      for (let i = 0; i < hydro.coastlines.length; i++) {
        const pts = hydro.coastlines[i].points;
        for (let k = 0; k < pts.length - 1; k++) {
          const a = pts[k], p2 = pts[k + 1];
          const dx = p2.x - a.x, dz = p2.z - a.z;
          const len = Math.hypot(dx, dz);
          if (len > 0.2) {
            coastSegs.push({ ax: a.x, az: a.z, bx: p2.x, bz: p2.z, rx: -dz / len, rz: dx / len });
          }
        }
      }
      if (coastSegs.length > 0) {
        for (let r = 0; r < N; r++) {
          const wz = b.minZ + r * cellSize;
          for (let c = 0; c < N; c++) {
            const idx = r * N + c;
            if (buildingMask[idx] || roadMask[idx] || typeGrid[idx] !== WATER_CLASS.LAND) continue;
            if (rawElev[idx] > 4.2) continue; // Evitar inundar acantilados/tierras altas

            const wx = b.minX + c * cellSize;
            let bestDistSq = Infinity;
            let bestSeg = null;
            let bestCx = 0, bestCz = 0;
            for (let s = 0; s < coastSegs.length; s++) {
              const seg = coastSegs[s];
              const res = distSqPointToSegment(wx, wz, seg.ax, seg.az, seg.bx, seg.bz);
              if (res.distSq < bestDistSq) {
                bestDistSq = res.distSq;
                bestSeg = seg;
                bestCx = res.cx;
                bestCz = res.cz;
              }
            }
            if (bestSeg) {
              const vx = wx - bestCx;
              const vz = wz - bestCz;
              const sideDot = vx * bestSeg.rx + vz * bestSeg.rz;
              if (sideDot > 0.15) {
                typeGrid[idx] = WATER_CLASS.SEA;
              }
            }
          }
        }
      }
    }

    // 5. Fusión cromática con Ortofoto IGN PNOA (detecta mar/puertos/embalses sin etiquetar y playas de arena)
    const imgData = ortoData && ortoData.imageData ? ortoData.imageData : null;
    if (imgData) {
      const iw = imgData.width;
      const ih = imgData.height;
      const pxArr = imgData.data;
      const pnoaSeaCand = new Uint8Array(total);
      const pnoaSandCand = new Uint8Array(total);

      for (let r = 0; r < N; r++) {
        const py = Math.min(ih - 1, Math.floor((r / (N - 1)) * (ih - 1)));
        for (let c = 0; c < N; c++) {
          const idx = r * N + c;
          if (buildingMask[idx] || roadMask[idx]) continue;
          const px = Math.min(iw - 1, Math.floor((c / (N - 1)) * (iw - 1)));
          const pIdx = (py * iw + px) * 4;
          const R = pxArr[pIdx], G = pxArr[pIdx + 1], B = pxArr[pIdx + 2];
          const lum = (0.299 * R + 0.587 * G + 0.114 * B) / 255.0;
          const maxC = Math.max(R, G, B);
          const minC = Math.min(R, G, B);
          const sat = maxC > 0 ? (maxC - minC) / maxC : 0;

          // Mar / Puerto azul marino / Turquesa costero (solo si DEM <= 3.2m)
          if (typeGrid[idx] === WATER_CLASS.LAND && rawElev[idx] <= 3.2) {
            const isBlueWater = (B > R + 14 && B > G + 2 && B > 50 && R < 112 && lum < 0.60);
            const isTurquoiseWater = (B > R + 22 && G > R + 14 && B > 95 && R < 120 && lum < 0.68);
            if (isBlueWater || isTurquoiseWater) {
              pnoaSeaCand[idx] = 1;
            }
          }

          // Arena de playa cálida (se filtrará luego por proximidad al mar/lago)
          if (typeGrid[idx] === WATER_CLASS.LAND && rawElev[idx] <= 5.5) {
            const isSand = (R > 142 && G > 120 && B > 85 && R >= G - 4 && G >= B + 6 && (R - B) < 78 && sat > 0.10 && sat < 0.44 && lum > 0.48 && lum < 0.86);
            if (isSand) pnoaSandCand[idx] = 1;
          }
        }
      }

      // Filtro morfológico 3×3 para eliminar falsos positivos aislados (coches azules, toldos, sombras)
      for (let r = 1; r < N - 1; r++) {
        for (let c = 1; c < N - 1; c++) {
          const idx = r * N + c;
          if (!pnoaSeaCand[idx]) continue;
          let neigh = 0;
          for (let dr = -1; dr <= 1; dr++) {
            for (let dc = -1; dc <= 1; dc++) {
              const ni = (r + dr) * N + (c + dc);
              if (pnoaSeaCand[ni] || typeGrid[ni] === WATER_CLASS.SEA) neigh++;
            }
          }
          if (neigh >= 6) {
            typeGrid[idx] = WATER_CLASS.SEA;
          }
        }
      }

      // Promover franja de arena adyacente al mar (< 34 m) a PLAYA
      let hasSeaAny = false;
      for (let i = 0; i < total; i++) {
        if (typeGrid[i] === WATER_CLASS.SEA) { hasSeaAny = true; break; }
      }
      if (hasSeaAny) {
        const distToSea = computeDistanceField(typeGrid, N, cellSize, function (v) { return v === WATER_CLASS.SEA; });
        for (let r = 1; r < N - 1; r++) {
          for (let c = 1; c < N - 1; c++) {
            const idx = r * N + c;
            if (typeGrid[idx] === WATER_CLASS.LAND && pnoaSandCand[idx] && distToSea[idx] <= 34.0) {
              let sn = 0;
              for (let dr = -1; dr <= 1; dr++) {
                for (let dc = -1; dc <= 1; dc++) {
                  if (pnoaSandCand[(r + dr) * N + (c + dc)]) sn++;
                }
              }
              if (sn >= 5) typeGrid[idx] = WATER_CLASS.BEACH;
            }
          }
        }
      }
    }

    // Contar celdas por clase
    const counts = { sea: 0, lake: 0, river: 0, beach: 0, pool: 0 };
    for (let i = 0; i < total; i++) {
      const t = typeGrid[i];
      if (t === WATER_CLASS.SEA) counts.sea++;
      else if (t === WATER_CLASS.LAKE) counts.lake++;
      else if (t === WATER_CLASS.RIVER) counts.river++;
      else if (t === WATER_CLASS.BEACH) counts.beach++;
      else if (t === WATER_CLASS.POOL) counts.pool++;
    }
    const totalWaterCells = counts.sea + counts.lake + counts.river + counts.pool;
    const hasHydroFeatures = totalWaterCells > 0 || counts.beach > 0;

    // 6. Campos de distancia a costa y hacia el interior del agua
    const distToDry = totalWaterCells > 0
      ? computeDistanceField(typeGrid, N, cellSize, function (v) { return !isWaterClass(v); })
      : new Float32Array(total);
    const distToWater = totalWaterCells > 0
      ? computeDistanceField(typeGrid, N, cellSize, isWaterClass)
      : new Float32Array(total).fill(999);

    // 7. Calcular nivel de agua (waterElevGrid), terreno acondicionado (condBaseGrid) y excavación del lecho (carveDepthGrid)
    const waterElevGrid = new Float32Array(total);
    const condBaseGrid = new Float32Array(rawElev);
    const carveDepthGrid = new Float32Array(total);

    if (hasHydroFeatures) {
      // 7a. Componentes conexos para Lagos / Pantanos -> cota única perfectamente plana por masa de agua (percentil 20)
      if (counts.lake > 0 || counts.pool > 0) {
        const visited = new Uint8Array(total);
        const queue = new Int32Array(total);
        for (let i = 0; i < total; i++) {
          if (visited[i]) continue;
          const cls = typeGrid[i];
          if (cls !== WATER_CLASS.LAKE && cls !== WATER_CLASS.POOL) continue;

          let qh = 0, qt = 0;
          queue[qt++] = i;
          visited[i] = 1;
          const compCells = [];
          const sampleElevs = [];

          while (qh < qt) {
            const cur = queue[qh++];
            compCells.push(cur);
            sampleElevs.push(rawElev[cur]);
            const cr = (cur / N) | 0;
            const cc = cur - cr * N;
            const neigh = [
              cr > 0 ? cur - N : -1,
              cr < N - 1 ? cur + N : -1,
              cc > 0 ? cur - 1 : -1,
              cc < N - 1 ? cur + 1 : -1
            ];
            for (let k = 0; k < 4; k++) {
              const ni = neigh[k];
              if (ni >= 0 && !visited[ni] && typeGrid[ni] === cls) {
                visited[ni] = 1;
                queue[qt++] = ni;
              }
            }
          }

          sampleElevs.sort(function (a, c2) { return a - c2; });
          const flatLevel = sampleElevs[Math.floor(sampleElevs.length * 0.20)] || 0;
          const targetSurf = cls === WATER_CLASS.POOL ? (flatLevel - 0.12) : (flatLevel - 0.25);

          for (let k = 0; k < compCells.length; k++) {
            const ci = compCells[k];
            waterElevGrid[ci] = targetSurf;
            condBaseGrid[ci] = targetSurf;
            const maxDepth = cls === WATER_CLASS.POOL ? 1.15 : 3.4;
            carveDepthGrid[ci] = Math.min(maxDepth, 0.35 + distToDry[ci] * 0.16);
          }
        }
      }

      // 7b. Mar / Puertos -> nivel exactamente 0.0 m + lecho marino progresivo
      if (counts.sea > 0) {
        for (let i = 0; i < total; i++) {
          if (typeGrid[i] !== WATER_CLASS.SEA) continue;
          waterElevGrid[i] = 0.0;
          condBaseGrid[i] = 0.0;
          carveDepthGrid[i] = Math.min(3.8, 0.28 + distToDry[i] * 0.13);
        }
      }

      // 7c. Ríos / Canales -> suavizado longitudinal (10 pasadas locales sobre celdas de río) + cauce tallado
      if (counts.river > 0) {
        let rivA = new Float32Array(total);
        let rivB = new Float32Array(total);
        for (let i = 0; i < total; i++) {
          if (typeGrid[i] === WATER_CLASS.RIVER) rivA[i] = rawElev[i] - 0.55;
        }
        for (let pass = 0; pass < 10; pass++) {
          for (let r = 0; r < N; r++) {
            for (let c = 0; c < N; c++) {
              const idx = r * N + c;
              if (typeGrid[idx] !== WATER_CLASS.RIVER) continue;
              let sum = rivA[idx] * 2.0;
              let wSum = 2.0;
              for (let dr = -1; dr <= 1; dr++) {
                const rr = r + dr;
                if (rr < 0 || rr >= N) continue;
                for (let dc = -1; dc <= 1; dc++) {
                  const cc = c + dc;
                  if (cc < 0 || cc >= N || (dr === 0 && dc === 0)) continue;
                  const ni = rr * N + cc;
                  if (typeGrid[ni] === WATER_CLASS.RIVER) {
                    sum += rivA[ni];
                    wSum += 1.0;
                  } else if (typeGrid[ni] === WATER_CLASS.SEA) {
                    sum += 0.0 * 2.0;
                    wSum += 2.0;
                  } else if (typeGrid[ni] === WATER_CLASS.LAKE) {
                    sum += waterElevGrid[ni] * 2.0;
                    wSum += 2.0;
                  }
                }
              }
              rivB[idx] = sum / wSum;
            }
          }
          const tmp = rivA; rivA = rivB; rivB = tmp;
        }
        for (let i = 0; i < total; i++) {
          if (typeGrid[i] !== WATER_CLASS.RIVER) continue;
          waterElevGrid[i] = rivA[i];
          condBaseGrid[i] = rivA[i];
          carveDepthGrid[i] = Math.min(2.5, 0.45 + distToDry[i] * 0.22);
        }
      }

      // 7d. Propagar el nivel de agua cercano a la franja ribereña (para suavizar playas y taludes!)
      const nearestWaterElev = new Float32Array(total);
      const hasNearestWater = new Uint8Array(total);
      for (let i = 0; i < total; i++) {
        if (isWaterClass(typeGrid[i])) {
          nearestWaterElev[i] = waterElevGrid[i];
          hasNearestWater[i] = 1;
        }
      }
      // 14 pasos de dilatación (~35m de alcance) para llevar la cota exacta de la lámina hacia playas/orillas
      for (let step = 0; step < 14; step++) {
        const nextE = new Float32Array(nearestWaterElev);
        const nextHas = new Uint8Array(hasNearestWater);
        for (let r = 1; r < N - 1; r++) {
          for (let c = 1; c < N - 1; c++) {
            const idx = r * N + c;
            if (hasNearestWater[idx]) continue;
            let sum = 0, cnt = 0;
            const n4 = [idx - N, idx + N, idx - 1, idx + 1];
            for (let k = 0; k < 4; k++) {
              if (hasNearestWater[n4[k]]) { sum += nearestWaterElev[n4[k]]; cnt++; }
            }
            if (cnt > 0) {
              nextE[idx] = sum / cnt;
              nextHas[idx] = 1;
            }
          }
        }
        nearestWaterElev.set(nextE);
        hasNearestWater.set(nextHas);
      }

      // 7e. Acondicionar PLAYAS (pendiente arenosa suave desde 0.06m en la orilla hasta la cota interior)
      if (counts.beach > 0) {
        for (let i = 0; i < total; i++) {
          if (typeGrid[i] !== WATER_CLASS.BEACH) continue;
          const dw = distToWater[i];
          const wLevel = hasNearestWater[i] ? nearestWaterElev[i] : 0.0;
          // Pendiente natural de playa mediterránea (~4.5% = 1.35 m en 30 m)
          const idealBeachElev = wLevel + 0.06 + Math.min(2.6, dw * 0.048);
          const blend = dw < 36 ? (1.0 - (dw / 36) * 0.35) : 0.45;
          condBaseGrid[i] = condBaseGrid[i] * (1.0 - blend) + idealBeachElev * blend;
        }
      }

      // 7f. Suavizar taludes/riberas en tierra firme adyacente al agua (< 10 m) sin alterar edificios
      for (let r = 1; r < N - 1; r++) {
        for (let c = 1; c < N - 1; c++) {
          const idx = r * N + c;
          if (typeGrid[idx] !== WATER_CLASS.LAND || buildingMask[idx]) continue;
          const dw = distToWater[idx];
          if (dw > 10.5 || !hasNearestWater[idx]) continue;
          const wLevel = nearestWaterElev[idx];
          // Si el DEM tenía un hundimiento por debajo del nivel del agua en tierra firme, levantarlo suavemente a la orilla
          if (condBaseGrid[idx] < wLevel + 0.18) {
            condBaseGrid[idx] = wLevel + 0.18 + dw * 0.04;
          } else if (dw < 6.5 && !roadMask[idx]) {
            // Transición suave de ribera (evita escalones bruscos del DEM de 10m junto a canales/puertos)
            const t = dw / 6.5;
            const bankTarget = wLevel + 0.35 + t * Math.min(2.4, Math.max(0.4, condBaseGrid[idx] - wLevel));
            condBaseGrid[idx] = condBaseGrid[idx] * (0.45 + 0.55 * t) + bankTarget * (0.55 * (1 - t));
          }
        }
      }
    }

    // 8. Re-muestrear a 81×81 (coincide exacto con TERRAIN_SEGMENTS = 80) para crear el ElevationSampler acondicionado
    const S_DIM = (GW.CONFIG.TERRAIN_SEGMENTS || 80) + 1;
    const outBase = new Float32Array(S_DIM * S_DIM);
    const outCarve = new Float32Array(S_DIM * S_DIM);
    const outWaterSurf = new Float32Array(S_DIM * S_DIM);
    const outWaterType = new Uint8Array(S_DIM * S_DIM);

    function sampleBilinear(arr, u, v) {
      const fx = u * (N - 1);
      const fy = v * (N - 1);
      const x0 = Math.floor(fx), y0 = Math.floor(fy);
      const x1 = Math.min(N - 1, x0 + 1), y1 = Math.min(N - 1, y0 + 1);
      const tx = fx - x0, ty = fy - y0;
      const a0 = arr[y0 * N + x0] * (1 - tx) + arr[y0 * N + x1] * tx;
      const a1 = arr[y1 * N + x0] * (1 - tx) + arr[y1 * N + x1] * tx;
      return a0 * (1 - ty) + a1 * ty;
    }

    for (let r = 0; r < S_DIM; r++) {
      const v = r / (S_DIM - 1);
      const nr = Math.min(N - 1, Math.round(v * (N - 1)));
      for (let c = 0; c < S_DIM; c++) {
        const u = c / (S_DIM - 1);
        const nc = Math.min(N - 1, Math.round(u * (N - 1)));
        const si = r * S_DIM + c;
        const ni = nr * N + nc;
        outBase[si] = sampleBilinear(condBaseGrid, u, v);
        outCarve[si] = sampleBilinear(carveDepthGrid, u, v);
        outWaterSurf[si] = sampleBilinear(waterElevGrid, u, v);
        outWaterType[si] = typeGrid[ni];
      }
    }

    const conditionedSampler = new GW.Sources.IgnRelieve.ElevationSampler(
      projection,
      outBase,
      S_DIM,
      S_DIM,
      rawSampler.sourceName + (hasHydroFeatures ? ' + Hidro' : ''),
      {
        carveDepthGrid: outCarve,
        waterSurfaceGrid: outWaterSurf,
        waterTypeGrid: outWaterType
      }
    );

    // 9. Generar textura RGBA de hidrología (128×128 suavizada) para los shaders de terreno y playa
    const maskCanvas = document.createElement('canvas');
    maskCanvas.width = N;
    maskCanvas.height = N;
    const mCtx = maskCanvas.getContext('2d');
    const mImg = mCtx.createImageData(N, N);
    const md = mImg.data;

    for (let i = 0; i < total; i++) {
      const t = typeGrid[i];
      const isW = isWaterClass(t);
      const isB = t === WATER_CLASS.BEACH;
      // R: agua (0..255), G: playa/arena (0..255), B: franja húmeda / espuma cerca de orilla, A: profundidad normalizada
      const rVal = isW ? 255 : 0;
      const gVal = isB ? 255 : 0;
      const shoreProx = isW
        ? Math.max(0, 1.0 - distToDry[i] / 5.5)
        : Math.max(0, 1.0 - distToWater[i] / 6.5);
      const bVal = Math.round(shoreProx * 255);
      const depthNorm = isW ? Math.min(1.0, carveDepthGrid[i] / 3.8) : 0;
      const aVal = Math.round(depthNorm * 255);

      const p = i * 4;
      md[p] = rVal;
      md[p + 1] = gVal;
      md[p + 2] = bVal;
      md[p + 3] = Math.max(1, aVal);
    }
    mCtx.putImageData(mImg, 0, 0);

    const smoothCanvas = document.createElement('canvas');
    smoothCanvas.width = 256;
    smoothCanvas.height = 256;
    const sCtx = smoothCanvas.getContext('2d');
    sCtx.filter = 'blur(1.4px)';
    sCtx.drawImage(maskCanvas, 0, 0, 256, 256);
    maskCanvas.width = 0;
    maskCanvas.height = 0;

    const hydroMaskTexture = new THREE.CanvasTexture(smoothCanvas);
    hydroMaskTexture.userData = { rawOwned: true };
    hydroMaskTexture.needsUpdate = true;

    // Etiqueta resumen de hidrología detectada en el sector
    const labels = [];
    if (counts.sea > 12) labels.push('Mar');
    if (counts.beach > 8) labels.push('Playa');
    if (counts.river > 8) labels.push('Río');
    if (counts.lake > 8) labels.push('Lago/Pantano');
    if (counts.pool > 4 && labels.length === 0) labels.push('Piscinas');

    function xzToCell(x, z) {
      const u = (x - b.minX) / b.sizeMeters;
      const v = (z - b.minZ) / b.sizeMeters;
      if (u < 0 || u > 1 || v < 0 || v > 1) return -1;
      const c = Math.min(N - 1, Math.max(0, Math.round(u * (N - 1))));
      const r = Math.min(N - 1, Math.max(0, Math.round(v * (N - 1))));
      return r * N + c;
    }

    return {
      gridSize: N,
      cellSize: cellSize,
      typeGrid: typeGrid,
      waterElevGrid: waterElevGrid,
      carveDepthGrid: carveDepthGrid,
      distToDry: distToDry,
      distToWater: distToWater,
      counts: counts,
      hasWater: totalWaterCells > 0,
      hasBeach: counts.beach > 0,
      summaryLabel: labels.length > 0 ? labels.join(' + ') : 'Seco',
      piers: hydro.piers || [],
      pierPolygons: hydro.pierPolygons || [],
      marinaPolygons: hydro.marinaPolygons || [],
      hydroMaskTexture: hydroMaskTexture,
      conditionedSampler: conditionedSampler,
      isWaterXZ: function (x, z) {
        const idx = xzToCell(x, z);
        return idx >= 0 && isWaterClass(typeGrid[idx]);
      },
      getWaterInfoXZ: function (x, z) {
        const idx = xzToCell(x, z);
        if (idx < 0) return null;
        const cls = typeGrid[idx];
        if (!isWaterClass(cls)) return null;
        return {
          cls: cls,
          waterElevRaw: waterElevGrid[idx],
          depth: carveDepthGrid[idx],
          distToShore: distToDry[idx]
        };
      }
    };
  }

  GW.Sources = GW.Sources || {};
  GW.Sources.Hydrology = {
    WATER_CLASS: WATER_CLASS,
    parseOsmHydrologyFromData: parseOsmHydrologyFromData,
    buildAndConditionTerrain: buildAndConditionTerrain,
    isWaterClass: isWaterClass
  };
})(window.GeoWorld = window.GeoWorld || {});
