// CONSTRUCTOR 3D DE BARCOS, VELEROS Y YATES AMARRADOS EN PUERTOS (100% Vanilla JS + Three.js r147)
// - Detecta amarres reales sobre agua en pantalanes (pier/jetty: amarre de popa perpendicular en ambos lados),
//   muelles poligonales (quay: amarre abarloado paralelo al cantil) y dársenas deportivas (leisure=marina).
// - 4 tipologías náuticas mediterráneas con casco en V estilizado (proa afilada, espejo de popa, cubierta):
//   * Velero de crucero (mástil de aluminio, crucetas, botavara con vela mayor enrollada y luz de fondeo).
//   * Yate / Crucero a motor (cabina acristalada panorámica, arco de radar y plataforma de baño).
//   * Lancha deportiva (casco compacto ágil, consola/parabrisas y toldo bimini).
//   * Barco pesquero mediterráneo (casco azul/rojo/ocre, puente de mando y pluma de pesca en muelles).
// - Animación suave de cabeceo/balanceo independiente por embarcación, cabos de amarre al pantalán
//   y luces cálidas de cabina/tope de mástil automáticas al atardecer y de noche.
(function (GW) {
  'use strict';

  const WATER_CLASS = { SEA: 1, LAKE: 2, RIVER: 3, BEACH: 4, POOL: 5 };
  let sharedAssets = null;

  const HULL_PALETTES = {
    sailboat: [0xf8fafc, 0xf1f5f9, 0x1e3a5f, 0x0f2942, 0xe2e8f0, 0x7f1d1d],
    yacht: [0xffffff, 0xf8fafc, 0xe2e8f0, 0x1e293b, 0x334155],
    motorboat: [0xf8fafc, 0x2563eb, 0xb91c1c, 0x0f766e, 0xe2e8f0, 0xd97706],
    fishing: [0x1d4ed8, 0x991b1b, 0x047857, 0xb45309, 0x1e3a5f, 0x475569]
  };

  function hash2(a, b) {
    const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453123;
    return x - Math.floor(x);
  }

  /**
   * Construye la geometría de un casco náutico en V estilizado (longitud normalizada Z en [-0.5, +0.5],
   * manga X en [-0.5, +0.5], calado/francobordo Y en [-0.30, +0.70], proa afilada hacia +Z).
   * Todas las caras tienen winding CCW saliente verificado.
   */
  function createBoatHullGeometry() {
    // Secciones longitudinales (z, halfWidthTop, halfWidthKeel, yTop, yKeel)
    const sections = [
      { z: -0.50, wt: 0.40, wk: 0.28, yt: 0.56, yk: -0.22 }, // Espejo de popa (transom)
      { z: -0.18, wt: 0.50, wk: 0.34, yt: 0.58, yk: -0.28 }, // Popa-centro (manga máxima)
      { z:  0.16, wt: 0.44, wk: 0.22, yt: 0.64, yk: -0.26 }, // Proa-media
      { z:  0.38, wt: 0.24, wk: 0.08, yt: 0.72, yk: -0.18 }, // Amura
      { z:  0.52, wt: 0.015, wk: 0.008, yt: 0.80, yk: -0.04 } // Roda de proa (bow)
    ];

    const pos = [];
    const idx = [];
    let vOff = 0;

    function pushQuad(a, b, c, d) {
      pos.push(
        a[0], a[1], a[2],
        b[0], b[1], b[2],
        c[0], c[1], c[2],
        d[0], d[1], d[2]
      );
      idx.push(vOff, vOff + 1, vOff + 2, vOff, vOff + 2, vOff + 3);
      vOff += 4;
    }

    for (let i = 0; i < sections.length - 1; i++) {
      const s0 = sections[i];
      const s1 = sections[i + 1];

      // En Three.js (+Y arriba, +Z proa): estribor = -X, babor = +X
      const P0_t = [ s0.wt, s0.yt, s0.z];
      const P1_t = [ s1.wt, s1.yt, s1.z];
      const P0_k = [ s0.wk, s0.yk, s0.z];
      const P1_k = [ s1.wk, s1.yk, s1.z];

      const S0_t = [-s0.wt, s0.yt, s0.z];
      const S1_t = [-s1.wt, s1.yt, s1.z];
      const S0_k = [-s0.wk, s0.yk, s0.z];
      const S1_k = [-s1.wk, s1.yk, s1.z];

      // Costado Babor (+X): outward normal +X
      pushQuad(P0_t, P1_t, P1_k, P0_k);
      // Costado Estribor (-X): outward normal -X
      pushQuad(S0_t, S0_k, S1_k, S1_t);
      // Fondo / Quilla (-Y): outward normal -Y
      pushQuad(P0_k, P1_k, S1_k, S0_k);
      // Cubierta superior (+Y): outward normal +Y
      pushQuad(P0_t, S0_t, S1_t, P1_t);
    }

    // Espejo de popa (-Z): outward normal -Z
    const stern = sections[0];
    pushQuad(
      [ stern.wt, stern.yt, stern.z],
      [ stern.wk, stern.yk, stern.z],
      [-stern.wk, stern.yk, stern.z],
      [-stern.wt, stern.yt, stern.z]
    );

    // Remate de proa (+Z): outward normal +Z
    const bow = sections[sections.length - 1];
    pushQuad(
      [-bow.wt, bow.yt, bow.z],
      [-bow.wk, bow.yk, bow.z],
      [ bow.wk, bow.yk, bow.z],
      [ bow.wt, bow.yt, bow.z]
    );

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    geo.userData.shared = true;
    return geo;
  }

  /**
   * Construye la cubierta interior en teca (ligeramente elevada sobre la tapa del casco).
   */
  function createDeckGeometry() {
    const sections = [
      { z: -0.47, w: 0.34, y: 0.59 },
      { z: -0.18, w: 0.42, y: 0.61 },
      { z:  0.16, w: 0.36, y: 0.67 },
      { z:  0.37, w: 0.18, y: 0.74 },
      { z:  0.48, w: 0.02, y: 0.81 }
    ];
    const pos = [];
    const idx = [];
    let vOff = 0;

    for (let i = 0; i < sections.length - 1; i++) {
      const a = sections[i], b = sections[i + 1];
      pos.push(
         a.w, a.y, a.z,
        -a.w, a.y, a.z,
        -b.w, b.y, b.z,
         b.w, b.y, b.z
      );
      idx.push(vOff, vOff + 1, vOff + 2, vOff, vOff + 2, vOff + 3);
      vOff += 4;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    geo.userData.shared = true;
    return geo;
  }

  /**
   * Geometría combinada del aparejo de velero (mástil + 2 crucetas + botavara + vela mayor enrollada).
   * Base en y=0, altura normalizada ~1.0 (se escala por mastH y length).
   */
  function createSailRigGeometry() {
    const parts = [];

    function addBox(w, h, d, x, y, z, rx) {
      const g = new THREE.BoxGeometry(w, h, d);
      if (rx) g.rotateX(rx);
      g.translate(x, y, z);
      parts.push(g);
    }

    // Mástil principal esbelto (altura = 1.0)
    addBox(0.016, 1.0, 0.018, 0, 0.5, 0, 0);
    // 2 pares de crucetas (spreaders)
    addBox(0.24, 0.010, 0.012, 0, 0.46, 0, 0);
    addBox(0.16, 0.008, 0.010, 0, 0.74, 0, 0);
    // Botavara horizontal hacia popa (-Z) + funda de vela mayor enrollada
    addBox(0.026, 0.032, 0.34, 0, 0.14, -0.17, 0);

    return mergeSimpleGeometries(parts);
  }

  function mergeSimpleGeometries(geos) {
    let totalVerts = 0;
    const nonIndexed = geos.map(function (g) {
      const ni = g.index ? g.toNonIndexed() : g;
      totalVerts += ni.attributes.position.count;
      return ni;
    });
    const pos = new Float32Array(totalVerts * 3);
    const norm = new Float32Array(totalVerts * 3);
    let off = 0;
    for (let i = 0; i < nonIndexed.length; i++) {
      const p = nonIndexed[i].attributes.position.array;
      const n = nonIndexed[i].attributes.normal.array;
      pos.set(p, off);
      norm.set(n, off);
      off += p.length;
      if (nonIndexed[i] !== geos[i]) nonIndexed[i].dispose();
      geos[i].dispose();
    }
    const merged = new THREE.BufferGeometry();
    merged.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    merged.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
    merged.userData.shared = true;
    return merged;
  }

  function getSharedBoatAssets() {
    if (sharedAssets) return sharedAssets;

    const hullGeo = createBoatHullGeometry();
    const deckGeo = createDeckGeometry();
    const rigGeo = createSailRigGeometry();

    const cabinGeo = new THREE.BoxGeometry(1, 1, 1);
    cabinGeo.translate(0, 0.5, 0);
    cabinGeo.userData.shared = true;

    const windowGeo = new THREE.BoxGeometry(1.02, 0.50, 0.86);
    windowGeo.translate(0, 0.58, 0.04);
    windowGeo.userData.shared = true;

    const lightGeo = new THREE.SphereGeometry(0.11, 6, 5);
    lightGeo.userData.shared = true;

    const furledSailGeo = new THREE.CylinderGeometry(0.09, 0.12, 1.0, 6);
    furledSailGeo.rotateX(Math.PI * 0.5);
    furledSailGeo.userData.shared = true;

    function makeStd(opts) {
      const m = new THREE.MeshStandardMaterial(opts);
      m.userData.shared = true;
      return m;
    }

    const hullMat = makeStd({ roughness: 0.28, metalness: 0.18 });
    const deckMat = makeStd({ color: 0xb99668, roughness: 0.84, metalness: 0.04 });
    const cabinMat = makeStd({ color: 0xf4f6f8, roughness: 0.32, metalness: 0.12 });
    const windowMat = makeStd({
      color: 0x16293d,
      emissive: new THREE.Color(0xffc978),
      emissiveIntensity: 0.05,
      roughness: 0.12,
      metalness: 0.65
    });
    const mastMat = makeStd({ color: 0xd8dee6, roughness: 0.32, metalness: 0.78 });
    const sailCoverMat = makeStd({ color: 0x1e40af, roughness: 0.85, metalness: 0.05 });
    const anchorLightMat = makeStd({
      color: 0xfff8dc,
      emissive: new THREE.Color(0xffe099),
      emissiveIntensity: 0.15,
      roughness: 0.2
    });
    const ropeMat = new THREE.LineBasicMaterial({ color: 0xd6cfc2, transparent: true, opacity: 0.68 });
    ropeMat.userData.shared = true;

    sharedAssets = {
      hullGeo: hullGeo,
      deckGeo: deckGeo,
      cabinGeo: cabinGeo,
      windowGeo: windowGeo,
      rigGeo: rigGeo,
      furledSailGeo: furledSailGeo,
      lightGeo: lightGeo,
      hullMat: hullMat,
      deckMat: deckMat,
      cabinMat: cabinMat,
      windowMat: windowMat,
      mastMat: mastMat,
      sailCoverMat: sailCoverMat,
      anchorLightMat: anchorLightMat,
      ropeMat: ropeMat
    };
    return sharedAssets;
  }

  function distSqPointToSeg2D(px, pz, ax, az, bx, bz) {
    const abx = bx - ax, abz = bz - az;
    const lenSq = abx * abx + abz * abz;
    if (lenSq < 1e-8) {
      const dx = px - ax, dz = pz - az;
      return dx * dx + dz * dz;
    }
    let t = ((px - ax) * abx + (pz - az) * abz) / lenSq;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
    const dx = px - (ax + abx * t);
    const dz = pz - (az + abz * t);
    return dx * dx + dz * dz;
  }

  /**
   * Detecta y calcula todos los amarres válidos del sector sobre agua en pantalanes, muelles y marinas.
   */
  function computeHarborBerths(hydrology, buildings, elevationSampler) {
    if (!hydrology || !hydrology.hasWater) return [];

    const maxBoats = GW.CONFIG.MAX_BOATS || 110;
    const linearPiers = hydrology.piers || [];
    const polyPiers = hydrology.pierPolygons || [];
    const marinaPolys = hydrology.marinaPolygons || [];

    // Solo poblar barcos si existen infraestructuras portuarias o zonas de marina en agua de mar/lago
    const hasPortInfra = linearPiers.length > 0 || polyPiers.length > 0 || marinaPolys.length > 0;
    if (!hasPortInfra) return [];

    const bBoxes = (buildings || []).map(function (b) {
      return { box: GW.Geo.computeBBoxXZ(b.outerRing), ring: b.outerRing };
    });

    function isInsideAnyBuilding(x, z) {
      for (let i = 0; i < bBoxes.length; i++) {
        const bb = bBoxes[i].box;
        if (x >= bb.minX - 1 && x <= bb.maxX + 1 && z >= bb.minZ - 1 && z <= bb.maxZ + 1) {
          if (GW.Geo.pointInPolygonXZ(x, z, bBoxes[i].ring)) return true;
        }
      }
      return false;
    }

    function isInsideAnyPierPoly(x, z) {
      for (let i = 0; i < polyPiers.length; i++) {
        const pp = polyPiers[i];
        const bb = pp.bbox;
        if (x >= bb.minX - 0.5 && x <= bb.maxX + 0.5 && z >= bb.minZ - 0.5 && z <= bb.maxZ + 0.5) {
          if (GW.Geo.pointInPolygonXZ(x, z, pp.outer)) return true;
        }
      }
      return false;
    }

    function isInsideMarina(x, z) {
      for (let i = 0; i < marinaPolys.length; i++) {
        const mp = marinaPolys[i];
        const bb = mp.bbox;
        if (x >= bb.minX && x <= bb.maxX && z >= bb.minZ && z <= bb.maxZ) {
          if (GW.Geo.pointInPolygonXZ(x, z, mp.outer)) return true;
        }
      }
      return false;
    }

    function isTooCloseToAnyLinearPier(x, z, clearance) {
      for (let i = 0; i < linearPiers.length; i++) {
        const lp = linearPiers[i];
        const minR = (lp.width || 3.4) * 0.5 + clearance;
        const minRSq = minR * minR;
        const pts = lp.points;
        for (let k = 0; k < pts.length - 1; k++) {
          if (distSqPointToSeg2D(x, z, pts[k].x, pts[k].z, pts[k + 1].x, pts[k + 1].z) < minRSq) {
            return true;
          }
        }
      }
      return false;
    }

    function isSuitableWater(x, z) {
      const info = hydrology.getWaterInfoXZ(x, z);
      if (!info) return null;
      // Permitir barcos en Mar, Lagos/Pantanos, o en Ríos solo si está explícitamente dentro de una marina
      if (info.cls === WATER_CLASS.SEA || info.cls === WATER_CLASS.LAKE) return info;
      if (info.cls === WATER_CLASS.RIVER && isInsideMarina(x, z)) return info;
      return null;
    }

    const boats = [];

    function overlapsExistingBoat(cx, cz, radius) {
      for (let i = 0; i < boats.length; i++) {
        const o = boats[i];
        const minD = radius + o.collisionR;
        const dx = cx - o.x;
        const dz = cz - o.z;
        if (dx * dx + dz * dz < minD * minD) return true;
      }
      return false;
    }

    function createBoatSpec(seed, preferFishing) {
      const r = hash2(seed, 17.3);
      const r2 = hash2(seed, 53.1);
      const r3 = hash2(seed, 91.7);
      let kind = 'sailboat';
      if (preferFishing && r < 0.34) kind = 'fishing';
      else if (r < 0.50) kind = 'sailboat';
      else if (r < 0.78) kind = 'yacht';
      else kind = 'motorboat';

      let len, wid, hullH, mastH;
      if (kind === 'sailboat') {
        len = 8.4 + r2 * 4.6;
        wid = 2.7 + r2 * 1.1;
        hullH = 1.35 + r2 * 0.45;
        mastH = len * (1.12 + r3 * 0.20);
      } else if (kind === 'yacht') {
        len = 9.0 + r2 * 5.2;
        wid = 3.0 + r2 * 1.25;
        hullH = 1.55 + r2 * 0.55;
        mastH = 0;
      } else if (kind === 'fishing') {
        len = 9.2 + r2 * 4.2;
        wid = 3.1 + r2 * 1.0;
        hullH = 1.65 + r2 * 0.40;
        mastH = 4.2 + r3 * 1.6;
      } else {
        len = 5.6 + r2 * 2.4;
        wid = 2.15 + r2 * 0.65;
        hullH = 1.05 + r2 * 0.25;
        mastH = 0;
      }

      const pal = HULL_PALETTES[kind];
      const hullColor = pal[Math.floor(r3 * pal.length) % pal.length];
      const sailCovers = [0x1e3a8a, 0x0f766e, 0x991b1b, 0x334155, 0x1e293b];
      const coverColor = sailCovers[Math.floor(r2 * sailCovers.length) % sailCovers.length];

      return {
        kind: kind,
        len: len,
        wid: wid,
        hullH: hullH,
        mastH: mastH,
        hullColor: hullColor,
        coverColor: coverColor,
        phase: r * Math.PI * 2,
        rollFreq: 1.05 + r2 * 0.55,
        pitchFreq: 0.85 + r3 * 0.45
      };
    }

    function tryPlaceBoat(cx, cz, yaw, spec, tiePoints, mooringMode) {
      if (boats.length >= maxBoats) return false;
      const fwdX = Math.sin(yaw);
      const fwdZ = Math.cos(yaw);
      const halfL = spec.len * 0.5;
      const collR = Math.max(spec.wid * 0.62, spec.len * 0.34);

      if (overlapsExistingBoat(cx, cz, collR)) return false;

      // Comprobar que centro, proa y popa están sobre agua despejada y no chocan con edificios o muelles
      const checkPts = [
        [cx, cz],
        [cx + fwdX * (halfL * 0.92), cz + fwdZ * (halfL * 0.92)],
        [cx - fwdX * (halfL * 0.88), cz - fwdZ * (halfL * 0.88)]
      ];

      let centerWaterInfo = null;
      for (let i = 0; i < checkPts.length; i++) {
        const px = checkPts[i][0], pz = checkPts[i][1];
        const wi = isSuitableWater(px, pz);
        if (!wi) return false;
        if (i === 0) centerWaterInfo = wi;
        if (isInsideAnyBuilding(px, pz) || isInsideAnyPierPoly(px, pz)) return false;
      }

      // Evitar atravesar otro pantalán cercano
      if (isTooCloseToAnyLinearPier(cx + fwdX * (halfL * 0.55), cz + fwdZ * (halfL * 0.55), 0.7)) {
        return false;
      }

      const wRaw = centerWaterInfo.waterElevRaw;
      const baseY = elevationSampler.rawToSceneY ? elevationSampler.rawToSceneY(wRaw) : 0;

      boats.push({
        x: cx,
        z: cz,
        y: baseY,
        waterElevRaw: wRaw,
        yaw: yaw,
        spec: spec,
        collisionR: collR,
        tiePoints: tiePoints || [],
        mooringMode: mooringMode
      });
      return true;
    }

    // =========================================================================
    // 1. AMARRES PERPENDICULARES (DE POPA) A AMBOS LADOS DE PANTALANES (pier / jetty)
    // =========================================================================
    let seedCounter = 1;
    for (let pIdx = 0; pIdx < linearPiers.length; pIdx++) {
      if (boats.length >= maxBoats) break;
      const pier = linearPiers[pIdx];
      if (pier.kind === 'breakwater' || pier.kind === 'groyne') continue;

      const pts = pier.points;
      const pierHalfW = (pier.width || 3.4) * 0.5;
      const slotSpacing = 4.9;

      for (let k = 0; k < pts.length - 1; k++) {
        const a = pts[k], b = pts[k + 1];
        const dx = b.x - a.x, dz = b.z - a.z;
        const segLen = Math.hypot(dx, dz);
        if (segLen < 5.5) continue;

        const ux = dx / segLen, uz = dz / segLen;
        const rightX = -uz, rightZ = ux;

        for (let d = 3.2; d <= segLen - 2.8; d += slotSpacing) {
          if (boats.length >= maxBoats) break;
          const bx = a.x + ux * d;
          const bz = a.z + uz * d;

          for (let side = -1; side <= 1; side += 2) {
            seedCounter++;
            // Dejar ~14% de plazas libres para realismo natural de puerto deportivo
            if (hash2(bx + side * 3.1, bz) < 0.14) continue;

            const nx = rightX * side;
            const nz = rightZ * side;
            const spec = createBoatSpec(seedCounter + bx * 0.13 + bz * 0.17, false);

            // Posicionar popa junto al pantalán y proa apuntando hacia el agua abierta (yaw = atan2(nx, nz))
            const centerOff = pierHalfW + spec.len * 0.5 + 0.95;
            const cx = bx + nx * centerOff;
            const cz = bz + nz * centerOff;
            const yaw = Math.atan2(nx, nz) + (hash2(seedCounter, 9.2) - 0.5) * 0.08;

            // 2 puntos de amarre sobre el borde del pantalán
            const tieYOff = 1.15;
            const edgeX = bx + nx * (pierHalfW - 0.15);
            const edgeZ = bz + nz * (pierHalfW - 0.15);
            const tieSpread = Math.min(1.5, spec.wid * 0.45);
            const ties = [
              { dockX: edgeX + ux * tieSpread, dockZ: edgeZ + uz * tieSpread, dockOffY: tieYOff, localBoat: [-spec.wid * 0.34, spec.hullH * 0.55, -spec.len * 0.46] },
              { dockX: edgeX - ux * tieSpread, dockZ: edgeZ - uz * tieSpread, dockOffY: tieYOff, localBoat: [ spec.wid * 0.34, spec.hullH * 0.55, -spec.len * 0.46] }
            ];

            tryPlaceBoat(cx, cz, yaw, spec, ties, 'stern');
          }
        }
      }
    }

    // =========================================================================
    // 2. AMARRES ABARLOADOS (PARALELOS) O DE POPA EN MUELLES POLIGONALES (quay / pier)
    // =========================================================================
    for (let i = 0; i < polyPiers.length; i++) {
      if (boats.length >= maxBoats) break;
      const pp = polyPiers[i];
      if (pp.kind === 'breakwater' || pp.kind === 'groyne') continue;
      const ring = GW.Geo.ensureWinding(pp.outer, true);

      for (let e = 0; e < ring.length; e++) {
        if (boats.length >= maxBoats) break;
        const a = ring[e];
        const b = ring[(e + 1) % ring.length];
        const dx = b.x - a.x, dz = b.z - a.z;
        const len = Math.hypot(dx, dz);
        if (len < 12.0) continue;

        const ux = dx / len, uz = dz / len;
        const outNx = dz / len, outNz = -dx / len;

        // Comprobar si este cantil da a agua abierta
        const midX = (a.x + b.x) * 0.5;
        const midZ = (a.z + b.z) * 0.5;
        if (!isSuitableWater(midX + outNx * 4.0, midZ + outNz * 4.0)) continue;

        const alongStep = 14.5;
        for (let d = 7.0; d <= len - 7.0; d += alongStep) {
          if (boats.length >= maxBoats) break;
          seedCounter++;
          if (hash2(midX + d, midZ) < 0.22) continue;

          const spec = createBoatSpec(seedCounter * 3.1, true);
          const ex = a.x + ux * d;
          const ez = a.z + uz * d;

          // Amarre paralelo al cantil del muelle (abarloado)
          const off = spec.wid * 0.5 + 1.05;
          const cx = ex + outNx * off;
          const cz = ez + outNz * off;
          const flipDir = (seedCounter % 2 === 0) ? 1 : -1;
          const yaw = Math.atan2(ux * flipDir, uz * flipDir);

          // Lado del barco pegado al muelle (en local del barco: si flipDir=1, muelle está a la izquierda +X o derecha -X)
          const localSideSign = flipDir > 0 ? 1 : -1;
          const ties = [
            { dockX: ex + ux * (spec.len * 0.42), dockZ: ez + uz * (spec.len * 0.42), dockOffY: 1.35, localBoat: [localSideSign * spec.wid * 0.38, spec.hullH * 0.56, flipDir * spec.len * 0.36] },
            { dockX: ex - ux * (spec.len * 0.42), dockZ: ez - uz * (spec.len * 0.42), dockOffY: 1.35, localBoat: [localSideSign * spec.wid * 0.38, spec.hullH * 0.56, -flipDir * spec.len * 0.36] }
          ];

          tryPlaceBoat(cx, cz, yaw, spec, ties, 'alongside');
        }
      }
    }

    // =========================================================================
    // 3. FONDEADERO EN MARINAS SIN PANTALANES DETALLADOS (leisure=marina)
    // =========================================================================
    if (marinaPolys.length > 0 && boats.length < 18) {
      for (let m = 0; m < marinaPolys.length; m++) {
        const mp = marinaPolys[m];
        const bb = mp.bbox;
        const step = 18.0;
        for (let wz = bb.minZ + 10; wz <= bb.maxZ - 10; wz += step) {
          for (let wx = bb.minX + 10; wx <= bb.maxX - 10; wx += step) {
            if (boats.length >= Math.min(maxBoats, 42)) break;
            if (!GW.Geo.pointInPolygonXZ(wx, wz, mp.outer)) continue;
            seedCounter++;
            if (hash2(wx, wz) < 0.48) continue;

            const jx = wx + (hash2(wx, wz + 5) - 0.5) * 6.0;
            const jz = wz + (hash2(wx + 7, wz) - 0.5) * 6.0;
            const wi = isSuitableWater(jx, jz);
            if (!wi || wi.distToShore < 9.5) continue;

            const spec = createBoatSpec(seedCounter * 5.7, false);
            const yaw = 0.65 + (hash2(jx, jz) - 0.5) * 0.45;
            tryPlaceBoat(jx, jz, yaw, spec, [], 'anchored');
          }
        }
      }
    }

    return boats;
  }

  /**
   * Construye el grupo 3D de barcos y veleros instanciados en GPU con animación de olas y luces nocturnas.
   */
  function buildHarborBoats(hydrology, buildings, elevationSampler) {
    const group = new THREE.Group();
    group.name = 'HarborBoatsGroup';

    const boats = computeHarborBerths(hydrology, buildings, elevationSampler);
    if (boats.length === 0) {
      return {
        group: group,
        count: 0,
        updateTime: function () {},
        updateRelief: function () {},
        setNightIntensity: function () {}
      };
    }

    const assets = getSharedBoatAssets();
    const total = boats.length;

    // Separar sub-índices para mástiles (veleros + pesqueros) y luces de fondeo (veleros)
    const riggedList = [];
    const sailCoverList = [];
    const anchorLightList = [];

    for (let i = 0; i < total; i++) {
      const sp = boats[i].spec;
      if (sp.mastH > 0) riggedList.push(i);
      if (sp.kind === 'sailboat') {
        sailCoverList.push(i);
        anchorLightList.push(i);
      }
    }

    const hullMesh = new THREE.InstancedMesh(assets.hullGeo, assets.hullMat, total);
    const deckMesh = new THREE.InstancedMesh(assets.deckGeo, assets.deckMat, total);
    const cabinMesh = new THREE.InstancedMesh(assets.cabinGeo, assets.cabinMat, total);
    const windowMesh = new THREE.InstancedMesh(assets.windowGeo, assets.windowMat, total);

    hullMesh.castShadow = true;
    hullMesh.receiveShadow = true;
    cabinMesh.castShadow = true;

    const rigMesh = riggedList.length > 0
      ? new THREE.InstancedMesh(assets.rigGeo, assets.mastMat, riggedList.length)
      : null;
    const coverMesh = sailCoverList.length > 0
      ? new THREE.InstancedMesh(assets.furledSailGeo, assets.sailCoverMat, sailCoverList.length)
      : null;
    const anchorLightMesh = anchorLightList.length > 0
      ? new THREE.InstancedMesh(assets.lightGeo, assets.anchorLightMat, anchorLightList.length)
      : null;

    // Asignar colores individuales de cascos y fundas de velas
    const colTmp = new THREE.Color();
    for (let i = 0; i < total; i++) {
      colTmp.setHex(boats[i].spec.hullColor);
      hullMesh.setColorAt(i, colTmp);
      colTmp.setHex(boats[i].spec.kind === 'fishing' ? 0xf1f5f9 : 0xf8fafc);
      cabinMesh.setColorAt(i, colTmp);
    }
    if (hullMesh.instanceColor) hullMesh.instanceColor.needsUpdate = true;
    if (cabinMesh.instanceColor) cabinMesh.instanceColor.needsUpdate = true;

    if (coverMesh) {
      for (let k = 0; k < sailCoverList.length; k++) {
        colTmp.setHex(boats[sailCoverList[k]].spec.coverColor);
        coverMesh.setColorAt(k, colTmp);
      }
      if (coverMesh.instanceColor) coverMesh.instanceColor.needsUpdate = true;
    }

    group.add(hullMesh, deckMesh, cabinMesh, windowMesh);
    if (rigMesh) group.add(rigMesh);
    if (coverMesh) group.add(coverMesh);
    if (anchorLightMesh) group.add(anchorLightMesh);

    // Cabos de amarre estáticos (LineSegments ligeros)
    const ropePositions = [];
    const ropeMeta = [];
    for (let i = 0; i < total; i++) {
      const bt = boats[i];
      if (!bt.tiePoints || bt.tiePoints.length === 0) continue;
      const cosY = Math.cos(bt.yaw), sinY = Math.sin(bt.yaw);
      for (let t = 0; t < bt.tiePoints.length; t++) {
        const tp = bt.tiePoints[t];
        const lx = tp.localBoat[0], ly = tp.localBoat[1], lz = tp.localBoat[2];
        const bx = bt.x + lx * cosY + lz * sinY;
        const bz = bt.z - lx * sinY + lz * cosY;
        const by = bt.y + ly;
        const dy = bt.y + tp.dockOffY;
        ropePositions.push(tp.dockX, dy, tp.dockZ, bx, by, bz);
        ropeMeta.push({ boatIdx: i, dockOffY: tp.dockOffY, localY: ly });
      }
    }

    let ropeLines = null;
    if (ropePositions.length > 0) {
      const ropeGeo = new THREE.BufferGeometry();
      ropeGeo.setAttribute('position', new THREE.Float32BufferAttribute(ropePositions, 3));
      ropeLines = new THREE.LineSegments(ropeGeo, assets.ropeMat);
      group.add(ropeLines);
    }

    // Objetos reutilizables para animar balanceo en olas con 0 GC
    const dummy = new THREE.Object3D();
    const boatQuat = new THREE.Quaternion();
    const boatEuler = new THREE.Euler(0, 0, 0, 'YXZ');
    const localOff = new THREE.Vector3();
    let lastAnimTime = -1;

    function syncBoatTransforms(t) {
      for (let i = 0; i < total; i++) {
        const bt = boats[i];
        const sp = bt.spec;

        const bobY = Math.sin(t * sp.pitchFreq + bt.phase) * 0.045;
        const roll = Math.sin(t * sp.rollFreq + bt.phase * 1.3) * 0.038;
        const pitch = Math.cos(t * sp.pitchFreq + bt.phase * 0.7) * 0.018;
        const yCur = bt.y + bobY;

        boatEuler.set(pitch, bt.yaw, roll, 'YXZ');
        boatQuat.setFromEuler(boatEuler);

        // 1. Casco + cubierta teca
        dummy.position.set(bt.x, yCur, bt.z);
        dummy.quaternion.copy(boatQuat);
        dummy.scale.set(sp.wid, sp.hullH, sp.len);
        dummy.updateMatrix();
        hullMesh.setMatrixAt(i, dummy.matrix);
        deckMesh.setMatrixAt(i, dummy.matrix);

        // 2. Cabina / superestructura según tipología
        let cabW, cabH, cabL, cabY, cabZ;
        if (sp.kind === 'sailboat') {
          cabW = sp.wid * 0.56;
          cabH = sp.hullH * 0.42;
          cabL = sp.len * 0.38;
          cabY = sp.hullH * 0.58;
          cabZ = sp.len * 0.04;
        } else if (sp.kind === 'yacht') {
          cabW = sp.wid * 0.68;
          cabH = sp.hullH * 0.72;
          cabL = sp.len * 0.48;
          cabY = sp.hullH * 0.58;
          cabZ = -sp.len * 0.02;
        } else if (sp.kind === 'fishing') {
          cabW = sp.wid * 0.60;
          cabH = sp.hullH * 1.05;
          cabL = sp.len * 0.28;
          cabY = sp.hullH * 0.58;
          cabZ = sp.len * 0.14;
        } else {
          // Lancha deportiva (consola baja)
          cabW = sp.wid * 0.52;
          cabH = sp.hullH * 0.44;
          cabL = sp.len * 0.26;
          cabY = sp.hullH * 0.56;
          cabZ = sp.len * 0.08;
        }

        localOff.set(0, cabY, cabZ).applyQuaternion(boatQuat);
        dummy.position.set(bt.x + localOff.x, yCur + localOff.y, bt.z + localOff.z);
        dummy.quaternion.copy(boatQuat);
        dummy.scale.set(cabW, cabH, cabL);
        dummy.updateMatrix();
        cabinMesh.setMatrixAt(i, dummy.matrix);
        windowMesh.setMatrixAt(i, dummy.matrix);
      }

      // 3. Mástiles + crucetas + botavara (veleros y pesqueros)
      if (rigMesh) {
        for (let k = 0; k < riggedList.length; k++) {
          const bt = boats[riggedList[k]];
          const sp = bt.spec;
          const bobY = Math.sin(t * sp.pitchFreq + bt.phase) * 0.045;
          const roll = Math.sin(t * sp.rollFreq + bt.phase * 1.3) * 0.038;
          const pitch = Math.cos(t * sp.pitchFreq + bt.phase * 0.7) * 0.018;
          boatEuler.set(pitch, bt.yaw, roll, 'YXZ');
          boatQuat.setFromEuler(boatEuler);

          const mastZ = sp.kind === 'fishing' ? sp.len * 0.02 : sp.len * 0.08;
          localOff.set(0, sp.hullH * 0.62, mastZ).applyQuaternion(boatQuat);
          dummy.position.set(bt.x + localOff.x, bt.y + bobY + localOff.y, bt.z + localOff.z);
          dummy.quaternion.copy(boatQuat);
          dummy.scale.set(sp.mastH, sp.mastH, sp.mastH);
          dummy.updateMatrix();
          rigMesh.setMatrixAt(k, dummy.matrix);
        }
        rigMesh.instanceMatrix.needsUpdate = true;
      }

      // 4. Funda de vela mayor enrollada sobre la botavara
      if (coverMesh) {
        for (let k = 0; k < sailCoverList.length; k++) {
          const bt = boats[sailCoverList[k]];
          const sp = bt.spec;
          const bobY = Math.sin(t * sp.pitchFreq + bt.phase) * 0.045;
          const roll = Math.sin(t * sp.rollFreq + bt.phase * 1.3) * 0.038;
          const pitch = Math.cos(t * sp.pitchFreq + bt.phase * 0.7) * 0.018;
          boatEuler.set(pitch, bt.yaw, roll, 'YXZ');
          boatQuat.setFromEuler(boatEuler);

          const boomLen = sp.mastH * 0.30;
          localOff.set(0, sp.hullH * 0.62 + sp.mastH * 0.155, sp.len * 0.08 - boomLen * 0.54).applyQuaternion(boatQuat);
          dummy.position.set(bt.x + localOff.x, bt.y + bobY + localOff.y, bt.z + localOff.z);
          dummy.quaternion.copy(boatQuat);
          dummy.scale.set(1.0, 1.0, boomLen);
          dummy.updateMatrix();
          coverMesh.setMatrixAt(k, dummy.matrix);
        }
        coverMesh.instanceMatrix.needsUpdate = true;
      }

      // 5. Luz de fondeo en el tope del mástil
      if (anchorLightMesh) {
        for (let k = 0; k < anchorLightList.length; k++) {
          const bt = boats[anchorLightList[k]];
          const sp = bt.spec;
          const bobY = Math.sin(t * sp.pitchFreq + bt.phase) * 0.045;
          const roll = Math.sin(t * sp.rollFreq + bt.phase * 1.3) * 0.038;
          const pitch = Math.cos(t * sp.pitchFreq + bt.phase * 0.7) * 0.018;
          boatEuler.set(pitch, bt.yaw, roll, 'YXZ');
          boatQuat.setFromEuler(boatEuler);

          localOff.set(0, sp.hullH * 0.62 + sp.mastH + 0.08, sp.len * 0.08).applyQuaternion(boatQuat);
          dummy.position.set(bt.x + localOff.x, bt.y + bobY + localOff.y, bt.z + localOff.z);
          dummy.quaternion.identity();
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          anchorLightMesh.setMatrixAt(k, dummy.matrix);
        }
        anchorLightMesh.instanceMatrix.needsUpdate = true;
      }

      hullMesh.instanceMatrix.needsUpdate = true;
      deckMesh.instanceMatrix.needsUpdate = true;
      cabinMesh.instanceMatrix.needsUpdate = true;
      windowMesh.instanceMatrix.needsUpdate = true;
    }

    // Colocación inicial inmediata
    syncBoatTransforms(0);

    return {
      group: group,
      count: total,
      updateTime: function (elapsedSec) {
        if (!group.visible) return;
        // Actualizar a ~30 Hz (fluido en olas con carga mínima de CPU)
        if (elapsedSec - lastAnimTime < 0.032) return;
        lastAnimTime = elapsedSec;
        syncBoatTransforms(elapsedSec);
      },
      updateRelief: function (newSampler) {
        for (let i = 0; i < total; i++) {
          boats[i].y = newSampler.rawToSceneY ? newSampler.rawToSceneY(boats[i].waterElevRaw) : 0;
        }
        if (ropeLines) {
          const pAttr = ropeLines.geometry.attributes.position;
          for (let r = 0; r < ropeMeta.length; r++) {
            const rm = ropeMeta[r];
            const bt = boats[rm.boatIdx];
            pAttr.setY(r * 2, bt.y + rm.dockOffY);
            pAttr.setY(r * 2 + 1, bt.y + rm.localY);
          }
          pAttr.needsUpdate = true;
        }
        syncBoatTransforms(Math.max(0, lastAnimTime));
      },
      setNightIntensity: function (nightAmt) {
        const n = Math.max(0, Math.min(1, nightAmt));
        assets.windowMat.emissiveIntensity = 0.04 + n * 1.15;
        assets.anchorLightMat.emissiveIntensity = 0.12 + n * 2.8;
      }
    };
  }

  GW.Builders = GW.Builders || {};
  GW.Builders.HarborBoat = {
    buildHarborBoats: buildHarborBoats,
    createBoatHullGeometry: createBoatHullGeometry
  };
})(window.GeoWorld = window.GeoWorld || {});
