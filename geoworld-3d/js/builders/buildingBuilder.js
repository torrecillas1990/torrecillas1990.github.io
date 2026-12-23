// CONSTRUCTOR GEOMÉTRICO PBR DE EDIFICIOS 3D — LOD0 DETALLADO + LOD1 SIMPLIFICADO (CAJA/TEJADO SIN VENTANAS)
// - LOD0 (cercano): fachadas individuales PBR con ventanas, balcones, patios, tejado PNOA y fachadas proyectadas.
// - LOD1 (lejano intermedio): caja orientada al eje real del edificio (OBB) + cubierta plana sin ventanas,
//   todo renderizado en solo 2 InstancedMesh GPU por sector (paredes mate + tejados) con cero carga de CPU/sombras.
// - Mientras un edificio LOD0 espera en la cola diferida (time-slicing), se muestra su proxy LOD1 al instante.
(function (GW) {
  'use strict';

  // Cachés globales compartidas entre todos los sectores (marcadas userData.shared = true)
  let sharedStaticMats = null;
  let sharedLod1Assets = null;

  const ZERO_MATRIX = new THREE.Matrix4().makeScale(0, 0, 0);
  const TMP_OBJ = new THREE.Object3D();

  function getSharedStaticMaterials() {
    if (sharedStaticMats) return sharedStaticMats;
    const solidRoof = new THREE.MeshStandardMaterial({ color: 0xa66146, roughness: 0.86, metalness: 0.04 });
    const foundation = new THREE.MeshStandardMaterial({ color: 0x726f69, roughness: 0.96, metalness: 0.02 });
    const parapet = new THREE.MeshStandardMaterial({ color: 0xcbc2b4, roughness: 0.84, metalness: 0.05 });
    const courtyard = new THREE.MeshStandardMaterial({ color: 0xd0c9be, roughness: 0.92, metalness: 0.02 });
    const rooftopBox = new THREE.MeshStandardMaterial({ color: 0xbdb5a8, roughness: 0.88, metalness: 0.05 });

    solidRoof.userData.shared = true;
    foundation.userData.shared = true;
    parapet.userData.shared = true;
    courtyard.userData.shared = true;
    rooftopBox.userData.shared = true;

    sharedStaticMats = {
      solidRoof: solidRoof,
      foundation: foundation,
      parapet: parapet,
      courtyard: courtyard,
      rooftopBox: rooftopBox
    };
    return sharedStaticMats;
  }

  /**
   * Geometrías y materiales ultra-ligeros compartidos para LOD1 (solo caja mate + tejado sin ventanas).
   * Usa MeshLambertMaterial (sin PBR ni reflejos PMREM ni texturas) con sutil AO vertical en vértices.
   */
  function getSharedLod1Assets() {
    if (sharedLod1Assets) return sharedLod1Assets;

    // Caja unitaria apoyada en y=0..1 con sutil oclusión ambiental en la base
    const wallGeo = new THREE.BoxGeometry(1, 1, 1);
    wallGeo.translate(0, 0.5, 0);
    const pos = wallGeo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const shade = pos.getY(i) < 0.5 ? 0.82 : 1.0;
      colors[i * 3] = shade;
      colors[i * 3 + 1] = shade;
      colors[i * 3 + 2] = shade;
    }
    wallGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    wallGeo.userData.shared = true;

    // Placa de cubierta plana apoyada en y=0..1 (se escala a 0.32m de grosor en el techo)
    const roofGeo = new THREE.BoxGeometry(1.015, 1, 1.015);
    roofGeo.translate(0, 0.5, 0);
    roofGeo.userData.shared = true;

    const wallMat = new THREE.MeshLambertMaterial({
      color: 0xffffff,
      vertexColors: true
    });
    wallMat.userData.shared = true;

    const roofMat = new THREE.MeshLambertMaterial({
      color: 0xffffff
    });
    roofMat.userData.shared = true;

    sharedLod1Assets = {
      wallGeo: wallGeo,
      roofGeo: roofGeo,
      wallMat: wallMat,
      roofMat: roofMat
    };
    return sharedLod1Assets;
  }

  function setGlobalWindowGlow(intensity) {
    if (GW.Builders.ProceduralFacades && GW.Builders.ProceduralFacades.setGlobalWindowGlow) {
      GW.Builders.ProceduralFacades.setGlobalWindowGlow(intensity);
    }
  }

  /**
   * Asigna rol arquitectónico a cada pared del edificio ('front', 'side', 'blind'):
   * - Las 1-2 paredes más largas reciben detalles principales (portal, marquesina, rosetón, balcón consistorial).
   * - Las paredes medianas reciben fachadas laterales coherentes.
   * - Aristas muy cortas en edificios complejos reciben medianera ciega.
   */
  function assignWallRoles(wallsForBuilding) {
    if (!wallsForBuilding || wallsForBuilding.length === 0) return;
    let maxLen = 0;
    for (let i = 0; i < wallsForBuilding.length; i++) {
      if (wallsForBuilding[i].length > maxLen) maxLen = wallsForBuilding[i].length;
    }
    let frontAssigned = 0;
    for (let i = 0; i < wallsForBuilding.length; i++) {
      const w = wallsForBuilding[i];
      if (w.length >= maxLen * 0.82 && frontAssigned < 2) {
        w.wallRole = 'front';
        frontAssigned++;
      } else if (wallsForBuilding.length > 4 && w.length < 2.8 && w.length < maxLen * 0.26) {
        w.wallRole = 'blind';
      } else {
        w.wallRole = 'side';
      }
    }
    if (frontAssigned === 0) wallsForBuilding[0].wallRole = 'front';
  }

  /**
   * Calcula la caja orientada (OBB) alineada al eje dominante de las fachadas del edificio.
   */
  function computeBuildingOBB(ring, areaM2) {
    let sumCos4 = 0;
    let sumSin4 = 0;
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i];
      const b = ring[(i + 1) % ring.length];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const lenSq = dx * dx + dz * dz;
      if (lenSq < 0.04) continue;
      const theta = Math.atan2(dz, dx);
      sumCos4 += Math.cos(4 * theta) * lenSq;
      sumSin4 += Math.sin(4 * theta) * lenSq;
    }

    const angle = (Math.abs(sumCos4) > 1e-6 || Math.abs(sumSin4) > 1e-6)
      ? (Math.atan2(sumSin4, sumCos4) * 0.25)
      : 0;

    const ux = Math.cos(angle);
    const uz = Math.sin(angle);
    const vx = -uz;
    const vz = ux;

    let minU = Infinity, maxU = -Infinity;
    let minV = Infinity, maxV = -Infinity;
    for (let i = 0; i < ring.length; i++) {
      const p = ring[i];
      const u = p.x * ux + p.z * uz;
      const v = p.x * vx + p.z * vz;
      if (u < minU) minU = u;
      if (u > maxU) maxU = u;
      if (v < minV) minV = v;
      if (v > maxV) maxV = v;
    }

    let wU = Math.max(1.5, maxU - minU);
    let wV = Math.max(1.5, maxV - minV);

    // En plantas muy irregulares (L/U), ajustar ligeramente la caja para que no invada calles vecinas
    const obbArea = wU * wV;
    if (areaM2 > 0 && obbArea > 1) {
      const fillRatio = areaM2 / obbArea;
      if (fillRatio < 0.62) {
        const shrink = Math.max(0.78, Math.sqrt(Math.min(1, fillRatio / 0.68)));
        wU *= shrink;
        wV *= shrink;
      }
    }

    const cu = (minU + maxU) * 0.5;
    const cv = (minV + maxV) * 0.5;
    return {
      cx: cu * ux + cv * vx,
      cz: cu * uz + cv * vz,
      wX: wU,
      wZ: wV,
      // En Three.js, rotation.y = -angle alinea +X local con (cos(angle), 0, sin(angle)) = (ux, 0, uz)
      yaw: -angle
    };
  }

  /**
   * Muestrea el color dominante del tejado desde la ortofoto IGN PNOA en el centroide del edificio.
   */
  function sampleRoofColorFromOrto(ortoData, projection, x, z) {
    const fallback = new THREE.Color(0xa66146);
    if (!ortoData || !ortoData.imageData || !projection) return fallback;
    const img = ortoData.imageData;
    const uv = projection.xzToOrthoUV(x, z);
    if (uv.u < 0 || uv.u > 1 || uv.v < 0 || uv.v > 1) return fallback;

    const px = Math.min(img.width - 1, Math.max(0, Math.floor(uv.u * img.width)));
    const py = Math.min(img.height - 1, Math.max(0, Math.floor((1 - uv.v) * img.height)));
    // Promedio 3x3 píxeles para evitar ruido de sombras o antenas puntuales
    let sr = 0, sg = 0, sb = 0, cnt = 0;
    for (let dy = -1; dy <= 1; dy++) {
      const yy = py + dy;
      if (yy < 0 || yy >= img.height) continue;
      for (let dx = -1; dx <= 1; dx++) {
        const xx = px + dx;
        if (xx < 0 || xx >= img.width) continue;
        const idx = (yy * img.width + xx) * 4;
        sr += img.data[idx];
        sg += img.data[idx + 1];
        sb += img.data[idx + 2];
        cnt++;
      }
    }
    if (cnt === 0) return fallback;
    return new THREE.Color((sr / cnt) / 255, (sg / cnt) / 255, (sb / cnt) / 255);
  }

  function buildBuildingsGroup(buildings, projection, elevationSampler, ortoData, options) {
    const opts = options || {};
    const lazyMode = Boolean(opts.lazy);
    const onBuildingBuilt = typeof opts.onBuildingBuilt === 'function' ? opts.onBuildingBuilt : null;

    const group = new THREE.Group();
    group.name = 'BuildingsGroup';

    const buildingRecords = [];
    const wallCatalog = [];
    const staticMats = getSharedStaticMaterials();
    const lod1Assets = getSharedLod1Assets();

    const pnoaTex = ortoData && ortoData.texture ? ortoData.texture : ortoData;
    const pnoaNormal = ortoData && ortoData.normalMap ? ortoData.normalMap : null;
    const pnoaRough = ortoData && ortoData.roughnessMap ? ortoData.roughnessMap : null;

    const pnoaRoofMaterial = new THREE.MeshStandardMaterial({
      map: pnoaTex,
      normalMap: pnoaNormal,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughnessMap: pnoaRough,
      roughness: 0.88,
      metalness: 0.04
    });

    let pnoaRoofsEnabled = true;
    let roofs3dEnabled = opts.roofs3dEnabled !== false;

    // -------------------------------------------------------------------------
    // InstancedMesh LOD1 para todo el sector (solo 2 draw calls para todos los edificios lejanos!)
    // -------------------------------------------------------------------------
    const bCount = buildings.length;
    let lod1WallMesh = null;
    let lod1RoofMesh = null;
    let lod1Dirty = false;
    const lod1BuildingIds = new Array(bCount);
    const lod1PnoaRoofColors = new Array(bCount);
    const solidTerracottaColor = new THREE.Color(0xa66146);

    if (bCount > 0) {
      lod1WallMesh = new THREE.InstancedMesh(lod1Assets.wallGeo, lod1Assets.wallMat, bCount);
      lod1RoofMesh = new THREE.InstancedMesh(lod1Assets.roofGeo, lod1Assets.roofMat, bCount);
      lod1WallMesh.name = 'BuildingsLOD1_Walls';
      lod1RoofMesh.name = 'BuildingsLOD1_Roofs';
      lod1WallMesh.castShadow = false;
      lod1WallMesh.receiveShadow = false;
      lod1RoofMesh.castShadow = false;
      lod1RoofMesh.receiveShadow = false;
      lod1WallMesh.frustumCulled = false;
      lod1RoofMesh.frustumCulled = false;
      lod1WallMesh.userData = { isLod1: true, buildingIds: lod1BuildingIds };
      lod1RoofMesh.userData = { isLod1: true, isRoof: true, buildingIds: lod1BuildingIds };
      group.add(lod1WallMesh, lod1RoofMesh);
    }

    function writeLod1Slot(slotIdx, rec, active) {
      if (!lod1WallMesh || !lod1RoofMesh) return;
      if (!active) {
        lod1WallMesh.setMatrixAt(slotIdx, ZERO_MATRIX);
        lod1RoofMesh.setMatrixAt(slotIdx, ZERO_MATRIX);
        lod1Dirty = true;
        return;
      }

      const obb = rec.obb;
      const baseY = rec.foundationBottomY;
      const totalH = Math.max(2.6, rec.roofY - baseY);

      TMP_OBJ.position.set(obb.cx, baseY, obb.cz);
      TMP_OBJ.rotation.set(0, obb.yaw, 0);
      TMP_OBJ.scale.set(obb.wX, totalH, obb.wZ);
      TMP_OBJ.updateMatrix();
      lod1WallMesh.setMatrixAt(slotIdx, TMP_OBJ.matrix);

      // Cubierta superior simplificada (tejado sin ventanas ni peto)
      TMP_OBJ.position.set(obb.cx, rec.roofY, obb.cz);
      TMP_OBJ.rotation.set(0, obb.yaw, 0);
      TMP_OBJ.scale.set(obb.wX, 0.32, obb.wZ);
      TMP_OBJ.updateMatrix();
      lod1RoofMesh.setMatrixAt(slotIdx, TMP_OBJ.matrix);

      lod1Dirty = true;
    }

    const wallColTmp = new THREE.Color();

    for (let bIdx = 0; bIdx < bCount; bIdx++) {
      const bld = buildings[bIdx];
      let minGroundY = Infinity;
      let sumGroundY = 0;
      let maxRadSq = 4.0;
      const ring = bld.outerRing;
      for (let k = 0; k < ring.length; k++) {
        const y = elevationSampler.getSceneY(ring[k].x, ring[k].z);
        if (y < minGroundY) minGroundY = y;
        sumGroundY += y;
        const dx = ring[k].x - bld.centroid.x;
        const dz = ring[k].z - bld.centroid.z;
        const rSq = dx * dx + dz * dz;
        if (rSq > maxRadSq) maxRadSq = rSq;
      }

      const avgGroundY = sumGroundY / ring.length;
      const foundationBottomY = minGroundY - GW.CONFIG.FOUNDATION_DEPTH;
      const facadeBottomY = avgGroundY;
      const roofY = avgGroundY + bld.heightMeters;
      const visibleHeight = Math.max(2.5, roofY - facadeBottomY);
      const radiusXZ = Math.sqrt(maxRadSq);
      const halfH = visibleHeight * 0.5;
      const sphereRadius = Math.hypot(radiusXZ, halfH) + 1.5;

      const styleInfo = GW.Builders.ProceduralFacades.classifyBuilding(bld);
      const palette = styleInfo.palette;
      bld.archType = styleInfo.type;
      bld.archLabel = styleInfo.typeLabel;
      bld.archVariant = styleInfo.variantName;

      const obb = computeBuildingOBB(ring, bld.areaM2);
      const pnoaRoofCol = sampleRoofColorFromOrto(ortoData, projection, bld.centroid.x, bld.centroid.z);

      lod1BuildingIds[bIdx] = bld.id;
      lod1PnoaRoofColors[bIdx] = pnoaRoofCol;

      if (lod1WallMesh && lod1RoofMesh) {
        wallColTmp.set(palette.wall);
        lod1WallMesh.setColorAt(bIdx, wallColTmp);
        lod1RoofMesh.setColorAt(bIdx, pnoaRoofCol);
        lod1WallMesh.setMatrixAt(bIdx, ZERO_MATRIX);
        lod1RoofMesh.setMatrixAt(bIdx, ZERO_MATRIX);
      }

      const wallsForBuilding = [];
      for (let i = 0; i < ring.length; i++) {
        const p0 = ring[i];
        const p1 = ring[(i + 1) % ring.length];
        const dx = p1.x - p0.x;
        const dz = p1.z - p0.z;
        const wallLen = Math.hypot(dx, dz);
        if (wallLen < 0.25) continue;

        const nx = dz / wallLen;
        const nz = -dx / wallLen;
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
          mesh: null,
          defaultMaterial: null,
          hasProjectedPhoto: false
        };
        wallsForBuilding.push(wallEntry);
        wallCatalog.push(wallEntry);
      }
      assignWallRoles(wallsForBuilding);

      const bGroup = new THREE.Group();
      bGroup.name = 'Building_' + bld.id;
      bGroup.visible = !lazyMode;

      const rec = {
        building: bld,
        group: bGroup,
        roofMesh: null,
        parapetMesh: null,
        roof3dGroup: null,
        roof3dHideParapet: false,
        roof3dLabel: 'Tejado',
        roof3dShadowMeshes: [],
        shadowMeshes: [],
        walls: wallsForBuilding,
        avgGroundY: avgGroundY,
        foundationBottomY: foundationBottomY,
        roofY: roofY,
        visibleHeight: visibleHeight,
        radiusXZ: radiusXZ,
        obb: obb,
        lod1Slot: bIdx,
        lodState: 0, // 0 = oculto, 1 = LOD1 caja/tejado, 2 = LOD0 detallado
        boundingSphere: new THREE.Sphere(
          new THREE.Vector3(bld.centroid.x, avgGroundY + halfH, bld.centroid.z),
          sphereRadius
        ),
        styleInfo: styleInfo,
        palette: palette,
        built: false,
        disposed: false,
        shadowsEnabled: true,
        hasCustomPhoto: false,
        ensureBuilt: null,
        setShadows: null,
        setLod: null,
        setProceduralStyle: null
      };

      for (let i = 0; i < wallsForBuilding.length; i++) {
        wallsForBuilding[i].buildingRecord = rec;
      }

      rec.ensureBuilt = function () {
        if (rec.built || rec.disposed) return false;
        materializeBuildingRecord(rec, projection, pnoaRoofsEnabled ? pnoaRoofMaterial : staticMats.solidRoof, staticMats, roofs3dEnabled);
        group.add(rec.group);
        rec.built = true;
        if (onBuildingBuilt) onBuildingBuilt(rec);
        return true;
      };

      rec.setShadows = function (enabled) {
        const want = Boolean(enabled);
        if (rec.shadowsEnabled === want) return;
        rec.shadowsEnabled = want;
        if (!rec.built) return;
        for (let m = 0; m < rec.shadowMeshes.length; m++) {
          rec.shadowMeshes[m].castShadow = want;
        }
        for (let m = 0; m < rec.roof3dShadowMeshes.length; m++) {
          rec.roof3dShadowMeshes[m].castShadow = want;
        }
      };

      /**
       * Cambia el estado de visibilidad/LOD del edificio sin crear basura en memoria:
       * 0 = Oculto | 1 = LOD1 simplificado (caja+tejado) | 2 = LOD0 detallado (ventanas PBR)
       */
      rec.setLod = function (nextLod) {
        const target = (nextLod === 2 && !rec.built) ? 1 : nextLod;
        if (rec.lodState === target) return;
        rec.lodState = target;

        if (target === 0) {
          if (rec.built) rec.group.visible = false;
          writeLod1Slot(rec.lod1Slot, rec, false);
        } else if (target === 1) {
          if (rec.built) rec.group.visible = false;
          writeLod1Slot(rec.lod1Slot, rec, true);
        } else {
          rec.group.visible = true;
          writeLod1Slot(rec.lod1Slot, rec, false);
        }
      };

      /**
       * Cambia en vivo la tipología o variante procedural del edificio (sin sobrescribir paredes con foto real).
       */
      rec.setProceduralStyle = function (typeKey, variantIdx) {
        const nextStyle = GW.Builders.ProceduralFacades.resolveStyleOverride(typeKey, variantIdx, null);
        rec.styleInfo = nextStyle;
        rec.palette = nextStyle.palette;
        rec.building.archType = nextStyle.type;
        rec.building.archLabel = nextStyle.typeLabel;
        rec.building.archVariant = nextStyle.variantName;

        // Actualizar color en LOD1
        if (lod1WallMesh) {
          wallColTmp.set(nextStyle.palette.wall);
          lod1WallMesh.setColorAt(rec.lod1Slot, wallColTmp);
          if (lod1WallMesh.instanceColor) lod1WallMesh.instanceColor.needsUpdate = true;
        }

        // Actualizar materiales de paredes construidas (soporta tanto mallas batched como individuales)
        if (rec.built) {
          for (let w = 0; w < rec.walls.length; w++) {
            const we = rec.walls[w];
            const newMat = GW.Builders.ProceduralFacades.getFacadeMaterial(
              nextStyle,
              rec.building.floors,
              we.length,
              we.wallRole || 'front'
            );
            we.defaultMaterial = newMat;
            if (!we.hasProjectedPhoto) {
              if (we.setWallMaterial) we.setWallMaterial(newMat);
              else if (we.mesh) we.mesh.material = newMat;
            }
          }
          rebuildRecordRoof3D(rec, roofs3dEnabled);
        }
        return nextStyle;
      };

      if (!lazyMode) {
        rec.ensureBuilt();
        rec.setLod(2);
      }

      buildingRecords.push(rec);
    }

    if (lod1WallMesh && lod1RoofMesh) {
      if (lod1WallMesh.instanceColor) lod1WallMesh.instanceColor.needsUpdate = true;
      if (lod1RoofMesh.instanceColor) lod1RoofMesh.instanceColor.needsUpdate = true;
      lod1WallMesh.instanceMatrix.needsUpdate = true;
      lod1RoofMesh.instanceMatrix.needsUpdate = true;
    }

    return {
      group: group,
      buildingRecords: buildingRecords,
      wallCatalog: wallCatalog,
      flushLod1Updates: function () {
        if (!lod1Dirty || !lod1WallMesh || !lod1RoofMesh) return;
        lod1WallMesh.instanceMatrix.needsUpdate = true;
        lod1RoofMesh.instanceMatrix.needsUpdate = true;
        lod1Dirty = false;
      },
      set3dRoofs: function (enabled) {
        roofs3dEnabled = Boolean(enabled);
        for (let i = 0; i < buildingRecords.length; i++) {
          const r = buildingRecords[i];
          if (r.roof3dGroup) r.roof3dGroup.visible = roofs3dEnabled;
          if (r.parapetMesh) r.parapetMesh.visible = !(roofs3dEnabled && r.roof3dHideParapet);
        }
      },
      setPnoaRoofs: function (enabled) {
        pnoaRoofsEnabled = Boolean(enabled);
        const targetMat = pnoaRoofsEnabled ? pnoaRoofMaterial : staticMats.solidRoof;
        for (let i = 0; i < buildingRecords.length; i++) {
          if (buildingRecords[i].roofMesh) {
            buildingRecords[i].roofMesh.material = targetMat;
          }
          if (lod1RoofMesh) {
            lod1RoofMesh.setColorAt(i, pnoaRoofsEnabled ? lod1PnoaRoofColors[i] : solidTerracottaColor);
          }
        }
        if (lod1RoofMesh && lod1RoofMesh.instanceColor) {
          lod1RoofMesh.instanceColor.needsUpdate = true;
        }
      },
      setWindowGlow: function (intensity) {
        setGlobalWindowGlow(intensity);
      },
      updateRelief: function (newSampler) {
        for (let i = 0; i < buildingRecords.length; i++) {
          const rec = buildingRecords[i];
          let sumY = 0;
          let minY = Infinity;
          const r = rec.building.outerRing;
          for (let k = 0; k < r.length; k++) {
            const y = newSampler.getSceneY(r[k].x, r[k].z);
            sumY += y;
            if (y < minY) minY = y;
          }
          const newAvgY = sumY / r.length;
          const newFoundationY = minY - GW.CONFIG.FOUNDATION_DEPTH;
          const newRoofY = newAvgY + rec.building.heightMeters;

          if (rec.built) {
            const deltaY = newAvgY - rec.avgGroundY;
            rec.group.position.y = deltaY;
          } else {
            rec.avgGroundY = newAvgY;
            for (let w = 0; w < rec.walls.length; w++) {
              rec.walls[w].baseY = newAvgY;
              rec.walls[w].roofY = newRoofY;
              rec.walls[w].midpoint.y = newAvgY + rec.visibleHeight * 0.5;
            }
          }

          rec.foundationBottomY = newFoundationY;
          rec.roofY = newRoofY;
          rec.boundingSphere.center.y = newAvgY + rec.visibleHeight * 0.5;

          if (rec.lodState === 1) {
            writeLod1Slot(rec.lod1Slot, rec, true);
          }
        }
        if (lod1Dirty && lod1WallMesh && lod1RoofMesh) {
          lod1WallMesh.instanceMatrix.needsUpdate = true;
          lod1RoofMesh.instanceMatrix.needsUpdate = true;
          lod1Dirty = false;
        }
      },
      dispose: function () {
        for (let i = 0; i < buildingRecords.length; i++) {
          buildingRecords[i].disposed = true;
        }
        if (pnoaRoofMaterial) {
          pnoaRoofMaterial.dispose();
        }
        buildingRecords.length = 0;
        wallCatalog.length = 0;
      }
    };
  }

  /**
   * Construye las geometrías y mallas Three.js de un único edificio detallado (LOD0) bajo demanda.
   */
  function disposeRoof3DGroup(grp) {
    if (!grp) return;
    grp.traverse(function (obj) {
      if (obj.geometry && (!obj.geometry.userData || !obj.geometry.userData.shared)) {
        obj.geometry.dispose();
      }
      if (obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (let i = 0; i < mats.length; i++) {
          if (mats[i] && (!mats[i].userData || !mats[i].userData.shared)) mats[i].dispose();
        }
      }
    });
  }

  function rebuildRecordRoof3D(rec, roofs3dEnabled) {
    if (rec.roof3dGroup) {
      rec.group.remove(rec.roof3dGroup);
      disposeRoof3DGroup(rec.roof3dGroup);
      rec.roof3dGroup = null;
      rec.roof3dShadowMeshes = [];
    }
    if (!GW.Builders.Roof || !GW.Builders.Roof.buildArchitecturalRoof3D) return;

    const r3d = GW.Builders.Roof.buildArchitecturalRoof3D(rec);
    rec.roof3dGroup = r3d.group;
    rec.roof3dHideParapet = Boolean(r3d.hideParapet);
    rec.roof3dLabel = r3d.label || 'Tejado';
    rec.roof3dShadowMeshes = r3d.shadowMeshes || [];
    rec.building.roofLabel = rec.roof3dLabel;

    rec.roof3dGroup.visible = Boolean(roofs3dEnabled);
    if (rec.parapetMesh) {
      rec.parapetMesh.visible = !(roofs3dEnabled && rec.roof3dHideParapet);
    }

    // Ampliar boundingSphere si el campanario o cúpula eleva notablemente el edificio
    if (r3d.extraHeight > 1.0) {
      const totalH = rec.visibleHeight + r3d.extraHeight;
      const halfTotal = totalH * 0.5;
      rec.boundingSphere.center.y = rec.avgGroundY + halfTotal;
      rec.boundingSphere.radius = Math.hypot(rec.radiusXZ, halfTotal) + 2.0;
    }

    rec.group.add(rec.roof3dGroup);
  }

  function materializeBuildingRecord(rec, projection, roofMaterial, staticMats, roofs3dEnabled) {
    const bld = rec.building;
    const bGroup = rec.group;
    const facadeBottomY = rec.avgGroundY;
    const foundationBottomY = rec.foundationBottomY;
    const roofY = rec.roofY;

    // 1. Zócalo/cimentación
    const skirtGeo = buildBandGeometry(bld.outerRing, foundationBottomY, facadeBottomY + 0.05);
    if (skirtGeo) {
      const skirtMesh = new THREE.Mesh(skirtGeo, staticMats.foundation);
      skirtMesh.castShadow = false;
      skirtMesh.receiveShadow = true;
      skirtMesh.userData = { buildingId: bld.id };
      skirtMesh.matrixAutoUpdate = false;
      skirtMesh.updateMatrix();
      bGroup.add(skirtMesh);
    }

    // 2. Paredes exteriores BATCHED en un único Mesh agrupado por material (reduce ~75% los draw calls LOD0)
    //    Agrupa las paredes que comparten el mismo material PBR en bloques contiguos de índices (geometry.addGroup).
    //    Si una pared recibe luego una foto real proyectada, se aísla su grupo de material sin perder rendimiento.
    const wallCount = rec.walls.length;
    if (wallCount > 0) {
      const wallMatsInitial = new Array(wallCount);
      for (let i = 0; i < wallCount; i++) {
        const we = rec.walls[i];
        wallMatsInitial[i] = GW.Builders.ProceduralFacades.getFacadeMaterial(
          rec.styleInfo, bld.floors, we.length, we.wallRole || 'front'
        );
        we.defaultMaterial = wallMatsInitial[i];
      }

      // Ordenar paredes agrupando las que comparten exactamente el mismo material para minimizar grupos de draw call
      const matOrderMap = new Map();
      const orderedIndices = [];
      for (let i = 0; i < wallCount; i++) {
        const m = wallMatsInitial[i];
        if (!matOrderMap.has(m)) matOrderMap.set(m, []);
        matOrderMap.get(m).push(i);
      }
      matOrderMap.forEach(function (idxList) {
        for (let k = 0; k < idxList.length; k++) orderedIndices.push(idxList[k]);
      });

      const positions = new Float32Array(wallCount * 4 * 3);
      const normals = new Float32Array(wallCount * 4 * 3);
      const uvs = new Float32Array(wallCount * 4 * 2);
      const colors = new Float32Array(wallCount * 4 * 3);
      const indices = new Uint16Array(wallCount * 6);
      const faceToWallUid = new Array(wallCount);
      const wallCurrentMats = new Array(wallCount);

      for (let slot = 0; slot < wallCount; slot++) {
        const origIdx = orderedIndices[slot];
        const we = rec.walls[origIdx];
        const p0 = we.p0;
        const p1 = we.p1;
        const nx = we.normal.x;
        const nz = we.normal.z;
        const vOff = slot * 4;
        const pOff = vOff * 3;
        const uvOff = vOff * 2;
        const iOff = slot * 6;

        positions[pOff]     = p0.x; positions[pOff + 1]  = facadeBottomY; positions[pOff + 2]  = p0.z;
        positions[pOff + 3] = p0.x; positions[pOff + 4]  = roofY;         positions[pOff + 5]  = p0.z;
        positions[pOff + 6] = p1.x; positions[pOff + 7]  = roofY;         positions[pOff + 8]  = p1.z;
        positions[pOff + 9] = p1.x; positions[pOff + 10] = facadeBottomY; positions[pOff + 11] = p1.z;

        for (let v = 0; v < 4; v++) {
          normals[pOff + v * 3]     = nx;
          normals[pOff + v * 3 + 1] = 0;
          normals[pOff + v * 3 + 2] = nz;
        }

        uvs[uvOff]     = 1; uvs[uvOff + 1] = 0;
        uvs[uvOff + 2] = 1; uvs[uvOff + 3] = 1;
        uvs[uvOff + 4] = 0; uvs[uvOff + 5] = 1;
        uvs[uvOff + 6] = 0; uvs[uvOff + 7] = 0;

        colors[pOff]     = 0.80; colors[pOff + 1]  = 0.79; colors[pOff + 2]  = 0.78;
        colors[pOff + 3] = 1.00; colors[pOff + 4]  = 1.00; colors[pOff + 5]  = 1.00;
        colors[pOff + 6] = 1.00; colors[pOff + 7]  = 1.00; colors[pOff + 8]  = 1.00;
        colors[pOff + 9] = 0.80; colors[pOff + 10] = 0.79; colors[pOff + 11] = 0.78;

        indices[iOff]     = vOff;
        indices[iOff + 1] = vOff + 1;
        indices[iOff + 2] = vOff + 2;
        indices[iOff + 3] = vOff;
        indices[iOff + 4] = vOff + 2;
        indices[iOff + 5] = vOff + 3;

        faceToWallUid[slot] = we.wallUid;
        wallCurrentMats[slot] = we.defaultMaterial;
        we.batchSlot = slot;
      }

      const batchedGeo = new THREE.BufferGeometry();
      batchedGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      batchedGeo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
      batchedGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      batchedGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      batchedGeo.setIndex(new THREE.BufferAttribute(indices, 1));

      const batchedMesh = new THREE.Mesh(batchedGeo, []);
      batchedMesh.castShadow = rec.shadowsEnabled;
      batchedMesh.receiveShadow = true;
      batchedMesh.userData = {
        buildingId: bld.id,
        isBatchedWalls: true,
        faceToWallUid: faceToWallUid
      };

      function rebuildBatchedGroups() {
        batchedGeo.clearGroups();
        const uniqueMats = [];
        const matToIdx = new Map();
        let runStart = 0;
        let runMat = wallCurrentMats[0];

        function getMatIdx(m) {
          let idx = matToIdx.get(m);
          if (idx === undefined) {
            idx = uniqueMats.length;
            uniqueMats.push(m);
            matToIdx.set(m, idx);
          }
          return idx;
        }

        for (let s = 1; s <= wallCount; s++) {
          const m = s < wallCount ? wallCurrentMats[s] : null;
          if (m !== runMat) {
            batchedGeo.addGroup(runStart * 6, (s - runStart) * 6, getMatIdx(runMat));
            runStart = s;
            runMat = m;
          }
        }
        batchedMesh.material = uniqueMats.length === 1 ? uniqueMats[0] : uniqueMats;
      }

      rebuildBatchedGroups();

      // Exponer proxy ligero compatible con we.mesh.material para main.js (proyección de fotos, UV, restauración)
      for (let slot = 0; slot < wallCount; slot++) {
        const we = rec.walls[orderedIndices[slot]];
        (function (wallEntry, slotIdx) {
          wallEntry.setWallMaterial = function (newMat) {
            wallCurrentMats[slotIdx] = newMat;
            rebuildBatchedGroups();
          };
          wallEntry.getWallMaterial = function () {
            return wallCurrentMats[slotIdx];
          };
          wallEntry.mesh = {
            get material() { return wallCurrentMats[slotIdx]; },
            set material(m) {
              wallCurrentMats[slotIdx] = m;
              rebuildBatchedGroups();
            }
          };
        })(we, slot);
      }

      batchedMesh.matrixAutoUpdate = false;
      batchedMesh.updateMatrix();
      rec.batchedWallsMesh = batchedMesh;
      bGroup.add(batchedMesh);
      rec.shadowMeshes.push(batchedMesh);
    }

    // 3. Patios interiores
    if (bld.holes && bld.holes.length > 0) {
      const holeGeo = buildCourtyardWallsGeometry(bld.holes, foundationBottomY, roofY);
      if (holeGeo) {
        const holeMesh = new THREE.Mesh(holeGeo, staticMats.courtyard);
        holeMesh.castShadow = false;
        holeMesh.receiveShadow = true;
        holeMesh.userData = { buildingId: bld.id };
        holeMesh.matrixAutoUpdate = false;
        holeMesh.updateMatrix();
        bGroup.add(holeMesh);
      }
    }

    // 4. Tejado con ortofoto IGN PNOA
    const roofGeo = buildRoofGeometry(bld.outerRing, bld.holes || [], roofY, projection);
    if (roofGeo) {
      const roofMesh = new THREE.Mesh(roofGeo, roofMaterial);
      roofMesh.receiveShadow = true;
      roofMesh.castShadow = rec.shadowsEnabled;
      roofMesh.userData = { buildingId: bld.id, isRoof: true };
      roofMesh.matrixAutoUpdate = false;
      roofMesh.updateMatrix();
      rec.roofMesh = roofMesh;
      bGroup.add(roofMesh);
      rec.shadowMeshes.push(roofMesh);
    }

    // 5. Peto perimetral (se oculta automáticamente cuando hay cubierta 3D inclinada sobre toda la planta)
    const parapetGeo = buildBandGeometry(bld.outerRing, roofY, roofY + GW.CONFIG.PARAPET_HEIGHT);
    if (parapetGeo) {
      const parapetMesh = new THREE.Mesh(parapetGeo, staticMats.parapet);
      parapetMesh.castShadow = false;
      parapetMesh.userData = { buildingId: bld.id };
      parapetMesh.matrixAutoUpdate = false;
      parapetMesh.updateMatrix();
      rec.parapetMesh = parapetMesh;
      bGroup.add(parapetMesh);
    }

    // 6. Geometría 3D arquitectónica de tejados (dos aguas, cúpulas/campanarios, cubiertas metálicas, azoteas)
    rebuildRecordRoof3D(rec, roofs3dEnabled);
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
    buildBuildingsGroup: buildBuildingsGroup,
    setGlobalWindowGlow: setGlobalWindowGlow,
    computeBuildingOBB: computeBuildingOBB
  };
})(window.GeoWorld = window.GeoWorld || {});
