// Constructor de malla de relieve 3D + instanciación GPU (InstancedMesh) de vegetación
(function (GW) {
  'use strict';

  function buildTerrainMesh(projection, elevationSampler, pnoaTexture) {
    const size = projection.bounds.sizeMeters;
    const segs = GW.CONFIG.TERRAIN_SEGMENTS;

    const geo = new THREE.PlaneGeometry(size, size, segs, segs);
    geo.rotateX(-Math.PI / 2);

    applyElevationToTerrain(geo, elevationSampler);

    const mat = new THREE.MeshStandardMaterial({
      map: pnoaTexture,
      roughness: 0.96,
      metalness: 0.0
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'TerrainMesh';
    mesh.receiveShadow = true;

    return {
      mesh: mesh,
      updateRelief: function (newSampler) {
        applyElevationToTerrain(geo, newSampler);
      },
      setWireframe: function (enabled) {
        mat.wireframe = enabled;
      }
    };
  }

  function applyElevationToTerrain(geo, elevationSampler) {
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      pos.setY(i, elevationSampler.getSceneY(pos.getX(i), pos.getZ(i)));
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
  }

  function buildVegetationGroup(trees, elevationSampler) {
    const group = new THREE.Group();
    group.name = 'VegetationGroup';

    if (!trees || trees.length === 0) {
      return { group: group, updateRelief: function () {} };
    }

    const trunkGeo = new THREE.CylinderGeometry(0.18, 0.28, 1.0, 6);
    trunkGeo.translate(0, 0.5, 0);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5d432c, roughness: 0.95 });

    const crownGeo = new THREE.DodecahedronGeometry(1.0, 1);
    const crownMat = new THREE.MeshStandardMaterial({ color: 0x3f7036, roughness: 0.88 });

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, trees.length);
    const crowns = new THREE.InstancedMesh(crownGeo, crownMat, trees.length);
    trunks.castShadow = true;
    crowns.castShadow = true;
    crowns.receiveShadow = true;

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    function updateTransforms(sampler) {
      for (let i = 0; i < trees.length; i++) {
        const t = trees[i];
        const groundY = sampler.getSceneY(t.x, t.z);
        const trunkH = t.height * 0.42;

        dummy.position.set(t.x, groundY - 0.15, t.z);
        dummy.rotation.set(0, (i * 1.618) % (Math.PI * 2), 0);
        dummy.scale.set(1, trunkH, 1);
        dummy.updateMatrix();
        trunks.setMatrixAt(i, dummy.matrix);

        dummy.position.set(t.x, groundY + trunkH + t.radius * 0.6, t.z);
        dummy.scale.set(t.radius, t.radius * 1.12, t.radius);
        dummy.updateMatrix();
        crowns.setMatrixAt(i, dummy.matrix);

        color.setHSL(0.27 + ((i % 7) - 3) * 0.012, 0.36 + (i % 5) * 0.03, 0.28 + (i % 4) * 0.03);
        crowns.setColorAt(i, color);
      }
      trunks.instanceMatrix.needsUpdate = true;
      crowns.instanceMatrix.needsUpdate = true;
      if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
    }

    updateTransforms(elevationSampler);
    group.add(trunks, crowns);

    return {
      group: group,
      updateRelief: updateTransforms
    };
  }

  GW.Builders = GW.Builders || {};
  GW.Builders.Terrain = {
    buildTerrainMesh: buildTerrainMesh,
    buildVegetationGroup: buildVegetationGroup
  };
})(window.GeoWorld = window.GeoWorld || {});
