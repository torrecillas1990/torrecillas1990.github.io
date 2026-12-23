# GeoWorld España 3D — Caché Persistente en IndexedDB + Carga Progresiva + Limpieza Total GPU/RAM (100% HTML / CSS / JS)

Aplicación web 3D de mundo abierto continuo sin límites de área separada en módulos independientes por fuente de datos. Funciona haciendo **doble clic en `index.html`**, sin Python ni servidores.

## Novedades en v28 — Caché Persistente en Disco (IndexedDB) para Recarga Instantánea (`js/sources/sectorCacheDb.js`)

- **Recarga sin red de sectores ya visitados:** Cada sector descargado (DEM `Float32Array`, ortofoto IGN PNOA / ESRI comprimida como `Blob` JPEG, JSON bruto de Overpass OSM y edificios Catastro WFS) se guarda automáticamente en **IndexedDB** (`GeoWorldEspana3D_SectorCache`) en segundo plano sin frenar el montaje.
- **Cero peticiones a Overpass/PNOA al volver:** Tanto si cierras y vuelves a abrir el navegador como si te alejas de un sector (liberándolo de VRAM/RAM) y regresas después, el streamer detecta el acierto en IndexedDB, salta la espera cortés de Overpass (`STREAM_DELAY_MS`) y reconstruye el sector en milisegundos marcando `⚡IDB` en los estados.
- **Poda automática LRU + caducidad TTL:** Límite configurable de hasta **90 sectores** (`SECTOR_CACHE_MAX_ENTRIES`) y vigencia de **30 días** (`SECTOR_CACHE_TTL_DAYS`), eliminando automáticamente los más antiguos menos usados.
- **Control total en la interfaz:** Activación/desactivación en el **Menú de Inicio** y en el panel izquierdo (`Caché persistente en disco (IndexedDB)`), indicador en vivo (`sectores · MB · aciertos⚡`) y botón **`🗑️ Vaciar caché disco`**.
