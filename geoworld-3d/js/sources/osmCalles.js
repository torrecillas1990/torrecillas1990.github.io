// FUENTE 4: OpenStreetMap (Overpass API) — Consulta combinada edificios+calles, topología y recorte limpio por sector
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

  let mirrorCursor = 0;
  const mirrorCooldownUntil = new Map();

  function fetchWithTimeout(url, options, timeoutMs, externalSignal) {
    const ctrl = new AbortController();
    const onExtAbort = function () { ctrl.abort(); };
    if (externalSignal) {
      if (externalSignal.aborted) ctrl.abort();
      else externalSignal.addEventListener('abort', onExtAbort, { once: true });
    }
    const timer = setTimeout(function () { ctrl.abort(); }, timeoutMs || 12000);
    const opts = Object.assign({}, options || {}, { signal: ctrl.signal });
    return fetch(url, opts).finally(function () {
      clearTimeout(timer);
      if (externalSignal) externalSignal.removeEventListener('abort', onExtAbort);
    });
  }

  /**
   * Ejecuta UNA sola petición Overpass para descargar edificios y calles juntos por sector,
   * rotando espejos saludables automáticamente y soportando cancelación real (AbortSignal).
   */
  async function fetchCombinedOverpass(projection, includeBuildings, signal) {
    const b = projection.bounds;
    const bbox = b.minLat.toFixed(6) + ',' + b.minLon.toFixed(6) + ',' + b.maxLat.toFixed(6) + ',' + b.maxLon.toFixed(6);

    const hydroQueryPart =
      'way["natural"~"^(water|coastline|beach|sand|shingle|bay)$"](' + bbox + ');' +
      'relation["natural"~"^(water|beach|bay)$"]["type"="multipolygon"](' + bbox + ');' +
      'way["waterway"~"^(river|canal|stream|riverbank|dock)$"](' + bbox + ');' +
      'relation["waterway"="riverbank"]["type"="multipolygon"](' + bbox + ');' +
      'way["landuse"~"^(reservoir|basin)$"](' + bbox + ');' +
      'relation["landuse"~"^(reservoir|basin)$"]["type"="multipolygon"](' + bbox + ');' +
      'way["leisure"="swimming_pool"](' + bbox + ');' +
      'way["man_made"~"^(pier|breakwater|groyne|quay|jetty)$"](' + bbox + ');' +
      'relation["man_made"~"^(pier|breakwater|quay)$"]["type"="multipolygon"](' + bbox + ');' +
      'way["leisure"="marina"](' + bbox + ');' +
      'relation["leisure"="marina"]["type"="multipolygon"](' + bbox + ');' +
      'way["harbour"](' + bbox + ');';

    const urbanNodesPart =
      'node["highway"~"^(traffic_signals|crossing|bus_stop)$"](' + bbox + ');' +
      'node["amenity"="bench"](' + bbox + ');';

    const landcoverPart =
      'way["landuse"~"^(forest|orchard|vineyard|farmland|meadow|grass|recreation_ground|village_green|quarry|brownfield|industrial|commercial|residential|cemetery)$"](' + bbox + ');' +
      'way["natural"~"^(wood|scrub|heath|grassland|bare_rock|scree|cliff|mud|wetland)$"](' + bbox + ');' +
      'way["leisure"~"^(park|garden|pitch|golf_course|nature_reserve)$"](' + bbox + ');' +
      'relation["landuse"~"^(forest|farmland|meadow|residential|industrial)$"]["type"="multipolygon"](' + bbox + ');' +
      'relation["natural"~"^(wood|scrub|bare_rock|wetland)$"]["type"="multipolygon"](' + bbox + ');' +
      'relation["leisure"~"^(park|nature_reserve)$"]["type"="multipolygon"](' + bbox + ');';

    const query = includeBuildings !== false
      ? '[out:json][timeout:25];(' +
          'way["building"](' + bbox + ');' +
          'way["building:part"](' + bbox + ');' +
          'relation["building"]["type"="multipolygon"](' + bbox + ');' +
          'way["highway"](' + bbox + ');' +
          hydroQueryPart +
          urbanNodesPart +
          landcoverPart +
        ');out body;>;out skel qt;'
      : '[out:json][timeout:20];(way["highway"](' + bbox + ');' + hydroQueryPart + urbanNodesPart + landcoverPart + ');out body;>;out skel qt;';

    const endpoints = GW.CONFIG.OVERPASS_ENDPOINTS;
    let lastErr = null;
    const startIdx = mirrorCursor % endpoints.length;
    mirrorCursor++;
    const now = Date.now();

    // Priorizar espejos saludables (no en cooldown), dejando los enfriados como último recurso
    const ordered = [];
    const cooled = [];
    for (let i = 0; i < endpoints.length; i++) {
      const ep = endpoints[(startIdx + i) % endpoints.length];
      const until = mirrorCooldownUntil.get(ep) || 0;
      if (now >= until) ordered.push(ep);
      else cooled.push(ep);
    }
    const candidates = ordered.concat(cooled);

    for (let attempt = 0; attempt < candidates.length; attempt++) {
      if (signal && signal.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      const endpoint = candidates[attempt];
      try {
        const res = await fetchWithTimeout(
          endpoint,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
            body: 'data=' + encodeURIComponent(query)
          },
          12000,
          signal
        );
        if (!res.ok) {
          if (res.status === 429 || res.status === 503 || res.status === 504) {
            mirrorCooldownUntil.set(endpoint, Date.now() + 45000);
          }
          throw new Error('HTTP ' + res.status);
        }
        mirrorCooldownUntil.delete(endpoint);
        return await res.json();
      } catch (e) {
        if (signal && signal.aborted) throw e;
        mirrorCooldownUntil.set(endpoint, Date.now() + 30000);
        lastErr = e;
      }
    }
    throw lastErr || new Error('Overpass API no disponible');
  }

  function parseOsmStreetsFromData(data, projection, clipToSectorBounds) {
    const nodeMap = new Map();
    const elements = (data && data.elements) || [];
    for (let i = 0; i < elements.length; i++) {
      if (elements[i].type === 'node') nodeMap.set(elements[i].id, elements[i]);
    }

    const rawStreets = [];
    for (let i = 0; i < elements.length; i++) {
      const el = elements[i];
      if (el.type !== 'way' || !el.tags || !el.tags.highway || !el.nodes || el.nodes.length < 2) continue;
      const tags = el.tags;
      const highway = tags.highway || 'residential';

      const points = [];
      const nodeIds = [];
      for (let k = 0; k < el.nodes.length; k++) {
        const nid = el.nodes[k];
        const n = nodeMap.get(nid);
        if (n) {
          points.push(projection.latLonToXZ(n.lat, n.lon));
          nodeIds.push(nid);
        }
      }
      if (points.length < 2) continue;

      const explicitWidth = parseFloat(String(tags.width || '').replace(/[^\d.]/g, ''));
      const width = Number.isFinite(explicitWidth) && explicitWidth > 1.2
        ? Math.min(20, explicitWidth)
        : (HIGHWAY_WIDTHS[highway] || 5.0);

      let onewayDir = 0;
      if (tags.oneway === 'yes' || tags.oneway === '1' || tags.oneway === 'true' || tags.junction === 'roundabout') {
        onewayDir = 1;
      } else if (tags.oneway === '-1' || tags.oneway === 'reverse') {
        onewayDir = -1;
      }

      const maxspeedParsed = parseInt(String(tags.maxspeed || '').replace(/[^\d]/g, ''), 10);
      const maxspeedKmh = Number.isFinite(maxspeedParsed) && maxspeedParsed >= 10 && maxspeedParsed <= 120
        ? maxspeedParsed
        : null;

      rawStreets.push({
        id: 'st_' + el.id,
        name: tags.name || '',
        highway: highway,
        width: width,
        oneway: onewayDir !== 0,
        onewayDir: onewayDir,
        lanes: parseInt(tags.lanes, 10) || (onewayDir !== 0 ? 1 : 2),
        maxspeedKmh: maxspeedKmh,
        bridge: Boolean(tags.bridge && tags.bridge !== 'no'),
        tunnel: Boolean(tags.tunnel && tags.tunnel !== 'no'),
        layer: parseInt(tags.layer, 10) || 0,
        nodeIds: nodeIds,
        points: points
      });
    }

    if (clipToSectorBounds) {
      return clipStreetsToBounds(rawStreets, projection.bounds, projection.key || '0,0');
    }
    return rawStreets.filter(function (st) {
      return st.points.some(function (p) { return projection.isInside(p.x, p.z, 30); });
    });
  }

  /**
   * Recorta cada calle exactamente a los bordes del sector [minX,maxX]x[minZ,maxZ],
   * generando IDs deterministas compartidos ('bnd_x_z') en los puntos de cruce entre sectores
   * para que el grafo de tráfico/peatones conecte sin cortes de un sector a otro.
   */
  function clipStreetsToBounds(streets, bounds, sectorKey) {
    const out = [];
    const eps = 1e-4;

    function boundaryNodeId(x, z) {
      return 'bnd_' + Math.round(x * 4) + '_' + Math.round(z * 4);
    }

    for (let s = 0; s < streets.length; s++) {
      const st = streets[s];
      const pts = st.points;
      const nids = st.nodeIds || [];
      let curPts = [];
      let curIds = [];
      let pieceIdx = 0;

      function flushPiece() {
        if (curPts.length >= 2) {
          out.push({
            id: st.id + '_' + sectorKey + '_' + (pieceIdx++),
            origId: st.id,
            name: st.name,
            highway: st.highway,
            width: st.width,
            oneway: st.oneway,
            onewayDir: st.onewayDir,
            lanes: st.lanes,
            maxspeedKmh: st.maxspeedKmh,
            bridge: Boolean(st.bridge),
            tunnel: Boolean(st.tunnel),
            layer: st.layer || 0,
            nodeIds: curIds,
            points: curPts
          });
        }
        curPts = [];
        curIds = [];
      }

      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        const clipped = GW.Geo.clipSegmentToBounds(a.x, a.z, b.x, b.z, bounds);
        if (!clipped) {
          flushPiece();
          continue;
        }

        // Evitar duplicar un segmento exactamente colineal sobre el borde máximo (regla semiabierta)
        const midX = (clipped.x0 + clipped.x1) * 0.5;
        const midZ = (clipped.z0 + clipped.z1) * 0.5;
        if (midX >= bounds.maxX - 1e-5 || midZ >= bounds.maxZ - 1e-5) {
          flushPiece();
          continue;
        }

        const id0 = clipped.t0 <= eps ? nids[i] : boundaryNodeId(clipped.x0, clipped.z0);
        const id1 = clipped.t1 >= 1 - eps ? nids[i + 1] : boundaryNodeId(clipped.x1, clipped.z1);

        if (curPts.length === 0) {
          curPts.push({ x: clipped.x0, z: clipped.z0 });
          curIds.push(id0);
        } else {
          const last = curPts[curPts.length - 1];
          if (Math.hypot(last.x - clipped.x0, last.z - clipped.z0) > 0.2) {
            flushPiece();
            curPts.push({ x: clipped.x0, z: clipped.z0 });
            curIds.push(id0);
          }
        }
        curPts.push({ x: clipped.x1, z: clipped.z1 });
        curIds.push(id1);

        if (clipped.t1 < 1 - eps) {
          flushPiece();
        }
      }
      flushPiece();
    }

    return out;
  }

  async function fetchOsmStreets(projection, options) {
    const opts = options || {};
    const data = opts.prefetchedOsmData || await fetchCombinedOverpass(projection, false);
    return parseOsmStreetsFromData(data, projection, Boolean(opts.clipToSectorBounds));
  }

  /**
   * Extrae nodos reales de mobiliario y señalización urbana de la respuesta Overpass:
   * semáforos (traffic_signals), pasos de cebra (crossing), paradas de bus (bus_stop) y bancos (bench).
   */
  function parseOsmUrbanNodesFromData(data, projection) {
    const out = { trafficSignals: [], crossings: [], busStops: [], benches: [] };
    if (!data || !data.elements || !projection) return out;
    const b = projection.bounds;
    const elements = data.elements;

    for (let i = 0; i < elements.length; i++) {
      const el = elements[i];
      if (el.type !== 'node' || !el.tags) continue;
      const hw = el.tags.highway;
      const am = el.tags.amenity;
      if (hw !== 'traffic_signals' && hw !== 'crossing' && hw !== 'bus_stop' && am !== 'bench') continue;

      const xz = projection.latLonToXZ(el.lat, el.lon);
      if (xz.x < b.minX || xz.x >= b.maxX || xz.z < b.minZ || xz.z >= b.maxZ) continue;

      if (hw === 'traffic_signals') {
        out.trafficSignals.push({ id: el.id, x: xz.x, z: xz.z });
      } else if (hw === 'crossing') {
        out.crossings.push({
          id: el.id,
          x: xz.x,
          z: xz.z,
          isZebra: el.tags.crossing !== 'unmarked'
        });
      } else if (hw === 'bus_stop') {
        out.busStops.push({ id: el.id, x: xz.x, z: xz.z, name: el.tags.name || 'Parada Bus' });
      } else if (am === 'bench') {
        out.benches.push({ id: el.id, x: xz.x, z: xz.z });
      }
    }
    return out;
  }

  GW.Sources = GW.Sources || {};
  GW.Sources.OsmCalles = {
    fetchCombinedOverpass: fetchCombinedOverpass,
    parseOsmStreetsFromData: parseOsmStreetsFromData,
    parseOsmUrbanNodesFromData: parseOsmUrbanNodesFromData,
    clipStreetsToBounds: clipStreetsToBounds,
    fetchOsmStreets: fetchOsmStreets
  };
})(window.GeoWorld = window.GeoWorld || {});
