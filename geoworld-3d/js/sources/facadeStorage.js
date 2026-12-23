// PERSISTENCIA LOCAL: Guardado y restauración de fachadas proyectadas en localStorage (+ Exportar/Importar JSON)
// - Comprime automáticamente la foto original a JPEG optimizado (máx. 768px) para aprovechar la cuota de localStorage.
// - Guarda de forma no destructiva tanto los parámetros UV como las 4 esquinas de perspectiva (quad).
// - Re-vincula cada fachada por wallUid o por firma geográfica WGS84 (midLat, midLon, wallAzimuthDeg).
(function (GW) {
  'use strict';

  const STORAGE_KEY = 'geoworld_espana_3d_facades_v1';
  const MAX_IMAGE_DIM = 768;
  const JPEG_QUALITY = 0.78;

  function loadAll() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (err) {
      console.warn('[FacadeStorage] Error leyendo localStorage:', err);
      return [];
    }
  }

  function persistAll(records) {
    try {
      const serialized = JSON.stringify(records);
      localStorage.setItem(STORAGE_KEY, serialized);
      return { ok: true, bytes: serialized.length };
    } catch (err) {
      console.warn('[FacadeStorage] Error guardando en localStorage:', err);
      return {
        ok: false,
        error: 'Cuota de localStorage llena o deshabilitada. Exporta un respaldo JSON o elimina fachadas antiguas.'
      };
    }
  }

  function angularDiffDeg(a, b) {
    return Math.abs(((a - b) % 360 + 540) % 360 - 180);
  }

  function approxDistanceMeters(lat1, lon1, lat2, lon2) {
    const avgLatRad = ((lat1 + lat2) * 0.5) * Math.PI / 180;
    const dLatM = (lat2 - lat1) * 111132.92;
    const dLonM = (lon2 - lon1) * (111412.84 * Math.cos(avgLatRad));
    return Math.hypot(dLatM, dLonM);
  }

  /**
   * Comprime un HTMLImageElement / HTMLCanvasElement / THREE.Texture a un DataURL JPEG ligero.
   */
  function compressImageToDataUrl(imageOrTexture, fallbackUrl) {
    const img = (imageOrTexture && imageOrTexture.image) ? imageOrTexture.image : imageOrTexture;
    if (img && img.width > 0 && img.height > 0) {
      try {
        const scale = Math.min(1, MAX_IMAGE_DIM / Math.max(img.width, img.height));
        const w = Math.max(32, Math.round(img.width * scale));
        const h = Math.max(32, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL('image/jpeg', JPEG_QUALITY);
        return { ok: true, dataUrl: dataUrl, approxKB: Math.round((dataUrl.length * 0.75) / 1024) };
      } catch (err) {
        console.warn('[FacadeStorage] No se pudo leer píxeles para compresión (CORS):', err);
      }
    }

    if (fallbackUrl && /^https?:\/\//i.test(fallbackUrl)) {
      return { ok: true, dataUrl: fallbackUrl, approxKB: 1, isRemoteUrl: true };
    }
    return { ok: false, error: 'No se pudo serializar la imagen de fachada.' };
  }

  function saveFacade(record) {
    const records = loadAll();
    const entry = Object.assign({}, record, {
      id: record.id || ('fac_' + Date.now() + '_' + Math.floor(Math.random() * 10000)),
      savedAt: new Date().toISOString()
    });

    if (entry.uv && GW.UvEditor) entry.uv = GW.UvEditor.normalizeUv(entry.uv);
    if (entry.quad && GW.Perspective) entry.quad = GW.Perspective.normalizeQuad(entry.quad);

    let replaceIdx = -1;
    for (let i = 0; i < records.length; i++) {
      const r = records[i];
      if (r.wallUid && entry.wallUid && r.wallUid === entry.wallUid) {
        replaceIdx = i;
        break;
      }
      if (
        Number.isFinite(r.midLat) && Number.isFinite(r.midLon) &&
        Number.isFinite(entry.midLat) && Number.isFinite(entry.midLon)
      ) {
        const dist = approxDistanceMeters(r.midLat, r.midLon, entry.midLat, entry.midLon);
        const ang = angularDiffDeg(r.wallAzimuthDeg || 0, entry.wallAzimuthDeg || 0);
        if (dist <= 2.0 && ang <= 20) {
          replaceIdx = i;
          break;
        }
      }
    }

    if (replaceIdx >= 0) {
      entry.id = records[replaceIdx].id;
      records[replaceIdx] = entry;
    } else {
      records.unshift(entry);
    }

    const res = persistAll(records);
    if (!res.ok) return res;
    return { ok: true, record: entry, totalCount: records.length, bytes: res.bytes };
  }

  function updateAdjustmentsById(id, patch) {
    if (!id) return { ok: false, error: 'Sin identificador de registro.' };
    const records = loadAll();
    let found = false;
    for (let i = 0; i < records.length; i++) {
      if (records[i].id === id) {
        if (patch && patch.uv) {
          records[i].uv = GW.UvEditor ? GW.UvEditor.normalizeUv(patch.uv) : patch.uv;
        }
        if (patch && patch.quad) {
          records[i].quad = GW.Perspective ? GW.Perspective.normalizeQuad(patch.quad) : patch.quad;
        }
        records[i].updatedAt = new Date().toISOString();
        found = true;
        break;
      }
    }
    if (!found) return { ok: false, error: 'Registro no encontrado en localStorage.' };
    const res = persistAll(records);
    return res.ok ? { ok: true, bytes: res.bytes } : res;
  }

  function updateUvById(id, uv) {
    return updateAdjustmentsById(id, { uv: uv });
  }

  function removeById(id) {
    const records = loadAll();
    const filtered = records.filter(function (r) { return r.id !== id; });
    persistAll(filtered);
    return filtered;
  }

  function clearAll() {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch (err) {
      console.warn('[FacadeStorage] Error limpiando localStorage:', err);
    }
  }

  function getStats() {
    let raw = '';
    try {
      raw = localStorage.getItem(STORAGE_KEY) || '';
    } catch (e) { raw = ''; }
    const records = loadAll();
    const bytes = raw.length;
    const kb = bytes / 1024;
    const sizeText = kb >= 1024 ? (kb / 1024).toFixed(2) + ' MB' : Math.round(kb) + ' KB';
    return { count: records.length, bytes: bytes, sizeText: sizeText };
  }

  function findMatchingWall(record, wallCatalog, projection) {
    if (!record || !Array.isArray(wallCatalog) || wallCatalog.length === 0) return null;

    if (record.wallUid) {
      for (let i = 0; i < wallCatalog.length; i++) {
        if (wallCatalog[i].wallUid === record.wallUid) return wallCatalog[i];
      }
    }

    if (projection && Number.isFinite(record.midLat) && Number.isFinite(record.midLon)) {
      const targetXZ = projection.latLonToXZ(record.midLat, record.midLon);
      if (!projection.isInside(targetXZ.x, targetXZ.z, 15)) return null;

      let bestWall = null;
      let bestScore = Infinity;

      for (let i = 0; i < wallCatalog.length; i++) {
        const w = wallCatalog[i];
        const dist = Math.hypot(w.midpoint.x - targetXZ.x, w.midpoint.z - targetXZ.z);
        if (dist > 3.5) continue;
        const angDiff = angularDiffDeg(w.azimuthDeg, record.wallAzimuthDeg || 0);
        if (angDiff > 22) continue;

        const score = dist + angDiff * 0.08;
        if (score < bestScore) {
          bestScore = score;
          bestWall = w;
        }
      }
      return bestWall;
    }

    return null;
  }

  function exportJsonString() {
    const payload = {
      app: 'GeoWorld España 3D',
      version: 2,
      exportedAt: new Date().toISOString(),
      facades: loadAll()
    };
    return JSON.stringify(payload, null, 2);
  }

  function importJsonString(jsonText) {
    try {
      const parsed = JSON.parse(jsonText);
      const list = Array.isArray(parsed) ? parsed : (parsed && Array.isArray(parsed.facades) ? parsed.facades : null);
      if (!list) return { ok: false, error: 'El archivo JSON no contiene un array válido de fachadas.' };

      let imported = 0;
      for (let i = 0; i < list.length; i++) {
        const item = list[i];
        if (!item || !item.imageDataUrl) continue;
        const res = saveFacade(item);
        if (!res.ok) return res;
        imported++;
      }
      return { ok: true, importedCount: imported, totalCount: loadAll().length };
    } catch (err) {
      return { ok: false, error: 'JSON inválido: ' + err.message };
    }
  }

  GW.Storage = {
    loadAll: loadAll,
    saveFacade: saveFacade,
    updateAdjustmentsById: updateAdjustmentsById,
    updateUvById: updateUvById,
    removeById: removeById,
    clearAll: clearAll,
    getStats: getStats,
    compressTextureToDataUrl: compressImageToDataUrl,
    compressImageToDataUrl: compressImageToDataUrl,
    findMatchingWall: findMatchingWall,
    exportJsonString: exportJsonString,
    importJsonString: importJsonString
  };
})(window.GeoWorld = window.GeoWorld || {});
