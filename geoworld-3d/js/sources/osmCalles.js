// FUENTE 4: OpenStreetMap (Overpass API) — Calles, tipos de vía, anchos y nombres reales
(function (GW) {
  'use strict';

  const HIGHWAY_WIDTHS = {
    motorway: 12,
    trunk: 10,
    primary: 9,
    secondary: 8,
    tertiary: 7,
    residential: 5.5,
    unclassified: 5.5,
    living_street: 4.5,
    pedestrian: 4.5,
    service: 3.8,
    footway: 2.2,
    path: 1.8,
    steps: 2.2,
    cycleway: 2.4
  };

  function fetchWithTimeout(url, options, timeoutMs) {
    const ctrl = new AbortController();
    const timer = setTimeout(function () { ctrl.abort(); }, timeoutMs || 18000);
    const opts = Object.assign({}, options || {}, { signal: ctrl.signal });
    return fetch(url, opts).finally(function () { clearTimeout(timer); });
  }

  async function fetchOsmStreets(projection) {
    const b = projection.bounds;
    const bbox = b.minLat.toFixed(6) + ',' + b.minLon.toFixed(6) + ',' + b.maxLat.toFixed(6) + ',' + b.maxLon.toFixed(6);
    const query = '[out:json][timeout:20];(way["highway"](' + bbox + '););out body;>;out skel qt;';

    let data = null;
    let lastErr = null;
    for (let i = 0; i < GW.CONFIG.OVERPASS_ENDPOINTS.length; i++) {
      try {
        const res = await fetchWithTimeout(
          GW.CONFIG.OVERPASS_ENDPOINTS[i],
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
            body: 'data=' + encodeURIComponent(query)
          },
          18000
        );
        if (!res.ok) throw new Error('HTTP ' + res.status);
        data = await res.json();
        break;
      } catch (e) {
        lastErr = e;
      }
    }
    if (!data) throw lastErr || new Error('Overpass API no disponible');

    const nodeMap = new Map();
    const elements = data.elements || [];
    for (let i = 0; i < elements.length; i++) {
      if (elements[i].type === 'node') nodeMap.set(elements[i].id, elements[i]);
    }

    const streets = [];
    for (let i = 0; i < elements.length; i++) {
      const el = elements[i];
      if (el.type !== 'way' || !el.nodes || el.nodes.length < 2) continue;
      const tags = el.tags || {};
      const highway = tags.highway || 'residential';

      const points = [];
      for (let k = 0; k < el.nodes.length; k++) {
        const n = nodeMap.get(el.nodes[k]);
        if (n) points.push(projection.latLonToXZ(n.lat, n.lon));
      }
      if (points.length < 2) continue;

      const anyInside = points.some(function (p) { return projection.isInside(p.x, p.z, 30); });
      if (!anyInside) continue;

      const explicitWidth = parseFloat(String(tags.width || '').replace(/[^\d.]/g, ''));
      const width = Number.isFinite(explicitWidth) && explicitWidth > 1.2
        ? Math.min(20, explicitWidth)
        : (HIGHWAY_WIDTHS[highway] || 5.0);

      streets.push({
        id: 'st_' + el.id,
        name: tags.name || '',
        highway: highway,
        width: width,
        oneway: tags.oneway === 'yes',
        points: points
      });
    }

    return streets;
  }

  GW.Sources = GW.Sources || {};
  GW.Sources.OsmCalles = {
    fetchOsmStreets: fetchOsmStreets
  };
})(window.GeoWorld = window.GeoWorld || {});
