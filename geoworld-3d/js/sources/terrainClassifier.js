// CLASIFICADOR HÍBRIDO DE TIPO DE TERRENO (OSM Landuse/Natural/Leisure + Análisis Espectral Ortofoto + Pendiente DEM)
// Fusiona en una rejilla 128x128 por sector:
//   0 = Sin clasificar / Mixto
//   1 = Urbano / Pavimento (calles, plazas, zonas residenciales/comerciales/industriales)
//   2 = Parque / Césped / Jardín
//   3 = Bosque / Monte / Matorral
//   4 = Agrícola / Huerta / Cultivo / Tierra
//   5 = Roca / Acantilado / Cantera
//   6 = Arena / Playa
//   7 = Agua / Humedal
// Genera además una textura RGBA (landcoverMaskTexture) suavizada para el shader Multi-Bioma PBR del terreno:
//   R = Vegetación (césped/bosque), G = Tierra/Agrícola, B = Roca/Cantera, A = Urbano/Pavimento.
(function (GW) {
  'use strict';

  const GRID_SIZE = 128;

  const TERRAIN_TYPE = {
    UNKNOWN: 0,
    URBAN: 1,
    GRASS: 2,
    FOREST: 3,
    FARMLAND: 4,
    ROCK: 5,
    SAND: 6,
    WATER: 7
  };

  const TERRAIN_LABELS = {
    0: 'Terreno mixto',
    1: 'Urbano / Pavimento',
    2: 'Parque / Césped',
    3: 'Bosque / Monte',
    4: 'Agrícola / Tierra',
    5: 'Roca / Escarpe',
    6: 'Arena / Playa',
    7: 'Agua / Humedal'
  };

  const LANDUSE_MAP = {
    residential: TERRAIN_TYPE.URBAN,
    commercial: TERRAIN_TYPE.URBAN,
    retail: TERRAIN_TYPE.URBAN,
    industrial: TERRAIN_TYPE.URBAN,
    railway: TERRAIN_TYPE.URBAN,
    grass: TERRAIN_TYPE.GRASS,
    meadow: TERRAIN_TYPE.GRASS,
    recreation_ground: TERRAIN_TYPE.GRASS,
    village_green: TERRAIN_TYPE.GRASS,
    cemetery: TERRAIN_TYPE.GRASS,
    forest: TERRAIN_TYPE.FOREST,
    farmland: TERRAIN_TYPE.FARMLAND,
    orchard: TERRAIN_TYPE.FARMLAND,
    vineyard: TERRAIN_TYPE.FARMLAND,
    allotments: TERRAIN_TYPE.FARMLAND,
    brownfield: TERRAIN_TYPE.FARMLAND,
    quarry: TERRAIN_TYPE.ROCK
  };

  const NATURAL_MAP = {
    wood: TERRAIN_TYPE.FOREST,
    scrub: TERRAIN_TYPE.FOREST,
    heath: TERRAIN_TYPE.FOREST,
    grassland: TERRAIN_TYPE.GRASS,
    bare_rock: TERRAIN_TYPE.ROCK,
    scree: TERRAIN_TYPE.ROCK,
    cliff: TERRAIN_TYPE.ROCK,
    sand: TERRAIN_TYPE.SAND,
    beach: TERRAIN_TYPE.SAND,
    shingle: TERRAIN_TYPE.SAND,
    wetland: TERRAIN_TYPE.WATER,
    mud: TERRAIN_TYPE.FARMLAND
  };

  const LEISURE_MAP = {
    park: TERRAIN_TYPE.GRASS,
    garden: TERRAIN_TYPE.GRASS,
    pitch: TERRAIN_TYPE.GRASS,
    golf_course: TERRAIN_TYPE.GRASS,
    nature_reserve: TERRAIN_TYPE.FOREST
  };

  // Prioridad de pintado OSM (las áreas más específicas sobrescriben a las generales como residential)
  const TYPE_PRIORITY = {
    0: 0,
    1: 1, // Urbano (fondo general)
    4: 2, // Agrícola
    3: 3, // Bosque
    2: 4, // Parque / Césped (sobrescribe residential si hay un parque dentro de la ciudad)
    5: 5, // Roca / Cantera
    6: 6, // Playa / Arena
    7: 7  // Agua / Humedal
  };

  function classifyOsmTags(tags) {
    if (!tags) return TERRAIN_TYPE.UNKNOWN;
    if (tags.leisure && LEISURE_MAP[tags.leisure]) return LEISURE_MAP[tags.leisure];
    if (tags.natural && NATURAL_MAP[tags.natural]) return NATURAL_MAP[tags.natural];
    if (tags.landuse && LANDUSE_MAP[tags.landuse]) return LANDUSE_MAP[tags.landuse];
    return TERRAIN_TYPE.UNKNOWN;
  }

  /**
   * Extrae polígonos de cobertura del suelo (landuse, natural, leisure) del JSON Overpass ya descargado.
   */
  function parseOsmLandcoverFromData(data, projection) {
    const polygons = [];
    if (!data || !data.elements || !projection) return polygons;

    const nodeMap = new Map();
    const wayMap = new Map();
    const elements = data.elements;

    for (let i = 0; i < elements.length; i++) {
      const el = elements[i];
      if (el.type === 'node') nodeMap.set(el.id, el);
      else if (el.type === 'way') wayMap.set(el.id, el);
    }

    function nodesToRing(nodeIds) {
      if (!nodeIds || nodeIds.length < 3) return null;
      const ring = [];
      for (let i = 0; i < nodeIds.length; i++) {
        const n = nodeMap.get(nodeIds[i]);
        if (n) ring.push(projection.latLonToXZ(n.lat, n.lon));
      }
      if (ring.length < 3) return null;
      const first = ring[0], last = ring[ring.length - 1];
      if (Math.hypot(first.x - last.x, first.z - last.z) < 0.05) ring.pop();
      return ring.length >= 3 ? ring : null;
    }

    for (let i = 0; i < elements.length; i++) {
      const el = elements[i];
      if (!el.tags) continue;
      const tType = classifyOsmTags(el.tags);
      if (tType === TERRAIN_TYPE.UNKNOWN) continue;

      if (el.type === 'way' && el.nodes && el.nodes.length >= 4) {
        const ring = nodesToRing(el.nodes);
        if (!ring) continue;
        const box = GW.Geo.computeBBoxXZ(ring);
        polygons.push({ type: tType, priority: TYPE_PRIORITY[tType] || 1, ring: ring, box: box });
      } else if (el.type === 'relation' && el.tags.type === 'multipolygon' && el.members) {
        for (let m = 0; m < el.members.length; m++) {
          const mem = el.members[m];
          if (mem.type !== 'way' || mem.role === 'inner') continue;
          const w = wayMap.get(mem.ref);
          if (!w || !w.nodes || w.nodes.length < 4) continue;
          const ring = nodesToRing(w.nodes);
          if (!ring) continue;
          const box = GW.Geo.computeBBoxXZ(ring);
          polygons.push({ type: tType, priority: TYPE_PRIORITY[tType] || 1, ring: ring, box: box });
        }
      }
    }

    // Ordenar de menor a mayor prioridad para que parques/rocas pinten encima de zonas residenciales
    polygons.sort(function (a, b) { return a.priority - b.priority; });
    return polygons;
  }

  /**
   * Clasificación espectral de respaldo sobre un píxel RGB de ortofoto (cuando no hay polígono OSM).
   * Combina luminancia, saturación HSV, índice ExG (Excess Green) y tono cálido de tierra/arena.
   */
  function classifyOrthoPixel(r, g, b, slope) {
    const maxC = r > g ? (r > b ? r : b) : (g > b ? g : b);
    const minC = r < g ? (r < b ? r : b) : (g < b ? g : b);
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255.0;
    const sat = maxC > 0 ? (maxC - minC) / maxC : 0;
    const exg = 2 * g - r - b;

    if (slope > 0.34) return TERRAIN_TYPE.ROCK;

    // Vegetación viva (verde claro -> césped/parque; verde oscuro denso -> bosque/monte)
    if (exg > 15 && g > r + 4 && g > b + 6 && g > 34) {
      return (lum < 0.36 && g < 105) ? TERRAIN_TYPE.FOREST : TERRAIN_TYPE.GRASS;
    }

    // Asfalto / hormigón / suelo urbano neutro (baja saturación)
    if (sat < 0.15 && lum > 0.14 && lum < 0.68 && slope < 0.20) {
      return TERRAIN_TYPE.URBAN;
    }

    // Arena clara / playa / suelo muy luminoso cálido
    if (lum > 0.66 && r >= g && g >= b && sat >= 0.08 && sat < 0.36) {
      return TERRAIN_TYPE.SAND;
    }

    // Tierra agrícola / ocre / arcilla / cultivo seco
    if (r > b + 18 && g > b + 8 && sat >= 0.16 && lum > 0.22 && lum < 0.66) {
      return TERRAIN_TYPE.FARMLAND;
    }

    // Roca grisácea o parda con pendiente moderada
    if (slope > 0.20) return TERRAIN_TYPE.ROCK;

    return TERRAIN_TYPE.URBAN;
  }

  /**
   * Construye la clasificación híbrida 128x128 del sector y su textura RGBA para el shader GPU.
   */
  function buildTerrainClassification(projection, elevationSampler, ortoData, osmRawData, hydrology, streets) {
    const N = GRID_SIZE;
    const b = projection.bounds;
    const cellSize = b.sizeMeters / (N - 1);
    const typeGrid = new Uint8Array(N * N);
    const osmPolys = parseOsmLandcoverFromData(osmRawData, projection);

    // 1. Rasterizar polígonos OSM (landuse / natural / leisure) por orden de prioridad
    for (let p = 0; p < osmPolys.length; p++) {
      const poly = osmPolys[p];
      const box = poly.box;
      if (box.maxX < b.minX || box.minX > b.maxX || box.maxZ < b.minZ || box.minZ > b.maxZ) continue;

      const c0 = Math.max(0, Math.floor((box.minX - b.minX) / cellSize));
      const c1 = Math.min(N - 1, Math.ceil((box.maxX - b.minX) / cellSize));
      const r0 = Math.max(0, Math.floor((box.minZ - b.minZ) / cellSize));
      const r1 = Math.min(N - 1, Math.ceil((box.maxZ - b.minZ) / cellSize));

      for (let r = r0; r <= r1; r++) {
        const wz = b.minZ + r * cellSize;
        for (let c = c0; c <= c1; c++) {
          const wx = b.minX + c * cellSize;
          if (GW.Geo.pointInPolygonXZ(wx, wz, poly.ring)) {
            typeGrid[r * N + c] = poly.type;
          }
        }
      }
    }

    // 2. Fusionar con hidrología (agua/playas), pendiente DEM y análisis espectral de ortofoto para huecos
    const img = ortoData && ortoData.imageData ? ortoData.imageData : null;
    const imgW = img ? img.width : 0;
    const imgH = img ? img.height : 0;
    const imgData = img ? img.data : null;

    const hGrid = hydrology && hydrology.typeGrid ? hydrology.typeGrid : null;
    const hN = hydrology ? (hydrology.gridSize || 128) : 0;

    const counts = { urban: 0, grass: 0, forest: 0, farmland: 0, rock: 0, sand: 0, water: 0 };

    for (let r = 0; r < N; r++) {
      const wz = b.minZ + r * cellSize;
      const vNorm = r / (N - 1);
      for (let c = 0; c < N; c++) {
        const idx = r * N + c;
        const wx = b.minX + c * cellSize;
        const uNorm = c / (N - 1);

        // Prioridad máxima: agua y playas detectadas por el módulo hidrológico
        if (hGrid && hN > 1) {
          const hc = Math.min(hN - 1, Math.round(uNorm * (hN - 1)));
          const hr = Math.min(hN - 1, Math.round(vNorm * (hN - 1)));
          const hCls = hGrid[hr * hN + hc];
          if (hCls === 1 || hCls === 2 || hCls === 3 || hCls === 5) {
            typeGrid[idx] = TERRAIN_TYPE.WATER;
            counts.water++;
            continue;
          } else if (hCls === 4) {
            typeGrid[idx] = TERRAIN_TYPE.SAND;
            counts.sand++;
            continue;
          }
        }

        // Calcular pendiente real DEM en esta celda
        let slope = 0;
        if (elevationSampler) {
          const eL = elevationSampler.getRawElevation(wx - 2.5, wz);
          const eR = elevationSampler.getRawElevation(wx + 2.5, wz);
          const eU = elevationSampler.getRawElevation(wx, wz - 2.5);
          const eD = elevationSampler.getRawElevation(wx, wz + 2.5);
          slope = Math.hypot((eR - eL) / 5.0, (eD - eU) / 5.0);
        }

        let cls = typeGrid[idx];

        // Escarpes fuertes (> 24°) siempre son roca salvo que ya sea agua
        if (slope > 0.44) {
          cls = TERRAIN_TYPE.ROCK;
          typeGrid[idx] = cls;
        } else if (cls === TERRAIN_TYPE.UNKNOWN) {
          if (imgData && imgW > 1 && imgH > 1) {
            const px = Math.min(imgW - 1, Math.max(0, Math.round(uNorm * (imgW - 1))));
            const py = Math.min(imgH - 1, Math.max(0, Math.round(vNorm * (imgH - 1))));
            const pIdx = (py * imgW + px) * 4;
            cls = classifyOrthoPixel(imgData[pIdx], imgData[pIdx + 1], imgData[pIdx + 2], slope);
          } else {
            cls = slope > 0.24 ? TERRAIN_TYPE.ROCK : TERRAIN_TYPE.URBAN;
          }
          typeGrid[idx] = cls;
        }

        if (cls === TERRAIN_TYPE.URBAN) counts.urban++;
        else if (cls === TERRAIN_TYPE.GRASS) counts.grass++;
        else if (cls === TERRAIN_TYPE.FOREST) counts.forest++;
        else if (cls === TERRAIN_TYPE.FARMLAND) counts.farmland++;
        else if (cls === TERRAIN_TYPE.ROCK) counts.rock++;
        else if (cls === TERRAIN_TYPE.SAND) counts.sand++;
        else if (cls === TERRAIN_TYPE.WATER) counts.water++;
      }
    }

    // 3. Marcar franjas de calles OSM como Urbano/Pavimento para evitar falsos positivos de hierba/tierra
    if (streets && streets.length > 0) {
      for (let s = 0; s < streets.length; s++) {
        const pts = streets[s].points;
        if (!pts || pts.length < 2) continue;
        for (let k = 0; k < pts.length - 1; k++) {
          const ax = pts[k].x, az = pts[k].z;
          const bx = pts[k + 1].x, bz = pts[k + 1].z;
          const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / (cellSize * 0.75)));
          for (let t = 0; t <= steps; t++) {
            const f = t / steps;
            const wx = ax + (bx - ax) * f;
            const wz = az + (bz - az) * f;
            const c = Math.round((wx - b.minX) / cellSize);
            const r = Math.round((wz - b.minZ) / cellSize);
            if (c >= 0 && c < N && r >= 0 && r < N) {
              const cur = typeGrid[r * N + c];
              if (cur !== TERRAIN_TYPE.WATER) typeGrid[r * N + c] = TERRAIN_TYPE.URBAN;
            }
          }
        }
      }
    }

    // 4. Generar textura RGBA suavizada (128x128) para el shader Multi-Bioma PBR del terreno:
    //    R = Vegetación (césped/bosque), G = Tierra/Agrícola, B = Roca/Cantera, A = Urbano/Pavimento
    const rawCanvas = document.createElement('canvas');
    rawCanvas.width = N;
    rawCanvas.height = N;
    const rCtx = rawCanvas.getContext('2d');
    const outImg = rCtx.createImageData(N, N);
    const od = outImg.data;

    for (let i = 0; i < N * N; i++) {
      const cls = typeGrid[i];
      const o = i * 4;
      od[o]     = (cls === TERRAIN_TYPE.GRASS) ? 210 : (cls === TERRAIN_TYPE.FOREST ? 255 : 0);
      od[o + 1] = (cls === TERRAIN_TYPE.FARMLAND) ? 255 : 0;
      od[o + 2] = (cls === TERRAIN_TYPE.ROCK) ? 255 : 0;
      od[o + 3] = (cls === TERRAIN_TYPE.URBAN) ? 255 : 0;
    }
    rCtx.putImageData(outImg, 0, 0);

    // Suavizado ligero para transiciones naturales entre biomas sin cortes pixelados
    const smoothCanvas = document.createElement('canvas');
    smoothCanvas.width = N;
    smoothCanvas.height = N;
    const sCtx = smoothCanvas.getContext('2d');
    sCtx.filter = 'blur(1.4px)';
    sCtx.drawImage(rawCanvas, 0, 0);
    rawCanvas.width = 0;
    rawCanvas.height = 0;

    const landcoverMaskTexture = new THREE.CanvasTexture(smoothCanvas);
    landcoverMaskTexture.userData = { rawOwned: true };
    landcoverMaskTexture.needsUpdate = true;

    function queryAtXZ(x, z) {
      const u = (x - b.minX) / b.sizeMeters;
      const v = (z - b.minZ) / b.sizeMeters;
      if (u < 0 || u > 1 || v < 0 || v > 1) return TERRAIN_TYPE.UNKNOWN;
      const c = Math.min(N - 1, Math.max(0, Math.round(u * (N - 1))));
      const r = Math.min(N - 1, Math.max(0, Math.round(v * (N - 1))));
      return typeGrid[r * N + c];
    }

    return {
      gridSize: N,
      typeGrid: typeGrid,
      counts: counts,
      osmPolygonCount: osmPolys.length,
      landcoverMaskTexture: landcoverMaskTexture,
      queryAtXZ: queryAtXZ
    };
  }

  GW.Sources = GW.Sources || {};
  GW.Sources.TerrainClassifier = {
    TERRAIN_TYPE: TERRAIN_TYPE,
    TERRAIN_LABELS: TERRAIN_LABELS,
    parseOsmLandcoverFromData: parseOsmLandcoverFromData,
    buildTerrainClassification: buildTerrainClassification
  };
})(window.GeoWorld = window.GeoWorld || {});
