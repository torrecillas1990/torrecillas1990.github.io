// MOTOR PBR DE FACHADAS PROCEDURALES ARQUITECTÓNICAS (100% Canvas 2D + Three.js r147)
// - Clasifica automáticamente cada edificio (OSM + Catastro + nombre español + geometría) en 12 tipologías:
//   Ayuntamiento, Gubernamental, Iglesia/Templo, Teatro/Auditorio, Oficinas, Comercial/Hotel,
//   Almacén/Nave, Casa Unifamiliar, Residencial (6 estilos), Educativo/Sanitario, Palacio Histórico y Garaje.
// - Distingue fachada principal ('front': portales, marquesinas, balcones consistoriales, rosetones, portones)
//   de fachadas laterales ('side') y medianeras estrechas ('blind').
// - Genera y cachea (LRU) mapas PBR completos: Diffuse, Roughness, Bump y Emissive nocturno.
(function (GW) {
  'use strict';

  const MAX_MATERIAL_CACHE = 220;
  const materialCache = new Map();
  let currentGlobalWindowGlow = 0.0;

  // Catálogo oficial de tipologías arquitectónicas (usado por el motor y el inspector 3D)
  const ARCH_TYPES = {
    townhall: {
      label: 'Ayuntamiento / Consistorial',
      variants: [
        { name: 'Piedra Dorada Clásica', wall: '#e2d2b5', base: '#c4b191', trim: '#b09872', accent: '#7f1d1d', window: '#1e2f42', shutter: '#4f3b2c', roof: '#a25c42', metalness: 0.14 },
        { name: 'Neoclásico Ocre-Crema', wall: '#ead5a8', base: '#cbb896', trim: '#f2ead8', accent: '#1d4ed8', window: '#223344', shutter: '#3b5244', roof: '#9a543c', metalness: 0.12 }
      ]
    },
    government: {
      label: 'Edificio Gubernamental',
      variants: [
        { name: 'Piedra Caliza Institucional', wall: '#dfd8cb', base: '#b5afa2', trim: '#c7beae', accent: '#6b7280', window: '#1d2d3d', shutter: '#475569', roof: '#7c6f64', metalness: 0.16 },
        { name: 'Ladrillo y Piedra Blanca', wall: '#b85c42', base: '#cdc6b8', trim: '#ebe5d8', accent: '#8c3b28', window: '#1c2b3a', shutter: '#334155', roof: '#64748b', metalness: 0.14 },
        { name: 'Travertino Administrativo', wall: '#d8d3c8', base: '#9b968d', trim: '#b8b2a6', accent: '#334155', window: '#1b3145', shutter: '#475569', roof: '#78716c', metalness: 0.22 }
      ]
    },
    church: {
      label: 'Iglesia / Templo',
      variants: [
        { name: 'Piedra Arenisca Gótica', wall: '#d2bf9f', base: '#ae9b7d', trim: '#bfa882', accent: '#8c7656', window: '#1f2b48', shutter: '#3e2c20', roof: '#985c42', metalness: 0.08 },
        { name: 'Caliza Barroca Clara', wall: '#e3d8c4', base: '#bfb39d', trim: '#cbbda4', accent: '#9a8c74', window: '#242f4a', shutter: '#4a3525', roof: '#a96245', metalness: 0.08 },
        { name: 'Ermita Mediterránea', wall: '#efeae0', base: '#b9ad99', trim: '#d5c7b0', accent: '#8d5b3e', window: '#253548', shutter: '#543c2c', roof: '#b56343', metalness: 0.06 }
      ]
    },
    theatre: {
      label: 'Teatro / Auditorio',
      variants: [
        { name: 'Teatro Clásico Histórico', wall: '#e6d4b8', base: '#9e8c72', trim: '#d4af37', accent: '#7f1d1d', window: '#231f2e', shutter: '#5c1a1a', roof: '#7c3f38', metalness: 0.18 },
        { name: 'Auditorio Contemporáneo', wall: '#d9d4cb', base: '#374151', trim: '#94a3b8', accent: '#b45309', window: '#17293c', shutter: '#1f2937', roof: '#475569', metalness: 0.28 }
      ]
    },
    office: {
      label: 'Edificio de Oficinas',
      variants: [
        { name: 'Muro Cortina Azul', wall: '#3c5772', base: '#243447', trim: '#94a3b8', accent: '#60a5fa', window: '#2a567a', shutter: '#cbd5e1', roof: '#475569', metalness: 0.58 },
        { name: 'Cristal Grafito y Lamas', wall: '#2f3742', base: '#1e242c', trim: '#64748b', accent: '#94a3b8', window: '#1f3344', shutter: '#475569', roof: '#334155', metalness: 0.55 },
        { name: 'Hormigón y Bandas Cristal', wall: '#d1d5db', base: '#6b7280', trim: '#9ca3af', accent: '#3b82f6', window: '#1f3b54', shutter: '#64748b', roof: '#64748b', metalness: 0.36 },
        { name: 'Bronce Corporativo', wall: '#6c5c4c', base: '#3d342b', trim: '#a89682', accent: '#d6bfa6', window: '#2c3d47', shutter: '#8c7a68', roof: '#57534e', metalness: 0.52 }
      ]
    },
    commercial: {
      label: 'Comercial / Hotel',
      variants: [
        { name: 'Comercio Urbano Toldos', wall: '#e8dcc8', base: '#c4b49c', trim: '#b49c7d', accent: '#b91c1c', window: '#223648', shutter: '#4d6150', roof: '#a45d43', metalness: 0.16 },
        { name: 'Hotel Urbano Elegante', wall: '#e9e4db', base: '#57534e', trim: '#c4b59d', accent: '#0f766e', window: '#1d3245', shutter: '#44403c', roof: '#64748b', metalness: 0.22 },
        { name: 'Galería Acristalada', wall: '#d6dbe0', base: '#334155', trim: '#94a3b8', accent: '#2563eb', window: '#203b54', shutter: '#475569', roof: '#475569', metalness: 0.32 }
      ]
    },
    warehouse: {
      label: 'Almacén / Nave Industrial',
      variants: [
        { name: 'Chapa Metálica Gris-Azul', wall: '#adb6bf', base: '#7c848c', trim: '#3b5978', accent: '#2563eb', window: '#2a3744', shutter: '#64748b', roof: '#7c8791', metalness: 0.42 },
        { name: 'Hormigón Prefabricado', wall: '#c7c5be', base: '#8a8880', trim: '#b45309', accent: '#d97706', window: '#293440', shutter: '#57534e', roof: '#8c8a82', metalness: 0.18 },
        { name: 'Nave Ladrillo Industrial', wall: '#9f523e', base: '#6e6a64', trim: '#4b5563', accent: '#374151', window: '#23303d', shutter: '#374151', roof: '#6b7280', metalness: 0.20 }
      ]
    },
    house: {
      label: 'Casa Unifamiliar',
      variants: [
        { name: 'Casa Mediterránea Blanca', wall: '#f2efe8', base: '#c4b8a6', trim: '#d9d2c5', accent: '#2563eb', window: '#223a4d', shutter: '#2f658a', roof: '#b86240', metalness: 0.06 },
        { name: 'Casa Tradicional Ocre', wall: '#e6c592', base: '#b0916d', trim: '#c7a476', accent: '#9a3412', window: '#243445', shutter: '#4d684c', roof: '#a8573a', metalness: 0.06 },
        { name: 'Adosado Moderno', wall: '#e4e7eb', base: '#64748b', trim: '#94a3b8', accent: '#334155', window: '#1c2f40', shutter: '#334155', roof: '#525b66', metalness: 0.14 },
        { name: 'Casa Rústica Piedra', wall: '#cbbca5', base: '#8f816d', trim: '#9c8b74', accent: '#6b4423', window: '#23303d', shutter: '#6b4423', roof: '#9a5338', metalness: 0.05 }
      ]
    },
    residential: {
      label: 'Edificio Residencial',
      variants: [
        { name: 'Ensanche Clásico', wall: '#e8d9c0', base: '#c2b097', trim: '#b59d7e', accent: '#4d6451', window: '#22364a', shutter: '#4d6451', roof: '#a65e44', metalness: 0.12 },
        { name: 'Ladrillo Caravista', wall: '#b86043', base: '#9e8f80', trim: '#d6cbbd', accent: '#8c432b', window: '#203244', shutter: '#4b5563', roof: '#9c563f', metalness: 0.10 },
        { name: 'Mediterráneo Costero', wall: '#f0ece3', base: '#d4cbbd', trim: '#e2dbd0', accent: '#3b82f6', window: '#254259', shutter: '#d8d2c7', roof: '#b36746', metalness: 0.14 },
        { name: 'Contemporáneo Urbano', wall: '#d8dce0', base: '#5a636e', trim: '#9ba3ad', accent: '#a16207', window: '#1c2e40', shutter: '#334155', roof: '#64748b', metalness: 0.22 },
        { name: 'Residencial Ocre 70-80', wall: '#d8b789', base: '#a69682', trim: '#c4ab8a', accent: '#6b5344', window: '#213344', shutter: '#6b5344', roof: '#9e5c44', metalness: 0.12 },
        { name: 'Casco Antiguo Tradicional', wall: '#dfa888', base: '#9c8d7c', trim: '#c7a48a', accent: '#5a3d2e', window: '#22303f', shutter: '#5c4033', roof: '#a3563a', metalness: 0.08 }
      ]
    },
    education_health: {
      label: 'Educativo / Sanitario',
      variants: [
        { name: 'Sanitario Blanco-Azul', wall: '#e8edf2', base: '#94a3b8', trim: '#38bdf8', accent: '#0284c7', window: '#1e3a52', shutter: '#64748b', roof: '#64748b', metalness: 0.22 },
        { name: 'Campus Ladrillo-Hormigón', wall: '#c4795b', base: '#9e9a92', trim: '#d6d2c9', accent: '#475569', window: '#1f3344', shutter: '#475569', roof: '#78716c', metalness: 0.16 }
      ]
    },
    historic_palace: {
      label: 'Palacio / Monumento',
      variants: [
        { name: 'Palacio Renacentista', wall: '#d9c6a3', base: '#b39f7d', trim: '#c4ae86', accent: '#6b4f35', window: '#1f2d3b', shutter: '#4a3525', roof: '#9a583d', metalness: 0.10 },
        { name: 'Casona Almagra-Piedra', wall: '#b85c4a', base: '#c9bba5', trim: '#dfd3be', accent: '#7c2d12', window: '#1d2b38', shutter: '#423026', roof: '#944e36', metalness: 0.10 }
      ]
    },
    garage_shed: {
      label: 'Garaje / Anexo',
      variants: [
        { name: 'Garaje Revoco Metálico', wall: '#d5d2cb', base: '#8c8982', trim: '#6b7280', accent: '#475569', window: '#25313d', shutter: '#475569', roof: '#78716c', metalness: 0.22 },
        { name: 'Caseta Ladrillo', wall: '#b87a5e', base: '#7d7369', trim: '#9c8c7c', accent: '#57534e', window: '#25313d', shutter: '#57534e', roof: '#985940', metalness: 0.12 }
      ]
    }
  };

  const NAMED_COLORS = {
    white: '#f0ede6', ivory: '#efe8d8', cream: '#ede2cb', beige: '#dfd0b8',
    yellow: '#e6c97a', ochre: '#d9a85c', orange: '#d98a54', terracotta: '#c26b4a',
    red: '#b55645', brown: '#9a6f52', pink: '#dfb0a8', salmon: '#de9e84',
    grey: '#bfc4ca', gray: '#bfc4ca', silver: '#cfd4da', darkgrey: '#6b7280',
    black: '#3a4048', blue: '#6b94b8', green: '#8fa88b', sand: '#dfc9a4'
  };

  function hashString(str) {
    let h = 2166136261;
    const s = String(str || '');
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return Math.abs(h);
  }

  function parseOsmColor(raw) {
    if (!raw) return null;
    const s = String(raw).trim().toLowerCase();
    if (/^#[0-9a-f]{6}$/.test(s)) return s;
    if (/^#[0-9a-f]{3}$/.test(s)) {
      return '#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3];
    }
    if (NAMED_COLORS[s]) return NAMED_COLORS[s];
    return null;
  }

  function blendHex(hexA, hexB, t) {
    const a = new THREE.Color(hexA);
    const b = new THREE.Color(hexB);
    a.lerp(b, t);
    return '#' + a.getHexString();
  }

  /**
   * Clasifica semánticamente un edificio usando tags OSM, Catastro INSPIRE, nombre español y geometría.
   */
  function classifyBuilding(bld) {
    const tags = bld.tags || {};
    const bTag = String(tags.building || tags['building:part'] || bld.use || '').toLowerCase();
    const amenity = String(tags.amenity || '').toLowerCase();
    const office = String(tags.office || '').toLowerCase();
    const gov = String(tags.government || '').toLowerCase();
    const shop = String(tags.shop || '').toLowerCase();
    const tourism = String(tags.tourism || '').toLowerCase();
    const historic = String(tags.historic || '').toLowerCase();
    const religion = String(tags.religion || '').toLowerCase();
    const material = String(tags['building:material'] || bld.buildingMaterial || '').toLowerCase();
    const catUse = String(bld.use || '').toLowerCase();
    const nameNorm = normalizeAccents(String(bld.name || '')).toLowerCase();

    let type = null;

    // 1. Ayuntamiento / Casa Consistorial
    if (
      amenity === 'townhall' || bTag === 'townhall' || gov === 'municipality' || gov === 'local' ||
      /\b(ayuntamiento|casa consistorial|consistorio|ajuntament|concello|udaletxea)\b/.test(nameNorm)
    ) {
      type = 'townhall';
    }
    // 2. Iglesias, Catedrales, Ermitas, Conventos
    else if (
      bTag === 'church' || bTag === 'cathedral' || bTag === 'chapel' || bTag === 'monastery' ||
      bTag === 'convent' || bTag === 'basilica' || bTag === 'shrine' || bTag === 'mosque' || bTag === 'synagogue' ||
      amenity === 'place_of_worship' || religion !== '' || historic === 'church' ||
      /\b(iglesia|catedral|ermita|basilica|parroquia|convento|monasterio|capilla|santuario|colegiata|mezquita|sinagoga)\b/.test(nameNorm)
    ) {
      type = 'church';
    }
    // 3. Teatros, Auditorios, Cines, Óperas
    else if (
      bTag === 'theatre' || bTag === 'theater' || bTag === 'cinema' || bTag === 'auditorium' ||
      amenity === 'theatre' || amenity === 'cinema' || amenity === 'arts_centre' ||
      /\b(teatro|auditorio|cine|opera|coliseo|circo|filmoteca|palacio de congresos)\b/.test(nameNorm)
    ) {
      type = 'theatre';
    }
    // 4. Edificios Gubernamentales / Institucionales
    else if (
      bTag === 'government' || bTag === 'civic' || bTag === 'public' || bTag === 'courthouse' ||
      office === 'government' || office === 'administrative' || office === 'diplomatic' ||
      gov !== '' || amenity === 'courthouse' || amenity === 'police' || amenity === 'fire_station' ||
      amenity === 'post_office' || amenity === 'embassy' || amenity === 'public_building' ||
      /\b(ministerio|juzgado|audiencia|diputacion|delegacion|subdelegacion|hacienda|tesoreria|seguridad social|policia|guardia civil|bomberos|correos|registro civil|notaria|generalitat|gobierno|consejeria|conselleria|senado|congreso|parlamento)\b/.test(nameNorm)
    ) {
      type = 'government';
    }
    // 5. Palacios, Museos, Monumentos Históricos
    else if (
      historic === 'palace' || historic === 'castle' || historic === 'manor' || historic === 'monument' ||
      tourism === 'museum' || tourism === 'gallery' || bTag === 'museum' || bTag === 'castle' || bTag === 'palace' ||
      /\b(palacio|museo|alcazar|castillo|casa palacio|fundacion|casino antiguo|lonja|monumento)\b/.test(nameNorm)
    ) {
      type = 'historic_palace';
    }
    // 6. Educativo / Sanitario / Biblioteca
    else if (
      bTag === 'school' || bTag === 'university' || bTag === 'college' || bTag === 'hospital' || bTag === 'kindergarten' ||
      amenity === 'school' || amenity === 'university' || amenity === 'college' || amenity === 'hospital' ||
      amenity === 'clinic' || amenity === 'library' || amenity === 'kindergarten' ||
      /\b(colegio|instituto|ceip|ies |universidad|facultad|escuela|hospital|centro de salud|ambulatorio|clinica|biblioteca|conservatorio)\b/.test(nameNorm)
    ) {
      type = 'education_health';
    }
    // 7. Edificios de Oficinas
    else if (
      bTag === 'office' || office !== '' || catUse.indexOf('office') !== -1 || catUse.indexOf('oficina') !== -1 ||
      amenity === 'bank' ||
      /\b(oficina|torre |edificio corporativo|banco|caja |bbva|santander|caixabank|sabadell|ibercaja|sede |business|despacho|consultor)\b/.test(nameNorm)
    ) {
      type = 'office';
    }
    // 8. Almacenes / Naves Industriales
    else if (
      bTag === 'warehouse' || bTag === 'industrial' || bTag === 'factory' || bTag === 'hangar' ||
      bTag === 'manufacture' || bTag === 'storage_tank' || bTag === 'farm_auxiliary' || bTag === 'barn' ||
      catUse.indexOf('industrial') !== -1 || catUse.indexOf('agricult') !== -1 ||
      /\b(almacen|nave |fabrica|taller |industrial|logistica|cochera|deposito|silo|bodega industrial)\b/.test(nameNorm)
    ) {
      type = 'warehouse';
    }
    // 9. Comercial / Hotel / Supermercado / Mercado
    else if (
      bTag === 'commercial' || bTag === 'retail' || bTag === 'supermarket' || bTag === 'hotel' || bTag === 'kiosk' ||
      shop !== '' || tourism === 'hotel' || tourism === 'hostel' || tourism === 'guest_house' ||
      amenity === 'marketplace' || amenity === 'restaurant' || amenity === 'cafe' ||
      catUse.indexOf('retail') !== -1 || catUse.indexOf('commerce') !== -1 || catUse.indexOf('comerc') !== -1 ||
      /\b(hotel|hostal|mercadona|carrefour|lidl|aldi|dia |consum|hiper|supermercado|mercado|centro comercial|galeria|corte ingles|tienda|comercial|restaurante|farmacia)\b/.test(nameNorm)
    ) {
      type = 'commercial';
    }
    // 10. Garajes / Casetas / Anexos
    else if (
      bTag === 'garage' || bTag === 'garages' || bTag === 'shed' || bTag === 'carport' ||
      bTag === 'hut' || bTag === 'cabin' || bTag === 'roof' || bTag === 'outbuilding' ||
      /\b(garaje|caseta|trastero|aparcamiento|cobertizo)\b/.test(nameNorm)
    ) {
      type = 'garage_shed';
    }
    // 11. Casas Unifamiliares / Adosadas
    else if (
      bTag === 'house' || bTag === 'detached' || bTag === 'semidetached_house' ||
      bTag === 'terrace' || bTag === 'villa' || bTag === 'bungalow' || bTag === 'farm' ||
      /\b(chalet|villa |casa )\b/.test(nameNorm)
    ) {
      type = 'house';
    }
    // 12. Edificios Residenciales explícitos
    else if (bTag === 'apartments' || bTag === 'residential' || bTag === 'dormitory') {
      type = 'residential';
    }
    // 13. Heurísticas arquitectónicas inteligentes cuando solo viene building=yes o Catastro genérico
    else {
      if (catUse.indexOf('public') !== -1) {
        type = 'government';
      } else if (bld.floors === 1 && bld.areaM2 < 45) {
        type = 'garage_shed';
      } else if (bld.floors <= 2 && bld.areaM2 >= 520) {
        type = 'warehouse';
      } else if (bld.floors <= 2 && bld.areaM2 <= 185) {
        type = 'house';
      } else if (bld.floors >= 7 && bld.areaM2 >= 650 && material === 'glass') {
        type = 'office';
      } else if (bld.floors === 1 && bld.areaM2 >= 185 && bld.areaM2 < 520) {
        type = 'commercial';
      } else {
        type = 'residential';
      }
    }

    // Selección determinista de variante visual (respetando building:material si existe)
    const def = ARCH_TYPES[type] || ARCH_TYPES.residential;
    const h = hashString(bld.id || bld.name || '0');
    let variantIdx = h % def.variants.length;

    if (type === 'residential') {
      if (material === 'brick') variantIdx = 1;
      else if (material === 'glass' || material === 'concrete') variantIdx = 3;
      else if (material === 'stone') variantIdx = 5;
      else if (bld.floors >= 6 && (h % 3 === 0)) variantIdx = 2; // costero/moderno frecuente en bloques altos
    } else if (type === 'office') {
      if (material === 'concrete') variantIdx = 2;
      else if (material === 'glass') variantIdx = h % 2;
    } else if (type === 'warehouse') {
      if (material === 'brick') variantIdx = 2;
      else if (material === 'concrete') variantIdx = 1;
      else if (material === 'metal') variantIdx = 0;
    }

    const variant = def.variants[variantIdx];
    const osmColor = parseOsmColor(tags['building:colour'] || bld.buildingColour);
    const effectiveWall = osmColor ? blendHex(variant.wall, osmColor, 0.58) : variant.wall;

    return {
      type: type,
      typeLabel: def.label,
      variantIdx: variantIdx,
      variantName: variant.name,
      palette: Object.assign({}, variant, { wall: effectiveWall }),
      osmColor: osmColor
    };
  }

  function normalizeAccents(str) {
    return str.normalize ? str.normalize('NFD').replace(/[\u0300-\u036f]/g, '') : str;
  }

  function getTypeCatalogList() {
    const out = [];
    const keys = Object.keys(ARCH_TYPES);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      out.push({
        type: k,
        label: ARCH_TYPES[k].label,
        variantCount: ARCH_TYPES[k].variants.length
      });
    }
    return out;
  }

  function resolveStyleOverride(typeKey, variantIdx, osmColor) {
    const def = ARCH_TYPES[typeKey] || ARCH_TYPES.residential;
    const safeIdx = ((variantIdx || 0) % def.variants.length + def.variants.length) % def.variants.length;
    const variant = def.variants[safeIdx];
    const effectiveWall = osmColor ? blendHex(variant.wall, osmColor, 0.58) : variant.wall;
    return {
      type: typeKey in ARCH_TYPES ? typeKey : 'residential',
      typeLabel: def.label,
      variantIdx: safeIdx,
      variantName: variant.name,
      palette: Object.assign({}, variant, { wall: effectiveWall }),
      osmColor: osmColor || null
    };
  }

  function quantizeFloors(floors) {
    const f = Math.max(1, Math.min(12, Math.round(floors || 3)));
    if (f <= 6) return f;
    if (f <= 8) return 8;
    return 10;
  }

  function quantizeBays(wallLenMeters, type) {
    const bayStep = (type === 'office' || type === 'warehouse') ? 3.8 : (type === 'church' ? 4.2 : 3.0);
    const raw = Math.max(1, Math.min(10, Math.round(wallLenMeters / bayStep)));
    if (raw <= 4) return raw;
    if (raw <= 6) return 6;
    return 8;
  }

  /**
   * Obtiene (o genera y cachea en LRU) el material PBR procedural para una pared concreta.
   * @param {object} styleInfo - resultado de classifyBuilding / resolveStyleOverride
   * @param {number} floors
   * @param {number} wallLenMeters
   * @param {'front'|'side'|'blind'} wallRole
   */
  function getFacadeMaterial(styleInfo, floors, wallLenMeters, wallRole) {
    const qFloors = quantizeFloors(floors);
    const qBays = quantizeBays(wallLenMeters, styleInfo.type);
    const role = wallRole || 'front';
    const pal = styleInfo.palette;

    const key = styleInfo.type + '_' + styleInfo.variantIdx + '_' + pal.wall + '_' + qFloors + '_' + qBays + '_' + role;
    if (materialCache.has(key)) {
      const hit = materialCache.get(key);
      // Refrescar LRU
      materialCache.delete(key);
      materialCache.set(key, hit);
      return hit;
    }

    const texSet = renderProceduralFacadeTextures(styleInfo.type, styleInfo.variantIdx, pal, qFloors, qBays, role);
    const mat = new THREE.MeshStandardMaterial({
      map: texSet.diffuse,
      roughnessMap: texSet.roughness,
      bumpMap: texSet.bump,
      bumpScale: styleInfo.type === 'warehouse' || styleInfo.type === 'church' ? 0.12 : 0.08,
      emissiveMap: texSet.emissive,
      emissive: new THREE.Color(styleInfo.type === 'office' ? 0xe8f3ff : 0xffca7a),
      emissiveIntensity: currentGlobalWindowGlow,
      roughness: 1.0,
      metalness: pal.metalness != null ? pal.metalness : 0.14,
      vertexColors: true
    });
    mat.userData.shared = true;

    // Guardar en caché sin destruir materiales aún en uso en escena; la poda segura ocurre al desmontar sectores
    materialCache.set(key, mat);
    return mat;
  }

  function disposeMaterialAndTextures(mat) {
    if (!mat) return;
    const slots = ['map', 'roughnessMap', 'bumpMap', 'emissiveMap'];
    for (let i = 0; i < slots.length; i++) {
      const tex = mat[slots[i]];
      if (tex) {
        const img = tex.image;
        tex.dispose();
        if (img && typeof HTMLCanvasElement !== 'undefined' && img instanceof HTMLCanvasElement) {
          img.width = 0;
          img.height = 0;
        }
        mat[slots[i]] = null;
      }
    }
    mat.dispose();
  }

  /**
   * Libera de GPU y RAM todos los materiales de fachadas procedurales que ya no usa ningún edificio montado.
   */
  function pruneUnusedMaterials(activeMaterialSet, maxKeepUnused) {
    const keepUnused = maxKeepUnused != null ? maxKeepUnused : 18;
    const unusedKeys = [];
    materialCache.forEach(function (mat, k) {
      if (!activeMaterialSet || !activeMaterialSet.has(mat)) {
        unusedKeys.push(k);
      }
    });
    let disposedCount = 0;
    while (unusedKeys.length > keepUnused) {
      const victimKey = unusedKeys.shift();
      const victimMat = materialCache.get(victimKey);
      materialCache.delete(victimKey);
      disposeMaterialAndTextures(victimMat);
      disposedCount++;
    }
    return disposedCount;
  }

  /**
   * Destruye por completo todos los materiales y texturas de fachadas procedurales (llamar solo con worldRoot vacío).
   */
  function purgeAll() {
    let count = 0;
    materialCache.forEach(function (mat) {
      disposeMaterialAndTextures(mat);
      count++;
    });
    materialCache.clear();
    return count;
  }

  function getCacheSize() {
    return materialCache.size;
  }

  function setGlobalWindowGlow(intensity) {
    const val = Math.max(0, Math.min(1.3, intensity));
    currentGlobalWindowGlow = val;
    materialCache.forEach(function (mat) {
      mat.emissiveIntensity = val;
    });
  }

  // ===========================================================================
  // MOTOR DE DIBUJO PROCEDURAL PBR (Diffuse + Roughness + Bump + Emissive)
  // ===========================================================================
  function renderProceduralFacadeTextures(type, variantIdx, pal, floors, bays, role) {
    const W = Math.max(128, Math.min(512, bays * 64));
    const H = Math.max(128, Math.min(512, floors * 64));

    const diffC = document.createElement('canvas'); diffC.width = W; diffC.height = H;
    const roughC = document.createElement('canvas'); roughC.width = W; roughC.height = H;
    const bumpC = document.createElement('canvas'); bumpC.width = W; bumpC.height = H;
    const emiC = document.createElement('canvas'); emiC.width = W; emiC.height = H;

    const ctx = {
      d: diffC.getContext('2d'),
      r: roughC.getContext('2d'),
      b: bumpC.getContext('2d'),
      e: emiC.getContext('2d'),
      W: W,
      H: H,
      floors: floors,
      bays: bays,
      role: role,
      pal: pal,
      variantIdx: variantIdx
    };

    // Base limpia
    ctx.d.fillStyle = pal.wall; ctx.d.fillRect(0, 0, W, H);
    ctx.r.fillStyle = '#e0e0e0'; ctx.r.fillRect(0, 0, W, H);
    ctx.b.fillStyle = '#888888'; ctx.b.fillRect(0, 0, W, H);
    ctx.e.fillStyle = '#000000'; ctx.e.fillRect(0, 0, W, H);

    // Medianera ciega estrecha (sin repetir portales ni ventanas irreales en aristas < 2.8m)
    if (role === 'blind') {
      drawStuccoNoise(ctx, 220);
      drawPlinthBase(ctx, Math.min(H * 0.25, 36), pal.base);
      drawCorniceTop(ctx, Math.max(4, H * 0.025), pal.trim);
      return finalizeTextureSet(diffC, roughC, bumpC, emiC);
    }

    switch (type) {
      case 'townhall': drawTownhallFacade(ctx); break;
      case 'government': drawGovernmentFacade(ctx); break;
      case 'church': drawChurchFacade(ctx); break;
      case 'theatre': drawTheatreFacade(ctx); break;
      case 'office': drawOfficeFacade(ctx); break;
      case 'commercial': drawCommercialFacade(ctx); break;
      case 'warehouse': drawWarehouseFacade(ctx); break;
      case 'house': drawHouseFacade(ctx); break;
      case 'education_health': drawEducationHealthFacade(ctx); break;
      case 'historic_palace': drawHistoricPalaceFacade(ctx); break;
      case 'garage_shed': drawGarageShedFacade(ctx); break;
      default: drawResidentialFacade(ctx); break;
    }

    return finalizeTextureSet(diffC, roughC, bumpC, emiC);
  }

  function finalizeTextureSet(diffC, roughC, bumpC, emiC) {
    const diffuse = new THREE.CanvasTexture(diffC);
    diffuse.encoding = THREE.sRGBEncoding;
    diffuse.anisotropy = 8;

    const roughness = new THREE.CanvasTexture(roughC);
    roughness.anisotropy = 4;

    const bump = new THREE.CanvasTexture(bumpC);
    bump.anisotropy = 4;

    const emissive = new THREE.CanvasTexture(emiC);
    emissive.encoding = THREE.sRGBEncoding;

    return { diffuse: diffuse, roughness: roughness, bump: bump, emissive: emissive };
  }

  // ---- Primitivas reutilizables de albañilería y carpintería ----
  function drawStuccoNoise(ctx, count) {
    const { d, W, H } = ctx;
    for (let i = 0; i < count; i++) {
      const gx = (i * 73) % W;
      const gy = (i * 139) % H;
      d.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.032)' : 'rgba(255,255,255,0.036)';
      d.fillRect(gx, gy, 7 + (i % 5), 4 + (i % 4));
    }
  }

  function drawAshlarStone(ctx, blockH, blockW) {
    const { d, b, r, W, H } = ctx;
    const bh = Math.max(10, blockH || 16);
    const bw = Math.max(18, blockW || 34);
    r.fillStyle = '#ebebeb';
    r.fillRect(0, 0, W, H);
    let rowIdx = 0;
    for (let y = 0; y < H; y += bh) {
      const offset = (rowIdx % 2) * (bw * 0.5);
      for (let x = -bw; x < W + bw; x += bw) {
        const tone = ((rowIdx * 17 + Math.round(x) * 31) & 7) - 3;
        d.fillStyle = tone >= 0 ? 'rgba(255,255,255,' + (tone * 0.015) + ')' : 'rgba(0,0,0,' + (-tone * 0.018) + ')';
        d.fillRect(x + offset + 1, y + 1, bw - 2, bh - 2);
      }
      d.fillStyle = 'rgba(0,0,0,0.14)';
      d.fillRect(0, y, W, 1.5);
      b.fillStyle = '#484848';
      b.fillRect(0, y, W, 1.8);
      for (let x = -bw; x < W + bw; x += bw) {
        d.fillRect(x + offset, y, 1.4, bh);
        b.fillRect(x + offset, y, 1.6, bh);
      }
      rowIdx++;
    }
  }

  function drawBrickPattern(ctx, brickH, brickW) {
    const { d, b, r, W, H } = ctx;
    const bh = Math.max(5, brickH || 7);
    const bw = Math.max(12, brickW || 18);
    r.fillStyle = '#e8e8e8';
    r.fillRect(0, 0, W, H);
    let row = 0;
    for (let y = 0; y < H; y += bh) {
      const off = (row % 2) * (bw * 0.5);
      for (let x = -bw; x < W + bw; x += bw) {
        const v = ((row * 13 + Math.round(x) * 7) % 5) - 2;
        d.fillStyle = v > 0 ? 'rgba(255,220,190,0.08)' : 'rgba(40,12,6,0.09)';
        d.fillRect(x + off + 1, y + 1, bw - 2, bh - 1.5);
      }
      d.fillStyle = 'rgba(225,215,200,0.34)';
      d.fillRect(0, y, W, 1.2);
      b.fillStyle = '#505050';
      b.fillRect(0, y, W, 1.3);
      for (let x = -bw; x < W + bw; x += bw) {
        d.fillRect(x + off, y, 1.1, bh);
      }
      row++;
    }
  }

  function drawPlinthBase(ctx, heightPx, color) {
    const { d, b, W, H } = ctx;
    d.fillStyle = color;
    d.fillRect(0, H - heightPx, W, heightPx);
    d.fillStyle = 'rgba(0,0,0,0.14)';
    d.fillRect(0, H - heightPx - 2, W, 3);
    b.fillStyle = '#d8d8d8';
    b.fillRect(0, H - heightPx - 2, W, 3);
  }

  function drawCorniceTop(ctx, heightPx, color) {
    const { d, b, W } = ctx;
    d.fillStyle = color;
    d.fillRect(0, 0, W, heightPx);
    d.fillStyle = 'rgba(0,0,0,0.22)';
    d.fillRect(0, heightPx, W, Math.max(2, heightPx * 0.35));
    b.fillStyle = '#ffffff';
    b.fillRect(0, 0, W, heightPx);
  }

  function drawWindowPane(ctx, x, y, w, h, opts) {
    const { d, r, b, e, pal } = ctx;
    const o = opts || {};

    // Marco exterior / contraventanas
    if (o.shutters) {
      const shW = Math.max(3, w * 0.28);
      d.fillStyle = o.shutterColor || pal.shutter;
      d.fillRect(x - shW, y, shW - 1, h);
      d.fillRect(x + w + 1, y, shW - 1, h);
      b.fillStyle = '#c4c4c4';
      b.fillRect(x - shW, y, shW - 1, h);
      b.fillRect(x + w + 1, y, shW - 1, h);
    } else if (o.framePad) {
      const fp = o.framePad;
      d.fillStyle = o.frameColor || pal.trim;
      d.fillRect(x - fp, y - fp, w + fp * 2, h + fp * 2);
      b.fillStyle = '#d4d4d4';
      b.fillRect(x - fp, y - fp, w + fp * 2, h + fp * 2);
    }

    // Dintel o frontón clásico
    if (o.pediment === 'triangle') {
      d.fillStyle = pal.trim;
      d.beginPath();
      d.moveTo(x - 4, y - 3);
      d.lineTo(x + w * 0.5, y - Math.max(7, h * 0.22));
      d.lineTo(x + w + 4, y - 3);
      d.closePath();
      d.fill();
      b.fillStyle = '#f0f0f0';
      b.beginPath();
      b.moveTo(x - 4, y - 3);
      b.lineTo(x + w * 0.5, y - Math.max(7, h * 0.22));
      b.lineTo(x + w + 4, y - 3);
      b.closePath();
      b.fill();
    } else if (o.lintel) {
      d.fillStyle = pal.trim;
      d.fillRect(x - 3, y - 4, w + 6, 4);
      b.fillStyle = '#e8e8e8';
      b.fillRect(x - 3, y - 4, w + 6, 4);
    }

    // Cristal principal (roughness bajo = reflectante)
    d.fillStyle = o.glassColor || pal.window;
    d.fillRect(x, y, w, h);
    r.fillStyle = o.glassRough || '#222222';
    r.fillRect(x, y, w, h);
    b.fillStyle = '#2c2c2c';
    b.fillRect(x, y, w, h);

    // Reflejo diagonal sutil de cielo
    d.fillStyle = 'rgba(195, 226, 255, 0.18)';
    d.fillRect(x + 2, y + 2, w * 0.44, h * 0.36);

    // Persiana enrollable semi-bajada opcional
    if (o.rollerBlind > 0) {
      const bh = h * o.rollerBlind;
      d.fillStyle = o.blindColor || '#d6cfc2';
      d.fillRect(x + 1, y + 1, w - 2, bh);
      r.fillStyle = '#c0c0c0';
      r.fillRect(x + 1, y + 1, w - 2, bh);
    }

    // Carpintería / parteluces
    d.fillStyle = o.mullionColor || '#cbd5e1';
    d.fillRect(x + w * 0.5 - 0.8, y, 1.6, h);
    if (o.crossbar !== false) {
      d.fillRect(x, y + h * 0.48, w, 1.4);
    }

    // Alféizar con sombra
    d.fillStyle = pal.trim;
    d.fillRect(x - 2, y + h, w + 4, 3);
    d.fillStyle = 'rgba(0,0,0,0.18)';
    d.fillRect(x - 2, y + h + 3, w + 4, 3);

    // Barandilla de balcón
    if (o.balcony) {
      const railY = y + h * 0.62;
      const railH = h * 0.42;
      const railColor = o.balconyColor || 'rgba(24, 30, 38, 0.86)';
      d.fillStyle = railColor;
      d.fillRect(x - 4, railY, w + 8, 2.5);
      d.fillRect(x - 4, railY + railH - 2, w + 8, 2.5);
      const bars = Math.max(4, Math.floor((w + 6) / 5));
      for (let k = 0; k <= bars; k++) {
        const bx = x - 4 + (k / bars) * (w + 8);
        d.fillRect(bx, railY, 1.4, railH);
      }
      b.fillStyle = '#f2f2f2';
      b.fillRect(x - 4, railY, w + 8, 3);
    }

    // Iluminación nocturna cálida
    if (o.lit) {
      e.fillStyle = o.litColor || '#ffd996';
      e.fillRect(x + 2, y + 2, Math.max(2, w - 4), Math.max(2, h - 4));
    }
  }

  function drawArchOpening(ctx, cx, bottomY, w, h, fillCol, archCol, litCol) {
    const { d, r, b, e } = ctx;
    const rad = w * 0.5;
    const rectH = Math.max(2, h - rad);
    const archCy = bottomY - rectH;

    // Marco / dovelas de arco
    if (archCol) {
      d.fillStyle = archCol;
      d.beginPath();
      d.arc(cx, archCy, rad + 4, Math.PI, 0);
      d.lineTo(cx + rad + 4, bottomY);
      d.lineTo(cx - rad - 4, bottomY);
      d.closePath();
      d.fill();
      b.fillStyle = '#dcdcdc';
      b.beginPath();
      b.arc(cx, archCy, rad + 4, Math.PI, 0);
      b.lineTo(cx + rad + 4, bottomY);
      b.lineTo(cx - rad - 4, bottomY);
      b.closePath();
      b.fill();
    }

    // Hueco interior del arco
    d.fillStyle = fillCol;
    d.beginPath();
    d.arc(cx, archCy, rad, Math.PI, 0);
    d.lineTo(cx + rad, bottomY);
    d.lineTo(cx - rad, bottomY);
    d.closePath();
    d.fill();

    r.fillStyle = '#383838';
    r.beginPath();
    r.arc(cx, archCy, rad, Math.PI, 0);
    r.lineTo(cx + rad, bottomY);
    r.lineTo(cx - rad, bottomY);
    r.closePath();
    r.fill();

    b.fillStyle = '#222222';
    b.beginPath();
    b.arc(cx, archCy, rad, Math.PI, 0);
    b.lineTo(cx + rad, bottomY);
    b.lineTo(cx - rad, bottomY);
    b.closePath();
    b.fill();

    if (litCol) {
      e.fillStyle = litCol;
      e.beginPath();
      e.arc(cx, archCy, Math.max(2, rad - 2), Math.PI, 0);
      e.lineTo(cx + Math.max(2, rad - 2), bottomY - 2);
      e.lineTo(cx - Math.max(2, rad - 2), bottomY - 2);
      e.closePath();
      e.fill();
    }
  }

  // ===========================================================================
  // 1. AYUNTAMIENTO / CASA CONSISTORIAL
  // ===========================================================================
  function drawTownhallFacade(ctx) {
    const { d, b, e, W, H, floors, bays, role, pal } = ctx;
    drawAshlarStone(ctx, 18, 36);
    const floorH = H / floors;
    const bayW = W / bays;

    // Planta baja con soportales de arcos de piedra
    const groundY = H - floorH;
    drawPlinthBase(ctx, floorH, pal.base);
    for (let i = 0; i < bays; i++) {
      const cx = i * bayW + bayW * 0.5;
      drawArchOpening(ctx, cx, H, bayW * 0.64, floorH * 0.80, '#2a221c', pal.trim, '#c48f45');
    }

    // Pilastras clásicas entre vanos en pisos superiores
    for (let i = 0; i <= bays; i++) {
      const px = i * bayW - 3;
      d.fillStyle = pal.trim;
      d.fillRect(px, 0, 6, groundY);
      b.fillStyle = '#dfdfdf';
      b.fillRect(px, 0, 6, groundY);
    }

    // Plantas superiores con balcones altos institucionales
    for (let f = 0; f < floors - 1; f++) {
      const yTop = f * floorH;
      d.fillStyle = pal.trim;
      d.fillRect(0, yTop, W, 3.5);
      for (let i = 0; i < bays; i++) {
        const cx = i * bayW + bayW * 0.5;
        const winW = bayW * 0.42;
        const winH = floorH * 0.62;
        const isCenterMain = (role === 'front' && f === floors - 2 && i === Math.floor(bays * 0.5));
        drawWindowPane(ctx, cx - winW * 0.5, yTop + floorH * 0.22, winW, winH, {
          shutters: true,
          pediment: f === floors - 2 ? 'triangle' : null,
          lintel: true,
          balcony: true,
          lit: isCenterMain || ((f + i) % 3 === 0),
          litColor: '#ffe2a6'
        });
      }
    }

    // Balcón consistorial central + banderas + reloj/escudo superior en fachada principal
    if (role === 'front' && floors >= 2) {
      const midX = W * 0.5;
      const balY = H - floorH - 5;
      const balW = Math.min(W * 0.56, bayW * 1.9);
      d.fillStyle = pal.trim;
      d.fillRect(midX - balW * 0.5, balY - 2, balW, 7);
      d.fillStyle = '#1f2937';
      d.fillRect(midX - balW * 0.5, balY - 14, balW, 2.5);
      // 3 banderas institucionales sutiles
      const flagColors = ['#b91c1c', '#eab308', '#1d4ed8'];
      for (let k = -1; k <= 1; k++) {
        const fx = midX + k * (balW * 0.28);
        d.strokeStyle = '#cbd5e1';
        d.lineWidth = 1.6;
        d.beginPath();
        d.moveTo(fx, balY - 12);
        d.lineTo(fx + k * 5, balY - 30);
        d.stroke();
        d.fillStyle = flagColors[k + 1];
        d.fillRect(fx + k * 5, balY - 30, 10, 6);
      }

      // Medallón de reloj consistorial en la cornisa superior
      const clockR = Math.min(18, floorH * 0.22);
      d.fillStyle = pal.trim;
      d.beginPath();
      d.arc(midX, clockR + 3, clockR + 3, 0, Math.PI * 2);
      d.fill();
      d.fillStyle = '#f8fafc';
      d.beginPath();
      d.arc(midX, clockR + 3, clockR, 0, Math.PI * 2);
      d.fill();
      d.strokeStyle = '#0f172a';
      d.lineWidth = 1.5;
      d.beginPath();
      d.moveTo(midX, clockR + 3);
      d.lineTo(midX, clockR - 4);
      d.moveTo(midX, clockR + 3);
      d.lineTo(midX + 5, clockR + 5);
      d.stroke();
      e.fillStyle = '#fff1c9';
      e.beginPath();
      e.arc(midX, clockR + 3, clockR - 1, 0, Math.PI * 2);
      e.fill();
    }

    drawCorniceTop(ctx, Math.max(6, H * 0.032), pal.trim);
  }

  // ===========================================================================
  // 2. EDIFICIO GUBERNAMENTAL / INSTITUCIONAL
  // ===========================================================================
  function drawGovernmentFacade(ctx) {
    const { d, b, W, H, floors, bays, role, pal, variantIdx } = ctx;
    if (variantIdx === 1) drawBrickPattern(ctx, 7, 18);
    else drawAshlarStone(ctx, 16, 32);

    const floorH = H / floors;
    const bayW = W / bays;
    const groundY = H - floorH;

    // Zócalo almohadillado de piedra
    drawPlinthBase(ctx, floorH, pal.base);
    for (let y = groundY; y < H; y += 10) {
      d.fillStyle = 'rgba(0,0,0,0.12)';
      d.fillRect(0, y, W, 1.5);
      b.fillStyle = '#4a4a4a';
      b.fillRect(0, y, W, 2);
    }

    // Pilastras estriadas verticales entre vanos
    for (let i = 0; i <= bays; i++) {
      const px = i * bayW - 3.5;
      d.fillStyle = pal.trim;
      d.fillRect(px, 0, 7, groundY);
      b.fillStyle = '#e5e5e5';
      b.fillRect(px, 0, 7, groundY);
    }

    // Ventanas institucionales con frontones
    for (let f = 0; f < floors - 1; f++) {
      const yTop = f * floorH;
      d.fillStyle = pal.trim;
      d.fillRect(0, yTop, W, 3);
      for (let i = 0; i < bays; i++) {
        const cx = i * bayW + bayW * 0.5;
        const winW = bayW * 0.44;
        const winH = floorH * 0.58;
        drawWindowPane(ctx, cx - winW * 0.5, yTop + floorH * 0.25, winW, winH, {
          framePad: 3,
          pediment: f === floors - 2 ? 'triangle' : null,
          lintel: true,
          lit: ((f * 5 + i * 3) % 4 === 0),
          litColor: '#ffe8b8'
        });
      }
    }

    // Planta baja: gran entrada institucional central + ventanas enrejadas
    const centerBay = Math.floor(bays * 0.5);
    for (let i = 0; i < bays; i++) {
      const cx = i * bayW + bayW * 0.5;
      if (role === 'front' && i === centerBay) {
        drawArchOpening(ctx, cx, H, bayW * 0.68, floorH * 0.84, '#2a2420', pal.trim, '#ffd79a');
      } else {
        const w = bayW * 0.44;
        const h = floorH * 0.54;
        drawWindowPane(ctx, cx - w * 0.5, groundY + floorH * 0.24, w, h, {
          framePad: 3,
          balcony: false,
          lit: i % 2 === 0
        });
      }
    }

    // Cornisa monumental con dentículos
    const cornH = Math.max(7, H * 0.036);
    drawCorniceTop(ctx, cornH, pal.trim);
    d.fillStyle = 'rgba(0,0,0,0.22)';
    for (let x = 4; x < W; x += 10) {
      d.fillRect(x, cornH, 4, 4);
    }
  }

  // ===========================================================================
  // 3. IGLESIA / CATEDRAL / ERMITA
  // ===========================================================================
  function drawChurchFacade(ctx) {
    const { d, r, b, e, W, H, floors, bays, role, pal, variantIdx } = ctx;
    if (variantIdx === 2) {
      drawStuccoNoise(ctx, 260);
      drawPlinthBase(ctx, Math.max(24, H * 0.16), pal.base);
    } else {
      drawAshlarStone(ctx, 18, 36);
    }

    const bayW = W / bays;

    // Contrafuertes de piedra verticales
    for (let i = 0; i <= bays; i++) {
      const bw = Math.max(6, bayW * 0.14);
      const px = i * bayW - bw * 0.5;
      d.fillStyle = pal.base;
      d.fillRect(px, 0, bw, H);
      d.fillStyle = 'rgba(0,0,0,0.18)';
      d.fillRect(px + bw, 0, 3, H);
      b.fillStyle = '#ececec';
      b.fillRect(px, 0, bw, H);
    }

    // Vidrieras apuntadas / arcos de medio punto con colores de vitral
    const stainedColors = ['#1d4ed8', '#b91c1c', '#d97706', '#047857'];
    const winRowY = H * 0.24;
    const winH = Math.min(H * 0.42, 130);

    for (let i = 0; i < bays; i++) {
      const cx = i * bayW + bayW * 0.5;
      const isCenterFront = (role === 'front' && i === Math.floor(bays * 0.5));
      if (isCenterFront) continue; // Reservado para rosetón + portal mayor

      const ww = Math.min(bayW * 0.46, 44);
      drawArchOpening(ctx, cx, winRowY + winH, ww, winH, '#1a2338', pal.trim, null);

      // Motivo interior de vidriera coloreada + emisión nocturna cálida multicolor
      const stCol = stainedColors[i % stainedColors.length];
      d.fillStyle = stCol;
      d.globalAlpha = 0.55;
      d.fillRect(cx - ww * 0.36, winRowY + ww * 0.45, ww * 0.72, winH - ww * 0.55);
      d.globalAlpha = 1.0;

      // Tracería de plomo
      d.strokeStyle = '#0f172a';
      d.lineWidth = 1.5;
      d.beginPath();
      d.moveTo(cx, winRowY + 4);
      d.lineTo(cx, winRowY + winH);
      d.moveTo(cx - ww * 0.45, winRowY + winH * 0.5);
      d.lineTo(cx + ww * 0.45, winRowY + winH * 0.5);
      d.stroke();

      // Brillo nocturno de vitral
      e.fillStyle = i % 2 === 0 ? '#f59e0b' : '#93c5fd';
      e.fillRect(cx - ww * 0.34, winRowY + ww * 0.45, ww * 0.68, winH - ww * 0.58);
    }

    // Fachada principal: Gran Portal con arquivoltas + Rosetón superior
    if (role === 'front') {
      const midX = W * 0.5;
      // Rosetón circular gótico/románico
      const roseR = Math.min(W * 0.17, H * 0.16, 42);
      const roseY = Math.max(roseR + 14, H * 0.26);
      d.fillStyle = pal.trim;
      d.beginPath();
      d.arc(midX, roseY, roseR + 5, 0, Math.PI * 2);
      d.fill();
      b.fillStyle = '#f0f0f0';
      b.beginPath();
      b.arc(midX, roseY, roseR + 5, 0, Math.PI * 2);
      b.fill();

      d.fillStyle = '#1e294b';
      d.beginPath();
      d.arc(midX, roseY, roseR, 0, Math.PI * 2);
      d.fill();
      r.fillStyle = '#202020';
      r.beginPath();
      r.arc(midX, roseY, roseR, 0, Math.PI * 2);
      r.fill();

      // Pétalos del rosetón
      for (let p = 0; p < 8; p++) {
        const ang = (p / 8) * Math.PI * 2;
        const px = midX + Math.cos(ang) * (roseR * 0.55);
        const py = roseY + Math.sin(ang) * (roseR * 0.55);
        const col = stainedColors[p % stainedColors.length];
        d.fillStyle = col;
        d.beginPath();
        d.arc(px, py, roseR * 0.22, 0, Math.PI * 2);
        d.fill();
        e.fillStyle = p % 2 === 0 ? '#fbbf24' : '#60a5fa';
        e.beginPath();
        e.arc(px, py, roseR * 0.20, 0, Math.PI * 2);
        e.fill();
      }
      d.fillStyle = '#fbbf24';
      d.beginPath();
      d.arc(midX, roseY, roseR * 0.18, 0, Math.PI * 2);
      d.fill();

      // Gran portal abocinado con arquivoltas y puerta de madera claveteada
      const portalW = Math.min(W * 0.42, 86);
      const portalH = Math.min(H * 0.40, 124);
      drawArchOpening(ctx, midX, H, portalW + 14, portalH + 10, pal.base, pal.trim, null);
      drawArchOpening(ctx, midX, H, portalW, portalH, '#3f291c', pal.base, null);
      // División central de hojas de madera
      d.fillStyle = '#24160e';
      d.fillRect(midX - 1.5, H - portalH * 0.72, 3, portalH * 0.72);
    }

    // Friso y cornisa tallada superior
    drawCorniceTop(ctx, Math.max(7, H * 0.035), pal.trim);
  }

  // ===========================================================================
  // 4. TEATRO / AUDITORIO / CINE HISTÓRICO
  // ===========================================================================
  function drawTheatreFacade(ctx) {
    const { d, r, b, e, W, H, floors, bays, role, pal, variantIdx } = ctx;
    const floorH = H / floors;
    const bayW = W / bays;
    const groundY = H - floorH;

    if (variantIdx === 1) {
      // Auditorio contemporáneo: losas piedra + gran atrio acristalado + lamas verticales
      drawStuccoNoise(ctx, 180);
      d.fillStyle = pal.window;
      d.fillRect(W * 0.08, H * 0.16, W * 0.84, H * 0.84);
      r.fillStyle = '#181818';
      r.fillRect(W * 0.08, H * 0.16, W * 0.84, H * 0.84);
      e.fillStyle = '#f5c278';
      e.fillRect(W * 0.10, H * 0.58, W * 0.80, H * 0.40);
      // Lamas verticales arquitectónicas
      const fins = Math.max(6, bays * 3);
      for (let i = 0; i <= fins; i++) {
        const fx = W * 0.08 + (i / fins) * (W * 0.84);
        d.fillStyle = pal.wall;
        d.fillRect(fx - 2, H * 0.16, 4, H * 0.84);
        b.fillStyle = '#f0f0f0';
        b.fillRect(fx - 2, H * 0.16, 4, H * 0.84);
      }
      drawCorniceTop(ctx, Math.max(8, H * 0.06), pal.base);
      return;
    }

    // Teatro histórico clásico
    drawAshlarStone(ctx, 16, 32);
    drawPlinthBase(ctx, floorH, pal.base);

    // Galería superior con arcos y detalles dorados/burdeos
    for (let f = 0; f < floors - 1; f++) {
      const yTop = f * floorH;
      d.fillStyle = pal.trim;
      d.fillRect(0, yTop, W, 3.5);
      for (let i = 0; i < bays; i++) {
        const cx = i * bayW + bayW * 0.5;
        const ww = bayW * 0.48;
        const wh = floorH * 0.66;
        drawArchOpening(ctx, cx, yTop + floorH * 0.88, ww, wh, pal.window, pal.trim, '#ffe0a3');
        // Cortinaje burdeos en el interior del arco
        d.fillStyle = pal.accent;
        d.fillRect(cx - ww * 0.44, yTop + floorH * 0.36, ww * 0.18, wh * 0.55);
        d.fillRect(cx + ww * 0.26, yTop + floorH * 0.36, ww * 0.18, wh * 0.55);
      }
    }

    // Planta baja: marquesina iluminada + puertas de vestíbulo + carteleras
    if (role === 'front') {
      const mqW = W * 0.72;
      const mqX = (W - mqW) * 0.5;
      const mqY = groundY - 4;
      const mqH = Math.max(12, floorH * 0.24);
      // Marquesina burdeos con marco dorado y bombillas cálidas
      d.fillStyle = pal.accent;
      d.fillRect(mqX, mqY, mqW, mqH);
      d.strokeStyle = pal.trim;
      d.lineWidth = 2.5;
      d.strokeRect(mqX, mqY, mqW, mqH);
      b.fillStyle = '#ffffff';
      b.fillRect(mqX, mqY, mqW, mqH);
      e.fillStyle = '#fff0b3';
      e.fillRect(mqX + 3, mqY + 3, mqW - 6, mqH - 6);

      // Puertas del foyer bajo marquesina
      const doors = Math.max(2, Math.min(4, bays));
      const dw = (mqW * 0.86) / doors;
      for (let k = 0; k < doors; k++) {
        const dx = mqX + mqW * 0.07 + k * dw + 3;
        d.fillStyle = '#2d1c19';
        d.fillRect(dx, mqY + mqH + 4, dw - 6, H - (mqY + mqH + 4));
        e.fillStyle = '#ffd58a';
        e.fillRect(dx + 3, mqY + mqH + 8, Math.max(2, dw - 12), Math.max(4, H - (mqY + mqH + 16)));
      }

      // Carteleras iluminadas a los lados
      const boxW = Math.max(10, W * 0.09);
      const boxH = floorH * 0.54;
      d.fillStyle = '#fef3c7';
      d.fillRect(W * 0.03, groundY + floorH * 0.25, boxW, boxH);
      d.fillRect(W * 0.97 - boxW, groundY + floorH * 0.25, boxW, boxH);
      e.fillStyle = '#fde68a';
      e.fillRect(W * 0.03, groundY + floorH * 0.25, boxW, boxH);
      e.fillRect(W * 0.97 - boxW, groundY + floorH * 0.25, boxW, boxH);
    } else {
      for (let i = 0; i < bays; i++) {
        const cx = i * bayW + bayW * 0.5;
        drawArchOpening(ctx, cx, H, bayW * 0.52, floorH * 0.72, '#2a2024', pal.trim, '#c49050');
      }
    }

    drawCorniceTop(ctx, Math.max(7, H * 0.04), pal.trim);
  }

  // ===========================================================================
  // 5. EDIFICIO DE OFICINAS (MURO CORTINA / CORPORATIVO)
  // ===========================================================================
  function drawOfficeFacade(ctx) {
    const { d, r, b, e, W, H, floors, bays, role, pal, variantIdx } = ctx;
    const floorH = H / floors;
    const bayW = W / bays;

    if (variantIdx === 2) {
      // Hormigón arquitectónico + ventanas corridas horizontales
      drawStuccoNoise(ctx, 180);
      for (let f = 0; f < floors; f++) {
        const yTop = f * floorH;
        const glassY = yTop + floorH * 0.22;
        const glassH = floorH * 0.58;
        d.fillStyle = pal.window;
        d.fillRect(0, glassY, W, glassH);
        r.fillStyle = '#181818';
        r.fillRect(0, glassY, W, glassH);
        b.fillStyle = '#282828';
        b.fillRect(0, glassY, W, glassH);
        // Montantes verticales
        for (let i = 0; i <= bays * 2; i++) {
          const mx = (i / (bays * 2)) * W;
          d.fillStyle = pal.trim;
          d.fillRect(mx - 1, glassY, 2, glassH);
          if (i < bays * 2 && ((f * 7 + i * 5) % 3 === 0)) {
            e.fillStyle = '#e0f2fe';
            e.fillRect(mx + 2, glassY + 3, (W / (bays * 2)) - 4, glassH - 6);
          }
        }
      }
    } else {
      // Muro cortina acristalado de alto reflejo (PMREM sky reflections!)
      const skyGrad = d.createLinearGradient(0, 0, 0, H);
      skyGrad.addColorStop(0, pal.window);
      skyGrad.addColorStop(0.5, pal.wall);
      skyGrad.addColorStop(1, pal.base);
      d.fillStyle = skyGrad;
      d.fillRect(0, 0, W, H);

      // Vidrio muy liso para reflejos metálicos/celestes reales
      r.fillStyle = '#1e1e1e';
      r.fillRect(0, 0, W, H);

      for (let f = 0; f < floors; f++) {
        const yTop = f * floorH;
        // Banda opaca de forjado (spandrel)
        const spandrelH = Math.max(6, floorH * 0.24);
        d.fillStyle = pal.base;
        d.fillRect(0, yTop, W, spandrelH);
        r.fillStyle = '#525252';
        r.fillRect(0, yTop, W, spandrelH);
        b.fillStyle = '#c8c8c8';
        b.fillRect(0, yTop, W, spandrelH);

        // Brise-soleil horizontales en variante grafito
        if (variantIdx === 1) {
          d.fillStyle = pal.trim;
          d.fillRect(0, yTop + spandrelH + floorH * 0.22, W, 2);
          b.fillStyle = '#ffffff';
          b.fillRect(0, yTop + spandrelH + floorH * 0.22, W, 2.5);
        }

        // Iluminación interior de oficinas por bandas
        for (let i = 0; i < bays; i++) {
          const bx = i * bayW;
          const lit = ((f * 13 + i * 7 + variantIdx) % 5) < 2;
          if (lit) {
            e.fillStyle = variantIdx === 3 ? '#ffebc2' : '#d8eeff';
            e.fillRect(bx + 3, yTop + spandrelH + 4, bayW - 6, floorH - spandrelH - 8);
          }
          // Reflejo sutil por módulo de cristal
          d.fillStyle = (i + f) % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.05)';
          d.fillRect(bx + 2, yTop + spandrelH + 2, bayW - 4, floorH - spandrelH - 4);
        }
      }

      // Perfilería vertical de aluminio
      for (let i = 0; i <= bays; i++) {
        const x = i * bayW;
        d.fillStyle = pal.trim;
        d.fillRect(x - 1.5, 0, 3, H);
        r.fillStyle = '#606060';
        r.fillRect(x - 1.5, 0, 3, H);
        b.fillStyle = '#e6e6e6';
        b.fillRect(x - 1.5, 0, 3, H);
      }
    }

    // Lobby acristalado en planta baja
    if (role === 'front') {
      const lobbyH = Math.min(H * 0.38, floorH * 1.1);
      d.fillStyle = '#152536';
      d.fillRect(0, H - lobbyH, W, lobbyH);
      r.fillStyle = '#141414';
      r.fillRect(0, H - lobbyH, W, lobbyH);
      e.fillStyle = '#d4eeff';
      e.fillRect(8, H - lobbyH + 10, W - 16, lobbyH - 14);
      // Marquesina metálica de entrada
      d.fillStyle = pal.trim;
      d.fillRect(W * 0.25, H - lobbyH, W * 0.5, 6);
      b.fillStyle = '#ffffff';
      b.fillRect(W * 0.25, H - lobbyH, W * 0.5, 6);
    }

    drawCorniceTop(ctx, Math.max(4, H * 0.025), pal.trim);
  }

  // ===========================================================================
  // 6. COMERCIAL / TIENDAS / HOTEL
  // ===========================================================================
  function drawCommercialFacade(ctx) {
    const { d, r, b, e, W, H, floors, bays, role, pal, variantIdx } = ctx;
    drawStuccoNoise(ctx, 220);
    const floorH = H / floors;
    const bayW = W / bays;
    const groundY = H - floorH;

    // Plantas superiores
    for (let f = 0; f < floors - 1; f++) {
      const yTop = f * floorH;
      d.fillStyle = 'rgba(0,0,0,0.08)';
      d.fillRect(0, yTop, W, 2.5);
      for (let i = 0; i < bays; i++) {
        const cx = i * bayW + bayW * 0.5;
        const ww = variantIdx === 2 ? bayW * 0.72 : bayW * 0.48;
        const wh = floorH * 0.58;
        drawWindowPane(ctx, cx - ww * 0.5, yTop + floorH * 0.22, ww, wh, {
          framePad: 2,
          balcony: variantIdx === 1,
          balconyColor: '#334155',
          lit: ((f * 11 + i * 7) % 3 === 0),
          litColor: '#ffe1a6'
        });
      }
    }

    // Planta baja comercial con escaparates amplios, rótulo y toldos
    d.fillStyle = pal.base;
    d.fillRect(0, groundY, W, floorH);
    // Banda de rótulo comercial
    const signH = Math.max(7, floorH * 0.18);
    d.fillStyle = pal.accent;
    d.fillRect(0, groundY, W, signH);
    e.fillStyle = pal.accent;
    e.fillRect(6, groundY + 2, W - 12, signH - 4);

    for (let i = 0; i < bays; i++) {
      const bx = i * bayW;
      const winX = bx + bayW * 0.08;
      const winW = bayW * 0.84;
      const winY = groundY + signH + 3;
      const winH = H - winY - 2;

      d.fillStyle = '#1b2f42';
      d.fillRect(winX, winY, winW, winH);
      r.fillStyle = '#181818';
      r.fillRect(winX, winY, winW, winH);
      e.fillStyle = '#ffe4a8';
      e.fillRect(winX + 3, winY + 3, Math.max(2, winW - 6), Math.max(2, winH - 6));

      // Toldo a rayas en fachada principal (variante comercio urbano)
      if (role === 'front' && variantIdx === 0) {
        const awnH = Math.max(8, floorH * 0.20);
        const stripes = 6;
        for (let s = 0; s < stripes; s++) {
          d.fillStyle = s % 2 === 0 ? pal.accent : '#f8fafc';
          d.fillRect(winX + (s / stripes) * winW, winY, winW / stripes + 0.5, awnH);
        }
        b.fillStyle = '#f4f4f4';
        b.fillRect(winX, winY, winW, awnH);
      }
    }

    drawCorniceTop(ctx, Math.max(4, H * 0.025), pal.trim);
  }

  // ===========================================================================
  // 7. ALMACÉN / NAVE INDUSTRIAL
  // ===========================================================================
  function drawWarehouseFacade(ctx) {
    const { d, r, b, e, W, H, bays, role, pal, variantIdx } = ctx;

    if (variantIdx === 0) {
      // Chapa metálica grecada vertical
      r.fillStyle = '#909090';
      r.fillRect(0, 0, W, H);
      for (let x = 0; x < W; x += 6) {
        d.fillStyle = 'rgba(255,255,255,0.09)';
        d.fillRect(x, 0, 2, H);
        d.fillStyle = 'rgba(0,0,0,0.12)';
        d.fillRect(x + 3, 0, 2, H);
        b.fillStyle = '#d4d4d4';
        b.fillRect(x, 0, 2, H);
        b.fillStyle = '#525252';
        b.fillRect(x + 3, 0, 2, H);
      }
    } else if (variantIdx === 1) {
      // Paneles prefabricados de hormigón
      drawStuccoNoise(ctx, 160);
      const panelW = Math.max(28, W / Math.max(2, bays));
      for (let x = 0; x < W; x += panelW) {
        d.fillStyle = 'rgba(0,0,0,0.18)';
        d.fillRect(x, 0, 2, H);
        b.fillStyle = '#404040';
        b.fillRect(x, 0, 2.5, H);
      }
    } else {
      drawBrickPattern(ctx, 7, 18);
    }

    // Franja corporativa superior + zócalo de hormigón contra impactos
    const stripeY = H * 0.12;
    d.fillStyle = pal.trim;
    d.fillRect(0, stripeY, W, Math.max(6, H * 0.06));
    drawPlinthBase(ctx, Math.max(18, H * 0.22), pal.base);

    // Ventanas altas corridas (claraboyas industriales)
    const winY = H * 0.22;
    const winH = Math.max(12, H * 0.16);
    const bayW = W / bays;
    for (let i = 0; i < bays; i++) {
      const wx = i * bayW + bayW * 0.12;
      const ww = bayW * 0.76;
      d.fillStyle = pal.window;
      d.fillRect(wx, winY, ww, winH);
      r.fillStyle = '#282828';
      r.fillRect(wx, winY, ww, winH);
      d.strokeStyle = '#64748b';
      d.lineWidth = 1.5;
      d.strokeRect(wx, winY, ww, winH);
      if (i % 2 === 0) {
        e.fillStyle = '#dbeafe';
        e.fillRect(wx + 2, winY + 2, ww - 4, winH - 4);
      }
    }

    // Portones seccionales / enrollables de carga en fachada principal
    if (role === 'front') {
      const gates = Math.max(1, Math.min(3, Math.floor(bays * 0.5) + 1));
      const slotW = W / gates;
      for (let g = 0; g < gates; g++) {
        const gw = Math.min(slotW * 0.64, 72);
        const gh = Math.min(H * 0.52, 92);
        const gx = g * slotW + (slotW - gw) * 0.5;
        const gy = H - gh;

        d.fillStyle = '#4b5563';
        d.fillRect(gx, gy, gw, gh);
        r.fillStyle = '#707070';
        r.fillRect(gx, gy, gw, gh);
        for (let sy = gy; sy < H; sy += 6) {
          d.fillStyle = 'rgba(0,0,0,0.22)';
          d.fillRect(gx, sy, gw, 1.5);
          b.fillStyle = '#4a4a4a';
          b.fillRect(gx, sy, gw, 1.5);
        }
        // Marcos y bolardos amarillos de seguridad
        d.strokeStyle = '#1f2937';
        d.lineWidth = 2.5;
        d.strokeRect(gx, gy, gw, gh);
        d.fillStyle = '#eab308';
        d.fillRect(gx - 5, H - 14, 3, 14);
        d.fillRect(gx + gw + 2, H - 14, 3, 14);
      }
    }

    drawCorniceTop(ctx, Math.max(4, H * 0.03), pal.base);
  }

  // ===========================================================================
  // 8. CASA UNIFAMILIAR / ADOSADA / MEDITERRÁNEA
  // ===========================================================================
  function drawHouseFacade(ctx) {
    const { d, b, W, H, floors, bays, role, pal, variantIdx } = ctx;
    if (variantIdx === 3) drawAshlarStone(ctx, 14, 26);
    else drawStuccoNoise(ctx, 200);

    const floorH = H / floors;
    const bayW = W / bays;
    drawPlinthBase(ctx, Math.min(26, floorH * 0.32), pal.base);

    // Pisos superiores (ventanas con mallorquinas / macetas)
    for (let f = 0; f < floors - 1; f++) {
      const yTop = f * floorH;
      for (let i = 0; i < bays; i++) {
        const cx = i * bayW + bayW * 0.5;
        const ww = bayW * 0.42;
        const wh = floorH * 0.52;
        drawWindowPane(ctx, cx - ww * 0.5, yTop + floorH * 0.24, ww, wh, {
          shutters: variantIdx !== 2,
          framePad: variantIdx === 2 ? 2 : 0,
          balcony: (f === 0 && i === Math.floor(bays * 0.5) && variantIdx !== 2),
          lit: ((f + i) % 2 === 0),
          litColor: '#ffe0a3'
        });
      }
    }

    // Planta baja: puerta doméstica de madera + ventana con reja (o garaje lateral si bays >= 3)
    const groundY = H - floorH;
    const doorIdx = Math.floor(bays * 0.5);
    for (let i = 0; i < bays; i++) {
      const cx = i * bayW + bayW * 0.5;
      if (role === 'front' && i === doorIdx) {
        const dw = Math.min(bayW * 0.48, 34);
        const dh = floorH * 0.72;
        d.fillStyle = variantIdx === 2 ? '#334155' : '#5c3a21';
        d.fillRect(cx - dw * 0.5, H - dh, dw, dh);
        d.strokeStyle = pal.trim;
        d.lineWidth = 2;
        d.strokeRect(cx - dw * 0.5, H - dh, dw, dh);
        b.fillStyle = '#383838';
        b.fillRect(cx - dw * 0.5, H - dh, dw, dh);
      } else if (role === 'front' && bays >= 3 && i === bays - 1 && variantIdx === 2) {
        // Puerta garaje adosado moderno
        const gw = bayW * 0.78;
        const gh = floorH * 0.68;
        d.fillStyle = '#475569';
        d.fillRect(cx - gw * 0.5, H - gh, gw, gh);
        for (let sy = H - gh; sy < H; sy += 7) {
          d.fillStyle = 'rgba(0,0,0,0.22)';
          d.fillRect(cx - gw * 0.5, sy, gw, 1.4);
        }
      } else {
        const ww = bayW * 0.44;
        const wh = floorH * 0.48;
        drawWindowPane(ctx, cx - ww * 0.5, groundY + floorH * 0.22, ww, wh, {
          shutters: variantIdx !== 2,
          balcony: variantIdx !== 2, // reja tradicional en planta baja
          lit: i % 2 === 0
        });
      }
    }

    // Alero de teja sutil en coronación
    drawCorniceTop(ctx, Math.max(5, H * 0.045), variantIdx === 2 ? pal.trim : pal.roof);
  }

  // ===========================================================================
  // 9. EDIFICIO RESIDENCIAL (6 ESTILOS ESPAÑOLES DIFERENCIADOS)
  // ===========================================================================
  function drawResidentialFacade(ctx) {
    const { d, b, e, W, H, floors, bays, role, pal, variantIdx } = ctx;
    if (variantIdx === 1 || variantIdx === 4) drawBrickPattern(ctx, 7, 18);
    else drawStuccoNoise(ctx, 260);

    const floorH = H / floors;
    const bayW = W / bays;
    const groundY = H - floorH;

    // Líneas de forjado / molduras entre plantas
    for (let f = 0; f < floors; f++) {
      const yTop = f * floorH;
      d.fillStyle = variantIdx === 2 ? '#ffffff' : 'rgba(0,0,0,0.09)';
      d.fillRect(0, yTop, W, variantIdx === 2 ? Math.max(4, floorH * 0.12) : Math.max(2, floorH * 0.06));
      b.fillStyle = '#dcdcdc';
      b.fillRect(0, yTop, W, Math.max(2, floorH * 0.07));
    }

    // Plantas de viviendas
    for (let f = 0; f < floors - 1; f++) {
      const yBase = f * floorH;
      for (let i = 0; i < bays; i++) {
        const cx = i * bayW + bayW * 0.5;
        const lit = ((f * 31 + i * 17 + floors * 7 + variantIdx * 3) % 11) < 4;

        if (variantIdx === 2) {
          // Mediterráneo costero: grandes terrazas corridas blancas con barandilla clara
          const ww = bayW * 0.68;
          const wh = floorH * 0.64;
          drawWindowPane(ctx, cx - ww * 0.5, yBase + floorH * 0.22, ww, wh, {
            rollerBlind: ((f + i) % 3 === 0) ? 0.35 : 0,
            balcony: true,
            balconyColor: 'rgba(248, 250, 252, 0.90)',
            lit: lit
          });
        } else if (variantIdx === 3) {
          // Contemporáneo urbano: ventanales amplios con marcos antracita y acento madera
          const ww = bayW * 0.62;
          const wh = floorH * 0.58;
          drawWindowPane(ctx, cx - ww * 0.5, yBase + floorH * 0.22, ww, wh, {
            framePad: 2,
            frameColor: '#334155',
            mullionColor: '#475569',
            rollerBlind: ((f + i) % 4 === 0) ? 0.30 : 0,
            balcony: (i % 2 === 0),
            balconyColor: 'rgba(51, 65, 85, 0.85)',
            lit: lit
          });
        } else if (variantIdx === 1 || variantIdx === 4) {
          // Ladrillo caravista / 70-80: persianas enrollables + terrazas alternas
          const ww = bayW * 0.50;
          const wh = floorH * 0.56;
          drawWindowPane(ctx, cx - ww * 0.5, yBase + floorH * 0.22, ww, wh, {
            framePad: 2,
            frameColor: pal.trim,
            rollerBlind: ((f * 3 + i) % 3 === 0) ? 0.42 : 0.12,
            balcony: (i % 2 === (f % 2)),
            lit: lit
          });
        } else {
          // Ensanche clásico / Casco antiguo: mallorquinas + balcones de forja negra
          const ww = bayW * 0.42;
          const wh = floorH * 0.58;
          drawWindowPane(ctx, cx - ww * 0.5, yBase + floorH * 0.22, ww, wh, {
            shutters: true,
            lintel: true,
            balcony: true,
            lit: lit
          });
        }
      }
    }

    // Planta baja (portal + locales/ventanas)
    drawPlinthBase(ctx, floorH, pal.base);
    for (let i = 0; i < bays; i++) {
      const cx = i * bayW + bayW * 0.5;
      const isPortal = (role === 'front' && i === 0);
      const doorW = bayW * 0.56;
      const doorH = floorH * 0.74;
      const dx = cx - doorW * 0.5;
      const dy = H - doorH;

      if (isPortal) {
        if (variantIdx === 5) {
          drawArchOpening(ctx, cx, H, doorW, doorH, '#3b261b', pal.trim, null);
        } else {
          d.fillStyle = '#3a2b22';
          d.fillRect(dx, dy, doorW, doorH);
          d.strokeStyle = pal.trim;
          d.lineWidth = 2;
          d.strokeRect(dx, dy, doorW, doorH);
        }
      } else if (role === 'front') {
        // Bajo comercial o escaparate con persiana enrollable
        d.fillStyle = (i % 2 === 0) ? '#1f3242' : '#64748b';
        d.fillRect(dx, dy, doorW, doorH);
        if (i % 2 === 0) {
          e.fillStyle = '#ffd596';
          e.fillRect(dx + 3, dy + 3, Math.max(2, doorW - 6), Math.max(2, doorH - 6));
        } else {
          for (let sy = dy; sy < H; sy += 5) {
            d.fillStyle = 'rgba(0,0,0,0.22)';
            d.fillRect(dx, sy, doorW, 1.3);
          }
        }
      } else {
        // Fachada lateral: ventana sencilla en planta baja
        const ww = bayW * 0.42;
        const wh = floorH * 0.46;
        drawWindowPane(ctx, cx - ww * 0.5, groundY + floorH * 0.24, ww, wh, {
          framePad: 2,
          lit: i % 3 === 0
        });
      }
    }

    drawCorniceTop(ctx, Math.max(4, H * 0.025), pal.trim);
  }

  // ===========================================================================
  // 10. EDUCATIVO / SANITARIO / BIBLIOTECA
  // ===========================================================================
  function drawEducationHealthFacade(ctx) {
    const { d, b, W, H, floors, bays, role, pal, variantIdx } = ctx;
    if (variantIdx === 1) drawBrickPattern(ctx, 7, 18);
    else drawStuccoNoise(ctx, 180);

    const floorH = H / floors;
    const bayW = W / bays;
    drawPlinthBase(ctx, floorH * 0.35, pal.base);

    // Bandas limpias de aulas / habitaciones con parasoles horizontales
    for (let f = 0; f < floors; f++) {
      const yTop = f * floorH;
      // Banda institucional horizontal
      d.fillStyle = pal.trim;
      d.fillRect(0, yTop, W, Math.max(4, floorH * 0.12));
      for (let i = 0; i < bays; i++) {
        const cx = i * bayW + bayW * 0.5;
        if (role === 'front' && f === floors - 1 && i === Math.floor(bays * 0.5)) {
          // Entrada principal acristalada con marquesina azul/institucional
          const ew = bayW * 0.82;
          const eh = floorH * 0.78;
          d.fillStyle = '#1b354b';
          d.fillRect(cx - ew * 0.5, H - eh, ew, eh);
          d.fillStyle = pal.accent;
          d.fillRect(cx - ew * 0.55, H - eh - 4, ew * 1.1, 6);
          b.fillStyle = '#ffffff';
          b.fillRect(cx - ew * 0.55, H - eh - 4, ew * 1.1, 6);
          continue;
        }
        const ww = bayW * 0.72;
        const wh = floorH * 0.54;
        drawWindowPane(ctx, cx - ww * 0.5, yTop + floorH * 0.24, ww, wh, {
          framePad: 2,
          frameColor: pal.base,
          lit: ((f * 5 + i * 3) % 3 === 0),
          litColor: '#e0f2fe'
        });
      }
    }
    drawCorniceTop(ctx, Math.max(5, H * 0.03), pal.base);
  }

  // ===========================================================================
  // 11. PALACIO / MUSEO / MONUMENTO HISTÓRICO
  // ===========================================================================
  function drawHistoricPalaceFacade(ctx) {
    const { d, b, W, H, floors, bays, role, pal, variantIdx } = ctx;
    if (variantIdx === 0) drawAshlarStone(ctx, 18, 36);
    else drawStuccoNoise(ctx, 240);

    const floorH = H / floors;
    const bayW = W / bays;
    drawPlinthBase(ctx, floorH * 0.95, pal.base);

    // Esquinales de sillería en ambos extremos de la fachada
    const quoinW = Math.max(10, W * 0.045);
    for (let y = 0; y < H; y += 16) {
      const qw = ((y / 16) % 2 === 0) ? quoinW : quoinW * 0.65;
      d.fillStyle = pal.trim;
      d.fillRect(0, y, qw, 14);
      d.fillRect(W - qw, y, qw, 14);
      b.fillStyle = '#e5e5e5';
      b.fillRect(0, y, qw, 14);
      b.fillRect(W - qw, y, qw, 14);
    }

    // Plantas nobles con balcones señoriales y frontones
    for (let f = 0; f < floors - 1; f++) {
      const yTop = f * floorH;
      d.fillStyle = pal.trim;
      d.fillRect(0, yTop, W, 4);
      for (let i = 0; i < bays; i++) {
        const cx = i * bayW + bayW * 0.5;
        const ww = bayW * 0.42;
        const wh = floorH * 0.60;
        drawWindowPane(ctx, cx - ww * 0.5, yTop + floorH * 0.24, ww, wh, {
          framePad: 3,
          pediment: 'triangle',
          balcony: true,
          lit: ((f + i) % 3 === 0),
          litColor: '#ffe099'
        });
      }
    }

    // Portón señorial de carruajes con arco de piedra en planta baja
    const midBay = Math.floor(bays * 0.5);
    for (let i = 0; i < bays; i++) {
      const cx = i * bayW + bayW * 0.5;
      if (role === 'front' && i === midBay) {
        drawArchOpening(ctx, cx, H, bayW * 0.68, floorH * 0.84, '#3a2418', pal.trim, null);
      } else {
        const ww = bayW * 0.40;
        const wh = floorH * 0.48;
        drawWindowPane(ctx, cx - ww * 0.5, H - floorH + floorH * 0.24, ww, wh, {
          framePad: 3,
          balcony: true
        });
      }
    }

    drawCorniceTop(ctx, Math.max(7, H * 0.038), pal.trim);
  }

  // ===========================================================================
  // 12. GARAJE / CASETA / ANEXO
  // ===========================================================================
  function drawGarageShedFacade(ctx) {
    const { d, b, W, H, role, pal, variantIdx } = ctx;
    if (variantIdx === 1) drawBrickPattern(ctx, 7, 18);
    else drawStuccoNoise(ctx, 160);

    drawPlinthBase(ctx, Math.max(14, H * 0.18), pal.base);

    if (role === 'front') {
      const gw = W * 0.68;
      const gh = H * 0.72;
      const gx = (W - gw) * 0.5;
      const gy = H - gh;
      d.fillStyle = '#525b66';
      d.fillRect(gx, gy, gw, gh);
      for (let sy = gy; sy < H; sy += 8) {
        d.fillStyle = 'rgba(0,0,0,0.22)';
        d.fillRect(gx, sy, gw, 1.5);
        b.fillStyle = '#484848';
        b.fillRect(gx, sy, gw, 1.5);
      }
      d.strokeStyle = '#1f2937';
      d.lineWidth = 2;
      d.strokeRect(gx, gy, gw, gh);
    } else {
      // Rejilla de ventilación discreta
      d.fillStyle = '#334155';
      d.fillRect(W * 0.35, H * 0.28, W * 0.30, H * 0.14);
    }

    drawCorniceTop(ctx, Math.max(4, H * 0.04), pal.trim);
  }

  GW.Builders = GW.Builders || {};
  GW.Builders.ProceduralFacades = {
    ARCH_TYPES: ARCH_TYPES,
    classifyBuilding: classifyBuilding,
    resolveStyleOverride: resolveStyleOverride,
    getTypeCatalogList: getTypeCatalogList,
    getFacadeMaterial: getFacadeMaterial,
    setGlobalWindowGlow: setGlobalWindowGlow,
    pruneUnusedMaterials: pruneUnusedMaterials,
    purgeAll: purgeAll,
    getCacheSize: getCacheSize
  };
})(window.GeoWorld = window.GeoWorld || {});
