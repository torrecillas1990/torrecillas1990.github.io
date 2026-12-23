// FUENTE 1: Catastro INSPIRE WFS (BU.BUILDINGPART + FotoFachada) + Fallback OSM sin Z-fighting
(function (GW) {
  'use strict';

  let wfsFailedUntil = 0;

  function fetchWithTimeout(url, options, timeoutMs, externalSignal) {
    const ctrl = new AbortController();
    const onExtAbort = function () { ctrl.abort(); };
    if (externalSignal) {
      if (externalSignal.aborted) ctrl.abort();
      else externalSignal.addEventListener('abort', onExtAbort, { once: true });
    }
    const timer = setTimeout(function () { ctrl.abort(); }, timeoutMs || 15000);
    const opts = Object.assign({}, options || {}, { signal: ctrl.signal });
    return fetch(url, opts).finally(function () {
      clearTimeout(timer);
      if (externalSignal) externalSignal.removeEventListener('abort', onExtAbort);
    });
  }

  async function fetchCatastroBuildings(projection, options) {
    const opts = options || {};
    const useCorsRelay = opts.useCorsRelay !== false;

    if (opts.prefetchedCatastroBuildings && opts.prefetchedCatastroBuildings.length > 0) {
      const catBlds = opts.prefetchedCatastroBuildings;
      if (opts.prefetchedOsmData) {
        const osmHints = parseOsmBuildingsFromData(opts.prefetchedOsmData, projection);
        enrichCatastroBuildingsWithOsm(catBlds, osmHints);
      }
      return {
        buildings: catBlds,
        sourceName: 'Catastro INSPIRE WFS',
        usedFallback: false
      };
    }

    if (useCorsRelay && !opts.skipWfsFetch && Date.now() >= wfsFailedUntil && isProjectionInSpain(projection)) {
      try {
        const catastroBuildings = await fetchFromCatastroWFS(projection);
        if (catastroBuildings.length > 0) {
          if (opts.prefetchedOsmData) {
            const osmHints = parseOsmBuildingsFromData(opts.prefetchedOsmData, projection);
            enrichCatastroBuildingsWithOsm(catastroBuildings, osmHints);
          }
          return {
            buildings: catastroBuildings,
            sourceName: 'Catastro INSPIRE WFS',
            usedFallback: false
          };
        }
      } catch (err) {
        wfsFailedUntil = Date.now() + 60000;
        console.warn('[Catastro WFS] No accesible desde navegador, usando OSM (datos Catastro importados):', err.message);
      }
    }

    const osmBuildings = opts.prefetchedOsmData
      ? parseOsmBuildingsFromData(opts.prefetchedOsmData, projection)
      : await fetchBuildingsFromOverpass(projection);
    return {
      buildings: osmBuildings,
      sourceName: isProjectionInSpain(projection) ? 'OSM / Catastro' : 'OSM Global',
      usedFallback: true
    };
  }

  /**
   * Intenta descargar Catastro WFS en paralelo con el resto de fuentes, con timeout corto y carrera de relés CORS.
   */
  function isProjectionInSpain(projection) {
    if (!projection || !projection.bounds || !GW.Geo || !GW.Geo.isInsideSpain) return true;
    const b = projection.bounds;
    return GW.Geo.isInsideSpain((b.minLat + b.maxLat) * 0.5, (b.minLon + b.maxLon) * 0.5);
  }

  async function tryFetchCatastroWfsParallel(projection, useCorsRelay, signal) {
    if (!useCorsRelay || Date.now() < wfsFailedUntil || !isProjectionInSpain(projection)) return null;
    if (signal && signal.aborted) return null;
    try {
      const blds = await fetchFromCatastroWFS(projection, signal);
      return blds && blds.length > 0 ? blds : null;
    } catch (err) {
      if (signal && signal.aborted) return null;
      wfsFailedUntil = Date.now() + 60000;
      console.warn('[Catastro WFS] Fallback rápido a OSM:', err.message);
      return null;
    }
  }

  async function fetchFromCatastroWFS(projection, signal) {
    const utm = projection.getUTMBBox();
    const bboxParam = utm.minE.toFixed(2) + ',' + utm.minN.toFixed(2) + ',' + utm.maxE.toFixed(2) + ',' + utm.maxN.toFixed(2);
    const srsParam = 'EPSG::' + utm.epsg;

    const rawUrl =
      GW.CONFIG.CATASTRO_WFS_URL +
      '?service=wfs&version=2&request=getfeature' +
      '&typenames=BU.BUILDINGPART' +
      '&bbox=' + encodeURIComponent(bboxParam) +
      '&srsname=' + encodeURIComponent(srsParam);

    const timeoutMs = GW.CONFIG.CATASTRO_WFS_TIMEOUT_MS || 5000;
    const candidateUrls = [rawUrl].concat(
      GW.CONFIG.CORS_RELAYS.map(function (fn) { return fn(rawUrl); })
    );

    // Probar los candidatos en paralelo y quedarnos con el primero que responda XML válido (cero esperas encadenadas!)
    const attempts = candidateUrls.map(function (url) {
      return fetchWithTimeout(url, {}, timeoutMs, signal).then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.text();
      }).then(function (xmlText) {
        if (xmlText.indexOf('BuildingPart') === -1 && xmlText.indexOf('Building') === -1) {
          throw new Error('XML sin BuildingPart');
        }
        return parseCatastroGML(xmlText, projection, utm.zone);
      });
    });

    return firstFulfilled(attempts);
  }

  function firstFulfilled(promises) {
    return new Promise(function (resolve, reject) {
      let rejectedCount = 0;
      let lastErr = null;
      if (!promises || promises.length === 0) {
        reject(new Error('Sin endpoints WFS'));
        return;
      }
      for (let i = 0; i < promises.length; i++) {
        promises[i].then(resolve, function (err) {
          lastErr = err;
          rejectedCount++;
          if (rejectedCount === promises.length) {
            reject(lastErr || new Error('Catastro WFS bloqueado por CORS'));
          }
        });
      }
    });
  }

  function buildCatastroFotoUrl(rc) {
    if (!rc) return null;
    const raw = GW.CONFIG.CATASTRO_FOTO_URL + '?ReferenciaCatastral=' + encodeURIComponent(rc);
    return GW.CONFIG.CORS_RELAYS[0](raw);
  }

  function parseCatastroGML(xmlText, projection, utmZone) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(xmlText, 'application/xml');
    if (doc.getElementsByTagName('parsererror')[0]) {
      throw new Error('XML GML de Catastro malformado');
    }

    let featureNodes = Array.from(doc.getElementsByTagNameNS('*', 'BuildingPart'));
    if (featureNodes.length === 0) {
      featureNodes = Array.from(doc.getElementsByTagNameNS('*', 'Building'));
    }

    const buildings = [];
    let idx = 0;

    for (let f = 0; f < featureNodes.length; f++) {
      const node = featureNodes[f];
      const localId = getFirstTextNS(node, 'localId') || ('CAT_' + idx);
      const rc = extractRC14(localId);

      const floorsRaw = getFirstTextNS(node, 'numberOfFloorsAboveGround');
      const nature = (getFirstTextNS(node, 'constructionNature') || '').toLowerCase();
      if (nature.indexOf('pool') !== -1) continue;
      if (floorsRaw !== null && parseInt(floorsRaw, 10) === 0) continue;

      const floors = Math.max(1, parseInt(floorsRaw || '2', 10) || 2);
      const polygons = Array.from(node.getElementsByTagNameNS('*', 'Polygon'));

      for (let pIdx = 0; pIdx < polygons.length; pIdx++) {
        const poly = polygons[pIdx];
        const extNode = poly.getElementsByTagNameNS('*', 'exterior')[0];
        if (!extNode) continue;
        const extPosList = extNode.getElementsByTagNameNS('*', 'posList')[0];
        if (!extPosList) continue;

        const outerRaw = parsePosListToXZ(extPosList.textContent, projection, utmZone);
        let outerRing = GW.Geo.cleanPolygonRing(outerRaw, 0.15);
        if (outerRing.length < 3) continue;
        outerRing = GW.Geo.ensureWinding(outerRing, true);
        const area = Math.abs(GW.Geo.signedAreaXZ(outerRing));
        if (area < 6) continue;

        const holes = [];
        const intNodes = Array.from(poly.getElementsByTagNameNS('*', 'interior'));
        for (let hIdx = 0; hIdx < intNodes.length; hIdx++) {
          const posNode = intNodes[hIdx].getElementsByTagNameNS('*', 'posList')[0];
          if (!posNode) continue;
          let holeRing = GW.Geo.cleanPolygonRing(parsePosListToXZ(posNode.textContent, projection, utmZone), 0.15);
          if (holeRing.length >= 3 && Math.abs(GW.Geo.signedAreaXZ(holeRing)) >= 2) {
            holes.push(GW.Geo.ensureWinding(holeRing, false));
          }
        }

        const centroidXZ = computeCentroidXZ(outerRing);
        const centroidLL = projection.xzToLatLon(centroidXZ.x, centroidXZ.z);
        const heightMeters = computeBuildingHeight(floors, null);

        buildings.push({
          id: localId + '_' + (idx++),
          rc: rc,
          source: 'catastro',
          name: rc ? ('Parcela ' + rc) : ('Edificio Catastro #' + idx),
          use: getFirstTextNS(node, 'currentUse') || 'Urbano / Residencial',
          floors: floors,
          heightMeters: heightMeters,
          areaM2: Math.round(area),
          outerRing: outerRing,
          holes: holes,
          fotoFachadaUrl: buildCatastroFotoUrl(rc),
          centroid: { x: centroidXZ.x, z: centroidXZ.z, lat: centroidLL.lat, lon: centroidLL.lon }
        });
      }
    }

    return buildings;
  }

  function getFirstTextNS(parent, localName) {
    const el = parent.getElementsByTagNameNS('*', localName)[0];
    return el && el.textContent ? el.textContent.trim() : null;
  }

  function extractRC14(localId) {
    if (!localId) return null;
    const match = String(localId).match(/([0-9A-Z]{14})/i);
    return match ? match[1].toUpperCase() : null;
  }

  function parsePosListToXZ(text, projection, utmZone) {
    const nums = text.trim().split(/\s+/).map(Number).filter(Number.isFinite);
    const pts = [];
    for (let i = 0; i + 1 < nums.length; i += 2) {
      const a = nums[i];
      const b = nums[i + 1];
      let lat, lon;
      if (Math.abs(a) > 1000 && Math.abs(b) > 1000) {
        const easting = a < b ? a : b;
        const northing = a < b ? b : a;
        const ll = GW.Geo.utmToLatLon(easting, northing, utmZone, true);
        lat = ll.lat;
        lon = ll.lon;
      } else if (a > 25 && a < 46) {
        lat = a;
        lon = b;
      } else {
        lon = a;
        lat = b;
      }
      pts.push(projection.latLonToXZ(lat, lon));
    }
    return pts;
  }

  async function fetchBuildingsFromOverpass(projection) {
    const b = projection.bounds;
    const bbox = b.minLat.toFixed(6) + ',' + b.minLon.toFixed(6) + ',' + b.maxLat.toFixed(6) + ',' + b.maxLon.toFixed(6);

    const query =
      '[out:json][timeout:25];(' +
      'way["building"](' + bbox + ');' +
      'way["building:part"](' + bbox + ');' +
      'relation["building"]["type"="multipolygon"](' + bbox + ');' +
      ');out body;>;out skel qt;';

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
          20000
        );
        if (!res.ok) throw new Error('HTTP ' + res.status);
        data = await res.json();
        break;
      } catch (e) {
        lastErr = e;
      }
    }
    if (!data) throw lastErr || new Error('Overpass API no disponible');
    return parseOsmBuildingsFromData(data, projection);
  }

  function parseOsmBuildingsFromData(data, projection) {
    const nodeMap = new Map();
    const wayMap = new Map();
    const elements = data.elements || [];
    for (let i = 0; i < elements.length; i++) {
      const el = elements[i];
      if (el.type === 'node') nodeMap.set(el.id, el);
      else if (el.type === 'way') wayMap.set(el.id, el);
    }

    const usedRelationWayIds = new Set();
    const wholeBuildings = [];
    const buildingParts = [];

    // 1. Multipolígonos con patios de luces
    for (let i = 0; i < elements.length; i++) {
      const el = elements[i];
      if (el.type !== 'relation' || !el.members) continue;
      const outerWays = [];
      const innerWays = [];
      for (let m = 0; m < el.members.length; m++) {
        const mem = el.members[m];
        if (mem.type !== 'way') continue;
        const w = wayMap.get(mem.ref);
        if (!w || !w.nodes) continue;
        usedRelationWayIds.add(w.id);
        if (mem.role === 'inner') innerWays.push(w.nodes);
        else outerWays.push(w.nodes);
      }
      const outerRings = stitchWaysToRings(outerWays, nodeMap, projection);
      const innerRings = stitchWaysToRings(innerWays, nodeMap, projection);
      for (let r = 0; r < outerRings.length; r++) {
        const bld = buildNormalizedOsmBuilding('rel_' + el.id + '_' + r, el.tags || {}, outerRings[r], innerRings, projection, false);
        if (bld) wholeBuildings.push(bld);
      }
    }

    // 2. Ways simples (separando building vs building:part para evitar solapes / Z-fighting)
    for (let i = 0; i < elements.length; i++) {
      const el = elements[i];
      if (el.type !== 'way' || !el.tags || (!el.tags.building && !el.tags['building:part']) || !el.nodes || el.nodes.length < 4) continue;
      const isPart = Boolean(el.tags['building:part']);
      if (usedRelationWayIds.has(el.id) && !isPart) continue;

      const rawPts = [];
      for (let k = 0; k < el.nodes.length; k++) {
        const n = nodeMap.get(el.nodes[k]);
        if (n) rawPts.push(projection.latLonToXZ(n.lat, n.lon));
      }
      const bld = buildNormalizedOsmBuilding((isPart ? 'part_' : 'way_') + el.id, el.tags, rawPts, [], projection, isPart);
      if (!bld) continue;
      if (isPart) buildingParts.push(bld);
      else wholeBuildings.push(bld);
    }

    // 3. Deduplicación y herencia semántica (Catastro en OSM):
    // Si un "building" padre contiene uno o más "building:part", heredamos primero sus tags semánticos
    // (nombre, amenity, building, office, historic, shop, color...) a cada parte antes de descartar la carcasa padre.
    const filteredParents = wholeBuildings.filter(function (parent) {
      const pBox = GW.Geo.computeBBoxXZ(parent.outerRing);
      let hasChildPart = false;
      for (let i = 0; i < buildingParts.length; i++) {
        const part = buildingParts[i];
        const cx = part.centroid.x;
        const cz = part.centroid.z;
        if (cx >= pBox.minX && cx <= pBox.maxX && cz >= pBox.minZ && cz <= pBox.maxZ) {
          if (GW.Geo.pointInPolygonXZ(cx, cz, parent.outerRing)) {
            hasChildPart = true;
            inheritSemanticTags(parent, part);
          }
        }
      }
      return !hasChildPart;
    });

    return filteredParents.concat(buildingParts);
  }

  function stitchWaysToRings(wayNodeLists, nodeMap, projection) {
    const rings = [];
    const unused = wayNodeLists.map(function (list) { return list.slice(); });

    while (unused.length > 0) {
      let chain = unused.shift();
      let changed = true;
      while (changed && chain[0] !== chain[chain.length - 1]) {
        changed = false;
        for (let i = 0; i < unused.length; i++) {
          const seg = unused[i];
          const end = chain[chain.length - 1];
          if (seg[0] === end) {
            chain = chain.concat(seg.slice(1));
            unused.splice(i, 1);
            changed = true;
            break;
          } else if (seg[seg.length - 1] === end) {
            chain = chain.concat(seg.slice(0, -1).reverse());
            unused.splice(i, 1);
            changed = true;
            break;
          }
        }
      }

      if (chain.length >= 4) {
        const pts = [];
        for (let k = 0; k < chain.length; k++) {
          const n = nodeMap.get(chain[k]);
          if (n) pts.push(projection.latLonToXZ(n.lat, n.lon));
        }
        if (pts.length >= 3) rings.push(pts);
      }
    }
    return rings;
  }

  function buildNormalizedOsmBuilding(id, tags, rawOuter, rawHoles, projection, isPart) {
    let outerRing = GW.Geo.cleanPolygonRing(rawOuter, 0.15);
    if (outerRing.length < 3) return null;
    outerRing = GW.Geo.ensureWinding(outerRing, true);

    const area = Math.abs(GW.Geo.signedAreaXZ(outerRing));
    if (area < 6) return null;

    const holes = [];
    for (let i = 0; i < rawHoles.length; i++) {
      let h = GW.Geo.cleanPolygonRing(rawHoles[i], 0.15);
      if (h.length >= 3 && Math.abs(GW.Geo.signedAreaXZ(h)) >= 2) {
        holes.push(GW.Geo.ensureWinding(h, false));
      }
    }

    const parsedLevels = parseFloat(tags['building:levels'] || tags['levels']);
    const parsedHeight = parseFloat(String(tags['height'] || '').replace(/[^\d.]/g, ''));

    const floors = Number.isFinite(parsedLevels) && parsedLevels > 0
      ? Math.round(parsedLevels)
      : Number.isFinite(parsedHeight) && parsedHeight > 2
        ? Math.max(1, Math.round(parsedHeight / GW.CONFIG.DEFAULT_FLOOR_HEIGHT))
        : inferFloorsFromTag(tags);

    const heightMeters = computeBuildingHeight(
      floors,
      Number.isFinite(parsedHeight) && parsedHeight > 2 ? parsedHeight : null
    );

    const rc = extractRC14(tags['ref:ES:catastro'] || tags['catastro:ref'] || tags['ref'] || '');
    const centroidXZ = computeCentroidXZ(outerRing);
    const centroidLL = projection.xzToLatLon(centroidXZ.x, centroidXZ.z);
    const addr = tags['addr:street']
      ? (tags['addr:street'] + (tags['addr:housenumber'] ? ' ' + tags['addr:housenumber'] : ''))
      : null;

    const semanticTags = extractSemanticTags(tags);

    return {
      id: id,
      rc: rc,
      isPart: Boolean(isPart),
      source: 'osm',
      name: tags.name || addr || (rc ? ('Ref. ' + rc) : ('Edificio ' + id)),
      hasExplicitName: Boolean(tags.name),
      use: (tags.building && tags.building !== 'yes') ? tags.building : (isPart ? 'Volumen / Parte' : 'Residencial'),
      tags: semanticTags,
      buildingColour: tags['building:colour'] || null,
      buildingMaterial: tags['building:material'] || null,
      floors: floors,
      heightMeters: heightMeters,
      areaM2: Math.round(area),
      outerRing: outerRing,
      holes: holes,
      fotoFachadaUrl: buildCatastroFotoUrl(rc),
      centroid: { x: centroidXZ.x, z: centroidXZ.z, lat: centroidLL.lat, lon: centroidLL.lon }
    };
  }

  const SEMANTIC_KEYS = [
    'building', 'building:part', 'amenity', 'office', 'government',
    'shop', 'tourism', 'historic', 'religion', 'building:colour', 'building:material',
    'roof:shape', 'roof:height', 'roof:orientation', 'roof:colour', 'roof:material'
  ];

  function extractSemanticTags(rawTags) {
    const out = {};
    if (!rawTags) return out;
    for (let i = 0; i < SEMANTIC_KEYS.length; i++) {
      const k = SEMANTIC_KEYS[i];
      if (rawTags[k] != null && rawTags[k] !== '') out[k] = rawTags[k];
    }
    return out;
  }

  function inheritSemanticTags(parent, child) {
    if (!parent || !child) return;
    if (!child.tags) child.tags = {};
    const pTags = parent.tags || {};
    for (let i = 0; i < SEMANTIC_KEYS.length; i++) {
      const k = SEMANTIC_KEYS[i];
      if ((!child.tags[k] || child.tags[k] === 'yes') && pTags[k] && pTags[k] !== 'yes') {
        child.tags[k] = pTags[k];
      }
    }
    if (!child.hasExplicitName && parent.hasExplicitName) {
      child.name = parent.name;
      child.hasExplicitName = true;
    }
    if (!child.buildingColour && parent.buildingColour) child.buildingColour = parent.buildingColour;
    if (!child.buildingMaterial && parent.buildingMaterial) child.buildingMaterial = parent.buildingMaterial;
  }

  function enrichCatastroBuildingsWithOsm(catastroBuildings, osmBuildings) {
    if (!catastroBuildings || !osmBuildings || osmBuildings.length === 0) return;
    const osmWithBoxes = osmBuildings.map(function (ob) {
      return { b: ob, box: GW.Geo.computeBBoxXZ(ob.outerRing) };
    });

    for (let i = 0; i < catastroBuildings.length; i++) {
      const cb = catastroBuildings[i];
      if (!cb.tags) cb.tags = {};
      const cx = cb.centroid.x;
      const cz = cb.centroid.z;

      for (let j = 0; j < osmWithBoxes.length; j++) {
        const entry = osmWithBoxes[j];
        const bb = entry.box;
        if (cx >= bb.minX && cx <= bb.maxX && cz >= bb.minZ && cz <= bb.maxZ) {
          if (GW.Geo.pointInPolygonXZ(cx, cz, entry.b.outerRing)) {
            inheritSemanticTags(entry.b, cb);
            if (entry.b.hasExplicitName) cb.name = entry.b.name;
            break;
          }
        }
      }
    }
  }

  function inferFloorsFromTag(tags) {
    const b = String(tags.building || tags['building:part'] || '').toLowerCase();
    if (b === 'church' || b === 'cathedral') return 5;
    if (b === 'apartments' || b === 'commercial' || b === 'hotel') return 4;
    if (b === 'house' || b === 'detached' || b === 'terrace') return 2;
    if (b === 'garage' || b === 'shed' || b === 'kiosk' || b === 'roof') return 1;
    return 3;
  }

  function computeBuildingHeight(floors, explicitMeters) {
    if (explicitMeters && explicitMeters >= 2.5) return explicitMeters;
    return GW.CONFIG.GROUND_FLOOR_EXTRA + floors * GW.CONFIG.DEFAULT_FLOOR_HEIGHT;
  }

  function computeCentroidXZ(ring) {
    let sx = 0, sz = 0;
    for (let i = 0; i < ring.length; i++) {
      sx += ring[i].x;
      sz += ring[i].z;
    }
    return { x: sx / ring.length, z: sz / ring.length };
  }

  GW.Sources = GW.Sources || {};
  GW.Sources.Catastro = {
    fetchCatastroBuildings: fetchCatastroBuildings,
    tryFetchCatastroWfsParallel: tryFetchCatastroWfsParallel,
    parseOsmBuildingsFromData: parseOsmBuildingsFromData
  };
})(window.GeoWorld = window.GeoWorld || {});
