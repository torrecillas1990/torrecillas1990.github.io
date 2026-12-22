# GeoWorld España 3D (100% HTML / CSS / JavaScript — Sin Python ni servidor)

Aplicación web 3D de mundo abierto separada en archivos independientes por fuente de datos. Funciona directamente haciendo **doble clic en `index.html`** o subiéndola a **GitHub Pages**, sin Python, sin Node y sin servidores locales.

## Cómo usar

1. Descomprime el ZIP.
2. Haz doble clic en `index.html` (Chrome, Edge, Firefox o Safari).

## Archivos del proyecto (uno por cada fuente de datos)

- `index.html` y `css/styles.css` — Interfaz, controles de capas, HUD y proyector de fachadas.
- `js/config.js` — Endpoints oficiales y parámetros de escala.
- `js/geo.js` — Proyección ENU en metros, conversión WGS84 ↔ UTM ETRS89 (zonas 29/30/31) y limpieza de polígonos.
- `js/sources/catastro.js` — **Fuente 1 (Catastro)**: WFS INSPIRE `BU.BUILDINGPART` (vía petición directa o relé CORS público) + URL `FotoFachada` + fallback automático a OpenStreetMap con deduplicación `building` / `building:part` (elimina el solapamiento/Z-fighting).
- `js/sources/ignRelieve.js` — **Fuente 2 (Relieve)**: Modelo Digital del Terreno decodificado en navegador (teselas DEM Terrarium con CORS nativo + interpolación bilineal).
- `js/sources/ignOrtofoto.js` — **Fuente 3 (Ortofoto IGN PNOA)**: WMS `OI.OrthoimageCoverage` en `EPSG:4326` para suelo, tejados reales y detección automática de vegetación.
- `js/sources/osmCalles.js` — **Fuente 4 (OpenStreetMap)**: Overpass API para vías, anchos y nombres de calles.
- `js/sources/fachadaMatcher.js` — **Fuente 5 (Cámara + GPS + Brújula)**: Raycasting 2D con FOV, normal exterior, oclusión y lector EXIF binario en JS puro.
- `js/builders/buildingBuilder.js` — Geometría explícita sin `ExtrudeGeometry`, zócalo/cimentación separado bajo rasante (sin enterrar planta baja ni fotos), patios interiores y tejados PNOA.
- `js/builders/terrainBuilder.js` — Malla 3D del relieve e instanciación GPU de árboles.
- `js/builders/streetBuilder.js` — Calles pegadas al relieve + carteles 3D con nombres.
- `js/main.js` — Motor Three.js, modo Órbita y modo A Pie (`WASD`).
