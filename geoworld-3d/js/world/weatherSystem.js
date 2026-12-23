// SISTEMA DE EFECTOS METEOROLÓGICOS 3D EN TIEMPO REAL (Lluvia, Nieve, Viento y Relámpagos)
// - Solo 1 draw call para lluvia (LineSegments) y 1 draw call para nieve (Points), reciclados en un volumen
//   local alrededor de la cámara (cero GC por frame y 60 FPS fluidos en cualquier navegador).
(function (GW) {
  'use strict';

  const MAX_RAIN_DROPS = 1400;
  const MAX_SNOW_FLAKES = 1100;
  const BOX_W = 74;
  const BOX_H = 44;

  function createSnowflakeTexture() {
    const c = document.createElement('canvas');
    c.width = 32; c.height = 32;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(16, 16, 2, 16, 16, 15);
    g.addColorStop(0, 'rgba(255,255,255,0.95)');
    g.addColorStop(0.5, 'rgba(235,245,255,0.65)');
    g.addColorStop(1, 'rgba(220,235,255,0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 32, 32);
    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
  }

  class WeatherSystem {
    constructor(scene) {
      this.scene = scene;
      this.group = new THREE.Group();
      this.group.name = 'WeatherEffectsGroup';
      this.scene.add(this.group);

      this.rainIntensity = 0;
      this.snowIntensity = 0;
      this.thunderstorm = false;
      this.windX = 1.5;
      this.windZ = 0.8;

      this.lightningFlash = 0;
      this.nextLightningIn = 7.0;
      this.elapsed = 0;

      // 1. Lluvia (LineSegments)
      this.rainOffsets = new Float32Array(MAX_RAIN_DROPS * 3);
      this.rainSpeeds = new Float32Array(MAX_RAIN_DROPS);
      this.rainPositions = new Float32Array(MAX_RAIN_DROPS * 6);

      for (let i = 0; i < MAX_RAIN_DROPS; i++) {
        this.rainOffsets[i * 3]     = (Math.random() - 0.5) * BOX_W;
        this.rainOffsets[i * 3 + 1] = Math.random() * BOX_H;
        this.rainOffsets[i * 3 + 2] = (Math.random() - 0.5) * BOX_W;
        this.rainSpeeds[i] = 24 + Math.random() * 12;
      }

      this.rainGeo = new THREE.BufferGeometry();
      this.rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
      this.rainMat = new THREE.LineBasicMaterial({
        color: 0xcbe3ff,
        transparent: true,
        opacity: 0.42,
        depthWrite: false
      });
      this.rainMesh = new THREE.LineSegments(this.rainGeo, this.rainMat);
      this.rainMesh.frustumCulled = false;
      this.rainMesh.visible = false;
      this.group.add(this.rainMesh);

      // 2. Nieve (Points)
      this.snowOffsets = new Float32Array(MAX_SNOW_FLAKES * 3);
      this.snowSpeeds = new Float32Array(MAX_SNOW_FLAKES);
      this.snowPhases = new Float32Array(MAX_SNOW_FLAKES);
      this.snowPositions = new Float32Array(MAX_SNOW_FLAKES * 3);

      for (let i = 0; i < MAX_SNOW_FLAKES; i++) {
        this.snowOffsets[i * 3]     = (Math.random() - 0.5) * BOX_W;
        this.snowOffsets[i * 3 + 1] = Math.random() * BOX_H;
        this.snowOffsets[i * 3 + 2] = (Math.random() - 0.5) * BOX_W;
        this.snowSpeeds[i] = 1.8 + Math.random() * 1.9;
        this.snowPhases[i] = Math.random() * Math.PI * 2;
      }

      this.snowGeo = new THREE.BufferGeometry();
      this.snowGeo.setAttribute('position', new THREE.BufferAttribute(this.snowPositions, 3));
      this.snowMat = new THREE.PointsMaterial({
        map: createSnowflakeTexture(),
        color: 0xf8fbff,
        size: 0.46,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
        sizeAttenuation: true
      });
      this.snowMesh = new THREE.Points(this.snowGeo, this.snowMat);
      this.snowMesh.frustumCulled = false;
      this.snowMesh.visible = false;
      this.group.add(this.snowMesh);
    }

    applyWeather(weather) {
      if (!weather) return;
      this.rainIntensity = Math.max(0, Math.min(1, weather.rainIntensity || 0));
      this.snowIntensity = Math.max(0, Math.min(1, weather.snowIntensity || 0));
      this.thunderstorm = Boolean(weather.thunderstorm);

      // Dirección del viento meteorológico (desde dónde sopla -> vector hacia donde empuja las gotas)
      const spdMs = ((weather.windSpeedKmh || 10) / 3.6);
      const rad = ((weather.windDirDeg || 240) + 180) * (Math.PI / 180);
      this.windX = Math.sin(rad) * spdMs * 0.45;
      this.windZ = -Math.cos(rad) * spdMs * 0.45;

      const activeRain = Math.floor(MAX_RAIN_DROPS * this.rainIntensity);
      this.rainMesh.visible = activeRain > 10;
      this.rainGeo.setDrawRange(0, activeRain * 2);
      this.rainMat.opacity = 0.25 + this.rainIntensity * 0.32;

      const activeSnow = Math.floor(MAX_SNOW_FLAKES * this.snowIntensity);
      this.snowMesh.visible = activeSnow > 10;
      this.snowGeo.setDrawRange(0, activeSnow);
      this.snowMat.opacity = 0.50 + this.snowIntensity * 0.42;

      if (!this.thunderstorm) {
        this.lightningFlash = 0;
      }
    }

    update(dt, cameraPos) {
      this.elapsed += dt;

      // Relámpagos en tormenta eléctrica
      if (this.thunderstorm) {
        this.nextLightningIn -= dt;
        if (this.nextLightningIn <= 0) {
          this.lightningFlash = 1.0;
          this.nextLightningIn = 5.5 + Math.random() * 9.5;
        }
        if (this.lightningFlash > 0) {
          this.lightningFlash = Math.max(0, this.lightningFlash - dt * 4.5);
        }
      } else {
        this.lightningFlash = 0;
      }

      if (!cameraPos) return this.lightningFlash;
      const cx = cameraPos.x;
      const cy = cameraPos.y;
      const cz = cameraPos.z;
      const halfW = BOX_W * 0.5;
      const minY = cy - 10;

      // Actualizar gotas de lluvia
      if (this.rainMesh.visible) {
        const count = Math.floor(MAX_RAIN_DROPS * this.rainIntensity);
        const off = this.rainOffsets;
        const pos = this.rainPositions;
        const spds = this.rainSpeeds;
        const wx = this.windX;
        const wz = this.windZ;
        const streakLen = 0.85 + this.rainIntensity * 0.55;

        for (let i = 0; i < count; i++) {
          const idx3 = i * 3;
          let ox = off[idx3] + wx * dt;
          let oy = off[idx3 + 1] - spds[i] * dt;
          let oz = off[idx3 + 2] + wz * dt;

          if (oy < 0) oy += BOX_H;
          if (ox > halfW) ox -= BOX_W;
          else if (ox < -halfW) ox += BOX_W;
          if (oz > halfW) oz -= BOX_W;
          else if (oz < -halfW) oz += BOX_W;

          off[idx3] = ox;
          off[idx3 + 1] = oy;
          off[idx3 + 2] = oz;

          const x0 = cx + ox;
          const y0 = minY + oy;
          const z0 = cz + oz;
          const idx6 = i * 6;
          pos[idx6]     = x0;
          pos[idx6 + 1] = y0;
          pos[idx6 + 2] = z0;
          pos[idx6 + 3] = x0 + wx * 0.045;
          pos[idx6 + 4] = y0 - streakLen;
          pos[idx6 + 5] = z0 + wz * 0.045;
        }
        this.rainGeo.attributes.position.needsUpdate = true;
      }

      // Actualizar copos de nieve
      if (this.snowMesh.visible) {
        const count = Math.floor(MAX_SNOW_FLAKES * this.snowIntensity);
        const off = this.snowOffsets;
        const pos = this.snowPositions;
        const spds = this.snowSpeeds;
        const phases = this.snowPhases;
        const wx = this.windX * 0.45;
        const wz = this.windZ * 0.45;
        const t = this.elapsed;

        for (let i = 0; i < count; i++) {
          const idx3 = i * 3;
          const sway = Math.sin(t * 1.4 + phases[i]) * 0.85;
          let ox = off[idx3] + (wx + sway) * dt;
          let oy = off[idx3 + 1] - spds[i] * dt;
          let oz = off[idx3 + 2] + (wz + Math.cos(t * 1.1 + phases[i]) * 0.65) * dt;

          if (oy < 0) oy += BOX_H;
          if (ox > halfW) ox -= BOX_W;
          else if (ox < -halfW) ox += BOX_W;
          if (oz > halfW) oz -= BOX_W;
          else if (oz < -halfW) oz += BOX_W;

          off[idx3] = ox;
          off[idx3 + 1] = oy;
          off[idx3 + 2] = oz;

          pos[idx3]     = cx + ox;
          pos[idx3 + 1] = minY + oy;
          pos[idx3 + 2] = cz + oz;
        }
        this.snowGeo.attributes.position.needsUpdate = true;
      }

      return this.lightningFlash;
    }
  }

  GW.World = GW.World || {};
  GW.World.WeatherSystem = WeatherSystem;
})(window.GeoWorld = window.GeoWorld || {});
