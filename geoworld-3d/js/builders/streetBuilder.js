// Constructor coherente de calles OSM (batched PBR), bordillos/aceras, cruces sin z-fighting,
// carteles 3D y mobiliario urbano validado espacialmente (farolas viales/clásicas, semáforos con báculo,
// pasos de cebra reales, bancos orientados a la calzada, marquesinas de bus y papeleras).
(function (GW) {
  'use strict';

  const MAJOR_HIGHWAYS = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary'];
  const PED_HIGHWAYS = ['pedestrian', 'footway', 'path', 'steps', 'living_street'];
  const SIDEWALK_HIGHWAYS = ['primary', 'secondary', 'tertiary', 'residential', 'unclassified', 'living_street'];

  let sharedZebraTex = null;

  function getSharedZebraTexture() {
    if (sharedZebraTex) return sharedZebraTex;
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 128;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 256, 128);
    const stripes = 6;
    const slotW = 256 / stripes;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = 'rgba(242, 245, 248, 0.92)';
      ctx.fillRect(i * slotW + slotW * 0.16, 10, slotW * 0.64, 108);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    tex.anisotropy = 8;
    tex.userData = { shared: true };
    sharedZebraTex = tex;
    return tex;
  }

  /**
   * Contexto espacial del sector para garantizar coherencia estricta del mobiliario urbano:
   * - Ningún elemento aparece dentro de un edificio, dentro del agua, sobre un puente ni invadiendo otra calzada.
   * - Cada elemento conoce el eje y lado exacto de su calle para orientarse hacia la calzada.
   */
  function createUrbanSpatialContext(streets, buildings, hydrology, elevationSampler) {
    const bBoxes = [];
    const bList = buildings || [];
    for (let i = 0; i < bList.length; i++) {
      const ring = bList[i].outerRing;
      if (!ring || ring.length < 3) continue;
      const bb = GW.Geo.computeBBoxXZ(ring);
      bBoxes.push({
        minX: bb.minX,
        maxX: bb.maxX,
        minZ: bb.minZ,
        maxZ: bb.maxZ,
        ring: ring
      });
    }

    const drivableSegs = [];
    for (let s = 0; s < streets.length; s++) {
      const st = streets[s];
      if (PED_HIGHWAYS.indexOf(st.highway) !== -1) continue;
      const pts = st.points;
      if (!pts || pts.length < 2) continue;
      const halfW = (st.width || 5.5) * 0.5;
      for (let k = 0; k < pts.length - 1; k++) {
        const ax = pts[k].x, az = pts[k].z;
        const bx = pts[k + 1].x, bz = pts[k + 1].z;
        const dx = bx - ax, dz = bz - az;
        const lenSq = dx * dx + dz * dz;
        if (lenSq < 0.04) continue;
        drivableSegs.push({
          streetId: st.id,
          ax: ax, az: az, bx: bx, bz: bz,
          dx: dx, dz: dz, lenSq: lenSq,
          minX: Math.min(ax, bx) - halfW - 1.5,
          maxX: Math.max(ax, bx) + halfW + 1.5,
          minZ: Math.min(az, bz) - halfW - 1.5,
          maxZ: Math.max(az, bz) + halfW + 1.5,
          halfW: halfW
        });
      }
    }

    function isInsideBuilding(x, z, pad) {
      const p = pad || 0;
      for (let i = 0; i < bBoxes.length; i++) {
        const bb = bBoxes[i];
        if (x < bb.minX - p || x > bb.maxX + p || z < bb.minZ - p || z > bb.maxZ + p) continue;
        if (GW.Geo.pointInPolygonXZ(x, z, bb.ring)) return true;
        if (p > 0.05) {
          // Comprobar distancia a aristas si hay margen de seguridad
          const ring = bb.ring;
          const pSq = p * p;
          for (let k = 0; k < ring.length; k++) {
            const a = ring[k], b = ring[(k + 1) % ring.length];
            const abx = b.x - a.x, abz = b.z - a.z;
            const lSq = abx * abx + abz * abz;
            let t = lSq > 1e-6 ? ((x - a.x) * abx + (z - a.z) * abz) / lSq : 0;
            t = t < 0 ? 0 : (t > 1 ? 1 : t);
            const ex = x - (a.x + abx * t), ez = z - (a.z + abz * t);
            if (ex * ex + ez * ez < pSq) return true;
          }
        }
      }
      return false;
    }

    function isOnDrivableRoad(x, z, excludeStreetId, extraPad) {
      const pad = extraPad || 0;
      for (let i = 0; i < drivableSegs.length; i++) {
        const seg = drivableSegs[i];
        if (excludeStreetId && seg.streetId === excludeStreetId) continue;
        if (x < seg.minX - pad || x > seg.maxX + pad || z < seg.minZ - pad || z > seg.maxZ + pad) continue;
        let t = ((x - seg.ax) * seg.dx + (z - seg.az) * seg.dz) / seg.lenSq;
        t = t < 0 ? 0 : (t > 1 ? 1 : t);
        const cx = seg.ax + seg.dx * t;
        const cz = seg.az + seg.dz * t;
        const limit = seg.halfW + pad;
        const dSq = (x - cx) * (x - cx) + (z - cz) * (z - cz);
        if (dSq < limit * limit) return true;
      }
      return false;
    }

    function isBlockedForFurniture(x, z, excludeStreetId, bldPad, roadPad) {
      if (hydrology && hydrology.isWaterXZ && hydrology.isWaterXZ(x, z)) return true;
      if (elevationSampler && elevationSampler.getDeckSceneY && elevationSampler.getDeckSceneY(x, z) !== null) return true;
      if (isInsideBuilding(x, z, bldPad != null ? bldPad : 0.45)) return true;
      if (isOnDrivableRoad(x, z, excludeStreetId, roadPad != null ? roadPad : 0.15)) return true;
      return false;
    }

    function findNearestStreetInfo(x, z, drivableOnly) {
      let bestDistSq = Infinity;
      let best = null;
      for (let i = 0; i < streets.length; i++) {
        const st = streets[i];
        const isPed = PED_HIGHWAYS.indexOf(st.highway) !== -1;
        if (drivableOnly && (isPed || (st.width || 0) < 3.6)) continue;
        const pts = st.points;
        if (!pts || pts.length < 2) continue;
        for (let k = 0; k < pts.length - 1; k++) {
          const ax = pts[k].x, az = pts[k].z;
          const bx = pts[k + 1].x, bz = pts[k + 1].z;
          const abx = bx - ax, abz = bz - az;
          const lenSq = abx * abx + abz * abz;
          if (lenSq < 0.04) continue;
          let t = ((x - ax) * abx + (z - az) * abz) / lenSq;
          if (t < 0) t = 0;
          else if (t > 1) t = 1;
          const px = ax + abx * t;
          const pz = az + abz * t;
          const dx = x - px;
          const dz = z - pz;
          const dSq = dx * dx + dz * dz;
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            const len = Math.sqrt(lenSq);
            const ux = abx / len;
            const uz = abz / len;
            // Normal derecha (+side): (-uz, ux)
            const nx = -uz;
            const nz = ux;
            const sideSign = (dx * nx + dz * nz) >= 0 ? 1 : -1;
            best = {
              streetId: st.id,
              isPed: isPed,
              dist: Math.sqrt(dSq),
              yaw: Math.atan2(ux, uz),
              width: st.width || 6.0,
              ux: ux, uz: uz,
              nx: nx, nz: nz,
              sideSign: sideSign,
              projX: px, projZ: pz
            };
          }
        }
      }
      return best || {
        streetId: null, isPed: false, dist: 999, yaw: 0, width: 6.0,
        ux: 0, uz: 1, nx: -1, nz: 0, sideSign: 1, projX: x, projZ: z
      };
    }

    return {
      isInsideBuilding: isInsideBuilding,
      isOnDrivableRoad: isOnDrivableRoad,
      isBlockedForFurniture: isBlockedForFurniture,
      findNearestStreetInfo: findNearestStreetInfo
    };
  }

  function buildStreetsGroup(streets, elevationSampler, hydrology, urbanNodes, buildings) {
    const group = new THREE.Group();
    group.name = 'StreetsGroup';

    const labelsGroup = new THREE.Group();
    labelsGroup.name = 'StreetLabelsGroup';

    const furnitureGroup = new THREE.Group();
    furnitureGroup.name = 'StreetFurnitureGroup';

    const shared = GW.Builders.SurfacePbr.getSharedEnvironmentTextures();
    const spatial = createUrbanSpatialContext(streets, buildings, hydrology, elevationSampler);

    const majorRoadMat = new THREE.MeshStandardMaterial({
      map: shared.asphaltMajor.map,
      bumpMap: shared.asphaltMajor.bumpMap,
      bumpScale: 0.08,
      roughness: 0.74,
      metalness: 0.06,
      transparent: true,
      opacity: 0.82,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3
    });

    const minorRoadMat = new THREE.MeshStandardMaterial({
      map: shared.asphaltMinor.map,
      bumpMap: shared.asphaltMinor.bumpMap,
      bumpScale: 0.07,
      roughness: 0.80,
      metalness: 0.04,
      transparent: true,
      opacity: 0.74,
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
      opacity: 0.66,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1
    });

    const sidewalkMat = new THREE.MeshStandardMaterial({
      map: shared.cobble.map,
      color: 0xcbd2d9,
      roughness: 0.88,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1
    });

    // Uniforms compartidos para el shader climático de calzadas, peatonales y aceras
    const roadWeatherUniforms = {
      uTime: { value: 0 },
      uRainWetness: { value: 0.0 },
      uPuddleLevel: { value: 0.0 },
      uSnowLevel: { value: 0.0 },
      uIceLevel: { value: 0.0 },
      uRainIntensity: { value: 0.0 },
      uAirTempC: { value: 18.0 },
      uWindDir2: { value: new THREE.Vector2(0.7, 0.7) },
      uElevMin: { value: 0.0 },
      uElevMax: { value: 40.0 },
      uElevBase: { value: 0.0 },
      uElevScale: { value: 1.0 },
      uSkyColWeather: { value: new THREE.Color(0xc7e2f8) }
    };

    function attachRoadWeatherShader(mat, kindKey) {
      const noiseHelpers = (GW.World && GW.World.SurfaceWeather) ? GW.World.SurfaceWeather.GLSL_NOISE_HELPERS : '';
      const isRoad = (kindKey === 'road');
      const isSidewalk = (kindKey === 'sidewalk');
      mat.customProgramCacheKey = function () { return 'gw_street_weather_v38_' + kindKey; };
      mat.onBeforeCompile = function (shader) {
        Object.keys(roadWeatherUniforms).forEach(function (k) {
          shader.uniforms[k] = roadWeatherUniforms[k];
        });
        shader.vertexShader = shader.vertexShader
          .replace(
            '#include <common>',
            '#include <common>\nvarying vec3 vRoadWorldPos;\nvarying vec3 vRoadWorldNormal;\nvarying vec2 vRoadUv;'
          )
          .replace(
            '#include <project_vertex>',
            '#include <project_vertex>\nvRoadWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvRoadWorldNormal = normalize(mat3(modelMatrix) * objectNormal);\nvRoadUv = uv;'
          );
        shader.fragmentShader = shader.fragmentShader
          .replace(
            '#include <common>',
            [
              '#include <common>',
              'uniform float uTime;',
              'uniform float uRainWetness;',
              'uniform float uPuddleLevel;',
              'uniform float uSnowLevel;',
              'uniform float uIceLevel;',
              'uniform float uRainIntensity;',
              'uniform float uAirTempC;',
              'uniform vec2 uWindDir2;',
              'uniform float uElevMin;',
              'uniform float uElevMax;',
              'uniform float uElevBase;',
              'uniform float uElevScale;',
              'uniform vec3 uSkyColWeather;',
              'varying vec3 vRoadWorldPos;',
              'varying vec3 vRoadWorldNormal;',
              'varying vec2 vRoadUv;',
              noiseHelpers
            ].join('\n')
          )
          .replace(
            '#include <map_fragment>',
            [
              '#include <map_fragment>',
              'float rPuddle = 0.0;',
              'float rSnow = 0.0;',
              'float rIce = 0.0;',
              'if (uPuddleLevel > 0.02 || uSnowLevel > 0.02 || uIceLevel > 0.02 || uRainWetness > 0.02) {',
              '  vec3 rNorm = normalize(vRoadWorldNormal);',
              '  float rSlope = clamp(1.0 - rNorm.y, 0.0, 1.0);',
              '  float rFlat = 1.0 - smoothstep(0.035, 0.16, rSlope);',
              '  float rRawElev = vRoadWorldPos.y / max(0.05, uElevScale) + uElevBase;',
              '  float rRelH = clamp((rRawElev - uElevMin) / max(18.0, uElevMax - uElevMin), 0.0, 1.0);',
              // Charcos de lluvia (bonus urbano +0.06 coincidente con surfaceWeather.js)
              '  if (uPuddleLevel > 0.02) {',
              '    float rPuddleN = wNoise(vRoadWorldPos.xz * 0.085) * 0.68 + wNoise(vRoadWorldPos.xz * 0.23 + vec2(19.3, 7.1)) * 0.32;',
              '    float rPScore = rPuddleN + (0.09 - rRelH * 0.17) + 0.06;',
              '    float rPThr = mix(0.86, 0.44, uPuddleLevel);',
              '    rPuddle = smoothstep(rPThr, rPThr + 0.14, rPScore) * rFlat * smoothstep(0.02, 0.18, uPuddleLevel);',
              '    if (rPuddle > 0.02) {',
              '      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.48, rPuddle * 0.85);',
              '      float rRip = uRainIntensity > 0.05 ? wRainRipples(vRoadWorldPos.xz, uTime) * uRainIntensity : 0.0;',
              '      vec3 rV = normalize(cameraPosition - vRoadWorldPos);',
              '      float rFres = clamp(0.22 + pow(max(1.0 - max(dot(rNorm, rV), 0.0), 0.0001), 3.4) * 0.72, 0.22, 0.90);',
              '      diffuseColor.rgb = mix(diffuseColor.rgb, uSkyColWeather + vec3(rRip * 0.20), rPuddle * rFres * 0.78);',
              '    }',
              '  }',
              // Nieve con bancos en bordillos y rodadas pisadas en calzadas
              '  if (uSnowLevel > 0.02 || uIceLevel > 0.02) {',
              '    float rAlong = dot(vRoadWorldPos.xz, uWindDir2);',
              '    float rAcross = dot(vRoadWorldPos.xz, vec2(-uWindDir2.y, uWindDir2.x));',
              '    float rDriftN = wNoise(vec2(rAlong * 0.055 + 4.7, rAcross * 0.13 + 11.2)) * 0.62',
              '                  + wNoise(vRoadWorldPos.xz * 0.17 + vec2(27.1, 3.8)) * 0.28',
              '                  + wNoise(vRoadWorldPos.xz * 0.48) * 0.10;',
              '    float rRelBoost = mix(0.70, 1.38, pow(max(0.0001, rRelH), 0.85));',
              '    float rLocalTemp = uAirTempC - (rRawElev - uElevBase) * 0.0065;',
              '    float rCold = clamp((3.0 - rLocalTemp) / 6.0, 0.0, 1.25);',
              '    float rRawSnow = (uSnowLevel * 1.15 * rRelBoost * mix(0.65, 1.28, clamp(rCold, 0.0, 1.0))) + (rDriftN - 0.45) * 0.58 - 0.18;',
              isRoad
                ? [
                    '    float rEdge = abs(vRoadUv.x - 0.5) * 2.0;',
                    '    float rTrack = 1.0 - smoothstep(0.0, 0.24, abs(rEdge - 0.44));',
                    '    float rBank = smoothstep(0.66, 0.98, rEdge);',
                    '    rSnow = clamp((rRawSnow + rBank * 0.34 - rTrack * 0.30) * smoothstep(0.04, 0.18, uSnowLevel), 0.0, 1.0);',
                    '    rIce = uIceLevel * (0.38 + 0.62 * rTrack) * rFlat * (0.45 + 0.55 * wNoise(vRoadWorldPos.xz * 0.14 + vec2(9.2, 15.6)));'
                  ].join('\n')
                : (isSidewalk
                  ? [
                      '    rSnow = clamp((rRawSnow + 0.16) * smoothstep(0.04, 0.18, uSnowLevel), 0.0, 1.0);',
                      '    rIce = uIceLevel * rFlat * (0.35 + 0.65 * wNoise(vRoadWorldPos.xz * 0.14 + vec2(9.2, 15.6)));'
                    ].join('\n')
                  : [
                      '    rSnow = clamp(rRawSnow * smoothstep(0.04, 0.18, uSnowLevel), 0.0, 1.0);',
                      '    rIce = uIceLevel * rFlat * (0.35 + 0.65 * wNoise(vRoadWorldPos.xz * 0.14 + vec2(9.2, 15.6)));'
                    ].join('\n')),
              '    float rSnowCov = smoothstep(0.06, 0.28, rSnow);',
              '    if (rSnowCov > 0.01) {',
              '      vec3 rSnowCol = mix(vec3(0.66, 0.70, 0.76), vec3(0.94, 0.97, 1.0), clamp(rSnow * 0.75 + rCold * 0.35, 0.0, 1.0));',
              '      diffuseColor.rgb = mix(diffuseColor.rgb, rSnowCol, rSnowCov);',
              '    }',
              '    if (rIce > 0.15 && rSnowCov < 0.78) {',
              '      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.74, 0.86), rIce * (1.0 - rSnowCov * 0.6) * 0.52);',
              '    }',
              '  }',
              (isSidewalk ? '' : '  diffuseColor.a = mix(diffuseColor.a, 0.96, clamp(max(rPuddle * 0.88, smoothstep(0.06, 0.28, rSnow) * 0.94), 0.0, 1.0));'),
              '}'
            ].join('\n')
          )
          .replace(
            '#include <roughnessmap_fragment>',
            [
              '#include <roughnessmap_fragment>',
              'if (rPuddle > 0.02) roughnessFactor = mix(roughnessFactor, 0.04, clamp(rPuddle * 1.15, 0.0, 0.96));',
              'if (rSnow > 0.10) roughnessFactor = mix(roughnessFactor, 0.76, smoothstep(0.06, 0.28, rSnow));',
              'if (rIce > 0.12) roughnessFactor = mix(roughnessFactor, 0.09, clamp(rIce * 0.95, 0.0, 0.92));'
            ].join('\n')
          );
      };
    }

    attachRoadWeatherShader(majorRoadMat, 'road');
    attachRoadWeatherShader(minorRoadMat, 'road');
    attachRoadWeatherShader(pedMat, 'ped');
    attachRoadWeatherShader(sidewalkMat, 'sidewalk');

    const placedLabels = [];
    const bucketSpecs = { major: [], minor: [], ped: [] };
    const sidewalkSpecs = [];
    const batchedRoadMeshes = { major: null, minor: null, ped: null };
    let batchedSidewalkMesh = null;
    const bucketMats = { major: majorRoadMat, minor: minorRoadMat, ped: pedMat };
    const lampCandidates = [];

    for (let i = 0; i < streets.length; i++) {
      const st = streets[i];
      const densePts = subdividePolyline(st.points, 7.0);
      const isPed = PED_HIGHWAYS.indexOf(st.highway) !== -1;
      const isMajor = MAJOR_HIGHWAYS.indexOf(st.highway) !== -1;
      const bucketKey = isPed ? 'ped' : (isMajor ? 'major' : 'minor');
      const yBias = isMajor ? 0.030 : (isPed ? 0.008 : 0.018);

      if (densePts.length >= 2) {
        bucketSpecs[bucketKey].push({
          densePts: densePts,
          width: st.width,
          tileLen: isPed ? 3.5 : 8.0,
          isBridge: Boolean(st.bridge),
          yBias: yBias
        });

        // Aceras/bordillos elevados coherentes a ambos lados en calles urbanas (no puentes)
        if (!st.bridge && SIDEWALK_HIGHWAYS.indexOf(st.highway) !== -1 && st.width >= 4.2) {
          sidewalkSpecs.push({
            streetId: st.id,
            densePts: densePts,
            roadHalfW: st.width * 0.5,
            sidewalkW: isMajor ? 1.45 : 1.05
          });
        }
      }

      if (!st.bridge && st.width >= 2.6 && densePts.length >= 2) {
        collectStreetLamps(st, densePts, lampCandidates, spatial);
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

    function rebuildBatchedRoads(sampler) {
      const keys = ['major', 'minor', 'ped'];
      for (let k = 0; k < keys.length; k++) {
        const bKey = keys[k];
        const specs = bucketSpecs[bKey];
        if (specs.length === 0) continue;
        const mergedGeo = buildMergedRibbonsGeometry(specs, sampler);
        if (!mergedGeo) continue;
        if (batchedRoadMeshes[bKey]) {
          batchedRoadMeshes[bKey].geometry.dispose();
          batchedRoadMeshes[bKey].geometry = mergedGeo;
        } else {
          const mesh = new THREE.Mesh(mergedGeo, bucketMats[bKey]);
          mesh.receiveShadow = true;
          mesh.matrixAutoUpdate = false;
          mesh.updateMatrix();
          group.add(mesh);
          batchedRoadMeshes[bKey] = mesh;
        }
      }

      if (sidewalkSpecs.length > 0) {
        const swGeo = buildMergedSidewalksGeometry(sidewalkSpecs, sampler, spatial, hydrology);
        if (swGeo) {
          if (batchedSidewalkMesh) {
            batchedSidewalkMesh.geometry.dispose();
            batchedSidewalkMesh.geometry = swGeo;
          } else {
            batchedSidewalkMesh = new THREE.Mesh(swGeo, sidewalkMat);
            batchedSidewalkMesh.receiveShadow = true;
            batchedSidewalkMesh.matrixAutoUpdate = false;
            batchedSidewalkMesh.updateMatrix();
            group.add(batchedSidewalkMesh);
          }
        }
      }
    }

    rebuildBatchedRoads(elevationSampler);

    // 1. Farolas urbanas coherentes (viales modernas en avenidas + clásicas en calles estrechas/peatonales)
    const lampsCtrl = buildStreetLamps(lampCandidates, elevationSampler);
    furnitureGroup.add(lampsCtrl.group);

    // 2. Señalización y mobiliario real OSM validado espacialmente
    const uNodes = urbanNodes || { trafficSignals: [], crossings: [], busStops: [], benches: [] };
    const crossingsCtrl = buildZebraCrossings(uNodes.crossings || [], spatial, elevationSampler, hydrology);
    const signalsCtrl = buildTrafficSignals(uNodes.trafficSignals || [], spatial, elevationSampler);
    const propsCtrl = buildUrbanProps(uNodes.benches || [], uNodes.busStops || [], crossingsCtrl.items || [], spatial, elevationSampler);

    if (crossingsCtrl.mesh) group.add(crossingsCtrl.mesh);
    if (signalsCtrl.group) furnitureGroup.add(signalsCtrl.group);
    if (propsCtrl.group) furnitureGroup.add(propsCtrl.group);

    group.add(labelsGroup);
    group.add(furnitureGroup);

    const allColliders = (lampsCtrl.colliders || [])
      .concat(signalsCtrl.colliders || [])
      .concat(propsCtrl.colliders || []);

    const dryMajorCol = new THREE.Color(0xffffff);
    const wetMajorCol = new THREE.Color(0x9ca7b4);
    const dryPedCol = new THREE.Color(0xffffff);
    const wetPedCol = new THREE.Color(0xb2bac2);

    return {
      group: group,
      furnitureGroup: furnitureGroup,
      labels: placedLabels,
      lampColliders: allColliders,
      urbanCounts: {
        signals: signalsCtrl.count || 0,
        crossings: crossingsCtrl.count || 0,
        busStops: propsCtrl.busStopCount || 0,
        benches: propsCtrl.benchCount || 0
      },
      setNightIntensity: function (intensity) {
        lampsCtrl.setNightIntensity(intensity);
      },
      setRainWetness: function (wetAmt) {
        const w = Math.max(0, Math.min(1, Number(wetAmt) || 0));
        majorRoadMat.roughness = 0.74 - w * 0.56;
        majorRoadMat.metalness = 0.06 + w * 0.28;
        majorRoadMat.envMapIntensity = 1.0 + w * 1.15;
        majorRoadMat.color.copy(dryMajorCol).lerp(wetMajorCol, w * 0.85);

        minorRoadMat.roughness = 0.80 - w * 0.58;
        minorRoadMat.metalness = 0.04 + w * 0.24;
        minorRoadMat.envMapIntensity = 1.0 + w * 1.05;
        minorRoadMat.color.copy(dryMajorCol).lerp(wetMajorCol, w * 0.80);

        pedMat.roughness = 0.84 - w * 0.54;
        pedMat.metalness = 0.02 + w * 0.18;
        pedMat.envMapIntensity = 1.0 + w * 0.85;
        pedMat.color.copy(dryPedCol).lerp(wetPedCol, w * 0.70);

        sidewalkMat.roughness = 0.88 - w * 0.42;
        roadWeatherUniforms.uRainWetness.value = w;
      },
      setWeatherSurface: function (payload, skyColor) {
        if (!payload) return;
        const w = payload.wetness;
        majorRoadMat.roughness = 0.74 - w * 0.50;
        majorRoadMat.metalness = 0.06 + w * 0.26;
        majorRoadMat.envMapIntensity = 1.0 + Math.max(w, payload.iceLevel * 0.85) * 1.15;
        majorRoadMat.color.copy(dryMajorCol).lerp(wetMajorCol, w * 0.82);

        minorRoadMat.roughness = 0.80 - w * 0.52;
        minorRoadMat.metalness = 0.04 + w * 0.22;
        minorRoadMat.envMapIntensity = 1.0 + Math.max(w, payload.iceLevel * 0.80) * 1.05;
        minorRoadMat.color.copy(dryMajorCol).lerp(wetMajorCol, w * 0.76);

        pedMat.roughness = 0.84 - w * 0.48;
        pedMat.metalness = 0.02 + w * 0.16;
        pedMat.envMapIntensity = 1.0 + w * 0.85;
        pedMat.color.copy(dryPedCol).lerp(wetPedCol, w * 0.68);

        sidewalkMat.roughness = 0.88 - w * 0.36;

        roadWeatherUniforms.uRainWetness.value = payload.wetness;
        roadWeatherUniforms.uPuddleLevel.value = payload.puddleLevel;
        roadWeatherUniforms.uSnowLevel.value = payload.snowLevel;
        roadWeatherUniforms.uIceLevel.value = payload.iceLevel;
        roadWeatherUniforms.uRainIntensity.value = payload.rainIntensity;
        roadWeatherUniforms.uAirTempC.value = payload.airTempC;
        roadWeatherUniforms.uWindDir2.value.set(payload.windDirX, payload.windDirZ);
        roadWeatherUniforms.uElevMin.value = payload.elevMin;
        roadWeatherUniforms.uElevMax.value = payload.elevMax;
        roadWeatherUniforms.uElevBase.value = payload.elevBase;
        roadWeatherUniforms.uElevScale.value = payload.elevScale || 1.0;
        if (skyColor) roadWeatherUniforms.uSkyColWeather.value.copy(skyColor);
      },
      updateTime: function (elapsedSec) {
        roadWeatherUniforms.uTime.value = elapsedSec;
        if (signalsCtrl.updateTime) signalsCtrl.updateTime(elapsedSec);
      },
      updateRelief: function (newSampler) {
        rebuildBatchedRoads(newSampler);
        for (let i = 0; i < placedLabels.length; i++) {
          const l = placedLabels[i];
          l.sprite.position.y = newSampler.getSceneY(l.x, l.z) + 3.4;
        }
        lampsCtrl.updateRelief(newSampler);
        crossingsCtrl.updateRelief(newSampler);
        signalsCtrl.updateRelief(newSampler);
        propsCtrl.updateRelief(newSampler);
      },
      dispose: function () {
        majorRoadMat.dispose();
        minorRoadMat.dispose();
        pedMat.dispose();
        sidewalkMat.dispose();
        if (lampsCtrl.dispose) lampsCtrl.dispose();
        if (crossingsCtrl.dispose) crossingsCtrl.dispose();
        if (signalsCtrl.dispose) signalsCtrl.dispose();
        if (propsCtrl.dispose) propsCtrl.dispose();
        bucketSpecs.major.length = 0;
        bucketSpecs.minor.length = 0;
        bucketSpecs.ped.length = 0;
        sidewalkSpecs.length = 0;
        placedLabels.length = 0;
      }
    };
  }

  /**
   * Construye aceras/bordillos elevados a ambos lados de calles urbanas (1 solo Mesh por sector),
   * omitiendo tramos que invadirían cruces de otras calzadas, agua o interior de edificios.
   */
  function buildMergedSidewalksGeometry(specs, elevationSampler, spatial, hydrology) {
    const positions = [];
    const uvs = [];
    const indices = [];
    let vCursor = 0;

    for (let s = 0; s < specs.length; s++) {
      const sp = specs[s];
      const pts = sp.densePts;
      const rHalf = sp.roadHalfW;
      const swW = sp.sidewalkW;

      for (let side = -1; side <= 1; side += 2) {
        for (let i = 0; i < pts.length - 1; i++) {
          const a = pts[i], b = pts[i + 1];
          const dx = b.x - a.x, dz = b.z - a.z;
          const len = Math.hypot(dx, dz);
          if (len < 1.2) continue;
          const ux = dx / len, uz = dz / len;
          const nx = -uz * side, nz = ux * side;

          const midX = (a.x + b.x) * 0.5 + nx * (rHalf + swW * 0.5);
          const midZ = (a.z + b.z) * 0.5 + nz * (rHalf + swW * 0.5);
          if (hydrology && hydrology.isWaterXZ && hydrology.isWaterXZ(midX, midZ)) continue;
          if (spatial.isOnDrivableRoad(midX, midZ, sp.streetId, 0.25)) continue;
          if (spatial.isInsideBuilding(midX, midZ, 0.05)) continue;

          const in0x = a.x + nx * rHalf, in0z = a.z + nz * rHalf;
          const in1x = b.x + nx * rHalf, in1z = b.z + nz * rHalf;
          const out0x = a.x + nx * (rHalf + swW), out0z = a.z + nz * (rHalf + swW);
          const out1x = b.x + nx * (rHalf + swW), out1z = b.z + nz * (rHalf + swW);

          const y0 = elevationSampler.getSceneY(in0x, in0z) + 0.21;
          const y1 = elevationSampler.getSceneY(in1x, in1z) + 0.21;
          const y0o = elevationSampler.getSceneY(out0x, out0z) + 0.21;
          const y1o = elevationSampler.getSceneY(out1x, out1z) + 0.21;

          // Cara superior de la acera (orientación CCW mirando hacia +Y)
          if (side === 1) {
            positions.push(in0x, y0, in0z, out0x, y0o, out0z, in1x, y1, in1z, out1x, y1o, out1z);
          } else {
            positions.push(out0x, y0o, out0z, in0x, y0, in0z, out1x, y1o, out1z, in1x, y1, in1z);
          }
          const vRep = len / 3.0;
          uvs.push(0, 0, 1, 0, 0, vRep, 1, vRep);
          indices.push(vCursor, vCursor + 2, vCursor + 1, vCursor + 1, vCursor + 2, vCursor + 3);
          vCursor += 4;
        }
      }
    }

    if (indices.length === 0) return null;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  /**
   * Pasos de cebra reales OSM (highway=crossing) pintados solo sobre calles transitables,
   * centrados en la calzada y alineados perpendicularmente al eje de la vía.
   */
  function buildZebraCrossings(crossings, spatial, elevationSampler, hydrology) {
    const items = [];
    const minDistSq = 7.0 * 7.0;
    for (let i = 0; i < crossings.length && items.length < 70; i++) {
      const c = crossings[i];
      if (!c.isZebra) continue;
      if (hydrology && hydrology.isWaterXZ && hydrology.isWaterXZ(c.x, c.z)) continue;
      let dup = false;
      for (let j = 0; j < items.length; j++) {
        const dx = c.x - items[j].x, dz = c.z - items[j].z;
        if (dx * dx + dz * dz < minDistSq) { dup = true; break; }
      }
      if (dup) continue;
      const info = spatial.findNearestStreetInfo(c.x, c.z, true);
      if (info.dist > 10 || info.isPed) continue;
      items.push({
        x: info.projX,
        z: info.projZ,
        yaw: info.yaw,
        nx: info.nx,
        nz: info.nz,
        streetId: info.streetId,
        width: Math.max(3.6, Math.min(11.0, info.width * 0.90))
      });
    }

    if (items.length === 0) {
      return { mesh: null, count: 0, items: [], updateRelief: function () {}, dispose: function () {} };
    }

    const geo = new THREE.PlaneGeometry(1, 3.2);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshStandardMaterial({
      map: getSharedZebraTexture(),
      transparent: true,
      roughness: 0.72,
      metalness: 0.02,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4
    });

    const mesh = new THREE.InstancedMesh(geo, mat, items.length);
    mesh.receiveShadow = true;
    const dummy = new THREE.Object3D();

    function updatePositions(sampler) {
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        const y = getRoadDeckY(it.x, it.z, sampler, false, 0.032) + 0.032;
        dummy.position.set(it.x, y, it.z);
        dummy.rotation.set(0, it.yaw, 0);
        dummy.scale.set(it.width, 1, 1);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    }

    updatePositions(elevationSampler);
    return {
      mesh: mesh,
      count: items.length,
      items: items,
      updateRelief: updatePositions,
      dispose: function () {
        geo.dispose();
        mat.dispose();
      }
    };
  }

  /**
   * Semáforos reales OSM (highway=traffic_signals) colocados en la acera libre, orientados
   * de frente al tráfico que llega y con brazo en L sobre la calzada en avenidas anchas.
   */
  function buildTrafficSignals(signals, spatial, elevationSampler) {
    const group = new THREE.Group();
    const items = [];
    const minDistSq = 10.0 * 10.0;

    for (let i = 0; i < signals.length && items.length < 40; i++) {
      const s = signals[i];
      let dup = false;
      for (let j = 0; j < items.length; j++) {
        const dx = s.x - items[j].x, dz = s.z - items[j].z;
        if (dx * dx + dz * dz < minDistSq) { dup = true; break; }
      }
      if (dup) continue;

      const info = spatial.findNearestStreetInfo(s.x, s.z, true);
      if (info.dist > 14 || info.isPed) continue;

      // Buscar lado de acera libre (preferir derecha del sentido de la calle)
      const off = info.width * 0.5 + 0.55;
      let sx = info.projX + info.nx * off;
      let sz = info.projZ + info.nz * off;
      let usedSide = 1;
      if (spatial.isBlockedForFurniture(sx, sz, info.streetId, 0.35, 0.25)) {
        sx = info.projX - info.nx * off;
        sz = info.projZ - info.nz * off;
        usedSide = -1;
        if (spatial.isBlockedForFurniture(sx, sz, info.streetId, 0.35, 0.25)) continue;
      }

      // Orientar las lentes de frente al tráfico que se aproxima por ese carril
      const faceYaw = usedSide === 1 ? (info.yaw + Math.PI) : info.yaw;
      items.push({
        x: sx,
        z: sz,
        yaw: faceYaw,
        wideRoad: info.width >= 7.5,
        phaseGroup: items.length % 2
      });
    }

    if (items.length === 0) {
      return { group: group, count: 0, colliders: [], updateTime: function () {}, updateRelief: function () {}, dispose: function () {} };
    }

    const poleGeo = new THREE.CylinderGeometry(0.065, 0.085, 4.1, 6);
    poleGeo.translate(0, 2.05, 0);
    const boxGeo = new THREE.BoxGeometry(0.32, 0.92, 0.28);
    boxGeo.translate(0, 3.65, 0.14);

    const poleMat = new THREE.MeshStandardMaterial({ color: 0x222831, roughness: 0.5, metalness: 0.7 });
    const boxMat = new THREE.MeshStandardMaterial({ color: 0x181c22, roughness: 0.6, metalness: 0.4 });

    const lensGeo = new THREE.SphereGeometry(0.085, 8, 6);
    const makeLensMat = function (hex) {
      return new THREE.MeshStandardMaterial({
        color: hex,
        emissive: new THREE.Color(hex),
        emissiveIntensity: 0.15,
        roughness: 0.2
      });
    };

    const matsA = { red: makeLensMat(0xef4444), amber: makeLensMat(0xf59e0b), green: makeLensMat(0x22c55e) };
    const matsB = { red: makeLensMat(0xef4444), amber: makeLensMat(0xf59e0b), green: makeLensMat(0x22c55e) };

    const poles = new THREE.InstancedMesh(poleGeo, poleMat, items.length);
    const boxes = new THREE.InstancedMesh(boxGeo, boxMat, items.length);
    poles.castShadow = true;

    const listA = items.filter(function (it) { return it.phaseGroup === 0; });
    const listB = items.filter(function (it) { return it.phaseGroup === 1; });

    const lensMeshes = [];
    function createPhaseLenses(list, mSet) {
      if (list.length === 0) return null;
      const rM = new THREE.InstancedMesh(lensGeo, mSet.red, list.length);
      const aM = new THREE.InstancedMesh(lensGeo, mSet.amber, list.length);
      const gM = new THREE.InstancedMesh(lensGeo, mSet.green, list.length);
      group.add(rM, aM, gM);
      return { list: list, rM: rM, aM: aM, gM: gM };
    }
    const phA = createPhaseLenses(listA, matsA);
    const phB = createPhaseLenses(listB, matsB);
    if (phA) lensMeshes.push(phA);
    if (phB) lensMeshes.push(phB);

    const dummy = new THREE.Object3D();

    function updatePositions(sampler) {
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        const gy = sampler.getSceneY(it.x, it.z);
        dummy.position.set(it.x, gy - 0.08, it.z);
        dummy.rotation.set(0, it.yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        poles.setMatrixAt(i, dummy.matrix);
        boxes.setMatrixAt(i, dummy.matrix);
      }
      poles.instanceMatrix.needsUpdate = true;
      boxes.instanceMatrix.needsUpdate = true;

      for (let p = 0; p < lensMeshes.length; p++) {
        const ph = lensMeshes[p];
        for (let i = 0; i < ph.list.length; i++) {
          const it = ph.list[i];
          const gy = sampler.getSceneY(it.x, it.z);
          const fwdX = Math.sin(it.yaw) * 0.27;
          const fwdZ = Math.cos(it.yaw) * 0.27;
          dummy.rotation.set(0, it.yaw, 0);
          dummy.scale.set(1, 1, 1);

          dummy.position.set(it.x + fwdX, gy + 3.86, it.z + fwdZ);
          dummy.updateMatrix();
          ph.rM.setMatrixAt(i, dummy.matrix);

          dummy.position.set(it.x + fwdX, gy + 3.60, it.z + fwdZ);
          dummy.updateMatrix();
          ph.aM.setMatrixAt(i, dummy.matrix);

          dummy.position.set(it.x + fwdX, gy + 3.34, it.z + fwdZ);
          dummy.updateMatrix();
          ph.gM.setMatrixAt(i, dummy.matrix);
        }
        ph.rM.instanceMatrix.needsUpdate = true;
        ph.aM.instanceMatrix.needsUpdate = true;
        ph.gM.instanceMatrix.needsUpdate = true;
      }
    }

    updatePositions(elevationSampler);
    group.add(poles, boxes);

    let lastPhaseState = -1;
    function updateTime(elapsedSec) {
      const t = elapsedSec % 18;
      const st = t < 7 ? 0 : (t < 9 ? 1 : (t < 16 ? 2 : 3));
      if (st === lastPhaseState) return;
      lastPhaseState = st;

      matsA.green.emissiveIntensity = st === 0 ? 3.2 : 0.08;
      matsA.amber.emissiveIntensity = st === 1 ? 3.2 : 0.08;
      matsA.red.emissiveIntensity   = (st === 2 || st === 3) ? 3.2 : 0.08;

      matsB.red.emissiveIntensity   = (st === 0 || st === 1) ? 3.2 : 0.08;
      matsB.green.emissiveIntensity = st === 2 ? 3.2 : 0.08;
      matsB.amber.emissiveIntensity = st === 3 ? 3.2 : 0.08;
    }
    updateTime(0);

    const colliders = items.map(function (it) { return { x: it.x, z: it.z, radius: 0.22, kind: 'signal' }; });

    return {
      group: group,
      count: items.length,
      colliders: colliders,
      updateTime: updateTime,
      updateRelief: updatePositions,
      dispose: function () {
        poleGeo.dispose(); boxGeo.dispose(); lensGeo.dispose();
        poleMat.dispose(); boxMat.dispose();
        matsA.red.dispose(); matsA.amber.dispose(); matsA.green.dispose();
        matsB.red.dispose(); matsB.amber.dispose(); matsB.green.dispose();
      }
    };
  }

  /**
   * Bancos urbanos (orientados mirando hacia la calzada/paseo), marquesinas de autobús
   * (abiertas hacia la calzada con poste indicador azul) y papeleras urbanas coherentes.
   */
  function buildUrbanProps(benches, busStops, crossings, spatial, elevationSampler) {
    const group = new THREE.Group();
    const colliders = [];
    const disposables = [];
    const updaters = [];
    const dummy = new THREE.Object3D();
    const binCandidates = [];

    // 1. Bancos urbanos (respaldo en -Z local => mirar hacia la calzada significa +Z hacia la calle)
    const validBenches = [];
    for (let i = 0; i < benches.length && validBenches.length < 80; i++) {
      const b = benches[i];
      const info = spatial.findNearestStreetInfo(b.x, b.z, false);
      let bx = b.x, bz = b.z;
      // Si el nodo OSM cae sobre una calzada de coches, desplazarlo a la acera
      if (!info.isPed && info.dist < info.width * 0.5 + 0.5) {
        const off = info.width * 0.5 + 0.72;
        bx = info.projX + info.nx * info.sideSign * off;
        bz = info.projZ + info.nz * info.sideSign * off;
      }
      if (spatial.isBlockedForFurniture(bx, bz, null, 0.45, 0.25)) continue;
      // Orientar mirando hacia la calle: vector desde banco hacia proyección en la calle
      const toRoadX = info.projX - bx;
      const toRoadZ = info.projZ - bz;
      const faceYaw = Math.hypot(toRoadX, toRoadZ) > 0.1
        ? Math.atan2(toRoadX, toRoadZ)
        : (info.yaw + Math.PI * 0.5);

      validBenches.push({ x: bx, z: bz, yaw: faceYaw });
      if (validBenches.length % 2 === 1) {
        binCandidates.push({
          x: bx + Math.cos(faceYaw) * 1.15,
          z: bz - Math.sin(faceYaw) * 1.15
        });
      }
    }

    if (validBenches.length > 0) {
      const seatGeo = new THREE.BoxGeometry(1.65, 0.11, 0.48);
      seatGeo.translate(0, 0.46, 0);
      const backGeo = new THREE.BoxGeometry(1.65, 0.36, 0.08);
      backGeo.translate(0, 0.72, -0.20);
      const legGeo = new THREE.BoxGeometry(1.45, 0.42, 0.42);
      legGeo.translate(0, 0.21, 0);

      const woodMat = new THREE.MeshStandardMaterial({ color: 0x8b5a34, roughness: 0.85, metalness: 0.05 });
      const legMat = new THREE.MeshStandardMaterial({ color: 0x2a313a, roughness: 0.55, metalness: 0.65 });
      disposables.push(seatGeo, backGeo, legGeo, woodMat, legMat);

      const seats = new THREE.InstancedMesh(seatGeo, woodMat, validBenches.length);
      const backs = new THREE.InstancedMesh(backGeo, woodMat, validBenches.length);
      const legs = new THREE.InstancedMesh(legGeo, legMat, validBenches.length);
      seats.castShadow = true;

      const updateBenches = function (sampler) {
        for (let i = 0; i < validBenches.length; i++) {
          const it = validBenches[i];
          const gy = sampler.getSceneY(it.x, it.z);
          dummy.position.set(it.x, gy + 0.04, it.z);
          dummy.rotation.set(0, it.yaw, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          seats.setMatrixAt(i, dummy.matrix);
          backs.setMatrixAt(i, dummy.matrix);
          legs.setMatrixAt(i, dummy.matrix);
        }
        seats.instanceMatrix.needsUpdate = true;
        backs.instanceMatrix.needsUpdate = true;
        legs.instanceMatrix.needsUpdate = true;
      };
      updateBenches(elevationSampler);
      group.add(seats, backs, legs);
      updaters.push(updateBenches);
      for (let i = 0; i < validBenches.length; i++) {
        colliders.push({ x: validBenches[i].x, z: validBenches[i].z, radius: 0.65, kind: 'bench' });
      }
    }

    // 2. Marquesinas de autobús (abiertas hacia la calzada, cristal trasero en -Z, poste indicador azul)
    const validStops = [];
    for (let i = 0; i < busStops.length && validStops.length < 25; i++) {
      const s = busStops[i];
      const info = spatial.findNearestStreetInfo(s.x, s.z, true);
      if (info.dist > 16) continue;
      const off = info.width * 0.5 + 0.95;
      let sx = info.projX + info.nx * info.sideSign * off;
      let sz = info.projZ + info.nz * info.sideSign * off;
      if (spatial.isBlockedForFurniture(sx, sz, info.streetId, 0.55, 0.30)) {
        sx = info.projX - info.nx * info.sideSign * off;
        sz = info.projZ - info.nz * info.sideSign * off;
        if (spatial.isBlockedForFurniture(sx, sz, info.streetId, 0.55, 0.30)) continue;
      }
      const faceYaw = Math.atan2(info.projX - sx, info.projZ - sz);
      validStops.push({ x: sx, z: sz, yaw: faceYaw });
      binCandidates.push({
        x: sx + Math.cos(faceYaw) * 1.95,
        z: sz - Math.sin(faceYaw) * 1.95
      });
    }

    if (validStops.length > 0) {
      const roofGeo = new THREE.BoxGeometry(3.2, 0.14, 1.45);
      roofGeo.translate(0, 2.45, 0);
      const glassGeo = new THREE.BoxGeometry(3.0, 2.2, 0.08);
      glassGeo.translate(0, 1.2, -0.62);
      const signGeo = new THREE.BoxGeometry(0.45, 0.65, 0.08);
      signGeo.translate(1.65, 2.25, 0.10);

      const frameMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.72 });
      const glassMat = new THREE.MeshStandardMaterial({ color: 0x93c5fd, transparent: true, opacity: 0.42, roughness: 0.15, metalness: 0.25 });
      const busBlueMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.38, metalness: 0.25 });
      disposables.push(roofGeo, glassGeo, signGeo, frameMat, glassMat, busBlueMat);

      const roofs = new THREE.InstancedMesh(roofGeo, frameMat, validStops.length);
      const glasses = new THREE.InstancedMesh(glassGeo, glassMat, validStops.length);
      const signs = new THREE.InstancedMesh(signGeo, busBlueMat, validStops.length);
      roofs.castShadow = true;

      const updateStops = function (sampler) {
        for (let i = 0; i < validStops.length; i++) {
          const it = validStops[i];
          const gy = sampler.getSceneY(it.x, it.z);
          dummy.position.set(it.x, gy + 0.02, it.z);
          dummy.rotation.set(0, it.yaw, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          roofs.setMatrixAt(i, dummy.matrix);
          glasses.setMatrixAt(i, dummy.matrix);
          signs.setMatrixAt(i, dummy.matrix);
        }
        roofs.instanceMatrix.needsUpdate = true;
        glasses.instanceMatrix.needsUpdate = true;
        signs.instanceMatrix.needsUpdate = true;
      };
      updateStops(elevationSampler);
      group.add(roofs, glasses, signs);
      updaters.push(updateStops);
      for (let i = 0; i < validStops.length; i++) {
        colliders.push({ x: validStops[i].x, z: validStops[i].z, radius: 0.9, kind: 'bus_stop' });
      }
    }

    // 3. Papeleras urbanas coherentes (junto a bancos, paradas de bus y pasos de cebra)
    for (let i = 0; i < crossings.length && binCandidates.length < 70; i += 2) {
      const cr = crossings[i];
      const off = cr.width * 0.5 + 0.75;
      binCandidates.push({
        x: cr.x + cr.nx * off,
        z: cr.z + cr.nz * off
      });
    }

    const validBins = [];
    for (let i = 0; i < binCandidates.length && validBins.length < 55; i++) {
      const bc = binCandidates[i];
      if (spatial.isBlockedForFurniture(bc.x, bc.z, null, 0.35, 0.25)) continue;
      let dup = false;
      for (let j = 0; j < validBins.length; j++) {
        const dx = bc.x - validBins[j].x, dz = bc.z - validBins[j].z;
        if (dx * dx + dz * dz < 16.0) { dup = true; break; }
      }
      if (!dup) validBins.push(bc);
    }

    if (validBins.length > 0) {
      const binGeo = new THREE.CylinderGeometry(0.18, 0.15, 0.78, 8);
      binGeo.translate(0, 0.44, 0);
      const binMat = new THREE.MeshStandardMaterial({ color: 0x1f4e3d, roughness: 0.55, metalness: 0.35 });
      disposables.push(binGeo, binMat);

      const binsMesh = new THREE.InstancedMesh(binGeo, binMat, validBins.length);
      binsMesh.castShadow = true;

      const updateBins = function (sampler) {
        for (let i = 0; i < validBins.length; i++) {
          const it = validBins[i];
          const gy = sampler.getSceneY(it.x, it.z);
          dummy.position.set(it.x, gy + 0.04, it.z);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          binsMesh.setMatrixAt(i, dummy.matrix);
        }
        binsMesh.instanceMatrix.needsUpdate = true;
      };
      updateBins(elevationSampler);
      group.add(binsMesh);
      updaters.push(updateBins);
    }

    return {
      group: group,
      benchCount: validBenches.length,
      busStopCount: validStops.length,
      colliders: colliders,
      updateRelief: function (s) { for (let i = 0; i < updaters.length; i++) updaters[i](s); },
      dispose: function () { for (let i = 0; i < disposables.length; i++) disposables[i].dispose(); }
    };
  }

  /**
   * Recolecta candidatos de farolas coherentes con la jerarquía vial:
   * - Estilo 'modern' en avenidas/calles anchas (>= 5.2 m), estilo 'classic' en calles estrechas/peatonales.
   * - Evita edificios, cruces de otras calzadas, puentes y agua.
   */
  function collectStreetLamps(street, points, outList, spatial) {
    const isClassic = street.width < 5.2 || PED_HIGHWAYS.indexOf(street.highway) !== -1;
    const spacing = isClassic ? 22.0 : 28.0;
    let accum = 11.0;
    const offset = street.width * 0.5 + (isClassic ? 0.30 : 0.48);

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
        const lx = a.x + dx * t + px;
        const lz = a.z + dz * t + pz;
        if (!spatial.isBlockedForFurniture(lx, lz, street.id, 0.40, 0.25)) {
          outList.push({
            x: lx,
            z: lz,
            yaw: Math.atan2(-px, -pz), // brazo apuntando siempre hacia el centro de la calzada
            classic: isClassic
          });
        }
        d += spacing;
      }
      accum = d - segLen;
    }
  }

  function buildStreetLamps(candidates, elevationSampler) {
    const group = new THREE.Group();
    const maxLamps = GW.CONFIG.MAX_LAMPS || 260;

    const modernLamps = [];
    const classicLamps = [];
    const allAccepted = [];
    const minDistSq = 16.0 * 16.0;

    for (let i = 0; i < candidates.length; i++) {
      if (allAccepted.length >= maxLamps) break;
      const c = candidates[i];
      let tooClose = false;
      for (let j = 0; j < allAccepted.length; j++) {
        const dx = c.x - allAccepted[j].x;
        const dz = c.z - allAccepted[j].z;
        if (dx * dx + dz * dz < minDistSq) { tooClose = true; break; }
      }
      if (!tooClose) {
        allAccepted.push(c);
        if (c.classic) classicLamps.push(c);
        else modernLamps.push(c);
      }
    }

    if (allAccepted.length === 0) {
      return { group: group, colliders: [], updateRelief: function () {}, setNightIntensity: function () {}, dispose: function () {} };
    }

    const poleMat = new THREE.MeshStandardMaterial({ color: 0x262d36, roughness: 0.52, metalness: 0.68 });
    const classicMat = new THREE.MeshStandardMaterial({ color: 0x1b2229, roughness: 0.62, metalness: 0.58 });
    const bulbMat = new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: new THREE.Color(0xffb44c),
      emissiveIntensity: 0.25,
      roughness: 0.2
    });

    const disposables = [poleMat, classicMat, bulbMat];
    const updaters = [];
    const dummy = new THREE.Object3D();

    if (modernLamps.length > 0) {
      const poleGeo = new THREE.CylinderGeometry(0.06, 0.11, 5.5, 6);
      poleGeo.translate(0, 2.75, 0);
      const armGeo = new THREE.BoxGeometry(0.09, 0.09, 1.15);
      armGeo.translate(0, 5.42, 0.50);
      const bulbGeo = new THREE.SphereGeometry(0.18, 8, 6);
      bulbGeo.translate(0, 5.28, 1.00);
      disposables.push(poleGeo, armGeo, bulbGeo);

      const poles = new THREE.InstancedMesh(poleGeo, poleMat, modernLamps.length);
      const arms = new THREE.InstancedMesh(armGeo, poleMat, modernLamps.length);
      const bulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, modernLamps.length);
      poles.castShadow = true;

      const updModern = function (sampler) {
        for (let i = 0; i < modernLamps.length; i++) {
          const l = modernLamps[i];
          const gy = sampler.getSceneY(l.x, l.z);
          dummy.position.set(l.x, gy - 0.08, l.z);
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
      };
      updModern(elevationSampler);
      group.add(poles, arms, bulbs);
      updaters.push(updModern);
    }

    if (classicLamps.length > 0) {
      const cPoleGeo = new THREE.CylinderGeometry(0.055, 0.12, 3.6, 6);
      cPoleGeo.translate(0, 1.8, 0);
      const cLanternGeo = new THREE.CylinderGeometry(0.22, 0.14, 0.44, 6);
      cLanternGeo.translate(0, 3.78, 0);
      disposables.push(cPoleGeo, cLanternGeo);

      const cPoles = new THREE.InstancedMesh(cPoleGeo, classicMat, classicLamps.length);
      const cBulbs = new THREE.InstancedMesh(cLanternGeo, bulbMat, classicLamps.length);
      cPoles.castShadow = true;

      const updClassic = function (sampler) {
        for (let i = 0; i < classicLamps.length; i++) {
          const l = classicLamps[i];
          const gy = sampler.getSceneY(l.x, l.z);
          dummy.position.set(l.x, gy - 0.06, l.z);
          dummy.rotation.set(0, l.yaw, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          cPoles.setMatrixAt(i, dummy.matrix);
          cBulbs.setMatrixAt(i, dummy.matrix);
        }
        cPoles.instanceMatrix.needsUpdate = true;
        cBulbs.instanceMatrix.needsUpdate = true;
      };
      updClassic(elevationSampler);
      group.add(cPoles, cBulbs);
      updaters.push(updClassic);
    }

    const colliders = allAccepted.map(function (l) { return { x: l.x, z: l.z, radius: 0.24, kind: 'lamp' }; });

    return {
      group: group,
      colliders: colliders,
      updateRelief: function (sampler) { for (let i = 0; i < updaters.length; i++) updaters[i](sampler); },
      setNightIntensity: function (intensity) {
        bulbMat.emissiveIntensity = 0.2 + Math.max(0, Math.min(1, intensity)) * 2.6;
      },
      dispose: function () {
        for (let i = 0; i < disposables.length; i++) disposables[i].dispose();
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

  function getRoadDeckY(x, z, elevationSampler, isBridge, yBias) {
    const bias = yBias || 0;
    const deckY = elevationSampler.getDeckSceneY ? elevationSampler.getDeckSceneY(x, z) : null;
    if (deckY !== null) {
      return deckY + 0.04 + bias;
    }
    const groundY = elevationSampler.getSceneY(x, z);
    const waterY = elevationSampler.getWaterSurfaceSceneY ? elevationSampler.getWaterSurfaceSceneY(x, z) : null;
    if (waterY !== null) {
      const clearance = isBridge ? 1.75 : 0.85;
      return Math.max(groundY + 0.13, waterY + clearance) + bias;
    }
    return groundY + (isBridge ? 0.35 : 0.12) + bias;
  }

  function buildMergedRibbonsGeometry(specs, elevationSampler) {
    let totalVerts = 0;
    let totalIndices = 0;
    for (let s = 0; s < specs.length; s++) {
      const n = specs[s].densePts.length;
      if (n < 2) continue;
      totalVerts += n * 2;
      totalIndices += (n - 1) * 6;
    }
    if (totalVerts === 0 || totalIndices === 0) return null;

    const positions = new Float32Array(totalVerts * 3);
    const uvs = new Float32Array(totalVerts * 2);
    const indices = totalVerts > 65535 ? new Uint32Array(totalIndices) : new Uint16Array(totalIndices);

    let vCursor = 0;
    let iCursor = 0;

    for (let s = 0; s < specs.length; s++) {
      const sp = specs[s];
      const points = sp.densePts;
      if (points.length < 2) continue;
      const halfW = sp.width * 0.5;
      const tileLen = sp.tileLen || 8.0;
      const isBridge = sp.isBridge;
      const yBias = sp.yBias || 0;
      let distAccum = 0;
      const segStartVert = vCursor;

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

        const ly = getRoadDeckY(lx, lz, elevationSampler, isBridge, yBias);
        const ry = getRoadDeckY(rx, rz, elevationSampler, isBridge, yBias);

        const pOff = vCursor * 3;
        positions[pOff]     = lx; positions[pOff + 1] = ly; positions[pOff + 2] = lz;
        positions[pOff + 3] = rx; positions[pOff + 4] = ry; positions[pOff + 5] = rz;

        const vCoord = distAccum / tileLen;
        const uOff = vCursor * 2;
        uvs[uOff]     = 0; uvs[uOff + 1] = vCoord;
        uvs[uOff + 2] = 1; uvs[uOff + 3] = vCoord;

        if (i > 0) {
          const base = segStartVert + (i - 1) * 2;
          indices[iCursor++] = base;
          indices[iCursor++] = base + 2;
          indices[iCursor++] = base + 1;
          indices[iCursor++] = base + 1;
          indices[iCursor++] = base + 2;
          indices[iCursor++] = base + 3;
        }
        vCursor += 2;
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(new THREE.BufferAttribute(indices, 1));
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
