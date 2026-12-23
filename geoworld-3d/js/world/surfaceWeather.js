// MOTOR COMPARTIDO DE CLIMA SOBRE EL TERRENO (GPU GLSL + CPU FÍSICA/AUDIO)
// Usa funciones deterministas idénticas en JS y GLSL para que charcos, ventisqueros de nieve
// e hielo negro coincidan espacialmente con el derrape del coche y el deslizamiento a pie.
(function (GW) {
  'use strict';

  function clamp(v, mn, mx) {
    return v < mn ? mn : (v > mx ? mx : v);
  }

  function smoothstep(edge0, edge1, x) {
    const t = clamp((x - edge0) / Math.max(1e-6, edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function mix(a, b, t) {
    return a + (b - a) * t;
  }

  function wHash(x, z) {
    const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
    return s - Math.floor(s);
  }

  function wNoise(x, z) {
    const ix = Math.floor(x);
    const iz = Math.floor(z);
    const fx = x - ix;
    const fz = z - iz;
    const ux = fx * fx * (3 - 2 * fx);
    const uz = fz * fz * (3 - 2 * fz);
    const a = wHash(ix, iz);
    const b = wHash(ix + 1, iz);
    const c = wHash(ix, iz + 1);
    const d = wHash(ix + 1, iz + 1);
    return mix(mix(a, b, ux), mix(c, d, ux), uz);
  }

  /**
   * Estima concavidad local (localLow > 0 en vaguadas/depresiones, < 0 en crestas/lomas),
   * pendiente (1 - normal.y) y aspecto norte (-normal.z en ENU) a partir del DEM real.
   */
  function sampleTerrainShape(x, z, elevationSampler) {
    if (!elevationSampler) {
      return { rawElev: 0, localLow: 0, slope: 0, slopeX: 0, slopeZ: 0, northAspect: 0 };
    }
    const hC = elevationSampler.getRawElevation(x, z);
    const d1 = 4.0;
    const d2 = 9.5;
    const eL = elevationSampler.getRawElevation(x - d1, z);
    const eR = elevationSampler.getRawElevation(x + d1, z);
    const eU = elevationSampler.getRawElevation(x, z - d1);
    const eD = elevationSampler.getRawElevation(x, z + d1);

    const gx = (eR - eL) / (d1 * 2);
    const gz = (eD - eU) / (d1 * 2);
    const invLen = 1.0 / Math.sqrt(gx * gx + 1.0 + gz * gz);
    const ny = invLen;
    const nz = -gz * invLen;
    const slope = clamp(1.0 - ny, 0, 1);

    const avgNear = (eL + eR + eU + eD) * 0.25;
    const avgFar = (
      elevationSampler.getRawElevation(x - d2, z) +
      elevationSampler.getRawElevation(x + d2, z) +
      elevationSampler.getRawElevation(x, z - d2) +
      elevationSampler.getRawElevation(x, z + d2)
    ) * 0.25;

    // Positivo = hondonada que retiene agua y nieve; negativo = loma expuesta que drena
    const rawDiff = (avgNear - hC) * 0.65 + (avgFar - hC) * 0.35;
    const localLow = clamp(rawDiff / 1.4, -1.0, 1.0);

    return {
      rawElev: hC,
      localLow: localLow,
      slope: slope,
      slopeX: gx,
      slopeZ: gz,
      northAspect: clamp(-nz, -0.4, 0.7)
    };
  }

  /**
   * Estado dinámico acumulado que evoluciona con el clima y se replica a los shaders GPU.
   */
  class SurfaceWeatherState {
    constructor() {
      this.rainWetness = 0;   // 0..1 humedad superficial general
      this.puddleLevel = 0;   // 0..1 nivel de encharcamiento en depresiones/calzada
      this.snowLevel = 0;     // 0..1 acumulación global de nieve
      this.iceLevel = 0;      // 0..1 hielo/nieve compactada
      this.airTempC = 18;
      this.rainIntensity = 0;
      this.snowIntensity = 0;
      this.windDirX = 0.7;
      this.windDirZ = 0.7;
      this.elevMin = 0;
      this.elevMax = 40;
      this.elevBase = 0;
      this.elevScale = 1.0;
    }

    syncFromWeatherPreset(weather, immediateJump) {
      if (!weather) return;
      const rain = clamp(weather.rainIntensity || 0, 0, 1);
      const snow = clamp(weather.snowIntensity || 0, 0, 1);
      const fog = clamp(weather.fogFactor || 0, 0, 1);
      const temp = Number.isFinite(weather.temperatureC) ? weather.temperatureC : (snow > 0 ? -1 : 15);
      const freezing = Boolean(weather.freezing || temp <= 0.5);
      const windRad = ((Number.isFinite(weather.windDirDeg) ? weather.windDirDeg : 240) + 180) * (Math.PI / 180);

      this.rainIntensity = rain;
      this.snowIntensity = snow;
      this.airTempC = temp;
      this.windDirX = Math.sin(windRad);
      this.windDirZ = -Math.cos(windRad);

      if (immediateJump) {
        if (snow > 0.05) {
          this.snowLevel = clamp(0.38 + snow * 0.50, 0, 0.95);
          this.iceLevel = clamp(0.30 + snow * 0.44, 0, 0.88);
          this.puddleLevel = 0;
          this.rainWetness = clamp(0.25 + snow * 0.25, 0, 0.6);
        } else if (rain > 0.05) {
          this.rainWetness = clamp(0.58 + rain * 0.42, 0, 1);
          this.puddleLevel = clamp(0.42 + rain * 0.50, 0, 0.96);
          this.iceLevel = freezing ? clamp(0.35 + rain * 0.45, 0, 0.9) : 0;
          this.snowLevel = 0;
        } else if (freezing && fog > 0.30) {
          this.rainWetness = 0.45;
          this.iceLevel = 0.58;
          this.puddleLevel = 0;
          this.snowLevel = 0;
        } else {
          this.rainWetness = fog * 0.30;
          this.puddleLevel = 0;
          this.snowLevel = 0;
          this.iceLevel = 0;
        }
      }
    }

    update(dt, weather, elevStats) {
      if (elevStats) {
        this.elevMin = Number.isFinite(elevStats.min) ? elevStats.min : this.elevMin;
        this.elevMax = Number.isFinite(elevStats.max) ? Math.max(this.elevMin + 18, elevStats.max) : this.elevMax;
        this.elevBase = Number.isFinite(elevStats.base) ? elevStats.base : this.elevMin;
        this.elevScale = Number.isFinite(elevStats.scale) && elevStats.scale > 0.01 ? elevStats.scale : 1.0;
      }
      if (!weather) return;

      const rain = clamp(weather.rainIntensity || 0, 0, 1);
      const snow = clamp(weather.snowIntensity || 0, 0, 1);
      const fog = clamp(weather.fogFactor || 0, 0, 1);
      const temp = Number.isFinite(weather.temperatureC) ? weather.temperatureC : (snow > 0 ? -1 : 15);
      const freezing = Boolean(weather.freezing || temp <= 0.5);

      this.rainIntensity = rain;
      this.snowIntensity = snow;
      this.airTempC = temp;

      const windRad = ((Number.isFinite(weather.windDirDeg) ? weather.windDirDeg : 240) + 180) * (Math.PI / 180);
      this.windDirX = Math.sin(windRad);
      this.windDirZ = -Math.cos(windRad);

      const targetWet = clamp(Math.max(rain * 1.25, fog * 0.35, snow > 0 ? 0.30 : 0), 0, 1);
      const targetPuddle = snow > 0.15 ? 0 : clamp(rain * 1.15, 0, 1);
      const targetSnow = snow > 0.05 ? clamp(0.28 + snow * 0.78, 0, 1) : 0;
      const targetIce = (snow > 0.08)
        ? clamp(0.32 + snow * 0.58, 0, 1)
        : (freezing && (rain > 0.05 || fog > 0.30) ? 0.72 : 0);

      // Acumulación ágil para percibir el cambio climático y secado/deshielo algo más lento
      if (dt > 0) {
        this.rainWetness += (targetWet - this.rainWetness) * Math.min(1, dt * (targetWet > this.rainWetness ? 0.38 : 0.12));
        this.puddleLevel += (targetPuddle - this.puddleLevel) * Math.min(1, dt * (targetPuddle > this.puddleLevel ? 0.24 : 0.08));
        this.snowLevel += (targetSnow - this.snowLevel) * Math.min(1, dt * (targetSnow > this.snowLevel ? 0.20 : 0.10));
        this.iceLevel += (targetIce - this.iceLevel) * Math.min(1, dt * (targetIce > this.iceLevel ? 0.18 : 0.10));
      }
    }

    getUniformPayload() {
      return {
        wetness: this.rainWetness,
        puddleLevel: this.puddleLevel,
        snowLevel: this.snowLevel,
        iceLevel: this.iceLevel,
        rainIntensity: this.rainIntensity,
        snowIntensity: this.snowIntensity,
        airTempC: this.airTempC,
        windDirX: this.windDirX,
        windDirZ: this.windDirZ,
        elevMin: this.elevMin,
        elevMax: this.elevMax,
        elevBase: this.elevBase,
        elevScale: this.elevScale
      };
    }

    /**
     * Evalúa exactamente las condiciones físicas del suelo bajo (x, z):
     * - puddle: 0..1 profundidad de charco
     * - snowDepth: 0..1 espesor de nieve acumulado
     * - snowCover: 0..1 fracción cubierta
     * - ice: 0..1 presencia de hielo/nieve compactada resbaladiza
     * - kind: 'dry' | 'wet' | 'puddle' | 'snow' | 'deep_snow' | 'ice'
     */
    sampleAt(x, z, elevationSampler, terrainTypeId) {
      const hasAny = (this.rainWetness > 0.03 || this.puddleLevel > 0.03 || this.snowLevel > 0.03 || this.iceLevel > 0.03);
      if (!hasAny) {
        return {
          wetness: 0, puddle: 0, snowDepth: 0, snowCover: 0, ice: 0,
          slope: 0, slopeX: 0, slopeZ: 0, rawElev: elevationSampler ? elevationSampler.getRawElevation(x, z) : 0,
          kind: 'dry', label: 'Seco'
        };
      }

      const shape = sampleTerrainShape(x, z, elevationSampler);
      const elevSpan = Math.max(18.0, this.elevMax - this.elevMin);
      const relH = clamp((shape.rawElev - this.elevMin) / elevSpan, 0, 1);

      const isBeach = terrainTypeId === 6;
      const isWater = terrainTypeId === 7;
      const isUrban = terrainTypeId === 1;

      // 1) Charcos de lluvia (exacta paridad con GLSL)
      const n1 = wNoise(x * 0.085, z * 0.085);
      const n2 = wNoise(x * 0.23 + 19.3, z * 0.23 + 7.1);
      const rawPuddle = n1 * 0.68 + n2 * 0.32;
      const flatness = 1.0 - smoothstep(0.035, 0.16, shape.slope);
      const urbanBonus = isUrban ? 0.06 : 0.0;
      const puddleScore = rawPuddle + shape.localLow * 0.16 + (0.09 - relH * 0.17) + urbanBonus;
      const pThr = mix(0.86, 0.44, this.puddleLevel);
      let puddle = smoothstep(pThr, pThr + 0.14, puddleScore) * flatness * smoothstep(0.02, 0.18, this.puddleLevel);
      if (isBeach) puddle *= 0.15;
      if (isWater) puddle = 0;

      // 2) Ventisqueros y acumulación de nieve según altura, orientación norte y concavidad
      const along = x * this.windDirX + z * this.windDirZ;
      const across = -x * this.windDirZ + z * this.windDirX;
      const driftNoise =
        wNoise(along * 0.055 + 4.7, across * 0.13 + 11.2) * 0.62 +
        wNoise(x * 0.17 + 27.1, z * 0.17 + 3.8) * 0.28 +
        wNoise(x * 0.48, z * 0.48) * 0.10;

      const relBoost = mix(0.70, 1.38, Math.pow(Math.max(0.0001, relH), 0.85));
      const localTemp = this.airTempC - (shape.rawElev - this.elevBase) * 0.0065;
      const coldFactor = clamp((3.0 - localTemp) / 6.0, 0.0, 1.25);
      const hollowBoost = clamp(shape.localLow, -0.4, 1.0) * 0.24;
      const aspectBoost = shape.northAspect * 0.14;
      const slopeRetain = 1.0 - smoothstep(0.28, 0.68, shape.slope) * 0.78;

      const rawAccum = (this.snowLevel * 1.15 * relBoost * mix(0.65, 1.28, clamp(coldFactor, 0, 1)))
        + (driftNoise - 0.45) * 0.58 + hollowBoost + aspectBoost - 0.18;
      const snowDepth = isWater ? 0 : clamp(rawAccum * slopeRetain * smoothstep(0.01, 0.10, this.snowLevel), 0, 1);
      const snowCover = smoothstep(0.06, 0.28, snowDepth);

      // 3) Hielo negro / nieve compactada resbaladiza
      const iceNoise = wNoise(x * 0.14 + 9.2, z * 0.14 + 15.6);
      const roadIce = isUrban
        ? this.iceLevel * flatness * (0.42 + 0.58 * iceNoise)
        : 0;
      const groundIce = clamp((snowDepth - 0.05) * (1.0 - snowDepth) * 2.2 * flatness * (0.5 + 0.5 * this.iceLevel), 0, 0.85);
      const ice = isWater ? 0 : clamp(Math.max(roadIce, groundIce, this.iceLevel * flatness * (localTemp <= 0.5 ? 0.55 : 0.20)), 0, 1);

      let kind = 'dry';
      let label = 'Seco';
      if (ice > 0.42 && snowDepth < 0.48) { kind = 'ice'; label = 'Hielo resbaladizo'; }
      else if (snowDepth > 0.58) { kind = 'deep_snow'; label = 'Nieve profunda'; }
      else if (snowDepth > 0.16) { kind = 'snow'; label = 'Nieve'; }
      else if (puddle > 0.22) { kind = 'puddle'; label = 'Charco'; }
      else if (this.rainWetness > 0.22) { kind = 'wet'; label = 'Mojado'; }

      return {
        wetness: this.rainWetness,
        puddle: puddle,
        snowDepth: snowDepth,
        snowCover: snowCover,
        ice: ice,
        slope: shape.slope,
        slopeX: shape.slopeX,
        slopeZ: shape.slopeZ,
        rawElev: shape.rawElev,
        kind: kind,
        label: label
      };
    }
  }

  // Fragmentos GLSL reutilizados por terrainBuilder.js y streetBuilder.js
  const GLSL_NOISE_HELPERS = [
    'float wHash(vec2 p) {',
    '  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);',
    '}',
    'float wNoise(vec2 p) {',
    '  vec2 i = floor(p);',
    '  vec2 f = fract(p);',
    '  vec2 u = f * f * (3.0 - 2.0 * f);',
    '  return mix(mix(wHash(i), wHash(i + vec2(1.0, 0.0)), u.x),',
    '             mix(wHash(i + vec2(0.0, 1.0)), wHash(i + vec2(1.0, 1.0)), u.x), u.y);',
    '}',
    'float wRainRipples(vec2 wp, float t) {',
    '  vec2 cell = floor(wp * 1.15);',
    '  vec2 f = fract(wp * 1.15) - 0.5;',
    '  float h = wHash(cell);',
    '  float phase = fract(t * (0.85 + h * 0.45) + h * 6.28);',
    '  float dist = length(f);',
    '  float ring = smoothstep(phase * 0.45 - 0.05, phase * 0.45, dist) * (1.0 - smoothstep(phase * 0.45, phase * 0.45 + 0.05, dist));',
    '  return ring * (1.0 - phase);',
    '}'
  ].join('\n');

  GW.World = GW.World || {};
  GW.World.SurfaceWeather = {
    SurfaceWeatherState: SurfaceWeatherState,
    sampleTerrainShape: sampleTerrainShape,
    GLSL_NOISE_HELPERS: GLSL_NOISE_HELPERS
  };
})(window.GeoWorld = window.GeoWorld || {});
