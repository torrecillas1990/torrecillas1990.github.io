// CONSTRUCTOR 3D DE PUENTES, PASARELAS, MUELLES Y PANTALANES (100% Vanilla JS + Three.js r147)
// - Puentes sobre ríos y canales (explícitos OSM bridge=yes y cruces automáticos detectados sobre agua):
//   tablero 3D extruido con vigas laterales, rampa suave desde las orillas, bordillos, barandillas metálicas
//   (pasamanos + barra intermedia + postes instanciados), cabezales transversales y pilares sumergidos en el lecho.
// - Muelles, pantalanes y espigones portuarios (OSM man_made=pier|jetty|quay|breakwater|groyne):
//   * Pantalanes lineales: cubierta de madera marina o hormigón con pilotes sumergidos, barandillas o norays.
//   * Muelles y diques poligonales: explanada 3D triangulada + muro vertical de muelle/escollera hasta el fondo
//     + bolardos de amarre (norays) y defensas portuarias frente al agua.
// - Expone getDeckY(x, z) para que peatones, vehículos, tráfico IA y ruta GPS circulen sobre tableros y muelles.
(function (GW) {
  'use strict';

  const PED_HIGHWAYS = new Set(['pedestrian', 'footway', 'path', 'steps', 'cycleway', 'living_street']);
  let sharedMats = null;

  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  function createWoodPlankTextures() {
    const W = 256, H = 256;
    const dc = makeCanvas(W, H), bc = makeCanvas(W, H);
    const d = dc.getContext('2d'), b = bc.getContext('2d');

    d.fillStyle = '#8b6d4f';
    d.fillRect(0, 0, W, H);
    b.fillStyle = '#909090';
    b.fillRect(0, 0, W, H);

    // Tablones transversales de pantalán de madera marina envejecida
    const planks = 16;
    const ph = H / planks;
    for (let i = 0; i < planks; i++) {
      const y = i * ph;
      const shade = ((i * 37) % 7) - 3;
      const r = Math.min(255, Math.max(60, 142 + shade * 6));
      const g = Math.min(255, Math.max(50, 112 + shade * 5));
      const bl = Math.min(255, Math.max(40, 82 + shade * 4));
      d.fillStyle = 'rgb(' + r + ',' + g + ',' + bl + ')';
      d.fillRect(0, y + 1, W, ph - 2);

      // Vetas sutiles
      d.fillStyle = 'rgba(40,26,14,0.12)';
      d.fillRect(0, y + ph * 0.35, W, 1.5);
      d.fillStyle = 'rgba(255,240,215,0.08)';
      d.fillRect(0, y + ph * 0.65, W, 1.5);

      // Junta oscura entre tablones
      d.fillStyle = '#332418';
      d.fillRect(0, y, W, 2.0);
      b.fillStyle = '#222222';
      b.fillRect(0, y, W, 2.2);
    }

    const map = new THREE.CanvasTexture(dc);
    map.encoding = THREE.sRGBEncoding;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.anisotropy = 8;

    const bumpMap = new THREE.CanvasTexture(bc);
    bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
    return { map: map, bumpMap: bumpMap };
  }

  function createMarineConcreteTextures() {
    const W = 256, H = 256;
    const dc = makeCanvas(W, H), bc = makeCanvas(W, H);
    const d = dc.getContext('2d'), b = bc.getContext('2d');

    d.fillStyle = '#b9b5ac';
    d.fillRect(0, 0, W, H);
    b.fillStyle = '#888888';
    b.fillRect(0, 0, W, H);

    for (let i = 0; i < 480; i++) {
      const x = (i * 73) % W;
      const y = (i * 139) % H;
      d.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.045)' : 'rgba(255,255,255,0.05)';
      d.fillRect(x, y, 8 + (i % 6), 6 + (i % 5));
      b.fillStyle = i % 2 === 0 ? '#747474' : '#9c9c9c';
      b.fillRect(x, y, 5, 5);
    }

    // Juntas de losas de hormigón portuario
    d.fillStyle = 'rgba(40,42,46,0.22)';
    b.fillStyle = '#484848';
    for (let p = 0; p < W; p += 64) {
      d.fillRect(p, 0, 2, H);
      d.fillRect(0, p, W, 2);
      b.fillRect(p, 0, 2, H);
      b.fillRect(0, p, W, 2);
    }

    const map = new THREE.CanvasTexture(dc);
    map.encoding = THREE.sRGBEncoding;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.anisotropy = 8;

    const bumpMap = new THREE.CanvasTexture(bc);
    bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
    return { map: map, bumpMap: bumpMap };
  }

  function createSeawallTextures() {
    const W = 256, H = 256;
    const dc = makeCanvas(W, H), bc = makeCanvas(W, H);
    const d = dc.getContext('2d'), b = bc.getContext('2d');

    // Hormigón / sillería portuaria con franja inferior verdosa húmeda de marea
    const grad = d.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0.0, '#afa89c');
    grad.addColorStop(0.45, '#8c887e');
    grad.addColorStop(0.68, '#4e5b4e');
    grad.addColorStop(1.0, '#2a332e');
    d.fillStyle = grad;
    d.fillRect(0, 0, W, H);
    b.fillStyle = '#888888';
    b.fillRect(0, 0, W, H);

    const rows = 8, cols = 6;
    const rh = H / rows, cw = W / cols;
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * (cw * 0.5);
      d.fillStyle = 'rgba(0,0,0,0.20)';
      d.fillRect(0, r * rh, W, 2);
      b.fillStyle = '#404040';
      b.fillRect(0, r * rh, W, 2.5);
      for (let c = -1; c <= cols; c++) {
        d.fillRect(c * cw + off, r * rh, 1.8, rh);
        b.fillRect(c * cw + off, r * rh, 2.0, rh);
      }
    }

    const map = new THREE.CanvasTexture(dc);
    map.encoding = THREE.sRGBEncoding;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.anisotropy = 4;

    const bumpMap = new THREE.CanvasTexture(bc);
    bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
    return { map: map, bumpMap: bumpMap };
  }

  function getSharedMaterials() {
    if (sharedMats) return sharedMats;

    const wood = createWoodPlankTextures();
    const concrete = createMarineConcreteTextures();
    const seawall = createSeawallTextures();

    function make(opts) {
      const m = new THREE.MeshStandardMaterial(opts);
      m.userData.shared = true;
      return m;
    }

    sharedMats = {
      bridgeConcrete: make({
        map: concrete.map,
        bumpMap: concrete.bumpMap,
        bumpScale: 0.08,
        color: 0xd6d1c7,
        roughness: 0.84,
        metalness: 0.06
      }),
      bridgeStone: make({
        map: seawall.map,
        bumpMap: seawall.bumpMap,
        bumpScale: 0.12,
        color: 0xcbc2b0,
        roughness: 0.88,
        metalness: 0.04
      }),
      pierWood: make({
        map: wood.map,
        bumpMap: wood.bumpMap,
        bumpScale: 0.11,
        roughness: 0.86,
        metalness: 0.04
      }),
      pierConcrete: make({
        map: concrete.map,
        bumpMap: concrete.bumpMap,
        bumpScale: 0.09,
        color: 0xc9c6be,
        roughness: 0.86,
        metalness: 0.06
      }),
      seawall: make({
        map: seawall.map,
        bumpMap: seawall.bumpMap,
        bumpScale: 0.14,
        roughness: 0.90,
        metalness: 0.05
      }),
      riprap: make({
        map: seawall.map,
        bumpMap: seawall.bumpMap,
        bumpScale: 0.18,
        color: 0x8f8a80,
        roughness: 0.96,
        metalness: 0.04
      }),
      railingMetal: make({
        color: 0x3b4754,
        roughness: 0.42,
        metalness: 0.72
      }),
      railingWood: make({
        color: 0x73563a,
        roughness: 0.86,
        metalness: 0.05
      }),
      pillarConcrete: make({
        map: seawall.map,
        bumpMap: seawall.bumpMap,
        bumpScale: 0.10,
        color: 0xa39f95,
        roughness: 0.88,
        metalness: 0.06
      }),
      pilingWood: make({
        color: 0x4a3b2c,
        roughness: 0.92,
        metalness: 0.04
      }),
      bollardIron: make({
        color: 0x1e252e,
        roughness: 0.45,
        metalness: 0.78
      }),
      bollardCap: make({
        color: 0xeab308,
        roughness: 0.40,
        metalness: 0.25
      }),
      fenderRubber: make({
        color: 0x171a1f,
        roughness: 0.92,
        metalness: 0.05
      })
    };

    return sharedMats;
  }

  function subdividePolyline2D(points, maxSegLen) {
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

  function distSqPointToSeg2D(px, pz, ax, az, bx, bz) {
    const abx = bx - ax, abz = bz - az;
    const lenSq = abx * abx + abz * abz;
    if (lenSq < 1e-8) {
      const dx = px - ax, dz = pz - az;
      return { distSq: dx * dx + dz * dz, t: 0 };
    }
    let t = ((px - ax) * abx + (pz - az) * abz) / lenSq;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
    const dx = px - (ax + abx * t);
    const dz = pz - (az + abz * t);
    return { distSq: dx * dx + dz * dz, t: t };
  }

  /**
   * Calcula la elevación suave de cada punto de un puente sobre agua o desnivel:
   * - Sube suavemente desde el terreno en los estribos hasta el tablero sobre el cauce.
   */
  function computeBridgePoints3D(pts2D, elevationSampler, isExplicitBridge, isPedestrian) {
    const n = pts2D.length;
    const clearance = isPedestrian ? 1.35 : 1.75;
    const rawY = new Float32Array(n);
    let maxWaterDeck = -Infinity;
    let overWaterCount = 0;

    for (let i = 0; i < n; i++) {
      const p = pts2D[i];
      const gy = elevationSampler.getSceneY(p.x, p.z);
      const wy = elevationSampler.getWaterSurfaceSceneY ? elevationSampler.getWaterSurfaceSceneY(p.x, p.z) : null;
      if (wy !== null) {
        overWaterCount++;
        const deckW = Math.max(gy + 0.35, wy + clearance);
        rawY[i] = deckW;
        if (deckW > maxWaterDeck) maxWaterDeck = deckW;
      } else {
        rawY[i] = gy + (isExplicitBridge ? 0.32 : 0.14);
      }
    }

    // Nivelar el tramo central del puente para evitar valles y suavizar rampas en extremos (3 pasadas)
    if (overWaterCount > 0 && n >= 3) {
      const bankStart = rawY[0];
      const bankEnd = rawY[n - 1];
      const targetCrown = Math.max(maxWaterDeck, Math.max(bankStart, bankEnd) + 0.35);

      for (let i = 1; i < n - 1; i++) {
        const u = i / (n - 1);
        const archRamp = Math.sin(u * Math.PI); // 0 en extremos -> 1 en centro
        const endLerp = bankStart * (1 - u) + bankEnd * u;
        const smoothTarget = endLerp * (1 - archRamp) + targetCrown * archRamp;
        if (rawY[i] < smoothTarget) rawY[i] = smoothTarget;
      }
    }

    // Suavizado ligero para transiciones fluidas para vehículos
    const smoothed = new Float32Array(rawY);
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 1; i < n - 1; i++) {
        smoothed[i] = rawY[i - 1] * 0.22 + rawY[i] * 0.56 + rawY[i + 1] * 0.22;
      }
      rawY.set(smoothed);
    }

    const out = new Array(n);
    for (let i = 0; i < n; i++) {
      out[i] = { x: pts2D[i].x, y: rawY[i], z: pts2D[i].z };
    }
    return out;
  }

  /**
   * Calcula los puntos 3D de un muelle/pantalán lineal (siempre nivelado sobre la lámina de agua).
   */
  function computePierPoints3D(pts2D, elevationSampler, kind) {
    const n = pts2D.length;
    const baseClearance = kind === 'breakwater' ? 1.85 : (kind === 'quay' ? 1.35 : 1.15);
    let waterSum = 0, waterCnt = 0, maxDryY = -Infinity;

    for (let i = 0; i < n; i++) {
      const p = pts2D[i];
      const wy = elevationSampler.getWaterSurfaceSceneY ? elevationSampler.getWaterSurfaceSceneY(p.x, p.z) : null;
      if (wy !== null) {
        waterSum += wy;
        waterCnt++;
      } else {
        const gy = elevationSampler.getSceneY(p.x, p.z);
        if (gy > maxDryY) maxDryY = gy;
      }
    }

    const avgWaterY = waterCnt > 0 ? (waterSum / waterCnt) : (Number.isFinite(maxDryY) ? maxDryY - 1.0 : 0);
    const deckLevel = avgWaterY + baseClearance;

    const out = new Array(n);
    for (let i = 0; i < n; i++) {
      const p = pts2D[i];
      const gy = elevationSampler.getSceneY(p.x, p.z);
      const wy = elevationSampler.getWaterSurfaceSceneY ? elevationSampler.getWaterSurfaceSceneY(p.x, p.z) : null;
      const y = wy !== null ? Math.max(deckLevel, gy + 0.35) : Math.max(deckLevel, gy + 0.18);
      out[i] = { x: p.x, y: y, z: p.z };
    }
    return out;
  }

  /**
   * Construye una viga / tablero 3D extruido cerrado (cara superior, inferior, 2 laterales y tapas)
   * con normales CCW salientes verificadas.
   */
  function buildExtrudedRibbon3D(pts3D, width, thickness, lateralOffset, uRepeatMeters) {
    if (!pts3D || pts3D.length < 2) return null;
    const n = pts3D.length;
    const halfW = width * 0.5;
    const off = lateralOffset || 0;
    const uScale = 1.0 / (uRepeatMeters || 4.0);

    const Ltop = new Array(n);
    const Rtop = new Array(n);
    const Lbot = new Array(n);
    const Rbot = new Array(n);
    const cumDist = new Float32Array(n);

    for (let i = 0; i < n; i++) {
      if (i > 0) {
        cumDist[i] = cumDist[i - 1] + Math.hypot(pts3D[i].x - pts3D[i - 1].x, pts3D[i].z - pts3D[i - 1].z);
      }
      const prev = pts3D[Math.max(0, i - 1)];
      const next = pts3D[Math.min(n - 1, i + 1)];
      let dx = next.x - prev.x;
      let dz = next.z - prev.z;
      const len = Math.hypot(dx, dz) || 1;
      dx /= len;
      dz /= len;

      // En Three.js (+Y arriba): forward=(dx,0,dz) => right=(-dz,0,dx), left=(dz,0,-dx)
      const rightX = -dz;
      const rightZ = dx;

      const cx = pts3D[i].x + rightX * off;
      const cz = pts3D[i].z + rightZ * off;
      const yTop = pts3D[i].y;
      const yBot = yTop - thickness;

      Ltop[i] = [cx - rightX * halfW, yTop, cz - rightZ * halfW];
      Rtop[i] = [cx + rightX * halfW, yTop, cz + rightZ * halfW];
      Lbot[i] = [cx - rightX * halfW, yBot, cz - rightZ * halfW];
      Rbot[i] = [cx + rightX * halfW, yBot, cz + rightZ * halfW];
    }

    const pos = [];
    const uvs = [];
    const idx = [];
    let vOff = 0;

    function pushQuad(a, b, c, d, ua, va, ub, vb, uc, vc, ud, vd) {
      pos.push(
        a[0], a[1], a[2],
        b[0], b[1], b[2],
        c[0], c[1], c[2],
        d[0], d[1], d[2]
      );
      uvs.push(ua, va, ub, vb, uc, vc, ud, vd);
      idx.push(vOff, vOff + 1, vOff + 2, vOff, vOff + 2, vOff + 3);
      vOff += 4;
    }

    const wUv = width * uScale;
    const tUv = thickness * uScale;

    for (let i = 0; i < n - 1; i++) {
      const v0 = cumDist[i] * uScale;
      const v1 = cumDist[i + 1] * uScale;

      // 1. Cara superior (+Y): L_i, R_i, R_{i+1}, L_{i+1}
      pushQuad(Ltop[i], Rtop[i], Rtop[i + 1], Ltop[i + 1], 0, v0, wUv, v0, wUv, v1, 0, v1);

      // 2. Cara inferior (-Y): Lbot_i, Lbot_{i+1}, Rbot_{i+1}, Rbot_i
      pushQuad(Lbot[i], Lbot[i + 1], Rbot[i + 1], Rbot[i], 0, v0, 0, v1, wUv, v1, wUv, v0);

      // 3. Lateral izquierdo (outward Left): Ltop_i, Ltop_{i+1}, Lbot_{i+1}, Lbot_i
      pushQuad(Ltop[i], Ltop[i + 1], Lbot[i + 1], Lbot[i], v0, tUv, v1, tUv, v1, 0, v0, 0);

      // 4. Lateral derecho (outward Right): Rtop_i, Rbot_i, Rbot_{i+1}, Rtop_{i+1}
      pushQuad(Rtop[i], Rbot[i], Rbot[i + 1], Rtop[i + 1], v0, tUv, v0, 0, v1, 0, v1, tUv);
    }

    // 5. Tapas de extremos (inicio y fin)
    pushQuad(Ltop[0], Lbot[0], Rbot[0], Rtop[0], 0, tUv, 0, 0, wUv, 0, wUv, tUv);
    const e = n - 1;
    pushQuad(Ltop[e], Rtop[e], Rbot[e], Lbot[e], 0, tUv, wUv, tUv, wUv, 0, 0, 0);

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }

  /**
   * Triangula la explanada superior de un muelle/dique poligonal y genera su muro vertical hasta el fondo marino.
   */
  function buildPolygonQuayGeometries(outerRing, holes, topY, bottomY) {
    const contour = outerRing.map(function (p) { return new THREE.Vector2(p.x, p.z); });
    const holeVecs = (holes || []).map(function (h) {
      return h.map(function (p) { return new THREE.Vector2(p.x, p.z); });
    });

    let faces = null;
    try {
      faces = THREE.ShapeUtils.triangulateShape(contour, holeVecs);
    } catch (e) {
      faces = null;
    }

    let topGeo = null;
    if (faces && faces.length > 0) {
      const allPts = outerRing.slice();
      for (let h = 0; h < (holes || []).length; h++) {
        for (let k = 0; k < holes[h].length; k++) allPts.push(holes[h][k]);
      }

      const positions = new Float32Array(allPts.length * 3);
      const normals = new Float32Array(allPts.length * 3);
      const uvs = new Float32Array(allPts.length * 2);
      for (let i = 0; i < allPts.length; i++) {
        positions[i * 3] = allPts[i].x;
        positions[i * 3 + 1] = topY;
        positions[i * 3 + 2] = allPts[i].z;
        normals[i * 3] = 0;
        normals[i * 3 + 1] = 1;
        normals[i * 3 + 2] = 0;
        uvs[i * 2] = allPts[i].x * 0.2;
        uvs[i * 2 + 1] = allPts[i].z * 0.2;
      }

      const indices = [];
      for (let i = 0; i < faces.length; i++) {
        const a = faces[i][0], b = faces[i][1], c = faces[i][2];
        const pa = allPts[a], pb = allPts[b], pc = allPts[c];
        const crossY = (pb.z - pa.z) * (pc.x - pa.x) - (pb.x - pa.x) * (pc.z - pa.z);
        if (crossY >= 0) indices.push(a, b, c);
        else indices.push(a, c, b);
      }

      topGeo = new THREE.BufferGeometry();
      topGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      topGeo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
      topGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      topGeo.setIndex(indices);
    }

    // Muro vertical perimetral (seawall) con UVs en metros reales
    const ring = GW.Geo.ensureWinding(outerRing, true);
    const wallPos = [], wallNorm = [], wallUvs = [], wallIdx = [];
    let vOff = 0;
    let distAcc = 0;

    for (let i = 0; i < ring.length; i++) {
      const p0 = ring[i];
      const p1 = ring[(i + 1) % ring.length];
      const dx = p1.x - p0.x;
      const dz = p1.z - p0.z;
      const len = Math.hypot(dx, dz);
      if (len < 0.25) continue;
      const nx = dz / len;
      const nz = -dx / len;
      const u0 = distAcc * 0.16;
      distAcc += len;
      const u1 = distAcc * 0.16;

      wallPos.push(
        p0.x, bottomY, p0.z,
        p0.x, topY, p0.z,
        p1.x, topY, p1.z,
        p1.x, bottomY, p1.z
      );
      for (let k = 0; k < 4; k++) wallNorm.push(nx, 0, nz);
      wallUvs.push(u0, 0, u0, 1, u1, 1, u1, 0);
      wallIdx.push(vOff, vOff + 1, vOff + 2, vOff, vOff + 2, vOff + 3);
      vOff += 4;
    }

    let wallGeo = null;
    if (vOff > 0) {
      wallGeo = new THREE.BufferGeometry();
      wallGeo.setAttribute('position', new THREE.Float32BufferAttribute(wallPos, 3));
      wallGeo.setAttribute('normal', new THREE.Float32BufferAttribute(wallNorm, 3));
      wallGeo.setAttribute('uv', new THREE.Float32BufferAttribute(wallUvs, 2));
      wallGeo.setIndex(wallIdx);
    }

    return { topGeo: topGeo, wallGeo: wallGeo };
  }

  /**
   * Extrae los tramos de calles que corresponden a puentes (explícitos OSM bridge=yes o cruces sobre agua).
   */
  function extractBridgeSpans(streets, hydrology) {
    const spans = [];
    if (!streets || streets.length === 0) return spans;
    const isWaterFn = (hydrology && hydrology.isWaterXZ) ? hydrology.isWaterXZ : null;

    for (let s = 0; s < streets.length; s++) {
      const st = streets[s];
      if (st.tunnel) continue;
      const dense = subdividePolyline2D(st.points, 4.5);
      if (dense.length < 2) continue;

      if (st.bridge) {
        spans.push({
          points2D: dense,
          width: Math.max(2.4, st.width || 5.5),
          isPed: PED_HIGHWAYS.has(st.highway),
          isExplicit: true,
          name: st.name || ''
        });
        continue;
      }

      if (!isWaterFn) continue;

      // Buscar subtramos continuos donde la calle cruza agua (ampliando 2 nodos en cada estribo seco)
      let inSpan = false;
      let spanStart = 0;
      for (let i = 0; i < dense.length; i++) {
        const wet = isWaterFn(dense[i].x, dense[i].z);
        if (wet && !inSpan) {
          inSpan = true;
          spanStart = Math.max(0, i - 2);
        } else if (!wet && inSpan) {
          // Comprobar si vuelve a entrar en agua enseguida (pequeño islote o píxel seco)
          const lookAheadWet = (i + 1 < dense.length && isWaterFn(dense[i + 1].x, dense[i + 1].z));
          if (!lookAheadWet) {
            const spanEnd = Math.min(dense.length - 1, i + 1);
            if (spanEnd - spanStart >= 2) {
              spans.push({
                points2D: dense.slice(spanStart, spanEnd + 1),
                width: Math.max(2.4, st.width || 5.5),
                isPed: PED_HIGHWAYS.has(st.highway),
                isExplicit: false,
                name: st.name || ''
              });
            }
            inSpan = false;
          }
        }
      }
      if (inSpan && dense.length - 1 - spanStart >= 2) {
        spans.push({
          points2D: dense.slice(spanStart),
          width: Math.max(2.4, st.width || 5.5),
          isPed: PED_HIGHWAYS.has(st.highway),
          isExplicit: false,
          name: st.name || ''
        });
      }
    }

    return spans;
  }

  /**
   * Construye toda la geometría 3D de puentes, pasarelas, muelles y pantalanes del sector.
   */
  function buildBridgesAndPiers(streets, hydrology, elevationSampler) {
    const group = new THREE.Group();
    group.name = 'BridgesAndPiersGroup';

    const mats = getSharedMaterials();
    const bridgeSpans = extractBridgeSpans(streets, hydrology);
    const linearPiers = (hydrology && hydrology.piers) ? hydrology.piers : [];
    const polyPiers = (hydrology && hydrology.pierPolygons) ? hydrology.pierPolygons : [];

    // Estructuras para colisiones transitables (getDeckY) y refresco de relieve
    let deckSegments = [];  // [{ ax, az, ay, bx, bz, by, halfW }]
    let deckPolygons = [];  // [{ outer, holes, bbox, y }]

    function clearGroupMeshes() {
      while (group.children.length > 0) {
        const ch = group.children[0];
        group.remove(ch);
        ch.traverse(function (obj) {
          if (obj.geometry && (!obj.geometry.userData || !obj.geometry.userData.shared)) {
            obj.geometry.dispose();
          }
        });
      }
    }

    function rebuildAll(sampler) {
      clearGroupMeshes();
      deckSegments = [];
      deckPolygons = [];

      const pillarInstances = [];    // { x, yTop, height, radius, isWood }
      const capBeamInstances = [];   // { x, y, z, yaw, width, height, depth }
      const postInstances = [];      // { x, yBase, height, isWood }
      const bollardInstances = [];   // { x, yBase }
      const fenderInstances = [];    // { x, yMid, z, yaw, height }

      // =======================================================================
      // 1. PUENTES Y PASARELAS SOBRE RÍOS / CANALES
      // =======================================================================
      for (let bIdx = 0; bIdx < bridgeSpans.length; bIdx++) {
        const sp = bridgeSpans[bIdx];
        const pts3D = computeBridgePoints3D(sp.points2D, sampler, sp.isExplicit, sp.isPed);
        if (pts3D.length < 2) continue;

        const deckW = sp.width + (sp.isPed ? 0.5 : 1.3); // espacio para bordillos y barandillas
        const deckThick = sp.isPed ? 0.34 : 0.62;
        const deckMat = sp.isPed ? mats.bridgeConcrete : mats.bridgeConcrete;

        // Tablero estructural principal
        const deckGeo = buildExtrudedRibbon3D(pts3D, deckW, deckThick, 0, 5.0);
        if (deckGeo) {
          const deckMesh = new THREE.Mesh(deckGeo, deckMat);
          deckMesh.castShadow = true;
          deckMesh.receiveShadow = true;
          group.add(deckMesh);
        }

        // Registrar segmentos transitables (para peatones, coches, tráfico y GPS)
        for (let i = 0; i < pts3D.length - 1; i++) {
          deckSegments.push({
            ax: pts3D[i].x, az: pts3D[i].z, ay: pts3D[i].y,
            bx: pts3D[i + 1].x, bz: pts3D[i + 1].z, by: pts3D[i + 1].y,
            halfW: deckW * 0.52
          });
        }

        // Bordillos laterales (puentes rodados) + Barandillas continuas en ambos lados
        const edgeOff = deckW * 0.5 - 0.14;
        if (!sp.isPed) {
          const curbPts = pts3D.map(function (p) { return { x: p.x, y: p.y + 0.22, z: p.z }; });
          const curbL = buildExtrudedRibbon3D(curbPts, 0.34, 0.24, -edgeOff + 0.08, 4.0);
          const curbR = buildExtrudedRibbon3D(curbPts, 0.34, 0.24, edgeOff - 0.08, 4.0);
          if (curbL) group.add(new THREE.Mesh(curbL, mats.bridgeStone));
          if (curbR) group.add(new THREE.Mesh(curbR, mats.bridgeStone));
        }

        const railTopPts = pts3D.map(function (p) { return { x: p.x, y: p.y + 1.06, z: p.z }; });
        const railMidPts = pts3D.map(function (p) { return { x: p.x, y: p.y + 0.58, z: p.z }; });
        const railMat = mats.railingMetal;

        const rTopL = buildExtrudedRibbon3D(railTopPts, 0.09, 0.07, -edgeOff, 6.0);
        const rTopR = buildExtrudedRibbon3D(railTopPts, 0.09, 0.07, edgeOff, 6.0);
        const rMidL = buildExtrudedRibbon3D(railMidPts, 0.06, 0.05, -edgeOff, 6.0);
        const rMidR = buildExtrudedRibbon3D(railMidPts, 0.06, 0.05, edgeOff, 6.0);
        if (rTopL) group.add(new THREE.Mesh(rTopL, railMat));
        if (rTopR) group.add(new THREE.Mesh(rTopR, railMat));
        if (rMidL) group.add(new THREE.Mesh(rMidL, railMat));
        if (rMidR) group.add(new THREE.Mesh(rMidR, railMat));

        // Postes de barandilla cada 2.4 m + Pilares de puente cada 9.5 m (7 m en pasarelas)
        const postSpacing = 2.4;
        const pillarSpacing = sp.isPed ? 7.5 : 10.5;
        let postAccum = 0.6;
        let pillarAccum = pillarSpacing * 0.45;
        let totalLen = 0;

        for (let i = 0; i < pts3D.length - 1; i++) {
          const a = pts3D[i], b = pts3D[i + 1];
          const dx = b.x - a.x, dz = b.z - a.z;
          const segLen = Math.hypot(dx, dz);
          if (segLen < 0.2) continue;
          const rightX = -dz / segLen;
          const rightZ = dx / segLen;
          const segYaw = Math.atan2(dx, dz);

          // Postes verticales de barandilla
          let d = postAccum;
          while (d <= segLen) {
            const t = d / segLen;
            const px = a.x + dx * t;
            const pz = a.z + dz * t;
            const py = a.y + (b.y - a.y) * t;
            postInstances.push({ x: px - rightX * edgeOff, yBase: py, height: 1.05, isWood: false });
            postInstances.push({ x: px + rightX * edgeOff, yBase: py, height: 1.05, isWood: false });
            d += postSpacing;
          }
          postAccum = d - segLen;

          // Pilares estructurales sumergidos + cabezal transversal (cruzando zonas elevadas/agua)
          let dp = pillarAccum;
          while (dp <= segLen) {
            const t = dp / segLen;
            const px = a.x + dx * t;
            const pz = a.z + dz * t;
            const py = a.y + (b.y - a.y) * t;
            const bedY = sampler.getSceneY(px, pz);
            const clearBelow = py - deckThick - bedY;

            if (clearBelow > 0.35 || (hydrology && hydrology.isWaterXZ && hydrology.isWaterXZ(px, pz))) {
              const pTop = py - deckThick + 0.05;
              const pBottom = Math.min(bedY - 1.8, pTop - 5.2);
              const pH = Math.max(1.5, pTop - pBottom);
              const pRad = sp.isPed ? 0.28 : Math.min(0.68, Math.max(0.42, deckW * 0.065));

              if (deckW >= 5.2) {
                const pOff = deckW * 0.32;
                pillarInstances.push({ x: px - rightX * pOff, yTop: pTop, z: pz - rightZ * pOff, height: pH, radius: pRad, isWood: false });
                pillarInstances.push({ x: px + rightX * pOff, yTop: pTop, z: pz + rightZ * pOff, height: pH, radius: pRad, isWood: false });
                // Cabezal transversal uniendo ambos pilares bajo el tablero
                capBeamInstances.push({ x: px, y: pTop - 0.32, z: pz, yaw: segYaw, width: deckW * 0.88, height: 0.55, depth: pRad * 2.2 });
              } else {
                pillarInstances.push({ x: px, yTop: pTop, z: pz, height: pH, radius: pRad, isWood: false });
                capBeamInstances.push({ x: px, y: pTop - 0.22, z: pz, yaw: segYaw, width: deckW * 0.85, height: 0.36, depth: pRad * 2.1 });
              }
            }
            dp += pillarSpacing;
          }
          pillarAccum = dp - segLen;
          totalLen += segLen;
        }
      }

      // =======================================================================
      // 2. MUELLES Y PANTALANES LINEALES (OSM man_made=pier|jetty|groyne|breakwater)
      // =======================================================================
      for (let pIdx = 0; pIdx < linearPiers.length; pIdx++) {
        const pier = linearPiers[pIdx];
        const dense2D = subdividePolyline2D(pier.points, 4.0);
        if (dense2D.length < 2) continue;

        const pts3D = computePierPoints3D(dense2D, sampler, pier.kind);
        const w = Math.max(1.8, pier.width || 3.4);
        const isSolidWall = (pier.kind === 'breakwater' || pier.kind === 'quay' || pier.kind === 'groyne');
        const isWood = !isSolidWall && (pier.surface === 'wood' || w <= 4.5);
        const thick = isSolidWall ? 5.2 : 0.36;
        const deckMat = isSolidWall
          ? (pier.kind === 'breakwater' ? mats.riprap : mats.pierConcrete)
          : (isWood ? mats.pierWood : mats.pierConcrete);

        const deckGeo = buildExtrudedRibbon3D(pts3D, w, thick, 0, isWood ? 2.6 : 4.5);
        if (deckGeo) {
          const mesh = new THREE.Mesh(deckGeo, deckMat);
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          group.add(mesh);
        }

        // Registrar segmentos transitables (se puede pasear por los pantalanes del puerto!)
        for (let i = 0; i < pts3D.length - 1; i++) {
          deckSegments.push({
            ax: pts3D[i].x, az: pts3D[i].z, ay: pts3D[i].y,
            bx: pts3D[i + 1].x, bz: pts3D[i + 1].z, by: pts3D[i + 1].y,
            halfW: w * 0.54
          });
        }

        const edgeOff = w * 0.5 - 0.14;
        const wantsRailings = !isSolidWall && w <= 3.6;

        if (wantsRailings) {
          const rMat = isWood ? mats.railingWood : mats.railingMetal;
          const topPts = pts3D.map(function (p) { return { x: p.x, y: p.y + 0.96, z: p.z }; });
          const midPts = pts3D.map(function (p) { return { x: p.x, y: p.y + 0.50, z: p.z }; });
          const tL = buildExtrudedRibbon3D(topPts, 0.08, 0.07, -edgeOff, 4.0);
          const tR = buildExtrudedRibbon3D(topPts, 0.08, 0.07, edgeOff, 4.0);
          const mL = buildExtrudedRibbon3D(midPts, 0.06, 0.05, -edgeOff, 4.0);
          const mR = buildExtrudedRibbon3D(midPts, 0.06, 0.05, edgeOff, 4.0);
          if (tL) group.add(new THREE.Mesh(tL, rMat));
          if (tR) group.add(new THREE.Mesh(tR, rMat));
          if (mL) group.add(new THREE.Mesh(mL, rMat));
          if (mR) group.add(new THREE.Mesh(mR, rMat));
        }

        const pilingStep = 5.5;
        const postStep = 2.6;
        const bollardStep = 8.5;
        let pilAcc = 1.5, postAcc = 0.8, bolAcc = 2.5;

        for (let i = 0; i < pts3D.length - 1; i++) {
          const a = pts3D[i], b = pts3D[i + 1];
          const dx = b.x - a.x, dz = b.z - a.z;
          const segLen = Math.hypot(dx, dz);
          if (segLen < 0.2) continue;
          const rightX = -dz / segLen;
          const rightZ = dx / segLen;

          if (!isSolidWall) {
            let dp = pilAcc;
            while (dp <= segLen) {
              const t = dp / segLen;
              const px = a.x + dx * t, pz = a.z + dz * t, py = a.y + (b.y - a.y) * t;
              const pTop = py - thick + 0.06;
              const pH = 5.2;
              const pOff = Math.max(0.45, w * 0.42);
              const pRad = isWood ? 0.20 : 0.28;
              pillarInstances.push({ x: px - rightX * pOff, yTop: pTop, z: pz - rightZ * pOff, height: pH, radius: pRad, isWood: isWood });
              pillarInstances.push({ x: px + rightX * pOff, yTop: pTop, z: pz + rightZ * pOff, height: pH, radius: pRad, isWood: isWood });
              dp += pilingStep;
            }
            pilAcc = dp - segLen;
          }

          if (wantsRailings) {
            let d = postAcc;
            while (d <= segLen) {
              const t = d / segLen;
              const px = a.x + dx * t, pz = a.z + dz * t, py = a.y + (b.y - a.y) * t;
              postInstances.push({ x: px - rightX * edgeOff, yBase: py, height: 0.96, isWood: isWood });
              postInstances.push({ x: px + rightX * edgeOff, yBase: py, height: 0.96, isWood: isWood });
              d += postStep;
            }
            postAcc = d - segLen;
          } else if (pier.kind !== 'breakwater' && pier.kind !== 'groyne') {
            // Bolardos de amarre (norays) en pantalanes/muelles amplios
            let db = bolAcc;
            while (db <= segLen) {
              const t = db / segLen;
              const px = a.x + dx * t, pz = a.z + dz * t, py = a.y + (b.y - a.y) * t;
              const bOff = w * 0.5 - 0.35;
              bollardInstances.push({ x: px - rightX * bOff, yBase: py, z: pz - rightZ * bOff });
              bollardInstances.push({ x: px + rightX * bOff, yBase: py, z: pz + rightZ * bOff });
              db += bollardStep;
            }
            bolAcc = db - segLen;
          }
        }
      }

      // =======================================================================
      // 3. MUELLES, EXPLANADAS PORTUARIAS Y DIQUES POLIGONALES
      // =======================================================================
      for (let i = 0; i < polyPiers.length; i++) {
        const pp = polyPiers[i];
        const ring = pp.outer;
        if (!ring || ring.length < 3) continue;

        let maxY = -Infinity;
        let waterRefSum = 0, waterRefCnt = 0;
        for (let k = 0; k < ring.length; k++) {
          const wy = sampler.getWaterSurfaceSceneY ? sampler.getWaterSurfaceSceneY(ring[k].x, ring[k].z) : null;
          if (wy !== null) {
            waterRefSum += wy;
            waterRefCnt++;
          } else {
            const gy = sampler.getSceneY(ring[k].x, ring[k].z);
            if (gy > maxY) maxY = gy;
          }
        }
        const waterBase = waterRefCnt > 0 ? (waterRefSum / waterRefCnt) : (Number.isFinite(maxY) ? maxY - 1.2 : 0);
        const clearance = pp.kind === 'breakwater' ? 1.85 : 1.35;
        const topY = Math.max(waterBase + clearance, Number.isFinite(maxY) ? Math.min(maxY + 0.25, waterBase + 2.4) : (waterBase + clearance));
        const botY = waterBase - 4.4;

        const qGeos = buildPolygonQuayGeometries(ring, pp.holes, topY, botY);
        const topMat = pp.surface === 'wood'
          ? mats.pierWood
          : (pp.kind === 'breakwater' ? mats.riprap : mats.pierConcrete);
        const wallMat = pp.kind === 'breakwater' ? mats.riprap : mats.seawall;

        if (qGeos.topGeo) {
          const topMesh = new THREE.Mesh(qGeos.topGeo, topMat);
          topMesh.receiveShadow = true;
          group.add(topMesh);
        }
        if (qGeos.wallGeo) {
          const wallMesh = new THREE.Mesh(qGeos.wallGeo, wallMat);
          wallMesh.castShadow = true;
          wallMesh.receiveShadow = true;
          group.add(wallMesh);
        }

        deckPolygons.push({ outer: ring, holes: pp.holes || [], bbox: pp.bbox, y: topY });

        // Colocar norays y defensas en los bordes del muelle que dan al agua
        if (pp.kind !== 'breakwater' && hydrology && hydrology.isWaterXZ) {
          const cleanRing = GW.Geo.ensureWinding(ring, true);
          for (let e = 0; e < cleanRing.length; e++) {
            const a = cleanRing[e];
            const b = cleanRing[(e + 1) % cleanRing.length];
            const dx = b.x - a.x, dz = b.z - a.z;
            const len = Math.hypot(dx, dz);
            if (len < 3.5) continue;
            const outNx = dz / len;
            const outNz = -dx / len;
            const midX = (a.x + b.x) * 0.5;
            const midZ = (a.z + b.z) * 0.5;
            // Comprobar si fuera del borde hay agua
            if (!hydrology.isWaterXZ(midX + outNx * 2.2, midZ + outNz * 2.2)) continue;

            const yaw = Math.atan2(outNx, outNz);
            const steps = Math.max(1, Math.floor(len / 9.5));
            for (let s = 0; s < steps; s++) {
              const t = (s + 0.5) / steps;
              const ex = a.x + dx * t;
              const ez = a.z + dz * t;
              bollardInstances.push({ x: ex - outNx * 0.45, yBase: topY, z: ez - outNz * 0.45 });
              fenderInstances.push({ x: ex + outNx * 0.10, yMid: topY - 0.65, z: ez + outNz * 0.10, yaw: yaw, height: 1.05 });
            }
          }
        }
      }

      // =======================================================================
      // 4. INSTANCIADO GPU DE PILARES, CABEZALES, POSTES, NORAYS Y DEFENSAS
      // =======================================================================
      const dummy = new THREE.Object3D();

      // 4a. Pilares de hormigón y pilotes de madera
      const concPillars = pillarInstances.filter(function (p) { return !p.isWood; });
      const woodPillars = pillarInstances.filter(function (p) { return p.isWood; });

      if (concPillars.length > 0) {
        const cylGeo = new THREE.CylinderGeometry(1, 1.08, 1, 10);
        cylGeo.translate(0, -0.5, 0);
        const mesh = new THREE.InstancedMesh(cylGeo, mats.pillarConcrete, concPillars.length);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        for (let i = 0; i < concPillars.length; i++) {
          const p = concPillars[i];
          dummy.position.set(p.x, p.yTop, p.z);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(p.radius, p.height, p.radius);
          dummy.updateMatrix();
          mesh.setMatrixAt(i, dummy.matrix);
        }
        mesh.instanceMatrix.needsUpdate = true;
        group.add(mesh);
      }

      if (woodPillars.length > 0) {
        const cylGeo = new THREE.CylinderGeometry(1, 1.05, 1, 8);
        cylGeo.translate(0, -0.5, 0);
        const mesh = new THREE.InstancedMesh(cylGeo, mats.pilingWood, woodPillars.length);
        mesh.castShadow = true;
        for (let i = 0; i < woodPillars.length; i++) {
          const p = woodPillars[i];
          dummy.position.set(p.x, p.yTop, p.z);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(p.radius, p.height, p.radius);
          dummy.updateMatrix();
          mesh.setMatrixAt(i, dummy.matrix);
        }
        mesh.instanceMatrix.needsUpdate = true;
        group.add(mesh);
      }

      // 4b. Cabezales transversales de puentes
      if (capBeamInstances.length > 0) {
        const boxGeo = new THREE.BoxGeometry(1, 1, 1);
        const mesh = new THREE.InstancedMesh(boxGeo, mats.bridgeStone, capBeamInstances.length);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        for (let i = 0; i < capBeamInstances.length; i++) {
          const c = capBeamInstances[i];
          dummy.position.set(c.x, c.y, c.z);
          dummy.rotation.set(0, c.yaw, 0);
          dummy.scale.set(c.width, c.height, c.depth);
          dummy.updateMatrix();
          mesh.setMatrixAt(i, dummy.matrix);
        }
        mesh.instanceMatrix.needsUpdate = true;
        group.add(mesh);
      }

      // 4c. Postes verticales de barandillas (metal y madera)
      const metalPosts = postInstances.filter(function (p) { return !p.isWood; });
      const woodPosts = postInstances.filter(function (p) { return p.isWood; });

      function addPostsInstanced(list, mat, thickness) {
        if (list.length === 0) return;
        const geo = new THREE.BoxGeometry(thickness, 1, thickness);
        geo.translate(0, 0.5, 0);
        const mesh = new THREE.InstancedMesh(geo, mat, list.length);
        for (let i = 0; i < list.length; i++) {
          const p = list[i];
          dummy.position.set(p.x, p.yBase, p.z);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(1, p.height, 1);
          dummy.updateMatrix();
          mesh.setMatrixAt(i, dummy.matrix);
        }
        mesh.instanceMatrix.needsUpdate = true;
        group.add(mesh);
      }
      addPostsInstanced(metalPosts, mats.railingMetal, 0.07);
      addPostsInstanced(woodPosts, mats.railingWood, 0.09);

      // 4d. Bolardos de amarre portuarios (norays: cuerpo hierro + cabeza amarilla)
      if (bollardInstances.length > 0) {
        const bodyGeo = new THREE.CylinderGeometry(0.13, 0.19, 0.44, 8);
        bodyGeo.translate(0, 0.22, 0);
        const capGeo = new THREE.CylinderGeometry(0.19, 0.14, 0.12, 8);
        capGeo.translate(0, 0.46, 0);

        const bodyMesh = new THREE.InstancedMesh(bodyGeo, mats.bollardIron, bollardInstances.length);
        const capMesh = new THREE.InstancedMesh(capGeo, mats.bollardCap, bollardInstances.length);
        bodyMesh.castShadow = true;

        for (let i = 0; i < bollardInstances.length; i++) {
          const bl = bollardInstances[i];
          dummy.position.set(bl.x, bl.yBase, bl.z);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          bodyMesh.setMatrixAt(i, dummy.matrix);
          capMesh.setMatrixAt(i, dummy.matrix);
        }
        bodyMesh.instanceMatrix.needsUpdate = true;
        capMesh.instanceMatrix.needsUpdate = true;
        group.add(bodyMesh, capMesh);
      }

      // 4e. Defensas de goma negra en cantiles de muelles
      if (fenderInstances.length > 0) {
        const fenGeo = new THREE.BoxGeometry(0.28, 1.0, 0.18);
        const fenMesh = new THREE.InstancedMesh(fenGeo, mats.fenderRubber, fenderInstances.length);
        for (let i = 0; i < fenderInstances.length; i++) {
          const f = fenderInstances[i];
          dummy.position.set(f.x, f.yMid, f.z);
          dummy.rotation.set(0, f.yaw, 0);
          dummy.scale.set(1, f.height, 1);
          dummy.updateMatrix();
          fenMesh.setMatrixAt(i, dummy.matrix);
        }
        fenMesh.instanceMatrix.needsUpdate = true;
        group.add(fenMesh);
      }
    }

    if (bridgeSpans.length > 0 || linearPiers.length > 0 || polyPiers.length > 0) {
      rebuildAll(elevationSampler);
    }

    /**
     * Devuelve la altura Y del tablero de puente o muelle en (x, z), o null si no hay estructura allí.
     */
    function getDeckY(x, z) {
      let bestY = null;

      for (let i = 0; i < deckSegments.length; i++) {
        const s = deckSegments[i];
        const hw = s.halfW;
        if (x < Math.min(s.ax, s.bx) - hw || x > Math.max(s.ax, s.bx) + hw) continue;
        if (z < Math.min(s.az, s.bz) - hw || z > Math.max(s.az, s.bz) + hw) continue;
        const res = distSqPointToSeg2D(x, z, s.ax, s.az, s.bx, s.bz);
        if (res.distSq <= hw * hw) {
          const y = s.ay + (s.by - s.ay) * res.t;
          if (bestY === null || y > bestY) bestY = y;
        }
      }

      for (let i = 0; i < deckPolygons.length; i++) {
        const p = deckPolygons[i];
        const bb = p.bbox;
        if (x < bb.minX || x > bb.maxX || z < bb.minZ || z > bb.maxZ) continue;
        if (GW.Geo.pointInPolygonXZ(x, z, p.outer)) {
          let inHole = false;
          for (let h = 0; h < p.holes.length; h++) {
            if (GW.Geo.pointInPolygonXZ(x, z, p.holes[h])) { inHole = true; break; }
          }
          if (!inHole && (bestY === null || p.y > bestY)) bestY = p.y;
        }
      }

      return bestY;
    }

    return {
      group: group,
      bridgeCount: bridgeSpans.length,
      pierCount: linearPiers.length + polyPiers.length,
      getDeckY: getDeckY,
      updateRelief: function (newSampler) {
        if (bridgeSpans.length > 0 || linearPiers.length > 0 || polyPiers.length > 0) {
          rebuildAll(newSampler);
        }
      }
    };
  }

  GW.Builders = GW.Builders || {};
  GW.Builders.BridgePier = {
    buildBridgesAndPiers: buildBridgesAndPiers,
    buildExtrudedRibbon3D: buildExtrudedRibbon3D
  };
})(window.GeoWorld = window.GeoWorld || {});
