// MÓDULO DE CORRECCIÓN DE PERSPECTIVA TRAPEZOIDAL (Homografía Proyectiva 2D en Canvas)
// - Rectifica fotos tomadas desde abajo o en ángulo en calles estrechas mediante 4 esquinas (TL, TR, BR, BL).
// - Solución analítica exacta de homografía (cuadrado unitario -> cuadrilátero fuente) + interpolación bilineal.
// - No destructivo: conserva siempre la imagen original y guarda las 4 esquinas normalizadas [0..1] en localStorage.
(function (GW) {
  'use strict';

  // Caché ligera de píxeles fuente (WeakMap sobre HTMLImageElement) para edición interactiva fluida a 60fps
  const sourcePixelCache = new WeakMap();
  const MAX_SOURCE_CACHE_DIM = 1024;

  function createDefaultQuad() {
    return [
      { x: 0, y: 0 }, // 0: Superior Izquierda (TL)
      { x: 1, y: 0 }, // 1: Superior Derecha (TR)
      { x: 1, y: 1 }, // 2: Inferior Derecha (BR)
      { x: 0, y: 1 }  // 3: Inferior Izquierda (BL)
    ];
  }

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function cloneQuad(quad) {
    return normalizeQuad(quad).map(function (p) { return { x: p.x, y: p.y }; });
  }

  function normalizeQuad(quad) {
    if (!Array.isArray(quad) || quad.length !== 4) return createDefaultQuad();
    const out = [];
    for (let i = 0; i < 4; i++) {
      const p = quad[i];
      if (!p || !Number.isFinite(Number(p.x)) || !Number.isFinite(Number(p.y))) {
        return createDefaultQuad();
      }
      out.push({
        x: clamp(Number(p.x), 0, 1),
        y: clamp(Number(p.y), 0, 1)
      });
    }
    return isConvexQuad(out) ? out : createDefaultQuad();
  }

  function isQuadActive(quad) {
    if (!Array.isArray(quad) || quad.length !== 4) return false;
    const def = createDefaultQuad();
    for (let i = 0; i < 4; i++) {
      if (Math.abs(quad[i].x - def[i].x) > 0.002 || Math.abs(quad[i].y - def[i].y) > 0.002) {
        return true;
      }
    }
    return false;
  }

  /**
   * Comprueba que las 4 esquinas forman un cuadrilátero estrictamente convexo en sentido horario (canvas Y abajo).
   */
  function isConvexQuad(q) {
    if (!Array.isArray(q) || q.length !== 4) return false;
    for (let i = 0; i < 4; i++) {
      const a = q[i];
      const b = q[(i + 1) % 4];
      const c = q[(i + 2) % 4];
      const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
      if (cross <= 1e-4) return false;
    }
    return true;
  }

  /**
   * Genera un cuadrilátero simétrico a partir de deslizadores rápidos de trapecio vertical y horizontal.
   * - vKeystone > 0: cámara mirando hacia arriba (parte superior más estrecha en la foto).
   * - hKeystone > 0: cámara desplazada a la izquierda (borde derecho más pequeño en la foto).
   */
  function quadFromKeystone(vKeystone, hKeystone) {
    const vk = clamp(Number(vKeystone) || 0, -0.38, 0.38);
    const hk = clamp(Number(hKeystone) || 0, -0.38, 0.38);

    const topInset = vk > 0 ? vk : 0;
    const botInset = vk < 0 ? -vk : 0;
    const rightInset = hk > 0 ? hk : 0;
    const leftInset = hk < 0 ? -hk : 0;

    return normalizeQuad([
      { x: topInset, y: leftInset },
      { x: 1 - topInset, y: rightInset },
      { x: 1 - botInset, y: 1 - rightInset },
      { x: botInset, y: 1 - leftInset }
    ]);
  }

  /**
   * Homografía analítica exacta que mapea el cuadrado unitario (u, v) in [0, 1]^2
   * al cuadrilátero destino (x0,y0)->(x1,y1)->(x2,y2)->(x3,y3) (Heckbert 1989).
   * Devuelve matriz 3x3 normalizada [h0..h7] con h8 = 1:
   *   x = (h0*u + h1*v + h2) / (h6*u + h7*v + 1)
   *   y = (h3*u + h4*v + h5) / (h6*u + h7*v + 1)
   */
  function solveUnitSquareToQuad(x0, y0, x1, y1, x2, y2, x3, y3) {
    const dx1 = x1 - x2;
    const dx2 = x3 - x2;
    const sx = x0 - x1 + x2 - x3;
    const dy1 = y1 - y2;
    const dy2 = y3 - y2;
    const sy = y0 - y1 + y2 - y3;

    if (Math.abs(sx) < 1e-9 && Math.abs(sy) < 1e-9) {
      // Caso afín (paralelogramo)
      return [
        x1 - x0, x3 - x0, x0,
        y1 - y0, y3 - y0, y0,
        0, 0
      ];
    }

    const det = dx1 * dy2 - dx2 * dy1;
    if (Math.abs(det) < 1e-12) {
      return [x1 - x0, x3 - x0, x0, y1 - y0, y3 - y0, y0, 0, 0];
    }

    const h6 = (sx * dy2 - dx2 * sy) / det;
    const h7 = (dx1 * sy - sx * dy1) / det;
    const h0 = x1 - x0 + h6 * x1;
    const h1 = x3 - x0 + h7 * x3;
    const h2 = x0;
    const h3 = y1 - y0 + h6 * y1;
    const h4 = y3 - y0 + h7 * y3;
    const h5 = y0;

    return [h0, h1, h2, h3, h4, h5, h6, h7];
  }

  function applyHomography(H, u, v) {
    const denom = H[6] * u + H[7] * v + 1.0;
    return {
      x: (H[0] * u + H[1] * v + H[2]) / denom,
      y: (H[3] * u + H[4] * v + H[5]) / denom
    };
  }

  function getCachedSourcePixels(img) {
    if (!img || !img.width || !img.height) return null;
    if (sourcePixelCache.has(img)) return sourcePixelCache.get(img);

    const scale = Math.min(1, MAX_SOURCE_CACHE_DIM / Math.max(img.width, img.height));
    const sw = Math.max(2, Math.round(img.width * scale));
    const sh = Math.max(2, Math.round(img.height * scale));

    const c = document.createElement('canvas');
    c.width = sw;
    c.height = sh;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, sw, sh);

    try {
      const imgData = ctx.getImageData(0, 0, sw, sh);
      const entry = { width: sw, height: sh, data: imgData.data };
      sourcePixelCache.set(img, entry);
      return entry;
    } catch (err) {
      console.warn('[FacadePerspective] Imagen bloqueada por CORS para lectura de píxeles:', err);
      return null;
    }
  }

  /**
   * Rectifica la imagen fuente según las 4 esquinas normalizadas usando homografía inversa
   * con muestreo bilineal. Devuelve un HTMLCanvasElement listo para THREE.Texture.
   */
  function rectifyImageToCanvas(sourceImg, rawQuad, options) {
    const quad = normalizeQuad(rawQuad);
    const opts = options || {};
    const maxDim = opts.maxDim || 640;
    const wallAspect = opts.wallAspect || null;

    const src = getCachedSourcePixels(sourceImg);
    if (!src) return null;

    const sw = src.width;
    const sh = src.height;
    const sData = src.data;

    // Coordenadas de las 4 esquinas en píxeles de la imagen fuente cacheada
    const x0 = quad[0].x * (sw - 1), y0 = quad[0].y * (sh - 1);
    const x1 = quad[1].x * (sw - 1), y1 = quad[1].y * (sh - 1);
    const x2 = quad[2].x * (sw - 1), y2 = quad[2].y * (sh - 1);
    const x3 = quad[3].x * (sw - 1), y3 = quad[3].y * (sh - 1);

    // Determinar resolución óptima de salida respetando proporción real
    let targetAspect = wallAspect;
    if (!targetAspect || !Number.isFinite(targetAspect) || targetAspect <= 0.1) {
      const avgW = (Math.hypot(x1 - x0, y1 - y0) + Math.hypot(x2 - x3, y2 - y3)) * 0.5;
      const avgH = (Math.hypot(x3 - x0, y3 - y0) + Math.hypot(x2 - x1, y2 - y1)) * 0.5;
      targetAspect = Math.max(0.25, Math.min(4.0, avgW / Math.max(1, avgH)));
    } else {
      targetAspect = Math.max(0.25, Math.min(4.0, targetAspect));
    }

    let outW, outH;
    if (targetAspect >= 1) {
      outW = maxDim;
      outH = Math.max(64, Math.round(maxDim / targetAspect));
    } else {
      outH = maxDim;
      outW = Math.max(64, Math.round(maxDim * targetAspect));
    }

    const H = solveUnitSquareToQuad(x0, y0, x1, y1, x2, y2, x3, y3);
    const h0 = H[0], h1 = H[1], h2 = H[2];
    const h3 = H[3], h4 = H[4], h5 = H[5];
    const h6 = H[6], h7 = H[7];

    const outCanvas = document.createElement('canvas');
    outCanvas.width = outW;
    outCanvas.height = outH;
    const outCtx = outCanvas.getContext('2d');
    const outImgData = outCtx.createImageData(outW, outH);
    const dData = outImgData.data;

    const invW = outW > 1 ? 1 / (outW - 1) : 0;
    const invH = outH > 1 ? 1 / (outH - 1) : 0;
    const maxSx = sw - 1;
    const maxSy = sh - 1;

    for (let py = 0; py < outH; py++) {
      const v = py * invH;
      const rowNumX = h1 * v + h2;
      const rowNumY = h4 * v + h5;
      const rowDen = h7 * v + 1.0;
      const rowOffset = py * outW * 4;

      for (let px = 0; px < outW; px++) {
        const u = px * invW;
        const invDen = 1.0 / (h6 * u + rowDen);
        const sx = (h0 * u + rowNumX) * invDen;
        const sy = (h3 * u + rowNumY) * invDen;

        const cx = sx < 0 ? 0 : (sx > maxSx ? maxSx : sx);
        const cy = sy < 0 ? 0 : (sy > maxSy ? maxSy : sy);

        const x0i = cx | 0;
        const y0i = cy | 0;
        const x1i = x0i < maxSx ? x0i + 1 : maxSx;
        const y1i = y0i < maxSy ? y0i + 1 : maxSy;

        const fx = cx - x0i;
        const fy = cy - y0i;
        const ifx = 1.0 - fx;
        const ify = 1.0 - fy;

        const w00 = ifx * ify;
        const w10 = fx * ify;
        const w01 = ifx * fy;
        const w11 = fx * fy;

        const i00 = (y0i * sw + x0i) * 4;
        const i10 = (y0i * sw + x1i) * 4;
        const i01 = (y1i * sw + x0i) * 4;
        const i11 = (y1i * sw + x1i) * 4;

        const dstIdx = rowOffset + px * 4;
        dData[dstIdx]     = (sData[i00]     * w00 + sData[i10]     * w10 + sData[i01]     * w01 + sData[i11]     * w11) | 0;
        dData[dstIdx + 1] = (sData[i00 + 1] * w00 + sData[i10 + 1] * w10 + sData[i01 + 1] * w01 + sData[i11 + 1] * w11) | 0;
        dData[dstIdx + 2] = (sData[i00 + 2] * w00 + sData[i10 + 2] * w10 + sData[i01 + 2] * w01 + sData[i11 + 2] * w11) | 0;
        dData[dstIdx + 3] = 255;
      }
    }

    outCtx.putImageData(outImgData, 0, 0);
    return outCanvas;
  }

  /**
   * Dibuja el editor interactivo de 4 esquinas sobre cualquier canvas (panel lateral o modal ampliado).
   */
  function drawPerspectiveEditor(canvas, img, rawQuad, activeIndex) {
    if (!canvas) return null;
    const ctx = canvas.getContext('2d');
    const cw = canvas.width;
    const ch = canvas.height;
    ctx.clearRect(0, 0, cw, ch);

    if (!img || !img.width || !img.height) return null;

    const pad = cw > 400 ? 18 : 10;
    const availW = cw - pad * 2;
    const availH = ch - pad * 2;
    const scale = Math.min(availW / img.width, availH / img.height);
    const drawW = img.width * scale;
    const drawH = img.height * scale;
    const drawX = (cw - drawW) * 0.5;
    const drawY = (ch - drawH) * 0.5;

    // 1. Foto original
    ctx.drawImage(img, drawX, drawY, drawW, drawH);

    const q = normalizeQuad(rawQuad);
    const pts = q.map(function (p) {
      return { x: drawX + p.x * drawW, y: drawY + p.y * drawH };
    });

    // 2. Máscara oscura fuera del cuadrilátero usando regla evenodd
    ctx.save();
    ctx.fillStyle = 'rgba(5, 10, 18, 0.62)';
    ctx.beginPath();
    ctx.rect(drawX, drawY, drawW, drawH);
    ctx.moveTo(pts[0].x, pts[0].y);
    ctx.lineTo(pts[1].x, pts[1].y);
    ctx.lineTo(pts[2].x, pts[2].y);
    ctx.lineTo(pts[3].x, pts[3].y);
    ctx.closePath();
    ctx.fill('evenodd');
    ctx.restore();

    // 3. Rejilla proyectiva 4x4 interior (se curva/converge igual que las líneas reales de la fachada)
    const H = solveUnitSquareToQuad(
      pts[0].x, pts[0].y,
      pts[1].x, pts[1].y,
      pts[2].x, pts[2].y,
      pts[3].x, pts[3].y
    );

    ctx.save();
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.45)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    const gridSteps = 4;
    for (let i = 1; i < gridSteps; i++) {
      const f = i / gridSteps;
      const topP = applyHomography(H, f, 0);
      const botP = applyHomography(H, f, 1);
      ctx.moveTo(topP.x, topP.y);
      ctx.lineTo(botP.x, botP.y);

      const leftP = applyHomography(H, 0, f);
      const rightP = applyHomography(H, 1, f);
      ctx.moveTo(leftP.x, leftP.y);
      ctx.lineTo(rightP.x, rightP.y);
    }
    ctx.stroke();

    // 4. Contorno del cuadrilátero
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = cw > 400 ? 2.5 : 2;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    ctx.lineTo(pts[1].x, pts[1].y);
    ctx.lineTo(pts[2].x, pts[2].y);
    ctx.lineTo(pts[3].x, pts[3].y);
    ctx.closePath();
    ctx.stroke();

    // 5. Asas numeradas de las 4 esquinas
    const labels = ['1', '2', '3', '4'];
    const r = cw > 400 ? 11 : 7.5;
    for (let i = 0; i < 4; i++) {
      const isAct = i === activeIndex;
      ctx.beginPath();
      ctx.arc(pts[i].x, pts[i].y, isAct ? r + 2.5 : r, 0, Math.PI * 2);
      ctx.fillStyle = isAct ? '#38bdf8' : '#f59e0b';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#0c1118';
      ctx.stroke();

      ctx.fillStyle = '#0c1118';
      ctx.font = 'bold ' + (cw > 400 ? '11px' : '9px') + ' system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(labels[i], pts[i].x, pts[i].y + 0.5);
    }
    ctx.restore();

    return { drawX: drawX, drawY: drawY, drawW: drawW, drawH: drawH, pts: pts };
  }

  function hitTestCorner(canvas, metrics, clientX, clientY, hitRadiusPx) {
    if (!canvas || !metrics || !metrics.pts) return -1;
    const rect = canvas.getBoundingClientRect();
    const cx = (clientX - rect.left) * (canvas.width / Math.max(1, rect.width));
    const cy = (clientY - rect.top) * (canvas.height / Math.max(1, rect.height));
    const rad = hitRadiusPx || (canvas.width > 400 ? 22 : 16);

    let bestIdx = -1;
    let bestDist = rad;
    for (let i = 0; i < 4; i++) {
      const d = Math.hypot(cx - metrics.pts[i].x, cy - metrics.pts[i].y);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  function clientToNormPoint(canvas, metrics, clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const cx = (clientX - rect.left) * (canvas.width / Math.max(1, rect.width));
    const cy = (clientY - rect.top) * (canvas.height / Math.max(1, rect.height));
    return {
      x: clamp((cx - metrics.drawX) / Math.max(1, metrics.drawW), 0, 1),
      y: clamp((cy - metrics.drawY) / Math.max(1, metrics.drawH), 0, 1)
    };
  }

  GW.Perspective = {
    createDefaultQuad: createDefaultQuad,
    cloneQuad: cloneQuad,
    normalizeQuad: normalizeQuad,
    isQuadActive: isQuadActive,
    isConvexQuad: isConvexQuad,
    quadFromKeystone: quadFromKeystone,
    solveUnitSquareToQuad: solveUnitSquareToQuad,
    applyHomography: applyHomography,
    rectifyImageToCanvas: rectifyImageToCanvas,
    drawPerspectiveEditor: drawPerspectiveEditor,
    hitTestCorner: hitTestCorner,
    clientToNormPoint: clientToNormPoint
  };
})(window.GeoWorld = window.GeoWorld || {});
