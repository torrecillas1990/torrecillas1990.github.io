// FUENTE 2: Relieve / Modelo Digital del Terreno (Terrarium DEM CORS con caché de teselas + muestreador compuesto multi-sector)
(function (GW) {
  'use strict';

  // Caché global en memoria de teselas Terrarium z=14 (~1.9km por tesela -> sectores vecinos 0 peticiones extra!)
  const terrariumTileCache = new Map();
  const MAX_TILE_CACHE = 48;

  class ElevationSampler {
    constructor(projection, grid, cols, rows, sourceName, hydroOpts) {
      this.projection = projection;
      this.grid = grid;
      this.cols = cols;
      this.rows = rows;
      this.sourceName = sourceName;
      this.exaggeration = 1.0;

      const hOpts = hydroOpts || {};
      this.carveDepthGrid = hOpts.carveDepthGrid || null;
      this.waterSurfaceGrid = hOpts.waterSurfaceGrid || null;
      this.waterTypeGrid = hOpts.waterTypeGrid || null;

      let min = Infinity, max = -Infinity;
      for (let i = 0; i < grid.length; i++) {
        if (grid[i] < min) min = grid[i];
        if (grid[i] > max) max = grid[i];
      }
      this.minElevation = Number.isFinite(min) ? min : 0;
      this.maxElevation = Number.isFinite(max) ? max : 0;
    }

    _sampleGrid(arr, x, z) {
      const b = this.projection.bounds;
      const u = Math.max(0, Math.min(1, (x - b.minX) / b.sizeMeters));
      const v = Math.max(0, Math.min(1, (z - b.minZ) / b.sizeMeters));

      const fx = u * (this.cols - 1);
      const fy = v * (this.rows - 1);

      const x0 = Math.floor(fx);
      const y0 = Math.floor(fy);
      const x1 = Math.min(this.cols - 1, x0 + 1);
      const y1 = Math.min(this.rows - 1, y0 + 1);

      const tx = fx - x0;
      const ty = fy - y0;

      const h00 = arr[y0 * this.cols + x0];
      const h10 = arr[y0 * this.cols + x1];
      const h01 = arr[y1 * this.cols + x0];
      const h11 = arr[y1 * this.cols + x1];

      const h0 = h00 * (1 - tx) + h10 * tx;
      const h1 = h01 * (1 - tx) + h11 * tx;
      return h0 * (1 - ty) + h1 * ty;
    }

    getRawElevation(x, z) {
      return this._sampleGrid(this.grid, x, z);
    }

    getCarveDepth(x, z) {
      return this.carveDepthGrid ? this._sampleGrid(this.carveDepthGrid, x, z) : 0;
    }

    rawToSceneY(rawH) {
      return (rawH - this.minElevation) * this.exaggeration;
    }

    getSceneY(x, z) {
      const baseY = (this.getRawElevation(x, z) - this.minElevation) * this.exaggeration;
      if (!this.carveDepthGrid) return baseY;
      const carve = this.getCarveDepth(x, z);
      if (carve <= 0.001) return baseY;
      const carveScale = Math.max(0.45, Math.min(1.35, this.exaggeration));
      return baseY - carve * carveScale;
    }

    getWaterSurfaceSceneY(x, z) {
      if (!this.waterTypeGrid || !this.waterSurfaceGrid) return null;
      const b = this.projection.bounds;
      const u = (x - b.minX) / b.sizeMeters;
      const v = (z - b.minZ) / b.sizeMeters;
      if (u < 0 || u > 1 || v < 0 || v > 1) return null;
      const c = Math.min(this.cols - 1, Math.max(0, Math.round(u * (this.cols - 1))));
      const r = Math.min(this.rows - 1, Math.max(0, Math.round(v * (this.rows - 1))));
      const wt = this.waterTypeGrid[r * this.cols + c];
      if (wt !== 1 && wt !== 2 && wt !== 3 && wt !== 5) return null;
      const wRaw = this._sampleGrid(this.waterSurfaceGrid, x, z);
      return (wRaw - this.minElevation) * this.exaggeration;
    }
  }

  /**
   * Muestreador unificado para mundo abierto multi-sector.
   * Comparte una cota base global (baseMinElevation) para que todos los sectores encajen al milímetro sin escalones.
   */
  class CompositeElevationSampler {
    constructor(anchorProjection) {
      this.anchorProjection = anchorProjection;
      this.samplers = new Map(); // "gx,gz" -> ElevationSampler
      this.deckQueries = new Map(); // "gx,gz" -> function(x,z) -> y|null
      this.baseMinElevation = null;
      this.minElevation = 0;
      this.maxElevation = 0;
      this.exaggeration = 1.0;
      this.sourceName = 'MDT DEM';
    }

    setSectorSampler(key, sampler) {
      if (this.baseMinElevation === null) {
        this.baseMinElevation = sampler.minElevation;
        this.minElevation = sampler.minElevation;
        this.maxElevation = sampler.maxElevation;
        this.sourceName = sampler.sourceName;
      } else {
        if (sampler.minElevation < this.minElevation) this.minElevation = sampler.minElevation;
        if (sampler.maxElevation > this.maxElevation) this.maxElevation = sampler.maxElevation;
      }
      // Alinear la referencia vertical del sector con la base global
      sampler.minElevation = this.baseMinElevation;
      sampler.exaggeration = this.exaggeration;
      this.samplers.set(key, sampler);
    }

    setSectorDeckQuery(key, fn) {
      if (typeof fn === 'function') this.deckQueries.set(key, fn);
      else this.deckQueries.delete(key);
    }

    removeSectorSampler(key) {
      this.samplers.delete(key);
      this.deckQueries.delete(key);
    }

    setExaggeration(val) {
      this.exaggeration = val;
      this.samplers.forEach(function (s) { s.exaggeration = val; });
    }

    getRawElevation(x, z) {
      if (this.samplers.size === 0) return 0;
      const sc = this.anchorProjection.worldXZToSectorCoords(x, z);
      const exact = this.samplers.get(sc.gx + ',' + sc.gz);
      if (exact) return exact.getRawElevation(x, z);

      // Respaldo continuo: buscar el sector cargado más cercano al punto (x, z)
      let bestSampler = null;
      let bestDistSq = Infinity;
      this.samplers.forEach(function (s) {
        const b = s.projection.bounds;
        const cx = Math.max(b.minX, Math.min(b.maxX, x));
        const cz = Math.max(b.minZ, Math.min(b.maxZ, z));
        const dSq = (x - cx) * (x - cx) + (z - cz) * (z - cz);
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestSampler = s;
        }
      });
      return bestSampler ? bestSampler.getRawElevation(x, z) : 0;
    }

    _findSamplerAt(x, z) {
      if (this.samplers.size === 0) return null;
      const sc = this.anchorProjection.worldXZToSectorCoords(x, z);
      const exact = this.samplers.get(sc.gx + ',' + sc.gz);
      if (exact) return exact;
      let bestSampler = null;
      let bestDistSq = Infinity;
      this.samplers.forEach(function (s) {
        const b = s.projection.bounds;
        const cx = Math.max(b.minX, Math.min(b.maxX, x));
        const cz = Math.max(b.minZ, Math.min(b.maxZ, z));
        const dSq = (x - cx) * (x - cx) + (z - cz) * (z - cz);
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestSampler = s;
        }
      });
      return bestSampler;
    }

    rawToSceneY(rawH) {
      const base = this.baseMinElevation !== null ? this.baseMinElevation : 0;
      return (rawH - base) * this.exaggeration;
    }

    getSceneY(x, z) {
      const s = this._findSamplerAt(x, z);
      if (!s) return 0;
      return s.getSceneY(x, z);
    }

    getWaterSurfaceSceneY(x, z) {
      const s = this._findSamplerAt(x, z);
      if (!s || !s.getWaterSurfaceSceneY) return null;
      return s.getWaterSurfaceSceneY(x, z);
    }

    getDeckSceneY(x, z) {
      if (this.deckQueries.size === 0) return null;
      const sc = this.anchorProjection.worldXZToSectorCoords(x, z);
      const exactFn = this.deckQueries.get(sc.gx + ',' + sc.gz);
      if (exactFn) {
        const y = exactFn(x, z);
        if (y !== null) return y;
      }
      // Comprobar también sectores vecinos inmediatos si el puente/muelle cruza un borde
      let best = null;
      this.deckQueries.forEach(function (fn, k) {
        if (k === sc.gx + ',' + sc.gz) return;
        const y = fn(x, z);
        if (y !== null && (best === null || y > best)) best = y;
      });
      return best;
    }

    getWalkableSceneY(x, z) {
      const groundY = this.getSceneY(x, z);
      const deckY = this.getDeckSceneY(x, z);
      if (deckY !== null && deckY > groundY) return deckY;
      return groundY;
    }
  }

  let ideeFailedUntil = 0;

  function decodeMapboxRgbPixel(img, px, py) {
    const x = px < 0 ? 0 : (px > 255 ? 255 : px);
    const y = py < 0 ? 0 : (py > 255 ? 255 : py);
    const idx = (y * 256 + x) * 4;
    const elev = -10000 + (img.data[idx] * 65536 + img.data[idx + 1] * 256 + img.data[idx + 2]) * 0.1;
    return (elev < -120 || elev > 4500) ? 0 : elev;
  }

  async function fetchTerrainElevation(projection, signal) {
    const dim = (GW.CONFIG.TERRAIN_SEGMENTS || 96) + 1;
    const cols = dim;
    const rows = dim;
    const b = projection.bounds;
    const cLat = (b.minLat + b.maxLat) * 0.5;
    const cLon = (b.minLon + b.maxLon) * 0.5;
    const inSpain = GW.Geo && GW.Geo.isInsideSpain ? GW.Geo.isInsideSpain(cLat, cLon) : false;

    // 1. Dentro de España: intentar primero IDEE / IGN España XYZ MDT (mayor precisión en ramblas, puertos y sierras)
    if (inSpain && GW.CONFIG.IDEE_MDT_TILE_URL && Date.now() >= ideeFailedUntil) {
      try {
        const ideeRes = await fetchDemTileGrid(projection, cols, rows, signal, {
          providerKey: 'idee',
          urlTemplate: GW.CONFIG.IDEE_MDT_TILE_URL,
          decoder: decodeMapboxRgbPixel,
          timeoutMs: 5500
        });
        if (ideeRes && ideeRes.loadedTiles > 0) {
          return new ElevationSampler(projection, ideeRes.grid, cols, rows, 'IDEE MDT España');
        }
        ideeFailedUntil = Date.now() + 90000;
      } catch (err) {
        if (signal && signal.aborted) throw err;
        ideeFailedUntil = Date.now() + 90000;
        console.warn('[Relieve] IDEE MDT no disponible, usando Terrarium DEM:', err && err.message ? err.message : err);
      }
    }

    // 2. Respaldo global: AWS Terrarium DEM HD
    try {
      const terrRes = await fetchDemTileGrid(projection, cols, rows, signal, {
        providerKey: 'terr',
        urlTemplate: GW.CONFIG.TERRARIUM_TILE_URL,
        decoder: decodeTerrariumPixel,
        timeoutMs: 8000
      });
      return new ElevationSampler(projection, terrRes.grid, cols, rows, 'MDT DEM HD');
    } catch (err) {
      console.warn('[Relieve] Error cargando DEM, usando terreno plano:', err);
      return new ElevationSampler(projection, new Float32Array(cols * rows), cols, rows, 'Plano (0m)');
    }
  }

  function decodeTerrariumPixel(img, px, py) {
    const x = px < 0 ? 0 : (px > 255 ? 255 : px);
    const y = py < 0 ? 0 : (py > 255 ? 255 : py);
    const idx = (y * 256 + x) * 4;
    const elev = img.data[idx] * 256 + img.data[idx + 1] + img.data[idx + 2] / 256 - 32768;
    return (elev < -120 || elev > 4500) ? 0 : elev;
  }

  function sampleDemGlobalPixel(tileCanvases, gx, gy, decoderFn) {
    const tx = Math.floor(gx / 256);
    const ty = Math.floor(gy / 256);
    const px = gx - tx * 256;
    const py = gy - ty * 256;
    const img = tileCanvases.get(tx + '_' + ty);
    if (!img) return null;
    return decoderFn(img, px, py);
  }

  // Micro-orografía procedural determinista en coordenadas mundo (x, z) para enriquecer crestas y laderas sin costuras
  function microSlopeDetail(wx, wz, slopeMag) {
    if (slopeMag < 0.14) return 0;
    const w = Math.min(1.0, (slopeMag - 0.14) / 0.36);
    const n1 = Math.sin(wx * 0.085 + wz * 0.062) * Math.cos(wx * 0.051 - wz * 0.093);
    const n2 = Math.sin(wx * 0.21 - wz * 0.17 + 1.3) * 0.45;
    const n3 = Math.cos((wx + wz) * 0.37) * 0.20;
    return (n1 + n2 + n3) * 0.55 * w;
  }

  async function fetchDemTileGrid(projection, cols, rows, signal, opts) {
    const providerKey = (opts && opts.providerKey) || 'terr';
    const urlTemplate = (opts && opts.urlTemplate) || GW.CONFIG.TERRARIUM_TILE_URL;
    const decoderFn = (opts && opts.decoder) || decodeTerrariumPixel;
    const timeoutMs = (opts && opts.timeoutMs) || 8000;

    const z = 14;
    const b = projection.bounds;

    const nw = latLonToTilePixel(b.maxLat, b.minLon, z);
    const se = latLonToTilePixel(b.minLat, b.maxLon, z);

    // Incluir 1 píxel extra en los bordes para interpolación bilineal perfecta incluso en costuras de tesela
    const minTx = Math.floor((nw.tx * 256 - 1) / 256);
    const maxTx = Math.floor((se.tx * 256 + 1) / 256);
    const minTy = Math.floor((nw.ty * 256 - 1) / 256);
    const maxTy = Math.floor((se.ty * 256 + 1) / 256);

    const tileCanvases = new Map();
    const promises = [];

    for (let ty = minTy; ty <= maxTy; ty++) {
      for (let tx = minTx; tx <= maxTx; tx++) {
        (function (xTile, yTile) {
          const cacheKey = providerKey + '_' + z + '_' + xTile + '_' + yTile;
          const localKey = xTile + '_' + yTile;
          if (terrariumTileCache.has(cacheKey)) {
            tileCanvases.set(localKey, terrariumTileCache.get(cacheKey));
            return;
          }
          const url = urlTemplate
            .replace('{z}', z)
            .replace('{x}', xTile)
            .replace('{y}', yTile);
          promises.push(
            loadImageData(url, timeoutMs, signal).then(function (imgData) {
              if (terrariumTileCache.size >= MAX_TILE_CACHE) {
                const oldestKey = terrariumTileCache.keys().next().value;
                terrariumTileCache.delete(oldestKey);
              }
              terrariumTileCache.set(cacheKey, imgData);
              tileCanvases.set(localKey, imgData);
            }).catch(function () {})
          );
        })(tx, ty);
      }
    }
    if (promises.length > 0) await Promise.all(promises);

    // 1. Muestreo bilineal sub-píxel exacto (elimina el escalonado artificial del DEM)
    const rawGrid = new Float32Array(cols * rows);
    for (let r = 0; r < rows; r++) {
      const lat = b.maxLat - (r / (rows - 1)) * (b.maxLat - b.minLat);
      for (let c = 0; c < cols; c++) {
        const lon = b.minLon + (c / (cols - 1)) * (b.maxLon - b.minLon);
        const tp = latLonToTilePixel(lat, lon, z);
        const gxf = tp.tx * 256 - 0.5;
        const gyf = tp.ty * 256 - 0.5;
        const gx0 = Math.floor(gxf);
        const gy0 = Math.floor(gyf);
        const fx = gxf - gx0;
        const fy = gyf - gy0;

        const h00 = sampleDemGlobalPixel(tileCanvases, gx0, gy0, decoderFn);
        const h10 = sampleDemGlobalPixel(tileCanvases, gx0 + 1, gy0, decoderFn);
        const h01 = sampleDemGlobalPixel(tileCanvases, gx0, gy0 + 1, decoderFn);
        const h11 = sampleDemGlobalPixel(tileCanvases, gx0 + 1, gy0 + 1, decoderFn);

        const fallback = h00 !== null ? h00 : (h10 !== null ? h10 : (h01 !== null ? h01 : (h11 !== null ? h11 : 0)));
        const v00 = h00 !== null ? h00 : fallback;
        const v10 = h10 !== null ? h10 : fallback;
        const v01 = h01 !== null ? h01 : fallback;
        const v11 = h11 !== null ? h11 : fallback;

        const top = v00 * (1 - fx) + v10 * fx;
        const bot = v01 * (1 - fx) + v11 * fx;
        rawGrid[r * cols + c] = top * (1 - fy) + bot * fy;
      }
    }

    // 2. Suavizado Gaussiano 3x3 suave en el interior + micro-relieve natural en laderas escarpadas
    //    (Los bordes r=0, r=rows-1, c=0, c=cols-1 mantienen la cota bilineal determinista para 0 costuras entre sectores)
    const grid = new Float32Array(rawGrid);
    const stepM = b.sizeMeters / (cols - 1);
    const invTwoStep = 1.0 / (2.0 * stepM);

    for (let r = 1; r < rows - 1; r++) {
      const wz = b.minZ + (r / (rows - 1)) * b.sizeMeters;
      for (let c = 1; c < cols - 1; c++) {
        const idx = r * cols + c;
        const smoothH = (
          rawGrid[idx] * 4 +
          (rawGrid[idx - 1] + rawGrid[idx + 1] + rawGrid[idx - cols] + rawGrid[idx + cols]) * 2 +
          (rawGrid[idx - cols - 1] + rawGrid[idx - cols + 1] + rawGrid[idx + cols - 1] + rawGrid[idx + cols + 1])
        ) / 16.0;

        // Pendiente local para añadir micro-orografía solo en taludes/montañas (> 8°) y sobre tierra (> 2.5 m)
        const dhdx = (rawGrid[idx + 1] - rawGrid[idx - 1]) * invTwoStep;
        const dhdz = (rawGrid[idx + cols] - rawGrid[idx - cols]) * invTwoStep;
        const slope = Math.hypot(dhdx, dhdz);
        const wx = b.minX + (c / (cols - 1)) * b.sizeMeters;
        const micro = smoothH > 2.5 ? microSlopeDetail(wx, wz, slope) : 0;

        grid[idx] = smoothH + micro;
      }
    }

    return { grid: grid, loadedTiles: tileCanvases.size };
  }

  function latLonToTilePixel(lat, lon, zoom) {
    const n = Math.pow(2, zoom);
    const latRad = (lat * Math.PI) / 180;
    const tx = ((lon + 180) / 360) * n;
    const ty = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
    return { tx: tx, ty: ty };
  }

  function loadImageData(url, timeoutMs, signal) {
    return new Promise(function (resolve, reject) {
      if (signal && signal.aborted) {
        reject(new DOMException('Aborted', 'AbortError'));
        return;
      }
      const img = new Image();
      img.crossOrigin = 'anonymous';
      let settled = false;

      const cleanup = function () {
        clearTimeout(timer);
        if (signal) signal.removeEventListener('abort', onAbort);
      };
      const onAbort = function () {
        if (settled) return;
        settled = true;
        cleanup();
        img.onload = null;
        img.onerror = null;
        img.src = '';
        reject(new DOMException('Aborted', 'AbortError'));
      };
      const timer = setTimeout(function () {
        if (settled) return;
        settled = true;
        cleanup();
        img.onload = null;
        img.onerror = null;
        img.src = '';
        reject(new Error('Timeout cargando DEM ' + url));
      }, timeoutMs || 8000);

      if (signal) signal.addEventListener('abort', onAbort, { once: true });

      img.onload = function () {
        if (settled) return;
        settled = true;
        cleanup();
        const canvas = document.createElement('canvas');
        canvas.width = 256;
        canvas.height = 256;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(img, 0, 0);
        const data = ctx.getImageData(0, 0, 256, 256);
        canvas.width = 0;
        canvas.height = 0;
        resolve(data);
      };
      img.onerror = function () {
        if (settled) return;
        settled = true;
        cleanup();
        reject(new Error('Error cargando DEM ' + url));
      };
      img.src = url;
    });
  }

  function clearTileCache() {
    terrariumTileCache.clear();
  }

  function pruneTileCache(maxKeep) {
    const cap = Math.max(0, maxKeep != null ? maxKeep : 12);
    while (terrariumTileCache.size > cap) {
      const oldestKey = terrariumTileCache.keys().next().value;
      terrariumTileCache.delete(oldestKey);
    }
  }

  GW.Sources = GW.Sources || {};
  GW.Sources.IgnRelieve = {
    ElevationSampler: ElevationSampler,
    CompositeElevationSampler: CompositeElevationSampler,
    fetchTerrainElevation: fetchTerrainElevation,
    clearTileCache: clearTileCache,
    pruneTileCache: pruneTileCache
  };
})(window.GeoWorld = window.GeoWorld || {});
