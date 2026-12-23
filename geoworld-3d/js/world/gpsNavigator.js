// NAVEGADOR GPS CON RUTA GUIADA A* SOBRE CALLES REALES OSM (100% Vanilla JS + Three.js r147)
// - Algoritmo A* con cola de prioridad binaria (MinHeap) sobre la topología real de OpenStreetMap.
// - Dos perfiles automáticos:
//   * 'drive': respeta sentidos únicos (oneway=yes / -1 / rotondas) y prioriza vías rápidas por tiempo de viaje.
//   * 'walk': incluye aceras, calles peatonales, escaleras y senderos por distancia más corta.
// - Enganche exacto a cualquier punto sobre la calle (proyección sobre segmento + división virtual) y
//   costura espacial automática entre nodos cercanos (< 1.2 m) para garantizar continuidad multi-sector.
// - Indicaciones giro a giro en español, recálculo automático al salirse de ruta, detección de llegada,
//   cinta luminosa 3D animada sobre el relieve + baliza vertical visible sobre los tejados y mapa táctico 2D.
(function (GW) {
  'use strict';

  const DRIVE_SPEEDS = {
    motorway: 22.0,
    trunk: 19.0,
    primary: 14.5,
    secondary: 12.5,
    tertiary: 11.0,
    residential: 8.5,
    unclassified: 8.5,
    living_street: 5.5,
    service: 5.0
  };

  const WALK_HIGHWAYS = new Set([
    'pedestrian', 'footway', 'path', 'living_street', 'steps', 'cycleway',
    'residential', 'unclassified', 'tertiary', 'secondary', 'primary', 'service'
  ]);

  const MANEUVER_ARROWS = {
    straight: '↑',
    slight_right: '↗',
    right: '→',
    sharp_right: '↘',
    slight_left: '↖',
    left: '←',
    sharp_left: '↙',
    arrive: '🏁'
  };

  // MinHeap ligero para A* rápido (< 1 ms en cuadrículas 3x3 urbanas)
  class MinHeap {
    constructor() { this.items = []; }
    get size() { return this.items.length; }
    push(node) {
      const a = this.items;
      a.push(node);
      let i = a.length - 1;
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (a[p].f <= a[i].f) break;
        const tmp = a[p]; a[p] = a[i]; a[i] = tmp;
        i = p;
      }
    }
    pop() {
      const a = this.items;
      if (a.length === 0) return null;
      const top = a[0];
      const last = a.pop();
      if (a.length > 0) {
        a[0] = last;
        let i = 0;
        const n = a.length;
        while (true) {
          let s = i;
          const l = (i << 1) + 1;
          const r = l + 1;
          if (l < n && a[l].f < a[s].f) s = l;
          if (r < n && a[r].f < a[s].f) s = r;
          if (s === i) break;
          const tmp = a[i]; a[i] = a[s]; a[s] = tmp;
          i = s;
        }
      }
      return top;
    }
  }

  function createRouteChevronTexture() {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');

    // Fondo luminoso semitransparente con bordes nítidos
    const bg = ctx.createLinearGradient(0, 0, 128, 0);
    bg.addColorStop(0.0, 'rgba(14, 165, 233, 0.0)');
    bg.addColorStop(0.14, 'rgba(56, 189, 248, 0.85)');
    bg.addColorStop(0.50, 'rgba(14, 165, 233, 0.72)');
    bg.addColorStop(0.86, 'rgba(56, 189, 248, 0.85)');
    bg.addColorStop(1.0, 'rgba(14, 165, 233, 0.0)');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 128, 128);

    // Chevron blanco brillante apuntando hacia arriba (y=0 => v=1 en Three.js)
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.96)';
    ctx.lineWidth = 13;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(28, 86);
    ctx.lineTo(64, 40);
    ctx.lineTo(100, 86);
    ctx.stroke();

    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 4;
    return tex;
  }

  function closestPointOnSegment2D(px, pz, ax, az, bx, bz) {
    const abx = bx - ax;
    const abz = bz - az;
    const lenSq = abx * abx + abz * abz;
    if (lenSq < 1e-8) {
      return { x: ax, z: az, t: 0, distSq: (px - ax) * (px - ax) + (pz - az) * (pz - az) };
    }
    let t = ((px - ax) * abx + (pz - az) * abz) / lenSq;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
    const cx = ax + abx * t;
    const cz = az + abz * t;
    const dx = px - cx;
    const dz = pz - cz;
    return { x: cx, z: cz, t: t, distSq: dx * dx + dz * dz };
  }

  function subdividePolylineWithNames(points, maxSegLen) {
    if (!points || points.length < 2) return [];
    const out = [{ x: points[0].x, z: points[0].z }];
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1];
      const b = points[i];
      const d = Math.hypot(b.x - a.x, b.z - a.z);
      const steps = Math.max(1, Math.ceil(d / maxSegLen));
      for (let s = 1; s <= steps; s++) {
        const t = s / steps;
        out.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
      }
    }
    return out;
  }

  function buildRouteRibbonGeometry(densePts, width, elevationSampler, tileLen) {
    if (!densePts || densePts.length < 2) return null;
    const halfW = width * 0.5;
    const positions = [];
    const uvs = [];
    const indices = [];
    let distAccum = 0;

    for (let i = 0; i < densePts.length; i++) {
      if (i > 0) {
        distAccum += Math.hypot(densePts[i].x - densePts[i - 1].x, densePts[i].z - densePts[i - 1].z);
      }
      const prev = densePts[Math.max(0, i - 1)];
      const next = densePts[Math.min(densePts.length - 1, i + 1)];
      let dx = next.x - prev.x;
      let dz = next.z - prev.z;
      const len = Math.hypot(dx, dz) || 1;
      dx /= len;
      dz /= len;

      const px = -dz * halfW;
      const pz = dx * halfW;

      const lx = densePts[i].x + px;
      const lz = densePts[i].z + pz;
      const rx = densePts[i].x - px;
      const rz = densePts[i].z - pz;

      const ly = (elevationSampler ? (elevationSampler.getWalkableSceneY ? elevationSampler.getWalkableSceneY(lx, lz) : elevationSampler.getSceneY(lx, lz)) : 0) + 0.32;
      const ry = (elevationSampler ? (elevationSampler.getWalkableSceneY ? elevationSampler.getWalkableSceneY(rx, rz) : elevationSampler.getSceneY(rx, rz)) : 0) + 0.32;

      positions.push(lx, ly, lz, rx, ry, rz);
      const v = distAccum / (tileLen || 5.0);
      uvs.push(0, v, 1, v);

      if (i > 0) {
        const base = (i - 1) * 2;
        indices.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  /**
   * Clasifica un giro entre dirección entrante (ux, uz) y saliente (vx, vz) en coordenadas ENU (+X Este, -Z Norte).
   * En vista cenital desde +Y: crossY = ux*vz - uz*vx > 0 => derecha, < 0 => izquierda.
   */
  function classifyTurnENU(ux, uz, vx, vz) {
    const dot = Math.max(-1, Math.min(1, ux * vx + uz * vz));
    const angleDeg = Math.acos(dot) * (180 / Math.PI);
    const crossY = ux * vz - uz * vx;
    if (angleDeg < 28) return { type: 'straight', angleDeg: angleDeg };
    const isRight = crossY > 0;
    if (angleDeg < 65) return { type: isRight ? 'slight_right' : 'slight_left', angleDeg: angleDeg };
    if (angleDeg < 125) return { type: isRight ? 'right' : 'left', angleDeg: angleDeg };
    return { type: isRight ? 'sharp_right' : 'sharp_left', angleDeg: angleDeg };
  }

  function formatTurnText(type, streetName) {
    const toward = streetName ? (' hacia ' + streetName) : '';
    switch (type) {
      case 'slight_right': return 'Gira ligeramente a la derecha' + toward;
      case 'right': return 'Gira a la derecha' + toward;
      case 'sharp_right': return 'Gira cerrado a la derecha' + toward;
      case 'slight_left': return 'Gira ligeramente a la izquierda' + toward;
      case 'left': return 'Gira a la izquierda' + toward;
      case 'sharp_left': return 'Gira cerrado a la izquierda' + toward;
      case 'arrive': return streetName ? ('Llega a ' + streetName) : 'Llega a tu destino';
      default: return streetName ? ('Continúa por ' + streetName) : 'Continúa recto';
    }
  }

  class GpsNavigator {
    constructor(scene, callbacks) {
      this.scene = scene;
      this.callbacks = callbacks || {};

      this.streets = [];
      this.buildings = [];
      this.projection = null;
      this.elevationSampler = null;

      // Grafo indexado (construido al vuelo desde las calles OSM cargadas)
      this.graphNodes = []; // [{ id, key, x, z, driveEdges:[], walkEdges:[] }]
      this.graphSegments = []; // [{ aIdx, bIdx, ax, az, bx, bz, len, drivable, walkable, onewayDir, driveSpeed, name }]

      // Estado de navegación activa
      this.active = false;
      this.profile = 'walk'; // 'walk' | 'drive'
      this.destination = null; // { x, z, name }
      this.routePoints = []; // [{ x, z, cumDist, streetName }]
      this.denseRoutePts = [];
      this.maneuvers = [];   // [{ distAlong, type, arrow, text, streetName, x, z }]
      this.totalDistance = 0;
      this.lastProgressDist = 0;
      this.offRouteTimer = 0;
      this.lastPlayerPos = { x: 0, z: 0 };
      this.visible3D = true;

      // Mallas 3D de guía
      this.rootGroup = new THREE.Group();
      this.rootGroup.name = 'GpsNavigationGroup';
      this.scene.add(this.rootGroup);

      this.ribbonTex = createRouteChevronTexture();
      this.ribbonMat = new THREE.MeshBasicMaterial({
        map: this.ribbonTex,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4
      });
      this.ribbonMesh = null;

      // Baliza 3D de destino (haz vertical + diamante rotatorio + anillo en suelo)
      this.beaconGroup = new THREE.Group();
      this.beaconGroup.visible = false;
      const beamGeo = new THREE.CylinderGeometry(0.45, 0.9, 55, 12, 1, true);
      beamGeo.translate(0, 27.5, 0);
      const beamMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending
      });
      this.beamMesh = new THREE.Mesh(beamGeo, beamMat);

      const ringGeo = new THREE.RingGeometry(1.6, 2.35, 28);
      ringGeo.rotateX(-Math.PI / 2);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      this.ringMesh = new THREE.Mesh(ringGeo, ringMat);
      this.ringMesh.position.y = 0.36;

      const pinGeo = new THREE.OctahedronGeometry(1.15, 0);
      const pinMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
      this.pinMesh = new THREE.Mesh(pinGeo, pinMat);
      this.pinMesh.position.y = 3.2;

      this.beaconGroup.add(this.beamMesh, this.ringMesh, this.pinMesh);
      this.rootGroup.add(this.beaconGroup);
    }

    setVisible3D(vis) {
      this.visible3D = Boolean(vis);
      this.rootGroup.visible = this.visible3D;
    }

    /**
     * Reconstruye el grafo de ruteo A* con todas las calles OSM activas (multi-sector).
     */
    setWorldData(projection, elevationSampler, streets, buildings) {
      this.projection = projection;
      this.elevationSampler = elevationSampler;
      this.streets = streets || [];
      this.buildings = buildings || [];
      this._buildRoutingGraph();

      // Si hay ruta activa y llegaron nuevos sectores, recalcular suavemente para aprovechar nuevas calles
      if (this.active && this.destination) {
        this._computeRouteInternal(this.lastPlayerPos.x, this.lastPlayerPos.z, this.destination.x, this.destination.z, this.profile, true);
      }
    }

    _buildRoutingGraph() {
      const nodes = [];
      const keyToIdx = new Map();
      const segments = [];

      // Cuadrícula espacial 2m para coser nodos muy próximos (< 1.2 m) entre vías o fronteras
      const stitchGrid = new Map();
      const STITCH_CELL = 2.0;

      function getOrCreateNode(nid, x, z) {
        const key = nid != null ? ('n_' + nid) : ('q_' + Math.round(x * 2) + '_' + Math.round(z * 2));
        if (keyToIdx.has(key)) return keyToIdx.get(key);

        // Buscar nodo existente a < 1.2m para evitar micro-cortes topológicos
        const cx = Math.floor(x / STITCH_CELL);
        const cz = Math.floor(z / STITCH_CELL);
        for (let dx = -1; dx <= 1; dx++) {
          for (let dz = -1; dz <= 1; dz++) {
            const bucket = stitchGrid.get((cx + dx) + ',' + (cz + dz));
            if (!bucket) continue;
            for (let i = 0; i < bucket.length; i++) {
              const candIdx = bucket[i];
              const cn = nodes[candIdx];
              const dSq = (cn.x - x) * (cn.x - x) + (cn.z - z) * (cn.z - z);
              if (dSq < 1.44) {
                keyToIdx.set(key, candIdx);
                return candIdx;
              }
            }
          }
        }

        const idx = nodes.length;
        nodes.push({ idx: idx, key: key, x: x, z: z, driveEdges: [], walkEdges: [] });
        keyToIdx.set(key, idx);

        const cellK = cx + ',' + cz;
        let arr = stitchGrid.get(cellK);
        if (!arr) { arr = []; stitchGrid.set(cellK, arr); }
        arr.push(idx);
        return idx;
      }

      for (let s = 0; s < this.streets.length; s++) {
        const st = this.streets[s];
        const pts = st.points;
        const nids = st.nodeIds || [];
        if (!pts || pts.length < 2) continue;

        const baseSpeed = st.maxspeedKmh
          ? Math.min(24.0, (st.maxspeedKmh / 3.6))
          : DRIVE_SPEEDS[st.highway];
        const isDrivable = baseSpeed != null && st.width >= 3.0;
        const isWalkable = WALK_HIGHWAYS.has(st.highway);
        const onewayDir = st.onewayDir || 0;
        const stName = st.name || '';

        if (!isDrivable && !isWalkable) continue;

        for (let i = 0; i < pts.length - 1; i++) {
          const a = pts[i];
          const b = pts[i + 1];
          const len = Math.hypot(b.x - a.x, b.z - a.z);
          if (len < 0.4) continue;

          const aIdx = getOrCreateNode(nids[i], a.x, a.z);
          const bIdx = getOrCreateNode(nids[i + 1], b.x, b.z);
          if (aIdx === bIdx) continue;

          const seg = {
            aIdx: aIdx,
            bIdx: bIdx,
            ax: nodes[aIdx].x,
            az: nodes[aIdx].z,
            bx: nodes[bIdx].x,
            bz: nodes[bIdx].z,
            len: len,
            drivable: isDrivable,
            walkable: isWalkable,
            onewayDir: onewayDir,
            driveSpeed: baseSpeed || 3.5,
            name: stName
          };
          segments.push(seg);

          // Aristas modo coche (respetando oneway; si es solo peatonal, arista de respaldo con penalización alta x6 para poder salir de plazas peatonales)
          if (isDrivable) {
            const costDrive = len / seg.driveSpeed;
            if (onewayDir !== -1) {
              nodes[aIdx].driveEdges.push({ to: bIdx, cost: costDrive, len: len, name: stName });
            }
            if (onewayDir !== 1) {
              nodes[bIdx].driveEdges.push({ to: aIdx, cost: costDrive, len: len, name: stName });
            }
          } else if (isWalkable) {
            const fallbackCost = (len / 2.2) * 3.5;
            nodes[aIdx].driveEdges.push({ to: bIdx, cost: fallbackCost, len: len, name: stName });
            nodes[bIdx].driveEdges.push({ to: aIdx, cost: fallbackCost, len: len, name: stName });
          }

          // Aristas modo a pie (siempre bidireccionales)
          if (isWalkable) {
            nodes[aIdx].walkEdges.push({ to: bIdx, cost: len, len: len, name: stName });
            nodes[bIdx].walkEdges.push({ to: aIdx, cost: len, len: len, name: stName });
          }
        }
      }

      this.graphNodes = nodes;
      this.graphSegments = segments;
    }

    _snapToNearestSegment(x, z, profile) {
      let best = null;
      let bestScore = Infinity;

      for (let i = 0; i < this.graphSegments.length; i++) {
        const seg = this.graphSegments[i];
        const ok = profile === 'drive' ? seg.drivable : seg.walkable;
        const cp = closestPointOnSegment2D(x, z, seg.ax, seg.az, seg.bx, seg.bz);
        const penalty = ok ? 1.0 : 4.5;
        const score = cp.distSq * penalty;
        if (score < bestScore) {
          bestScore = score;
          best = { seg: seg, x: cp.x, z: cp.z, t: cp.t, dist: Math.sqrt(cp.distSq) };
        }
      }
      return best;
    }

    /**
     * Fija un nuevo destino GPS y calcula la ruta guiada sobre las calles OSM.
     */
    setDestination(startX, startZ, destX, destZ, destName, profile) {
      this.lastPlayerPos.x = startX;
      this.lastPlayerPos.z = startZ;
      this.profile = profile === 'drive' ? 'drive' : 'walk';
      this.destination = {
        x: destX,
        z: destZ,
        name: destName || 'Destino marcado'
      };
      this.offRouteTimer = 0;

      const ok = this._computeRouteInternal(startX, startZ, destX, destZ, this.profile, false);
      if (ok && this.callbacks.onRouteChanged) {
        this.callbacks.onRouteChanged(this.getHudState());
      }
      return ok;
    }

    clearRoute() {
      this.active = false;
      this.destination = null;
      this.routePoints = [];
      this.denseRoutePts = [];
      this.maneuvers = [];
      this.totalDistance = 0;
      this.lastProgressDist = 0;
      this.offRouteTimer = 0;
      this._clearRoute3D();
      if (this.callbacks.onRouteChanged) {
        this.callbacks.onRouteChanged(null);
      }
    }

    _computeRouteInternal(startX, startZ, destX, destZ, profile, silent) {
      if (this.graphNodes.length < 2 || this.graphSegments.length === 0) {
        if (!silent && this.callbacks.onToast) {
          this.callbacks.onToast('No hay suficientes calles OSM cargadas para calcular ruta');
        }
        return false;
      }

      const snapStart = this._snapToNearestSegment(startX, startZ, profile);
      const snapEnd = this._snapToNearestSegment(destX, destZ, profile);
      if (!snapStart || !snapEnd) return false;

      // Caso directo en el mismo segmento de calle
      if (snapStart.seg === snapEnd.seg) {
        const pts = [
          { x: snapStart.x, z: snapStart.z, streetName: snapStart.seg.name },
          { x: snapEnd.x, z: snapEnd.z, streetName: snapEnd.seg.name }
        ];
        this._installCalculatedPath(pts);
        return true;
      }

      const nodes = this.graphNodes;
      const baseCount = nodes.length;
      const startVIdx = baseCount;
      const endVIdx = baseCount + 1;
      const isDrive = profile === 'drive';
      const maxHeurSpeed = isDrive ? 24.0 : 1.0;

      // Aristas virtuales de entrada desde el punto exacto proyectado en la calle inicial
      const startVirtualEdges = [];
      const sSeg = snapStart.seg;
      const dStartToA = Math.hypot(snapStart.x - sSeg.ax, snapStart.z - sSeg.az);
      const dStartToB = Math.hypot(snapStart.x - sSeg.bx, snapStart.z - sSeg.bz);
      const spdS = isDrive ? sSeg.driveSpeed : 1.0;
      if (!isDrive || sSeg.onewayDir !== -1) {
        startVirtualEdges.push({ to: sSeg.bIdx, cost: dStartToB / spdS, len: dStartToB, name: sSeg.name });
      }
      if (!isDrive || sSeg.onewayDir !== 1) {
        startVirtualEdges.push({ to: sSeg.aIdx, cost: dStartToA / spdS, len: dStartToA, name: sSeg.name });
      }
      if (startVirtualEdges.length === 0) {
        startVirtualEdges.push({ to: sSeg.bIdx, cost: dStartToB / spdS, len: dStartToB, name: sSeg.name });
      }

      // Aristas virtuales de llegada hacia el punto exacto proyectado en la calle destino
      const eSeg = snapEnd.seg;
      const dAToEnd = Math.hypot(snapEnd.x - eSeg.ax, snapEnd.z - eSeg.az);
      const dBToEnd = Math.hypot(snapEnd.x - eSeg.bx, snapEnd.z - eSeg.bz);
      const spdE = isDrive ? eSeg.driveSpeed : 1.0;
      const endIncomingFromA = (!isDrive || eSeg.onewayDir !== -1) ? { to: endVIdx, cost: dAToEnd / spdE, len: dAToEnd, name: eSeg.name } : null;
      const endIncomingFromB = (!isDrive || eSeg.onewayDir !== 1) ? { to: endVIdx, cost: dBToEnd / spdE, len: dBToEnd, name: eSeg.name } : null;

      // Ejecutar A*
      const totalV = baseCount + 2;
      const gScore = new Float64Array(totalV);
      gScore.fill(Infinity);
      const cameFrom = new Int32Array(totalV);
      cameFrom.fill(-1);
      const cameName = new Array(totalV);
      const closed = new Uint8Array(totalV);

      gScore[startVIdx] = 0;
      const heap = new MinHeap();
      heap.push({
        idx: startVIdx,
        f: Math.hypot(snapEnd.x - snapStart.x, snapEnd.z - snapStart.z) / maxHeurSpeed
      });

      let found = false;
      let expanded = 0;
      const MAX_EXPAND = 12000;

      while (heap.size > 0 && expanded < MAX_EXPAND) {
        const curr = heap.pop();
        const u = curr.idx;
        if (closed[u]) continue;
        closed[u] = 1;
        expanded++;

        if (u === endVIdx) {
          found = true;
          break;
        }

        let edges;
        if (u === startVIdx) {
          edges = startVirtualEdges;
        } else {
          edges = isDrive ? nodes[u].driveEdges : nodes[u].walkEdges;
        }

        const gU = gScore[u];
        for (let i = 0; i < edges.length; i++) {
          const e = edges[i];
          const v = e.to;
          if (closed[v]) continue;
          const tentative = gU + e.cost;
          if (tentative < gScore[v]) {
            gScore[v] = tentative;
            cameFrom[v] = u;
            cameName[v] = e.name || '';
            const vx = v === endVIdx ? snapEnd.x : nodes[v].x;
            const vz = v === endVIdx ? snapEnd.z : nodes[v].z;
            const h = Math.hypot(snapEnd.x - vx, snapEnd.z - vz) / maxHeurSpeed;
            heap.push({ idx: v, f: tentative + h });
          }
        }

        // Comprobar arista virtual directa al destino desde los dos extremos del segmento final
        if (u === eSeg.aIdx && endIncomingFromA && !closed[endVIdx]) {
          const tent = gU + endIncomingFromA.cost;
          if (tent < gScore[endVIdx]) {
            gScore[endVIdx] = tent;
            cameFrom[endVIdx] = u;
            cameName[endVIdx] = endIncomingFromA.name || '';
            heap.push({ idx: endVIdx, f: tent });
          }
        }
        if (u === eSeg.bIdx && endIncomingFromB && !closed[endVIdx]) {
          const tent = gU + endIncomingFromB.cost;
          if (tent < gScore[endVIdx]) {
            gScore[endVIdx] = tent;
            cameFrom[endVIdx] = u;
            cameName[endVIdx] = endIncomingFromB.name || '';
            heap.push({ idx: endVIdx, f: tent });
          }
        }
      }

      if (!found) {
        // Respaldo: si en modo coche una isla desconectada impidió llegar por oneway, reintentar con grafo peatonal bidireccional
        if (isDrive) {
          return this._computeRouteInternal(startX, startZ, destX, destZ, 'walk', silent);
        }
        if (!silent && this.callbacks.onToast) {
          this.callbacks.onToast('No se encontró conexión vial hasta ese destino en los sectores cargados');
        }
        return false;
      }

      // Reconstruir polilínea
      const revPts = [];
      let cur = endVIdx;
      while (cur !== -1) {
        let px, pz;
        if (cur === endVIdx) { px = snapEnd.x; pz = snapEnd.z; }
        else if (cur === startVIdx) { px = snapStart.x; pz = snapStart.z; }
        else { px = nodes[cur].x; pz = nodes[cur].z; }
        revPts.push({ x: px, z: pz, streetName: cameName[cur] || '' });
        cur = cameFrom[cur];
      }
      revPts.reverse();

      // Deduplicar puntos solapados (< 0.5m)
      const cleanPts = [];
      for (let i = 0; i < revPts.length; i++) {
        const p = revPts[i];
        if (cleanPts.length === 0) {
          cleanPts.push(p);
        } else {
          const prev = cleanPts[cleanPts.length - 1];
          if (Math.hypot(p.x - prev.x, p.z - prev.z) > 0.5 || i === revPts.length - 1) {
            cleanPts.push(p);
          }
        }
      }

      this._installCalculatedPath(cleanPts);
      return true;
    }

    _installCalculatedPath(pts) {
      if (!pts || pts.length < 2) return;

      // Acumular distancias y propagar nombre de calle saliente
      let accum = 0;
      const routePts = [];
      for (let i = 0; i < pts.length; i++) {
        if (i > 0) accum += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
        routePts.push({
          x: pts[i].x,
          z: pts[i].z,
          cumDist: accum,
          streetName: pts[i].streetName || (pts[i + 1] ? pts[i + 1].streetName : '') || ''
        });
      }

      this.routePoints = routePts;
      this.totalDistance = accum;
      this.lastProgressDist = 0;
      this.active = true;
      this.maneuvers = this._extractManeuvers(routePts);
      this._rebuildRoute3D();
    }

    _extractManeuvers(routePts) {
      const maneuvers = [];
      const n = routePts.length;
      if (n < 2) return maneuvers;

      let lastManeuverDist = -20;
      let prevStreet = routePts[1].streetName || '';

      for (let i = 1; i < n - 1; i++) {
        const a = routePts[i - 1];
        const b = routePts[i];
        const c = routePts[i + 1];
        const ux = b.x - a.x, uz = b.z - a.z;
        const vx = c.x - b.x, vz = c.z - b.z;
        const lu = Math.hypot(ux, uz);
        const lv = Math.hypot(vx, vz);
        if (lu < 1.2 || lv < 1.2) continue;

        const turn = classifyTurnENU(ux / lu, uz / lu, vx / lv, vz / lv);
        const nextStreet = c.streetName || '';

        if (turn.type !== 'straight' && (b.cumDist - lastManeuverDist) >= 12) {
          maneuvers.push({
            distAlong: b.cumDist,
            type: turn.type,
            arrow: MANEUVER_ARROWS[turn.type] || '↑',
            text: formatTurnText(turn.type, nextStreet),
            streetName: nextStreet,
            x: b.x,
            z: b.z
          });
          lastManeuverDist = b.cumDist;
          if (nextStreet) prevStreet = nextStreet;
        } else if (nextStreet && prevStreet && nextStreet !== prevStreet && (b.cumDist - lastManeuverDist) >= 35) {
          maneuvers.push({
            distAlong: b.cumDist,
            type: 'straight',
            arrow: MANEUVER_ARROWS.straight,
            text: formatTurnText('straight', nextStreet),
            streetName: nextStreet,
            x: b.x,
            z: b.z
          });
          lastManeuverDist = b.cumDist;
          prevStreet = nextStreet;
        }
      }

      const endPt = routePts[n - 1];
      maneuvers.push({
        distAlong: endPt.cumDist,
        type: 'arrive',
        arrow: MANEUVER_ARROWS.arrive,
        text: formatTurnText('arrive', this.destination ? this.destination.name : ''),
        streetName: this.destination ? this.destination.name : '',
        x: endPt.x,
        z: endPt.z
      });

      return maneuvers;
    }

    _clearRoute3D() {
      if (this.ribbonMesh) {
        this.rootGroup.remove(this.ribbonMesh);
        if (this.ribbonMesh.geometry) this.ribbonMesh.geometry.dispose();
        this.ribbonMesh = null;
      }
      this.beaconGroup.visible = false;
    }

    _rebuildRoute3D() {
      this._clearRoute3D();
      if (!this.active || this.routePoints.length < 2) return;

      this.denseRoutePts = subdividePolylineWithNames(this.routePoints, 4.5);
      const width = this.profile === 'drive' ? 2.5 : 1.75;
      const geo = buildRouteRibbonGeometry(this.denseRoutePts, width, this.elevationSampler, 4.8);
      if (geo) {
        this.ribbonMesh = new THREE.Mesh(geo, this.ribbonMat);
        this.ribbonMesh.renderOrder = 3;
        this.rootGroup.add(this.ribbonMesh);
      }

      const endPt = this.routePoints[this.routePoints.length - 1];
      const gy = this.elevationSampler ? (this.elevationSampler.getWalkableSceneY ? this.elevationSampler.getWalkableSceneY(endPt.x, endPt.z) : this.elevationSampler.getSceneY(endPt.x, endPt.z)) : 0;
      this.beaconGroup.position.set(endPt.x, gy, endPt.z);
      this.beaconGroup.visible = true;
    }

    updateRelief(newSampler) {
      this.elevationSampler = newSampler;
      if (this.active && this.routePoints.length >= 2) {
        this._rebuildRoute3D();
      }
    }

    /**
     * Actualiza animación 3D, progreso sobre la ruta, recálculo automático y llegada.
     */
    update(dt, playerPose) {
      // Animar flechas de la cinta luminosa y baliza de destino
      if (this.active) {
        this.ribbonTex.offset.y -= dt * (this.profile === 'drive' ? 1.45 : 0.95);
        this.pinMesh.rotation.y += dt * 2.2;
        const pulse = 1.0 + Math.sin(performance.now() * 0.005) * 0.14;
        this.ringMesh.scale.set(pulse, pulse, 1);
      }

      if (!this.active || !playerPose) return null;

      this.lastPlayerPos.x = playerPose.x;
      this.lastPlayerPos.z = playerPose.z;

      // Si el jugador cambia entre ir a pie y conducir, adaptar el perfil de ruta automáticamente
      const desiredProfile = playerPose.inVehicle ? 'drive' : 'walk';
      if (desiredProfile !== this.profile && this.destination) {
        this.profile = desiredProfile;
        this._computeRouteInternal(playerPose.x, playerPose.z, this.destination.x, this.destination.z, this.profile, true);
      }

      // Comprobar llegada al destino
      const endPt = this.routePoints[this.routePoints.length - 1];
      const distToDest = Math.hypot(playerPose.x - endPt.x, playerPose.z - endPt.z);
      const arriveRadius = playerPose.inVehicle ? 15.0 : 10.0;
      if (distToDest <= arriveRadius) {
        const arrivedName = this.destination ? this.destination.name : 'tu destino';
        this.clearRoute();
        if (this.callbacks.onArrived) this.callbacks.onArrived(arrivedName);
        return null;
      }

      // Proyectar jugador sobre la polilínea activa para medir progreso y desviación
      let bestDistSq = Infinity;
      let bestProgress = this.lastProgressDist;
      const pts = this.routePoints;
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        const cp = closestPointOnSegment2D(playerPose.x, playerPose.z, a.x, a.z, b.x, b.z);
        if (cp.distSq < bestDistSq) {
          bestDistSq = cp.distSq;
          bestProgress = a.cumDist + cp.t * (b.cumDist - a.cumDist);
        }
      }
      this.lastProgressDist = bestProgress;

      // Recálculo automático si se desvía > 26 m de la ruta durante > 1.6 s
      if (bestDistSq > 26 * 26) {
        this.offRouteTimer += dt;
        if (this.offRouteTimer > 1.6 && this.destination) {
          this.offRouteTimer = 0;
          this._computeRouteInternal(playerPose.x, playerPose.z, this.destination.x, this.destination.z, this.profile, true);
          if (this.callbacks.onToast) this.callbacks.onToast('Recalculando ruta GPS...', 1600);
        }
      } else {
        this.offRouteTimer = 0;
      }

      return this.getHudState();
    }

    getHudState() {
      if (!this.active || this.routePoints.length < 2) return null;

      const remaining = Math.max(0, this.totalDistance - this.lastProgressDist);

      // Buscar la próxima maniobra por delante del progreso actual
      let nextM = this.maneuvers[this.maneuvers.length - 1];
      for (let i = 0; i < this.maneuvers.length; i++) {
        if (this.maneuvers[i].distAlong > this.lastProgressDist + 4.0) {
          nextM = this.maneuvers[i];
          break;
        }
      }

      const distToManeuver = Math.max(0, nextM.distAlong - this.lastProgressDist);
      const avgSpeedMs = this.profile === 'drive' ? 11.5 : 5.0;
      const etaSec = Math.max(5, Math.round(remaining / avgSpeedMs));

      return {
        active: true,
        profile: this.profile,
        destination: this.destination,
        routePoints: this.routePoints,
        remainingMeters: Math.round(remaining),
        etaText: etaSec < 60 ? (etaSec + ' s') : (Math.ceil(etaSec / 60) + ' min'),
        nextManeuver: {
          type: nextM.type,
          arrow: nextM.arrow,
          text: nextM.text,
          distMeters: Math.round(distToManeuver)
        }
      };
    }

    /**
     * Busca calles o edificios por nombre entre todos los sectores cargados (para el buscador del mapa GPS).
     */
    searchPlaces(queryText, limit) {
      const q = String(queryText || '').trim().toLowerCase();
      const maxRes = limit || 8;
      const out = [];
      const seen = new Set();

      // 1. Calles con nombre
      for (let i = 0; i < this.streets.length; i++) {
        const st = this.streets[i];
        if (!st.name) continue;
        const low = st.name.toLowerCase();
        if (q && low.indexOf(q) === -1) continue;
        if (seen.has('st_' + low)) continue;
        seen.add('st_' + low);
        const mid = st.points[Math.floor(st.points.length * 0.5)];
        out.push({ kind: 'Calle', name: st.name, x: mid.x, z: mid.z });
        if (out.length >= maxRes) return out;
      }

      // 2. Edificios con nombre propio o dirección
      for (let i = 0; i < this.buildings.length; i++) {
        const b = this.buildings[i];
        if (!b.name || b.name.indexOf('Edificio ') === 0) continue;
        const low = b.name.toLowerCase();
        if (q && low.indexOf(q) === -1) continue;
        if (seen.has('b_' + low)) continue;
        seen.add('b_' + low);
        out.push({ kind: 'Edificio', name: b.name, x: b.centroid.x, z: b.centroid.z });
        if (out.length >= maxRes) return out;
      }

      return out;
    }

    /**
     * Dibuja el mapa táctico interactivo GPS en un <canvas> 2D y devuelve la transformación pantalla <-> mundo.
     */
    drawInteractiveMap(canvas, playerPose, radarSectors) {
      if (!canvas) return null;
      const ctx = canvas.getContext('2d');
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      // Calcular caja envolvente de todos los sectores cargados
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      const loaded = (radarSectors && radarSectors.loaded) || [];
      for (let i = 0; i < loaded.length; i++) {
        const b = loaded[i];
        if (b.minX < minX) minX = b.minX;
        if (b.maxX > maxX) maxX = b.maxX;
        if (b.minZ < minZ) minZ = b.minZ;
        if (b.maxZ > maxZ) maxZ = b.maxZ;
      }
      if (!Number.isFinite(minX)) {
        minX = -220; maxX = 220; minZ = -220; maxZ = 220;
      }

      const pad = 22;
      const worldW = Math.max(80, maxX - minX);
      const worldH = Math.max(80, maxZ - minZ);
      const scale = Math.min((w - pad * 2) / worldW, (h - pad * 2) / worldH);
      const cxWorld = (minX + maxX) * 0.5;
      const czWorld = (minZ + maxZ) * 0.5;

      function worldToCanvas(wx, wz) {
        return {
          x: w * 0.5 + (wx - cxWorld) * scale,
          y: h * 0.5 + (wz - czWorld) * scale
        };
      }

      function canvasToWorld(px, py) {
        return {
          x: cxWorld + (px - w * 0.5) / scale,
          z: czWorld + (py - h * 0.5) / scale
        };
      }

      // Fondo oscuro estilo navegador
      ctx.fillStyle = '#09101a';
      ctx.fillRect(0, 0, w, h);

      // Cuadrícula de sectores cargados
      ctx.strokeStyle = 'rgba(34, 197, 94, 0.20)';
      ctx.fillStyle = 'rgba(15, 23, 42, 0.65)';
      ctx.lineWidth = 1;
      for (let i = 0; i < loaded.length; i++) {
        const b = loaded[i];
        const tl = worldToCanvas(b.minX, b.minZ);
        const br = worldToCanvas(b.maxX, b.maxZ);
        ctx.fillRect(tl.x, tl.y, br.x - tl.x, br.y - tl.y);
        ctx.strokeRect(tl.x, tl.y, br.x - tl.x, br.y - tl.y);
      }

      // Edificios
      ctx.fillStyle = 'rgba(51, 65, 85, 0.72)';
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
      ctx.lineWidth = 0.7;
      for (let i = 0; i < this.buildings.length; i++) {
        const ring = this.buildings[i].outerRing;
        if (!ring || ring.length < 3) continue;
        ctx.beginPath();
        for (let k = 0; k < ring.length; k++) {
          const p = worldToCanvas(ring[k].x, ring[k].z);
          if (k === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      // Calles OSM
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (let i = 0; i < this.streets.length; i++) {
        const st = this.streets[i];
        const pts = st.points;
        if (!pts || pts.length < 2) continue;
        ctx.strokeStyle = DRIVE_SPEEDS[st.highway]
          ? 'rgba(148, 163, 184, 0.75)'
          : 'rgba(100, 116, 139, 0.42)';
        ctx.lineWidth = Math.max(1.2, Math.min(4.5, st.width * scale * 0.85));
        ctx.beginPath();
        for (let k = 0; k < pts.length; k++) {
          const p = worldToCanvas(pts[k].x, pts[k].z);
          if (k === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        }
        ctx.stroke();
      }

      // Ruta GPS activa
      if (this.active && this.routePoints.length >= 2) {
        ctx.strokeStyle = 'rgba(14, 165, 233, 0.35)';
        ctx.lineWidth = 8;
        ctx.beginPath();
        for (let i = 0; i < this.routePoints.length; i++) {
          const p = worldToCanvas(this.routePoints[i].x, this.routePoints[i].z);
          if (i === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        }
        ctx.stroke();

        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 3.5;
        ctx.stroke();

        // Marcador destino
        const end = this.routePoints[this.routePoints.length - 1];
        const ep = worldToCanvas(end.x, end.z);
        ctx.fillStyle = '#22c55e';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(ep.x, ep.y, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // Posición actual del jugador
      if (playerPose) {
        const pp = worldToCanvas(playerPose.x, playerPose.z);
        ctx.fillStyle = '#38bdf8';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(pp.x, pp.y, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // Etiqueta Norte arriba izquierda
      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.fillRect(10, 10, 26, 26);
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.7)';
      ctx.strokeRect(10, 10, 26, 26);
      ctx.fillStyle = '#ef4444';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('N', 23, 23);

      return { canvasToWorld: canvasToWorld, worldToCanvas: worldToCanvas };
    }
  }

  GW.World = GW.World || {};
  GW.World.GpsNavigator = GpsNavigator;
  GW.World.classifyTurnENU = classifyTurnENU;
})(window.GeoWorld = window.GeoWorld || {});
