// BUSCADOR GLOBAL DE DIRECCIONES, CIUDADES Y LUGARES (Nominatim OSM + Respaldo Photon OSM)
// - Compatible directo con doble clic (file://) y GitHub Pages sin servidor propio.
// - Soporta búsqueda por nombre (ciudad, calle, plaza, monumento, playa, puerto, país) en todo el mundo
//   y también coordenadas pegadas directamente ("38.0848, -0.9440").
// - Incluye caché LRU en memoria, cancelación de peticiones obsoletas (AbortController), respeto del
//   límite de 1 req/s de Nominatim, respaldo automático con Photon OSM y recientes en localStorage.
(function (GW) {
  'use strict';

  const RECENT_STORAGE_KEY = 'geoworld_recent_places_v1';
  const MAX_RECENTS = 6;
  const MAX_QUERY_CACHE = 48;
  const MIN_NOMINATIM_INTERVAL_MS = 1050;

  const queryCache = new Map();
  let lastNominatimRequestAt = 0;
  let activeAbortController = null;

  const TYPE_LABELS_ES = {
    city: ['Ciudad', '🏙️'],
    town: ['Localidad', '🏘️'],
    village: ['Pueblo', '🏡'],
    hamlet: ['Aldea', '🏡'],
    municipality: ['Municipio', '🏙️'],
    suburb: ['Barrio', '📍'],
    neighbourhood: ['Barrio', '📍'],
    quarter: ['Distrito', '📍'],
    administrative: ['Territorio', '🗺️'],
    state: ['Región', '🗺️'],
    country: ['País', '🌍'],
    road: ['Calle', '🛣️'],
    street: ['Calle', '🛣️'],
    residential: ['Calle', '🛣️'],
    pedestrian: ['Peatonal', '🚶'],
    primary: ['Avenida', '🛣️'],
    secondary: ['Avenida', '🛣️'],
    tertiary: ['Calle', '🛣️'],
    square: ['Plaza', '🏛️'],
    house: ['Dirección', '🏠'],
    building: ['Edificio', '🏢'],
    beach: ['Playa', '🏖️'],
    bay: ['Bahía', '🌊'],
    coastline: ['Costa', '🌊'],
    river: ['Río', '🌊'],
    water: ['Agua', '💧'],
    lake: ['Lago', '💧'],
    reservoir: ['Embalse', '💧'],
    marina: ['Puerto dep.', '⛵'],
    harbour: ['Puerto', '⚓'],
    pier: ['Muelle', '⚓'],
    park: ['Parque', '🌳'],
    garden: ['Jardín', '🌳'],
    peak: ['Montaña', '⛰️'],
    monument: ['Monumento', '🏛️'],
    castle: ['Castillo', '🏰'],
    cathedral: ['Catedral', '⛪'],
    church: ['Iglesia', '⛪'],
    museum: ['Museo', '🏛️'],
    attraction: ['Interés', '⭐'],
    viewpoint: ['Mirador', '👁️'],
    station: ['Estación', '🚆'],
    airport: ['Aeropuerto', '✈️'],
    aerodrome: ['Aeropuerto', '✈️'],
    university: ['Universidad', '🎓'],
    hospital: ['Hospital', '🏥'],
    stadium: ['Estadio', '🏟️'],
    hotel: ['Hotel', '🏨']
  };

  function resolveTypeMeta(rawType, rawClass) {
    const t = String(rawType || '').toLowerCase();
    const c = String(rawClass || '').toLowerCase();
    if (TYPE_LABELS_ES[t]) return { label: TYPE_LABELS_ES[t][0], icon: TYPE_LABELS_ES[t][1] };
    if (c === 'highway') return { label: 'Calle', icon: '🛣️' };
    if (c === 'waterway') return { label: 'Río / Canal', icon: '🌊' };
    if (c === 'natural') return { label: 'Natural', icon: '🌿' };
    if (c === 'tourism' || c === 'historic') return { label: 'Interés', icon: '🏛️' };
    if (c === 'amenity') return { label: 'Lugar', icon: '📍' };
    if (c === 'railway' || c === 'aeroway') return { label: 'Transporte', icon: '🚆' };
    if (c === 'place' || c === 'boundary') return { label: 'Localidad', icon: '🏙️' };
    return { label: 'Lugar', icon: '📍' };
  }

  /**
   * Detecta si el usuario ha escrito coordenadas directas ("38.0848, -0.9440" o "38.0848 -0.9440").
   */
  function parseDirectCoordinates(text) {
    const clean = String(text || '').trim();
    const m = clean.match(/^(-?\d{1,2}(?:\.\d+)?)\s*[,;\s]\s*(-?\d{1,3}(?:\.\d+)?)$/);
    if (!m) return null;
    const lat = parseFloat(m[1]);
    const lon = parseFloat(m[2]);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
    if (lat < -85 || lat > 85 || lon < -180 || lon > 180) return null;
    return {
      name: lat.toFixed(5) + ', ' + lon.toFixed(5),
      subtitle: 'Coordenadas geográficas directas (WGS84)',
      fullLabel: lat.toFixed(5) + ', ' + lon.toFixed(5),
      lat: lat,
      lon: lon,
      typeLabel: 'GPS',
      icon: '🎯',
      source: 'Directo'
    };
  }

  function normalizeNominatimItem(item) {
    const lat = parseFloat(item.lat);
    const lon = parseFloat(item.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;

    const addr = item.address || {};
    const displayParts = String(item.display_name || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean);

    // Construir título conciso y subtítulo geográfico limpio
    let primary = item.name || '';
    if (!primary && addr.road) {
      primary = addr.road + (addr.house_number ? (' ' + addr.house_number) : '');
    }
    if (!primary) {
      primary = displayParts[0] || (lat.toFixed(4) + ', ' + lon.toFixed(4));
    }

    const locality = addr.city || addr.town || addr.village || addr.municipality || addr.hamlet || '';
    const region = addr.province || addr.state_district || addr.state || '';
    const country = addr.country || '';

    const subParts = [];
    if (locality && locality.toLowerCase() !== primary.toLowerCase()) subParts.push(locality);
    if (region && region.toLowerCase() !== primary.toLowerCase() && region.toLowerCase() !== locality.toLowerCase()) {
      subParts.push(region);
    }
    if (country && country.toLowerCase() !== primary.toLowerCase()) subParts.push(country);

    const subtitle = subParts.length > 0
      ? subParts.join(', ')
      : displayParts.slice(1, 4).join(', ');

    const meta = resolveTypeMeta(item.type || item.addresstype, item.category || item.class);

    return {
      name: primary,
      subtitle: subtitle,
      fullLabel: subtitle ? (primary + ', ' + subtitle) : primary,
      lat: lat,
      lon: lon,
      typeLabel: meta.label,
      icon: meta.icon,
      source: 'Nominatim OSM'
    };
  }

  function normalizePhotonFeature(feat) {
    if (!feat || !feat.geometry || !Array.isArray(feat.geometry.coordinates)) return null;
    const lon = parseFloat(feat.geometry.coordinates[0]);
    const lat = parseFloat(feat.geometry.coordinates[1]);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;

    const p = feat.properties || {};
    let primary = p.name || '';
    if (!primary && p.street) {
      primary = p.street + (p.housenumber ? (' ' + p.housenumber) : '');
    }
    if (!primary) primary = p.city || p.state || p.country || (lat.toFixed(4) + ', ' + lon.toFixed(4));

    const subParts = [];
    if (p.street && p.name && p.street.toLowerCase() !== p.name.toLowerCase()) {
      subParts.push(p.street + (p.housenumber ? (' ' + p.housenumber) : ''));
    }
    const loc = p.city || p.district || p.county || '';
    if (loc && loc.toLowerCase() !== primary.toLowerCase()) subParts.push(loc);
    if (p.state && p.state.toLowerCase() !== primary.toLowerCase() && p.state.toLowerCase() !== loc.toLowerCase()) {
      subParts.push(p.state);
    }
    if (p.country && p.country.toLowerCase() !== primary.toLowerCase()) subParts.push(p.country);

    const meta = resolveTypeMeta(p.osm_value || p.type, p.osm_key);
    const subtitle = subParts.join(', ');

    return {
      name: primary,
      subtitle: subtitle,
      fullLabel: subtitle ? (primary + ', ' + subtitle) : primary,
      lat: lat,
      lon: lon,
      typeLabel: meta.label,
      icon: meta.icon,
      source: 'Photon OSM'
    };
  }

  function fetchJsonWithTimeout(url, signal, timeoutMs) {
    const ctrl = new AbortController();
    const onParentAbort = function () { ctrl.abort(); };
    if (signal) {
      if (signal.aborted) ctrl.abort();
      else signal.addEventListener('abort', onParentAbort, { once: true });
    }
    const timer = setTimeout(function () { ctrl.abort(); }, timeoutMs || 8000);
    return fetch(url, {
      method: 'GET',
      headers: { 'Accept': 'application/json' },
      signal: ctrl.signal
    })
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .finally(function () {
        clearTimeout(timer);
        if (signal) signal.removeEventListener('abort', onParentAbort);
      });
  }

  async function queryNominatim(query, limit, signal) {
    const now = Date.now();
    const waitMs = Math.max(0, MIN_NOMINATIM_INTERVAL_MS - (now - lastNominatimRequestAt));
    if (waitMs > 0) {
      await new Promise(function (resolve) { setTimeout(resolve, waitMs); });
    }
    if (signal && signal.aborted) throw new DOMException('Aborted', 'AbortError');

    lastNominatimRequestAt = Date.now();
    const base = (GW.CONFIG && GW.CONFIG.NOMINATIM_SEARCH_URL) || 'https://nominatim.openstreetmap.org/search';
    const url = base +
      '?format=jsonv2&addressdetails=1&limit=' + (limit || 7) +
      '&accept-language=es&q=' + encodeURIComponent(query);

    const raw = await fetchJsonWithTimeout(url, signal, 8000);
    if (!Array.isArray(raw)) return [];
    const out = [];
    for (let i = 0; i < raw.length; i++) {
      const item = normalizeNominatimItem(raw[i]);
      if (item) out.push(item);
    }
    return out;
  }

  async function queryPhotonFallback(query, limit, signal) {
    const base = (GW.CONFIG && GW.CONFIG.PHOTON_SEARCH_URL) || 'https://photon.komoot.io/api/';
    const url = base + '?limit=' + (limit || 7) + '&q=' + encodeURIComponent(query);
    const raw = await fetchJsonWithTimeout(url, signal, 7500);
    const feats = (raw && Array.isArray(raw.features)) ? raw.features : [];
    const out = [];
    for (let i = 0; i < feats.length; i++) {
      const item = normalizePhotonFeature(feats[i]);
      if (item) out.push(item);
    }
    return out;
  }

  /**
   * Busca direcciones, ciudades o lugares de todo el mundo usando Nominatim OSM (con fallback automático a Photon OSM).
   */
  async function searchPlaces(queryText, options) {
    const opts = options || {};
    const q = String(queryText || '').trim();
    if (q.length < 2) return { results: [], source: '', aborted: false };

    // 1. Coordenadas directas pegadas en el buscador
    const direct = parseDirectCoordinates(q);
    if (direct) {
      return { results: [direct], source: 'GPS directo', aborted: false };
    }

    // 2. Caché LRU en memoria
    const cacheKey = q.toLowerCase();
    if (queryCache.has(cacheKey)) {
      const cached = queryCache.get(cacheKey);
      queryCache.delete(cacheKey);
      queryCache.set(cacheKey, cached);
      return { results: cached.results, source: cached.source, aborted: false };
    }

    // Cancelar petición anterior si el usuario sigue escribiendo
    if (activeAbortController) {
      try { activeAbortController.abort(); } catch (e) { /* noop */ }
    }
    const ctrl = new AbortController();
    activeAbortController = ctrl;
    const limit = opts.limit || 7;

    try {
      let results = [];
      let usedSource = 'Nominatim OSM';

      try {
        results = await queryNominatim(q, limit, ctrl.signal);
      } catch (nomErr) {
        if (nomErr && nomErr.name === 'AbortError') {
          return { results: [], source: '', aborted: true };
        }
        // Respaldo transparente a Photon (también datos OpenStreetMap, sin límite estricto ni problemas de Referer en file://)
        console.warn('[Geocoder] Nominatim falló, usando respaldo Photon OSM:', nomErr && nomErr.message);
        results = await queryPhotonFallback(q, limit, ctrl.signal);
        usedSource = 'Photon OSM';
      }

      if (ctrl.signal.aborted) {
        return { results: [], source: '', aborted: true };
      }

      // Deduplicar resultados casi idénticos (< 150 m y mismo nombre)
      const dedup = [];
      for (let i = 0; i < results.length; i++) {
        const r = results[i];
        const dup = dedup.some(function (d) {
          return d.name.toLowerCase() === r.name.toLowerCase() &&
            Math.abs(d.lat - r.lat) < 0.0015 &&
            Math.abs(d.lon - r.lon) < 0.0015;
        });
        if (!dup) dedup.push(r);
      }

      if (queryCache.size >= MAX_QUERY_CACHE) {
        const oldest = queryCache.keys().next().value;
        queryCache.delete(oldest);
      }
      queryCache.set(cacheKey, { results: dedup, source: usedSource });

      return { results: dedup, source: usedSource, aborted: false };
    } catch (err) {
      if (err && err.name === 'AbortError') {
        return { results: [], source: '', aborted: true };
      }
      throw err;
    } finally {
      if (activeAbortController === ctrl) activeAbortController = null;
    }
  }

  function loadRecentPlaces() {
    try {
      const raw = localStorage.getItem(RECENT_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.slice(0, MAX_RECENTS) : [];
    } catch (e) {
      return [];
    }
  }

  function saveRecentPlace(place) {
    if (!place || !Number.isFinite(place.lat) || !Number.isFinite(place.lon)) return;
    const list = loadRecentPlaces().filter(function (p) {
      return !(Math.abs(p.lat - place.lat) < 0.0005 && Math.abs(p.lon - place.lon) < 0.0005);
    });
    list.unshift({
      name: place.name || place.fullLabel || (place.lat.toFixed(4) + ', ' + place.lon.toFixed(4)),
      subtitle: place.subtitle || '',
      fullLabel: place.fullLabel || place.name || '',
      lat: place.lat,
      lon: place.lon,
      typeLabel: place.typeLabel || 'Lugar',
      icon: place.icon || '📍'
    });
    try {
      localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(list.slice(0, MAX_RECENTS)));
    } catch (e) { /* noop */ }
  }

  function clearRecentPlaces() {
    try {
      localStorage.removeItem(RECENT_STORAGE_KEY);
    } catch (e) { /* noop */ }
  }

  GW.Sources = GW.Sources || {};
  GW.Sources.Geocoder = {
    searchPlaces: searchPlaces,
    parseDirectCoordinates: parseDirectCoordinates,
    loadRecentPlaces: loadRecentPlaces,
    saveRecentPlace: saveRecentPlace,
    clearRecentPlaces: clearRecentPlaces
  };
})(window.GeoWorld = window.GeoWorld || {});
