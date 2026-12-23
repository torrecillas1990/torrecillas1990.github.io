// MOTOR DE WEB WORKER INLINE (Blob URL, 100% compatible con file:// y sin servidor)
// Descarga al hilo secundario los cálculos pesados por píxel al cargar cada sector:
//  1) Síntesis PBR de la ortofoto (Normal Map Sobel 3x3, Roughness Map y Water Mask en 512x512).
//  2) Detección de vegetación (árboles, palmeras y arbustos) sobre píxeles PNOA/ESRI.
// Si el entorno restringe Web Workers, degrada automáticamente al hilo principal sin errores.
(function (GW) {
  'use strict';

  let worker = null;
  let workerUnavailable = false;
  let jobSeq = 1;
  const pendingJobs = new Map();

  const WORKER_SOURCE = [
    "'use strict';",
    "function pointInPoly(x, z, ring) {",
    "  var inside = false;",
    "  for (var i = 0, j = ring.length - 1; i < ring.length; j = i++) {",
    "    var xi = ring[i].x, zi = ring[i].z;",
    "    var xj = ring[j].x, zj = ring[j].z;",
    "    var intersect = ((zi > z) !== (zj > z)) && (x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-12) + xi);",
    "    if (intersect) inside = !inside;",
    "  }",
    "  return inside;",
    "}",
    "function handlePnoaPbr(msg) {",
    "  var dim = msg.dim;",
    "  var srcData = new Uint8ClampedArray(msg.srcBuffer);",
    "  var total = dim * dim;",
    "  var lum = new Float32Array(total);",
    "  var roughData = new Uint8ClampedArray(total * 4);",
    "  var waterData = new Uint8ClampedArray(total * 4);",
    "  var waterPixels = 0;",
    "  for (var i = 0; i < total; i++) {",
    "    var idx = i * 4;",
    "    var r = srcData[idx], g = srcData[idx + 1], b = srcData[idx + 2];",
    "    var y = (0.299 * r + 0.587 * g + 0.114 * b) / 255.0;",
    "    lum[i] = y;",
    "    var maxC = r > g ? (r > b ? r : b) : (g > b ? g : b);",
    "    var minC = r < g ? (r < b ? r : b) : (g < b ? g : b);",
    "    var sat = maxC > 0 ? (maxC - minC) / maxC : 0;",
    "    var isSeaOrRiver = (b > r + 14 && b > g + 2 && b > 52 && r < 115 && y < 0.62);",
    "    var isPool = (b > r + 34 && g > r + 18 && b > 125 && r < 145);",
    "    var isWater = isSeaOrRiver || isPool;",
    "    var exg = 2 * g - r - b;",
    "    var isVeg = !isWater && exg > 16 && g > r + 5 && g > b + 6;",
    "    var isAsphalt = !isWater && !isVeg && sat < 0.16 && y > 0.14 && y < 0.48;",
    "    var isTerracotta = !isWater && !isVeg && r > g + 18 && r > b + 28 && y > 0.25;",
    "    var roughVal = 224;",
    "    if (isWater) {",
    "      roughVal = 34; waterPixels++;",
    "      waterData[idx] = 255; waterData[idx + 1] = 255; waterData[idx + 2] = 255; waterData[idx + 3] = 255;",
    "    } else {",
    "      waterData[idx] = 0; waterData[idx + 1] = 0; waterData[idx + 2] = 0; waterData[idx + 3] = 255;",
    "      if (isVeg) roughVal = 248;",
    "      else if (isAsphalt) roughVal = 178;",
    "      else if (isTerracotta) roughVal = 212;",
    "      else if (y > 0.68 && sat < 0.14) roughVal = 198;",
    "    }",
    "    roughData[idx] = roughVal; roughData[idx + 1] = roughVal; roughData[idx + 2] = roughVal; roughData[idx + 3] = 255;",
    "  }",
    "  var normData = new Uint8ClampedArray(total * 4);",
    "  var strength = 2.4;",
    "  for (var py = 0; py < dim; py++) {",
    "    var ym = py > 0 ? py - 1 : 0;",
    "    var yp = py < dim - 1 ? py + 1 : dim - 1;",
    "    for (var px = 0; px < dim; px++) {",
    "      var xm = px > 0 ? px - 1 : 0;",
    "      var xp = px < dim - 1 ? px + 1 : dim - 1;",
    "      var pIdx = (py * dim + px) * 4;",
    "      if (waterData[pIdx] > 128) {",
    "        normData[pIdx] = 128; normData[pIdx + 1] = 128; normData[pIdx + 2] = 255; normData[pIdx + 3] = 255;",
    "        continue;",
    "      }",
    "      var tl = lum[ym * dim + xm], t = lum[ym * dim + px], tr = lum[ym * dim + xp];",
    "      var l = lum[py * dim + xm], rr = lum[py * dim + xp];",
    "      var bl = lum[yp * dim + xm], bb = lum[yp * dim + px], br = lum[yp * dim + xp];",
    "      var dX = (tr + 2.0 * rr + br) - (tl + 2.0 * l + bl);",
    "      var dY = (bl + 2.0 * bb + br) - (tl + 2.0 * t + tr);",
    "      var nx = -dX * strength, ny = dY * strength, nz = 1.0;",
    "      var invLen = 1.0 / Math.sqrt(nx * nx + ny * ny + nz * nz);",
    "      normData[pIdx] = Math.round((nx * invLen * 0.5 + 0.5) * 255);",
    "      normData[pIdx + 1] = Math.round((ny * invLen * 0.5 + 0.5) * 255);",
    "      normData[pIdx + 2] = Math.round((nz * invLen * 0.5 + 0.5) * 255);",
    "      normData[pIdx + 3] = 255;",
    "    }",
    "  }",
    "  self.postMessage({",
    "    id: msg.id, ok: true,",
    "    normBuffer: normData.buffer,",
    "    roughBuffer: roughData.buffer,",
    "    waterBuffer: waterData.buffer,",
    "    hasWater: waterPixels > 120",
    "  }, [normData.buffer, roughData.buffer, waterData.buffer]);",
    "}",
    "function handleDetectVeg(msg) {",
    "  var width = msg.width, height = msg.height;",
    "  var data = new Uint8ClampedArray(msg.imgBuffer);",
    "  var b = msg.bounds;",
    "  var originLat = msg.originLat;",
    "  var maxTrees = msg.maxTrees || 260;",
    "  var maxBushes = msg.maxBushes || 200;",
    "  var bBoxes = msg.bBoxes || [];",
    "  var hGrid = msg.hydroTypeBuffer ? new Uint8Array(msg.hydroTypeBuffer) : null;",
    "  var hN = msg.hydroGridSize || 0;",
    "  var stepPx = 5;",
    "  var treeCandidates = [];",
    "  var bushCandidates = [];",
    "  function isInsideBld(x, z) {",
    "    for (var i = 0; i < bBoxes.length; i++) {",
    "      var bb = bBoxes[i];",
    "      if (x >= bb.minX && x <= bb.maxX && z >= bb.minZ && z <= bb.maxZ) {",
    "        if (pointInPoly(x, z, bb.ring)) return true;",
    "      }",
    "    }",
    "    return false;",
    "  }",
    "  function isWaterXZ(x, z) {",
    "    if (!hGrid || hN <= 1) return false;",
    "    var u = (x - b.minX) / b.sizeMeters;",
    "    var v = (z - b.minZ) / b.sizeMeters;",
    "    if (u < 0 || u > 1 || v < 0 || v > 1) return false;",
    "    var c = Math.min(hN - 1, Math.max(0, Math.round(u * (hN - 1))));",
    "    var r = Math.min(hN - 1, Math.max(0, Math.round(v * (hN - 1))));",
    "    var t = hGrid[r * hN + c];",
    "    return t === 1 || t === 2 || t === 3 || t === 5;",
    "  }",
    "  for (var py = stepPx; py < height - stepPx; py += stepPx) {",
    "    for (var px = stepPx; px < width - stepPx; px += stepPx) {",
    "      var rSum = 0, gSum = 0, bSum = 0, greenCount = 0;",
    "      for (var dy = -1; dy <= 1; dy++) {",
    "        for (var dx = -1; dx <= 1; dx++) {",
    "          var idx = ((py + dy) * width + (px + dx)) * 4;",
    "          var pr = data[idx], pg = data[idx + 1], pb = data[idx + 2];",
    "          rSum += pr; gSum += pg; bSum += pb;",
    "          if ((2 * pg - pr - pb) > 16 && pg > pr + 4 && pg > pb + 6) greenCount++;",
    "        }",
    "      }",
    "      var r = rSum / 9, g = gSum / 9, bl = bSum / 9;",
    "      var exg = 2 * g - r - bl;",
    "      if (!(exg > 18 && g > r + 6 && g > bl + 8 && g > 34 && g < 215 && bl < 145)) continue;",
    "      var x = b.minX + (px / (width - 1)) * b.sizeMeters;",
    "      var z = b.minZ + (py / (height - 1)) * b.sizeMeters;",
    "      if (isInsideBld(x, z) || isWaterXZ(x, z)) continue;",
    "      var tintR = Math.min(255, Math.max(30, Math.round(r * 1.05)));",
    "      var tintG = Math.min(255, Math.max(58, Math.round(g * 1.12)));",
    "      var tintB = Math.min(255, Math.max(25, Math.round(bl * 0.95)));",
    "      if (greenCount >= 5 && exg > 21) {",
    "        var hash = Math.abs(Math.sin(px * 12.9898 + py * 78.233) * 43758.5453) % 1;",
    "        var palmAffinity = originLat < 40.3 ? 0.24 : 0.05;",
    "        var isPalm = (greenCount <= 7 && g > 78 && hash < palmAffinity) || (g > 102 && hash < palmAffinity * 1.35);",
    "        treeCandidates.push({",
    "          x: x, z: z, type: isPalm ? 'palm' : 'broadleaf', greenScore: exg,",
    "          radius: isPalm ? (2.2 + Math.min(1.5, (exg - 20) * 0.03)) : (2.1 + Math.min(2.6, (exg - 20) * 0.045)),",
    "          height: isPalm ? (6.8 + hash * 4.2) : (4.8 + Math.min(6.8, (exg - 20) * 0.12)),",
    "          color: { r: tintR / 255, g: tintG / 255, b: tintB / 255 }",
    "        });",
    "      } else {",
    "        bushCandidates.push({",
    "          x: x, z: z, greenScore: exg,",
    "          radius: 0.9 + Math.min(1.1, (exg - 16) * 0.03),",
    "          height: 0.75 + Math.min(0.9, (exg - 16) * 0.025),",
    "          color: { r: tintR / 255, g: tintG / 255, b: tintB / 255 }",
    "        });",
    "      }",
    "    }",
    "  }",
    "  treeCandidates.sort(function (a, c2) { return c2.greenScore - a.greenScore; });",
    "  var trees = [], minTreeSq = 5.2 * 5.2;",
    "  for (var ti = 0; ti < treeCandidates.length && trees.length < maxTrees; ti++) {",
    "    var tc = treeCandidates[ti], okT = true;",
    "    for (var tj = 0; tj < trees.length; tj++) {",
    "      var dxT = tc.x - trees[tj].x, dzT = tc.z - trees[tj].z;",
    "      if (dxT * dxT + dzT * dzT < minTreeSq) { okT = false; break; }",
    "    }",
    "    if (okT) trees.push(tc);",
    "  }",
    "  bushCandidates.sort(function (a, c2) { return c2.greenScore - a.greenScore; });",
    "  var bushes = [], minBushSq = 3.1 * 3.1;",
    "  for (var bi = 0; bi < bushCandidates.length && bushes.length < maxBushes; bi++) {",
    "    var bc = bushCandidates[bi], okB = true;",
    "    for (var bj = 0; bj < bushes.length; bj++) {",
    "      var dxB = bc.x - bushes[bj].x, dzB = bc.z - bushes[bj].z;",
    "      if (dxB * dxB + dzB * dzB < minBushSq) { okB = false; break; }",
    "    }",
    "    if (okB) bushes.push(bc);",
    "  }",
    "  self.postMessage({ id: msg.id, ok: true, trees: trees, bushes: bushes });",
    "}",
    "self.onmessage = function (ev) {",
    "  var msg = ev.data || {};",
    "  try {",
    "    if (msg.cmd === 'pnoaPbr') handlePnoaPbr(msg);",
    "    else if (msg.cmd === 'detectVeg') handleDetectVeg(msg);",
    "    else self.postMessage({ id: msg.id, ok: false, error: 'Unknown cmd' });",
    "  } catch (err) {",
    "    self.postMessage({ id: msg.id, ok: false, error: err && err.message ? err.message : String(err) });",
    "  }",
    "};"
  ].join('\n');

  function ensureWorker() {
    if (workerUnavailable) return null;
    if (worker) return worker;
    if (typeof Worker === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined') {
      workerUnavailable = true;
      return null;
    }
    try {
      const blob = new Blob([WORKER_SOURCE], { type: 'application/javascript' });
      const blobUrl = URL.createObjectURL(blob);
      worker = new Worker(blobUrl);
      URL.revokeObjectURL(blobUrl);
      worker.onmessage = function (ev) {
        const data = ev.data || {};
        const job = pendingJobs.get(data.id);
        if (!job) return;
        pendingJobs.delete(data.id);
        if (data.ok) job.resolve(data);
        else job.reject(new Error(data.error || 'Worker error'));
      };
      worker.onerror = function () {
        workerUnavailable = true;
        pendingJobs.forEach(function (job) { job.reject(new Error('Worker crashed')); });
        pendingJobs.clear();
        try { worker.terminate(); } catch (e) { /* noop */ }
        worker = null;
      };
      return worker;
    } catch (e) {
      workerUnavailable = true;
      return null;
    }
  }

  function runJob(payload, transferables) {
    const w = ensureWorker();
    if (!w) return Promise.resolve(null);
    return new Promise(function (resolve, reject) {
      const id = jobSeq++;
      payload.id = id;
      pendingJobs.set(id, { resolve: resolve, reject: reject });
      try {
        w.postMessage(payload, transferables || []);
      } catch (e) {
        pendingJobs.delete(id);
        resolve(null);
      }
    });
  }

  function isAvailable() {
    return !workerUnavailable && ensureWorker() !== null;
  }

  async function computePnoaPbrAsync(rgbaUint8, dim) {
    if (!rgbaUint8 || !dim) return null;
    const copy = new Uint8ClampedArray(rgbaUint8);
    return runJob({ cmd: 'pnoaPbr', dim: dim, srcBuffer: copy.buffer }, [copy.buffer]);
  }

  async function detectVegetationAsync(imageData, projection, buildings, hydrology) {
    if (!imageData || !projection) return null;
    const bBoxes = (buildings || []).map(function (bld) {
      const box = GW.Geo.computeBBoxXZ(bld.outerRing);
      return { minX: box.minX, maxX: box.maxX, minZ: box.minZ, maxZ: box.maxZ, ring: bld.outerRing };
    });
    const imgCopy = new Uint8ClampedArray(imageData.data);
    const transfers = [imgCopy.buffer];
    let hydroTypeBuffer = null;
    let hydroGridSize = 0;
    if (hydrology && hydrology.typeGrid) {
      const hCopy = new Uint8Array(hydrology.typeGrid);
      hydroTypeBuffer = hCopy.buffer;
      hydroGridSize = hydrology.gridSize || 128;
      transfers.push(hCopy.buffer);
    }
    return runJob({
      cmd: 'detectVeg',
      width: imageData.width,
      height: imageData.height,
      imgBuffer: imgCopy.buffer,
      bounds: projection.bounds,
      originLat: projection.originLat,
      maxTrees: (GW.CONFIG && GW.CONFIG.MAX_TREES) || 260,
      maxBushes: (GW.CONFIG && GW.CONFIG.MAX_BUSHES) || 200,
      bBoxes: bBoxes,
      hydroTypeBuffer: hydroTypeBuffer,
      hydroGridSize: hydroGridSize
    }, transfers);
  }

  GW.World = GW.World || {};
  GW.World.GeoWorker = {
    isAvailable: isAvailable,
    computePnoaPbrAsync: computePnoaPbrAsync,
    detectVegetationAsync: detectVegetationAsync
  };
})(window.GeoWorld = window.GeoWorld || {});
