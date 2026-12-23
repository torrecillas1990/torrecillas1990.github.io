// MÓDULO DE AJUSTE FINO DE ENCUADRE UV (Recorte, Escala, Desplazamiento, Volteo y Auto-Proporción)
// - Transformación no destructiva: guarda el encuadre como parámetros UV junto a la foto en localStorage,
//   permitiendo reajustar el recorte en cualquier sesión sin degradar la imagen.
// - Dibuja una vista previa interactiva con máscara de recorte y cuadrícula de tercios.
(function (GW) {
  'use strict';

  function createDefaultUv() {
    return {
      cropLeft: 0,
      cropRight: 0,
      cropTop: 0,
      cropBottom: 0,
      scaleX: 1.0,
      scaleY: 1.0,
      offsetX: 0,
      offsetY: 0,
      flipX: false
    };
  }

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function normalizeUv(uv) {
    const def = createDefaultUv();
    if (!uv || typeof uv !== 'object') return def;

    let cropLeft = clamp(Number(uv.cropLeft) || 0, 0, 0.45);
    let cropRight = clamp(Number(uv.cropRight) || 0, 0, 0.45);
    let cropTop = clamp(Number(uv.cropTop) || 0, 0, 0.45);
    let cropBottom = clamp(Number(uv.cropBottom) || 0, 0, 0.45);

    // Garantizar al menos un 10% visible en cada eje
    if (cropLeft + cropRight > 0.9) {
      const excess = (cropLeft + cropRight - 0.9) * 0.5;
      cropLeft = Math.max(0, cropLeft - excess);
      cropRight = Math.max(0, cropRight - excess);
    }
    if (cropTop + cropBottom > 0.9) {
      const excess = (cropTop + cropBottom - 0.9) * 0.5;
      cropTop = Math.max(0, cropTop - excess);
      cropBottom = Math.max(0, cropBottom - excess);
    }

    return {
      cropLeft: cropLeft,
      cropRight: cropRight,
      cropTop: cropTop,
      cropBottom: cropBottom,
      scaleX: clamp(Number(uv.scaleX) || 1.0, 0.5, 2.5),
      scaleY: clamp(Number(uv.scaleY) || 1.0, 0.5, 2.5),
      offsetX: clamp(Number(uv.offsetX) || 0, -0.5, 0.5),
      offsetY: clamp(Number(uv.offsetY) || 0, -0.5, 0.5),
      flipX: Boolean(uv.flipX)
    };
  }

  /**
   * Calcula la ventana efectiva [uMin..uMax, vMin..vMax] en coordenadas UV de imagen
   * (u=0 izquierda, u=1 derecha; v=0 abajo, v=1 arriba) y los valores repeat/offset de Three.js.
   */
  function computeUvTransform(rawUv) {
    const uv = normalizeUv(rawUv);
    const cropW = Math.max(0.05, 1 - uv.cropLeft - uv.cropRight);
    const cropH = Math.max(0.05, 1 - uv.cropTop - uv.cropBottom);

    const centerX = uv.cropLeft + cropW * 0.5;
    const centerY = uv.cropBottom + cropH * 0.5;

    const spanX = cropW / uv.scaleX;
    const spanY = cropH / uv.scaleY;

    const startX = centerX - spanX * 0.5 + uv.offsetX;
    const startY = centerY - spanY * 0.5 + uv.offsetY;

    const repeatX = uv.flipX ? -spanX : spanX;
    const offsetX = uv.flipX ? (startX + spanX) : startX;

    return {
      uv: uv,
      uMin: startX,
      uMax: startX + spanX,
      vMin: startY,
      vMax: startY + spanY,
      repeatX: repeatX,
      repeatY: spanY,
      offsetX: offsetX,
      offsetY: startY
    };
  }

  /**
   * Aplica la transformación UV en tiempo real a una textura de Three.js.
   */
  function applyUvToTexture(texture, rawUv) {
    if (!texture) return;
    const tr = computeUvTransform(rawUv);
    texture.wrapS = THREE.ClampToEdgeWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.center.set(0, 0);
    texture.repeat.set(tr.repeatX, tr.repeatY);
    texture.offset.set(tr.offsetX, tr.offsetY);
    texture.needsUpdate = true;
    return tr;
  }

  /**
   * Calcula un recorte centrado automático para igualar la relación de aspecto
   * de la foto a las dimensiones físicas (ancho x alto en metros) de la pared 3D.
   */
  function computeAutoFitUv(imgWidth, imgHeight, wallWidthMeters, wallHeightMeters) {
    const uv = createDefaultUv();
    if (!imgWidth || !imgHeight || !wallWidthMeters || !wallHeightMeters) return uv;

    const imgAspect = imgWidth / imgHeight;
    const wallAspect = wallWidthMeters / wallHeightMeters;

    if (imgAspect > wallAspect * 1.02) {
      // Foto más ancha que la fachada -> recortar márgenes izquierdo y derecho
      const keepFrac = wallAspect / imgAspect;
      const trimEach = clamp((1 - keepFrac) * 0.5, 0, 0.44);
      uv.cropLeft = Number(trimEach.toFixed(3));
      uv.cropRight = Number(trimEach.toFixed(3));
    } else if (imgAspect < wallAspect * 0.98) {
      // Foto más alta que la fachada -> recortar más cielo arriba (60%) y calle abajo (40%)
      const keepFrac = imgAspect / wallAspect;
      const trimTotal = clamp(1 - keepFrac, 0, 0.86);
      uv.cropTop = Number(clamp(trimTotal * 0.6, 0, 0.44).toFixed(3));
      uv.cropBottom = Number(clamp(trimTotal * 0.4, 0, 0.44).toFixed(3));
    }
    return uv;
  }

  /**
   * Dibuja la foto en el canvas de previsualización junto con la máscara de recorte activa.
   */
  function drawCropPreview(canvas, img, rawUv) {
    if (!canvas) return null;
    const ctx = canvas.getContext('2d');
    const cw = canvas.width;
    const ch = canvas.height;
    ctx.clearRect(0, 0, cw, ch);

    if (!img || !img.width || !img.height) return null;

    // Calcular rectángulo letterbox para encajar la foto completa en el canvas
    const scale = Math.min(cw / img.width, ch / img.height);
    const drawW = img.width * scale;
    const drawH = img.height * scale;
    const drawX = (cw - drawW) * 0.5;
    const drawY = (ch - drawH) * 0.5;

    ctx.save();
    if (rawUv && rawUv.flipX) {
      ctx.translate(drawX + drawW, drawY);
      ctx.scale(-1, 1);
      ctx.drawImage(img, 0, 0, drawW, drawH);
    } else {
      ctx.drawImage(img, drawX, drawY, drawW, drawH);
    }
    ctx.restore();

    const tr = computeUvTransform(rawUv);
    // Convertir ventana UV (v=0 abajo, v=1 arriba) a coordenadas de canvas (y=0 arriba)
    const boxLeft = drawX + clamp(tr.uMin, 0, 1) * drawW;
    const boxRight = drawX + clamp(tr.uMax, 0, 1) * drawW;
    const boxTop = drawY + (1 - clamp(tr.vMax, 0, 1)) * drawH;
    const boxBottom = drawY + (1 - clamp(tr.vMin, 0, 1)) * drawH;
    const boxW = Math.max(2, boxRight - boxLeft);
    const boxH = Math.max(2, boxBottom - boxTop);

    // Oscurecer zona descartada fuera del recorte
    ctx.fillStyle = 'rgba(5, 10, 18, 0.58)';
    ctx.fillRect(drawX, drawY, drawW, Math.max(0, boxTop - drawY));
    ctx.fillRect(drawX, boxBottom, drawW, Math.max(0, drawY + drawH - boxBottom));
    ctx.fillRect(drawX, boxTop, Math.max(0, boxLeft - drawX), boxH);
    ctx.fillRect(boxRight, boxTop, Math.max(0, drawX + drawW - boxRight), boxH);

    // Marco del área proyectada sobre la fachada
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.strokeRect(boxLeft, boxTop, boxW, boxH);

    // Guías sutiles de tercios para alinear ventanas/forjados
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(boxLeft + boxW / 3, boxTop);
    ctx.lineTo(boxLeft + boxW / 3, boxBottom);
    ctx.moveTo(boxLeft + (2 * boxW) / 3, boxTop);
    ctx.lineTo(boxLeft + (2 * boxW) / 3, boxBottom);
    ctx.moveTo(boxLeft, boxTop + boxH / 3);
    ctx.lineTo(boxRight, boxTop + boxH / 3);
    ctx.moveTo(boxLeft, boxTop + (2 * boxH) / 3);
    ctx.lineTo(boxRight, boxTop + (2 * boxH) / 3);
    ctx.stroke();

    return { drawW: drawW, drawH: drawH };
  }

  GW.UvEditor = {
    createDefaultUv: createDefaultUv,
    normalizeUv: normalizeUv,
    computeUvTransform: computeUvTransform,
    applyUvToTexture: applyUvToTexture,
    computeAutoFitUv: computeAutoFitUv,
    drawCropPreview: drawCropPreview
  };
})(window.GeoWorld = window.GeoWorld || {});
