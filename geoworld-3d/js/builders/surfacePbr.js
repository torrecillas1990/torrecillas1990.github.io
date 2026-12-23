// SINTETIZADOR PBR A PARTIR DE LA ORTOFOTO IGN PNOA Y TEXTURAS MICRO-DETALLE DEL ENTORNO
// - Extrae Normal Map (Sobel), Roughness Map (clasificación cromática) y Máscara de Agua
//   directamente de los píxeles de la fotografía aérea del IGN PNOA.
// - Genera texturas procedurales seamless (asfalto, acera/adoquín, micro-grano del suelo, corteza, follaje)
//   para eliminar el desenfoque de las fotos aéreas al caminar en primera persona.
(function (GW) {
  'use strict';

  let cachedSharedTextures = null;

  function hash2D(x, y) {
    const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
    return n - Math.floor(n);
  }

  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  /**
   * Genera Normal Map, Roughness Map y Water Mask directamente desde el canvas/ImageData del IGN PNOA.
   * Trabaja a 512x512 para ejecutarse en ~25-45 ms sin bloquear el navegador.
   */
  function buildPnoaPbrMaps(pnoaCanvas) {
    if (!pnoaCanvas) return { normalMap: null, roughnessMap: null, waterMaskMap: null, hasWater: false };

    const dim = 512;
    const work = makeCanvas(dim, dim);
    const wCtx = work.getContext('2d', { willReadFrequently: true });
    wCtx.drawImage(pnoaCanvas, 0, 0, dim, dim);

    let srcData;
    try {
      srcData = wCtx.getImageData(0, 0, dim, dim).data;
    } catch (err) {
      console.warn('[SurfacePbr] No se pudieron leer píxeles de PNOA para PBR:', err);
      return { normalMap: null, roughnessMap: null, waterMaskMap: null, hasWater: false };
    }

    const total = dim * dim;
    const lum = new Float32Array(total);
    const roughData = new Uint8ClampedArray(total * 4);
    const waterData = new Uint8ClampedArray(total * 4);
    let waterPixels = 0;

    // 1. Luminancia + Clasificación de rugosidad PBR + Detección de agua (mar, puertos, ríos, piscinas)
    for (let i = 0; i < total; i++) {
      const idx = i * 4;
      const r = srcData[idx];
      const g = srcData[idx + 1];
      const b = srcData[idx + 2];

      const y = (0.299 * r + 0.587 * g + 0.114 * b) / 255.0;
      lum[i] = y;

      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const sat = maxC > 0 ? (maxC - minC) / maxC : 0;

      // Detección de agua real (mar/puerto azul oscuro o piscinas turquesas)
      const isSeaOrRiver = (b > r + 14 && b > g + 2 && b > 52 && r < 115 && y < 0.62);
      const isPool = (b > r + 34 && g > r + 18 && b > 125 && r < 145);
      const isWater = isSeaOrRiver || isPool;

      // Detección de vegetación / tierra / asfalto / piedra
      const exg = 2 * g - r - b;
      const isVeg = !isWater && exg > 16 && g > r + 5 && g > b + 6;
      const isAsphalt = !isWater && !isVeg && sat < 0.16 && y > 0.14 && y < 0.48;
      const isTerracotta = !isWater && !isVeg && r > g + 18 && r > b + 28 && y > 0.25;

      let roughVal = 224; // 0.88 por defecto (hormigón/piedra urbana)
      if (isWater) {
        roughVal = 34;    // ~0.13 reflectante para agua
        waterPixels++;
        waterData[idx] = 255;
        waterData[idx + 1] = 255;
        waterData[idx + 2] = 255;
        waterData[idx + 3] = 255;
      } else {
        waterData[idx] = 0;
        waterData[idx + 1] = 0;
        waterData[idx + 2] = 0;
        waterData[idx + 3] = 255;

        if (isVeg) roughVal = 248;           // ~0.97 mate natural
        else if (isAsphalt) roughVal = 178;  // ~0.70 asfalto con ligero brillo rasante
        else if (isTerracotta) roughVal = 212; // ~0.83 teja cerámica
        else if (y > 0.68 && sat < 0.14) roughVal = 198; // ~0.78 acera/mármol claro
      }

      roughData[idx] = roughVal;
      roughData[idx + 1] = roughVal;
      roughData[idx + 2] = roughVal;
      roughData[idx + 3] = 255;
    }

    // 2. Normal Map con filtro Sobel 3x3 sobre la luminancia de la ortofoto (en agua se aplana a 0,0,1)
    const normData = new Uint8ClampedArray(total * 4);
    const strength = 2.4;

    for (let y = 0; y < dim; y++) {
      const ym = y > 0 ? y - 1 : 0;
      const yp = y < dim - 1 ? y + 1 : dim - 1;
      for (let x = 0; x < dim; x++) {
        const xm = x > 0 ? x - 1 : 0;
        const xp = x < dim - 1 ? x + 1 : dim - 1;
        const idx = (y * dim + x) * 4;

        if (waterData[idx] > 128) {
          normData[idx] = 128;
          normData[idx + 1] = 128;
          normData[idx + 2] = 255;
          normData[idx + 3] = 255;
          continue;
        }

        const tl = lum[ym * dim + xm];
        const t  = lum[ym * dim + x];
        const tr = lum[ym * dim + xp];
        const l  = lum[y * dim + xm];
        const r  = lum[y * dim + xp];
        const bl = lum[yp * dim + xm];
        const b  = lum[yp * dim + x];
        const br = lum[yp * dim + xp];

        const dX = (tr + 2.0 * r + br) - (tl + 2.0 * l + bl);
        const dY = (bl + 2.0 * b + br) - (tl + 2.0 * t + tr);

        let nx = -dX * strength;
        let ny = dY * strength; // flipY = true en CanvasTexture
        let nz = 1.0;
        const invLen = 1.0 / Math.sqrt(nx * nx + ny * ny + nz * nz);
        nx *= invLen;
        ny *= invLen;
        nz *= invLen;

        normData[idx]     = Math.round((nx * 0.5 + 0.5) * 255);
        normData[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
        normData[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
        normData[idx + 3] = 255;
      }
    }

    const normCanvas = makeCanvas(dim, dim);
    normCanvas.getContext('2d').putImageData(new ImageData(normData, dim, dim), 0, 0);
    const normalMap = new THREE.CanvasTexture(normCanvas);
    normalMap.anisotropy = 4;
    normalMap.userData = { rawOwned: true };
    normalMap.needsUpdate = true;

    const roughCanvas = makeCanvas(dim, dim);
    roughCanvas.getContext('2d').putImageData(new ImageData(roughData, dim, dim), 0, 0);
    const roughnessMap = new THREE.CanvasTexture(roughCanvas);
    roughnessMap.anisotropy = 4;
    roughnessMap.userData = { rawOwned: true };
    roughnessMap.needsUpdate = true;

    // Suavizado ligero en la máscara de agua para evitar bordes dentados
    const waterRaw = makeCanvas(dim, dim);
    waterRaw.getContext('2d').putImageData(new ImageData(waterData, dim, dim), 0, 0);
    const waterSmooth = makeCanvas(dim, dim);
    const wsCtx = waterSmooth.getContext('2d');
    wsCtx.filter = 'blur(1.2px)';
    wsCtx.drawImage(waterRaw, 0, 0);
    work.width = 0; work.height = 0;
    waterRaw.width = 0; waterRaw.height = 0;
    const waterMaskMap = new THREE.CanvasTexture(waterSmooth);
    waterMaskMap.userData = { rawOwned: true };
    waterMaskMap.needsUpdate = true;

    return {
      normalMap: normalMap,
      roughnessMap: roughnessMap,
      waterMaskMap: waterMaskMap,
      hasWater: waterPixels > 120
    };
  }

  /**
   * Genera y cachea las texturas procedurales sin costuras (seamless) para micro-detalle del terreno,
   * calzadas asfaltadas, calles peatonales adoquinadas y vegetación.
   */
  function getSharedEnvironmentTextures() {
    if (cachedSharedTextures) return cachedSharedTextures;

    // 1. Micro-detalle del suelo (grano mineral neutro centrado en gris 128 para overlay multiplicativo)
    const detailSize = 256;
    const detCanvas = makeCanvas(detailSize, detailSize);
    const detCtx = detCanvas.getContext('2d');
    const detImg = detCtx.createImageData(detailSize, detailSize);
    for (let y = 0; y < detailSize; y++) {
      for (let x = 0; x < detailSize; x++) {
        // Ruido multi-escala periódico (sin costuras en los bordes 0..255)
        const n1 = hash2D(x % detailSize, y % detailSize);
        const n2 = hash2D((x >> 1) % 128, (y >> 1) % 128);
        const n3 = hash2D((x >> 2) % 64, (y >> 2) % 64);
        const grain = (n1 * 0.52 + n2 * 0.30 + n3 * 0.18 - 0.5) * 54;
        // Sutiles juntas de pavimento cada 64px
        const seam = (x % 64 === 0 || y % 64 === 0) ? -10 : 0;
        const v = Math.max(70, Math.min(185, Math.round(128 + grain + seam)));
        const idx = (y * detailSize + x) * 4;
        detImg.data[idx] = v;
        detImg.data[idx + 1] = v;
        detImg.data[idx + 2] = v;
        detImg.data[idx + 3] = 255;
      }
    }
    detCtx.putImageData(detImg, 0, 0);
    const groundDetailMap = new THREE.CanvasTexture(detCanvas);
    groundDetailMap.wrapS = THREE.RepeatWrapping;
    groundDetailMap.wrapT = THREE.RepeatWrapping;
    groundDetailMap.anisotropy = 4;

    // 2. Asfalto PBR (con bordillos laterales y línea discontinua opcional)
    const asphaltMajor = buildAsphaltTextures(true);
    const asphaltMinor = buildAsphaltTextures(false);

    // 3. Adoquín / pavimento peatonal español PBR
    const cobble = buildCobbleTextures();

    // 4. Corteza para troncos de árboles y palmeras
    const barkMap = buildBarkTexture();

    // 5. Textura orgánica moteada de follaje
    const foliageMap = buildFoliageTexture();

    // 6. Biomas PBR del terreno: roca estratificada, arena con ondas de viento y pradera/tierra mediterránea
    const rockCliffMap = buildRockCliffTexture();
    const sandRippleMap = buildSandRippleTexture();
    const grassSoilMap = buildGrassSoilTexture();

    const markShared = function (t) { if (t) t.userData = { shared: true }; };
    markShared(groundDetailMap);
    markShared(asphaltMajor.map); markShared(asphaltMajor.bumpMap);
    markShared(asphaltMinor.map); markShared(asphaltMinor.bumpMap);
    markShared(cobble.map); markShared(cobble.bumpMap);
    markShared(barkMap); markShared(foliageMap);
    markShared(rockCliffMap); markShared(sandRippleMap); markShared(grassSoilMap);

    cachedSharedTextures = {
      groundDetailMap: groundDetailMap,
      asphaltMajor: asphaltMajor,
      asphaltMinor: asphaltMinor,
      cobble: cobble,
      barkMap: barkMap,
      foliageMap: foliageMap,
      rockCliffMap: rockCliffMap,
      sandRippleMap: sandRippleMap,
      grassSoilMap: grassSoilMap
    };
    return cachedSharedTextures;
  }

  function buildAsphaltTextures(withCenterLine) {
    const w = 256, h = 256;
    const diffC = makeCanvas(w, h);
    const bumpC = makeCanvas(w, h);
    const dCtx = diffC.getContext('2d');
    const bCtx = bumpC.getContext('2d');

    const dImg = dCtx.createImageData(w, h);
    const bImg = bCtx.createImageData(w, h);

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const u = x / (w - 1);
        const idx = (y * w + x) * 4;
        const g1 = hash2D(x, y);
        const g2 = hash2D(x >> 1, y >> 1);
        const noise = (g1 * 0.65 + g2 * 0.35 - 0.5) * 34;

        // Oscurecimiento sutil por rodadas de neumáticos en ambos carriles
        const trackDist = Math.min(Math.abs(u - 0.30), Math.abs(u - 0.70));
        const wear = trackDist < 0.11 ? -9 * (1 - trackDist / 0.11) : 0;

        // Bordillo / acera estrecha en extremos u < 0.065 o u > 0.935
        const isCurb = u < 0.065 || u > 0.935;
        let r, g, b, bump;

        if (isCurb) {
          const joint = (y % 32 < 2) ? -22 : 0;
          const base = 152 + noise * 0.55 + joint;
          r = base + 4;
          g = base + 2;
          b = base - 2;
          bump = 215 + joint;
        } else {
          const base = 66 + noise + wear;
          r = base;
          g = base + 2;
          b = base + 5;
          bump = 128 + noise * 2.2;

          // Línea blanca lateral continua en vías principales
          if (withCenterLine && ((u > 0.08 && u < 0.105) || (u > 0.895 && u < 0.92))) {
            r = 212 + noise * 0.4;
            g = 214 + noise * 0.4;
            b = 210 + noise * 0.4;
            bump = 148;
          }
          // Línea central discontinua
          if (withCenterLine && Math.abs(u - 0.5) < 0.018 && (y % 128) < 62) {
            r = 224 + noise * 0.35;
            g = 224 + noise * 0.35;
            b = 218 + noise * 0.35;
            bump = 152;
          }
        }

        dImg.data[idx] = Math.max(0, Math.min(255, r));
        dImg.data[idx + 1] = Math.max(0, Math.min(255, g));
        dImg.data[idx + 2] = Math.max(0, Math.min(255, b));
        dImg.data[idx + 3] = 255;

        const bv = Math.max(0, Math.min(255, bump));
        bImg.data[idx] = bv;
        bImg.data[idx + 1] = bv;
        bImg.data[idx + 2] = bv;
        bImg.data[idx + 3] = 255;
      }
    }

    dCtx.putImageData(dImg, 0, 0);
    bCtx.putImageData(bImg, 0, 0);

    const map = new THREE.CanvasTexture(diffC);
    map.encoding = THREE.sRGBEncoding;
    map.wrapS = THREE.ClampToEdgeWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.anisotropy = 8;

    const bumpMap = new THREE.CanvasTexture(bumpC);
    bumpMap.wrapS = THREE.ClampToEdgeWrapping;
    bumpMap.wrapT = THREE.RepeatWrapping;
    bumpMap.anisotropy = 4;

    return { map: map, bumpMap: bumpMap };
  }

  function buildCobbleTextures() {
    const w = 256, h = 256;
    const diffC = makeCanvas(w, h);
    const bumpC = makeCanvas(w, h);
    const dCtx = diffC.getContext('2d');
    const bCtx = bumpC.getContext('2d');

    dCtx.fillStyle = '#9b8d7a';
    dCtx.fillRect(0, 0, w, h);
    bCtx.fillStyle = '#555555';
    bCtx.fillRect(0, 0, w, h);

    const rows = 12;
    const cols = 8;
    const cellH = h / rows;
    const cellW = w / cols;

    for (let r = 0; r < rows; r++) {
      const offset = (r % 2) * (cellW * 0.5);
      for (let c = -1; c <= cols; c++) {
        const x = c * cellW + offset;
        const y = r * cellH;
        const rnd = hash2D(c + r * 17, r * 31);
        const shade = Math.round(162 + (rnd - 0.5) * 34);
        dCtx.fillStyle = 'rgb(' + (shade + 10) + ',' + (shade + 2) + ',' + (shade - 10) + ')';
        dCtx.fillRect(x + 2, y + 2, cellW - 4, cellH - 4);

        const bShade = Math.round(188 + (rnd - 0.5) * 35);
        bCtx.fillStyle = 'rgb(' + bShade + ',' + bShade + ',' + bShade + ')';
        bCtx.fillRect(x + 2, y + 2, cellW - 4, cellH - 4);
      }
    }

    const map = new THREE.CanvasTexture(diffC);
    map.encoding = THREE.sRGBEncoding;
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.anisotropy = 8;

    const bumpMap = new THREE.CanvasTexture(bumpC);
    bumpMap.wrapS = THREE.RepeatWrapping;
    bumpMap.wrapT = THREE.RepeatWrapping;
    bumpMap.anisotropy = 4;

    return { map: map, bumpMap: bumpMap };
  }

  function buildBarkTexture() {
    const w = 128, h = 128;
    const c = makeCanvas(w, h);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#5c4632';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 180; i++) {
      const x = hash2D(i, 1) * w;
      const y = hash2D(i, 2) * h;
      const rw = 2 + hash2D(i, 3) * 5;
      const rh = 14 + hash2D(i, 4) * 36;
      const dark = hash2D(i, 5) > 0.5;
      ctx.fillStyle = dark ? 'rgba(38,26,18,0.45)' : 'rgba(128,104,80,0.32)';
      ctx.fillRect(x, y, rw, rh);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }

  function buildFoliageTexture() {
    const w = 128, h = 128;
    const c = makeCanvas(w, h);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#c8d6bc';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 360; i++) {
      const x = hash2D(i, 11) * w;
      const y = hash2D(i, 17) * h;
      const rad = 2.5 + hash2D(i, 23) * 6.5;
      const bright = hash2D(i, 29);
      const v = Math.round(165 + bright * 85);
      ctx.fillStyle = 'rgba(' + Math.round(v * 0.88) + ',' + v + ',' + Math.round(v * 0.80) + ',0.55)';
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, Math.PI * 2);
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }


  function buildRockCliffTexture() {
    const w = 256, h = 256;
    const c = makeCanvas(w, h);
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(w, h);
    const d = img.data;

    for (let y = 0; y < h; y++) {
      const fy = (y / h) * Math.PI * 2;
      for (let x = 0; x < w; x++) {
        const fx = (x / w) * Math.PI * 2;
        const n1 = hash2D(x % w, y % h);
        const n2 = hash2D((x >> 1) % 128, (y >> 1) % 128);
        const n3 = hash2D((x >> 2) % 64, (y >> 2) % 64);

        // Estratos sedimentarios ondulados (caliza / arenisca / granito mediterráneo)
        const warp = Math.sin(fx * 2.0 + Math.cos(fy * 2.0)) * 0.65 + Math.cos(fx * 4.0 - fy) * 0.25;
        const strata = Math.sin(fy * 7.0 + warp * 2.2) * 0.5 + 0.5;
        const crack = Math.abs(Math.sin(fx * 3.0 + fy * 1.0 + n3 * 2.5));
        const crevice = crack < 0.08 ? -32 * (1.0 - crack / 0.08) : 0;

        const base = 114 + strata * 34 + (n1 * 0.35 + n2 * 0.40 + n3 * 0.25 - 0.5) * 44 + crevice;
        const idx = (y * w + x) * 4;
        d[idx]     = Math.max(38, Math.min(220, Math.round(base * 1.06)));
        d[idx + 1] = Math.max(36, Math.min(212, Math.round(base * 1.00)));
        d[idx + 2] = Math.max(34, Math.min(200, Math.round(base * 0.90)));
        d[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 8;
    return tex;
  }

  function buildSandRippleTexture() {
    const w = 256, h = 256;
    const c = makeCanvas(w, h);
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(w, h);
    const d = img.data;

    for (let y = 0; y < h; y++) {
      const fy = (y / h) * Math.PI * 2;
      for (let x = 0; x < w; x++) {
        const fx = (x / w) * Math.PI * 2;
        const grain = hash2D(x % w, y % h);
        const fine = hash2D((x >> 1) % 128, (y >> 1) % 128);
        // Ondas suaves de viento sobre la arena de playa
        const ripple = Math.sin(fy * 10.0 + Math.sin(fx * 2.0) * 1.4) * 9.5 +
                       Math.sin(fy * 20.0 - fx * 2.0) * 3.5;
        const sparkle = grain > 0.965 ? 24 : 0;
        const base = 198 + ripple + (grain * 0.55 + fine * 0.45 - 0.5) * 26 + sparkle;

        const idx = (y * w + x) * 4;
        d[idx]     = Math.max(120, Math.min(248, Math.round(base * 1.04)));
        d[idx + 1] = Math.max(110, Math.min(236, Math.round(base * 0.94)));
        d[idx + 2] = Math.max(85,  Math.min(205, Math.round(base * 0.76)));
        d[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 8;
    return tex;
  }

  function buildGrassSoilTexture() {
    const w = 256, h = 256;
    const c = makeCanvas(w, h);
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(w, h);
    const d = img.data;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const g1 = hash2D(x % w, y % h);
        const g2 = hash2D((x >> 1) % 128, (y >> 1) % 128);
        const g3 = hash2D((x >> 2) % 64, (y >> 2) % 64);
        const tuft = g1 * 0.45 + g2 * 0.35 + g3 * 0.20;
        const soilMix = g3 > 0.62 ? (g3 - 0.62) * 1.6 : 0;

        const r = (94 + tuft * 46) * (1 - soilMix) + (146 + tuft * 28) * soilMix;
        const g = (118 + tuft * 54) * (1 - soilMix) + (126 + tuft * 24) * soilMix;
        const b = (72 + tuft * 32) * (1 - soilMix) + (96 + tuft * 20) * soilMix;

        const idx = (y * w + x) * 4;
        d[idx]     = Math.max(40, Math.min(210, Math.round(r)));
        d[idx + 1] = Math.max(50, Math.min(215, Math.round(g)));
        d[idx + 2] = Math.max(32, Math.min(170, Math.round(b)));
        d[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 6;
    return tex;
  }

  function createPbrTexturesFromBuffers(dim, normData, roughData, waterData, hasWater) {
    const normCanvas = makeCanvas(dim, dim);
    normCanvas.getContext('2d').putImageData(new ImageData(normData, dim, dim), 0, 0);
    const normalMap = new THREE.CanvasTexture(normCanvas);
    normalMap.anisotropy = 4;
    normalMap.userData = { rawOwned: true };
    normalMap.needsUpdate = true;

    const roughCanvas = makeCanvas(dim, dim);
    roughCanvas.getContext('2d').putImageData(new ImageData(roughData, dim, dim), 0, 0);
    const roughnessMap = new THREE.CanvasTexture(roughCanvas);
    roughnessMap.anisotropy = 4;
    roughnessMap.userData = { rawOwned: true };
    roughnessMap.needsUpdate = true;

    const waterRaw = makeCanvas(dim, dim);
    waterRaw.getContext('2d').putImageData(new ImageData(waterData, dim, dim), 0, 0);
    const waterSmooth = makeCanvas(dim, dim);
    const wsCtx = waterSmooth.getContext('2d');
    wsCtx.filter = 'blur(1.2px)';
    wsCtx.drawImage(waterRaw, 0, 0);
    waterRaw.width = 0; waterRaw.height = 0;

    const waterMaskMap = new THREE.CanvasTexture(waterSmooth);
    waterMaskMap.userData = { rawOwned: true };
    waterMaskMap.needsUpdate = true;

    return {
      normalMap: normalMap,
      roughnessMap: roughnessMap,
      waterMaskMap: waterMaskMap,
      hasWater: Boolean(hasWater)
    };
  }

  /**
   * Versión asíncrona fuera del hilo principal (Web Worker) para 0 tirones al cargar sectores.
   */
  async function buildPnoaPbrMapsAsync(pnoaCanvas, preReadImageData) {
    if (!pnoaCanvas) return { normalMap: null, roughnessMap: null, waterMaskMap: null, hasWater: false };
    const gwWorker = GW.World && GW.World.GeoWorker;
    if (!gwWorker || !gwWorker.isAvailable()) {
      return buildPnoaPbrMaps(pnoaCanvas);
    }
    const dim = 512;
    let rgba = preReadImageData && preReadImageData.width === dim && preReadImageData.height === dim
      ? preReadImageData.data
      : null;

    if (!rgba) {
      const work = makeCanvas(dim, dim);
      const wCtx = work.getContext('2d', { willReadFrequently: true });
      wCtx.drawImage(pnoaCanvas, 0, 0, dim, dim);
      try {
        rgba = wCtx.getImageData(0, 0, dim, dim).data;
      } catch (e) {
        work.width = 0; work.height = 0;
        return { normalMap: null, roughnessMap: null, waterMaskMap: null, hasWater: false };
      }
      work.width = 0; work.height = 0;
    }

    try {
      const res = await gwWorker.computePnoaPbrAsync(rgba, dim);
      if (res && res.normBuffer && res.roughBuffer && res.waterBuffer) {
        return createPbrTexturesFromBuffers(
          dim,
          new Uint8ClampedArray(res.normBuffer),
          new Uint8ClampedArray(res.roughBuffer),
          new Uint8ClampedArray(res.waterBuffer),
          res.hasWater
        );
      }
    } catch (e) {
      // Fallback síncrono
    }
    return buildPnoaPbrMaps(pnoaCanvas);
  }

  GW.Builders = GW.Builders || {};
  GW.Builders.SurfacePbr = {
    buildPnoaPbrMaps: buildPnoaPbrMaps,
    buildPnoaPbrMapsAsync: buildPnoaPbrMapsAsync,
    getSharedEnvironmentTextures: getSharedEnvironmentTextures
  };
})(window.GeoWorld = window.GeoWorld || {});
