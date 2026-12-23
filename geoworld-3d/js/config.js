// Configuración central (100% navegador, sin servidor Python)
(function (GW) {
  'use strict';

  GW.CONFIG = {
    // Endpoints oficiales de España + satélite global de respaldo/mundo entero
    CATASTRO_WFS_URL: 'https://ovc.catastro.meh.es/INSPIRE/wfsBU.aspx',
    CATASTRO_FOTO_URL: 'https://ovc.catastro.meh.es/OVCServWeb/OVCWcfLibres/OVCFotoFachada.svc/RecuperarFotoFachadaGet',
    IGN_PNOA_WMS_URL: 'https://www.ign.es/wms-inspire/pnoa-ma',
    ESRI_WORLD_IMAGERY_URL: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',

    // Relés CORS públicos opcionales (solo usados si se activa Catastro WFS directo sin backend)
    CORS_RELAYS: [
      function (url) { return 'https://corsproxy.io/?' + encodeURIComponent(url); },
      function (url) { return 'https://api.allorigins.win/raw?url=' + encodeURIComponent(url); }
    ],

    // Endpoints con soporte CORS nativo directo desde navegador (cobertura mundial)
    OVERPASS_ENDPOINTS: [
      'https://overpass-api.de/api/interpreter',
      'https://overpass.kumi.systems/api/interpreter',
      'https://maps.mail.ru/osm/tools/overpass/api/interpreter'
    ],
    IDEE_MDT_TILE_URL: 'https://xyz-mdt.idee.es/1.0.0/raster-dem/{z}/{x}/{y}.png',
    TERRARIUM_TILE_URL: 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png',
    PANORAMAX_ENDPOINTS: [
      'https://api.panoramax.xyz/api/search',
      'https://panoramax.openstreetmap.es/api/search'
    ],
    OVERTURE_BUILDINGS_PMTILES_URL: 'https://overturemaps-tiles-us-west-2-beta.s3.amazonaws.com/2025-07-23/buildings.pmtiles',
    NOMINATIM_SEARCH_URL: 'https://nominatim.openstreetmap.org/search',
    PHOTON_SEARCH_URL: 'https://photon.komoot.io/api/',
    OPEN_METEO_URL: 'https://api.open-meteo.com/v1/forecast',

    // Tamaño de celda de streaming incremental (mundo abierto infinito sin límite de área)
    CHUNK_RADIUS_METERS: 140,     // cada sector mide 280m × 280m (carga ágil y limpieza granular)
    WORLD_RECENTER_DIST_M: 10000, // al alejarse >10 km del origen, reancla el origen ENU automáticamente

    // Parámetros geométricos y de calidad gráfica
    DEFAULT_FLOOR_HEIGHT: 3.15,   // metros por planta
    GROUND_FLOOR_EXTRA: 0.75,     // altura extra planta baja
    FOUNDATION_DEPTH: 3.5,        // zócalo de cimentación bajo pendiente
    PARAPET_HEIGHT: 0.35,         // peto superior
    TERRAIN_SEGMENTS: 96,         // resolución por sector
    PNOA_TEXTURE_SIZE: 2048,      // resolución ortofoto sector inicial en alta
    NEIGHBOR_PNOA_SIZE: 1024,     // resolución ortofoto para sectores vecinos
    MAX_TREES: 260,               // por sector
    MAX_BUSHES: 200,              // por sector
    MAX_ROCKS: 140,               // rocas/peñascos 3D en costas y laderas por sector
    MAX_LAMPS: 130,               // por sector
    MAX_BOATS: 110,               // máx. barcos/veleros amarrados por sector portuario
    MAX_VEHICLES: 54,             // flota global activa en torno al jugador (150% = 81)
    MAX_PEDESTRIANS: 84,          // peatones globales activos en torno al jugador (150% = 126)

    // Optimización inteligente de visibilidad y 2 niveles de detalle (LOD0 detallado + LOD1 caja/tejado)
    FPS_DRAW_DISTANCE: 220,       // horizonte total con edificios lejanos simplificados a pie (metros)
    FPS_DETAIL_RATIO: 0.52,       // fracción del horizonte en LOD0 detallado (~115 m con ventanas)
    DRIVE_DRAW_BONUS: 80,         // alcance extra al conducir (+80 m -> 300 m)
    DRONE_DRAW_BONUS: 150,        // alcance extra en vuelo dron (+150 m -> 370 m)
    ORBIT_LOD1_DISTANCE: 280,     // en vista aérea, edificios lejanos > 280 m usan LOD1 caja/tejado
    LOD_HYSTERESIS_M: 9,          // histéresis entre LOD0 y LOD1 para evitar parpadeo en el límite
    LANDMARK_HEIGHT_M: 20,        // edificios altos visibles +75 m extra en horizonte
    FPS_SHADOW_DISTANCE: 78,      // solo edificios cercanos proyectan sombras dinámicas
    LAZY_BUILD_BUDGET_FPS: 12,    // máx. edificios LOD0 materializados por frame en 1ªP (0 tirones)
    LAZY_BUILD_BUDGET_ORBIT: 28,  // máx. edificios LOD0 materializados por frame en vista aérea
    CATASTRO_WFS_TIMEOUT_MS: 5000, // timeout ágil para no bloquear la carga inicial si CORS falla

    // Parámetros de streaming incremental infinito y limpieza estricta de memoria GPU/RAM
    STREAM_DELAY_MS: 480,         // pausa cortés entre descargas Overpass para no saturar navegador/API
    MAX_LOADED_SECTORS_ORBIT: 9,  // tope máximo de sectores montados simultáneamente en Órbita
    MAX_LOADED_SECTORS_FPS: 7,    // tope máximo de sectores montados simultáneamente en 1ªP / Coche
    STREAM_MAX_CACHE: 0,          // 0 = al borrar un sector lejano se libera al instante de VRAM y RAM
    SECTOR_CACHE_MAX_ENTRIES: 90, // máx. sectores persistidos en IndexedDB (poda automática LRU)
    SECTOR_CACHE_TTL_DAYS: 30     // días de vigencia de cada sector guardado en disco
  };
})(window.GeoWorld = window.GeoWorld || {});
