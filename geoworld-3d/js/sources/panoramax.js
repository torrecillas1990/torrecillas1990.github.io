// FUENTE DE FOTOS REALES A PIE DE CALLE: Panoramax STAC API (abierta, sin API key, CORS nativo)
// - Busca fotografías geolocalizadas alrededor del edificio seleccionado (instancia global + España).
// - Ordena las candidatas por distancia óptima a la fachada (6-38 m) y alineación del acimut de la cámara.
(function (GW) {
  'use strict';

  function fetchJsonWithTimeout(url, timeoutMs) {
    const ctrl = new AbortController();
    const timer = setTimeout(function () { ctrl.abort(); }, timeoutMs || 8500);
    return fetch(url, { signal: ctrl.signal })
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .finally(function () { clearTimeout(timer); });
  }

  function angleDiffDeg(a, b) {
    let d = ((a - b + 540) % 360) - 180;
    return Math.abs(d);
  }

  function extractAzimuth(props) {
    if (!props) return null;
    const direct = props['view:azimuth'];
    if (Number.isFinite(direct)) return ((direct % 360) + 360) % 360;
    const exif = props.exif || {};
    const gpsDir = parseFloat(exif['Exif.GPSInfo.GPSImgDirection']);
    if (Number.isFinite(gpsDir)) return ((gpsDir % 360) + 360) % 360;
    return null;
  }

  /**
   * Busca fotos de calle en Panoramax cercanas a (lat, lon) y las puntúa para proyectar sobre el edificio.
   */
  async function searchStreetPhotosNear(targetLat, targetLon, options) {
    const opts = options || {};
    const radiusM = opts.radiusMeters || 55;
    const limit = opts.limit || 18;

    const dLat = radiusM / 111320;
    const dLon = radiusM / Math.max(15000, 111320 * Math.cos(targetLat * Math.PI / 180));
    const bbox = [
      (targetLon - dLon).toFixed(6),
      (targetLat - dLat).toFixed(6),
      (targetLon + dLon).toFixed(6),
      (targetLat + dLat).toFixed(6)
    ].join(',');

    const endpoints = (GW.CONFIG && GW.CONFIG.PANORAMAX_ENDPOINTS) || [
      'https://api.panoramax.xyz/api/search',
      'https://panoramax.openstreetmap.es/api/search'
    ];

    let features = [];
    let usedEndpoint = '';
    for (let i = 0; i < endpoints.length; i++) {
      const url = endpoints[i] + '?bbox=' + encodeURIComponent(bbox) + '&limit=' + limit;
      try {
        const json = await fetchJsonWithTimeout(url, 8000);
        if (json && Array.isArray(json.features) && json.features.length > 0) {
          features = json.features;
          usedEndpoint = endpoints[i].indexOf('openstreetmap.es') !== -1 ? 'Panoramax ES' : 'Panoramax Global';
          break;
        }
      } catch (err) {
        console.warn('[Panoramax] Error en', endpoints[i], err && err.message ? err.message : err);
      }
    }

    if (features.length === 0) {
      return { photos: [], source: usedEndpoint || 'Panoramax' };
    }

    const metersPerLat = 111320;
    const metersPerLon = 111320 * Math.cos(targetLat * Math.PI / 180);
    const photos = [];

    for (let i = 0; i < features.length; i++) {
      const f = features[i];
      if (!f || !f.geometry || !Array.isArray(f.geometry.coordinates)) continue;
      const lon = f.geometry.coordinates[0];
      const lat = f.geometry.coordinates[1];
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;

      const assets = f.assets || {};
      const hdUrl = (assets.sd && assets.sd.href) || (assets.hd && assets.hd.href) || (assets.visual && assets.visual.href) || null;
      const thumbUrl = (assets.thumb && assets.thumb.href) || hdUrl;
      if (!hdUrl) continue;

      const dx = (targetLon - lon) * metersPerLon;
      const dz = -(targetLat - lat) * metersPerLat;
      const distM = Math.hypot(dx, dz);
      if (distM < 2.0 || distM > radiusM * 1.4) continue;

      const bearingToBuilding = GW.Geo.dirXZToAzimuth(dx, dz);
      const props = f.properties || {};
      const camAzimuth = extractAzimuth(props);
      const is360 = String(props['pers:interior_orientation'] && props['pers:interior_orientation'].field_of_view || '') === '360' ||
        String(props['geovisio:image_type'] || '').toLowerCase() === 'equirectangular';

      // Puntuación: preferir fotos planas (no 360) a 8-30 m apuntando al edificio
      let score = 100 - Math.abs(distM - 16) * 1.4;
      if (is360) score -= 22;
      if (camAzimuth !== null) {
        const diff = angleDiffDeg(camAzimuth, bearingToBuilding);
        score += Math.max(-45, 45 - diff * 0.75);
      }

      const dtStr = props.datetime ? String(props.datetime).slice(0, 10) : '';
      photos.push({
        id: f.id || ('px_' + i),
        lat: lat,
        lon: lon,
        distanceMeters: distM,
        azimuthDeg: camAzimuth !== null ? camAzimuth : bearingToBuilding,
        bearingToBuilding: bearingToBuilding,
        is360: is360,
        imageUrl: hdUrl,
        thumbUrl: thumbUrl,
        date: dtStr,
        score: score
      });
    }

    photos.sort(function (a, b) { return b.score - a.score; });
    return { photos: photos.slice(0, 8), source: usedEndpoint || 'Panoramax' };
  }

  /**
   * Consulta un lote de fotografías Panoramax en un radio amplio (~95m) para texturizar automáticamente
   * múltiples fachadas visibles de la calle actual.
   */
  async function searchAreaPhotos(centerLat, centerLon, options) {
    const opts = options || {};
    const radiusM = opts.radiusMeters || 95;
    const limit = opts.limit || 40;

    const dLat = radiusM / 111320;
    const dLon = radiusM / Math.max(15000, 111320 * Math.cos(centerLat * Math.PI / 180));
    const bbox = [
      (centerLon - dLon).toFixed(6),
      (centerLat - dLat).toFixed(6),
      (centerLon + dLon).toFixed(6),
      (centerLat + dLat).toFixed(6)
    ].join(',');

    const endpoints = (GW.CONFIG && GW.CONFIG.PANORAMAX_ENDPOINTS) || [
      'https://api.panoramax.xyz/api/search',
      'https://panoramax.openstreetmap.es/api/search'
    ];

    let features = [];
    let source = 'Panoramax';
    for (let i = 0; i < endpoints.length; i++) {
      const url = endpoints[i] + '?bbox=' + encodeURIComponent(bbox) + '&limit=' + limit;
      try {
        const json = await fetchJsonWithTimeout(url, 9000);
        if (json && Array.isArray(json.features) && json.features.length > 0) {
          features = json.features;
          source = endpoints[i].indexOf('openstreetmap.es') !== -1 ? 'Panoramax ES' : 'Panoramax Global';
          break;
        }
      } catch (e) { /* siguiente espejo */ }
    }

    const out = [];
    for (let i = 0; i < features.length; i++) {
      const f = features[i];
      if (!f || !f.geometry || !Array.isArray(f.geometry.coordinates)) continue;
      const lon = f.geometry.coordinates[0];
      const lat = f.geometry.coordinates[1];
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
      const assets = f.assets || {};
      const imgUrl = (assets.sd && assets.sd.href) || (assets.hd && assets.hd.href) || (assets.visual && assets.visual.href) || null;
      if (!imgUrl) continue;
      const props = f.properties || {};
      const az = extractAzimuth(props);
      if (az === null) continue;
      const is360 = String(props['pers:interior_orientation'] && props['pers:interior_orientation'].field_of_view || '') === '360' ||
        String(props['geovisio:image_type'] || '').toLowerCase() === 'equirectangular';
      if (is360) continue; // En lote preferimos fotos planas para proyectar fachadas limpias
      out.push({ id: f.id || ('pxb_' + i), lat: lat, lon: lon, azimuthDeg: az, imageUrl: imgUrl });
    }
    return { photos: out, source: source };
  }

  GW.Sources = GW.Sources || {};
  GW.Sources.Panoramax = {
    searchStreetPhotosNear: searchStreetPhotosNear,
    searchAreaPhotos: searchAreaPhotos
  };
})(window.GeoWorld = window.GeoWorld || {});
