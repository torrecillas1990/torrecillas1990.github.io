// HUD DE VIDEOJUEGO EN PRIMERA PERSONA
// - Brújula horizontal deslizante superior + nombre de la calle actual.
// - Minimapa radar circular rotativo estilo GTA (edificios, calles, flecha jugador, Norte y borde de zona).
// - Retícula dinámica central + etiqueta interactiva del edificio apuntado ([E] Inspeccionar / [P] Foto GPS).
// - Telemetría inferior (velocidad km/h, estamina, altitud, FPS y leyenda de controles).
(function (GW) {
  'use strict';

  const COMPASS_POINTS = [
    { deg: 0, label: 'N', major: true },
    { deg: 45, label: 'NE', major: false },
    { deg: 90, label: 'E', major: true },
    { deg: 135, label: 'SE', major: false },
    { deg: 180, label: 'S', major: true },
    { deg: 225, label: 'SO', major: false },
    { deg: 270, label: 'O', major: true },
    { deg: 315, label: 'NO', major: false }
  ];

  class FpsHud {
    constructor(elements) {
      this.el = elements;
      this.buildings = [];
      this.streets = [];
      this.projection = null;
      this.buildingMap = new Map();

      this.visible = false;
      this.minimapTimer = 0;
      this.fpsFrames = 0;
      this.fpsAccum = 0;
      this.currentFps = 60;
      this.radarSectors = { loaded: [], loading: [] };
    }

    setWorldData(projection, buildings, streets, buildingMap, radarSectors) {
      this.projection = projection;
      this.buildings = buildings || [];
      this.streets = streets || [];
      this.buildingMap = buildingMap || new Map();
      if (radarSectors) this.radarSectors = radarSectors;
    }

    setStreamingStatus(status, radarSectors) {
      if (radarSectors) this.radarSectors = radarSectors;
      if (!this.el.streamBadge) return;
      const active = status.loadingCount > 0;
      this.el.streamBadge.classList.toggle('streaming', active);
      if (!status.autoStreamEnabled) {
        this.el.streamBadge.textContent = 'Sector fijo · ' + status.loadedCount + ' activo';
      } else if (active) {
        this.el.streamBadge.textContent = 'Cargando sector ' + (status.activeLabel || 'vecino') + '... (' + status.loadedCount + ' listos)';
      } else {
        const zLbl = status.zoneLabel ? (' · ' + status.zoneLabel) : '';
        this.el.streamBadge.textContent = 'Mundo abierto · ' + status.loadedCount + ' sectores' + zLbl;
      }
    }

    setVisible(visible) {
      this.visible = Boolean(visible);
      this.el.root.classList.toggle('hidden', !this.visible);
    }

    setPointerLocked(locked) {
      if (!this.el.lockPrompt) return;
      this.el.lockPrompt.classList.toggle('hidden', locked || !this.visible);
    }

    showToast(message, durationMs) {
      if (!this.el.toast) return;
      this.el.toast.textContent = message;
      this.el.toast.classList.remove('hidden');
      clearTimeout(this._toastTimer);
      this._toastTimer = setTimeout(() => {
        this.el.toast.classList.add('hidden');
      }, durationMs || 2600);
    }

    update(dt, pose, radarEntities) {
      if (!this.visible || !pose) return;

      // Contador FPS suave + edificios visibles optimizados
      this.fpsFrames++;
      this.fpsAccum += dt;
      if (this.fpsAccum >= 0.45) {
        this.currentFps = Math.round(this.fpsFrames / this.fpsAccum);
        this.fpsFrames = 0;
        this.fpsAccum = 0;
        if (this.el.fpsBadge) {
          const vs = radarEntities && radarEntities.viewStats;
          this.el.fpsBadge.textContent = vs
            ? (this.currentFps + ' FPS · ' + vs.lod0Buildings + ' det + ' + vs.lod1Buildings + ' caja')
            : (this.currentFps + ' FPS');
        }
      }

      // 1. Brújula superior + calle actual
      this._drawCompass(pose.azimuthDeg);
      if (this.el.bearingDeg) {
        this.el.bearingDeg.textContent = String(Math.round(pose.azimuthDeg) % 360).padStart(3, '0') + '°';
      }
      if (this.el.streetBanner) {
        this.el.streetBanner.textContent = pose.streetName || 'Zona urbana';
      }

      const driving = Boolean(pose.inVehicle);

      // 2. Retícula dinámica (oculta al conducir para visión limpia de conducción)
      if (this.el.crosshair) {
        this.el.crosshair.classList.toggle('hidden', driving);
        if (!driving) {
          const spread = pose.sprinting ? 10 : (!pose.grounded && !pose.flyMode ? 12 : (pose.speedMs > 0.5 ? 6 : 3));
          this.el.crosshair.style.setProperty('--spread', spread + 'px');
          this.el.crosshair.classList.toggle('has-target', Boolean(pose.lookAtHit));
        }
      }

      // 3. Etiqueta del edificio bajo la retícula (solo a pie)
      if (this.el.lookAtTag) {
        if (!driving && pose.lookAtHit && this.buildingMap.has(pose.lookAtHit.buildingId)) {
          const rec = this.buildingMap.get(pose.lookAtHit.buildingId);
          const b = rec.building;
          this.el.lookAtTag.innerHTML =
            '<strong>' + escapeHtml(b.name) + '</strong>' +
            '<span>' + b.floors + ' plantas · ' + Math.round(pose.lookAtHit.distance) + ' m · <kbd>E</kbd> Inspeccionar · <kbd>P</kbd> Capturar GPS</span>';
          this.el.lookAtTag.classList.remove('hidden');
        } else {
          this.el.lookAtTag.classList.add('hidden');
        }
      }

      // 3.5. Prompt contextual para subir a coche cercano o aparcado
      if (this.el.vehiclePrompt) {
        if (!driving && radarEntities && radarEntities.nearbyVehicleLabel) {
          this.el.vehiclePrompt.innerHTML = '<kbd>G</kbd> ' + escapeHtml(radarEntities.nearbyVehicleLabel);
          this.el.vehiclePrompt.classList.remove('hidden');
        } else {
          this.el.vehiclePrompt.classList.add('hidden');
        }
      }

      // 3.8. Tarjeta de navegación GPS giro a giro
      if (this.el.gpsNavBox) {
        const gps = radarEntities && radarEntities.gpsState;
        if (gps && gps.active && gps.nextManeuver) {
          this.el.gpsNavBox.classList.remove('hidden');
          if (this.el.gpsArrow) this.el.gpsArrow.textContent = gps.nextManeuver.arrow;
          if (this.el.gpsTurnDist) {
            this.el.gpsTurnDist.textContent = gps.nextManeuver.distMeters < 15
              ? 'Ahora'
              : ('En ' + gps.nextManeuver.distMeters + ' m');
          }
          if (this.el.gpsTurnText) this.el.gpsTurnText.textContent = gps.nextManeuver.text;
          if (this.el.gpsMeta) {
            const modeTxt = gps.profile === 'drive' ? 'Coche' : 'A pie';
            this.el.gpsMeta.textContent = gps.remainingMeters + ' m · ' + gps.etaText + ' · ' + modeTxt;
          }
        } else {
          this.el.gpsNavBox.classList.add('hidden');
        }
      }

      // 4. Aviso suave solo si el jugador alcanzó un sector que aún está terminando de descargarse
      if (this.el.boundaryBanner) {
        if (pose.waitingSector) {
          this.el.boundaryBanner.textContent = 'Cargando sector ' + (pose.waitingSectorLabel || 'vecino') + ' en segundo plano...';
          this.el.boundaryBanner.classList.remove('hidden');
        } else {
          this.el.boundaryBanner.classList.add('hidden');
        }
      }

      // 5. Telemetría inferior derecha (Peatón vs Cuadro de mandos de Vehículo)
      if (this.el.speedVal) this.el.speedVal.textContent = Math.round(pose.speedKmh) + ' km/h';
      if (this.el.postureVal) this.el.postureVal.textContent = pose.posture;
      if (this.el.elevVal) this.el.elevVal.textContent = Math.round(pose.elevation) + ' m';
      if (this.el.surfacePill) {
        const sKind = pose.surfaceKind || 'dry';
        const showSurf = !pose.flyMode && sKind !== 'dry' && pose.surfaceLabel;
        this.el.surfacePill.classList.toggle('hidden', !showSurf);
        if (showSurf) {
          this.el.surfacePill.textContent = pose.surfaceLabel;
          let cls = 'fps-surface-pill';
          if (sKind === 'wet') cls += ' surf-wet';
          else if (sKind === 'puddle') cls += ' surf-puddle';
          else if (sKind === 'snow' || sKind === 'deep_snow') cls += ' surf-snow';
          else if (sKind === 'ice') cls += ' surf-ice';
          this.el.surfacePill.className = cls;
        }
      }
      const vDom = pose.vehicleDomain || 'land';
      const vSty = pose.vehicleStyle || 'hatchback';
      if (this.el.staminaLabel) {
        this.el.staminaLabel.textContent = !driving
          ? 'ESTAMINA'
          : (vSty === 'bicycle' ? 'PEDALEO' : (vDom === 'air' ? 'POTENCIA' : (vSty === 'sailboat' ? 'AUXILIAR' : 'TURBO')));
      }
      if (this.el.staminaFill) {
        const pct = Math.round(pose.stamina * 100);
        this.el.staminaFill.style.width = pct + '%';
        this.el.staminaFill.style.background = driving
          ? (pct < 25 ? '#f59e0b' : '#38bdf8')
          : (pct < 25 ? '#f59e0b' : '#22c55e');
      }

      if (this.el.driveRow) {
        this.el.driveRow.classList.toggle('hidden', !driving);
        if (driving) {
          if (this.el.gearBadge) this.el.gearBadge.textContent = pose.gearLabel || 'N';
          if (this.el.rpmFill) {
            const maxR = Math.max(100, pose.maxRpm || 6800);
            const rpmPct = Math.max(8, Math.min(100, Math.round(((pose.rpm || 0) / maxR) * 100)));
            this.el.rpmFill.style.width = rpmPct + '%';
            this.el.rpmFill.style.background = rpmPct > 84 ? '#ef4444' : (rpmPct > 65 ? '#f59e0b' : '#38bdf8');
          }
          if (this.el.lightsBadge) {
            this.el.lightsBadge.textContent = pose.headlightsOn ? 'Luces ON' : 'Luces OFF';
            this.el.lightsBadge.classList.toggle('on', Boolean(pose.headlightsOn));
          }
          if (this.el.camBadge) {
            this.el.camBadge.textContent = pose.cameraMode === 'cockpit' ? '1ª Pers.' : '3ª Pers.';
          }
        }
      }

      if (this.el.keysLegendWalk && this.el.keysLegendDrive) {
        this.el.keysLegendWalk.classList.toggle('hidden', driving);
        this.el.keysLegendDrive.classList.toggle('hidden', !driving);
        if (driving && this._lastLegendDom !== vDom + '_' + vSty) {
          this._lastLegendDom = vDom + '_' + vSty;
          if (vDom === 'air') {
            this.el.keysLegendDrive.innerHTML = '<kbd>WASD</kbd> Volar · <kbd>Esp/E</kbd> Subir · <kbd>Q/Ctrl</kbd> Bajar · <kbd>Shift</kbd> Potencia · <kbd>V</kbd> Cám · <kbd>C</kbd> Garaje · <kbd>G</kbd> Bajar';
          } else if (vDom === 'water') {
            this.el.keysLegendDrive.innerHTML = '<kbd>WASD</kbd> Navegar · <kbd>Shift</kbd> Turbo · <kbd>H</kbd> Bocina · <kbd>V</kbd> Cám · <kbd>C</kbd> Garaje · <kbd>G</kbd> Bajar';
          } else if (vDom === 'two_wheel') {
            this.el.keysLegendDrive.innerHTML = '<kbd>WASD</kbd> Conducir · <kbd>Shift</kbd> ' + (vSty === 'bicycle' ? 'Sprint' : 'Turbo') + ' · <kbd>H</kbd> ' + (vSty === 'bicycle' ? 'Timbre' : 'Claxon') + ' · <kbd>V</kbd> Cám · <kbd>C</kbd> Garaje · <kbd>G</kbd> Bajar';
          } else {
            this.el.keysLegendDrive.innerHTML = '<kbd>WASD</kbd> Conducir · <kbd>Esp</kbd> Derrape · <kbd>Shift</kbd> Turbo · <kbd>Q/E</kbd> Interm · <kbd>V</kbd> Cabina · <kbd>C</kbd> Garaje · <kbd>G</kbd> Bajar';
          }
        }
      }
      if (this.el.lockPromptTitle && this.el.lockPromptSub) {
        if (driving) {
          this.el.lockPromptTitle.textContent = vDom === 'air'
            ? 'Haz clic en pantalla para girar la cámara aérea con el ratón'
            : (vDom === 'water' ? 'Haz clic en pantalla para mirar alrededor del barco' : 'Haz clic en pantalla para girar la cámara del vehículo con el ratón');
          this.el.lockPromptSub.innerHTML = vDom === 'air'
            ? '<kbd>WASD</kbd> Volar · <kbd>Espacio/E</kbd> Subir · <kbd>Q/Ctrl</kbd> Bajar · <kbd>Shift</kbd> Potencia · <kbd>C</kbd> Garaje · <kbd>G</kbd> Bajar'
            : (vDom === 'water'
              ? '<kbd>WASD</kbd> Navegar · <kbd>Shift</kbd> Turbo · <kbd>H</kbd> Bocina · <kbd>V</kbd> Cámara · <kbd>C</kbd> Garaje · <kbd>G</kbd> Bajar'
              : '<kbd>WASD</kbd> Conducir · <kbd>Espacio</kbd> Derrape · <kbd>Shift</kbd> Turbo · <kbd>V</kbd> Cámara · <kbd>C</kbd> Garaje · <kbd>G</kbd> Bajar');
        } else {
          this.el.lockPromptTitle.textContent = 'Haz clic en el mapa para mirar con el ratón (360°)';
          this.el.lockPromptSub.innerHTML = '<kbd>WASD</kbd> Mover · <kbd>Shift</kbd> Correr · <kbd>Espacio</kbd> Saltar · <kbd>G</kbd> Vehículo · <kbd>F</kbd> Dron · <kbd>ESC</kbd> Cursor';
        }
      }

      // 6. Minimapa radar rotativo (~30fps para mínimo impacto de CPU)
      this.minimapTimer -= dt;
      if (this.minimapTimer <= 0) {
        this.minimapTimer = 0.033;
        this._drawMinimap(pose, radarEntities);
      }
    }

    _drawCompass(azimuthDeg) {
      const canvas = this.el.compassCanvas;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      const pxPerDeg = 2.6;
      const centerX = w * 0.5;
      const visibleHalfDeg = (w * 0.5) / pxPerDeg + 10;

      // Marcas cada 5 grados
      const startDeg = Math.floor((azimuthDeg - visibleHalfDeg) / 5) * 5;
      const endDeg = Math.ceil((azimuthDeg + visibleHalfDeg) / 5) * 5;

      ctx.save();
      for (let d = startDeg; d <= endDeg; d += 5) {
        const x = centerX + (d - azimuthDeg) * pxPerDeg;
        if (x < 6 || x > w - 6) continue;
        const norm = ((d % 360) + 360) % 360;
        const is15 = norm % 15 === 0;
        const is45 = norm % 45 === 0;

        // Atenuación suave en los bordes laterales
        const edgeFade = Math.min(1, Math.min(x, w - x) / 48);
        ctx.globalAlpha = edgeFade;

        ctx.strokeStyle = is45 ? '#e2e8f0' : 'rgba(203, 213, 225, 0.55)';
        ctx.lineWidth = is45 ? 1.8 : 1;
        ctx.beginPath();
        ctx.moveTo(x, h - 2);
        ctx.lineTo(x, h - (is45 ? 11 : (is15 ? 8 : 5)));
        ctx.stroke();

        const cp = COMPASS_POINTS.find(function (p) { return p.deg === norm; });
        if (cp) {
          ctx.fillStyle = cp.label === 'N' ? '#ef4444' : (cp.major ? '#f8fafc' : '#94a3b8');
          ctx.font = cp.major ? 'bold 13px system-ui, sans-serif' : '600 11px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(cp.label, x, 12);
        } else if (norm % 30 === 0) {
          ctx.fillStyle = 'rgba(148, 163, 184, 0.8)';
          ctx.font = '10px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(String(norm), x, 12);
        }
      }

      // Triángulo indicador central
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.moveTo(centerX, h - 1);
      ctx.lineTo(centerX - 5, h - 7);
      ctx.lineTo(centerX + 5, h - 7);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    _drawMinimap(pose, radarEntities) {
      const canvas = this.el.minimapCanvas;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      const size = canvas.width;
      const half = size * 0.5;
      const mapRadiusPx = half - 8;
      const viewRangeMeters = pose.inVehicle ? 160 : 105; // 105m a pie, 160m conduciendo
      const scale = mapRadiusPx / viewRangeMeters;

      ctx.clearRect(0, 0, size, size);

      // Fondo circular
      ctx.save();
      ctx.beginPath();
      ctx.arc(half, half, mapRadiusPx, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(10, 16, 26, 0.88)';
      ctx.fill();
      ctx.clip();

      // Rotación del mapa para que "arriba" en el minimapa sea hacia donde mira el jugador
      // Un punto relativo (dx, dz) al jugador:
      // forward = (-sin(yaw), -cos(yaw)), right = (cos(yaw), -sin(yaw))
      // En pantalla del minimapa: screenX = half + dot(rel, right)*scale, screenY = half - dot(rel, forward)*scale
      const sinY = Math.sin(pose.yaw);
      const cosY = Math.cos(pose.yaw);

      function worldToMap(wx, wz) {
        const dx = wx - pose.x;
        const dz = wz - pose.z;
        const rightProj = dx * cosY - dz * sinY;
        const fwdProj = -dx * sinY - dz * cosY;
        return {
          x: half + rightProj * scale,
          y: half - fwdProj * scale
        };
      }

      // Anillos sutiles de distancia (40m y 80m)
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(half, half, 40 * scale, 0, Math.PI * 2);
      ctx.arc(half, half, 80 * scale, 0, Math.PI * 2);
      ctx.stroke();

      // Cuadrícula de sectores cargados (verde sutil) y descargándose en segundo plano (azul punteado)
      if (this.radarSectors) {
        const loadedList = this.radarSectors.loaded || [];
        ctx.strokeStyle = 'rgba(34, 197, 94, 0.22)';
        ctx.lineWidth = 1;
        for (let i = 0; i < loadedList.length; i++) {
          const b = loadedList[i];
          const c1 = worldToMap(b.minX, b.minZ);
          const c2 = worldToMap(b.maxX, b.minZ);
          const c3 = worldToMap(b.maxX, b.maxZ);
          const c4 = worldToMap(b.minX, b.maxZ);
          ctx.beginPath();
          ctx.moveTo(c1.x, c1.y); ctx.lineTo(c2.x, c2.y); ctx.lineTo(c3.x, c3.y); ctx.lineTo(c4.x, c4.y);
          ctx.closePath();
          ctx.stroke();
        }

        const loadingList = this.radarSectors.loading || [];
        if (loadingList.length > 0) {
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.65)';
          ctx.fillStyle = 'rgba(56, 189, 248, 0.08)';
          ctx.lineWidth = 1.3;
          ctx.setLineDash([3, 3]);
          for (let i = 0; i < loadingList.length; i++) {
            const b = loadingList[i];
            const c1 = worldToMap(b.minX, b.minZ);
            const c2 = worldToMap(b.maxX, b.minZ);
            const c3 = worldToMap(b.maxX, b.maxZ);
            const c4 = worldToMap(b.minX, b.maxZ);
            ctx.beginPath();
            ctx.moveTo(c1.x, c1.y); ctx.lineTo(c2.x, c2.y); ctx.lineTo(c3.x, c3.y); ctx.lineTo(c4.x, c4.y);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
          }
          ctx.setLineDash([]);
        }
      }

      // 1. Calles OSM
      const cullSq = (viewRangeMeters + 45) * (viewRangeMeters + 45);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (let i = 0; i < this.streets.length; i++) {
        const st = this.streets[i];
        const pts = st.points;
        if (!pts || pts.length < 2) continue;
        // Culling rápido usando primer y medio punto
        const pMid = pts[Math.floor(pts.length * 0.5)];
        const dSq = (pMid.x - pose.x) * (pMid.x - pose.x) + (pMid.z - pose.z) * (pMid.z - pose.z);
        if (dSq > cullSq * 2.2) continue;

        ctx.strokeStyle = st.name ? 'rgba(148, 163, 184, 0.62)' : 'rgba(100, 116, 139, 0.35)';
        ctx.lineWidth = Math.max(1.2, Math.min(5, st.width * scale * 0.85));
        ctx.beginPath();
        for (let k = 0; k < pts.length; k++) {
          const mp = worldToMap(pts[k].x, pts[k].z);
          if (k === 0) ctx.moveTo(mp.x, mp.y);
          else ctx.lineTo(mp.x, mp.y);
        }
        ctx.stroke();
      }

      // 2. Edificios
      const targetId = pose.lookAtHit ? pose.lookAtHit.buildingId : null;
      for (let i = 0; i < this.buildings.length; i++) {
        const b = this.buildings[i];
        const dx = b.centroid.x - pose.x;
        const dz = b.centroid.z - pose.z;
        if (dx * dx + dz * dz > cullSq) continue;

        const ring = b.outerRing;
        if (!ring || ring.length < 3) continue;

        ctx.beginPath();
        for (let k = 0; k < ring.length; k++) {
          const mp = worldToMap(ring[k].x, ring[k].z);
          if (k === 0) ctx.moveTo(mp.x, mp.y);
          else ctx.lineTo(mp.x, mp.y);
        }
        ctx.closePath();

        if (b.id === targetId) {
          ctx.fillStyle = 'rgba(56, 189, 248, 0.65)';
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 1.4;
        } else {
          ctx.fillStyle = 'rgba(71, 85, 105, 0.72)';
          ctx.strokeStyle = 'rgba(203, 213, 225, 0.28)';
          ctx.lineWidth = 0.8;
        }
        ctx.fill();
        ctx.stroke();
      }

      // 2.5. Tráfico rodado y peatones en vivo sobre el radar
      if (radarEntities) {
        const peds = radarEntities.pedestrians || [];
        const pCount = radarEntities.pedestrianCount || 0;
        ctx.fillStyle = 'rgba(226, 232, 240, 0.72)';
        for (let i = 0; i < pCount; i++) {
          const p = peds[i];
          const dx = p.x - pose.x;
          const dz = p.z - pose.z;
          if (dx * dx + dz * dz > cullSq) continue;
          const mp = worldToMap(p.x, p.z);
          ctx.beginPath();
          ctx.arc(mp.x, mp.y, 1.55, 0, Math.PI * 2);
          ctx.fill();
        }

        const vehs = radarEntities.vehicles || [];
        const vCount = radarEntities.vehicleCount || 0;
        for (let i = 0; i < vCount; i++) {
          const v = vehs[i];
          const dx = v.x - pose.x;
          const dz = v.z - pose.z;
          if (dx * dx + dz * dz > cullSq) continue;
          const mp = worldToMap(v.x, v.z);
          ctx.fillStyle = v.braking ? '#ef4444' : '#f59e0b';
          ctx.beginPath();
          ctx.arc(mp.x, mp.y, 2.7, 0, Math.PI * 2);
          ctx.fill();
        }
        if (radarEntities.parkedCar && !pose.inVehicle) {
          const pc = radarEntities.parkedCar;
          const dx = pc.x - pose.x;
          const dz = pc.z - pose.z;
          if (dx * dx + dz * dz <= cullSq) {
            const mp = worldToMap(pc.x, pc.z);
            ctx.fillStyle = '#38bdf8';
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 1.4;
            ctx.fillRect(mp.x - 3.5, mp.y - 3.5, 7, 7);
            ctx.strokeRect(mp.x - 3.5, mp.y - 3.5, 7, 7);
          }
        }
      }

      // 2.8. Ruta GPS guiada en cian brillante sobre el minimapa radar
      if (radarEntities && radarEntities.gpsState && radarEntities.gpsState.active) {
        const rPts = radarEntities.gpsState.routePoints || [];
        if (rPts.length >= 2) {
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.strokeStyle = 'rgba(8, 47, 73, 0.9)';
          ctx.lineWidth = 5.2;
          ctx.beginPath();
          for (let i = 0; i < rPts.length; i++) {
            const mp = worldToMap(rPts[i].x, rPts[i].z);
            if (i === 0) ctx.moveTo(mp.x, mp.y);
            else ctx.lineTo(mp.x, mp.y);
          }
          ctx.stroke();

          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 2.8;
          ctx.stroke();

          // Punto destino (o marcador anclado al borde del radar si está fuera de alcance)
          const endPt = rPts[rPts.length - 1];
          const emp = worldToMap(endPt.x, endPt.z);
          const mdx = emp.x - half;
          const mdy = emp.y - half;
          const mdist = Math.hypot(mdx, mdy);
          let dxDraw = emp.x;
          let dyDraw = emp.y;
          if (mdist > mapRadiusPx - 6) {
            const ratio = (mapRadiusPx - 6) / mdist;
            dxDraw = half + mdx * ratio;
            dyDraw = half + mdy * ratio;
          }
          ctx.fillStyle = '#22c55e';
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(dxDraw, dyDraw, 4.4, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }

      // 3. Cono de visión del jugador en el centro
      const grad = ctx.createRadialGradient(half, half, 2, half, half, 34);
      grad.addColorStop(0, 'rgba(56, 189, 248, 0.36)');
      grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(half, half);
      ctx.arc(half, half, 34, -Math.PI * 0.5 - 0.52, -Math.PI * 0.5 + 0.52);
      ctx.closePath();
      ctx.fill();

      // 4. Flecha del jugador
      ctx.fillStyle = '#38bdf8';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(half, half - 7);
      ctx.lineTo(half + 5.5, half + 5.5);
      ctx.lineTo(half, half + 2.5);
      ctx.lineTo(half - 5.5, half + 5.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.restore();

      // Aro exterior del radar
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.38)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(half, half, mapRadiusPx, 0, Math.PI * 2);
      ctx.stroke();

      // Indicador "N" (Norte) rotando sobre el bisel del radar
      // Norte en mundo es (0, -1): rightProj = sinY, fwdProj = cosY
      const nX = half + sinY * (mapRadiusPx + 1);
      const nY = half - cosY * (mapRadiusPx + 1);
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(nX, nY, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 9.5px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('N', nX, nY + 0.5);
    }
  }

  function escapeHtml(s) {
    const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
    return String(s).replace(/[&<>"']/g, function (c) { return map[c]; });
  }

  GW.Player = GW.Player || {};
  GW.Player.FpsHud = FpsHud;
})(window.GeoWorld = window.GeoWorld || {});
