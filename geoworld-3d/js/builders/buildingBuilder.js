// CONSTRUCTOR GEOMÉTRICO ROBUSTO DE EDIFICIOS 3D
// - Coordenadas directas ENU sin ExtrudeGeometry (nunca espejados ni invertidos).
// - Zócalo/cimentación independiente bajo rasante: puertas y fotos proyectadas quedan exactas a ras de calle.
// - Patios interiores reales (holes), paredes individuales [0..1] sin espejado horizontal y tejados PNOA.
(function (GW) {
  'use strict';

  const FACADE_PALETTES = [
    { wall: '#e8dcc8', ground: '#c7b8a1', trim: '#b89f82', window: '#2d3f54', shutter: '#556b52' },
    { wall: '#dfd3c3', ground: '#b6a898', trim: '#9c8c7a', window: '#283645', shutter: '#7a5143' },
    { wall: '#ece4d7', ground: '#c4bfb6', trim: '#a69d91', window: '#2f4558', shutter: '#4f5d6b' },
    { wall: '#e6c9a8', ground: '#be9e7c', trim: '#a87d56', window: '#2a3747', shutter: '#5d6c4e' },
    { wall: '#d9dde0', ground: '#a9b0b8', trim: '#87919c', window: '#25384a', shutter: '#475569' }
  ];

  const textureCache = new Map();

  function buildBuildingsGroup(buildings, projection, elevationSampler, pnoaTexture) {
    const group = new THREE.Group();
    group.name = 'BuildingsGroup';

    const buildingRecords = [];
    const wallCatalog = [];

    const pnoaRoofMaterial = new THREE.MeshStandardMaterial({
      map: pnoaTexture,
      roughness: 0.9,
      metalness: 0.02
    });

    const solidRoofMaterial = new THREE.MeshStandardMaterial({
      color: 0xa66146,
      roughness: 0.88,
      metalness: 0.04
    });

    const foundationMaterial = new THREE.MeshStandardMaterial({
      color: 0x7b7872,
      roughness: 0.95,
      metalness: 0.02
    });

    const parapetMaterial = new THREE.MeshStandardMaterial({
      color: 0xcbc2b4,
      roughness: 0.85,
      metalness: 0.05
    });

    const courtyardWallMaterial = new THREE.MeshStandardMaterial({
      color: 0xd6cfc4,
      roughness: 0.92,
      metalness: 0.02
    });

    for (let bIdx = 0; bIdx < buildings.length; bIdx++) {
      const bld = buildings[bIdx];
      const bGroup = new THREE.Group();
      bGroup.name = 'Building_' + bld.id;

      let minGroundY = Infinity;
      let sumGroundY = 0;
      for (let k = 0; k < bld.outerRing.length; k++) {
        const y = elevationSampler.getSceneY(bld.outerRing[k].x, bld.outerRing[k].z);
        if (y < minGroundY) minGroundY = y;
        sumGroundY += y;
      }
      const avgGroundY = sumGroundY / bld.outerRing.length;
      const foundationBottomY = minGroundY - GW.CONFIG.FOUNDATION_DEPTH;
      const facadeBottomY = avgGroundY; // Fachada nace exactamente en rasante (puertas y fotos sin enterrar)
      const roofY = avgGroundY + bld.heightMeters;
      const visibleHeight = Math.max(2.5, roofY - facadeBottomY);

      const palette = FACADE_PALETTES[hashString(bld.id) % FACADE_PALETTES.length];
      const wallsForBuilding = [];

      // 1. Zócalo/cimentación perimetral separado (tapa huecos en cuestas sin deformar fachadas)
      const skirtGeo = buildBandGeometry(bld.outerRing, foundationBottomY, facadeBottomY + 0.05);
      if (skirtGeo) {
        const skirtMesh = new THREE.Mesh(skirtGeo, foundationMaterial);
        skirtMesh.castShadow = true;
        skirtMesh.receiveShadow = true;
        skirtMesh.userData = { buildingId: bld.id };
        bGroup.add(skirtMesh);
      }

      // 2. Paredes exteriores individuales (v=0 en rasante de calle, v=1 en cornisa)
      const ring = bld.outerRing;
      for (let i = 0; i < ring.length; i++) {
        const p0 = ring[i];
        const p1 = ring[(i + 1) % ring.length];
        const dx = p1.x - p0.x;
        const dz = p1.z - p0.z;
        const wallLen = Math.hypot(dx, dz);
        if (wallLen < 0.25) continue;

        const nx = dz / wallLen;
        const nz = -dx / wallLen;

        const wallGeo = new THREE.BufferGeometry();
        const positions = new Float32Array([
          p0.x, facadeBottomY, p0.z,
          p0.x, roofY, p0.z,
          p1.x, roofY, p1.z,
          p1.x, facadeBottomY, p1.z
        ]);
        const normals = new Float32Array([
          nx, 0, nz,
          nx, 0, nz,
          nx, 0, nz,
          nx, 0, nz
        ]);
        // u=0 a la izquierda vista desde la calle (p1), u=1 a la derecha (p0) -> fotos sin espejado
        const uvs = new Float32Array([
          1, 0,
          1, 1,
          0, 1,
          0, 0
        ]);
        wallGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        wallGeo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
        wallGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
        wallGeo.setIndex([0, 1, 2, 0, 2, 3]);

        const proceduralTex = getProceduralFacadeTexture(bld.floors, wallLen, palette);
        const wallMat = new THREE.MeshStandardMaterial({
          map: proceduralTex,
          roughness: 0.86,
          metalness: 0.04
        });

        const wallMesh = new THREE.Mesh(wallGeo, wallMat);
        wallMesh.castShadow = true;
        wallMesh.receiveShadow = true;

        const wallUid = bld.id + '_w' + i;
        const wallEntry = {
          wallUid: wallUid,
          wallIndex: i,
          buildingId: bld.id,
          building: bld,
          p0: p0,
          p1: p1,
          midpoint: { x: (p0.x + p1.x) * 0.5, y: facadeBottomY + visibleHeight * 0.5, z: (p0.z + p1.z) * 0.5 },
          length: wallLen,
          height: visibleHeight,
          baseY: facadeBottomY,
          roofY: roofY,
          normal: { x: nx, z: nz },
          azimuthDeg: GW.Geo.dirXZToAzimuth(nx, nz),
          mesh: wallMesh,
          defaultMaterial: wallMat,
          hasProjectedPhoto: false
        };

        wallMesh.userData = { buildingId: bld.id, wallUid: wallUid };
        bGroup.add(wallMesh);
        wallsForBuilding.push(wallEntry);
        wallCatalog.push(wallEntry);
      }

      // 3. Paredes interiores de patios de luces
      if (bld.holes && bld.holes.length > 0) {
        const holeGeo = buildCourtyardWallsGeometry(bld.holes, foundationBottomY, roofY);
        if (holeGeo) {
          const holeMesh = new THREE.Mesh(holeGeo, courtyardWallMaterial);
          holeMesh.castShadow = true;
          holeMesh.receiveShadow = true;
          holeMesh.userData = { buildingId: bld.id };
          bGroup.add(holeMesh);
        }
      }

      // 4. Tejado con triangulación robusta + UVs exactas de la ortofoto IGN PNOA
      const roofGeo = buildRoofGeometry(bld.outerRing, bld.holes || [], roofY, projection);
      let roofMesh = null;
      if (roofGeo) {
        roofMesh = new THREE.Mesh(roofGeo, pnoaRoofMaterial);
        roofMesh.receiveShadow = true;
        roofMesh.castShadow = true;
        roofMesh.userData = { buildingId: bld.id, isRoof: true };
        bGroup.add(roofMesh);
      }

      // 5. Peto/cornisa perimetral
      const parapetGeo = buildBandGeometry(bld.outerRing, roofY, roofY + GW.CONFIG.PARAPET_HEIGHT);
      if (parapetGeo) {
        const parapetMesh = new THREE.Mesh(parapetGeo, parapetMaterial);
        parapetMesh.castShadow = true;
        parapetMesh.userData = { buildingId: bld.id };
        bGroup.add(parapetMesh);
      }

      group.add(bGroup);
      buildingRecords.push({
        building: bld,
        group: bGroup,
        roofMesh: roofMesh,
        walls: wallsForBuilding,
        avgGroundY: avgGroundY,
        roofY: roofY
      });
    }

    return {
      group: group,
      buildingRecords: buildingRecords,
      wallCatalog: wallCatalog,
      setPnoaRoofs: function (enabled) {
        for (let i = 0; i < buildingRecords.length; i++) {
          if (buildingRecords[i].roofMesh) {
            buildingRecords[i].roofMesh.material = enabled ? pnoaRoofMaterial : solidRoofMaterial;
          }
        }
      },
      updateRelief: function (newSampler) {
        for (let i = 0; i < buildingRecords.length; i++) {
          const rec = buildingRecords[i];
          let sumY = 0;
          const ring = rec.building.outerRing;
          for (let k = 0; k < ring.length; k++) sumY += newSampler.getSceneY(ring[k].x, ring[k].z);
          rec.group.position.y = sumY / ring.length - rec.avgGroundY;
        }
      }
    };
  }

  function buildRoofGeometry(outerRing, holes, roofY, projection) {
    const contour = outerRing.map(function (p) { return new THREE.Vector2(p.x, p.z); });
    const holeVecs = holes.map(function (h) {
      return h.map(function (p) { return new THREE.Vector2(p.x, p.z); });
    });

    let faces;
    try {
      faces = THREE.ShapeUtils.triangulateShape(contour, holeVecs);
    } catch (err) {
      console.warn('[BuildingBuilder] Error triangulando tejado:', err);
      return null;
    }
    if (!faces || faces.length === 0) return null;

    const allPts = outerRing.slice();
    for (let h = 0; h < holes.length; h++) {
      for (let k = 0; k < holes[h].length; k++) allPts.push(holes[h][k]);
    }

    const positions = new Float32Array(allPts.length * 3);
    const normals = new Float32Array(allPts.length * 3);
    const uvs = new Float32Array(allPts.length * 2);

    for (let i = 0; i < allPts.length; i++) {
      const p = allPts[i];
      positions[i * 3] = p.x;
      positions[i * 3 + 1] = roofY;
      positions[i * 3 + 2] = p.z;

      normals[i * 3] = 0;
      normals[i * 3 + 1] = 1;
      normals[i * 3 + 2] = 0;

      const uv = projection.xzToOrthoUV(p.x, p.z);
      uvs[i * 2] = uv.u;
      uvs[i * 2 + 1] = uv.v;
    }

    const indices = [];
    for (let i = 0; i < faces.length; i++) {
      const a = faces[i][0], b = faces[i][1], c = faces[i][2];
      const pa = allPts[a], pb = allPts[b], pc = allPts[c];
      const crossY = (pb.z - pa.z) * (pc.x - pa.x) - (pb.x - pa.x) * (pc.z - pa.z);
      if (crossY >= 0) indices.push(a, b, c);
      else indices.push(a, c, b);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    return geo;
  }

  function buildBandGeometry(ring, bottomY, topY) {
    const positions = [];
    const normals = [];
    const indices = [];
    let vOff = 0;

    for (let i = 0; i < ring.length; i++) {
      const p0 = ring[i];
      const p1 = ring[(i + 1) % ring.length];
      const dx = p1.x - p0.x;
      const dz = p1.z - p0.z;
      const len = Math.hypot(dx, dz);
      if (len < 0.25) continue;

      const nx = dz / len;
      const nz = -dx / len;

      positions.push(
        p0.x, bottomY, p0.z,
        p0.x, topY, p0.z,
        p1.x, topY, p1.z,
        p1.x, bottomY, p1.z
      );
      for (let k = 0; k < 4; k++) normals.push(nx, 0, nz);
      indices.push(vOff, vOff + 1, vOff + 2, vOff, vOff + 2, vOff + 3);
      vOff += 4;
    }

    if (vOff === 0) return null;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setIndex(indices);
    return geo;
  }

  function buildCourtyardWallsGeometry(holes, bottomY, topY) {
    const positions = [];
    const normals = [];
    const indices = [];
    let vOff = 0;

    for (let h = 0; h < holes.length; h++) {
      const hole = holes[h];
      for (let i = 0; i < hole.length; i++) {
        const p0 = hole[i];
        const p1 = hole[(i + 1) % hole.length];
        const dx = p1.x - p0.x;
        const dz = p1.z - p0.z;
        const len = Math.hypot(dx, dz);
        if (len < 0.2) continue;

        const nx = dz / len;
        const nz = -dx / len;

        positions.push(
          p0.x, bottomY, p0.z,
          p0.x, topY, p0.z,
          p1.x, topY, p1.z,
          p1.x, bottomY, p1.z
        );
        for (let k = 0; k < 4; k++) normals.push(nx, 0, nz);
        indices.push(vOff, vOff + 1, vOff + 2, vOff, vOff + 2, vOff + 3);
        vOff += 4;
      }
    }

    if (vOff === 0) return null;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setIndex(indices);
    return geo;
  }

  function getProceduralFacadeTexture(floors, wallLengthMeters, palette) {
    const bays = Math.max(1, Math.min(10, Math.round(wallLengthMeters / 3.0)));
    const clampedFloors = Math.max(1, Math.min(12, floors));
    const key = clampedFloors + '_' + bays + '_' + palette.wall;
    if (textureCache.has(key)) return textureCache.get(key);

    const width = Math.max(128, Math.min(512, bays * 64));
    const height = Math.max(128, Math.min(512, clampedFloors * 64));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = palette.wall;
    ctx.fillRect(0, 0, width, height);

    const floorH = height / clampedFloors;
    for (let f = 0; f < clampedFloors; f++) {
      ctx.fillStyle = 'rgba(0,0,0,0.06)';
      ctx.fillRect(0, f * floorH, width, Math.max(2, floorH * 0.06));
    }

    const groundTop = height - floorH;
    ctx.fillStyle = palette.ground;
    ctx.fillRect(0, groundTop, width, floorH);
    ctx.fillStyle = palette.trim;
    ctx.fillRect(0, groundTop - 2, width, 4);

    const bayW = width / bays;
    for (let f = 0; f < clampedFloors - 1; f++) {
      const yBase = f * floorH;
      for (let b = 0; b < bays; b++) {
        const cx = b * bayW + bayW * 0.5;
        const winW = bayW * 0.42;
        const winH = floorH * 0.56;
        const wx = cx - winW * 0.5;
        const wy = yBase + floorH * 0.22;

        ctx.fillStyle = palette.shutter;
        ctx.fillRect(wx - 3, wy - 2, winW + 6, winH + 4);

        ctx.fillStyle = palette.window;
        ctx.fillRect(wx, wy, winW, winH);

        ctx.fillStyle = 'rgba(200, 225, 255, 0.14)';
        ctx.fillRect(wx + 2, wy + 2, winW * 0.45, winH * 0.35);

        ctx.fillStyle = 'rgba(30, 35, 42, 0.65)';
        ctx.fillRect(wx - 4, wy + winH * 0.72, winW + 8, Math.max(2, floorH * 0.05));
      }
    }

    for (let b = 0; b < bays; b++) {
      const cx = b * bayW + bayW * 0.5;
      const doorW = bayW * 0.48;
      const doorH = floorH * 0.72;
      ctx.fillStyle = b === 0 ? '#3b2f2a' : '#2c3c4c';
      ctx.fillRect(cx - doorW * 0.5, height - doorH, doorW, doorH);
      ctx.strokeStyle = palette.trim;
      ctx.lineWidth = 2;
      ctx.strokeRect(cx - doorW * 0.5, height - doorH, doorW, doorH);
    }

    ctx.fillStyle = palette.trim;
    ctx.fillRect(0, 0, width, Math.max(4, height * 0.025));

    const tex = new THREE.CanvasTexture(canvas);
    tex.encoding = THREE.sRGBEncoding;
    tex.anisotropy = 4;
    textureCache.set(key, tex);
    return tex;
  }

  function hashString(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return Math.abs(h);
  }

  GW.Builders = GW.Builders || {};
  GW.Builders.Building = {
    buildBuildingsGroup: buildBuildingsGroup
  };
})(window.GeoWorld = window.GeoWorld || {});
