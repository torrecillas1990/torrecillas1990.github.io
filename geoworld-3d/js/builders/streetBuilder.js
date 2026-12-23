// Constructor de calles OSM con materiales PBR (asfalto/adoquín), bordillos, carteles 3D y farolas instanciadas
(function (GW) {
  'use strict';

  const MAJOR_HIGHWAYS = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary'];
  const PED_HIGHWAYS = ['pedestrian', 'footway', 'path', 'steps', 'living_street'];

  function buildStreetsGroup(streets, elevationSampler, hydrology) {
    const group = new THREE.Group();
    group.name = 'StreetsGroup';

    const labelsGroup = new THREE.Group();
    labelsGroup.name = 'StreetLabelsGroup';

    const furnitureGroup = new THREE.Group();
    furnitureGroup.name = 'StreetFurnitureGroup';

    const shared = GW.Builders.SurfacePbr.getSharedEnvironmentTextures();

    const majorRoadMat = new THREE.MeshStandardMaterial({
      map: shared.asphaltMajor.map,
      bumpMap: shared.asphaltMajor.bumpMap,
      bumpScale: 0.08,
      roughness: 0.74,
      metalness: 0.06,
      transparent: true,
      opacity: 0.76,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    });

    const minorRoadMat = new THREE.MeshStandardMaterial({
      map: shared.asphaltMinor.map,
      bumpMap: shared.asphaltMinor.bumpMap,
      bumpScale: 0.07,
      roughness: 0.80,
      metalness: 0.04,
      transparent: true,
      opacity: 0.68,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    });

    const pedMat = new THREE.MeshStandardMaterial({
      map: shared.cobble.map,
      bumpMap: shared.cobble.bumpMap,
      bumpScale: 0.06,
      roughness: 0.84,
      metalness: 0.02,
      transparent: true,
      opacity: 0.60,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    });

    const placedLabels = [];
    const streetMeshes = [];
    const lampCandidates = [];

    for (let i = 0; i < streets.length; i++) {
      const st = streets[i];
      const densePts = subdividePolyline(st.points, 7.0);
      const isPed = PED_HIGHWAYS.indexOf(st.highway) !== -1;
      const isMajor = MAJOR_HIGHWAYS.indexOf(st.highway) !== -1;

      const geo = buildRibbonGeometryWithUV(densePts, st.width, elevationSampler, isPed ? 3.5 : 8.0, Boolean(st.bridge));
      if (geo) {
        const mat = isPed ? pedMat : (isMajor ? majorRoadMat : minorRoadMat);
        const mesh = new THREE.Mesh(geo, mat);
        mesh.receiveShadow = true;
        group.add(mesh);
        streetMeshes.push({ mesh: mesh, densePts: densePts, width: st.width, tileLen: isPed ? 3.5 : 8.0, isBridge: Boolean(st.bridge) });
      }

      // Colocar candidatas de farolas cada ~28m en el borde de la acera (solo vías urbanas principales/residenciales/peatonales)
      if (st.width >= 3.6 && densePts.length >= 2) {
        collectStreetLamps(densePts, st.width, lampCandidates);
      }

      if (st.name) {
        const mid = densePts[Math.floor(densePts.length / 2)];
        const tooClose = placedLabels.some(function (l) {
          return l.name === st.name && Math.hypot(l.x - mid.x, l.z - mid.z) < 95;
        });
        if (!tooClose) {
          const sprite = createStreetLabelSprite(st.name);
          sprite.position.set(mid.x, elevationSampler.getSceneY(mid.x, mid.z) + 3.4, mid.z);
          labelsGroup.add(sprite);
          placedLabels.push({ name: st.name, x: mid.x, z: mid.z, sprite: sprite });
        }
      }
    }

    // Construir farolas urbanas instanciadas (GPU InstancedMesh)
    const lampsCtrl = buildStreetLamps(lampCandidates, elevationSampler, hydrology);
    furnitureGroup.add(lampsCtrl.group);

    group.add(labelsGroup);
    group.add(furnitureGroup);

    return {
      group: group,
      furnitureGroup: furnitureGroup,
      labels: placedLabels,
      lampColliders: lampsCtrl.colliders || [],
      setNightIntensity: function (intensity) {
        lampsCtrl.setNightIntensity(intensity);
      },
      updateRelief: function (newSampler) {
        for (let i = 0; i < streetMeshes.length; i++) {
          const item = streetMeshes[i];
          const newGeo = buildRibbonGeometryWithUV(item.densePts, item.width, newSampler, item.tileLen, item.isBridge);
          if (newGeo) {
            item.mesh.geometry.dispose();
            item.mesh.geometry = newGeo;
          }
        }
        for (let i = 0; i < placedLabels.length; i++) {
          const l = placedLabels[i];
          l.sprite.position.y = newSampler.getSceneY(l.x, l.z) + 3.4;
        }
        lampsCtrl.updateRelief(newSampler);
      },
      dispose: function () {
        majorRoadMat.dispose();
        minorRoadMat.dispose();
        pedMat.dispose();
        if (lampsCtrl.dispose) lampsCtrl.dispose();
        streetMeshes.length = 0;
        placedLabels.length = 0;
      }
    };
  }

  function collectStreetLamps(points, width, outList) {
    const spacing = 28.0;
    let accum = 12.0;
    const offset = width * 0.5 + 0.35;

    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1];
      const b = points[i];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const segLen = Math.hypot(dx, dz);
      if (segLen < 0.5) continue;

      const ux = dx / segLen;
      const uz = dz / segLen;
      const side = (outList.length % 2 === 0) ? 1 : -1;
      const px = -uz * offset * side;
      const pz = ux * offset * side;

      let d = accum;
      while (d <= segLen) {
        const t = d / segLen;
        outList.push({
          x: a.x + dx * t + px,
          z: a.z + dz * t + pz,
          // Orientar el brazo hacia el centro de la calzada
          yaw: Math.atan2(-px, -pz)
        });
        d += spacing;
      }
      accum = d - segLen;
    }
  }

  function buildStreetLamps(candidates, elevationSampler, hydrology) {
    const group = new THREE.Group();
    const maxLamps = GW.CONFIG.MAX_LAMPS || 260;

    // Espaciar farolas para no amontonarlas en cruces (mínimo 17m entre farolas)
    const lamps = [];
    const minDistSq = 17.0 * 17.0;
    for (let i = 0; i < candidates.length; i++) {
      if (lamps.length >= maxLamps) break;
      const c = candidates[i];
      if (hydrology && hydrology.isWaterXZ && hydrology.isWaterXZ(c.x, c.z)) continue;
      let tooClose = false;
      for (let j = 0; j < lamps.length; j++) {
        const dx = c.x - lamps[j].x;
        const dz = c.z - lamps[j].z;
        if (dx * dx + dz * dz < minDistSq) { tooClose = true; break; }
      }
      if (!tooClose) lamps.push(c);
    }

    if (lamps.length === 0) {
      return { group: group, colliders: [], updateRelief: function () {}, setNightIntensity: function () {} };
    }

    // Poste metálico gris oscuro (5.2m alto)
    const poleGeo = new THREE.CylinderGeometry(0.06, 0.11, 5.2, 6);
    poleGeo.translate(0, 2.6, 0);
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x262d36, roughness: 0.55, metalness: 0.65 });

    // Brazo superior inclinado hacia la calzada
    const armGeo = new THREE.BoxGeometry(0.09, 0.09, 1.05);
    armGeo.translate(0, 5.12, 0.45);

    // Luminaria (cristal cálido)
    const bulbGeo = new THREE.SphereGeometry(0.18, 8, 6);
    bulbGeo.translate(0, 4.98, 0.90);
    const bulbMat = new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: new THREE.Color(0xffb44c),
      emissiveIntensity: 0.25,
      roughness: 0.2
    });

    const poles = new THREE.InstancedMesh(poleGeo, poleMat, lamps.length);
    const arms = new THREE.InstancedMesh(armGeo, poleMat, lamps.length);
    const bulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, lamps.length);
    poles.castShadow = true;

    const dummy = new THREE.Object3D();

    function updatePositions(sampler) {
      for (let i = 0; i < lamps.length; i++) {
        const l = lamps[i];
        const gy = sampler.getSceneY(l.x, l.z);
        dummy.position.set(l.x, gy - 0.1, l.z);
        dummy.rotation.set(0, l.yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        poles.setMatrixAt(i, dummy.matrix);
        arms.setMatrixAt(i, dummy.matrix);
        bulbs.setMatrixAt(i, dummy.matrix);
      }
      poles.instanceMatrix.needsUpdate = true;
      arms.instanceMatrix.needsUpdate = true;
      bulbs.instanceMatrix.needsUpdate = true;
    }

    updatePositions(elevationSampler);
    group.add(poles, arms, bulbs);

    const colliders = lamps.map(function (l) { return { x: l.x, z: l.z, radius: 0.24, kind: 'lamp' }; });

    return {
      group: group,
      colliders: colliders,
      updateRelief: updatePositions,
      setNightIntensity: function (intensity) {
        bulbMat.emissiveIntensity = 0.2 + Math.max(0, Math.min(1, intensity)) * 2.6;
      },
      dispose: function () {
        poleMat.dispose();
        bulbMat.dispose();
      }
    };
  }

  function subdividePolyline(points, maxSegLen) {
    const out = [points[0]];
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1];
      const b = points[i];
      const dist = Math.hypot(b.x - a.x, b.z - a.z);
      const steps = Math.max(1, Math.ceil(dist / maxSegLen));
      for (let s = 1; s <= steps; s++) {
        const t = s / steps;
        out.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
      }
    }
    return out;
  }

  function getRoadDeckY(x, z, elevationSampler, isBridge) {
    const deckY = elevationSampler.getDeckSceneY ? elevationSampler.getDeckSceneY(x, z) : null;
    if (deckY !== null) {
      return deckY + 0.04; // Apoya el asfalto/adoquín exactamente sobre el tablero 3D del puente
    }
    const groundY = elevationSampler.getSceneY(x, z);
    const waterY = elevationSampler.getWaterSurfaceSceneY ? elevationSampler.getWaterSurfaceSceneY(x, z) : null;
    if (waterY !== null) {
      const clearance = isBridge ? 1.75 : 0.85;
      return Math.max(groundY + 0.13, waterY + clearance);
    }
    return groundY + (isBridge ? 0.35 : 0.13);
  }

  function buildRibbonGeometryWithUV(points, width, elevationSampler, tileLengthMeters, isBridge) {
    if (points.length < 2) return null;
    const halfW = width * 0.5;
    const positions = [];
    const uvs = [];
    const indices = [];
    let distAccum = 0;

    for (let i = 0; i < points.length; i++) {
      if (i > 0) {
        distAccum += Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z);
      }
      const prev = points[Math.max(0, i - 1)];
      const next = points[Math.min(points.length - 1, i + 1)];
      let dx = next.x - prev.x;
      let dz = next.z - prev.z;
      const len = Math.hypot(dx, dz) || 1;
      dx /= len;
      dz /= len;

      const px = -dz * halfW;
      const pz = dx * halfW;

      const lx = points[i].x + px;
      const lz = points[i].z + pz;
      const rx = points[i].x - px;
      const rz = points[i].z - pz;

      const ly = getRoadDeckY(lx, lz, elevationSampler, isBridge);
      const ry = getRoadDeckY(rx, rz, elevationSampler, isBridge);

      positions.push(lx, ly, lz, rx, ry, rz);
      const v = distAccum / (tileLengthMeters || 8.0);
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

  function createStreetLabelSprite(text) {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    ctx.font = 'bold 24px system-ui, sans-serif';
    const metrics = ctx.measureText(text);
    const w = Math.min(512, Math.max(140, Math.ceil(metrics.width + 36)));
    const h = 46;
    canvas.width = w;
    canvas.height = h;

    ctx.fillStyle = 'rgba(248, 250, 252, 0.94)';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#1d4ed8';
    ctx.lineWidth = 5;
    ctx.strokeRect(3, 3, w - 6, h - 6);

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, w / 2, h / 2 + 1, w - 20);

    const tex = new THREE.CanvasTexture(canvas);
    tex.encoding = THREE.sRGBEncoding;
    const mat = new THREE.SpriteMaterial({ map: tex, depthTest: true, transparent: true });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(w / 34, h / 34, 1);
    return sprite;
  }

  GW.Builders = GW.Builders || {};
  GW.Builders.Street = {
    buildStreetsGroup: buildStreetsGroup
  };
})(window.GeoWorld = window.GeoWorld || {});
