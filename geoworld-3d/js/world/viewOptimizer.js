// OPTIMIZADOR DE VISIBILIDAD CON 2 NIVELES DE DETALLE (LOD0 DETALLADO + LOD1 LEJANO CAJA/TEJADO)
// - LOD0 (cercano): edificios completos con ventanas PBR, balcones, patios, tejado PNOA y fachadas proyectadas.
// - LOD1 (intermedio/lejano): cajas orientadas + tejado sin ventanas instanciadas en GPU (2 draw calls/sector).
// - Transición con histéresis (±9 m) para evitar parpadeo en la frontera y relleno instantáneo con LOD1 mientras
//   los edificios LOD0 se materializan en cola presupuestada (time-slicing -> 0 tirones y 0 huecos).
(function (GW) {
  'use strict';

  class ViewOptimizer {
    constructor(scene, camera) {
      this.scene = scene;
      this.camera = camera;

      this.enabled = true;
      this.lod1Enabled = true;
      this.baseDrawDistance = GW.CONFIG.FPS_DRAW_DISTANCE || 220;
      this.detailRatio = GW.CONFIG.FPS_DETAIL_RATIO || 0.52;
      this.shadowDistanceWalk = GW.CONFIG.FPS_SHADOW_DISTANCE || 78;
      this.hysteresis = GW.CONFIG.LOD_HYSTERESIS_M || 9;

      this.frustum = new THREE.Frustum();
      this.projScreenMatrix = new THREE.Matrix4();
      this.camDir = new THREE.Vector3();

      this.evalTimer = 0;
      this.lastCamYaw = 0;
      this.pendingBuildQueue = [];
      this.visibleNearGroups = []; // Edificios LOD0 visibles a < 78 m para raycast instantáneo

      this.stats = {
        lod0Buildings: 0,
        lod1Buildings: 0,
        visibleBuildings: 0,
        builtBuildings: 0,
        totalBuildings: 0,
        shadowCasters: 0,
        detailDist: Math.round(this.baseDrawDistance * this.detailRatio),
        effectiveDrawDist: this.baseDrawDistance
      };
    }

    setEnabled(enabled) {
      this.enabled = Boolean(enabled);
      this.evalTimer = 0;
    }

    setLod1Enabled(enabled) {
      this.lod1Enabled = Boolean(enabled);
      this.evalTimer = 0;
    }

    setBaseDrawDistance(meters) {
      this.baseDrawDistance = Math.max(100, Math.min(360, Number(meters) || 220));
      this.evalTimer = 0;
    }

    getEffectiveDrawDistance(mode) {
      if (mode === 'drive') return this.baseDrawDistance + (GW.CONFIG.DRIVE_DRAW_BONUS || 80);
      if (mode === 'drone') return this.baseDrawDistance + (GW.CONFIG.DRONE_DRAW_BONUS || 150);
      return this.baseDrawDistance;
    }

    getDetailDistance(mode) {
      const total = this.getEffectiveDrawDistance(mode);
      if (!this.lod1Enabled) return total;
      if (mode === 'orbit') return GW.CONFIG.ORBIT_LOD1_DISTANCE || 280;
      return Math.max(65, Math.round(total * this.detailRatio));
    }

    getShadowDistance(mode) {
      const base = this.shadowDistanceWalk;
      if (mode === 'drive') return base + 24;
      if (mode === 'drone') return base + 40;
      return base;
    }

    syncFog(mode, horizonColor, weatherState) {
      const col = horizonColor ? horizonColor.clone() : (this.scene.fog ? this.scene.fog.color.clone() : new THREE.Color(0xc7e2f8));
      const isFirstPersonGame = (mode === 'walk' || mode === 'drive' || mode === 'drone');
      const w = weatherState || {};
      const fogAmt = Math.max(0, Math.min(1, (w.fogFactor || 0) + (w.rainIntensity || 0) * 0.28 + (w.snowIntensity || 0) * 0.32));

      if (isFirstPersonGame && this.enabled) {
        const effD = this.getEffectiveDrawDistance(mode);
        const visScale = 1.0 - fogAmt * 0.58;
        const nearFog = Math.max(18, effD * 0.58 * visScale);
        const farFog = Math.max(75, effD * 1.05 * visScale);
        if (!(this.scene.fog instanceof THREE.Fog)) {
          this.scene.fog = new THREE.Fog(col, nearFog, farFog);
        } else {
          this.scene.fog.color.copy(col);
          this.scene.fog.near = nearFog;
          this.scene.fog.far = farFog;
        }
      } else {
        const dens = 0.00115 + fogAmt * 0.0038;
        if (!(this.scene.fog instanceof THREE.FogExp2)) {
          this.scene.fog = new THREE.FogExp2(col, dens);
        } else {
          this.scene.fog.color.copy(col);
          this.scene.fog.density = dens;
        }
      }
    }

    update(dt, mode, streamer, playerPos) {
      if (!streamer) return this.stats;

      const records = streamer.allBuildingRecords || [];
      const labels = streamer.allStreetLabels || [];
      const isGameMode = (mode === 'walk' || mode === 'drive' || mode === 'drone');
      const smartActive = this.enabled && isGameMode;

      this.camera.getWorldDirection(this.camDir);
      const curYaw = Math.atan2(this.camDir.x, this.camDir.z);
      let yawDelta = Math.abs(curYaw - this.lastCamYaw);
      if (yawDelta > Math.PI) yawDelta = Math.PI * 2 - yawDelta;

      let lodDirty = false;
      this.evalTimer -= dt;
      if (this.evalTimer <= 0 || yawDelta > 0.045) {
        this.evalTimer = 0.055; // ~18 Hz en reposo, instantáneo al girar
        this.lastCamYaw = curYaw;
        this._evaluateVisibility(mode, smartActive, records, labels, playerPos);
        lodDirty = true;
      }

      // Materializar edificios LOD0 pendientes con presupuesto por frame (mientras tanto se ve su caja LOD1!)
      if (this.pendingBuildQueue.length > 0) {
        const budget = smartActive
          ? (GW.CONFIG.LAZY_BUILD_BUDGET_FPS || 12)
          : (GW.CONFIG.LAZY_BUILD_BUDGET_ORBIT || 26);

        let builtThisFrame = 0;
        while (builtThisFrame < budget && this.pendingBuildQueue.length > 0) {
          const item = this.pendingBuildQueue.shift();
          const rec = item.rec;
          if (!rec || rec.built || rec.disposed) continue;
          rec.ensureBuilt();
          rec.setShadows(item.wantShadow);
          rec.setLod(2);
          this.stats.builtBuildings++;
          if (this.stats.lod1Buildings > 0) this.stats.lod1Buildings--;
          this.stats.lod0Buildings++;
          builtThisFrame++;
          lodDirty = true;
        }
      }

      if (lodDirty && streamer.flushLod1Updates) {
        streamer.flushLod1Updates();
      }

      return this.stats;
    }

    _evaluateVisibility(mode, smartActive, records, labels, playerPos) {
      this.camera.updateMatrixWorld();
      this.projScreenMatrix.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse);
      this.frustum.setFromProjectionMatrix(this.projScreenMatrix);

      const refX = playerPos ? playerPos.x : this.camera.position.x;
      const refZ = playerPos ? playerPos.z : this.camera.position.z;

      const effectiveDrawDist = smartActive ? this.getEffectiveDrawDistance(mode) : 950;
      const detailDist = smartActive
        ? this.getDetailDistance(mode)
        : (this.lod1Enabled ? (GW.CONFIG.ORBIT_LOD1_DISTANCE || 280) : 950);
      const shadowDist = smartActive ? this.getShadowDistance(mode) : 340;
      const landmarkMinH = GW.CONFIG.LANDMARK_HEIGHT_M || 20;
      const safetyBubble = mode === 'drive' ? 30 : 22;
      const hyst = this.hysteresis;

      const toBuild = [];
      const nearGroups = [];
      let lod0Count = 0;
      let lod1Count = 0;
      let builtCount = 0;
      let shadowCount = 0;

      for (let i = 0; i < records.length; i++) {
        const rec = records[i];
        if (!rec || rec.disposed) continue;
        if (rec.built) builtCount++;

        const b = rec.building;
        const dx = b.centroid.x - refX;
        const dz = b.centroid.z - refZ;
        const distSq = dx * dx + dz * dz;
        if (smartActive) {
          const quickMax = (b.heightMeters >= landmarkMinH ? (effectiveDrawDist + 75) : effectiveDrawDist) + rec.radiusXZ;
          if (distSq > quickMax * quickMax) {
            rec.setLod(0);
            continue;
          }
        }
        const centerDist = Math.sqrt(distSq);
        const edgeDist = Math.max(0, centerDist - rec.radiusXZ);

        // 1. Test de distancia máxima y Frustum 3D
        let isVisible = true;
        if (smartActive) {
          const maxAllowed = b.heightMeters >= landmarkMinH
            ? (effectiveDrawDist + 75)
            : effectiveDrawDist;

          if (edgeDist > maxAllowed) {
            isVisible = false;
          } else if (edgeDist > safetyBubble) {
            isVisible = this.frustum.intersectsSphere(rec.boundingSphere);
          }
        } else {
          if (edgeDist > 90) {
            isVisible = this.frustum.intersectsSphere(rec.boundingSphere);
          }
        }

        if (!isVisible) {
          rec.setLod(0);
          continue;
        }

        // 2. Selección entre LOD0 (detallado con ventanas) y LOD1 (caja + tejado sin ventanas) con histéresis
        let wantLod0 = true;
        if (this.lod1Enabled) {
          // Mantener edificios con foto proyectada personalizada un poco más tiempo en LOD0 (O(1))
          const customBonus = rec.hasCustomPhoto ? 40 : 0;
          const threshold = (rec.lodState === 2)
            ? (detailDist + customBonus + hyst)
            : (detailDist + customBonus - hyst * 0.5);

          wantLod0 = (edgeDist <= threshold);
        }

        if (wantLod0) {
          const wantShadow = (edgeDist <= shadowDist);
          if (wantShadow) shadowCount++;

          if (rec.built) {
            rec.setShadows(wantShadow);
            rec.setLod(2);
            lod0Count++;
            if (edgeDist <= 78) nearGroups.push(rec.group);
          } else {
            // Mostrar proxy LOD1 inmediatamente mientras espera turno en cola de construcción LOD0
            if (this.lod1Enabled) {
              rec.setLod(1);
              lod1Count++;
            } else {
              rec.setLod(0);
            }
            toBuild.push({ rec: rec, dist: edgeDist, wantShadow: wantShadow });
          }
        } else {
          // Edificio lejano simplificado: solo caja + tejado sin ventanas (sin sombras)
          rec.setShadows(false);
          rec.setLod(1);
          lod1Count++;
        }
      }

      if (toBuild.length > 1) {
        toBuild.sort(function (a, b) { return a.dist - b.dist; });
      }
      this.pendingBuildQueue = toBuild;
      this.visibleNearGroups = nearGroups;

      // Culling de carteles 3D de nombres de calles
      const labelMaxDist = smartActive ? (mode === 'drive' ? 125 : 85) : 450;
      const labelMaxSq = labelMaxDist * labelMaxDist;
      const camFwdX = this.camDir.x;
      const camFwdZ = this.camDir.z;

      for (let i = 0; i < labels.length; i++) {
        const l = labels[i];
        const dx = l.x - refX;
        const dz = l.z - refZ;
        const dSq = dx * dx + dz * dz;
        if (dSq > labelMaxSq) {
          l.sprite.visible = false;
        } else if (smartActive && dSq > 225) {
          const dot = dx * camFwdX + dz * camFwdZ;
          l.sprite.visible = dot > 0;
        } else {
          l.sprite.visible = true;
        }
      }

      this.stats.lod0Buildings = lod0Count;
      this.stats.lod1Buildings = lod1Count;
      this.stats.visibleBuildings = lod0Count + lod1Count;
      this.stats.builtBuildings = builtCount;
      this.stats.totalBuildings = records.length;
      this.stats.shadowCasters = shadowCount;
      this.stats.detailDist = Math.round(detailDist);
      this.stats.effectiveDrawDist = Math.round(effectiveDrawDist);
    }

    getNearbyVisibleBuildingGroups() {
      return this.visibleNearGroups;
    }

    clearPendingQueue() {
      this.pendingBuildQueue = [];
      this.visibleNearGroups = [];
      this.evalTimer = 0;
      this.stats.lod0Buildings = 0;
      this.stats.lod1Buildings = 0;
      this.stats.visibleBuildings = 0;
      this.stats.builtBuildings = 0;
      this.stats.totalBuildings = 0;
      this.stats.shadowCasters = 0;
    }

    forceReevaluate() {
      this.evalTimer = 0;
    }
  }

  GW.World = GW.World || {};
  GW.World.ViewOptimizer = ViewOptimizer;
})(window.GeoWorld = window.GeoWorld || {});
