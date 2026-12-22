// Configuración central (100% navegador, sin servidor Python)
(function (GW) {
  'use strict';

  GW.CONFIG = {
    // Endpoints oficiales de España
    CATASTRO_WFS_URL: 'https://ovc.catastro.meh.es/INSPIRE/wfsBU.aspx',
    CATASTRO_FOTO_URL: 'https://ovc.catastro.meh.es/OVCServWeb/OVCWcfLibres/OVCFotoFachada.svc/RecuperarFotoFachadaGet',
    IGN_PNOA_WMS_URL: 'https://www.ign.es/wms-inspire/pnoa-ma',

    // Relés CORS públicos opcionales (solo usados si se activa Catastro WFS directo sin backend)
    CORS_RELAYS: [
      function (url) { return 'https://corsproxy.io/?' + encodeURIComponent(url); },
      function (url) { return 'https://api.allorigins.win/raw?url=' + encodeURIComponent(url); }
    ],

    // Endpoints con soporte CORS nativo directo desde navegador
    OVERPASS_ENDPOINTS: [
      'https://overpass-api.de/api/interpreter',
      'https://overpass.kumi.systems/api/interpreter',
      'https://maps.mail.ru/osm/tools/overpass/api/interpreter'
    ],
    TERRARIUM_TILE_URL: 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png',

    // Parámetros geométricos
    DEFAULT_FLOOR_HEIGHT: 3.15,   // metros por planta
    GROUND_FLOOR_EXTRA: 0.75,     // altura extra planta baja
    FOUNDATION_DEPTH: 3.5,        // zócalo de cimentación bajo pendiente
    PARAPET_HEIGHT: 0.35,         // peto superior
    TERRAIN_SEGMENTS: 96,         // resolución malla de terreno
    PNOA_TEXTURE_SIZE: 1024,      // resolución ortofoto IGN PNOA
    MAX_TREES: 450
  };
})(window.GeoWorld = window.GeoWorld || {});
