// CACHÉ PERSISTENTE EN INDEXEDDB PARA SECTORES YA VISITADOS (100% Navegador, cero servidor)
// - Almacena por BBOX geográfico exacto: DEM (Float32Array), Ortofoto (Blob JPEG), JSON bruto de Overpass
//   y edificios Catastro WFS (si estaban disponibles).
// - Política LRU + caducidad TTL (30 días) para mantener el uso de disco controlado automáticamente.
// - Degradación limpia: si el navegador bloquea IndexedDB (modo privado estricto), falla en silencio sin errores.
(function (GW) {
  'use strict';

  const DB_NAME = 'GeoWorldEspana3D_SectorCache';
  const DB_VERSION = 1;
  const STORE_NAME = 'sectors';

  let dbPromise = null;
  let dbUnavailable = false;
  let memoryKeyIndex = new Set(); // Índice rápido en RAM de claves presentes en IDB (para evitar espera STREAM_DELAY_MS)

  function makeSectorKey(bounds) {
    if (!bounds) return '';
    return (
      bounds.minLat.toFixed(5) + ',' +
      bounds.minLon.toFixed(5) + ',' +
      bounds.maxLat.toFixed(5) + ',' +
      bounds.maxLon.toFixed(5)
    );
  }

  function openDb() {
    if (dbUnavailable) return Promise.resolve(null);
    if (dbPromise) return dbPromise;

    if (typeof window === 'undefined' || !window.indexedDB) {
      dbUnavailable = true;
      return Promise.resolve(null);
    }

    dbPromise = new Promise(function (resolve) {
      try {
        const req = window.indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = function (ev) {
          const db = ev.target.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            const store = db.createObjectStore(STORE_NAME, { keyPath: 'key' });
            store.createIndex('lastUsed', 'lastUsed', { unique: false });
          }
        };
        req.onsuccess = function (ev) {
          const db = ev.target.result;
          db.onversionchange = function () {
            try { db.close(); } catch (e) { /* noop */ }
            dbPromise = null;
          };
          // Poblar índice ligero de claves en RAM
          refreshKeyIndex(db).finally(function () { resolve(db); });
        };
        req.onerror = function () {
          dbUnavailable = true;
          resolve(null);
        };
        req.onblocked = function () {
          resolve(null);
        };
      } catch (err) {
        dbUnavailable = true;
        resolve(null);
      }
    });

    return dbPromise;
  }

  function refreshKeyIndex(db) {
    return new Promise(function (resolve) {
      try {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.getAllKeys ? store.getAllKeys() : null;
        if (req) {
          req.onsuccess = function () {
            memoryKeyIndex = new Set(req.result || []);
            resolve();
          };
          req.onerror = function () { resolve(); };
        } else {
          resolve();
        }
      } catch (e) {
        resolve();
      }
    });
  }

  function hasFastHint(bounds) {
    if (dbUnavailable || !bounds) return false;
    return memoryKeyIndex.has(makeSectorKey(bounds));
  }

  function getTtlMs() {
    const days = (GW.CONFIG && GW.CONFIG.SECTOR_CACHE_TTL_DAYS) || 30;
    return days * 24 * 60 * 60 * 1000;
  }

  function getMaxEntries() {
    return (GW.CONFIG && GW.CONFIG.SECTOR_CACHE_MAX_ENTRIES) || 90;
  }

  /**
   * Lee un sector cacheado por sus límites geográficos. Si ha caducado, lo elimina y devuelve null.
   */
  async function getSector(bounds) {
    const db = await openDb();
    if (!db || !bounds) return null;
    const key = makeSectorKey(bounds);

    const record = await new Promise(function (resolve) {
      try {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).get(key);
        req.onsuccess = function () { resolve(req.result || null); };
        req.onerror = function () { resolve(null); };
      } catch (e) {
        resolve(null);
      }
    });

    if (!record) {
      memoryKeyIndex.delete(key);
      return null;
    }

    const now = Date.now();
    if (!record.savedAt || (now - record.savedAt) > getTtlMs()) {
      deleteSectorByKey(db, key);
      memoryKeyIndex.delete(key);
      return null;
    }

    // Actualizar timestamp LRU en segundo plano sin bloquear el montaje
    record.lastUsed = now;
    touchLastUsed(db, record);
    memoryKeyIndex.add(key);
    return record;
  }

  function touchLastUsed(db, record) {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(record);
    } catch (e) { /* noop */ }
  }

  function deleteSectorByKey(db, key) {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(key);
    } catch (e) { /* noop */ }
  }

  function estimateRecordBytes(payload) {
    let bytes = 2048;
    if (payload.dem && payload.dem.gridBuffer) {
      bytes += payload.dem.gridBuffer.byteLength || 0;
    }
    if (payload.orto && payload.orto.blob) {
      bytes += payload.orto.blob.size || 0;
    }
    if (payload.osmRawData) {
      try {
        bytes += JSON.stringify(payload.osmRawData).length;
      } catch (e) {
        bytes += 120000;
      }
    }
    if (payload.catWfs && payload.catWfs.buildings) {
      bytes += payload.catWfs.buildings.length * 650;
    }
    if (payload.overture && payload.overture.buildings) {
      bytes += payload.overture.buildings.length * 520;
    }
    return bytes;
  }

  /**
   * Guarda un sector en IndexedDB de forma persistente y aplica poda LRU si supera el tope de sectores.
   */
  async function putSector(bounds, payload) {
    const db = await openDb();
    if (!db || !bounds || !payload) return false;

    const key = makeSectorKey(bounds);
    const now = Date.now();
    const record = {
      key: key,
      savedAt: now,
      lastUsed: now,
      approxBytes: estimateRecordBytes(payload),
      dem: payload.dem || null,
      orto: payload.orto || null,
      osmRawData: payload.osmRawData || null,
      catWfs: payload.catWfs || null,
      overture: payload.overture || null
    };

    const ok = await new Promise(function (resolve) {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(record);
        tx.oncomplete = function () { resolve(true); };
        tx.onerror = function () { resolve(false); };
        tx.onabort = function () { resolve(false); };
      } catch (e) {
        resolve(false);
      }
    });

    if (ok) {
      memoryKeyIndex.add(key);
      await enforceLruLimit(db);
    }
    return ok;
  }

  async function enforceLruLimit(db) {
    const maxEntries = getMaxEntries();
    return new Promise(function (resolve) {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        const countReq = store.count();
        countReq.onsuccess = function () {
          const total = countReq.result || 0;
          if (total <= maxEntries) {
            resolve();
            return;
          }
          let toDelete = total - maxEntries;
          const idx = store.index('lastUsed');
          const curReq = idx.openCursor(null, 'next'); // más antiguos primero
          curReq.onsuccess = function (ev) {
            const cursor = ev.target.result;
            if (!cursor || toDelete <= 0) {
              resolve();
              return;
            }
            const deadKey = cursor.primaryKey;
            cursor.delete();
            memoryKeyIndex.delete(deadKey);
            toDelete--;
            cursor.continue();
          };
          curReq.onerror = function () { resolve(); };
        };
        countReq.onerror = function () { resolve(); };
      } catch (e) {
        resolve();
      }
    });
  }

  /**
   * Devuelve estadísticas actuales de la caché persistente (número de sectores y tamaño aproximado en MB).
   */
  async function getStats() {
    const db = await openDb();
    if (!db) {
      return { available: false, count: 0, totalBytes: 0, sizeText: 'No disp.' };
    }

    return new Promise(function (resolve) {
      try {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        let count = 0;
        let totalBytes = 0;
        const curReq = store.openCursor();
        curReq.onsuccess = function (ev) {
          const cursor = ev.target.result;
          if (cursor) {
            count++;
            totalBytes += (cursor.value && cursor.value.approxBytes) || 0;
            cursor.continue();
          } else {
            resolve({
              available: true,
              count: count,
              totalBytes: totalBytes,
              sizeText: formatBytes(totalBytes)
            });
          }
        };
        curReq.onerror = function () {
          resolve({ available: true, count: 0, totalBytes: 0, sizeText: '0 MB' });
        };
      } catch (e) {
        resolve({ available: false, count: 0, totalBytes: 0, sizeText: 'No disp.' });
      }
    });
  }

  /**
   * Borra por completo todos los sectores guardados en IndexedDB.
   */
  async function clearAll() {
    const db = await openDb();
    memoryKeyIndex.clear();
    if (!db) return false;

    return new Promise(function (resolve) {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).clear();
        tx.oncomplete = function () { resolve(true); };
        tx.onerror = function () { resolve(false); };
      } catch (e) {
        resolve(false);
      }
    });
  }

  function formatBytes(bytes) {
    if (!bytes || bytes <= 0) return '0 MB';
    if (bytes < 1024 * 1024) return Math.round(bytes / 1024) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  }

  GW.Sources = GW.Sources || {};
  GW.Sources.SectorCacheDB = {
    openDb: openDb,
    makeSectorKey: makeSectorKey,
    hasFastHint: hasFastHint,
    getSector: getSector,
    putSector: putSector,
    getStats: getStats,
    clearAll: clearAll
  };
})(window.GeoWorld = window.GeoWorld || {});
