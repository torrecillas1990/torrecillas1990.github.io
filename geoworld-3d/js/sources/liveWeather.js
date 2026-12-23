// MOTOR DE HORA SOLAR DEL SISTEMA (ASTRONÓMICO REAL) Y TIEMPO METEOROLÓGICO EN VIVO (Open-Meteo)
// - Calcula la posición real del Sol (elevación y acimut) a partir de la fecha/hora exacta del sistema
//   y las coordenadas geográficas (lat, lon) del lugar visitado.
// - Descarga el tiempo real actual de Open-Meteo (temperatura, nubosidad, lluvia, nieve, niebla, tormenta, viento)
//   sin API key y con soporte CORS nativo directo desde file:// o GitHub Pages.
(function (GW) {
  'use strict';

  const DEG2RAD = Math.PI / 180;
  const RAD2DEG = 180 / Math.PI;

  const weatherCache = new Map();
  const CACHE_TTL_MS = 8 * 60 * 1000; // 8 minutos

  // Catálogo WMO -> descripción española y parámetros físicos 3D
  function mapWmoToWeatherParams(code, cloudPct, rainMm, snowCm, windKmh, windDirDeg) {
    const c = Number.isFinite(code) ? Math.round(code) : 0;
    const cloudNorm = Number.isFinite(cloudPct) ? Math.max(0, Math.min(1, cloudPct / 100)) : 0.25;
    const wSpd = Number.isFinite(windKmh) ? Math.max(0, windKmh) : 8;
    const wDir = Number.isFinite(windDirDeg) ? windDirDeg : 240;

    let label = 'Despejado';
    let icon = '☀️';
    let rainIntensity = 0;
    let snowIntensity = 0;
    let fogFactor = 0;
    let thunderstorm = false;
    let minCloud = 0;

    if (c === 0) {
      label = 'Despejado'; icon = '☀️';
    } else if (c === 1) {
      label = 'Poco nuboso'; icon = '🌤️'; minCloud = 0.15;
    } else if (c === 2) {
      label = 'Parcialmente nublado'; icon = '⛅'; minCloud = 0.42;
    } else if (c === 3) {
      label = 'Nublado'; icon = '☁️'; minCloud = 0.80;
    } else if (c === 45 || c === 48) {
      label = c === 48 ? 'Niebla engelante' : 'Niebla';
      icon = '🌫️'; fogFactor = c === 48 ? 0.90 : 0.78; minCloud = 0.70;
    } else if (c === 51 || c === 53 || c === 55 || c === 56 || c === 57) {
      label = 'Llovizna'; icon = '🌦️';
      rainIntensity = c >= 55 ? 0.38 : 0.24;
      fogFactor = 0.24; minCloud = 0.78;
    } else if (c === 61 || c === 63 || c === 65 || c === 66 || c === 67) {
      label = c >= 65 ? 'Lluvia fuerte' : (c >= 63 ? 'Lluvia moderada' : 'Lluvia débil');
      icon = '🌧️';
      rainIntensity = c >= 65 ? 0.92 : (c >= 63 ? 0.65 : 0.42);
      fogFactor = c >= 65 ? 0.42 : 0.26; minCloud = 0.88;
    } else if (c === 71 || c === 73 || c === 75 || c === 77) {
      label = c >= 75 ? 'Nevada intensa' : 'Nieve';
      icon = '❄️';
      snowIntensity = c >= 75 ? 0.92 : (c >= 73 ? 0.65 : 0.42);
      fogFactor = 0.40; minCloud = 0.85;
    } else if (c === 80 || c === 81 || c === 82) {
      label = c >= 82 ? 'Chubascos fuertes' : 'Chubascos';
      icon = '🌦️';
      rainIntensity = c >= 82 ? 0.95 : (c === 81 ? 0.68 : 0.44);
      fogFactor = 0.30; minCloud = 0.80;
    } else if (c === 85 || c === 86) {
      label = 'Chubascos de nieve'; icon = '🌨️';
      snowIntensity = c === 86 ? 0.88 : 0.55;
      fogFactor = 0.38; minCloud = 0.82;
    } else if (c === 95 || c === 96 || c === 99) {
      label = c >= 96 ? 'Tormenta con granizo' : 'Tormenta eléctrica';
      icon = '⛈️';
      rainIntensity = c >= 96 ? 1.0 : 0.88;
      fogFactor = 0.48;
      thunderstorm = true;
      minCloud = 0.96;
    }

    // Refinar intensidad con precipitación real medida si existe
    if (Number.isFinite(rainMm) && rainMm > 0.05 && snowIntensity === 0) {
      rainIntensity = Math.max(rainIntensity, Math.min(1.0, 0.25 + rainMm * 0.14));
      if (minCloud < 0.72) minCloud = 0.72;
    }
    if (Number.isFinite(snowCm) && snowCm > 0.02) {
      snowIntensity = Math.max(snowIntensity, Math.min(1.0, 0.35 + snowCm * 0.25));
      if (minCloud < 0.78) minCloud = 0.78;
    }

    const effectiveCloud = Math.max(cloudNorm, minCloud);
    const wetness = Math.max(rainIntensity, fogFactor * 0.35);
    const freezing = (c === 48 || c === 56 || c === 57 || c === 66 || c === 67);

    return {
      weatherCode: c,
      label: label,
      icon: icon,
      cloudCover: effectiveCloud,
      cloudPct: Math.round(effectiveCloud * 100),
      rainIntensity: rainIntensity,
      snowIntensity: snowIntensity,
      fogFactor: fogFactor,
      thunderstorm: thunderstorm,
      freezing: freezing,
      wetness: wetness,
      windSpeedKmh: Math.round(wSpd),
      windDirDeg: Math.round(wDir)
    };
  }

  function createPresetWeather(presetKey) {
    if (presetKey === 'clear') {
      return Object.assign(mapWmoToWeatherParams(0, 8, 0, 0, 8, 220), { temperatureC: 21, humidityPct: 48, source: 'Manual' });
    }
    if (presetKey === 'partly_cloudy') {
      return Object.assign(mapWmoToWeatherParams(2, 48, 0, 0, 14, 240), { temperatureC: 18, humidityPct: 58, source: 'Manual' });
    }
    if (presetKey === 'overcast') {
      return Object.assign(mapWmoToWeatherParams(3, 92, 0, 0, 18, 260), { temperatureC: 15, humidityPct: 72, source: 'Manual' });
    }
    if (presetKey === 'fog') {
      return Object.assign(mapWmoToWeatherParams(45, 86, 0, 0, 5, 190), { temperatureC: 12, humidityPct: 96, source: 'Manual' });
    }
    if (presetKey === 'rain') {
      return Object.assign(mapWmoToWeatherParams(63, 94, 4.2, 0, 24, 250), { temperatureC: 13, humidityPct: 89, source: 'Manual' });
    }
    if (presetKey === 'storm') {
      return Object.assign(mapWmoToWeatherParams(95, 100, 11.5, 0, 42, 270), { temperatureC: 14, humidityPct: 92, source: 'Manual' });
    }
    if (presetKey === 'snow') {
      return Object.assign(mapWmoToWeatherParams(73, 92, 0, 2.5, 16, 330), { temperatureC: -1, humidityPct: 84, source: 'Manual' });
    }
    return Object.assign(mapWmoToWeatherParams(1, 20, 0, 0, 10, 220), { temperatureC: 18, humidityPct: 55, source: 'Por defecto' });
  }

  /**
   * Consulta el tiempo meteorológico real actual para (lat, lon) mediante Open-Meteo (CORS directo, gratis).
   */
  async function fetchCurrentWeather(lat, lon) {
    const key = lat.toFixed(2) + ',' + lon.toFixed(2);
    const cached = weatherCache.get(key);
    if (cached && (Date.now() - cached.fetchedAt) < CACHE_TTL_MS) {
      return cached.data;
    }

    const base = (GW.CONFIG && GW.CONFIG.OPEN_METEO_URL) || 'https://api.open-meteo.com/v1/forecast';
    const url = base +
      '?latitude=' + lat.toFixed(4) +
      '&longitude=' + lon.toFixed(4) +
      '&current=temperature_2m,relative_humidity_2m,is_day,precipitation,rain,snowfall,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m' +
      '&timezone=auto';

    const ctrl = new AbortController();
    const timer = setTimeout(function () { ctrl.abort(); }, 8000);
    try {
      const res = await fetch(url, { signal: ctrl.signal });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const json = await res.json();
      const cur = json && json.current;
      if (!cur) throw new Error('Respuesta Open-Meteo sin bloque current');

      const params = mapWmoToWeatherParams(
        cur.weather_code,
        cur.cloud_cover,
        cur.rain != null ? cur.rain : cur.precipitation,
        cur.snowfall,
        cur.wind_speed_10m,
        cur.wind_direction_10m
      );
      params.temperatureC = Number.isFinite(cur.temperature_2m) ? Math.round(cur.temperature_2m * 10) / 10 : null;
      params.humidityPct = Number.isFinite(cur.relative_humidity_2m) ? Math.round(cur.relative_humidity_2m) : null;
      params.isDayApi = cur.is_day === 1;
      params.timezone = json.timezone || '';
      params.utcOffsetSec = Number.isFinite(json.utc_offset_seconds) ? json.utc_offset_seconds : null;
      params.source = 'Open-Meteo';
      params.fetchedAt = Date.now();

      weatherCache.set(key, { fetchedAt: Date.now(), data: params });
      return params;
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * Calcula la posición astronómica real del Sol (algoritmo NOAA simplificado, precisión ~0.5°)
   * para una fecha/hora `Date` y unas coordenadas `(lat, lon)`.
   * Devuelve elevación, acimut y vectores unitarios ENU (+X Este, +Y Arriba, -Z Norte) de Sol y Luna.
   */
  function computeAstronomicalSun(dateObj, lat, lon, manualLocalHourOverride) {
    const d = dateObj instanceof Date ? dateObj : new Date();
    const latDeg = Number.isFinite(lat) ? lat : 38.0;
    const lonDeg = Number.isFinite(lon) ? lon : -0.7;

    // Día del año (1..366)
    const startOfYear = new Date(d.getFullYear(), 0, 1);
    const dayOfYear = Math.floor((d - startOfYear) / 86400000) + 1;

    // Hora local decimal (0..24) del reloj del sistema (o manual si el usuario movió el deslizador)
    let localHour;
    let utcMinutes;
    if (Number.isFinite(manualLocalHourOverride)) {
      localHour = ((manualLocalHourOverride % 24) + 24) % 24;
      // Mantener el mismo huso horario del sistema (getTimezoneOffset en minutos: UTC - local)
      utcMinutes = localHour * 60 + d.getTimezoneOffset();
    } else {
      localHour = d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600;
      utcMinutes = d.getUTCHours() * 60 + d.getUTCMinutes() + d.getUTCSeconds() / 60;
    }
    utcMinutes = ((utcMinutes % 1440) + 1440) % 1440;

    // Ángulo fraccional del año gamma (radianes)
    const gamma = (2 * Math.PI / 365.25) * (dayOfYear - 1 + (utcMinutes / 60 - 12) / 24);

    // Ecuación del tiempo (minutos) y declinación solar (radianes)
    const eqTime = 229.18 * (
      0.000075 +
      0.001868 * Math.cos(gamma) -
      0.032077 * Math.sin(gamma) -
      0.014615 * Math.cos(2 * gamma) -
      0.040849 * Math.sin(2 * gamma)
    );

    const decl =
      0.006918 -
      0.399912 * Math.cos(gamma) +
      0.070257 * Math.sin(gamma) -
      0.006758 * Math.cos(2 * gamma) +
      0.000907 * Math.sin(2 * gamma) -
      0.002697 * Math.cos(3 * gamma) +
      0.001480 * Math.sin(3 * gamma);

    // Tiempo solar verdadero en el meridiano lonDeg (minutos)
    let trueSolarMin = utcMinutes + eqTime + 4.0 * lonDeg;
    trueSolarMin = ((trueSolarMin % 1440) + 1440) % 1440;

    // Ángulo horario (radianes: negativo por la mañana, 0 mediodía solar, positivo por la tarde)
    const hourAngleRad = ((trueSolarMin / 4.0) - 180.0) * DEG2RAD;
    const latRad = latDeg * DEG2RAD;

    // Altura solar (elevación sobre horizonte)
    const sinElev = Math.max(-1, Math.min(1,
      Math.sin(latRad) * Math.sin(decl) + Math.cos(latRad) * Math.cos(decl) * Math.cos(hourAngleRad)
    ));
    const elevRad = Math.asin(sinElev);
    const cosElev = Math.max(1e-5, Math.cos(elevRad));

    // Acimut solar desde el Norte hacia el Este (0=N, 90°=E, 180°=S, 270°=O)
    const cosAz = Math.max(-1, Math.min(1,
      (Math.sin(decl) - Math.sin(latRad) * sinElev) / (Math.cos(latRad) * cosElev)
    ));
    let azRad = Math.acos(cosAz);
    if (hourAngleRad > 0) {
      azRad = Math.PI * 2 - azRad;
    }

    // Vector unitario ENU (+X Este, +Y Arriba, -Z Norte)
    const sunDir = new THREE.Vector3(
      Math.cos(elevRad) * Math.sin(azRad),
      Math.sin(elevRad),
      -Math.cos(elevRad) * Math.cos(azRad)
    ).normalize();

    // Dirección lunar aproximada (opuesta al sol y elevada para iluminar suavemente en noches reales)
    const moonElev = Math.max(0.26, Math.min(1.1, -elevRad + 0.38));
    const moonAz = azRad + Math.PI + 0.35;
    const moonDir = new THREE.Vector3(
      Math.cos(moonElev) * Math.sin(moonAz),
      Math.sin(moonElev),
      -Math.cos(moonElev) * Math.cos(moonAz)
    ).normalize();

    // Curva suave de luz diurna (0 = noche cerrada < -7°, transición crepúsculo -7°..+10°, 1 = día pleno)
    const elevDeg = elevRad * RAD2DEG;
    const daylight = Math.max(0, Math.min(1, (elevDeg + 6.5) / 16.5));
    const twilight = Math.max(0, 1.0 - Math.abs(elevDeg - 1.5) / 11.5);
    const nightIntensity = Math.max(0, Math.min(1, 1.0 - (elevDeg + 4.5) / 9.5));

    return {
      localHour: localHour,
      elevationRad: elevRad,
      elevationDeg: elevDeg,
      azimuthRad: azRad,
      azimuthDeg: azRad * RAD2DEG,
      sunDir: sunDir,
      moonDir: moonDir,
      daylight: daylight,
      twilight: twilight,
      nightIntensity: nightIntensity
    };
  }

  function formatHourHHMM(decimalHour) {
    const hNorm = ((decimalHour % 24) + 24) % 24;
    let h = Math.floor(hNorm);
    let m = Math.floor((hNorm - h) * 60);
    if (m >= 60) { m = 0; h = (h + 1) % 24; }
    return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
  }

  GW.Sources = GW.Sources || {};
  GW.Sources.LiveWeather = {
    fetchCurrentWeather: fetchCurrentWeather,
    createPresetWeather: createPresetWeather,
    computeAstronomicalSun: computeAstronomicalSun,
    formatHourHHMM: formatHourHHMM
  };
})(window.GeoWorld = window.GeoWorld || {});
