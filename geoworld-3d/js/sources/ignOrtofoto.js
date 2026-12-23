// FUENTE 3: Ortofoto aérea IGN PNOA (España 2K) + ESRI World Imagery (Global) + Síntesis PBR + Vegetación
(function (GW) {
  'use strict';

  function latLonToTileFloat(lat, lon, zoom) {
    const n = Math.pow(2, zoom);
    const latRad = (lat * Math.PI) / 180;
    const tx = ((lon + 180) / 360) * n;
    const ty = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
    return { tx: tx, ty: ty };
  }

  /**
   * Compone un mosaico satelital mundial ESRI World Imagery (CORS nativo) exacto al BBOX del sector.
   * Permite explorar cualquier ciudad, costa o montaña del planeta con ortofoto real.
   */
  async function renderEsriWorldImageryToCanvas(projection, canvas, signal) {
    const b = projection.bounds;
    const z = 17;
    const nw = latLonToTileFloat(b.maxLat, b.minLon, z);
    const se = latLonToTileFloat(b.minLat, b.maxLon, z);

    const minTx = Math.floor(nw.tx);
    const maxTx = Math.floor(se.tx);
    const minTy = Math.floor(nw.ty);
    const maxTy = Math.floor(se.ty);

    const spanX = Math.max(1e-6, se.tx - nw.tx);
    const spanY = Math.max(1e-6, se.ty - nw.ty);
    const urlTpl = GW.CONFIG.ESRI_WORLD_IMAGERY_URL ||
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';

    const tiles = [];
    const promises = [];
    for (let ty = minTy; ty <= maxTy; ty++) {
      for (let tx = minTx; tx <= maxTx; tx++) {
        (function (xT, yT) {
          const url = urlTpl.replace('{z}', z).replace('{y}', yT).replace('{x}', xT);
          promises.push(
            loadCorsImage(url, 7000, signal).then(function (img) {
              tiles.push({ tx: xT, ty: yT, img: img });
            }).catch(function () {})
          );
        })(tx, ty);
      }
    }
    await Promise.all(promises);
    if (tiles.length === 0) return false;

    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const W = canvas.width;
    const H = canvas.height;
    ctx.fillStyle = '#7c8278';
    ctx.fillRect(0, 0, W, H);

    for (let i = 0; i < tiles.length; i++) {
      const t = tiles[i];
      const dx = ((t.tx - nw.tx) / spanX) * W;
      const dy = ((t.ty - nw.ty) / spanY) * H;
      const dw = (1.0 / spanX) * W + 1.0;
      const dh = (1.0 / spanY) * H + 1.0;
      ctx.drawImage(t.img, dx, dy, dw, dh);
    }
    return true;
  }

  async function fetchIgnOrtofoto(projection, options) {
    const b = projection.bounds;
    const preferredSize = (options && options.textureSize) || GW.CONFIG.PNOA_TEXTURE_SIZE;
    const signal = (options && options.signal) || null;
    const centerLat = (b.minLat + b.maxLat) * 0.5;
    const centerLon = (b.minLon + b.maxLon) * 0.5;
    const inSpain = GW.Geo && GW.Geo.isInsideSpain ? GW.Geo.isInsideSpain(centerLat, centerLon) : true;

    function buildWmsUrl(size) {
      const params =
        'SERVICE=WMS&VERSION=1.1.1&REQUEST=GetMap&LAYERS=OI.OrthoimageCoverage' +
        '&STYLES=&FORMAT=image/jpeg&SRS=EPSG:4326' +
        '&BBOX=' + b.minLon.toFixed(7) + ',' + b.minLat.toFixed(7) + ',' + b.maxLon.toFixed(7) + ',' + b.maxLat.toFixed(7) +
        '&WIDTH=' + size + '&HEIGHT=' + size;
      return GW.CONFIG.IGN_PNOA_WMS_URL + '?' + params;
    }

    let img = null;
    let usedSize = preferredSize;
    let sourceName = 'IGN PNOA ' + (preferredSize >= 2048 ? '2K' : '1K');
    let hasImagery = false;

    if (inSpain) {
      try {
        img = await loadCorsImage(buildWmsUrl(preferredSize), 9000, signal);
        hasImagery = true;
      } catch (err) {
        if (preferredSize > 1024) {
          try {
            usedSize = 1024;
            sourceName = 'IGN PNOA 1K';
            img = await loadCorsImage(buildWmsUrl(1024), 7500, signal);
            hasImagery = true;
          } catch (err2) {
            console.warn('[IGN PNOA] Fallback a ESRI World Imagery:', err2);
          }
        }
      }
    } else {
      usedSize = Math.min(preferredSize, 1024);
    }

    const canvas = document.createElement('canvas');
    canvas.width = usedSize;
    canvas.height = usedSize;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });

    if (img) {
      ctx.drawImage(img, 0, 0, usedSize, usedSize);
    } else {
      // Satélite mundial ESRI (fuera de España o si IGN PNOA no responde)
      const esriOk = (signal && signal.aborted) ? false : await renderEsriWorldImageryToCanvas(projection, canvas, signal);
      if (esriOk) {
        hasImagery = true;
        sourceName = 'Satélite Global (ESRI)';
      } else {
        ctx.fillStyle = '#8b8a7d';
        ctx.fillRect(0, 0, usedSize, usedSize);
        sourceName = 'Base sintética';
      }
    }

    return await finalizeOrtoFromCanvas(canvas, usedSize, hasImagery, sourceName);
  }

  async function finalizeOrtoFromCanvas(canvas, usedSize, hasImagery, sourceName) {
    // Muestreamos a 512x512 para detección rápida de vegetación y síntesis PBR (normal/roughness/agua)
    const analysisDim = 512;
    const analysisCanvas = document.createElement('canvas');
    analysisCanvas.width = analysisDim;
    analysisCanvas.height = analysisDim;
    const aCtx = analysisCanvas.getContext('2d', { willReadFrequently: true });
    aCtx.drawImage(canvas, 0, 0, analysisDim, analysisDim);

    let imageData = null;
    try {
      if (hasImagery) imageData = aCtx.getImageData(0, 0, analysisDim, analysisDim);
    } catch (e) {
      console.warn('[Ortofoto] Canvas tainted, omitiendo análisis de píxeles:', e);
    }

    const pbr = (hasImagery && GW.Builders && GW.Builders.SurfacePbr)
      ? (GW.Builders.SurfacePbr.buildPnoaPbrMapsAsync
          ? await GW.Builders.SurfacePbr.buildPnoaPbrMapsAsync(analysisCanvas, imageData)
          : GW.Builders.SurfacePbr.buildPnoaPbrMaps(analysisCanvas))
      : { normalMap: null, roughnessMap: null, waterMaskMap: null, hasWater: false };

    // Liberar canvas temporal de análisis de inmediato
    analysisCanvas.width = 0;
    analysisCanvas.height = 0;

    const texture = new THREE.CanvasTexture(canvas);
    texture.encoding = THREE.sRGBEncoding;
    texture.anisotropy = 16;
    texture.userData = { rawOwned: true };
    texture.needsUpdate = true;

    return {
      texture: texture,
      normalMap: pbr.normalMap,
      roughnessMap: pbr.roughnessMap,
      waterMaskMap: pbr.waterMaskMap,
      hasWater: pbr.hasWater,
      imageData: imageData,
      hasImageData: Boolean(imageData),
      canvas: canvas,
      size: usedSize,
      sourceName: sourceName
    };
  }

  function exportCanvasToBlob(canvas, quality) {
    return new Promise(function (resolve) {
      if (!canvas || !canvas.width || !canvas.height) {
        resolve(null);
        return;
      }
      try {
        if (canvas.toBlob) {
          canvas.toBlob(function (blob) { resolve(blob || null); }, 'image/jpeg', quality || 0.86);
        } else {
          resolve(null);
        }
      } catch (e) {
        resolve(null);
      }
    });
  }

  async function restoreOrtoFromBlob(blob, usedSize, sourceName) {
    if (!blob) return null;
    const dim = usedSize || 1024;
    const canvas = document.createElement('canvas');
    canvas.width = dim;
    canvas.height = dim;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });

    let drew = false;
    if (typeof createImageBitmap === 'function') {
      try {
        const bmp = await createImageBitmap(blob);
        ctx.drawImage(bmp, 0, 0, dim, dim);
        if (bmp.close) bmp.close();
        drew = true;
      } catch (e) { /* fallback Image */ }
    }

    if (!drew) {
      const objUrl = URL.createObjectURL(blob);
      try {
        await new Promise(function (resolve, reject) {
          const img = new Image();
          img.onload = function () {
            ctx.drawImage(img, 0, 0, dim, dim);
            resolve();
          };
          img.onerror = function () { reject(new Error('Blob ortofoto corrupto')); };
          img.src = objUrl;
        });
        drew = true;
      } finally {
        URL.revokeObjectURL(objUrl);
      }
    }

    if (!drew) {
      canvas.width = 0;
      canvas.height = 0;
      return null;
    }
    return await finalizeOrtoFromCanvas(canvas, dim, true, sourceName || 'Ortofoto (Caché IDB)');
  }

  /**
   * Detecta vegetación multi-especie (árboles frondosos, palmeras mediterráneas y arbustos)
   * usando el color real de la ortofoto IGN PNOA y el tamaño del parche verde.
   */
  function detectVegetationFromOrtofoto(imageData, projection, buildings, hydrology) {
    if (!imageData) return { trees: [], bushes: [] };

    const width = imageData.width;
    const height = imageData.height;
    const data = imageData.data;
    const b = projection.bounds;
    const stepPx = 5; // Con 512x512 esto equivale a muestrear cada ~4.3m
    const treeCandidates = [];
    const bushCandidates = [];

    const bBoxes = (buildings || []).map(function (bld) {
      const box = GW.Geo.computeBBoxXZ(bld.outerRing);
      return { minX: box.minX, maxX: box.maxX, minZ: box.minZ, maxZ: box.maxZ, ring: bld.outerRing };
    });

    function isInsideBuilding(x, z) {
      for (let i = 0; i < bBoxes.length; i++) {
        const bb = bBoxes[i];
        if (x >= bb.minX && x <= bb.maxX && z >= bb.minZ && z <= bb.maxZ) {
          if (GW.Geo.pointInPolygonXZ(x, z, bb.ring)) return true;
        }
      }
      return false;
    }

    for (let py = stepPx; py < height - stepPx; py += stepPx) {
      for (let px = stepPx; px < width - stepPx; px += stepPx) {
        let rSum = 0, gSum = 0, bSum = 0;
        let greenCount = 0;
        // Ventana 3x3 para suavizar y medir compacidad del parche vegetal
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const idx = ((py + dy) * width + (px + dx)) * 4;
            const pr = data[idx], pg = data[idx + 1], pb = data[idx + 2];
            rSum += pr; gSum += pg; bSum += pb;
            if ((2 * pg - pr - pb) > 16 && pg > pr + 4 && pg > pb + 6) greenCount++;
          }
        }
        const r = rSum / 9;
        const g = gSum / 9;
        const bl = bSum / 9;

        const exg = 2 * g - r - bl;
        const isGreen = exg > 18 && g > r + 6 && g > bl + 8 && g > 34 && g < 215 && bl < 145;
        if (!isGreen) continue;

        const u = px / (width - 1);
        const vTopDown = py / (height - 1);
        const x = b.minX + u * b.sizeMeters;
        const z = b.minZ + vTopDown * b.sizeMeters;

        if (isInsideBuilding(x, z)) continue;
        if (hydrology && hydrology.isWaterXZ && hydrology.isWaterXZ(x, z)) continue;

        // Color real muestreado de la ortofoto (realzado sutilmente para iluminación 3D)
        const tintR = Math.min(255, Math.max(30, Math.round(r * 1.05)));
        const tintG = Math.min(255, Math.max(58, Math.round(g * 1.12)));
        const tintB = Math.min(255, Math.max(25, Math.round(bl * 0.95)));

        // Si el parche verde es compacto (greenCount >= 6) y tiene sombra/volumen (g < 145), es árbol;
        // los parches más claros/pequeños son arbustos/parterres.
        if (greenCount >= 5 && exg > 21) {
          // Detectar palmeras mediterráneas en zonas costeras/sur (lat < 40.2) con verde algo más luminoso o aislado
          const hash = Math.abs(Math.sin(px * 12.9898 + py * 78.233) * 43758.5453) % 1;
          const palmAffinity = projection.originLat < 40.3 ? 0.24 : 0.05;
          const isPalm = (greenCount <= 7 && g > 78 && hash < palmAffinity) || (g > 102 && hash < palmAffinity * 1.35);

          treeCandidates.push({
            x: x,
            z: z,
            type: isPalm ? 'palm' : 'broadleaf',
            greenScore: exg,
            radius: isPalm ? (2.2 + Math.min(1.5, (exg - 20) * 0.03)) : (2.1 + Math.min(2.6, (exg - 20) * 0.045)),
            height: isPalm ? (6.8 + hash * 4.2) : (4.8 + Math.min(6.8, (exg - 20) * 0.12)),
            color: { r: tintR / 255, g: tintG / 255, b: tintB / 255 }
          });
        } else {
          bushCandidates.push({
            x: x,
            z: z,
            greenScore: exg,
            radius: 0.9 + Math.min(1.1, (exg - 16) * 0.03),
            height: 0.75 + Math.min(0.9, (exg - 16) * 0.025),
            color: { r: tintR / 255, g: tintG / 255, b: tintB / 255 }
          });
        }
      }
    }

    treeCandidates.sort(function (a, b) { return b.greenScore - a.greenScore; });
    const trees = [];
    const minTreeDistSq = 5.2 * 5.2;

    for (let i = 0; i < treeCandidates.length; i++) {
      if (trees.length >= GW.CONFIG.MAX_TREES) break;
      const c = treeCandidates[i];
      let tooClose = false;
      for (let j = 0; j < trees.length; j++) {
        const dx = c.x - trees[j].x;
        const dz = c.z - trees[j].z;
        if (dx * dx + dz * dz < minTreeDistSq) {
          tooClose = true;
          break;
        }
      }
      if (!tooClose) trees.push(c);
    }

    bushCandidates.sort(function (a, b) { return b.greenScore - a.greenScore; });
    const bushes = [];
    const minBushDistSq = 3.1 * 3.1;
    for (let i = 0; i < bushCandidates.length; i++) {
      if (bushes.length >= GW.CONFIG.MAX_BUSHES) break;
      const c = bushCandidates[i];
      let tooClose = false;
      for (let j = 0; j < bushes.length; j++) {
        const dx = c.x - bushes[j].x;
        const dz = c.z - bushes[j].z;
        if (dx * dx + dz * dz < minBushDistSq) { tooClose = true; break; }
      }
      if (!tooClose) bushes.push(c);
    }

    return { trees: trees, bushes: bushes };
  }

  function loadCorsImage(url, timeoutMs, signal) {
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
        reject(new Error('Timeout cargando imagen ' + url));
      }, timeoutMs || 9000);

      if (signal) signal.addEventListener('abort', onAbort, { once: true });

      img.onload = function () {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(img);
      };
      img.onerror = function () {
        if (settled) return;
        settled = true;
        cleanup();
        reject(new Error('Error cargando imagen ' + url));
      };
      img.src = url;
    });
  }

  async function detectVegetationFromOrtofotoAsync(imageData, projection, buildings, hydrology) {
    if (!imageData) return { trees: [], bushes: [] };
    const gwWorker = GW.World && GW.World.GeoWorker;
    if (gwWorker && gwWorker.isAvailable()) {
      try {
        const res = await gwWorker.detectVegetationAsync(imageData, projection, buildings, hydrology);
        if (res && Array.isArray(res.trees) && Array.isArray(res.bushes)) {
          return { trees: res.trees, bushes: res.bushes };
        }
      } catch (e) {
        // Fallback síncrono
      }
    }
    return detectVegetationFromOrtofoto(imageData, projection, buildings, hydrology);
  }

  GW.Sources = GW.Sources || {};
  GW.Sources.IgnOrtofoto = {
    fetchIgnOrtofoto: fetchIgnOrtofoto,
    detectVegetationFromOrtofoto: detectVegetationFromOrtofoto,
    detectVegetationFromOrtofotoAsync: detectVegetationFromOrtofotoAsync,
    exportCanvasToBlob: exportCanvasToBlob,
    restoreOrtoFromBlob: restoreOrtoFromBlob
  };
})(window.GeoWorld = window.GeoWorld || {});
