// SISTEMA DE TRÁFICO RODADO Y PEATONES SOBRE LA RED DE CALLES OPENSTREETMAP (GPU InstancedMesh)
// - Construye un grafo dirigido real a partir de los nodeIds compartidos de OSM (respetando sentidos únicos y carriles derechos).
// - Vehículos multi-parte instanciados (carrocería, cabina acristalada reflectante, 4 ruedas, faros delanteros,
//   luces de freno dinámicas y sombra de contacto) con frenado automático ante coches y ante el jugador en 1ª persona.
// - Peatones animados en aceras y calles peatonales (piernas y brazos oscilantes, ropa variada y esquiva al jugador).
(function (GW) {
  'use strict';

  const DRIVABLE_SPEED_MS = {
    motorway: 16.5,
    trunk: 14.5,
    primary: 12.2,
    secondary: 10.8,
    tertiary: 9.6,
    residential: 7.4,
    unclassified: 7.4,
    living_street: 4.5,
    service: 4.2
  };

  const PEDESTRIAN_HIGHWAYS = new Set([
    'pedestrian', 'footway', 'path', 'living_street', 'steps',
    'residential', 'unclassified', 'tertiary', 'secondary', 'primary', 'service'
  ]);

  const PURE_PED_HIGHWAYS = new Set(['pedestrian', 'footway', 'path', 'steps', 'living_street']);

  // Paleta realista del parque móvil español
  const CAR_COLORS = [
    0xf1f5f9, // blanco
    0xe2e8f0, // blanco perla
    0x94a3b8, // plata
    0x64748b, // gris grafito
    0x334155, // gris antracita
    0x1e293b, // negro metálico
    0x1d3557, // azul marino
    0x2563eb, // azul metálico
    0x991b1b, // rojo granate
    0xc2410c, // cobre/naranja
    0x78716c, // arena/champán
    0x14532d  // verde oscuro
  ];

  // Modelos variados (compacto, berlina, SUV, furgoneta urbana)
  const CAR_ARCHETYPES = [
    { name: 'Compacto Urbano', len: 3.9, wid: 1.68, bodyH: 0.62, cabLen: 1.95, cabH: 0.56, cabOffZ: -0.10, wheelR: 0.30, weight: 0.38 },
    { name: 'Berlina', len: 4.4, wid: 1.78, bodyH: 0.64, cabLen: 2.20, cabH: 0.56, cabOffZ: -0.12, wheelR: 0.32, weight: 0.30 },
    { name: 'SUV Urbano', len: 4.5, wid: 1.86, bodyH: 0.78, cabLen: 2.45, cabH: 0.64, cabOffZ: -0.18, wheelR: 0.36, weight: 0.22 },
    { name: 'Furgoneta', len: 4.8, wid: 1.90, bodyH: 0.88, cabLen: 3.15, cabH: 0.86, cabOffZ: -0.35, wheelR: 0.35, weight: 0.10 }
  ];

  const SHIRT_COLORS = [
    0x1e3a5f, 0x3b4d3b, 0x7f2b2b, 0x374151, 0xd6cfc2,
    0x9a6b3b, 0x2b547e, 0x5b3b66, 0x4b5563, 0xb45309, 0xe5e7eb
  ];

  const PANTS_COLORS = [
    0x1f2937, 0x263850, 0x374151, 0x4b4237, 0x111827, 0x3f4e5e
  ];

  const SKIN_COLORS = [
    0xf1c27d, 0xe0ac69, 0xc68642, 0xffdbac, 0xd9a066
  ];

  function lerpAngle(a, b, t) {
    let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (diff < -Math.PI) diff += Math.PI * 2;
    return a + diff * t;
  }

  function createContactShadowTexture() {
    const c = document.createElement('canvas');
    c.width = 64; c.height = 64;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(32, 32, 8, 32, 32, 30);
    g.addColorStop(0, 'rgba(6, 10, 16, 0.56)');
    g.addColorStop(0.65, 'rgba(6, 10, 16, 0.26)');
    g.addColorStop(1, 'rgba(6, 10, 16, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
  }

  /**
   * Construye el grafo dirigido de vehículos y peatones a partir de las calles OSM.
   */
  function buildStreetGraphs(streets, buildings, projection, opts) {
    const skipPedestrians = Boolean(opts && opts.skipPedestrians);
    const vehicleEdges = [];
    const vehicleAdj = new Map(); // nodeKey -> array of edge indices
    const pedEdges = [];
    const pedAdj = new Map();

    // Precalcular BBoxes de edificios solo si vamos a construir grafo peatonal (ahorra CPU en autovías)
    const bBoxes = skipPedestrians ? [] : (buildings || []).map(function (b) {
      const box = GW.Geo.computeBBoxXZ(b.outerRing);
      return { minX: box.minX, maxX: box.maxX, minZ: box.minZ, maxZ: box.maxZ, ring: b.outerRing };
    });

    function isInsideBuilding(x, z) {
      for (let i = 0; i < bBoxes.length; i++) {
        const bb = bBoxes[i];
        if (x >= bb.minX && x <= bb.maxX && z >= bb.minZ && z <= bb.maxZ) {
          if (GW.Geo.pointInPolygonXZ(x, z, bb.ring)) return true;
        }
      }
      return false;
    }

    function nodeKeyOf(nid, pt) {
      if (nid != null) return 'n_' + nid;
      return 'q_' + Math.round(pt.x * 0.5) + '_' + Math.round(pt.z * 0.5);
    }

    function addAdj(map, key, edgeIdx) {
      let arr = map.get(key);
      if (!arr) { arr = []; map.set(key, arr); }
      arr.push(edgeIdx);
    }

    const margin = 12;

    for (let s = 0; s < streets.length; s++) {
      const st = streets[s];
      const pts = st.points;
      const nids = st.nodeIds || [];
      if (!pts || pts.length < 2) continue;

      const baseSpeedMs = st.maxspeedKmh
        ? Math.min(18.0, (st.maxspeedKmh / 3.6) * 0.85)
        : DRIVABLE_SPEED_MS[st.highway];
      const isDrivable = baseSpeedMs != null && st.width >= 3.2;
      const isPedestrianOk = !skipPedestrians && PEDESTRIAN_HIGHWAYS.has(st.highway);
      const isPurePed = PURE_PED_HIGHWAYS.has(st.highway);

      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        if (projection && !projection.isInside(a.x, a.z, margin) && !projection.isInside(b.x, b.z, margin)) {
          continue;
        }
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const len = Math.hypot(dx, dz);
        if (len < 1.0) continue;

        const dirX = dx / len;
        const dirZ = dz / len;
        const keyA = nodeKeyOf(nids[i], a);
        const keyB = nodeKeyOf(nids[i + 1], b);

        // 1. Aristas de tráfico rodado (carril derecho en vías bidireccionales)
        if (isDrivable) {
          const laneOff = st.oneway ? 0.0 : Math.min(2.05, Math.max(1.05, st.width * 0.24));

          // Sentido directo A -> B
          if (st.onewayDir !== -1) {
            const idx = vehicleEdges.length;
            vehicleEdges.push({
              fromKey: keyA,
              toKey: keyB,
              ax: a.x, az: a.z,
              bx: b.x, bz: b.z,
              dirX: dirX, dirZ: dirZ,
              // Perpendicular a la derecha en ENU: (-dirZ, dirX)
              rightX: -dirZ, rightZ: dirX,
              laneOff: laneOff,
              len: len,
              speedMs: baseSpeedMs,
              highway: st.highway,
              streetId: st.id
            });
            addAdj(vehicleAdj, keyA, idx);
          }

          // Sentido inverso B -> A
          if (st.onewayDir !== 1) {
            const idxRev = vehicleEdges.length;
            vehicleEdges.push({
              fromKey: keyB,
              toKey: keyA,
              ax: b.x, az: b.z,
              bx: a.x, bz: a.z,
              dirX: -dirX, dirZ: -dirZ,
              rightX: dirZ, rightZ: -dirX,
              laneOff: laneOff,
              len: len,
              speedMs: baseSpeedMs,
              highway: st.highway,
              streetId: st.id
            });
            addAdj(vehicleAdj, keyB, idxRev);
          }
        }

        // 2. Aristas de peatones (aceras laterales en calles con coches, centro libre en calles peatonales)
        if (isPedestrianOk) {
          let sideOff = isPurePed ? 0.0 : (st.width * 0.5 + 0.55);
          if (!isPurePed) {
            const midX = (a.x + b.x) * 0.5;
            const midZ = (a.z + b.z) * 0.5;
            // Si la acera se mete dentro de un edificio, acercarla al bordillo
            if (isInsideBuilding(midX - dirZ * sideOff, midZ + dirX * sideOff)) {
              sideOff = Math.max(0.8, st.width * 0.42);
            }
          }

          const idxP1 = pedEdges.length;
          pedEdges.push({
            fromKey: keyA, toKey: keyB,
            ax: a.x, az: a.z, bx: b.x, bz: b.z,
            dirX: dirX, dirZ: dirZ,
            rightX: -dirZ, rightZ: dirX,
            sideOff: sideOff,
            isPurePed: isPurePed,
            len: len
          });
          addAdj(pedAdj, keyA, idxP1);

          const idxP2 = pedEdges.length;
          pedEdges.push({
            fromKey: keyB, toKey: keyA,
            ax: b.x, az: b.z, bx: a.x, bz: a.z,
            dirX: -dirX, dirZ: -dirZ,
            rightX: dirZ, rightZ: -dirX,
            sideOff: sideOff,
            isPurePed: isPurePed,
            len: len
          });
          addAdj(pedAdj, keyB, idxP2);
        }
      }
    }

    return {
      vehicleEdges: vehicleEdges,
      vehicleAdj: vehicleAdj,
      pedEdges: pedEdges,
      pedAdj: pedAdj
    };
  }

  /**
   * Construye el sistema completo de tráfico y peatones instanciados en GPU.
   */

  function computeContextTrafficMultipliers(streets, buildings, focusPos, speedMs) {
    const highwaySet = new Set(['motorway', 'motorway_link', 'trunk', 'trunk_link']);
    const wideRoadSet = new Set(['primary', 'primary_link', 'secondary', 'secondary_link']);
    const urbanSet = new Set(['residential', 'living_street', 'pedestrian', 'footway', 'tertiary', 'unclassified']);

    const bList = buildings || [];
    const sList = streets || [];
    const hasFocus = Boolean(focusPos && Number.isFinite(focusPos.x) && Number.isFinite(focusPos.z));
    const fx = hasFocus ? focusPos.x : 0;
    const fz = hasFocus ? focusPos.z : 0;
    const spd = Number.isFinite(speedMs) ? speedMs : 0;

    if (sList.length === 0) {
      return { pedMult: 1.0, vehMult: 1.0, zoneKind: 'urban', label: 'Núcleo urbano' };
    }

    // 1. Contar edificios locales en un radio de 175 m alrededor del jugador (no de sectores viejos atrás)
    let localBuildings = 0;
    const bRadSq = 175 * 175;
    for (let i = 0; i < bList.length; i++) {
      const b = bList[i];
      if (!hasFocus) {
        localBuildings++;
      } else if (b && b.centroid) {
        const dx = b.centroid.x - fx;
        const dz = b.centroid.z - fz;
        if (dx * dx + dz * dz <= bRadSq) localBuildings++;
      }
    }

    // 2. Analizar vías cercanas (< 220 m) y detectar la carretera exacta bajo el jugador
    let totalLen = 0;
    let highwayLen = 0;
    let wideRoadLen = 0;
    let urbanLen = 0;
    let nearestDistSq = 32 * 32;
    let nearestHighwayType = '';
    let nearestWidth = 0;

    for (let i = 0; i < sList.length; i++) {
      const st = sList[i];
      const pts = st.points;
      if (!pts || pts.length < 2) continue;

      const mid = pts[Math.floor(pts.length * 0.5)];
      if (hasFocus) {
        const dMidSq = (mid.x - fx) * (mid.x - fx) + (mid.z - fz) * (mid.z - fz);
        if (dMidSq > 260 * 260) continue;
      }

      let segLen = 0;
      for (let k = 0; k < pts.length - 1; k++) {
        const a = pts[k], b = pts[k + 1];
        const dx = b.x - a.x, dz = b.z - a.z;
        const l = Math.hypot(dx, dz);
        segLen += l;

        if (hasFocus && l > 0.1) {
          let t = ((fx - a.x) * dx + (fz - a.z) * dz) / (l * l);
          if (t < 0) t = 0;
          else if (t > 1) t = 1;
          const cx = a.x + dx * t;
          const cz = a.z + dz * t;
          const dSq = (fx - cx) * (fx - cx) + (fz - cz) * (fz - cz);
          if (dSq < nearestDistSq) {
            nearestDistSq = dSq;
            nearestHighwayType = st.highway || '';
            nearestWidth = st.width || 0;
          }
        }
      }

      totalLen += segLen;
      if (highwaySet.has(st.highway)) highwayLen += segLen;
      else if (wideRoadSet.has(st.highway) || (st.width || 0) >= 8.5) wideRoadLen += segLen;
      else if (urbanSet.has(st.highway)) urbanLen += segLen;
    }

    const hwRatio = totalLen > 0 ? (highwayLen / totalLen) : 0;
    const wideRatio = totalLen > 0 ? (wideRoadLen / totalLen) : 0;
    const onHighwayNow = highwaySet.has(nearestHighwayType);
    const onWideRoadNow = wideRoadSet.has(nearestHighwayType) && nearestWidth >= 7.5;

    // 3. Clasificación del entorno:
    // - Autovía / Autopista: 0 peatones para máxima fluidez de carga y realismo
    // - Carretera amplia / interurbana con pocos edificios: recorte fuerte de peatones (10-15%)
    // - Periferia / travesía: peatones reducidos (40%)
    // - Núcleo de población: 100% gente y coches
    let pedMult = 1.0;
    let vehMult = 1.0;
    let zoneKind = 'urban';
    let label = 'Núcleo urbano';

    if (onHighwayNow || hwRatio >= 0.36 || (hwRatio >= 0.18 && localBuildings < 10)) {
      pedMult = 0.0;
      vehMult = 0.78;
      zoneKind = 'highway';
      label = 'Autovía';
    } else if (
      (onWideRoadNow && localBuildings < 12) ||
      (wideRatio >= 0.50 && localBuildings < 14) ||
      (localBuildings < 6 && spd > 16)
    ) {
      pedMult = 0.12;
      vehMult = 0.90;
      zoneKind = 'interurban';
      label = 'Carretera amplia';
    } else if (localBuildings < 14 || (wideRatio >= 0.35 && localBuildings < 24)) {
      pedMult = 0.42;
      vehMult = 0.95;
      zoneKind = 'semiurban';
      label = 'Periferia';
    } else {
      // Núcleo de población denso: vida urbana completa
      pedMult = 1.0;
      vehMult = 1.0;
      zoneKind = 'urban';
      label = 'Núcleo urbano';
    }

    // Factor extra si circulamos muy rápido (> 85 km/h) en zonas no densas: priorizar fluidez de carga
    if (spd > 23.5 && zoneKind !== 'urban') {
      pedMult *= 0.25;
      if (pedMult < 0.06) pedMult = 0.0;
    }

    return { pedMult: pedMult, vehMult: vehMult, zoneKind: zoneKind, label: label, localBuildings: localBuildings };
  }

  function buildTrafficSystem(streets, buildings, projection, elevationSampler, initialDensity) {
    const rootGroup = new THREE.Group();
    rootGroup.name = 'TrafficAndPedestriansGroup';

    const vehicleGroup = new THREE.Group();
    vehicleGroup.name = 'VehiclesGroup';
    const pedestrianGroup = new THREE.Group();
    pedestrianGroup.name = 'PedestriansGroup';

    rootGroup.add(vehicleGroup);
    rootGroup.add(pedestrianGroup);

    let densityFactor = Number.isFinite(initialDensity) ? initialDensity : 1.0;
    let contextMults = computeContextTrafficMultipliers(streets, buildings, null, 0);
    let graphs = buildStreetGraphs(streets, buildings, null, { skipPedestrians: contextMults.pedMult <= 0.01 });
    let currentSampler = elevationSampler;
    let lastFocusPos = { x: 0, z: 0 };
    const contactShadowTex = createContactShadowTexture();

    // Capacidad máxima fija (hasta 150% de densidad) para expandir tráfico suavemente al entrar en sectores vecinos
    const maxVehiclePool = Math.round((GW.CONFIG.MAX_VEHICLES || 54) * 1.5);
    const maxPedPool = Math.round((GW.CONFIG.MAX_PEDESTRIANS || 84) * 1.5);
    let activeVehicleCount = 0;
    let activePedCount = 0;
    let nightIntensity = 0.0;

    // =========================================================================
    // 1. MESHES INSTANCIADOS DE VEHÍCULOS
    // =========================================================================
    const vehicles = [];
    let carBodyMesh = null, carCabinMesh = null, carWheelMesh = null;
    let carHeadlightMesh = null, carTaillightMesh = null, carShadowMesh = null;
    let carBrakeCenterMesh = null, carBlinkerMesh = null;
    let headlightMat = null, taillightMat = null;
    let blinkClock = 0;

    if (maxVehiclePool > 0) {
      const bodyGeo = new THREE.BoxGeometry(1, 1, 1);
      bodyGeo.translate(0, 0.5, 0);
      const bodyMat = new THREE.MeshStandardMaterial({
        roughness: 0.32,
        metalness: 0.42
      });

      const cabinGeo = new THREE.BoxGeometry(1, 1, 1);
      cabinGeo.translate(0, 0.5, 0);
      const cabinMat = new THREE.MeshStandardMaterial({
        color: 0x162230,
        roughness: 0.14,
        metalness: 0.55
      });

      const wheelGeo = new THREE.CylinderGeometry(1, 1, 1, 10);
      wheelGeo.rotateZ(Math.PI / 2); // Eje de rueda a lo largo de X
      const wheelMat = new THREE.MeshStandardMaterial({
        color: 0x1c2026,
        roughness: 0.88,
        metalness: 0.08
      });

      const lampGeo = new THREE.BoxGeometry(0.32, 0.16, 0.08);
      headlightMat = new THREE.MeshStandardMaterial({
        color: 0xfffbeb,
        emissive: new THREE.Color(0xfff3c4),
        emissiveIntensity: 0.45,
        roughness: 0.2
      });
      taillightMat = new THREE.MeshStandardMaterial({
        color: 0xdc2626,
        emissive: new THREE.Color(0xff2020),
        emissiveIntensity: 0.55,
        roughness: 0.25
      });

      const shadowGeo = new THREE.PlaneGeometry(1, 1);
      shadowGeo.rotateX(-Math.PI / 2);
      const shadowMat = new THREE.MeshBasicMaterial({
        map: contactShadowTex,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -3
      });

      carBodyMesh = new THREE.InstancedMesh(bodyGeo, bodyMat, maxVehiclePool);
      carCabinMesh = new THREE.InstancedMesh(cabinGeo, cabinMat, maxVehiclePool);
      carWheelMesh = new THREE.InstancedMesh(wheelGeo, wheelMat, maxVehiclePool * 4);
      const brakeCenterGeo = new THREE.BoxGeometry(0.46, 0.08, 0.07);
      const brakeCenterMat = new THREE.MeshBasicMaterial({ color: 0xff1e1e });
      const blinkerGeo = new THREE.BoxGeometry(0.14, 0.13, 0.09);
      const blinkerMat = new THREE.MeshBasicMaterial({ color: 0xffaa00 });

      carHeadlightMesh = new THREE.InstancedMesh(lampGeo, headlightMat, maxVehiclePool * 2);
      carTaillightMesh = new THREE.InstancedMesh(lampGeo, taillightMat, maxVehiclePool * 2);
      carBrakeCenterMesh = new THREE.InstancedMesh(brakeCenterGeo, brakeCenterMat, maxVehiclePool);
      carBlinkerMesh = new THREE.InstancedMesh(blinkerGeo, blinkerMat, maxVehiclePool * 4);
      carShadowMesh = new THREE.InstancedMesh(shadowGeo, shadowMat, maxVehiclePool);

      carBodyMesh.castShadow = true;
      carBodyMesh.receiveShadow = true;
      carCabinMesh.castShadow = true;

      // Inicializar colores y agentes vehículo
      const col = new THREE.Color();
      for (let i = 0; i < maxVehiclePool; i++) {
        const arch = pickArchetype(i);
        const colorHex = CAR_COLORS[(i * 7 + Math.floor(Math.random() * CAR_COLORS.length)) % CAR_COLORS.length];
        col.setHex(colorHex);
        carBodyMesh.setColorAt(i, col);

        // Colores base de pilotos traseros (rojo oscuro apagado -> rojo brillante al frenar)
        col.setRGB(0.65, 0.08, 0.08);
        carTaillightMesh.setColorAt(i * 2, col);
        carTaillightMesh.setColorAt(i * 2 + 1, col);

        const agent = graphs.vehicleEdges.length > 0 ? createVehicleAgent(i, arch, graphs.vehicleEdges) : createEmptyVehicleAgent(i, arch);
        agent.colorHex = colorHex;
        vehicles.push(agent);
      }
      if (carBodyMesh.instanceColor) carBodyMesh.instanceColor.needsUpdate = true;
      if (carTaillightMesh.instanceColor) carTaillightMesh.instanceColor.needsUpdate = true;

      vehicleGroup.add(carShadowMesh, carBodyMesh, carCabinMesh, carWheelMesh, carHeadlightMesh, carTaillightMesh, carBrakeCenterMesh, carBlinkerMesh);
    }

    // =========================================================================
    // 2. MESHES INSTANCIADOS DE PEATONES ANIMADOS
    // =========================================================================
    const pedestrians = [];
    let pedTorsoMesh = null, pedHeadMesh = null, pedLegMesh = null, pedArmMesh = null, pedShadowMesh = null;

    if (maxPedPool > 0) {
      const torsoGeo = new THREE.BoxGeometry(0.42, 0.62, 0.24);
      torsoGeo.translate(0, 0.31, 0);
      const torsoMat = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0.02 });

      const headGeo = new THREE.SphereGeometry(0.145, 8, 7);
      const headMat = new THREE.MeshStandardMaterial({ roughness: 0.72, metalness: 0.0 });

      // Pivote de pierna en la cadera (y=0) bajando hasta -0.78m
      const legGeo = new THREE.BoxGeometry(0.14, 0.78, 0.15);
      legGeo.translate(0, -0.39, 0);
      const legMat = new THREE.MeshStandardMaterial({ roughness: 0.88 });

      // Pivote de brazo en el hombro (y=0) bajando hasta -0.54m
      const armGeo = new THREE.BoxGeometry(0.11, 0.54, 0.12);
      armGeo.translate(0, -0.27, 0);
      const armMat = new THREE.MeshStandardMaterial({ roughness: 0.86 });

      const pShadowGeo = new THREE.PlaneGeometry(0.9, 0.9);
      pShadowGeo.rotateX(-Math.PI / 2);
      const pShadowMat = new THREE.MeshBasicMaterial({
        map: contactShadowTex,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -3
      });

      pedTorsoMesh = new THREE.InstancedMesh(torsoGeo, torsoMat, maxPedPool);
      pedHeadMesh = new THREE.InstancedMesh(headGeo, headMat, maxPedPool);
      pedLegMesh = new THREE.InstancedMesh(legGeo, legMat, maxPedPool * 2);
      pedArmMesh = new THREE.InstancedMesh(armGeo, armMat, maxPedPool * 2);
      pedShadowMesh = new THREE.InstancedMesh(pShadowGeo, pShadowMat, maxPedPool);

      pedTorsoMesh.castShadow = true;
      pedHeadMesh.castShadow = true;

      const cShirt = new THREE.Color();
      const cPants = new THREE.Color();
      const cSkin = new THREE.Color();

      for (let i = 0; i < maxPedPool; i++) {
        cShirt.setHex(SHIRT_COLORS[i % SHIRT_COLORS.length]);
        cPants.setHex(PANTS_COLORS[(i * 3) % PANTS_COLORS.length]);
        cSkin.setHex(SKIN_COLORS[(i * 5) % SKIN_COLORS.length]);

        pedTorsoMesh.setColorAt(i, cShirt);
        pedHeadMesh.setColorAt(i, cSkin);
        pedLegMesh.setColorAt(i * 2, cPants);
        pedLegMesh.setColorAt(i * 2 + 1, cPants);
        pedArmMesh.setColorAt(i * 2, cShirt);
        pedArmMesh.setColorAt(i * 2 + 1, cShirt);

        pedestrians.push(graphs.pedEdges.length > 0 ? createPedestrianAgent(i, graphs.pedEdges) : createEmptyPedestrianAgent(i));
      }
      pedTorsoMesh.instanceColor.needsUpdate = true;
      pedHeadMesh.instanceColor.needsUpdate = true;
      pedLegMesh.instanceColor.needsUpdate = true;
      pedArmMesh.instanceColor.needsUpdate = true;

      pedestrianGroup.add(pedShadowMesh, pedTorsoMesh, pedHeadMesh, pedLegMesh, pedArmMesh);
    }

    function applyDensity(mult) {
      densityFactor = Math.max(0, Math.min(1.5, Number.isFinite(mult) ? mult : 1.0));
      const vCap = graphs.vehicleEdges.length > 0 ? Math.min(maxVehiclePool, Math.max(10, Math.floor(graphs.vehicleEdges.length * 0.55))) : 0;
      const pRawCap = graphs.pedEdges.length > 0 ? Math.min(maxPedPool, Math.max(16, Math.floor(graphs.pedEdges.length * 0.65))) : 0;
      const effVehDens = densityFactor * (contextMults.vehMult != null ? contextMults.vehMult : 1.0);
      const effPedDens = densityFactor * (contextMults.pedMult != null ? contextMults.pedMult : 1.0);
      const pCap = effPedDens <= 0.01
        ? 0
        : Math.min(pRawCap, Math.max(0, Math.round((maxPedPool / 1.5) * effPedDens)));
      activeVehicleCount = Math.min(vCap, Math.round((maxVehiclePool / 1.5) * effVehDens));
      activePedCount = pCap;

      if (carBodyMesh) {
        carBodyMesh.count = activeVehicleCount;
        carCabinMesh.count = activeVehicleCount;
        carWheelMesh.count = activeVehicleCount * 4;
        carHeadlightMesh.count = activeVehicleCount * 2;
        carTaillightMesh.count = activeVehicleCount * 2;
        if (carBrakeCenterMesh) carBrakeCenterMesh.count = activeVehicleCount;
        if (carBlinkerMesh) carBlinkerMesh.count = activeVehicleCount * 4;
        carShadowMesh.count = activeVehicleCount;
      }
      if (pedTorsoMesh) {
        pedTorsoMesh.count = activePedCount;
        pedHeadMesh.count = activePedCount;
        pedLegMesh.count = activePedCount * 2;
        pedArmMesh.count = activePedCount * 2;
        pedShadowMesh.count = activePedCount;
      }
    }

    applyDensity(densityFactor);

    // Objetos reutilizables para actualizar matrices sin crear basura (0 GC por frame)
    const dummy = new THREE.Object3D();
    const localVec = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const euler = new THREE.Euler(0, 0, 0, 'YXZ');
    const brakeColor = new THREE.Color();

    function updateVehicles(dt, playerPose, parkedCar) {
      if (!vehicleGroup.visible || activeVehicleCount === 0 || !carBodyMesh) return;
      blinkClock += dt;

      const edges = graphs.vehicleEdges;
      const adj = graphs.vehicleAdj;

      for (let i = 0; i < activeVehicleCount; i++) {
        const v = vehicles[i];
        let edge = edges[v.edgeIdx];
        if (!edge) continue;

        // Velocidad objetivo base (con ligera variación individual y reducción en curvas cerradas)
        let targetSpeed = edge.speedMs * v.speedBias;
        const distToEnd = edge.len - v.dist;

        // Preseleccionar siguiente arista para encender intermitente real y frenar ante giros
        v.turnSignal = 0; // 0=off, -1=izquierda (+X local), +1=derecha (-X local), 2=emergencia
        if (v.nextEdgeIdx === -1 && distToEnd < 24) {
          v.nextEdgeIdx = chooseNextVehicleEdge(edge, edges, adj);
        }
        if (v.nextEdgeIdx >= 0) {
          const nextE = edges[v.nextEdgeIdx];
          const turnDot = edge.dirX * nextE.dirX + edge.dirZ * nextE.dirZ;
          const turnCross = edge.dirX * nextE.dirZ - edge.dirZ * nextE.dirX;
          if (turnDot < 0.80 && distToEnd < 24) {
            if (turnCross < -0.18) v.turnSignal = -1;      // giro a la izquierda
            else if (turnCross > 0.18) v.turnSignal = 1;   // giro a la derecha
          }
          if (turnDot < 0.72 && distToEnd < 11) {
            targetSpeed = Math.min(targetSpeed, 4.2);
          }
        }
        if (v.impactCooldown > 0) {
          v.turnSignal = 2; // 4 intermitentes de emergencia tras choque
        }

        // Comprobar vehículo delante (misma dirección aproximada dentro de cono frontal de 11m)
        let blocked = false;
        const fwdX = Math.sin(v.yaw);
        const fwdZ = Math.cos(v.yaw);

        for (let j = 0; j < activeVehicleCount; j++) {
          if (i === j) continue;
          const o = vehicles[j];
          const dx = o.x - v.x;
          const dz = o.z - v.z;
          const dSq = dx * dx + dz * dz;
          if (dSq > 132 || dSq < 0.01) continue; // > 11.5m fuera de rango

          const ahead = dx * fwdX + dz * fwdZ;
          if (ahead <= 0.5) continue;
          const lateral = Math.abs(dx * (-fwdZ) + dz * fwdX);
          if (lateral > 1.85) continue;

          // Comprobar si va en sentido similar o está cruzando delante
          const oFwdX = Math.sin(o.yaw);
          const oFwdZ = Math.cos(o.yaw);
          const sameDir = fwdX * oFwdX + fwdZ * oFwdZ;

          if (sameDir > 0.35 || ahead < 6.8) {
            const minGap = (v.arch.len + o.arch.len) * 0.5 + 2.4;
            if (ahead < minGap) {
              targetSpeed = 0;
              blocked = true;
              break;
            } else if (ahead < minGap + 5.5) {
              targetSpeed = Math.min(targetSpeed, o.speed * 0.9);
            }
          }
        }

        // Cortesía con el jugador (a pie o conduciendo) si está delante del vehículo IA
        if (!blocked && playerPose && !playerPose.flyMode) {
          const pdx = playerPose.x - v.x;
          const pdz = playerPose.z - v.z;
          const pdSq = pdx * pdx + pdz * pdz;
          const checkDistSq = playerPose.inVehicle ? 196 : 110;
          if (pdSq < checkDistSq) {
            const pAhead = pdx * fwdX + pdz * fwdZ;
            const pLat = Math.abs(pdx * (-fwdZ) + pdz * fwdX);
            const maxAhead = playerPose.inVehicle ? 12.0 : 9.5;
            const maxLat = playerPose.inVehicle ? 2.3 : 1.9;
            if (pAhead > 0.4 && pAhead < maxAhead && pLat < maxLat) {
              targetSpeed = 0;
              blocked = true;
            }
          }
        }

        // Frenar ante el coche aparcado del jugador si bloquea el carril
        if (!blocked && parkedCar) {
          const pkx = parkedCar.x - v.x;
          const pkz = parkedCar.z - v.z;
          const pkSq = pkx * pkx + pkz * pkz;
          if (pkSq < 196) {
            const pkAhead = pkx * fwdX + pkz * fwdZ;
            const pkLat = Math.abs(pkx * (-fwdZ) + pkz * fwdX);
            if (pkAhead > 0.4 && pkAhead < 11.5 && pkLat < 2.2) {
              targetSpeed = 0;
              blocked = true;
            }
          }
        }

        // Pausa breve tras sufrir un choque fuerte
        if (v.impactCooldown > 0) {
          v.impactCooldown = Math.max(0, v.impactCooldown - dt);
          targetSpeed = 0;
          blocked = true;
        }

        // Aceleración / Frenado suave
        const accel = targetSpeed < v.speed ? 12.5 : 4.2;
        if (v.speed < targetSpeed) v.speed = Math.min(targetSpeed, v.speed + accel * dt);
        else v.speed = Math.max(targetSpeed, v.speed - accel * dt);

        v.braking = (targetSpeed < v.speed - 0.6) || (blocked && v.speed < 0.8);

        // Romper posibles bloqueos prolongados en callejones sin salida o cruces saturados
        if (v.speed < 0.15) {
          v.stuckTimer += dt;
          if (v.stuckTimer > 6.5) {
            respawnVehicle(v, edges, lastFocusPos);
            edge = edges[v.edgeIdx];
          }
        } else {
          v.stuckTimer = 0;
        }

        // Avanzar a lo largo de la arista
        v.dist += v.speed * dt;
        while (v.dist >= edge.len) {
          v.dist -= edge.len;
          const chosen = v.nextEdgeIdx >= 0 ? v.nextEdgeIdx : chooseNextVehicleEdge(edge, edges, adj);
          v.nextEdgeIdx = -1;
          if (chosen >= 0) {
            v.edgeIdx = chosen;
            edge = edges[chosen];
          } else {
            // Final de calle sin salida en el borde del mapa -> reaparecer en otra arteria
            respawnVehicle(v, edges, lastFocusPos);
            edge = edges[v.edgeIdx];
            break;
          }
        }

        // Posición exacta en el carril derecho de la arista
        const frac = edge.len > 0 ? (v.dist / edge.len) : 0;
        const targetX = edge.ax + (edge.bx - edge.ax) * frac + edge.rightX * edge.laneOff;
        const targetZ = edge.az + (edge.bz - edge.az) * frac + edge.rightZ * edge.laneOff;

        // Suavizado ligero en transiciones de intersección para evitar saltos de carril
        const posBlend = v.impactCooldown > 0 ? Math.min(1, dt * 1.4) : Math.min(1, dt * 11.0);
        v.x += (targetX - v.x) * posBlend;
        v.z += (targetZ - v.z) * posBlend;

        // Aplicar impulso de colisión amortiguado (si otro coche o el jugador lo golpeó)
        if (v.knockVx || v.knockVz) {
          v.x += v.knockVx * dt;
          v.z += v.knockVz * dt;
          const damp = Math.max(0, 1.0 - 5.2 * dt);
          v.knockVx *= damp;
          v.knockVz *= damp;
          if (Math.abs(v.knockVx) + Math.abs(v.knockVz) < 0.05) {
            v.knockVx = 0; v.knockVz = 0;
          }
        }

        // Separación física IA-vs-IA para evitar que dos coches se solapen en intersecciones
        for (let j = i + 1; j < activeVehicleCount; j++) {
          const o2 = vehicles[j];
          const sdx = v.x - o2.x;
          const sdz = v.z - o2.z;
          const minSep = (v.arch.wid + o2.arch.wid) * 0.55 + 0.35;
          const sdSq = sdx * sdx + sdz * sdz;
          if (sdSq < minSep * minSep && sdSq > 0.001) {
            const sd = Math.sqrt(sdSq);
            const spush = (minSep - sd) * 0.45;
            const snx = sdx / sd, snz = sdz / sd;
            v.x += snx * spush; v.z += snz * spush;
            o2.x -= snx * spush; o2.z -= snz * spush;
          }
        }

        const targetYaw = Math.atan2(edge.dirX, edge.dirZ);
        v.yaw = lerpAngle(v.yaw, targetYaw, Math.min(1, dt * 7.5));

        // Altura real del relieve + inclinación longitudinal (pitch) en cuestas
        const sampleRoadY = currentSampler.getWalkableSceneY ? currentSampler.getWalkableSceneY.bind(currentSampler) : currentSampler.getSceneY.bind(currentSampler);
        const yCenter = sampleRoadY(v.x, v.z) + 0.15;
        const halfL = v.arch.len * 0.5;
        const yFront = sampleRoadY(v.x + Math.sin(v.yaw) * halfL, v.z + Math.cos(v.yaw) * halfL) + 0.15;
        const yRear = sampleRoadY(v.x - Math.sin(v.yaw) * halfL, v.z - Math.cos(v.yaw) * halfL) + 0.15;
        const targetPitch = -Math.atan2(yFront - yRear, v.arch.len);
        v.pitch += (targetPitch - v.pitch) * Math.min(1, dt * 10.0);
        v.y = yCenter;

        // Actualizar matrices de todas las partes del vehículo
        const arch = v.arch;
        euler.set(v.pitch, v.yaw, 0, 'YXZ');
        quat.setFromEuler(euler);

        // Sombra de contacto en suelo
        dummy.position.set(v.x, v.y + 0.04, v.z);
        dummy.rotation.set(0, v.yaw, 0);
        dummy.scale.set(arch.wid * 1.18, 1, arch.len * 1.12);
        dummy.updateMatrix();
        carShadowMesh.setMatrixAt(i, dummy.matrix);

        // Carrocería principal
        const rideClearance = arch.wheelR * 0.85;
        localVec.set(0, rideClearance, 0).applyQuaternion(quat);
        dummy.position.set(v.x + localVec.x, v.y + localVec.y, v.z + localVec.z);
        dummy.quaternion.copy(quat);
        dummy.scale.set(arch.wid, arch.bodyH, arch.len);
        dummy.updateMatrix();
        carBodyMesh.setMatrixAt(i, dummy.matrix);

        // Cabina / cristales
        localVec.set(0, rideClearance + arch.bodyH - 0.02, arch.cabOffZ).applyQuaternion(quat);
        dummy.position.set(v.x + localVec.x, v.y + localVec.y, v.z + localVec.z);
        dummy.quaternion.copy(quat);
        dummy.scale.set(arch.wid * 0.86, arch.cabH, arch.cabLen);
        dummy.updateMatrix();
        carCabinMesh.setMatrixAt(i, dummy.matrix);

        // 4 Ruedas
        const wx = arch.wid * 0.48;
        const wzF = arch.len * 0.31;
        const wzR = -arch.len * 0.31;
        const wheelOffsets = [
          [-wx, arch.wheelR, wzF],
          [ wx, arch.wheelR, wzF],
          [-wx, arch.wheelR, wzR],
          [ wx, arch.wheelR, wzR]
        ];
        for (let w = 0; w < 4; w++) {
          localVec.set(wheelOffsets[w][0], wheelOffsets[w][1], wheelOffsets[w][2]).applyQuaternion(quat);
          dummy.position.set(v.x + localVec.x, v.y + localVec.y, v.z + localVec.z);
          dummy.quaternion.copy(quat);
          dummy.scale.set(0.24, arch.wheelR, arch.wheelR);
          dummy.updateMatrix();
          carWheelMesh.setMatrixAt(i * 4 + w, dummy.matrix);
        }

        // Faros delanteros (2)
        const lx = arch.wid * 0.33;
        const ly = rideClearance + arch.bodyH * 0.56;
        const lzF = arch.len * 0.502;
        for (let side = 0; side < 2; side++) {
          const sx = side === 0 ? -lx : lx;
          localVec.set(sx, ly, lzF).applyQuaternion(quat);
          dummy.position.set(v.x + localVec.x, v.y + localVec.y, v.z + localVec.z);
          dummy.quaternion.copy(quat);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          carHeadlightMesh.setMatrixAt(i * 2 + side, dummy.matrix);
        }

        // Luces traseras / freno (2) + tercera luz de freno superior
        const lzR = -arch.len * 0.502;
        if (v.braking) brakeColor.setRGB(2.8, 0.14, 0.08);
        else brakeColor.setRGB(0.45 + nightIntensity * 0.75, 0.05, 0.05);

        for (let side = 0; side < 2; side++) {
          const sx = side === 0 ? -lx : lx;
          localVec.set(sx, ly, lzR).applyQuaternion(quat);
          dummy.position.set(v.x + localVec.x, v.y + localVec.y, v.z + localVec.z);
          dummy.quaternion.copy(quat);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          carTaillightMesh.setMatrixAt(i * 2 + side, dummy.matrix);
          carTaillightMesh.setColorAt(i * 2 + side, brakeColor);
        }

        if (carBrakeCenterMesh) {
          if (v.braking) {
            localVec.set(0, rideClearance + arch.bodyH + arch.cabH - 0.10, arch.cabOffZ - arch.cabLen * 0.505).applyQuaternion(quat);
            dummy.position.set(v.x + localVec.x, v.y + localVec.y, v.z + localVec.z);
            dummy.quaternion.copy(quat);
            dummy.scale.set(1, 1, 1);
          } else {
            dummy.position.set(0, -500, 0);
            dummy.scale.set(0, 0, 0);
          }
          dummy.updateMatrix();
          carBrakeCenterMesh.setMatrixAt(i, dummy.matrix);
        }

        // Intermitentes delanteros y traseros (4 por coche: 0=FL(+X), 1=FR(-X), 2=RL(+X), 3=RR(-X))
        if (carBlinkerMesh) {
          const sig = v.turnSignal || 0;
          const blinkOn = sig !== 0 && (Math.sin(blinkClock * 13.0 + i * 0.9) > 0);
          const leftOn = blinkOn && (sig === -1 || sig === 2);
          const rightOn = blinkOn && (sig === 1 || sig === 2);
          const bx = arch.wid * 0.455;
          const bSlots = [
            { on: leftOn,  x:  bx, z: lzF },
            { on: rightOn, x: -bx, z: lzF },
            { on: leftOn,  x:  bx, z: lzR },
            { on: rightOn, x: -bx, z: lzR }
          ];
          for (let bIdx = 0; bIdx < 4; bIdx++) {
            const bs = bSlots[bIdx];
            if (bs.on) {
              localVec.set(bs.x, ly, bs.z).applyQuaternion(quat);
              dummy.position.set(v.x + localVec.x, v.y + localVec.y, v.z + localVec.z);
              dummy.quaternion.copy(quat);
              dummy.scale.set(1, 1, 1);
            } else {
              dummy.position.set(0, -500, 0);
              dummy.scale.set(0, 0, 0);
            }
            dummy.updateMatrix();
            carBlinkerMesh.setMatrixAt(i * 4 + bIdx, dummy.matrix);
          }
        }
      }

      carShadowMesh.instanceMatrix.needsUpdate = true;
      carBodyMesh.instanceMatrix.needsUpdate = true;
      carCabinMesh.instanceMatrix.needsUpdate = true;
      carWheelMesh.instanceMatrix.needsUpdate = true;
      carHeadlightMesh.instanceMatrix.needsUpdate = true;
      carTaillightMesh.instanceMatrix.needsUpdate = true;
      if (carBrakeCenterMesh) carBrakeCenterMesh.instanceMatrix.needsUpdate = true;
      if (carBlinkerMesh) carBlinkerMesh.instanceMatrix.needsUpdate = true;
      if (carTaillightMesh.instanceColor) carTaillightMesh.instanceColor.needsUpdate = true;
    }

    function updatePedestrians(dt, playerPose, parkedCar) {
      if (!pedestrianGroup.visible || activePedCount === 0 || !pedTorsoMesh) return;

      const edges = graphs.pedEdges;
      const adj = graphs.pedAdj;

      for (let i = 0; i < activePedCount; i++) {
        const p = pedestrians[i];
        let edge = edges[p.edgeIdx];
        if (!edge) continue;

        // Breves pausas naturales ocasionales
        if (p.pauseTimer > 0) {
          p.pauseTimer -= dt;
        } else {
          p.dist += p.speed * dt;
          p.walkPhase += dt * (p.speed * 5.2);

          while (p.dist >= edge.len) {
            p.dist -= edge.len;
            const nextIdx = chooseNextPedEdge(edge, edges, adj);
            if (nextIdx >= 0) {
              p.edgeIdx = nextIdx;
              edge = edges[nextIdx];
              if (Math.random() < 0.08) p.pauseTimer = 1.0 + Math.random() * 2.2;
            } else {
              respawnPedestrian(p, edges, lastFocusPos);
              edge = edges[p.edgeIdx];
              break;
            }
          }
        }

        const frac = edge.len > 0 ? (p.dist / edge.len) : 0;
        const latOff = edge.isPurePed ? p.laneJitter : (edge.sideOff * p.sideSign + p.laneJitter * 0.22);
        let tx = edge.ax + (edge.bx - edge.ax) * frac + edge.rightX * latOff;
        let tz = edge.az + (edge.bz - edge.az) * frac + edge.rightZ * latOff;

        // Esquiva al jugador (más amplia y rápida si viene en coche)
        if (playerPose && !playerPose.flyMode) {
          const dxp = tx - playerPose.x;
          const dzp = tz - playerPose.z;
          const dSq = dxp * dxp + dzp * dzp;
          const safeR = playerPose.inVehicle ? 3.2 : 1.5;
          if (dSq < safeR * safeR && dSq > 0.001) {
            const d = Math.sqrt(dSq);
            const push = (safeR - d) * (playerPose.inVehicle ? 0.95 : 0.65);
            tx += (dxp / d) * push;
            tz += (dzp / d) * push;
          }
        }

        // Evitar el coche aparcado del jugador
        if (parkedCar) {
          const dpkx = tx - parkedCar.x;
          const dpkz = tz - parkedCar.z;
          const dpkSq = dpkx * dpkx + dpkz * dpkz;
          if (dpkSq < 7.84 && dpkSq > 0.001) {
            const dpk = Math.sqrt(dpkSq);
            const pushP = (2.8 - dpk) * 0.85;
            tx += (dpkx / dpk) * pushP;
            tz += (dpkz / dpk) * pushP;
          }
        }

        if (p.staggerTimer > 0) p.staggerTimer = Math.max(0, p.staggerTimer - dt);
        const blend = p.staggerTimer > 0 ? Math.min(1, dt * 1.6) : Math.min(1, dt * 8.0);
        p.x += (tx - p.x) * blend;
        p.z += (tz - p.z) * blend;

        if (p.knockVx || p.knockVz) {
          p.x += p.knockVx * dt;
          p.z += p.knockVz * dt;
          const pdamp = Math.max(0, 1.0 - 5.5 * dt);
          p.knockVx *= pdamp;
          p.knockVz *= pdamp;
          if (Math.abs(p.knockVx) + Math.abs(p.knockVz) < 0.04) {
            p.knockVx = 0; p.knockVz = 0;
          }
        }
        p.y = (currentSampler.getWalkableSceneY ? currentSampler.getWalkableSceneY(p.x, p.z) : currentSampler.getSceneY(p.x, p.z)) + 0.14;

        const targetYaw = Math.atan2(edge.dirX, edge.dirZ);
        p.yaw = lerpAngle(p.yaw, targetYaw, Math.min(1, dt * 8.0));

        const s = p.scale;
        const isWalking = p.pauseTimer <= 0;
        const swing = isWalking ? Math.sin(p.walkPhase) * 0.55 : 0;
        const bob = isWalking ? Math.abs(Math.sin(p.walkPhase)) * 0.055 * s : 0;
        const cosY = Math.cos(p.yaw);
        const sinY = Math.sin(p.yaw);
        // Derecha local de un objeto orientado en +Z con rotation.y = yaw es (cosY, -sinY) -> verificar:
        // Si yaw=0 (mira +Z), derecha local (-X en realidad) es (-1, 0), izquierda (+X) es (+1, 0). Simétrico para 2 piernas/brazos!
        const sideX = cosY;
        const sideZ = -sinY;

        // Sombra de contacto
        dummy.position.set(p.x, p.y + 0.03, p.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(s, 1, s);
        dummy.updateMatrix();
        pedShadowMesh.setMatrixAt(i, dummy.matrix);

        // Torso
        const hipY = p.y + 0.78 * s + bob;
        dummy.position.set(p.x, hipY, p.z);
        dummy.rotation.set(0, p.yaw, 0);
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();
        pedTorsoMesh.setMatrixAt(i, dummy.matrix);

        // Cabeza
        dummy.position.set(p.x, hipY + 0.76 * s, p.z);
        dummy.rotation.set(0, p.yaw, 0);
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();
        pedHeadMesh.setMatrixAt(i, dummy.matrix);

        // 2 Piernas oscilando en contrafase
        const hipOff = 0.11 * s;
        dummy.rotation.order = 'YXZ';

        dummy.position.set(p.x + sideX * hipOff, hipY, p.z + sideZ * hipOff);
        dummy.rotation.set(swing, p.yaw, 0);
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();
        pedLegMesh.setMatrixAt(i * 2, dummy.matrix);

        dummy.position.set(p.x - sideX * hipOff, hipY, p.z - sideZ * hipOff);
        dummy.rotation.set(-swing, p.yaw, 0);
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();
        pedLegMesh.setMatrixAt(i * 2 + 1, dummy.matrix);

        // 2 Brazos oscilando en contrafase con las piernas
        const shoulderY = hipY + 0.54 * s;
        const shoulderOff = 0.27 * s;

        dummy.position.set(p.x + sideX * shoulderOff, shoulderY, p.z + sideZ * shoulderOff);
        dummy.rotation.set(-swing * 0.72, p.yaw, 0);
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();
        pedArmMesh.setMatrixAt(i * 2, dummy.matrix);

        dummy.position.set(p.x - sideX * shoulderOff, shoulderY, p.z - sideZ * shoulderOff);
        dummy.rotation.set(swing * 0.72, p.yaw, 0);
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();
        pedArmMesh.setMatrixAt(i * 2 + 1, dummy.matrix);
      }

      pedShadowMesh.instanceMatrix.needsUpdate = true;
      pedTorsoMesh.instanceMatrix.needsUpdate = true;
      pedHeadMesh.instanceMatrix.needsUpdate = true;
      pedLegMesh.instanceMatrix.needsUpdate = true;
      pedArmMesh.instanceMatrix.needsUpdate = true;
    }

    // Colocar estado inicial coherente antes del primer frame
    updateVehicles(0.016, null);
    updatePedestrians(0.016, null);

    return {
      group: rootGroup,
      vehicleGroup: vehicleGroup,
      pedestrianGroup: pedestrianGroup,
      update: function (dt, playerPose, focusPos, parkedCar) {
        if (playerPose) {
          lastFocusPos.x = playerPose.x;
          lastFocusPos.z = playerPose.z;
        } else if (focusPos) {
          lastFocusPos.x = focusPos.x;
          lastFocusPos.z = focusPos.z;
        }
        updateVehicles(dt, playerPose, parkedCar);
        updatePedestrians(dt, playerPose, parkedCar);
      },
      updateContextFocus: function (focusPos, speedMs, allStreets, allBuildings) {
        if (focusPos) {
          lastFocusPos.x = focusPos.x;
          lastFocusPos.z = focusPos.z;
        }
        const prevKind = contextMults.zoneKind;
        const prevPedMult = contextMults.pedMult;
        contextMults = computeContextTrafficMultipliers(allStreets, allBuildings, lastFocusPos, speedMs || 0);
        // Si veníamos de autovía sin grafo peatonal y entramos a un núcleo urbano, indicar que conviene reconstruir red
        const needPedGraph = (prevPedMult <= 0.01 && contextMults.pedMult > 0.05 && graphs.pedEdges.length === 0);
        if (prevKind !== contextMults.zoneKind || Math.abs(prevPedMult - contextMults.pedMult) > 0.05) {
          applyDensity(densityFactor);
        }
        return { changed: prevKind !== contextMults.zoneKind, needPedGraph: needPedGraph, context: contextMults };
      },
      getZoneContext: function () {
        return contextMults;
      },
      updateRoadNetwork: function (allStreets, allBuildings, newSampler, focusPos, speedMs) {
        if (newSampler) currentSampler = newSampler;
        if (focusPos) {
          lastFocusPos.x = focusPos.x;
          lastFocusPos.z = focusPos.z;
        }
        contextMults = computeContextTrafficMultipliers(allStreets, allBuildings, lastFocusPos, speedMs || 0);
        const nextGraphs = buildStreetGraphs(allStreets, allBuildings, null, { skipPedestrians: contextMults.pedMult <= 0.01 });
        graphs = nextGraphs;

        // Re-anclar vehículos existentes suavemente a la arista coincidente más cercana (sin teletransportes cerca del jugador)
        const vEdges = graphs.vehicleEdges;
        if (vEdges.length > 0) {
          for (let i = 0; i < vehicles.length; i++) {
            const v = vehicles[i];
            const rebind = findClosestMatchingEdge(v.x, v.z, Math.sin(v.yaw), Math.cos(v.yaw), vEdges, 10.0, 0.25);
            if (rebind) {
              v.edgeIdx = rebind.edgeIdx;
              v.dist = rebind.dist;
              v.nextEdgeIdx = -1;
            } else {
              respawnVehicle(v, vEdges, lastFocusPos);
            }
          }
        }

        // Re-anclar peatones existentes suavemente
        const pEdges = graphs.pedEdges;
        if (pEdges.length > 0) {
          for (let i = 0; i < pedestrians.length; i++) {
            const p = pedestrians[i];
            const rebind = findClosestMatchingEdge(p.x, p.z, Math.sin(p.yaw), Math.cos(p.yaw), pEdges, 10.0, -1.0);
            if (rebind) {
              p.edgeIdx = rebind.edgeIdx;
              p.dist = rebind.dist;
            } else {
              respawnPedestrian(p, pEdges, lastFocusPos);
            }
          }
        }

        applyDensity(densityFactor);
      },
      setVehiclesVisible: function (vis) {
        vehicleGroup.visible = Boolean(vis);
      },
      setPedestriansVisible: function (vis) {
        pedestrianGroup.visible = Boolean(vis);
      },
      setDensity: function (mult) {
        applyDensity(mult);
      },
      setNightIntensity: function (val) {
        nightIntensity = Math.max(0, Math.min(1, val));
        if (headlightMat) headlightMat.emissiveIntensity = 0.4 + nightIntensity * 2.6;
        if (taillightMat) taillightMat.emissiveIntensity = 0.55 + nightIntensity * 1.4;
      },
      getCounts: function () {
        return {
          vehicles: vehicleGroup.visible ? activeVehicleCount : 0,
          pedestrians: pedestrianGroup.visible ? activePedCount : 0
        };
      },
      findNearestVehicle: function (x, z, maxDist) {
        if (!vehicleGroup.visible || activeVehicleCount === 0) return null;
        const limitSq = (maxDist || 6.5) * (maxDist || 6.5);
        let best = null;
        let bestSq = limitSq;
        for (let i = 0; i < activeVehicleCount; i++) {
          const v = vehicles[i];
          const dx = v.x - x;
          const dz = v.z - z;
          const dSq = dx * dx + dz * dz;
          if (dSq < bestSq) {
            bestSq = dSq;
            best = {
              id: v.id,
              index: i,
              x: v.x,
              z: v.z,
              yaw: v.yaw,
              speed: v.speed,
              arch: v.arch,
              name: v.arch.name || 'Vehículo',
              colorHex: v.colorHex != null ? v.colorHex : 0x334155,
              dist: Math.sqrt(dSq)
            };
          }
        }
        return best;
      },
      hijackVehicle: function (vehicleIndex) {
        if (vehicleIndex < 0 || vehicleIndex >= activeVehicleCount) return null;
        const v = vehicles[vehicleIndex];
        const captured = {
          x: v.x,
          z: v.z,
          yaw: v.yaw,
          initialSpeed: Math.min(4.0, v.speed * 0.4),
          arch: Object.assign({}, v.arch),
          name: v.arch.name || 'Vehículo',
          colorHex: v.colorHex != null ? v.colorHex : 0x334155
        };
        // Reubicar el coche IA en otra calle lejos para que no se duplique
        if (graphs.vehicleEdges.length > 0) {
          respawnVehicle(v, graphs.vehicleEdges, { x: v.x + 190, z: v.z + 190 });
        }
        return captured;
      },
      applyHornAlert: function (x, z, radius) {
        const rSq = (radius || 22) * (radius || 22);
        for (let i = 0; i < activePedCount; i++) {
          const p = pedestrians[i];
          const dx = p.x - x;
          const dz = p.z - z;
          if (dx * dx + dz * dz < rSq) {
            p.pauseTimer = 0;
            p.speed = Math.min(2.4, p.speed * 1.35);
          }
        }
        for (let i = 0; i < activeVehicleCount; i++) {
          const v = vehicles[i];
          const dx = v.x - x;
          const dz = v.z - z;
          if (dx * dx + dz * dz < rSq && v.speed < 0.5) {
            v.stuckTimer += 4.0;
          }
        }
      },
      getRadarEntities: function () {
        return {
          vehicles: vehicleGroup.visible ? vehicles : [],
          vehicleCount: vehicleGroup.visible ? activeVehicleCount : 0,
          pedestrians: pedestrianGroup.visible ? pedestrians : [],
          pedestrianCount: pedestrianGroup.visible ? activePedCount : 0
        };
      }
    };
  }

  function pickArchetype(seed) {
    const r = ((seed * 2654435761) >>> 0) / 4294967296;
    let accum = 0;
    for (let i = 0; i < CAR_ARCHETYPES.length; i++) {
      accum += CAR_ARCHETYPES[i].weight;
      if (r <= accum) return CAR_ARCHETYPES[i];
    }
    return CAR_ARCHETYPES[0];
  }

  function createVehicleAgent(idx, arch, edges) {
    const edgeIdx = Math.floor(Math.random() * edges.length);
    const edge = edges[edgeIdx];
    const dist = Math.random() * edge.len;
    const frac = edge.len > 0 ? dist / edge.len : 0;
    const x = edge.ax + (edge.bx - edge.ax) * frac + edge.rightX * edge.laneOff;
    const z = edge.az + (edge.bz - edge.az) * frac + edge.rightZ * edge.laneOff;
    return {
      id: idx,
      arch: arch,
      edgeIdx: edgeIdx,
      nextEdgeIdx: -1,
      dist: dist,
      x: x, y: 0, z: z,
      yaw: Math.atan2(edge.dirX, edge.dirZ),
      pitch: 0,
      speed: edge.speedMs * 0.65,
      speedBias: 0.85 + Math.random() * 0.30,
      braking: false,
      stuckTimer: 0,
      knockVx: 0,
      knockVz: 0,
      impactCooldown: 0
    };
  }

  function createEmptyVehicleAgent(idx, arch) {
    return {
      id: idx, arch: arch, edgeIdx: -1, nextEdgeIdx: -1, dist: 0,
      x: 0, y: -100, z: 0, yaw: 0, pitch: 0, speed: 0, speedBias: 1.0, braking: false, stuckTimer: 0, knockVx: 0, knockVz: 0, impactCooldown: 0
    };
  }

  function createEmptyPedestrianAgent(idx) {
    return {
      id: idx, edgeIdx: -1, dist: 0, x: 0, y: -100, z: 0, yaw: 0,
      speed: 1.35, scale: 1.0, sideSign: 1, laneJitter: 0, walkPhase: 0, pauseTimer: 0, knockVx: 0, knockVz: 0, staggerTimer: 0
    };
  }

  function findClosestMatchingEdge(x, z, fwdX, fwdZ, edges, maxDist, minDot) {
    let bestIdx = -1;
    let bestDistAlong = 0;
    let bestScore = maxDist * maxDist;

    for (let i = 0; i < edges.length; i++) {
      const e = edges[i];
      if (minDot > -0.99) {
        const dot = fwdX * e.dirX + fwdZ * e.dirZ;
        if (dot < minDot) continue;
      }
      const laneOff = e.laneOff != null ? e.laneOff : 0;
      const ax = e.ax + e.rightX * laneOff;
      const az = e.az + e.rightZ * laneOff;
      const abx = e.bx - e.ax;
      const abz = e.bz - e.az;
      const lenSq = abx * abx + abz * abz;
      if (lenSq < 1e-6) continue;
      let t = ((x - ax) * abx + (z - az) * abz) / lenSq;
      if (t < 0) t = 0;
      else if (t > 1) t = 1;
      const cx = ax + abx * t;
      const cz = az + abz * t;
      const dSq = (x - cx) * (x - cx) + (z - cz) * (z - cz);
      if (dSq < bestScore) {
        bestScore = dSq;
        bestIdx = i;
        bestDistAlong = t * e.len;
      }
    }

    return bestIdx >= 0 ? { edgeIdx: bestIdx, dist: bestDistAlong } : null;
  }

  function pickEdgeNearFocus(edges, focusPos, maxRad) {
    if (!focusPos || edges.length === 0) return Math.floor(Math.random() * edges.length);
    const maxSq = maxRad * maxRad;
    const near = [];
    for (let i = 0; i < edges.length; i++) {
      const e = edges[i];
      const mx = (e.ax + e.bx) * 0.5;
      const mz = (e.az + e.bz) * 0.5;
      const dSq = (mx - focusPos.x) * (mx - focusPos.x) + (mz - focusPos.z) * (mz - focusPos.z);
      if (dSq <= maxSq) near.push(i);
    }
    if (near.length > 0) return near[Math.floor(Math.random() * near.length)];
    return Math.floor(Math.random() * edges.length);
  }

  function respawnVehicle(v, edges, focusPos) {
    const edgeIdx = pickEdgeNearFocus(edges, focusPos, 280);
    const edge = edges[edgeIdx];
    v.edgeIdx = edgeIdx;
    v.nextEdgeIdx = -1;
    v.dist = Math.random() * Math.min(edge.len * 0.4, 8);
    const frac = edge.len > 0 ? v.dist / edge.len : 0;
    v.x = edge.ax + (edge.bx - edge.ax) * frac + edge.rightX * edge.laneOff;
    v.z = edge.az + (edge.bz - edge.az) * frac + edge.rightZ * edge.laneOff;
    v.yaw = Math.atan2(edge.dirX, edge.dirZ);
    v.speed = edge.speedMs * 0.4;
    v.stuckTimer = 0;
  }

  function chooseNextVehicleEdge(currEdge, edges, adj) {
    const outgoing = adj.get(currEdge.toKey);
    if (!outgoing || outgoing.length === 0) return -1;

    const candidates = [];
    let totalWeight = 0;

    for (let i = 0; i < outgoing.length; i++) {
      const idx = outgoing[i];
      const e = edges[idx];
      // Evitar giro en U inmediato sobre el mismo segmento salvo que no haya otra salida
      const isUTurn = (e.toKey === currEdge.fromKey);
      const dot = currEdge.dirX * e.dirX + currEdge.dirZ * e.dirZ;
      if (isUTurn && outgoing.length > 1) continue;
      if (dot < -0.78 && outgoing.length > 1) continue;

      // Preferir continuar recto o giros suaves (como tráfico real)
      const w = Math.max(0.15, (dot + 1.15) * (dot + 1.15));
      candidates.push({ idx: idx, w: w });
      totalWeight += w;
    }

    if (candidates.length === 0) return -1;
    let r = Math.random() * totalWeight;
    for (let i = 0; i < candidates.length; i++) {
      r -= candidates[i].w;
      if (r <= 0) return candidates[i].idx;
    }
    return candidates[candidates.length - 1].idx;
  }

  function createPedestrianAgent(idx, edges) {
    const edgeIdx = Math.floor(Math.random() * edges.length);
    const edge = edges[edgeIdx];
    const dist = Math.random() * edge.len;
    const frac = edge.len > 0 ? dist / edge.len : 0;
    const sideSign = (idx % 2 === 0) ? 1 : -1;
    const laneJitter = (Math.random() - 0.5) * 1.4;
    const latOff = edge.isPurePed ? laneJitter : (edge.sideOff * sideSign);
    return {
      id: idx,
      edgeIdx: edgeIdx,
      dist: dist,
      x: edge.ax + (edge.bx - edge.ax) * frac + edge.rightX * latOff,
      y: 0,
      z: edge.az + (edge.bz - edge.az) * frac + edge.rightZ * latOff,
      yaw: Math.atan2(edge.dirX, edge.dirZ),
      speed: 1.15 + Math.random() * 0.55,
      scale: 0.90 + Math.random() * 0.18,
      sideSign: sideSign,
      laneJitter: laneJitter,
      walkPhase: Math.random() * Math.PI * 2,
      pauseTimer: 0,
      knockVx: 0,
      knockVz: 0,
      staggerTimer: 0
    };
  }

  function respawnPedestrian(p, edges, focusPos) {
    const edgeIdx = pickEdgeNearFocus(edges, focusPos, 220);
    const edge = edges[edgeIdx];
    p.edgeIdx = edgeIdx;
    p.dist = 0;
    const latOff = edge.isPurePed ? p.laneJitter : (edge.sideOff * p.sideSign);
    p.x = edge.ax + edge.rightX * latOff;
    p.z = edge.az + edge.rightZ * latOff;
    p.yaw = Math.atan2(edge.dirX, edge.dirZ);
  }

  function chooseNextPedEdge(currEdge, edges, adj) {
    const outgoing = adj.get(currEdge.toKey);
    if (!outgoing || outgoing.length === 0) return -1;

    const nonBack = [];
    for (let i = 0; i < outgoing.length; i++) {
      const idx = outgoing[i];
      if (edges[idx].toKey !== currEdge.fromKey) nonBack.push(idx);
    }
    const pool = nonBack.length > 0 ? nonBack : outgoing;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  GW.World = GW.World || {};
  GW.World.Traffic = {
    buildTrafficSystem: buildTrafficSystem
  };
})(window.GeoWorld = window.GeoWorld || {});
