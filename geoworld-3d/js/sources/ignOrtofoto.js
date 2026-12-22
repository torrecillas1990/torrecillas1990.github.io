// FUENTE 3: Ortofoto aérea IGN PNOA (CORS directo) + Detección de vegetación por Excess Green
(function (GW) {
  'use strict';

  async function fetchIgnOrtofoto(projection) {
    const b = projection.bounds;
    const size = GW.CONFIG.PNOA_TEXTURE_SIZE;
    const params =
      'SERVICE=WMS&VERSION=1.1.1&REQUEST=GetMap&LAYERS=OI.OrthoimageCoverage' +
      '&STYLES=&FORMAT=image/jpeg&SRS=EPSG:4326' +
      '&BBOX=' + b.minLon.toFixed(7) + ',' + b.minLat.toFixed(7) + ',' + b.maxLon.toFixed(7) + ',' + b.maxLat.toFixed(7) +
      '&WIDTH=' + size + '&HEIGHT=' + size;

    const url = GW.CONFIG.IGN_PNOA_WMS_URL + '?' + params;

    let img = null;
    let sourceName = 'IGN PNOA WMS';
    try {
      img = await loadCorsImage(url);
    } catch (err) {
      console.warn('[IGN PNOA] Error cargando ortofoto directa:', err);
      sourceName = 'Base sintética (sin IGN)';
    }

    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });

    if (img) {
      ctx.drawImage(img, 0, 0, size, size);
    } else {
      ctx.fillStyle = '#8b8a7d';
      ctx.fillRect(0, 0, size, size);
    }

    let imageData = null;
    try {
      if (img) imageData = ctx.getImageData(0, 0, size, size);
    } catch (e) {
      console.warn('[IGN PNOA] Canvas tainted, omitiendo análisis de vegetación:', e);
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.encoding = THREE.sRGBEncoding;
    texture.anisotropy = 8;
    texture.needsUpdate = true;

    return { texture: texture, imageData: imageData, canvas: canvas, size: size, sourceName: sourceName };
  }

  function detectVegetationFromOrtofoto(imageData, projection, buildings) {
    if (!imageData) return [];

    const width = imageData.width;
    const height = imageData.height;
    const data = imageData.data;
    const b = projection.bounds;
    const stepPx = 10;
    const candidates = [];

    const bBoxes = (buildings || []).map(function (bld) {
      const box = GW.Geo.computeBBoxXZ(bld.outerRing);
      return { minX: box.minX, maxX: box.maxX, minZ: box.minZ, maxZ: box.maxZ, ring: bld.outerRing };
    });

    for (let py = stepPx; py < height - stepPx; py += stepPx) {
      for (let px = stepPx; px < width - stepPx; px += stepPx) {
        let rSum = 0, gSum = 0, bSum = 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const idx = ((py + dy) * width + (px + dx)) * 4;
            rSum += data[idx];
            gSum += data[idx + 1];
            bSum += data[idx + 2];
          }
        }
        const r = rSum / 9;
        const g = gSum / 9;
        const bl = bSum / 9;

        const exg = 2 * g - r - bl;
        const isGreen = exg > 22 && g > r + 7 && g > bl + 10 && g > 38 && g < 210 && bl < 140;
        if (!isGreen) continue;

        const u = px / (width - 1);
        const vTopDown = py / (height - 1);
        const x = b.minX + u * b.sizeMeters;
        const z = b.minZ + vTopDown * b.sizeMeters;

        let insideBuilding = false;
        for (let i = 0; i < bBoxes.length; i++) {
          const bb = bBoxes[i];
          if (x >= bb.minX && x <= bb.maxX && z >= bb.minZ && z <= bb.maxZ) {
            if (GW.Geo.pointInPolygonXZ(x, z, bb.ring)) {
              insideBuilding = true;
              break;
            }
          }
        }
        if (insideBuilding) continue;

        candidates.push({
          x: x,
          z: z,
          greenScore: exg,
          radius: 1.8 + Math.min(2.4, (exg - 22) * 0.04),
          height: 4.0 + Math.min(6.0, (exg - 22) * 0.11)
        });
      }
    }

    candidates.sort(function (a, b) { return b.greenScore - a.greenScore; });
    const trees = [];
    const minDistSq = 5.5 * 5.5;

    for (let i = 0; i < candidates.length; i++) {
      if (trees.length >= GW.CONFIG.MAX_TREES) break;
      const c = candidates[i];
      let tooClose = false;
      for (let j = 0; j < trees.length; j++) {
        const dx = c.x - trees[j].x;
        const dz = c.z - trees[j].z;
        if (dx * dx + dz * dz < minDistSq) {
          tooClose = true;
          break;
        }
      }
      if (!tooClose) trees.push(c);
    }

    return trees;
  }

  function loadCorsImage(url) {
    return new Promise(function (resolve, reject) {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = function () { resolve(img); };
      img.onerror = function () { reject(new Error('Error cargando imagen ' + url)); };
      img.src = url;
    });
  }

  GW.Sources = GW.Sources || {};
  GW.Sources.IgnOrtofoto = {
    fetchIgnOrtofoto: fetchIgnOrtofoto,
    detectVegetationFromOrtofoto: detectVegetationFromOrtofoto
  };
})(window.GeoWorld = window.GeoWorld || {});
