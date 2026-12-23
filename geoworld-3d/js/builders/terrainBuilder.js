// Constructor avanzado de Terreno Multi-Bioma PBR (Ortofoto + Roca/Acantilados + Arena/Playas + Cáusticas + Agua 3D + Rocas 3D)
(function (GW) {
  'use strict';

  let sharedTreeShadowTex = null;
  let sharedRockGeo = null;
  let sharedRockMat = null;

  function buildTerrainMesh(projection, elevationSampler, ortoData, hydrology, terrainClass) {
    const size = projection.bounds.sizeMeters;
    const segs = GW.CONFIG.TERRAIN_SEGMENTS;
    const shared = GW.Builders.SurfacePbr.getSharedEnvironmentTextures();

    const b = projection.bounds;
    const centerX = (b.minX + b.maxX) * 0.5;
    const centerZ = (b.minZ + b.maxZ) * 0.5;

    const geo = new THREE.PlaneGeometry(size, size, segs, segs);
    geo.rotateX(-Math.PI / 2);
    geo.translate(centerX, 0, centerZ);

    applyElevationToTerrain(geo, elevationSampler, terrainClass);

    const pnoaTex = ortoData && ortoData.texture ? ortoData.texture : null;
    const normalMap = ortoData && ortoData.normalMap ? ortoData.normalMap : null;
    const roughnessMap = ortoData && ortoData.roughnessMap ? ortoData.roughnessMap : null;
    const hydroMaskMap = hydrology && hydrology.hydroMaskTexture ? hydrology.hydroMaskTexture : null;
    const waterMaskMap = ortoData && ortoData.waterMaskMap ? ortoData.waterMaskMap : null;
    const hasHydro = Boolean(hydrology && (hydrology.hasWater || hydrology.hasBeach) && hydroMaskMap);
    const landcoverMaskMap = terrainClass && terrainClass.landcoverMaskTexture ? terrainClass.landcoverMaskTexture : null;
    const hasLandcover = Boolean(landcoverMaskMap);

    const customUniforms = {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0.4, 0.75, 0.5).normalize() },
      uDetailMap: { value: shared.groundDetailMap },
      uRockMap: { value: shared.rockCliffMap || shared.groundDetailMap },
      uSandMap: { value: shared.sandRippleMap || shared.groundDetailMap },
      uGrassMap: { value: shared.grassSoilMap || shared.groundDetailMap },
      uWaterMask: { value: waterMaskMap || shared.groundDetailMap },
      uHydroMask: { value: hydroMaskMap || shared.groundDetailMap },
      uHasHydro: { value: hasHydro ? 1.0 : 0.0 },
      uHasWater: { value: (!hasHydro && ortoData && ortoData.hasWater && waterMaskMap) ? 1.0 : 0.0 },
      uLandcoverMask: { value: landcoverMaskMap || shared.groundDetailMap },
      uHasLandcover: { value: hasLandcover ? 1.0 : 0.0 },
      uDetailScale: { value: 0.26 },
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
      uSkyColWeather: { value: new THREE.Color(0xc7e2f8) }
    };

    const mat = new THREE.MeshStandardMaterial({
      map: pnoaTex,
      normalMap: normalMap,
      normalScale: new THREE.Vector2(0.58, 0.58),
      roughnessMap: roughnessMap,
      roughness: 0.94,
      metalness: 0.04
    });

    // Inyección GLSL Multi-Bioma PBR segura (Three.js r147):
    // 1) Micro-grano mineral + detalle vegetal orgánico a corta distancia (< 65 m).
    // 2) Roca estratificada triplanar-like en laderas escarpadas y acantilados (pendiente > 18°).
    // 3) Arena con ondas eólicas, destellos solares y franja húmeda animada en la rompiente de playas.
    // 4) Lecho marino/fluvial con cáusticas solares animadas visibles bajo la lámina de agua 3D.
    const noiseHelpers = (GW.World && GW.World.SurfaceWeather) ? GW.World.SurfaceWeather.GLSL_NOISE_HELPERS : '';
    mat.customProgramCacheKey = function () { return 'gw_terrain_weather_v38'; };
    mat.onBeforeCompile = function (shader) {
      shader.uniforms.uTime = customUniforms.uTime;
      shader.uniforms.uSunDir = customUniforms.uSunDir;
      shader.uniforms.uDetailMap = customUniforms.uDetailMap;
      shader.uniforms.uRockMap = customUniforms.uRockMap;
      shader.uniforms.uSandMap = customUniforms.uSandMap;
      shader.uniforms.uGrassMap = customUniforms.uGrassMap;
      shader.uniforms.uWaterMask = customUniforms.uWaterMask;
      shader.uniforms.uHydroMask = customUniforms.uHydroMask;
      shader.uniforms.uHasHydro = customUniforms.uHasHydro;
      shader.uniforms.uHasWater = customUniforms.uHasWater;
      shader.uniforms.uLandcoverMask = customUniforms.uLandcoverMask;
      shader.uniforms.uHasLandcover = customUniforms.uHasLandcover;
      shader.uniforms.uDetailScale = customUniforms.uDetailScale;
      shader.uniforms.uRainWetness = customUniforms.uRainWetness;
      shader.uniforms.uPuddleLevel = customUniforms.uPuddleLevel;
      shader.uniforms.uSnowLevel = customUniforms.uSnowLevel;
      shader.uniforms.uIceLevel = customUniforms.uIceLevel;
      shader.uniforms.uRainIntensity = customUniforms.uRainIntensity;
      shader.uniforms.uAirTempC = customUniforms.uAirTempC;
      shader.uniforms.uWindDir2 = customUniforms.uWindDir2;
      shader.uniforms.uElevMin = customUniforms.uElevMin;
      shader.uniforms.uElevMax = customUniforms.uElevMax;
      shader.uniforms.uElevBase = customUniforms.uElevBase;
      shader.uniforms.uSkyColWeather = customUniforms.uSkyColWeather;

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          [
            '#include <common>',
            'attribute vec3 aWeatherMeta;',
            'uniform float uSnowLevel;',
            'uniform vec2 uWindDir2;',
            'uniform float uElevMin;',
            'uniform float uElevMax;',
            'varying vec3 vTerrainWorldPos;',
            'varying vec3 vTerrainWorldNormal;',
            'varying vec3 vWeatherMeta;',
            noiseHelpers
          ].join('\n')
        )
        .replace(
          '#include <begin_vertex>',
          [
            '#include <begin_vertex>',
            'if (uSnowLevel > 0.04) {',
            '  float wRelHv = clamp((aWeatherMeta.x - uElevMin) / max(18.0, uElevMax - uElevMin), 0.0, 1.0);',
            '  float wDriftv = wNoise(vec2(',
            '    dot(position.xz, uWindDir2) * 0.055 + 4.7,',
            '    dot(position.xz, vec2(-uWindDir2.y, uWindDir2.x)) * 0.13 + 11.2',
            '  ));',
            '  float wSnowLift = uSnowLevel * mix(0.03, 0.22, wRelHv)',
            '    * (0.55 + 0.45 * wDriftv + 0.25 * clamp(aWeatherMeta.y, 0.0, 1.0))',
            '    * (1.0 - aWeatherMeta.z);',
            '  transformed.y += wSnowLift * smoothstep(0.05, 0.20, uSnowLevel);',
            '}',
            'vWeatherMeta = aWeatherMeta;'
          ].join('\n')
        )
        .replace(
          '#include <project_vertex>',
          '#include <project_vertex>\nvTerrainWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvTerrainWorldNormal = normalize(mat3(modelMatrix) * objectNormal);'
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          [
            '#include <common>',
            'uniform float uTime;',
            'uniform vec3 uSunDir;',
            'uniform sampler2D uDetailMap;',
            'uniform sampler2D uRockMap;',
            'uniform sampler2D uSandMap;',
            'uniform sampler2D uGrassMap;',
            'uniform sampler2D uWaterMask;',
            'uniform sampler2D uHydroMask;',
            'uniform float uHasHydro;',
            'uniform float uHasWater;',
            'uniform sampler2D uLandcoverMask;',
            'uniform float uHasLandcover;',
            'uniform float uDetailScale;',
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
            'uniform vec3 uSkyColWeather;',
            'varying vec3 vTerrainWorldPos;',
            'varying vec3 vTerrainWorldNormal;',
            'varying vec3 vWeatherMeta;',
            noiseHelpers
          ].join('\n')
        )
        .replace(
          '#include <map_fragment>',
          [
            '#include <map_fragment>',
            'float camDist = length(cameraPosition - vTerrainWorldPos);',
            'float closeFade = 1.0 - smoothstep(16.0, 74.0, camDist);',
            'float microGrain = texture2D(uDetailMap, vTerrainWorldPos.xz * uDetailScale).r;',
            'float macroGrain = texture2D(uDetailMap, vTerrainWorldPos.xz * (uDetailScale * 0.22)).r;',
            'float detailFactor = mix(1.0, 0.78 + (microGrain * 0.65 + macroGrain * 0.35) * 0.44, closeFade * 0.85);',
            'vec3 wNorm = normalize(vTerrainWorldNormal);',
            'float slopeAmt = clamp(1.0 - wNorm.y, 0.0, 1.0);',
            'float orthoExG = 2.0 * diffuseColor.g - diffuseColor.r - diffuseColor.b;',
            'diffuseColor.rgb *= detailFactor;',
            // Clasificación híbrida OSM + Ortofoto + DEM (R=veg, G=agrícola/tierra, B=roca, A=urbano)
            '#ifdef USE_MAP',
            'vec4 lcSample = (uHasLandcover > 0.5) ? texture2D(uLandcoverMask, vUv) : vec4(0.0);',
            '#else',
            'vec4 lcSample = vec4(0.0);',
            '#endif',
            'float urbanProtect = lcSample.a;',
            'float vegMask = (uHasLandcover > 0.5)',
            '  ? clamp(lcSample.r * (1.0 - urbanProtect * 0.65) + smoothstep(0.04, 0.16, orthoExG) * (1.0 - urbanProtect) * 0.35, 0.0, 1.0)',
            '  : (smoothstep(0.03, 0.14, orthoExG) * (1.0 - smoothstep(0.10, 0.24, slopeAmt)));',
            'if (vegMask > 0.05 && closeFade > 0.02) {',
            '  vec3 grassTex = texture2D(uGrassMap, vTerrainWorldPos.xz * 0.14).rgb;',
            '  diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb, grassTex, 0.52), vegMask * closeFade * 0.88);',
            '}',
            // Suelo agrícola / huerta / tierra desnuda con micro-surcos suaves a corta distancia
            'float farmMask = lcSample.g * (1.0 - urbanProtect * 0.7);',
            'if (farmMask > 0.06 && closeFade > 0.02) {',
            '  float furrow = 0.93 + 0.07 * sin(vTerrainWorldPos.x * 2.2 + vTerrainWorldPos.z * 0.6);',
            '  vec3 soilCol = diffuseColor.rgb * vec3(1.04, 0.98, 0.90) * furrow;',
            '  diffuseColor.rgb = mix(diffuseColor.rgb, soilCol, farmMask * closeFade * 0.72);',
            '}',
            // Roca estratificada en laderas escarpadas, acantilados y zonas bare_rock/quarry OSM
            'float rockBlend = clamp(max(smoothstep(0.065, 0.27, slopeAmt), lcSample.b * 0.88), 0.0, 1.0);',
            'if (rockBlend > 0.01) {',
            '  vec2 rockUvXZ = vTerrainWorldPos.xz * 0.065;',
            '  vec2 rockUvSide = vec2((vTerrainWorldPos.x + vTerrainWorldPos.z) * 0.055, vTerrainWorldPos.y * 0.11);',
            '  vec3 rockCol = mix(texture2D(uRockMap, rockUvXZ).rgb, texture2D(uRockMap, rockUvSide).rgb, 0.62);',
            '  float strataShade = 0.88 + 0.12 * sin(vTerrainWorldPos.y * 1.45 + vTerrainWorldPos.x * 0.09);',
            '  rockCol *= strataShade;',
            '  // Tintar ligeramente con el tono geológico real de la ortofoto',
            '  vec3 geoRock = mix(rockCol, rockCol * (diffuseColor.rgb * 1.35 + vec3(0.18)), 0.35);',
            '  diffuseColor.rgb = mix(diffuseColor.rgb, geoRock, rockBlend * 0.84);',
            '}',
            '#ifdef USE_MAP',
            'if (uHasHydro > 0.5) {',
            '  vec4 hSample = texture2D(uHydroMask, vUv);',
            '  float hWater = hSample.r;',
            '  float hBeach = hSample.g;',
            '  float hShore = hSample.b;',
            '  float hDepth = hSample.a;',
            '  if (hBeach > 0.10 && hWater < 0.48) {',
            '    vec3 sandTex = texture2D(uSandMap, vTerrainWorldPos.xz * 0.16).rgb;',
            '    vec3 sandFine = texture2D(uSandMap, vTerrainWorldPos.xz * 0.62).rgb;',
            '    vec3 richSand = mix(sandTex, sandFine, closeFade * 0.55);',
            '    diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb, richSand, 0.62), hBeach);',
            '    // Destello mineral sutil de la arena seca al sol',
            '    float sparkle = smoothstep(0.86, 0.98, sandFine.r) * max(uSunDir.y, 0.0) * closeFade * 0.14;',
            '    diffuseColor.rgb += vec3(1.0, 0.96, 0.86) * sparkle * hBeach * (1.0 - hShore);',
            '    // Banda de arena húmeda viva con la marea/rompiente entrando y saliendo',
            '    float swashPulse = 0.82 + 0.18 * sin(uTime * 1.35 + vTerrainWorldPos.x * 0.08 + vTerrainWorldPos.z * 0.07);',
            '    float wetBand = clamp(hShore * swashPulse * 1.25, 0.0, 1.0);',
            '    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.62, 0.59, 0.54), wetBand * hBeach * 0.82);',
            '  }',
            '  // Roca húmeda en costas acantiladas junto al mar',
            '  if (hShore > 0.18 && hBeach < 0.20 && hWater < 0.45) {',
            '    float wetRock = clamp(hShore * (1.0 - hBeach) * 0.9, 0.0, 1.0);',
            '    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.58, 0.62, 0.60), wetRock * 0.68);',
            '  }',
            '  if (hWater > 0.18) {',
            '    // Lecho sumergido (arena somera -> fondo marino profundo) con cáusticas solares animadas',
            '    vec3 shallowBed = vec3(0.46, 0.50, 0.40);',
            '    vec3 deepBed = vec3(0.11, 0.21, 0.25);',
            '    vec3 bedTint = mix(shallowBed, deepBed, clamp(hDepth * 1.2, 0.0, 1.0));',
            '    float c1 = sin(vTerrainWorldPos.x * 1.65 + uTime * 1.9 + cos(vTerrainWorldPos.z * 1.45 - uTime * 1.3));',
            '    float c2 = cos(vTerrainWorldPos.z * 2.10 - uTime * 1.6 + sin(vTerrainWorldPos.x * 1.85 + uTime * 1.1));',
            '    float caustic = pow(clamp((c1 * c2) * 0.5 + 0.5, 0.0, 1.0), 4.0) * (1.0 - hDepth) * max(uSunDir.y, 0.0);',
            '    bedTint += vec3(0.26, 0.36, 0.34) * caustic * 0.75;',
            '    diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb * 0.45, bedTint, 0.68), hWater);',
            '  }',
            '} else if (uHasWater > 0.5) {',
            '  float wMask = texture2D(uWaterMask, vUv).r;',
            '  if (wMask > 0.15) {',
            '    float wave1 = sin(vTerrainWorldPos.x * 0.55 + uTime * 1.8) * cos(vTerrainWorldPos.z * 0.48 - uTime * 1.3);',
            '    float wave2 = sin((vTerrainWorldPos.x + vTerrainWorldPos.z) * 1.15 - uTime * 2.4);',
            '    float shimmer = (wave1 * 0.6 + wave2 * 0.4) * 0.045;',
            '    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.86, 0.98, 1.14) + vec3(shimmer), wMask * 0.85);',
            '  }',
            '}',
            '#endif',
            // Clima físico sobre el terreno: charcos reflejantes con ondas + nieve/ventisqueros por altura e hielo
            'float wPuddle = 0.0;',
            'float wSnowDepth = 0.0;',
            'float wSnowCover = 0.0;',
            'float wIce = 0.0;',
            'if (uPuddleLevel > 0.02 || uSnowLevel > 0.02 || uIceLevel > 0.02 || uRainWetness > 0.02) {',
            '  float wRawElev = vWeatherMeta.x;',
            '  float wLocalLow = vWeatherMeta.y;',
            '  float wRelH = clamp((wRawElev - uElevMin) / max(18.0, uElevMax - uElevMin), 0.0, 1.0);',
            '  float wFlat = 1.0 - smoothstep(0.035, 0.16, slopeAmt);',
            '  float wWaterMaskV = 0.0;',
            '  float wBeachMaskV = 0.0;',
            '#ifdef USE_MAP',
            '  if (uHasHydro > 0.5) {',
            '    vec4 hW = texture2D(uHydroMask, vUv);',
            '    wWaterMaskV = hW.r;',
            '    wBeachMaskV = hW.g;',
            '  }',
            '#endif',
            '  float wDryLand = 1.0 - smoothstep(0.25, 0.55, wWaterMaskV);',
            // Oscurecimiento suave por humedad de lluvia en suelo seco
            '  if (uRainWetness > 0.02) {',
            '    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.76, 0.78, 0.80), uRainWetness * wDryLand * 0.48);',
            '  }',
            // Charcos en depresiones/llanos y cotas bajas (exacta paridad con surfaceWeather.js)
            '  if (uPuddleLevel > 0.02) {',
            '    float wPuddleN = wNoise(vTerrainWorldPos.xz * 0.085) * 0.68',
            '                   + wNoise(vTerrainWorldPos.xz * 0.23 + vec2(19.3, 7.1)) * 0.32;',
            '    float wPuddleScore = wPuddleN + wLocalLow * 0.16 + (0.09 - wRelH * 0.17) + urbanProtect * 0.06;',
            '    float wPThr = mix(0.86, 0.44, uPuddleLevel);',
            '    wPuddle = smoothstep(wPThr, wPThr + 0.14, wPuddleScore) * wFlat * smoothstep(0.02, 0.18, uPuddleLevel) * wDryLand;',
            '    wPuddle *= mix(1.0, 0.15, wBeachMaskV);',
            '    if (wPuddle > 0.02) {',
            '      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.55, wPuddle * 0.80);',
            '      float wRip = uRainIntensity > 0.05 ? wRainRipples(vTerrainWorldPos.xz, uTime) * uRainIntensity : 0.0;',
            '      vec3 wView = normalize(cameraPosition - vTerrainWorldPos);',
            '      float wFres = clamp(0.18 + pow(max(1.0 - max(dot(wNorm, wView), 0.0), 0.0001), 3.6) * 0.72, 0.18, 0.86);',
            '      diffuseColor.rgb = mix(diffuseColor.rgb, uSkyColWeather + vec3(wRip * 0.18), wPuddle * wFres * 0.72);',
            '    }',
            '  }',
            // Nieve con ventisqueros orientados por viento + mayor espesor en cota alta y ladera norte
            '  if (uSnowLevel > 0.02 || uIceLevel > 0.02) {',
            '    float wAlong = dot(vTerrainWorldPos.xz, uWindDir2);',
            '    float wAcross = dot(vTerrainWorldPos.xz, vec2(-uWindDir2.y, uWindDir2.x));',
            '    float wDriftN = wNoise(vec2(wAlong * 0.055 + 4.7, wAcross * 0.13 + 11.2)) * 0.62',
            '                  + wNoise(vTerrainWorldPos.xz * 0.17 + vec2(27.1, 3.8)) * 0.28',
            '                  + wNoise(vTerrainWorldPos.xz * 0.48) * 0.10;',
            '    float wRelBoost = mix(0.70, 1.38, pow(max(0.0001, wRelH), 0.85));',
            '    float wLocalTemp = uAirTempC - (wRawElev - uElevBase) * 0.0065;',
            '    float wCold = clamp((3.0 - wLocalTemp) / 6.0, 0.0, 1.25);',
            '    float wRetain = 1.0 - smoothstep(0.28, 0.68, slopeAmt) * 0.78;',
            '    float wRawSnow = (uSnowLevel * 1.15 * wRelBoost * mix(0.65, 1.28, clamp(wCold, 0.0, 1.0)))',
            '                   + (wDriftN - 0.45) * 0.58 + clamp(wLocalLow, -0.4, 1.0) * 0.24',
            '                   + clamp(-wNorm.z, -0.4, 0.7) * 0.14 - 0.18;',
            '    wSnowDepth = clamp(wRawSnow * wRetain * smoothstep(0.01, 0.10, uSnowLevel), 0.0, 1.0) * wDryLand;',
            '    wSnowCover = smoothstep(0.06, 0.28, wSnowDepth);',
            '    float wIceN = wNoise(vTerrainWorldPos.xz * 0.14 + vec2(9.2, 15.6));',
            '    float wRoadIce = urbanProtect * uIceLevel * wFlat * (0.42 + 0.58 * wIceN);',
            '    float wGroundIce = clamp((wSnowDepth - 0.05) * (1.0 - wSnowDepth) * 2.2 * wFlat * (0.5 + 0.5 * uIceLevel), 0.0, 0.85);',
            '    wIce = clamp(max(wRoadIce, max(wGroundIce, uIceLevel * wFlat * (wLocalTemp <= 0.5 ? 0.55 : 0.20))), 0.0, 1.0) * wDryLand;',
            '    if (wSnowCover > 0.01) {',
            '      vec3 wFreshSnow = mix(vec3(0.76, 0.84, 0.94), vec3(0.95, 0.97, 1.0), smoothstep(0.25, 0.85, wSnowDepth));',
            '      vec3 wSlushCol = vec3(0.65, 0.69, 0.74);',
            '      vec3 wSnowTone = mix(wSlushCol, wFreshSnow, clamp(wCold * 0.85 + wRelH * 0.35, 0.0, 1.0));',
            '      float wGlint = step(0.965, wHash(floor(vTerrainWorldPos.xz * 7.5))) * max(uSunDir.y, 0.0) * smoothstep(0.3, 0.8, wSnowDepth) * closeFade;',
            '      diffuseColor.rgb = mix(diffuseColor.rgb, wSnowTone + vec3(wGlint * 0.35), wSnowCover);',
            '    }',
            '    if (wIce > 0.15 && wSnowCover < 0.72) {',
            '      vec3 wIceTint = vec3(0.64, 0.76, 0.88);',
            '      diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb, wIceTint, 0.42), wIce * (1.0 - wSnowCover * 0.65) * 0.65);',
            '    }',
            '  }',
            '}'
          ].join('\n')
        )
        .replace(
          '#include <roughnessmap_fragment>',
          [
            '#include <roughnessmap_fragment>',
            'float slopeR = clamp(1.0 - normalize(vTerrainWorldNormal).y, 0.0, 1.0);',
            'float rockR = smoothstep(0.07, 0.28, slopeR);',
            'roughnessFactor = mix(roughnessFactor, 0.93, rockR);',
            'if (uRainWetness > 0.01) {',
            '  float puddleNoise = sin(vTerrainWorldPos.x * 0.21) * cos(vTerrainWorldPos.z * 0.19) * 0.5 + 0.5;',
            '  float wetGlaze = uRainWetness * (0.50 + 0.35 * smoothstep(0.45, 0.85, puddleNoise)) * (1.0 - rockR * 0.7);',
            '  roughnessFactor = mix(roughnessFactor, 0.22, clamp(wetGlaze, 0.0, 0.82));',
            '}',
            'if (wPuddle > 0.02) {',
            '  roughnessFactor = mix(roughnessFactor, 0.04, clamp(wPuddle * 1.15, 0.0, 0.96));',
            '}',
            'if (wSnowCover > 0.01) {',
            '  roughnessFactor = mix(roughnessFactor, 0.78, wSnowCover);',
            '}',
            'if (wIce > 0.10) {',
            '  roughnessFactor = mix(roughnessFactor, 0.10, clamp(wIce * 0.95, 0.0, 0.92));',
            '}',
            '#ifdef USE_MAP',
            'if (uHasHydro > 0.5) {',
            '  vec4 hSampleR = texture2D(uHydroMask, vUv);',
            '  if (hSampleR.g > 0.12) {',
            '    float swashR = 0.82 + 0.18 * sin(uTime * 1.35 + vTerrainWorldPos.x * 0.08 + vTerrainWorldPos.z * 0.07);',
            '    float wetR = clamp(hSampleR.b * swashR * 1.3, 0.0, 1.0);',
            '    roughnessFactor = mix(roughnessFactor, mix(0.95, 0.18, wetR), hSampleR.g);',
            '  } else if (hSampleR.b > 0.20 && hSampleR.r < 0.45) {',
            '    // Roca costera mojada con ligero brillo especular',
            '    roughnessFactor = mix(roughnessFactor, 0.36, clamp(hSampleR.b * 0.85, 0.0, 1.0));',
            '  }',
            '} else if (uHasWater > 0.5) {',
            '  float wMaskR = texture2D(uWaterMask, vUv).r;',
            '  if (wMaskR > 0.15) {',
            '    float rip = 0.03 * sin(vTerrainWorldPos.x * 0.9 + uTime * 2.1) * cos(vTerrainWorldPos.z * 0.85 - uTime * 1.7);',
            '    roughnessFactor = mix(roughnessFactor, clamp(0.11 + rip, 0.06, 0.22), wMaskR);',
            '  }',
            '}',
            '#endif'
          ].join('\n')
        );
    };

    const terrainMesh = new THREE.Mesh(geo, mat);
    terrainMesh.name = 'TerrainMesh';
    terrainMesh.receiveShadow = true;

    // Construir lámina de Agua 3D Animada independiente sobre los lechos excavados (solo si el sector tiene agua)
    const waterCtrl = (hydrology && hydrology.hasWater)
      ? buildWaterSurface3D(projection, elevationSampler, hydrology)
      : null;

    return {
      mesh: terrainMesh,
      waterMesh: waterCtrl ? waterCtrl.mesh : null,
      updateRelief: function (newSampler) {
        applyElevationToTerrain(geo, newSampler, terrainClass);
        if (waterCtrl) waterCtrl.updateRelief(newSampler);
      },
      updateTime: function (elapsedSec) {
        customUniforms.uTime.value = elapsedSec;
        if (waterCtrl) waterCtrl.updateTime(elapsedSec);
      },
      updateSun: function (sunDir, horizonColor, sunColor) {
        if (sunDir) customUniforms.uSunDir.value.copy(sunDir);
        if (horizonColor) customUniforms.uSkyColWeather.value.copy(horizonColor);
        if (waterCtrl) waterCtrl.updateSun(sunDir, horizonColor, sunColor);
      },
      setRainWetness: function (wetAmt) {
        customUniforms.uRainWetness.value = Math.max(0, Math.min(1, Number(wetAmt) || 0));
      },
      setWeatherSurface: function (payload, skyColor) {
        if (!payload) return;
        customUniforms.uRainWetness.value = payload.wetness;
        customUniforms.uPuddleLevel.value = payload.puddleLevel;
        customUniforms.uSnowLevel.value = payload.snowLevel;
        customUniforms.uIceLevel.value = payload.iceLevel;
        customUniforms.uRainIntensity.value = payload.rainIntensity;
        customUniforms.uAirTempC.value = payload.airTempC;
        customUniforms.uWindDir2.value.set(payload.windDirX, payload.windDirZ);
        customUniforms.uElevMin.value = payload.elevMin;
        customUniforms.uElevMax.value = payload.elevMax;
        customUniforms.uElevBase.value = payload.elevBase;
        if (skyColor) customUniforms.uSkyColWeather.value.copy(skyColor);
      },
      setWaterVisible: function (enabled) {
        if (waterCtrl) waterCtrl.mesh.visible = Boolean(enabled);
      },
      setWireframe: function (enabled) {
        mat.wireframe = enabled;
      },
      dispose: function () {
        customUniforms.uDetailMap.value = null;
        customUniforms.uRockMap.value = null;
        customUniforms.uSandMap.value = null;
        customUniforms.uGrassMap.value = null;
        customUniforms.uWaterMask.value = null;
        customUniforms.uHydroMask.value = null;
        customUniforms.uLandcoverMask.value = null;
        if (waterCtrl && waterCtrl.mesh) {
          if (waterCtrl.mesh.geometry) waterCtrl.mesh.geometry.dispose();
          if (waterCtrl.mesh.material) waterCtrl.mesh.material.dispose();
        }
      }
    };
  }

  /**
   * Construye una malla 3D ligera (solo quads sobre celdas con agua) con shader GLSL realista:
   * - Olas direccionales multi-octava diferenciadas por tipo (Mar, Lago/Pantano, Río/Canal, Piscina)
   * - Absorción por profundidad Beer-Lambert (turquesa cristalino en orilla -> azul marino profundo)
   * - Oleaje rompiente (swash) animado con líneas de espuma entrando hacia la playa y espigones
   * - Reflexión Fresnel del cielo + camino de destellos solares en vivo
   */
  function buildWaterSurface3D(projection, elevationSampler, hydrology) {
    const N = hydrology.gridSize;
    const b = projection.bounds;
    const cellSize = b.sizeMeters / (N - 1);
    const typeGrid = hydrology.typeGrid;
    const waterElevGrid = hydrology.waterElevGrid;
    const carveGrid = hydrology.carveDepthGrid;
    const distToDry = hydrology.distToDry;
    const isWater = GW.Sources.Hydrology.isWaterClass;

    const vertIndexMap = new Int32Array(N * N);
    vertIndexMap.fill(-1);
    const cellIndices = [];
    const positions = [];
    const waterMeta = []; // vec4: x=depth, y=distToShore, z=waterClass(1..5), w=rawWaterElev
    const indices = [];

    function getOrAddVert(r, c) {
      const gi = r * N + c;
      if (vertIndexMap[gi] !== -1) return vertIndexMap[gi];

      const wx = b.minX + c * cellSize;
      const wz = b.minZ + r * cellSize;

      let wRaw = waterElevGrid[gi];
      let cls = typeGrid[gi];
      let depth = carveGrid[gi];
      let dShore = distToDry[gi];

      if (!isWater(cls)) {
        let sumE = 0, cnt = 0, bestCls = 1;
        for (let dr = -1; dr <= 1; dr++) {
          const rr = r + dr;
          if (rr < 0 || rr >= N) continue;
          for (let dc = -1; dc <= 1; dc++) {
            const cc = c + dc;
            if (cc < 0 || cc >= N) continue;
            const ni = rr * N + cc;
            if (isWater(typeGrid[ni])) {
              sumE += waterElevGrid[ni];
              cnt++;
              bestCls = typeGrid[ni];
            }
          }
        }
        wRaw = cnt > 0 ? (sumE / cnt) : elevationSampler.getRawElevation(wx, wz);
        cls = bestCls;
        depth = 0.04;
        dShore = 0.0;
      }

      const wy = elevationSampler.rawToSceneY(wRaw);
      const vIdx = cellIndices.length;
      vertIndexMap[gi] = vIdx;
      cellIndices.push(gi);
      positions.push(wx, wy, wz);
      waterMeta.push(depth, dShore, cls, wRaw);
      return vIdx;
    }

    for (let r = 0; r < N - 1; r++) {
      for (let c = 0; c < N - 1; c++) {
        const i00 = r * N + c;
        const i10 = r * N + c + 1;
        const i01 = (r + 1) * N + c;
        const i11 = (r + 1) * N + c + 1;

        const wCnt =
          (isWater(typeGrid[i00]) ? 1 : 0) +
          (isWater(typeGrid[i10]) ? 1 : 0) +
          (isWater(typeGrid[i01]) ? 1 : 0) +
          (isWater(typeGrid[i11]) ? 1 : 0);

        if (wCnt === 0) continue;

        const v00 = getOrAddVert(r, c);
        const v10 = getOrAddVert(r, c + 1);
        const v01 = getOrAddVert(r + 1, c);
        const v11 = getOrAddVert(r + 1, c + 1);

        indices.push(v00, v01, v10, v10, v01, v11);
      }
    }

    if (indices.length === 0) return null;

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('aWaterMeta', new THREE.Float32BufferAttribute(waterMeta, 4));
    geo.setIndex(indices);

    const uniforms = {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0.4, 0.75, 0.5).normalize() },
      uSkyColor: { value: new THREE.Color(0xc7e2f8) },
      uSunColor: { value: new THREE.Color(0xfff5d6) }
    };

    const mat = new THREE.ShaderMaterial({
      uniforms: uniforms,
      transparent: true,
      depthWrite: false,
      side: THREE.FrontSide,
      vertexShader: [
        'attribute vec4 aWaterMeta;',
        'uniform float uTime;',
        'varying vec3 vWorldPos;',
        'varying vec4 vMeta;',
        'varying float vWaveCrest;',
        'void main() {',
        '  vMeta = aWaterMeta;',
        '  vec3 p = position;',
        '  float waveAmp = (aWaterMeta.z < 1.5) ? 0.13 : ((aWaterMeta.z < 2.5) ? 0.04 : 0.05);',
        '  float shoreDamp = clamp(aWaterMeta.y * 0.22, 0.0, 1.0);',
        '  float g1 = sin(p.x * 0.24 + p.z * 0.16 + uTime * 1.65);',
        '  float g2 = sin(p.x * -0.19 + p.z * 0.31 - uTime * 1.35) * 0.65;',
        '  float g3 = cos((p.x + p.z) * 0.48 + uTime * 2.15) * 0.35;',
        '  float hOff = (g1 + g2 + g3) * 0.55 * waveAmp * shoreDamp;',
        '  p.y += hOff;',
        '  vWaveCrest = clamp((g1 + g2) * 0.5, 0.0, 1.0) * shoreDamp;',
        '  vec4 wp = modelMatrix * vec4(p, 1.0);',
        '  vWorldPos = wp.xyz;',
        '  gl_Position = projectionMatrix * viewMatrix * wp;',
        '}'
      ].join('\n'),
      fragmentShader: [
        'uniform float uTime;',
        'uniform vec3 uSunDir;',
        'uniform vec3 uSkyColor;',
        'uniform vec3 uSunColor;',
        'varying vec3 vWorldPos;',
        'varying vec4 vMeta;',
        'varying float vWaveCrest;',
        'void main() {',
        '  float depth = vMeta.x;',
        '  float dShore = vMeta.y;',
        '  float wType = vMeta.z;',
        '  vec2 p = vWorldPos.xz;',
        '  float spd = (wType > 2.5 && wType < 3.5) ? 2.75 : 1.55;',
        '  // 5 octavas de oleaje/rizado para reflejos solares hiper-realistas',
        '  float w1 = sin(p.x * 0.42 + p.y * 0.28 + uTime * spd);',
        '  float w2 = cos(p.x * 0.88 - p.y * 0.74 - uTime * (spd * 0.82));',
        '  float w3 = sin((p.x - p.y) * 1.75 + uTime * (spd * 1.32));',
        '  float w4 = cos((p.x * 2.8 + p.y * 2.3) - uTime * (spd * 1.85));',
        '  float w5 = sin((p.x * -4.2 + p.y * 3.7) + uTime * (spd * 2.2));',
        '  float nAmp = (wType < 1.5) ? 0.115 : ((wType < 2.5) ? 0.062 : 0.082);',
        '  float nx = (w1 * 0.42 + w3 * 0.28 + w4 * 0.18 + w5 * 0.12) * nAmp;',
        '  float nz = (w2 * 0.42 - w3 * 0.26 + w4 * 0.18 - w5 * 0.14) * nAmp;',
        '  vec3 N = normalize(vec3(nx, 1.0, nz));',
        '  vec3 V = normalize(cameraPosition - vWorldPos);',
        '  vec3 L = normalize(uSunDir);',
        '  // Paletas físicas Beer-Lambert: 1=Mar, 2=Lago/Pantano, 3=Río/Canal, 5=Piscina',
        '  vec3 shallowCol = vec3(0.14, 0.64, 0.62);',
        '  vec3 deepCol    = vec3(0.02, 0.14, 0.29);',
        '  if (wType > 1.5 && wType < 2.5) {',
        '    shallowCol = vec3(0.15, 0.47, 0.43);',
        '    deepCol    = vec3(0.04, 0.18, 0.24);',
        '  } else if (wType > 2.5 && wType < 3.5) {',
        '    shallowCol = vec3(0.18, 0.44, 0.37);',
        '    deepCol    = vec3(0.07, 0.23, 0.22);',
        '  } else if (wType > 4.5) {',
        '    shallowCol = vec3(0.16, 0.82, 0.92);',
        '    deepCol    = vec3(0.05, 0.54, 0.78);',
        '  }',
        '  float depthFactor = clamp(depth / 3.1, 0.0, 1.0);',
        '  vec3 waterCol = mix(shallowCol, deepCol, pow(depthFactor, 0.68));',
        '  // Dispersión subsuperficial turquesa en crestas de olas iluminadas por el sol',
        '  float sss = vWaveCrest * max(L.y, 0.0) * (wType < 1.5 ? 0.16 : 0.05);',
        '  waterCol += vec3(0.08, 0.48, 0.46) * sss;',
        '  // Reflexión Fresnel del cielo',
        '  float fresnel = pow(1.0 - max(dot(N, V), 0.0), 4.2);',
        '  fresnel = clamp(0.08 + fresnel * 0.80, 0.08, 0.88);',
        '  vec3 col = mix(waterCol, uSkyColor * 0.96, fresnel);',
        '  // Doble destello solar: halo amplio + chispa afilada sobre el rizado',
        '  vec3 H = normalize(L + V);',
        '  float sunVis = 0.45 + 0.55 * max(L.y, 0.0);',
        '  float specBroad = pow(max(dot(N, H), 0.0), 36.0) * 0.26 * sunVis;',
        '  float specSharp = pow(max(dot(N, H), 0.0), 190.0) * 1.45 * sunVis;',
        '  col += uSunColor * (specBroad + specSharp);',
        '  // Oleaje rompiente (swash) con líneas de espuma entrando hacia la orilla/playa',
        '  float foamBand = (wType < 1.5) ? 5.2 : 1.9;',
        '  float shoreEdge = 1.0 - smoothstep(0.10, foamBand, dShore);',
        '  float swashWave = sin(dShore * 1.85 - uTime * 2.25 + w1 * 1.4) * 0.5 + 0.5;',
        '  float swashLine = smoothstep(0.62, 0.94, swashWave) * shoreEdge * (wType < 1.5 ? 0.72 : 0.30);',
        '  float edgeContact = (1.0 - smoothstep(0.05, 1.35, dShore)) * (0.55 + 0.45 * sin(p.x * 1.7 + p.y * 1.4 - uTime * 2.6));',
        '  float whitecap = smoothstep(0.74, 0.96, vWaveCrest * 0.7 + w3 * 0.35) * (wType < 1.5 ? 0.24 : 0.0);',
        '  float foamAmt = clamp(swashLine + edgeContact * (wType < 1.5 ? 0.65 : 0.34) + whitecap, 0.0, 0.92);',
        '  col = mix(col, vec3(0.95, 0.98, 1.0), foamAmt);',
        '  float alpha = clamp(mix(0.32, 0.89, depthFactor) + fresnel * 0.26 + foamAmt * 0.40, 0.24, 0.95);',
        '  alpha *= smoothstep(0.015, 0.18, depth);',
        '  gl_FragColor = vec4(col, alpha);',
        '}'
      ].join('\n')
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'WaterSurface3D';
    mesh.renderOrder = 2;

    return {
      mesh: mesh,
      updateTime: function (t) {
        uniforms.uTime.value = t;
      },
      updateSun: function (sunDir, horizonColor, sunColor) {
        if (sunDir) uniforms.uSunDir.value.copy(sunDir);
        if (horizonColor) uniforms.uSkyColor.value.copy(horizonColor);
        if (sunColor) uniforms.uSunColor.value.copy(sunColor);
      },
      updateRelief: function (newSampler) {
        const pos = geo.attributes.position;
        const meta = geo.attributes.aWaterMeta;
        for (let i = 0; i < pos.count; i++) {
          const wRaw = meta.getW(i);
          pos.setY(i, newSampler.rawToSceneY(wRaw));
        }
        pos.needsUpdate = true;
      }
    };
  }

  function getSharedRockAssets() {
    if (sharedRockGeo && sharedRockMat) {
      return { geo: sharedRockGeo, mat: sharedRockMat };
    }
    const geo = new THREE.DodecahedronGeometry(1.0, 1);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const n = 0.82 + 0.28 * Math.sin(x * 3.7 + y * 2.9) * Math.cos(z * 4.1 - y * 2.1);
      const flatY = y < 0 ? 0.58 : 0.78;
      pos.setXYZ(i, x * n * 1.15, y * n * flatY, z * n * 0.96);
    }
    geo.computeVertexNormals();
    geo.userData.shared = true;

    const shared = GW.Builders.SurfacePbr.getSharedEnvironmentTextures();
    const mat = new THREE.MeshStandardMaterial({
      map: shared.rockCliffMap || shared.groundDetailMap,
      roughness: 0.93,
      metalness: 0.04
    });
    mat.userData.shared = true;

    sharedRockGeo = geo;
    sharedRockMat = mat;
    return { geo: geo, mat: mat };
  }

  /**
   * Genera rocas y peñascos 3D en laderas escarpadas y costas rocosas (GPU InstancedMesh)
   * junto con sus colisionadores sólidos para 1ª persona y conducción.
   */
  function buildTerrainRocksGroup(projection, elevationSampler, hydrology, buildings, streets) {
    const group = new THREE.Group();
    group.name = 'TerrainRocksGroup';

    const maxRocks = GW.CONFIG.MAX_ROCKS || 140;
    const b = projection.bounds;
    const step = 9.5;
    const rocks = [];

    const bBoxes = (buildings || []).map(function (bld) {
      const bb = GW.Geo.computeBBoxXZ(bld.outerRing);
      return { minX: bb.minX - 2.0, maxX: bb.maxX + 2.0, minZ: bb.minZ - 2.0, maxZ: bb.maxZ + 2.0, ring: bld.outerRing };
    });

    function isNearBuilding(x, z) {
      for (let i = 0; i < bBoxes.length; i++) {
        const bb = bBoxes[i];
        if (x >= bb.minX && x <= bb.maxX && z >= bb.minZ && z <= bb.maxZ) {
          if (GW.Geo.pointInPolygonXZ(x, z, bb.ring)) return true;
        }
      }
      return false;
    }

    function isNearStreet(x, z) {
      const sList = streets || [];
      for (let i = 0; i < sList.length; i++) {
        const st = sList[i];
        const pts = st.points;
        if (!pts || pts.length < 2) continue;
        const pad = (st.width || 5) * 0.5 + 2.2;
        const padSq = pad * pad;
        for (let k = 0; k < pts.length - 1; k++) {
          const ax = pts[k].x, az = pts[k].z, bx = pts[k + 1].x, bz = pts[k + 1].z;
          const abx = bx - ax, abz = bz - az;
          const lSq = abx * abx + abz * abz;
          let t = lSq > 1e-6 ? ((x - ax) * abx + (z - az) * abz) / lSq : 0;
          t = t < 0 ? 0 : (t > 1 ? 1 : t);
          const dx = x - (ax + abx * t);
          const dz = z - (az + abz * t);
          if (dx * dx + dz * dz <= padSq) return true;
        }
      }
      return false;
    }

    function hash2(x, z) {
      const n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
      return n - Math.floor(n);
    }

    const hGridSize = hydrology ? hydrology.gridSize : 0;
    const hTypeGrid = hydrology ? hydrology.typeGrid : null;
    const hDistWater = hydrology ? hydrology.distToWater : null;

    function getHydroAt(x, z) {
      if (!hydrology || !hTypeGrid) return { cls: 0, dWater: 999 };
      const u = (x - b.minX) / b.sizeMeters;
      const v = (z - b.minZ) / b.sizeMeters;
      if (u < 0 || u > 1 || v < 0 || v > 1) return { cls: 0, dWater: 999 };
      const c = Math.min(hGridSize - 1, Math.max(0, Math.round(u * (hGridSize - 1))));
      const r = Math.min(hGridSize - 1, Math.max(0, Math.round(v * (hGridSize - 1))));
      const idx = r * hGridSize + c;
      return { cls: hTypeGrid[idx], dWater: hDistWater ? hDistWater[idx] : 999 };
    }

    const minDistSq = 4.6 * 4.6;
    for (let wz = b.minZ + 6; wz <= b.maxZ - 6; wz += step) {
      for (let wx = b.minX + 6; wx <= b.maxX - 6; wx += step) {
        if (rocks.length >= maxRocks) break;
        const h1 = hash2(wx, wz);
        const h2 = hash2(wx + 19.3, wz - 7.1);
        const jx = wx + (h1 - 0.5) * (step * 0.72);
        const jz = wz + (h2 - 0.5) * (step * 0.72);

        if (hydrology && hydrology.isWaterXZ && hydrology.isWaterXZ(jx, jz)) continue;
        const hy = getHydroAt(jx, jz);
        // No poner rocas sobre playas de arena
        if (hy.cls === 4) continue;

        // Medir pendiente real local
        const hL = elevationSampler.getRawElevation(jx - 2.5, jz);
        const hR = elevationSampler.getRawElevation(jx + 2.5, jz);
        const hU = elevationSampler.getRawElevation(jx, jz - 2.5);
        const hD = elevationSampler.getRawElevation(jx, jz + 2.5);
        const slope = Math.hypot((hR - hL) / 5.0, (hD - hU) / 5.0);

        const isRockyCoast = hy.dWater > 0.6 && hy.dWater < 7.5 && hy.cls === 0;
        const isSteepHill = slope >= 0.30;
        if (!isRockyCoast && !isSteepHill) continue;

        const prob = isRockyCoast ? 0.52 : Math.min(0.72, (slope - 0.26) * 1.45);
        if (hash2(jx * 1.3, jz * 1.7) > prob) continue;

        if (isNearBuilding(jx, jz) || isNearStreet(jx, jz)) continue;
        if (elevationSampler.getDeckSceneY && elevationSampler.getDeckSceneY(jx, jz) !== null) continue;

        let tooClose = false;
        for (let k = 0; k < rocks.length; k++) {
          const dx = jx - rocks[k].x, dz = jz - rocks[k].z;
          if (dx * dx + dz * dz < minDistSq) { tooClose = true; break; }
        }
        if (tooClose) continue;

        const h3 = hash2(jx * 3.1, jz * 2.3);
        const baseR = isRockyCoast ? (0.75 + h3 * 1.15) : (0.95 + h3 * 1.75);
        rocks.push({
          x: jx,
          z: jz,
          rx: baseR * (0.85 + h1 * 0.45),
          ry: baseR * (0.55 + h2 * 0.45),
          rz: baseR * (0.80 + h3 * 0.45),
          colliderR: baseR * 0.78,
          yaw: h1 * Math.PI * 2,
          tiltX: (h2 - 0.5) * 0.35,
          tiltZ: (h3 - 0.5) * 0.35,
          coastal: isRockyCoast
        });
      }
      if (rocks.length >= maxRocks) break;
    }

    const colliders = rocks.map(function (r) {
      return { x: r.x, z: r.z, radius: r.colliderR, kind: 'rock' };
    });

    if (rocks.length === 0) {
      return {
        group: group,
        count: 0,
        colliders: [],
        updateRelief: function () {}
      };
    }

    const rockAssets = getSharedRockAssets();
    const mesh = new THREE.InstancedMesh(rockAssets.geo, rockAssets.mat, rocks.length);
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    const dummy = new THREE.Object3D();
    const col = new THREE.Color();

    function updatePositions(sampler) {
      for (let i = 0; i < rocks.length; i++) {
        const r = rocks[i];
        const gy = sampler.getSceneY(r.x, r.z);
        dummy.position.set(r.x, gy + r.ry * 0.22, r.z);
        dummy.rotation.set(r.tiltX, r.yaw, r.tiltZ);
        dummy.scale.set(r.rx, r.ry, r.rz);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);

        const shade = 0.76 + ((i * 29) % 10) * 0.032;
        if (r.coastal) {
          col.setRGB(0.68 * shade, 0.67 * shade, 0.64 * shade);
        } else {
          col.setRGB(0.78 * shade, 0.73 * shade, 0.64 * shade);
        }
        mesh.setColorAt(i, col);
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }

    updatePositions(elevationSampler);
    group.add(mesh);

    let lastRockSnow = -1;
    function setSnowLevel(snowLvl) {
      const s = Math.max(0, Math.min(1, Number(snowLvl) || 0));
      if (Math.abs(s - lastRockSnow) < 0.04) return;
      lastRockSnow = s;
      for (let i = 0; i < rocks.length; i++) {
        const r = rocks[i];
        const shade = 0.76 + ((i * 29) % 10) * 0.032;
        const baseR = (r.coastal ? 0.68 : 0.78) * shade;
        const baseG = (r.coastal ? 0.67 : 0.73) * shade;
        const baseB = (r.coastal ? 0.64 : 0.64) * shade;
        const dust = s * (r.coastal ? 0.45 : 0.78);
        col.setRGB(
          baseR + (0.92 - baseR) * dust,
          baseG + (0.95 - baseG) * dust,
          baseB + (0.99 - baseB) * dust
        );
        mesh.setColorAt(i, col);
      }
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }

    return {
      group: group,
      count: rocks.length,
      colliders: colliders,
      updateRelief: updatePositions,
      setSnowLevel: setSnowLevel
    };
  }

  function applyElevationToTerrain(geo, elevationSampler, terrainClass) {
    const pos = geo.attributes.position;
    const meta = new Float32Array(pos.count * 3);
    const sampleShape = (GW.World && GW.World.SurfaceWeather)
      ? GW.World.SurfaceWeather.sampleTerrainShape
      : null;

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      pos.setY(i, elevationSampler.getSceneY(x, z));
      if (sampleShape) {
        const sh = sampleShape(x, z, elevationSampler);
        meta[i * 3]     = sh.rawElev;
        meta[i * 3 + 1] = sh.localLow;
      } else {
        meta[i * 3]     = elevationSampler.getRawElevation(x, z);
        meta[i * 3 + 1] = 0;
      }
      const tId = (terrainClass && terrainClass.queryAtXZ) ? terrainClass.queryAtXZ(x, z) : 0;
      meta[i * 3 + 2] = (tId === 1) ? 1.0 : 0.0;
    }
    pos.needsUpdate = true;
    geo.setAttribute('aWeatherMeta', new THREE.BufferAttribute(meta, 3));
    geo.computeVertexNormals();
  }

  /**
   * Cúpula celeste atmosférica (GLSL) con degradado solar, disco solar y capa de nubes procedurales en movimiento.
   */
  function buildSkyDome() {
    const uniforms = {
      uTime: { value: 0 },
      uTopColor: { value: new THREE.Color(0x2563eb) },
      uHorizonColor: { value: new THREE.Color(0xc7e2f8) },
      uGroundColor: { value: new THREE.Color(0x8899aa) },
      uSunDir: { value: new THREE.Vector3(0.4, 0.7, 0.5).normalize() },
      uMoonDir: { value: new THREE.Vector3(-0.4, 0.5, -0.5).normalize() },
      uSunColor: { value: new THREE.Color(0xfff5d6) },
      uCloudColor: { value: new THREE.Color(0xffffff) },
      uCloudCover: { value: 0.25 },
      uNightAmt: { value: 0.0 },
      uSunVis: { value: 1.0 },
      uWindDir: { value: new THREE.Vector2(0.008, 0.003) },
      uFlash: { value: 0.0 }
    };

    const mat = new THREE.ShaderMaterial({
      uniforms: uniforms,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: [
        'varying vec3 vWorldDir;',
        'void main() {',
        '  vWorldDir = normalize(position);',
        '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
        '}'
      ].join('\n'),
      fragmentShader: [
        'uniform float uTime;',
        'uniform vec3 uTopColor;',
        'uniform vec3 uHorizonColor;',
        'uniform vec3 uGroundColor;',
        'uniform vec3 uSunDir;',
        'uniform vec3 uMoonDir;',
        'uniform vec3 uSunColor;',
        'uniform vec3 uCloudColor;',
        'uniform float uCloudCover;',
        'uniform float uNightAmt;',
        'uniform float uSunVis;',
        'uniform vec2 uWindDir;',
        'uniform float uFlash;',
        'varying vec3 vWorldDir;',
        'float hash(vec2 p) {',
        '  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);',
        '}',
        'float noise(vec2 p) {',
        '  vec2 i = floor(p);',
        '  vec2 f = fract(p);',
        '  f = f * f * (3.0 - 2.0 * f);',
        '  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),',
        '             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);',
        '}',
        'float fbm(vec2 p) {',
        '  float v = 0.0;',
        '  float a = 0.5;',
        '  for (int i = 0; i < 4; i++) {',
        '    v += a * noise(p);',
        '    p = p * 2.04 + vec2(13.1, 7.7);',
        '    a *= 0.5;',
        '  }',
        '  return v;',
        '}',
        'void main() {',
        '  vec3 d = normalize(vWorldDir);',
        '  float h = d.y;',
        '  vec3 sky = h >= 0.0',
        '    ? mix(uHorizonColor, uTopColor, pow(clamp(h, 0.0, 1.0), 0.52))',
        '    : mix(uHorizonColor, uGroundColor, clamp(-h * 4.0, 0.0, 1.0));',
        '  vec3 sunN = normalize(uSunDir);',
        '  float sunAmt = max(dot(d, sunN), 0.0);',
        '  float sunMask = uSunVis * (1.0 - uCloudCover * 0.80);',
        '  sky += uSunColor * pow(sunAmt, 16.0) * 0.28 * sunMask;',
        '  sky += uSunColor * smoothstep(0.9982, 0.9995, sunAmt) * 1.35 * sunMask;',
        '  // Noche: estrellas procedurales y disco lunar (tapados si el cielo está nublado)',
        '  if (uNightAmt > 0.05 && h > 0.04) {',
        '    vec3 moonN = normalize(uMoonDir);',
        '    float moonAmt = max(dot(d, moonN), 0.0);',
        '    float clearNight = uNightAmt * (1.0 - uCloudCover * 0.88);',
        '    sky += vec3(0.68, 0.78, 0.96) * pow(moonAmt, 36.0) * 0.22 * clearNight;',
        '    sky += vec3(0.92, 0.95, 1.0) * smoothstep(0.9988, 0.9994, moonAmt) * 0.95 * clearNight;',
        '    vec2 starGrid = floor((d.xz / (h + 0.35)) * 175.0);',
        '    float starRnd = hash(starGrid);',
        '    if (starRnd > 0.9945) {',
        '      float twinkle = 0.65 + 0.35 * sin(uTime * 2.4 + starRnd * 90.0);',
        '      sky += vec3(0.85, 0.92, 1.0) * twinkle * clearNight * smoothstep(0.06, 0.28, h) * 0.95;',
        '    }',
        '  }',
        '  // Capa de nubes real modulada por cobertura nubosa y viento',
        '  if (h > 0.02 && uCloudCover > 0.03) {',
        '    vec2 cloudUv = d.xz / (h + 0.22) * 1.35 + uWindDir * uTime;',
        '    float n = fbm(cloudUv);',
        '    float lowThr = mix(0.76, 0.20, uCloudCover);',
        '    float hiThr = lowThr + mix(0.16, 0.32, uCloudCover);',
        '    float cloud = smoothstep(lowThr, hiThr, n) * smoothstep(0.02, 0.22, h);',
        '    vec3 cCol = mix(uCloudColor * 0.80, uSunColor, pow(sunAmt, 4.0) * 0.42 * (1.0 - uCloudCover * 0.55) * uSunVis);',
        '    float opacity = mix(0.45, 0.94, uCloudCover);',
        '    sky = mix(sky, cCol, cloud * opacity);',
        '  }',
        '  if (uFlash > 0.01) {',
        '    sky += vec3(0.70, 0.78, 0.95) * uFlash * 0.55;',
        '  }',
        '  gl_FragColor = vec4(sky, 1.0);',
        '}'
      ].join('\n')
    });

    const geo = new THREE.SphereGeometry(1800, 32, 20);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'SkyDome';
    mesh.renderOrder = -10;

    return {
      mesh: mesh,
      updateTime: function (elapsedSec) {
        uniforms.uTime.value = elapsedSec;
      },
      setLightningFlash: function (flashAmt) {
        uniforms.uFlash.value = Math.max(0, Math.min(1, flashAmt || 0));
      },
      updateSun: function (sunDirVec3, solarOrHour, weatherState) {
        uniforms.uSunDir.value.copy(sunDirVec3).normalize();
        const w = weatherState || {};
        const cloud = Number.isFinite(w.cloudCover) ? Math.max(0, Math.min(1, w.cloudCover)) : 0.22;
        const rain = Number.isFinite(w.rainIntensity) ? Math.max(0, Math.min(1, w.rainIntensity)) : 0;
        const fog = Number.isFinite(w.fogFactor) ? Math.max(0, Math.min(1, w.fogFactor)) : 0;

        let dayCurve, duskFactor, nightAmt;
        if (solarOrHour && typeof solarOrHour === 'object') {
          dayCurve = solarOrHour.daylight;
          duskFactor = solarOrHour.twilight;
          nightAmt = solarOrHour.nightIntensity;
          if (solarOrHour.moonDir) uniforms.uMoonDir.value.copy(solarOrHour.moonDir).normalize();
          uniforms.uSunVis.value = Math.max(0, Math.min(1, (solarOrHour.elevationDeg + 2.0) / 8.0));
        } else {
          const hour = Number.isFinite(solarOrHour) ? solarOrHour : 12;
          const t = Math.max(0, Math.min(1, (hour - 6.0) / 15.5));
          dayCurve = Math.sin(t * Math.PI);
          duskFactor = 1.0 - Math.min(1.0, dayCurve * 1.8);
          nightAmt = Math.max(0, Math.min(1, 1.0 - dayCurve * 2.2));
          uniforms.uSunVis.value = dayCurve > 0.02 ? 1.0 : 0.0;
        }

        // Velocidad de nubes según el viento meteorológico
        const windKmh = Number.isFinite(w.windSpeedKmh) ? w.windSpeedKmh : 10;
        const windRad = ((Number.isFinite(w.windDirDeg) ? w.windDirDeg : 240) + 180) * (Math.PI / 180);
        const driftSpd = 0.003 + Math.min(0.024, windKmh * 0.00045);
        uniforms.uWindDir.value.set(Math.sin(windRad) * driftSpd, -Math.cos(windRad) * driftSpd);
        uniforms.uCloudCover.value = cloud;
        uniforms.uNightAmt.value = nightAmt;

        // Colores base según ciclo solar real 24h
        const topCol = new THREE.Color().setHSL(0.60, 0.56, 0.03 + dayCurve * 0.41);
        const horizCol = new THREE.Color().setHSL(
          0.56 - duskFactor * 0.45 * (1 - cloud * 0.65),
          0.38 + duskFactor * 0.34 * (1 - cloud * 0.70),
          0.06 + dayCurve * 0.68
        );
        const sunCol = new THREE.Color().setHSL(0.10 - duskFactor * 0.04, 0.90, 0.58 + dayCurve * 0.36);
        const cloudCol = new THREE.Color().setHSL(0.08, duskFactor * 0.38 * (1 - cloud * 0.5), 0.14 + dayCurve * 0.80);

        // Desaturar y oscurecer el cielo/nubes según nubosidad, niebla o lluvia real
        const gloom = Math.min(1, cloud * 0.55 + rain * 0.50 + fog * 0.40);
        const overcastTop = new THREE.Color().setHSL(0.59, 0.14, 0.07 + dayCurve * 0.46 - rain * 0.16);
        const overcastHor = new THREE.Color().setHSL(0.58, 0.10, 0.09 + dayCurve * 0.58 - rain * 0.14 + fog * 0.10);
        const stormCloud = new THREE.Color().setHSL(0.60, 0.12, 0.09 + dayCurve * 0.42 - rain * 0.18);

        topCol.lerp(overcastTop, gloom * 0.82);
        horizCol.lerp(overcastHor, gloom * 0.86);
        cloudCol.lerp(stormCloud, Math.min(1, rain * 0.75 + cloud * 0.45));

        uniforms.uTopColor.value.copy(topCol);
        uniforms.uHorizonColor.value.copy(horizCol);
        uniforms.uSunColor.value.copy(sunCol);
        uniforms.uCloudColor.value.copy(cloudCol);

        return {
          horizon: uniforms.uHorizonColor.value,
          top: uniforms.uTopColor.value,
          dayCurve: dayCurve,
          duskFactor: duskFactor,
          nightIntensity: nightAmt
        };
      }
    };
  }

  /**
   * Construye vegetación mediterránea realista en GPU (InstancedMesh):
   * - Árboles frondosos con 3 copas orgánicas solapadas + color real de la ortofoto PNOA
   * - Palmeras mediterráneas con tronco segmentado y 7 frondas arqueadas
   * - Arbustos y setos bajos
   * - Sombras de contacto suaves sobre el terreno
   */
  function buildVegetationGroup(vegData, elevationSampler) {
    const group = new THREE.Group();
    group.name = 'VegetationGroup';

    const trees = Array.isArray(vegData) ? vegData : ((vegData && vegData.trees) || []);
    const bushes = (!Array.isArray(vegData) && vegData && vegData.bushes) ? vegData.bushes : [];
    const shared = GW.Builders.SurfacePbr.getSharedEnvironmentTextures();

    const broadleaf = [];
    const palms = [];
    for (let i = 0; i < trees.length; i++) {
      if (trees[i].type === 'palm') palms.push(trees[i]);
      else broadleaf.push(trees[i]);
    }

    const updaters = [];
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    // Textura radial compartida globalmente para sombra de contacto bajo árboles (0 fugas VRAM)
    if (!sharedTreeShadowTex) {
      const shadowCanvas = document.createElement('canvas');
      shadowCanvas.width = 64; shadowCanvas.height = 64;
      const sCtx = shadowCanvas.getContext('2d');
      const sGrad = sCtx.createRadialGradient(32, 32, 4, 32, 32, 30);
      sGrad.addColorStop(0, 'rgba(10,16,12,0.38)');
      sGrad.addColorStop(1, 'rgba(10,16,12,0.0)');
      sCtx.fillStyle = sGrad;
      sCtx.fillRect(0, 0, 64, 64);
      sharedTreeShadowTex = new THREE.CanvasTexture(shadowCanvas);
      sharedTreeShadowTex.userData = { shared: true };
    }
    const contactShadowTex = sharedTreeShadowTex;

    // -----------------------------------------------------------------
    // 1. ÁRBOLES FRONDOSOS (tronco con corteza + 3 lóbulos de copa por árbol)
    // -----------------------------------------------------------------
    if (broadleaf.length > 0) {
      const trunkGeo = new THREE.CylinderGeometry(0.14, 0.30, 1.0, 7);
      trunkGeo.translate(0, 0.5, 0);
      const trunkMat = new THREE.MeshStandardMaterial({
        map: shared.barkMap,
        color: 0x8b735b,
        roughness: 0.94
      });

      // Geometría orgánica ligeramente perturbada para las copas
      const lobeGeo = createPerturbedCrownGeometry(1.0);
      const lobeMat = new THREE.MeshStandardMaterial({
        map: shared.foliageMap,
        roughness: 0.86,
        metalness: 0.0
      });

      const shadowGeo = new THREE.PlaneGeometry(1, 1);
      shadowGeo.rotateX(-Math.PI / 2);
      const shadowMat = new THREE.MeshBasicMaterial({
        map: contactShadowTex,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1
      });

      const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, broadleaf.length);
      const lobes = new THREE.InstancedMesh(lobeGeo, lobeMat, broadleaf.length * 3);
      const shadows = new THREE.InstancedMesh(shadowGeo, shadowMat, broadleaf.length);
      trunks.castShadow = true;
      lobes.castShadow = true;
      lobes.receiveShadow = true;

      const updateBroadleaf = function (sampler) {
        for (let i = 0; i < broadleaf.length; i++) {
          const t = broadleaf[i];
          const gy = sampler.getSceneY(t.x, t.z);
          const trunkH = t.height * 0.44;
          const baseYaw = (i * 2.39996) % (Math.PI * 2);

          // Sombra de contacto en suelo
          dummy.position.set(t.x, gy + 0.08, t.z);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(t.radius * 2.3, 1, t.radius * 2.3);
          dummy.updateMatrix();
          shadows.setMatrixAt(i, dummy.matrix);

          // Tronco
          dummy.position.set(t.x, gy - 0.15, t.z);
          dummy.rotation.set(((i % 5) - 2) * 0.025, baseYaw, (((i + 2) % 5) - 2) * 0.025);
          dummy.scale.set(1, trunkH, 1);
          dummy.updateMatrix();
          trunks.setMatrixAt(i, dummy.matrix);

          const baseR = t.color ? t.color.r : 0.25;
          const baseG = t.color ? t.color.g : 0.48;
          const baseB = t.color ? t.color.b : 0.20;

          // 3 lóbulos de copa (inferior más sombreado, central y superior más iluminado)
          const lobeDefs = [
            { ox: Math.cos(baseYaw) * t.radius * 0.34, oy: trunkH + t.radius * 0.42, oz: Math.sin(baseYaw) * t.radius * 0.34, sx: t.radius * 0.88, sy: t.radius * 0.72, shade: 0.84 },
            { ox: Math.cos(baseYaw + 2.2) * t.radius * 0.32, oy: trunkH + t.radius * 0.56, oz: Math.sin(baseYaw + 2.2) * t.radius * 0.32, sx: t.radius * 0.82, sy: t.radius * 0.76, shade: 0.96 },
            { ox: Math.cos(baseYaw + 4.3) * t.radius * 0.16, oy: trunkH + t.radius * 0.92, oz: Math.sin(baseYaw + 4.3) * t.radius * 0.16, sx: t.radius * 0.76, sy: t.radius * 0.68, shade: 1.08 }
          ];

          for (let l = 0; l < 3; l++) {
            const ld = lobeDefs[l];
            const idx = i * 3 + l;
            dummy.position.set(t.x + ld.ox, gy + ld.oy, t.z + ld.oz);
            dummy.rotation.set(l * 0.5, baseYaw + l * 1.4, l * 0.3);
            dummy.scale.set(ld.sx, ld.sy, ld.sx);
            dummy.updateMatrix();
            lobes.setMatrixAt(idx, dummy.matrix);

            color.setRGB(
              Math.min(1, baseR * ld.shade),
              Math.min(1, baseG * ld.shade),
              Math.min(1, baseB * ld.shade)
            );
            lobes.setColorAt(idx, color);
          }
        }
        trunks.instanceMatrix.needsUpdate = true;
        lobes.instanceMatrix.needsUpdate = true;
        shadows.instanceMatrix.needsUpdate = true;
        if (lobes.instanceColor) lobes.instanceColor.needsUpdate = true;
      };

      updateBroadleaf(elevationSampler);
      group.add(shadows, trunks, lobes);
      updaters.push(updateBroadleaf);
    }

    // -----------------------------------------------------------------
    // 2. PALMERAS MEDITERRÁNEAS (tronco esbelto + 7 frondas arqueadas)
    // -----------------------------------------------------------------
    if (palms.length > 0) {
      const palmTrunkGeo = new THREE.CylinderGeometry(0.14, 0.28, 1.0, 7, 4);
      palmTrunkGeo.translate(0, 0.5, 0);
      // Curvatura natural muy sutil del tronco
      const pPos = palmTrunkGeo.attributes.position;
      for (let k = 0; k < pPos.count; k++) {
        const y = pPos.getY(k);
        pPos.setX(k, pPos.getX(k) + Math.sin(y * Math.PI * 0.75) * 0.14);
      }
      palmTrunkGeo.computeVertexNormals();

      const palmTrunkMat = new THREE.MeshStandardMaterial({
        map: shared.barkMap,
        color: 0x9b866e,
        roughness: 0.95
      });

      const frondGeo = createPalmFrondGeometry();
      const frondMat = new THREE.MeshStandardMaterial({
        map: shared.foliageMap,
        roughness: 0.78,
        side: THREE.DoubleSide
      });

      const FRONDS_PER_PALM = 7;
      const pTrunks = new THREE.InstancedMesh(palmTrunkGeo, palmTrunkMat, palms.length);
      const pFronds = new THREE.InstancedMesh(frondGeo, frondMat, palms.length * FRONDS_PER_PALM);
      pTrunks.castShadow = true;
      pFronds.castShadow = true;
      pFronds.receiveShadow = true;

      const updatePalms = function (sampler) {
        for (let i = 0; i < palms.length; i++) {
          const p = palms[i];
          const gy = sampler.getSceneY(p.x, p.z);
          const trunkH = p.height * 0.85;
          const yaw = (i * 1.91) % (Math.PI * 2);

          dummy.position.set(p.x, gy - 0.15, p.z);
          dummy.rotation.set(0, yaw, 0);
          dummy.scale.set(1, trunkH, 1);
          dummy.updateMatrix();
          pTrunks.setMatrixAt(i, dummy.matrix);

          // Punta del tronco curvado en coordenadas mundo
          const tipLocalX = Math.sin(Math.PI * 0.75) * 0.14;
          const tipX = p.x + Math.cos(yaw) * tipLocalX;
          const tipZ = p.z - Math.sin(yaw) * tipLocalX;
          const tipY = gy + trunkH - 0.2;

          const baseR = p.color ? p.color.r : 0.28;
          const baseG = p.color ? p.color.g : 0.54;
          const baseB = p.color ? p.color.b : 0.22;

          for (let f = 0; f < FRONDS_PER_PALM; f++) {
            const fIdx = i * FRONDS_PER_PALM + f;
            const ang = yaw + (f / FRONDS_PER_PALM) * Math.PI * 2;
            const droop = (f % 2 === 0) ? 0.14 : -0.10;
            const frondLen = p.radius * (1.05 + (f % 3) * 0.12);

            dummy.position.set(tipX, tipY, tipZ);
            dummy.rotation.set(droop, ang, 0);
            dummy.scale.set(frondLen * 0.34, frondLen * 0.32, frondLen);
            dummy.updateMatrix();
            pFronds.setMatrixAt(fIdx, dummy.matrix);

            const shade = f % 2 === 0 ? 1.05 : 0.90;
            color.setRGB(Math.min(1, baseR * shade), Math.min(1, baseG * shade), Math.min(1, baseB * shade));
            pFronds.setColorAt(fIdx, color);
          }
        }
        pTrunks.instanceMatrix.needsUpdate = true;
        pFronds.instanceMatrix.needsUpdate = true;
        if (pFronds.instanceColor) pFronds.instanceColor.needsUpdate = true;
      };

      updatePalms(elevationSampler);
      group.add(pTrunks, pFronds);
      updaters.push(updatePalms);
    }

    // -----------------------------------------------------------------
    // 3. ARBUSTOS Y PARTERRES BAJOS
    // -----------------------------------------------------------------
    if (bushes.length > 0) {
      const bushGeo = createPerturbedCrownGeometry(0.85);
      const bushMat = new THREE.MeshStandardMaterial({
        map: shared.foliageMap,
        roughness: 0.92
      });
      const bushMesh = new THREE.InstancedMesh(bushGeo, bushMat, bushes.length);
      bushMesh.castShadow = true;
      bushMesh.receiveShadow = true;

      const updateBushes = function (sampler) {
        for (let i = 0; i < bushes.length; i++) {
          const b = bushes[i];
          const gy = sampler.getSceneY(b.x, b.z);
          dummy.position.set(b.x, gy + b.height * 0.35, b.z);
          dummy.rotation.set(0, (i * 1.37) % (Math.PI * 2), 0);
          dummy.scale.set(b.radius, b.height * 0.65, b.radius * (0.85 + (i % 3) * 0.12));
          dummy.updateMatrix();
          bushMesh.setMatrixAt(i, dummy.matrix);

          if (b.color) {
            color.setRGB(b.color.r * 0.95, b.color.g * 1.02, b.color.b * 0.90);
          } else {
            color.setHSL(0.28, 0.38, 0.30);
          }
          bushMesh.setColorAt(i, color);
        }
        bushMesh.instanceMatrix.needsUpdate = true;
        if (bushMesh.instanceColor) bushMesh.instanceColor.needsUpdate = true;
      };

      updateBushes(elevationSampler);
      group.add(bushMesh);
      updaters.push(updateBushes);
    }

    return {
      group: group,
      updateRelief: function (newSampler) {
        for (let i = 0; i < updaters.length; i++) updaters[i](newSampler);
      }
    };
  }

  function createPerturbedCrownGeometry(radius) {
    const geo = new THREE.IcosahedronGeometry(radius, 1);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const n = 1.0 + 0.14 * Math.sin(x * 4.1 + y * 3.3) * Math.cos(z * 4.7);
      // Ligeramente aplanada por debajo para aspecto de copa mediterránea real
      const yScale = y < 0 ? 0.78 : 1.04;
      pos.setXYZ(i, x * n, y * n * yScale, z * n);
    }
    geo.computeVertexNormals();
    return geo;
  }

  function createPalmFrondGeometry() {
    // Hoja arqueada desde (0,0,0) hacia +Z con caída parabólica
    const geo = new THREE.PlaneGeometry(1.0, 1.0, 2, 5);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i) + 0.5; // ahora z en [0..1]
      // Afilar hacia base y punta
      const widthProfile = Math.sin(Math.pow(z, 0.75) * Math.PI);
      const archY = Math.sin(z * Math.PI * 0.82) * 0.45 - z * z * 0.48 - Math.abs(x) * 0.12;
      pos.setXYZ(i, x * widthProfile, archY, z);
    }
    geo.computeVertexNormals();
    return geo;
  }

  GW.Builders = GW.Builders || {};
  GW.Builders.Terrain = {
    buildTerrainMesh: buildTerrainMesh,
    buildSkyDome: buildSkyDome,
    buildVegetationGroup: buildVegetationGroup,
    buildTerrainRocksGroup: buildTerrainRocksGroup
  };
})(window.GeoWorld = window.GeoWorld || {});
