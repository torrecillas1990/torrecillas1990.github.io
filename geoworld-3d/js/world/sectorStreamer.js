// STREAMER INFINITO DE MUNDO ABIERTO — CARGA INCREMENTAL Y LIMPIEZA REAL DE MEMORIA (ÓRBITA + 1ªP + COCHE)
// - Sin límite de área definida: puedes desplazarte indefinidamente por todo el mundo en vista Orbital,
//   1ª Persona, Dron o Conducción; el mundo se descarga de forma incremental (1 sector cada vez) alrededor del foco.
// - Presupuesto estricto de sectores activos (MAX_LOADED_SECTORS_ORBIT / MAX_LOADED_SECTORS_FPS): limpia y libera
//   automáticamente los sectores lejanos para no saturar nunca CPU, GPU ni RAM.
// - Liberación integral de VRAM/RAM: destruye geometrías, materiales, texturas por sector (carteles, fachadas
//   proyectadas), texturas de ortofoto/PBR/hidrología al salir de caché LRU y vacía los <canvas> de respaldo.
(function (GW) {
  'use strict';

  function yieldFrame() {
    return new Promise(function (resolve) {
      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(function () { resolve(); });
      } else {
        setTimeout(resolve, 0);
      }
    });
  }

  function sectorKey(gx, gz) {
    return gx + ',' + gz;
  }

  function directionLabel(dx, dz) {
    if (dx === 0 && dz < 0) return 'Norte';
    if (dx > 0 && dz < 0) return 'Noreste';
    if (dx > 0 && dz === 0) return 'Este';
    if (dx > 0 && dz > 0) return 'Sureste';
    if (dx === 0 && dz > 0) return 'Sur';
    if (dx < 0 && dz > 0) return 'Suroeste';
    if (dx < 0 && dz === 0) return 'Oeste';
    if (dx < 0 && dz < 0) return 'Noroeste';
    return 'Centro';
  }

  function distanceToBoundsEdge(x, z, bounds) {
    const cx = Math.max(bounds.minX, Math.min(bounds.maxX, x));
    const cz = Math.max(bounds.minZ, Math.min(bounds.maxZ, z));
    return Math.hypot(x - cx, z - cz);
  }

  function disposeTextureSafe(tex, allowRawOwned) {
    if (!tex) return;
    const ud = tex.userData || {};
    if (ud.shared) return;
    if (ud.rawOwned && !allowRawOwned) return;
    const img = tex.image;
    tex.dispose();
    if (allowRawOwned && img && typeof HTMLCanvasElement !== 'undefined' && img instanceof HTMLCanvasElement) {
      img.width = 0;
      img.height = 0;
    }
  }

  const MAT_TEX_SLOTS = ['map', 'normalMap', 'roughnessMap', 'bumpMap', 'emissiveMap', 'alphaMap', 'metalnessMap'];

  class SectorStreamer {
    constructor(worldRoot, callbacks) {
      this.worldRoot = worldRoot;
      this.callbacks = callbacks || {};

      this.anchorProjection = null;
      this.compositeSampler = null;
      this.sessionId = 0;

      this.autoStreamEnabled = true;
      this.smartViewEnabled = true;
      this.usePersistentCache = true;
      this.cacheHitsCount = 0;
      this.useCorsRelay = true;
      this.useOvertureBuildings = true;
      this.graphicsQuality = 'high';
      this.layerFlags = {
        terrain: true,
        water: true,
        bridges: true,
        boats: true,
        buildings: true,
        pnoaRoofs: true,
        roofs3d: true,
        streets: true,
        trees: true,
        furniture: true,
        wireframe: false
      };
      this.nightIntensity = 0;
      this.rainWetness = 0;
      this.weatherState = (GW.World && GW.World.SurfaceWeather)
        ? new GW.World.SurfaceWeather.SurfaceWeatherState()
        : null;
      this.sunDir = new THREE.Vector3(0.4, 0.75, 0.5).normalize();
      this.skyColor = new THREE.Color(0xc7e2f8);
      this.sunColor = new THREE.Color(0xfff5d6);

      this.loadedSectors = new Map();
      this.loadingSectors = new Map();
      this.loadingPlaceholders = new Map();
      this.activeAbortControllers = new Map();
      this.rawCache = new Map();
      this.failedCooldown = new Map();

      this.queue = [];
      this.activeWorkers = 0;
      this._pumpTimers = new Set();
      this.zoneKind = 'urban';
      this.lastFetchFinishedAt = 0;
      this.totalUnloadedCount = 0;

      this.currentFocusSector = { gx: 0, gz: 0 };
      this.lastFocusWorld = { x: 0, z: 0 };
      this.lastFocusDir = { x: 0, z: -1 };
      this.lastViewOpts = { mode: 'orbit', drawDistance: 220, cameraDist: 220, speedMs: 0 };
      this.focusSpeedMs = 0;
      this.lastFocusTimeMs = 0;

      // Catálogos agregados para consultas rápidas desde main / fpsController / viewOptimizer
      this.allBuildings = [];
      this.allBuildingRecords = [];
      this.allStreets = [];
      this.allStreetLabels = [];
      this.allWallCatalog = [];
      this.wallMap = new Map();
      this.buildingMap = new Map();
      this.terrainMeshes = [];
      this.allPropColliders = [];
      this.buildingGroups = [];
      this.totalTreesCount = 0;
      this.totalBoatsCount = 0;
    }

    /**
     * Cancela al instante cualquier descarga/temporizador en curso y borra por completo
     * todos los sectores, placeholders, caché en RAM/VRAM y muestreadores del mundo anterior.
     */
    _abortSectorFetch(key) {
      const ctrl = this.activeAbortControllers.get(key);
      if (ctrl) {
        try { ctrl.abort(); } catch (e) { /* noop */ }
        this.activeAbortControllers.delete(key);
      }
    }

    _abortAllFetches() {
      this.activeAbortControllers.forEach(function (ctrl) {
        try { ctrl.abort(); } catch (e) { /* noop */ }
      });
      this.activeAbortControllers.clear();
    }

    cancelAndPurgeAll(preserveStats) {
      this.sessionId++;
      this._abortAllFetches();
      this._pumpTimers.forEach(function (tid) { clearTimeout(tid); });
      this._pumpTimers.clear();
      this.queue = [];
      this.activeWorkers = 0;

      this.disposeAllSectors();
      this._clearAllRawCache();
      this._clearAllPlaceholders();
      this._sweepWorldRootOrphans();
      this.failedCooldown.clear();
      this.loadingSectors.clear();

      if (this.compositeSampler) {
        if (this.compositeSampler.samplers) this.compositeSampler.samplers.clear();
        if (this.compositeSampler.deckQueries) this.compositeSampler.deckQueries.clear();
      }
      this.anchorProjection = null;
      this.compositeSampler = null;
      if (!preserveStats) {
        this.totalUnloadedCount = 0;
      }
      this._notifyStreamingStatus();
    }

    _sweepWorldRootOrphans() {
      if (!this.worldRoot) return;
      for (let i = this.worldRoot.children.length - 1; i >= 0; i--) {
        const ch = this.worldRoot.children[i];
        if (!ch || !ch.name) continue;
        if (ch.name.indexOf('Sector_') === 0 || ch.name.indexOf('Placeholder_') === 0) {
          this.worldRoot.remove(ch);
          this._disposeGroupTree(ch);
        }
      }
    }

    async resetAndLoadOrigin(lat, lon, radiusMeters, options) {
      const opts = options || {};
      this.cancelAndPurgeAll(Boolean(opts.preserveStats));
      const mySession = this.sessionId;

      if (opts.useCorsRelay != null) this.useCorsRelay = Boolean(opts.useCorsRelay);
      if (opts.useOvertureBuildings != null) this.useOvertureBuildings = Boolean(opts.useOvertureBuildings);
      if (opts.graphicsQuality) this.graphicsQuality = opts.graphicsQuality;
      if (opts.autoStreamEnabled != null) this.autoStreamEnabled = Boolean(opts.autoStreamEnabled);
      if (opts.smartViewEnabled != null) this.smartViewEnabled = Boolean(opts.smartViewEnabled);
      if (opts.usePersistentCache != null) this.usePersistentCache = Boolean(opts.usePersistentCache);

      const chunkRadius = radiusMeters || GW.CONFIG.CHUNK_RADIUS_METERS || 140;
      this.anchorProjection = new GW.Geo.LocalProjection(lat, lon, chunkRadius);
      this.compositeSampler = new GW.Sources.IgnRelieve.CompositeElevationSampler(this.anchorProjection);
      if (opts.reliefExaggeration != null) {
        this.compositeSampler.setExaggeration(opts.reliefExaggeration);
      }

      this.currentFocusSector = { gx: 0, gz: 0 };
      this.lastFocusWorld = { x: 0, z: 0 };

      const originInfo = await this._loadAndMountSector(0, 0, mySession, true);

      const initialMode = (opts.viewOpts && opts.viewOpts.mode) || 'orbit';
      this.lastViewOpts = opts.viewOpts || {
        mode: initialMode,
        drawDistance: GW.CONFIG.FPS_DRAW_DISTANCE || 220,
        cameraDist: 200
      };

      // Comenzar a poblar incrementalmente los vecinos inmediatos alrededor del punto de inicio
      if (this.autoStreamEnabled && mySession === this.sessionId) {
        this.updateFocus(0, 0, 0, -1, this.lastViewOpts);
      }

      return originInfo;
    }

    /**
     * Motor incremental de streaming y limpieza continua para TODOS los modos (Órbita, 1ª Persona, Dron, Coche):
     * 1) Limpia sectores lejanos y aplica el tope estricto de sectores simultáneos (evitando saturación de VRAM/RAM).
     * 2) Encola poco a poco (1 a 1) los sectores que rodean el foco actual priorizando el centro y la dirección de vista.
     */
    updateFocus(worldX, worldZ, dirX, dirZ, viewOpts) {
      if (!this.anchorProjection) return;

      const now = Date.now();
      const dtSec = this.lastFocusTimeMs > 0 ? Math.max(0.02, Math.min(2.0, (now - this.lastFocusTimeMs) / 1000)) : 0.25;
      const movedDist = Math.hypot(worldX - this.lastFocusWorld.x, worldZ - this.lastFocusWorld.z);
      const instSpeed = (viewOpts && Number.isFinite(viewOpts.speedMs)) ? Math.max(0, viewOpts.speedMs) : (movedDist / dtSec);
      this.focusSpeedMs = this.focusSpeedMs * 0.55 + instSpeed * 0.45;
      this.lastFocusTimeMs = now;

      this.lastFocusWorld.x = worldX;
      this.lastFocusWorld.z = worldZ;
      if (Number.isFinite(dirX) && Number.isFinite(dirZ)) {
        const dLen = Math.hypot(dirX, dirZ);
        if (dLen > 1e-4) {
          this.lastFocusDir.x = dirX / dLen;
          this.lastFocusDir.z = dirZ / dLen;
        }
      }
      if (viewOpts) this.lastViewOpts = viewOpts;

      const mode = (this.lastViewOpts && this.lastViewOpts.mode) || 'orbit';
      const drawDist = (this.lastViewOpts && this.lastViewOpts.drawDistance) || (GW.CONFIG.FPS_DRAW_DISTANCE || 220);
      const camDist = (this.lastViewOpts && this.lastViewOpts.cameraDist) || 220;
      const isOrbit = (mode === 'orbit');
      const isFocusedView = this.smartViewEnabled && !isOrbit;

      const sc = this.anchorProjection.worldXZToSectorCoords(worldX, worldZ);
      this.currentFocusSector = sc;
      const curKey = sectorKey(sc.gx, sc.gz);

      const sSize = this.anchorProjection.radiusMeters * 2;
      const speedMs = this.focusSpeedMs;
      // Factor de velocidad normalizado (0 = parado, 1 = ~144 km/h o vuelo rápido)
      const speedFactor = Math.max(0, Math.min(1.6, speedMs / 40.0));
      const hasDir = Math.hypot(this.lastFocusDir.x, this.lastFocusDir.z) > 0.1;
      const fDirX = this.lastFocusDir.x;
      const fDirZ = this.lastFocusDir.z;

      const maxLoaded = isOrbit
        ? (GW.CONFIG.MAX_LOADED_SECTORS_ORBIT || 9)
        : (GW.CONFIG.MAX_LOADED_SECTORS_FPS || 7);

      // Proporción delantera vs trasera según velocidad:
      // A mayor velocidad, adelantamos la carga frontal y reducimos en la misma proporción el margen trasero.
      const forwardBoost = speedFactor * sSize * 0.85;
      const forwardPrefetch = isOrbit
        ? Math.max(70, Math.min(sSize * 1.45, camDist * 0.65 + forwardBoost * 0.55))
        : (drawDist + (mode === 'drive' ? 72 : 44) + forwardBoost);
      const sideSafetyMargin = isOrbit
        ? Math.max(55, Math.min(sSize * 0.85, camDist * 0.48))
        : Math.max(26, (mode === 'drive' ? 78 : 48) - speedFactor * 22);

      const baseUnloadDist = isOrbit
        ? (Math.max(sSize * 0.72, Math.min(sSize * 1.15, camDist * 0.78)) + sSize * 0.22)
        : Math.max(sSize * 0.62, drawDist + 60);
      const rearShrink = Math.min(0.55, speedFactor * 0.42);
      const cheb2Hysteresis = sSize * Math.max(0.06, 0.22 - speedFactor * 0.12);

      // -----------------------------------------------------------------------
      // 1. LIMPIEZA PROPORCIONAL DETRÁS DE LA CÁMARA + TOPE ESTRICTO DE MEMORIA
      // -----------------------------------------------------------------------
      const keysToRemove = [];
      const keptCandidates = [];

      this.loadedSectors.forEach(function (sec, key) {
        const isCurrent = (key === curKey);
        const edgeDist = distanceToBoundsEdge(worldX, worldZ, sec.bounds);
        const cheb = Math.max(Math.abs(sec.gx - sc.gx), Math.abs(sec.gz - sc.gz));

        const toSecX = sec.bounds.centerX - worldX;
        const toSecZ = sec.bounds.centerZ - worldZ;
        const toLen = Math.hypot(toSecX, toSecZ) || 1;
        const alignDot = hasDir ? ((toSecX * fDirX + toSecZ * fDirZ) / toLen) : 0;

        const isBehind = hasDir && (alignDot < -0.25);
        const effectiveUnload = isBehind ? (baseUnloadDist * (1.0 - rearShrink)) : baseUnloadDist;
        const dropCheb2 = isBehind && speedFactor > 0.22 && edgeDist > (sSize * 0.08);

        if (!isCurrent && (cheb >= 3 || dropCheb2 || (cheb >= 2 && edgeDist > cheb2Hysteresis) || edgeDist > effectiveUnload)) {
          keysToRemove.push(key);
        } else {
          keptCandidates.push({ key: key, isCurrent: isCurrent, edgeDist: edgeDist, isBehind: isBehind });
        }
      });

      // Tope estricto: si excedemos maxLoaded, expulsar primero los sectores traseros más lejanos
      if (keptCandidates.length > maxLoaded) {
        keptCandidates.sort(function (a, b) {
          if (a.isCurrent !== b.isCurrent) return a.isCurrent ? -1 : 1;
          if (a.isBehind !== b.isBehind) return a.isBehind ? 1 : -1;
          return a.edgeDist - b.edgeDist;
        });
        for (let i = maxLoaded; i < keptCandidates.length; i++) {
          if (!keptCandidates[i].isCurrent) {
            keysToRemove.push(keptCandidates[i].key);
          }
        }
      }

      // Abortar descargas en curso que hayan quedado atrás o demasiado lejos (>2 sectores) al avanzar rápido
      const selfRef = this;
      const allowRing2 = speedFactor > 0.38;
      this.loadingSectors.forEach(function (info, key) {
        const chebLoad = Math.max(Math.abs(info.gx - sc.gx), Math.abs(info.gz - sc.gz));
        const lx = info.bounds.centerX - worldX;
        const lz = info.bounds.centerZ - worldZ;
        const lLen = Math.hypot(lx, lz) || 1;
        const lDot = hasDir ? ((lx * fDirX + lz * fDirZ) / lLen) : 0;

        if (chebLoad >= 3 || (chebLoad >= 2 && (!allowRing2 || lDot < 0.25))) {
          selfRef._abortSectorFetch(key);
          return;
        }
        if (hasDir && speedFactor > 0.28 && lDot < -0.45) {
          selfRef._abortSectorFetch(key);
        }
      });

      if (keysToRemove.length > 0) {
        for (let i = 0; i < keysToRemove.length; i++) {
          this._unmountSector(keysToRemove[i]);
        }
        this._pruneRawCache();
        this._pruneUnusedFacadeCache(16);
        this._rebuildAggregates();
        this._notifyWorldUpdated(null, true, false);
      }

      if (!this.autoStreamEnabled) {
        this.queue = [];
        return;
      }

      // -----------------------------------------------------------------------
      // 2. CARGA INCREMENTAL SEGÚN VELOCIDAD DELANTE DE LA CÁMARA
      // -----------------------------------------------------------------------
      // En conducción/vuelo rápido (> ~55 km/h), mirar 2 sectores por delante en el cono frontal para 0 bloqueos
      const ringRadius = allowRing2 ? 2 : 1;
      const desired = [];

      for (let dz = -ringRadius; dz <= ringRadius; dz++) {
        for (let dx = -ringRadius; dx <= ringRadius; dx++) {
          const chebCand = Math.max(Math.abs(dx), Math.abs(dz));
          const gx = sc.gx + dx;
          const gz = sc.gz + dz;
          const key = sectorKey(gx, gz);
          if (this.loadedSectors.has(key) || this.loadingSectors.has(key)) continue;

          const coolUntil = this.failedCooldown.get(key) || 0;
          if (now < coolUntil) continue;

          const isCurrent = (dx === 0 && dz === 0);
          const candidateBounds = {
            minX: gx * sSize - this.anchorProjection.radiusMeters,
            maxX: gx * sSize + this.anchorProjection.radiusMeters,
            minZ: gz * sSize - this.anchorProjection.radiusMeters,
            maxZ: gz * sSize + this.anchorProjection.radiusMeters,
            centerX: gx * sSize,
            centerZ: gz * sSize,
            sizeMeters: sSize
          };
          const edgeDist = distanceToBoundsEdge(worldX, worldZ, candidateBounds);
          const toSecX = candidateBounds.centerX - worldX;
          const toSecZ = candidateBounds.centerZ - worldZ;
          const toLen = Math.hypot(toSecX, toSecZ) || 1;
          const alignDot = hasDir ? ((toSecX * fDirX + toSecZ * fDirZ) / toLen) : 1.0;

          if (!isCurrent) {
            // Anillo 2 estrictamente reservado al cono frontal directo
            if (chebCand >= 2) {
              if (!hasDir || alignDot < 0.48 || edgeDist > forwardPrefetch) continue;
            } else if (isFocusedView) {
              const neededByProximity = edgeDist <= sideSafetyMargin;
              const neededByViewCone = (edgeDist <= forwardPrefetch) && (alignDot >= (speedFactor > 0.35 ? 0.05 : -0.10));
              if (!neededByProximity && !neededByViewCone) continue;
            } else if (isOrbit) {
              const neededNear = edgeDist <= sideSafetyMargin;
              const neededForward = (edgeDist <= forwardPrefetch) && (alignDot >= -0.20);
              if (!neededNear && !neededForward) continue;
            }
          }

          const lookDist = isOrbit ? Math.min(sSize * 0.55, camDist * 0.35 + forwardBoost * 0.4) : Math.min(sSize * 0.75, drawDist + forwardBoost * 0.5);
          const lookTargetX = worldX + fDirX * lookDist;
          const lookTargetZ = worldZ + fDirZ * lookDist;
          const distLook = Math.hypot(candidateBounds.centerX - lookTargetX, candidateBounds.centerZ - lookTargetZ);
          // Priorizar fuertemente lo que está delante de la cámara cuando hay velocidad
          const frontBonus = hasDir ? (-alignDot * (90 + speedFactor * 160)) : 0;
          const priority = isCurrent ? -10000 : (edgeDist * 0.55 + distLook * 0.35 + frontBonus);

          desired.push({ gx: gx, gz: gz, key: key, priority: priority, dx: dx, dz: dz, isCurrent: isCurrent });
        }
      }

      if (desired.length > 0) {
        desired.sort(function (a, b) { return a.priority - b.priority; });
        const slotsAvailable = Math.max(1, maxLoaded - this.loadedSectors.size - this.loadingSectors.size);
        const maxQueueLen = desired[0].isCurrent ? Math.max(1, slotsAvailable) : Math.min(speedFactor > 0.4 ? 4 : 3, slotsAvailable);
        this.queue = desired.slice(0, maxQueueLen);
        this._pumpQueue();
      } else {
        this.queue = [];
      }
    }

    _createLoadingPlaceholder(key, bounds) {
      if (this.loadingPlaceholders.has(key)) return;
      const grp = new THREE.Group();
      grp.name = 'Placeholder_' + key;
      const y = this.compositeSampler ? (this.compositeSampler.getSceneY(bounds.centerX, bounds.centerZ) + 0.35) : 0.35;

      const pts = [
        new THREE.Vector3(bounds.minX + 1, y, bounds.minZ + 1),
        new THREE.Vector3(bounds.maxX - 1, y, bounds.minZ + 1),
        new THREE.Vector3(bounds.maxX - 1, y, bounds.maxZ - 1),
        new THREE.Vector3(bounds.minX + 1, y, bounds.maxZ - 1)
      ];
      const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
      const lineMat = new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.45 });
      const border = new THREE.LineLoop(lineGeo, lineMat);

      const planeGeo = new THREE.PlaneGeometry(bounds.sizeMeters - 2, bounds.sizeMeters - 2, 4, 4);
      planeGeo.rotateX(-Math.PI / 2);
      planeGeo.translate(bounds.centerX, y - 0.1, bounds.centerZ);
      const planeMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        wireframe: true,
        transparent: true,
        opacity: 0.14,
        depthWrite: false
      });
      const gridMesh = new THREE.Mesh(planeGeo, planeMat);

      grp.add(border, gridMesh);
      this.worldRoot.add(grp);
      this.loadingPlaceholders.set(key, grp);
    }

    _removeLoadingPlaceholder(key) {
      const grp = this.loadingPlaceholders.get(key);
      if (!grp) return;
      this.worldRoot.remove(grp);
      grp.traverse(function (obj) {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) obj.material.dispose();
      });
      this.loadingPlaceholders.delete(key);
    }

    _clearAllPlaceholders() {
      const keys = Array.from(this.loadingPlaceholders.keys());
      for (let i = 0; i < keys.length; i++) this._removeLoadingPlaceholder(keys[i]);
    }

    _pumpQueue() {
      if (this.queue.length === 0 || !this.autoStreamEnabled || !this.anchorProjection) return;
      const isFast = this.focusSpeedMs > 12 || this.zoneKind === 'highway' || this.zoneKind === 'interurban';
      const maxConcurrent = isFast ? 2 : 1;

      while (this.activeWorkers < maxConcurrent && this.queue.length > 0) {
        const item = this.queue.shift();
        if (!item || this.loadedSectors.has(item.key) || this.loadingSectors.has(item.key)) {
          continue;
        }

        // Descartar solo si el sector quedó atrás o a > 2 sectores de distancia
        const chebNow = Math.max(
          Math.abs(item.gx - this.currentFocusSector.gx),
          Math.abs(item.gz - this.currentFocusSector.gz)
        );
        const allowFar = this.focusSpeedMs > 15;
        if (chebNow >= 3 || (chebNow >= 2 && !allowFar)) {
          continue;
        }

        const mySession = this.sessionId;
        this.activeWorkers++;
        const self = this;
        const sectorProj = this.anchorProjection.createSectorProjection(item.gx, item.gz);
        this.loadingSectors.set(item.key, {
          gx: item.gx,
          gz: item.gz,
          bounds: sectorProj.bounds,
          dirLabel: directionLabel(item.gx - this.currentFocusSector.gx, item.gz - this.currentFocusSector.gz)
        });
        this._createLoadingPlaceholder(item.key, sectorProj.bounds);
        this._notifyStreamingStatus();

        const fromIdbHint = Boolean(
          this.usePersistentCache && GW.Sources && GW.Sources.SectorCacheDB &&
          GW.Sources.SectorCacheDB.hasFastHint(sectorProj.bounds)
        );
        const fromCache = this.rawCache.has(item.key) || fromIdbHint;
        const elapsed = Date.now() - this.lastFetchFinishedAt;
        const baseDelay = GW.CONFIG.STREAM_DELAY_MS || 480;
        const speedScale = Math.max(0.22, 1.0 - Math.min(0.78, this.focusSpeedMs / 45.0));
        const urgent = item.priority < -50000;
        const waitMs = (fromCache || urgent) ? 10 : Math.max(55, Math.round(baseDelay * speedScale) - elapsed);

        const tid = setTimeout(async function () {
          self._pumpTimers.delete(tid);
          if (mySession !== self.sessionId) {
            self._removeLoadingPlaceholder(item.key);
            self.loadingSectors.delete(item.key);
            self.activeWorkers = Math.max(0, self.activeWorkers - 1);
            return;
          }
          try {
            const mountedSec = await self._loadAndMountSector(item.gx, item.gz, mySession, false);
            if (!fromCache && mountedSec && (!mountedSec.meta || !mountedSec.meta.fromIdbCache)) {
              self.lastFetchFinishedAt = Date.now();
            }
          } catch (err) {
            console.warn('[SectorStreamer] Error cargando sector ' + item.key + ':', err);
            self.failedCooldown.set(item.key, Date.now() + 10000);
          } finally {
            self._removeLoadingPlaceholder(item.key);
            self.loadingSectors.delete(item.key);
            self.activeWorkers = Math.max(0, self.activeWorkers - 1);
            if (mySession === self.sessionId) {
              self._enforceBudgetAfterMount();
              self._notifyStreamingStatus();
              self._pumpQueue();
            }
          }
        }, waitMs);
        this._pumpTimers.add(tid);
      }
    }

    _enforceBudget(reserveSlots, silentNotify) {
      const mode = (this.lastViewOpts && this.lastViewOpts.mode) || 'orbit';
      const maxLoaded = (mode === 'orbit')
        ? (GW.CONFIG.MAX_LOADED_SECTORS_ORBIT || 9)
        : (GW.CONFIG.MAX_LOADED_SECTORS_FPS || 7);
      const targetMax = Math.max(1, maxLoaded - (reserveSlots || 0));

      if (this.loadedSectors.size <= targetMax) return false;

      const fx = this.lastFocusWorld.x;
      const fz = this.lastFocusWorld.z;
      const fDirX = this.lastFocusDir.x;
      const fDirZ = this.lastFocusDir.z;
      const hasDir = Math.hypot(fDirX, fDirZ) > 0.1;
      const curKey = sectorKey(this.currentFocusSector.gx, this.currentFocusSector.gz);

      const list = [];
      this.loadedSectors.forEach(function (sec, key) {
        const tx = sec.bounds.centerX - fx;
        const tz = sec.bounds.centerZ - fz;
        const tLen = Math.hypot(tx, tz) || 1;
        const dot = hasDir ? ((tx * fDirX + tz * fDirZ) / tLen) : 0;
        list.push({
          key: key,
          isCurrent: key === curKey,
          isBehind: hasDir && dot < -0.2,
          dist: distanceToBoundsEdge(fx, fz, sec.bounds)
        });
      });
      list.sort(function (a, b) {
        if (a.isCurrent !== b.isCurrent) return a.isCurrent ? -1 : 1;
        if (a.isBehind !== b.isBehind) return a.isBehind ? 1 : -1;
        return a.dist - b.dist;
      });

      let removed = false;
      for (let i = targetMax; i < list.length; i++) {
        if (!list[i].isCurrent) {
          this._unmountSector(list[i].key);
          removed = true;
        }
      }
      if (removed) {
        this._pruneRawCache();
        if (!silentNotify) {
          this._rebuildAggregates();
          this._notifyWorldUpdated(null, true, false);
        }
      }
      return removed;
    }

    _enforceBudgetAfterMount() {
      this._enforceBudget(0, false);
    }

    async _loadAndMountSector(gx, gz, mySession, isOrigin) {
      const key = sectorKey(gx, gz);
      const sectorProj = this.anchorProjection.createSectorProjection(gx, gz);

      let raw = this.rawCache.get(key);
      if (raw) {
        // Actualizar prioridad LRU
        this.rawCache.delete(key);
        this.rawCache.set(key, raw);
      } else {
        const fastTransit = !isOrigin && (this.focusSpeedMs > 16 || this.zoneKind === 'highway');
        const veryFastTransit = !isOrigin && (this.focusSpeedMs > 23 || this.zoneKind === 'highway');
        const pnoaSize = isOrigin
          ? (this.graphicsQuality === 'high' ? GW.CONFIG.PNOA_TEXTURE_SIZE : 1024)
          : (veryFastTransit ? 512 : (this.graphicsQuality === 'high' ? (GW.CONFIG.NEIGHBOR_PNOA_SIZE || 1024) : 1024));

        const reportProgress = (isOrigin && this.callbacks.onLoadProgress)
          ? this.callbacks.onLoadProgress
          : null;

        let sampler = null;
        let orto = null;
        let osmRawData = null;
        let prefetchedWfsBlds = null;
        let overtureBlds = [];
        let relieveOk = false;
        let osmOk = false;
        let fromIdbCache = false;

        // 1. Intentar recarga instantánea desde caché persistente IndexedDB (cero peticiones a Overpass/PNOA)
        if (this.usePersistentCache && GW.Sources && GW.Sources.SectorCacheDB) {
          try {
            const cachedRec = await GW.Sources.SectorCacheDB.getSector(sectorProj.bounds);
            if (mySession !== this.sessionId) return null;
            if (cachedRec && cachedRec.dem && cachedRec.dem.gridBuffer && cachedRec.orto && cachedRec.orto.blob) {
              if (reportProgress) {
                reportProgress({
                  pct: 68,
                  stage: 'Recargando sector al instante desde caché IndexedDB...',
                  flags: { dem: true, orto: true, osm: true, cat: true }
                });
              }
              const restoredOrto = await GW.Sources.IgnOrtofoto.restoreOrtoFromBlob(
                cachedRec.orto.blob,
                cachedRec.orto.size || pnoaSize,
                cachedRec.orto.sourceName
              );
              if (mySession !== this.sessionId) {
                if (restoredOrto) this._disposeRawOrto(restoredOrto);
                return null;
              }
              if (restoredOrto) {
                const demGrid = new Float32Array(cachedRec.dem.gridBuffer.slice(0));
                sampler = new GW.Sources.IgnRelieve.ElevationSampler(
                  sectorProj,
                  demGrid,
                  cachedRec.dem.cols,
                  cachedRec.dem.rows,
                  cachedRec.dem.sourceName || 'MDT DEM HD'
                );
                orto = restoredOrto;
                osmRawData = cachedRec.osmRawData || null;
                if (
                  cachedRec.catWfs &&
                  cachedRec.catWfs.buildings &&
                  Math.abs((cachedRec.catWfs.originLat || 0) - sectorProj.originLat) < 1e-5 &&
                  Math.abs((cachedRec.catWfs.originLon || 0) - sectorProj.originLon) < 1e-5
                ) {
                  prefetchedWfsBlds = cachedRec.catWfs.buildings;
                }
                if (
                  cachedRec.overture &&
                  cachedRec.overture.buildings &&
                  Math.abs((cachedRec.overture.originLat || 0) - sectorProj.originLat) < 1e-5 &&
                  Math.abs((cachedRec.overture.originLon || 0) - sectorProj.originLon) < 1e-5
                ) {
                  overtureBlds = cachedRec.overture.buildings;
                }
                relieveOk = true;
                osmOk = Boolean(osmRawData);
                fromIdbCache = true;
                this.cacheHitsCount++;
              }
            }
          } catch (cacheErr) {
            console.warn('[SectorCacheDB] Error leyendo sector cacheado, pasando a red:', cacheErr);
          }
        }

        // 2. Si no estaba en disco, descargar en paralelo con AbortController + timeout por fuente
        if (!fromIdbCache) {
          const fetchCtrl = new AbortController();
          this.activeAbortControllers.set(key, fetchCtrl);
          const signal = fetchCtrl.signal;

          const doneFlags = { dem: false, orto: false, osm: false, cat: false };
          const emitFetchProgress = function (doneKey) {
            if (doneKey) doneFlags[doneKey] = true;
            if (!reportProgress) return;
            const cnt = (doneFlags.dem ? 1 : 0) + (doneFlags.orto ? 1 : 0) + (doneFlags.osm ? 1 : 0) + (doneFlags.cat ? 1 : 0);
            reportProgress({
              pct: 12 + cnt * 16,
              stage: 'Descargando fuentes geoespaciales (' + cnt + '/4)...',
              flags: Object.assign({}, doneFlags)
            });
          };
          emitFetchProgress(null);

          let relieveRes, ortoRes, osmCombinedRes, catWfsRes, overtureRes;
          try {
            // En tránsito rápido / autovías, omitimos Catastro WFS (CORS) y Overture para descargar en < 1s sin bloqueos
            const ovPromise = (!fastTransit && this.useOvertureBuildings && GW.Sources && GW.Sources.OvertureBuildings)
              ? GW.Sources.OvertureBuildings.fetchOvertureBuildings(sectorProj, signal)
              : Promise.resolve([]);
            const catPromise = fastTransit
              ? Promise.resolve(null).finally(function () { emitFetchProgress('cat'); })
              : GW.Sources.Catastro.tryFetchCatastroWfsParallel(sectorProj, this.useCorsRelay, signal).finally(function () { emitFetchProgress('cat'); });
            [relieveRes, ortoRes, osmCombinedRes, catWfsRes, overtureRes] = await Promise.allSettled([
              GW.Sources.IgnRelieve.fetchTerrainElevation(sectorProj, signal).finally(function () { emitFetchProgress('dem'); }),
              GW.Sources.IgnOrtofoto.fetchIgnOrtofoto(sectorProj, { textureSize: pnoaSize, signal: signal }).finally(function () { emitFetchProgress('orto'); }),
              GW.Sources.OsmCalles.fetchCombinedOverpass(sectorProj, true, signal).finally(function () { emitFetchProgress('osm'); }),
              catPromise,
              ovPromise
            ]);
          } finally {
            if (this.activeAbortControllers.get(key) === fetchCtrl) {
              this.activeAbortControllers.delete(key);
            }
          }

          if (signal.aborted || mySession !== this.sessionId) {
            if (ortoRes && ortoRes.status === 'fulfilled' && ortoRes.value) {
              this._disposeRawOrto(ortoRes.value);
            }
            return null;
          }

          osmRawData = osmCombinedRes.status === 'fulfilled' ? osmCombinedRes.value : null;
          prefetchedWfsBlds = catWfsRes.status === 'fulfilled' ? catWfsRes.value : null;
          overtureBlds = (overtureRes && overtureRes.status === 'fulfilled' && Array.isArray(overtureRes.value)) ? overtureRes.value : [];
          relieveOk = relieveRes.status === 'fulfilled';
          osmOk = osmCombinedRes.status === 'fulfilled';

          sampler = relieveOk
            ? relieveRes.value
            : new GW.Sources.IgnRelieve.ElevationSampler(sectorProj, new Float32Array(65 * 65), 65, 65, 'Plano (0m)');

          orto = ortoRes.status === 'fulfilled'
            ? ortoRes.value
            : { texture: null, imageData: null, hasImageData: false, sourceName: 'Error' };

          // Persistir en IndexedDB en segundo plano (sin bloquear el montaje ni guardar respuestas fallidas)
          if (this.usePersistentCache && GW.Sources && GW.Sources.SectorCacheDB && (osmOk || orto.hasImageData) && orto.canvas) {
            const selfForSave = this;
            const boundsCopy = Object.assign({}, sectorProj.bounds);
            const demPayload = {
              gridBuffer: sampler.grid.buffer.slice(0),
              cols: sampler.cols,
              rows: sampler.rows,
              sourceName: sampler.sourceName
            };
            const ortoSizeSave = orto.size || pnoaSize;
            const ortoNameSave = orto.sourceName;
            const osmPayload = osmRawData;
            const catPayload = (prefetchedWfsBlds && prefetchedWfsBlds.length > 0)
              ? { buildings: prefetchedWfsBlds, originLat: sectorProj.originLat, originLon: sectorProj.originLon }
              : null;
            const ovPayload = (overtureBlds && overtureBlds.length > 0)
              ? { buildings: overtureBlds, originLat: sectorProj.originLat, originLon: sectorProj.originLon }
              : null;

            GW.Sources.IgnOrtofoto.exportCanvasToBlob(orto.canvas, 0.86).then(function (jpegBlob) {
              if (!jpegBlob) return;
              return GW.Sources.SectorCacheDB.putSector(boundsCopy, {
                dem: demPayload,
                orto: { blob: jpegBlob, size: ortoSizeSave, sourceName: ortoNameSave },
                osmRawData: osmPayload,
                catWfs: catPayload,
                overture: ovPayload
              });
            }).then(function (saved) {
              if (saved && selfForSave.callbacks.onCacheStatsChanged) {
                selfForSave.callbacks.onCacheStatsChanged();
              }
            }).catch(function () {});
          }
        }

        let catData;
        try {
          catData = await GW.Sources.Catastro.fetchCatastroBuildings(sectorProj, {
            useCorsRelay: this.useCorsRelay,
            prefetchedOsmData: osmRawData,
            prefetchedCatastroBuildings: prefetchedWfsBlds,
            skipWfsFetch: true
          });
        } catch (err) {
          catData = { buildings: [], sourceName: 'Error', usedFallback: true };
        }

        if (mySession !== this.sessionId) {
          this._disposeRawOrto(orto);
          return null;
        }

        const streets = osmRawData
          ? GW.Sources.OsmCalles.parseOsmStreetsFromData(osmRawData, sectorProj, true)
          : [];
        const urbanNodes = (osmRawData && GW.Sources.OsmCalles.parseOsmUrbanNodesFromData)
          ? GW.Sources.OsmCalles.parseOsmUrbanNodesFromData(osmRawData, sectorProj)
          : { trafficSignals: [], crossings: [], busStops: [], benches: [] };

        const b = sectorProj.bounds;
        let ownedBuildings = (catData.buildings || []).filter(function (bld) {
          return (
            bld.centroid.x >= b.minX && bld.centroid.x < b.maxX &&
            bld.centroid.z >= b.minZ && bld.centroid.z < b.maxZ
          );
        });
        if (overtureBlds && overtureBlds.length > 0 && GW.Sources && GW.Sources.OvertureBuildings) {
          const mergedOv = GW.Sources.OvertureBuildings.mergeBuildingsWithOverture(ownedBuildings, overtureBlds);
          ownedBuildings = mergedOv.buildings;
          if (mergedOv.addedCount > 0 || mergedOv.enrichedCount > 0) {
            catData.sourceName = catData.sourceName + ' + Overture';
          }
        }

        if (isOrigin && this.callbacks.onLoadProgress) {
          this.callbacks.onLoadProgress({ pct: 80, stage: 'Analizando hidrología, vegetación y relieve...' });
        }
        if (!isOrigin) {
          await yieldFrame();
          if (mySession !== this.sessionId) {
            this._disposeRawOrto(orto);
            return null;
          }
        }

        // Detección híbrida de agua y playas (OSM + IGN PNOA + DEM) y acondicionamiento del relieve
        const osmHydro = (osmRawData && GW.Sources.Hydrology)
          ? GW.Sources.Hydrology.parseOsmHydrologyFromData(osmRawData, sectorProj)
          : null;
        const hydrology = GW.Sources.Hydrology
          ? GW.Sources.Hydrology.buildAndConditionTerrain(sectorProj, sampler, orto, osmHydro, ownedBuildings, streets)
          : null;
        const finalSampler = hydrology ? hydrology.conditionedSampler : sampler;

        const vegData = GW.Sources.IgnOrtofoto.detectVegetationFromOrtofotoAsync
          ? await GW.Sources.IgnOrtofoto.detectVegetationFromOrtofotoAsync(orto.imageData, sectorProj, ownedBuildings, hydrology)
          : GW.Sources.IgnOrtofoto.detectVegetationFromOrtofoto(orto.imageData, sectorProj, ownedBuildings, hydrology);
        if (mySession !== this.sessionId) {
          this._disposeRawOrto(orto);
          return null;
        }

        if (!isOrigin) {
          await yieldFrame();
          if (mySession !== this.sessionId) {
            this._disposeRawOrto(orto);
            return null;
          }
        }

        // En tránsito rápido por autovías/zonas abiertas con pocos edificios, aligerar vegetación secundaria para 0 tirones
        if (fastTransit && ownedBuildings.length < 12 && vegData) {
          if (vegData.trees && vegData.trees.length > 90) vegData.trees = vegData.trees.slice(0, 90);
          if (vegData.bushes && vegData.bushes.length > 50) vegData.bushes = vegData.bushes.slice(0, 50);
        }

        // Clasificación híbrida de tipo de terreno (OSM landuse/natural/leisure + Ortofoto + DEM)
        const terrainClass = (GW.Sources && GW.Sources.TerrainClassifier)
          ? GW.Sources.TerrainClassifier.buildTerrainClassification(sectorProj, finalSampler, orto, osmRawData, hydrology, streets)
          : null;

        // Liberar inmediatamente los arrays pesados de píxeles 2D de RAM tras extraer hidrología, vegetación y tipo de terreno
        orto.hasImageData = Boolean(orto.imageData || orto.hasImageData);
        orto.imageData = null;

        raw = {
          sectorProj: sectorProj,
          sampler: finalSampler,
          hydrology: hydrology,
          terrainClass: terrainClass,
          orto: orto,
          buildings: ownedBuildings,
          streets: streets,
          urbanNodes: urbanNodes,
          vegData: vegData,
          catSource: catData.sourceName,
          catUsedFallback: catData.usedFallback,
          relieveOk: relieveOk,
          osmOk: osmOk,
          fromIdbCache: fromIdbCache
        };

        this.rawCache.set(key, raw);
        this._pruneRawCache();
      }

      if (mySession !== this.sessionId) return null;

      // Si mientras se descargaba el sector el jugador ya se alejó mucho (> 2 sectores), no montarlo
      if (!isOrigin) {
        const chebAfter = Math.max(
          Math.abs(gx - this.currentFocusSector.gx),
          Math.abs(gz - this.currentFocusSector.gz)
        );
        if (chebAfter >= 3) {
          this._pruneRawCache();
          return null;
        }
      }

      // Garantía estricta: borrar primero cualquier versión previa o placeholder en esta misma celda
      // y liberar sectores lejanos que excedan el cupo ANTES de montar el nuevo sector en escena.
      if (this.loadedSectors.has(key)) {
        this._unmountSector(key);
      }
      this._removeLoadingPlaceholder(key);
      const expectedName = 'Sector_' + key;
      for (let i = this.worldRoot.children.length - 1; i >= 0; i--) {
        const ch = this.worldRoot.children[i];
        if (ch && ch.name === expectedName) {
          this.worldRoot.remove(ch);
          this._disposeGroupTree(ch);
        }
      }
      if (!isOrigin) {
        this._enforceBudget(1, true);
      }

      this.compositeSampler.setSectorSampler(key, raw.sampler);

      const sectorGroup = new THREE.Group();
      sectorGroup.name = expectedName;

      const terrainCtrl = GW.Builders.Terrain.buildTerrainMesh(raw.sectorProj, this.compositeSampler, raw.orto, raw.hydrology, raw.terrainClass);
      terrainCtrl.mesh.visible = this.layerFlags.terrain;
      terrainCtrl.setWireframe(this.layerFlags.wireframe);
      terrainCtrl.setWaterVisible(this.layerFlags.water);
      terrainCtrl.updateSun(this.sunDir, this.skyColor, this.sunColor);
      if (this.weatherState && terrainCtrl.setWeatherSurface) {
        terrainCtrl.setWeatherSurface(this.weatherState.getUniformPayload(), this.skyColor);
      } else if (terrainCtrl.setRainWetness) {
        terrainCtrl.setRainWetness(this.rainWetness);
      }
      sectorGroup.add(terrainCtrl.mesh);
      if (terrainCtrl.waterMesh) sectorGroup.add(terrainCtrl.waterMesh);

      const self = this;
      const buildingsCtrl = GW.Builders.Building.buildBuildingsGroup(
        raw.buildings,
        raw.sectorProj,
        this.compositeSampler,
        raw.orto,
        {
          lazy: true,
          roofs3dEnabled: this.layerFlags.roofs3d,
          onBuildingBuilt: function (rec) {
            if (self.callbacks.onBuildingBuilt) self.callbacks.onBuildingBuilt(rec);
          }
        }
      );
      buildingsCtrl.group.visible = this.layerFlags.buildings;
      buildingsCtrl.setPnoaRoofs(this.layerFlags.pnoaRoofs);
      buildingsCtrl.setWindowGlow(this.nightIntensity * 1.05);
      sectorGroup.add(buildingsCtrl.group);

      if (isOrigin && this.callbacks.onLoadProgress) {
        this.callbacks.onLoadProgress({ pct: 92, stage: 'Construyendo calles, puentes, barcos y vegetación...' });
      }
      if (!isOrigin) {
        await yieldFrame();
        if (mySession !== this.sessionId) {
          this._disposeGroupTree(sectorGroup);
          if (terrainCtrl.dispose) terrainCtrl.dispose();
          if (buildingsCtrl.dispose) buildingsCtrl.dispose();
          return null;
        }
      }

      const bridgesCtrl = GW.Builders.BridgePier
        ? GW.Builders.BridgePier.buildBridgesAndPiers(raw.streets, raw.hydrology, this.compositeSampler)
        : null;
      if (bridgesCtrl) {
        bridgesCtrl.group.visible = this.layerFlags.bridges;
        sectorGroup.add(bridgesCtrl.group);
        this.compositeSampler.setSectorDeckQuery(key, bridgesCtrl.getDeckY);
      }

      const boatsCtrl = GW.Builders.HarborBoat
        ? GW.Builders.HarborBoat.buildHarborBoats(raw.hydrology, raw.buildings, this.compositeSampler)
        : null;
      if (boatsCtrl && boatsCtrl.count > 0) {
        boatsCtrl.group.visible = this.layerFlags.boats;
        boatsCtrl.setNightIntensity(this.nightIntensity);
        sectorGroup.add(boatsCtrl.group);
      }

      const streetsCtrl = GW.Builders.Street.buildStreetsGroup(raw.streets, this.compositeSampler, raw.hydrology, raw.urbanNodes, raw.buildings);
      streetsCtrl.group.visible = this.layerFlags.streets;
      if (streetsCtrl.furnitureGroup) streetsCtrl.furnitureGroup.visible = this.layerFlags.furniture;
      streetsCtrl.setNightIntensity(this.nightIntensity);
      if (this.weatherState && streetsCtrl.setWeatherSurface) {
        streetsCtrl.setWeatherSurface(this.weatherState.getUniformPayload(), this.skyColor);
      } else if (streetsCtrl.setRainWetness) {
        streetsCtrl.setRainWetness(this.rainWetness);
      }
      sectorGroup.add(streetsCtrl.group);

      if (!isOrigin) {
        await yieldFrame();
        if (mySession !== this.sessionId) {
          this._disposeGroupTree(sectorGroup);
          if (terrainCtrl.dispose) terrainCtrl.dispose();
          if (buildingsCtrl.dispose) buildingsCtrl.dispose();
          if (streetsCtrl.dispose) streetsCtrl.dispose();
          return null;
        }
      }

      const vegetationCtrl = GW.Builders.Terrain.buildVegetationGroup(raw.vegData, this.compositeSampler);
      vegetationCtrl.group.visible = this.layerFlags.trees;
      sectorGroup.add(vegetationCtrl.group);

      const skipRocksFast = !isOrigin && this.focusSpeedMs > 24 && raw.buildings.length < 10;
      const rocksCtrl = (!skipRocksFast && GW.Builders.Terrain.buildTerrainRocksGroup)
        ? GW.Builders.Terrain.buildTerrainRocksGroup(raw.sectorProj, this.compositeSampler, raw.hydrology, raw.buildings, raw.streets)
        : null;
      if (rocksCtrl && rocksCtrl.count > 0) {
        rocksCtrl.group.visible = this.layerFlags.terrain;
        if (this.weatherState && rocksCtrl.setSnowLevel) rocksCtrl.setSnowLevel(this.weatherState.snowLevel);
        sectorGroup.add(rocksCtrl.group);
      }

      // Colisionadores físicos de vegetación (troncos sólidos + arbustos blandos), rocas y farolas del sector
      const propColliders = [];
      const vTrees = (raw.vegData && raw.vegData.trees) || [];
      for (let i = 0; i < vTrees.length; i++) {
        const t = vTrees[i];
        propColliders.push({
          x: t.x,
          z: t.z,
          radius: t.type === 'palm' ? 0.36 : 0.44,
          kind: 'tree'
        });
      }
      const vBushes = (raw.vegData && raw.vegData.bushes) || [];
      for (let i = 0; i < vBushes.length; i++) {
        const bs = vBushes[i];
        propColliders.push({
          x: bs.x,
          z: bs.z,
          radius: Math.max(0.65, (bs.radius || 1.0) * 0.85),
          kind: 'bush'
        });
      }
      if (rocksCtrl && rocksCtrl.colliders) {
        for (let i = 0; i < rocksCtrl.colliders.length; i++) propColliders.push(rocksCtrl.colliders[i]);
      }
      if (streetsCtrl && streetsCtrl.lampColliders) {
        for (let i = 0; i < streetsCtrl.lampColliders.length; i++) propColliders.push(streetsCtrl.lampColliders[i]);
      }

      this.worldRoot.add(sectorGroup);

      const sectorObj = {
        key: key,
        gx: gx,
        gz: gz,
        bounds: raw.sectorProj.bounds,
        group: sectorGroup,
        terrainCtrl: terrainCtrl,
        buildingsCtrl: buildingsCtrl,
        bridgesCtrl: bridgesCtrl,
        boatsCtrl: boatsCtrl,
        streetsCtrl: streetsCtrl,
        vegetationCtrl: vegetationCtrl,
        rocksCtrl: rocksCtrl,
        hydrology: raw.hydrology || null,
        terrainClass: raw.terrainClass || null,
        propColliders: propColliders,
        buildings: raw.buildings,
        streets: raw.streets,
        streetLabels: streetsCtrl.labels || [],
        treesCount: raw.vegData.trees.length + raw.vegData.bushes.length,
        boatsCount: boatsCtrl ? boatsCtrl.count : 0,
        walls: buildingsCtrl.wallCatalog,
        buildingRecords: buildingsCtrl.buildingRecords,
        meta: {
          catSource: raw.catSource,
          catUsedFallback: raw.catUsedFallback,
          ortoSource: raw.orto.sourceName,
          ortoHasData: Boolean(raw.orto.hasImageData),
          relieveOk: raw.relieveOk,
          osmOk: raw.osmOk,
          fromIdbCache: Boolean(raw.fromIdbCache),
          hydroSummary: raw.hydrology ? raw.hydrology.summaryLabel : 'Seco',
          hasWater: Boolean(raw.hydrology && raw.hydrology.hasWater),
          hasBeach: Boolean(raw.hydrology && raw.hydrology.hasBeach),
          bridgeCount: bridgesCtrl ? bridgesCtrl.bridgeCount : 0,
          pierCount: bridgesCtrl ? bridgesCtrl.pierCount : 0,
          boatCount: boatsCtrl ? boatsCtrl.count : 0
        }
      };

      this.loadedSectors.set(key, sectorObj);
      this._rebuildAggregates();
      this._notifyWorldUpdated(sectorObj, false, isOrigin);
      return sectorObj;
    }

    _unmountSector(key) {
      const sec = this.loadedSectors.get(key);
      if (!sec) return;
      this.worldRoot.remove(sec.group);
      if (sec.terrainCtrl && sec.terrainCtrl.dispose) sec.terrainCtrl.dispose();
      if (sec.buildingsCtrl && sec.buildingsCtrl.dispose) sec.buildingsCtrl.dispose();
      if (sec.streetsCtrl && sec.streetsCtrl.dispose) sec.streetsCtrl.dispose();
      this._disposeSectorMeshes(sec);
      this.loadedSectors.delete(key);
      if (this.compositeSampler) this.compositeSampler.removeSectorSampler(key);
      this.totalUnloadedCount++;
      if ((GW.CONFIG.STREAM_MAX_CACHE || 0) === 0 && this.rawCache.has(key)) {
        const deadRaw = this.rawCache.get(key);
        this.rawCache.delete(key);
        this._disposeRawSector(deadRaw);
      }

      // Soltar referencias para GC inmediato
      sec.terrainCtrl = null;
      sec.buildingsCtrl = null;
      sec.bridgesCtrl = null;
      sec.boatsCtrl = null;
      sec.streetsCtrl = null;
      sec.vegetationCtrl = null;
      sec.rocksCtrl = null;
      sec.hydrology = null;
      sec.terrainClass = null;
      sec.propColliders = null;
      sec.buildings = null;
      sec.streets = null;
      sec.streetLabels = null;
      sec.walls = null;
      sec.buildingRecords = null;
    }

    _disposeGroupTree(rootObj) {
      if (!rootObj) return;
      rootObj.traverse(function (obj) {
        if (obj.geometry && (!obj.geometry.userData || !obj.geometry.userData.shared)) {
          obj.geometry.dispose();
        }
        if (obj.material) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (let i = 0; i < mats.length; i++) {
            const mat = mats[i];
            if (!mat || (mat.userData && mat.userData.shared)) continue;
            // Liberar texturas exclusivas de esta malla (carteles de calle, fachadas proyectadas personalizadas...)
            // respetando las texturas compartidas (shared) y las de ortofoto en caché LRU (rawOwned)
            for (let s = 0; s < MAT_TEX_SLOTS.length; s++) {
              const tex = mat[MAT_TEX_SLOTS[s]];
              if (tex) disposeTextureSafe(tex, false);
            }
            mat.dispose();
          }
        }
      });
    }

    _disposeSectorMeshes(sec) {
      if (!sec || !sec.group) return;
      this._disposeGroupTree(sec.group);
    }

    _disposeRawOrto(orto) {
      if (!orto) return;
      disposeTextureSafe(orto.texture, true);
      disposeTextureSafe(orto.normalMap, true);
      disposeTextureSafe(orto.roughnessMap, true);
      disposeTextureSafe(orto.waterMaskMap, true);
      if (orto.canvas) {
        orto.canvas.width = 0;
        orto.canvas.height = 0;
        orto.canvas = null;
      }
      orto.imageData = null;
      orto.texture = null;
      orto.normalMap = null;
      orto.roughnessMap = null;
      orto.waterMaskMap = null;
    }

    _disposeRawSector(raw) {
      if (!raw) return;
      this._disposeRawOrto(raw.orto);
      if (raw.hydrology) {
        disposeTextureSafe(raw.hydrology.hydroMaskTexture, true);
        raw.hydrology.hydroMaskTexture = null;
        raw.hydrology = null;
      }
      if (raw.terrainClass) {
        disposeTextureSafe(raw.terrainClass.landcoverMaskTexture, true);
        raw.terrainClass.landcoverMaskTexture = null;
        raw.terrainClass = null;
      }
      raw.sampler = null;
      raw.buildings = null;
      raw.streets = null;
      raw.vegData = null;
    }

    /**
     * Limpia de forma estricta la caché LRU de sectores desmontados para que VRAM y RAM jamás crezcan sin límite.
     */
    _pruneRawCache() {
      const maxUnmounted = GW.CONFIG.STREAM_MAX_CACHE != null ? GW.CONFIG.STREAM_MAX_CACHE : 6;
      const unmountedKeys = [];
      const self = this;
      this.rawCache.forEach(function (_, k) {
        if (!self.loadedSectors.has(k) && !self.loadingSectors.has(k)) {
          unmountedKeys.push(k);
        }
      });
      while (unmountedKeys.length > maxUnmounted) {
        const victimKey = unmountedKeys.shift();
        const victimRaw = this.rawCache.get(victimKey);
        this.rawCache.delete(victimKey);
        this._disposeRawSector(victimRaw);
      }
    }

    _pruneUnusedFacadeCache(keepUnused) {
      if (!GW.Builders || !GW.Builders.ProceduralFacades || !GW.Builders.ProceduralFacades.pruneUnusedMaterials) return 0;
      const activeMats = new Set();
      this.loadedSectors.forEach(function (sec) {
        if (!sec.walls) return;
        for (let i = 0; i < sec.walls.length; i++) {
          const w = sec.walls[i];
          if (w.defaultMaterial) activeMats.add(w.defaultMaterial);
        }
      });
      return GW.Builders.ProceduralFacades.pruneUnusedMaterials(activeMats, keepUnused != null ? keepUnused : 18);
    }

    /**
     * Limpieza manual profunda sin perder el sector actual donde está el usuario:
     * desmonta sectores secundarios lejanos, vacía rawCache, poda fachadas procedurales no usadas y teselas DEM antiguas.
     */
    /**
     * Descarga y guarda en IndexedDB una cuadrícula completa de sectores (ej. radiusRings=1 -> 3x3 = 9 sectores)
     * alrededor del sector actual para poder explorar la zona al instante y sin conexión,
     * liberando inmediatamente las texturas temporales para no subir el consumo de VRAM.
     */
    async prefetchOfflineGrid(radiusRings, onProgress, externalSignal) {
      if (!this.anchorProjection || !GW.Sources || !GW.Sources.SectorCacheDB) {
        return { ok: false, total: 0, downloaded: 0, skipped: 0, failed: 0, aborted: false };
      }
      const r = Math.max(1, Math.min(2, radiusRings != null ? radiusRings : 1));
      const cx = this.currentFocusSector.gx;
      const cz = this.currentFocusSector.gz;
      const coords = [];
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          coords.push({ gx: cx + dx, gz: cz + dz, dist: Math.hypot(dx, dz) });
        }
      }
      coords.sort(function (a, b) { return a.dist - b.dist; });

      const total = coords.length;
      let done = 0;
      let downloaded = 0;
      let skipped = 0;
      let failed = 0;
      const mySession = this.sessionId;

      for (let i = 0; i < coords.length; i++) {
        if ((externalSignal && externalSignal.aborted) || mySession !== this.sessionId) {
          return { ok: false, total: total, downloaded: downloaded, skipped: skipped, failed: failed, aborted: true };
        }
        const item = coords[i];
        const sectorProj = this.anchorProjection.createSectorProjection(item.gx, item.gz);
        const label = '(' + item.gx + ',' + item.gz + ')';

        if (onProgress) {
          onProgress({ done: done, total: total, downloaded: downloaded, skipped: skipped, failed: failed, currentLabel: label, status: 'checking' });
        }

        const existing = await GW.Sources.SectorCacheDB.getSector(sectorProj.bounds);
        if (existing && existing.dem && existing.orto && existing.orto.blob) {
          skipped++;
          done++;
          if (onProgress) {
            onProgress({ done: done, total: total, downloaded: downloaded, skipped: skipped, failed: failed, currentLabel: label, status: 'cached' });
          }
          continue;
        }

        if (onProgress) {
          onProgress({ done: done, total: total, downloaded: downloaded, skipped: skipped, failed: failed, currentLabel: label, status: 'downloading' });
        }

        const pnoaSize = (item.gx === cx && item.gz === cz && this.graphicsQuality === 'high')
          ? GW.CONFIG.PNOA_TEXTURE_SIZE
          : (GW.CONFIG.NEIGHBOR_PNOA_SIZE || 1024);

        try {
          const ovP = (this.useOvertureBuildings && GW.Sources.OvertureBuildings)
            ? GW.Sources.OvertureBuildings.fetchOvertureBuildings(sectorProj, externalSignal)
            : Promise.resolve([]);
          const [relRes, ortoRes, osmRes, catRes, ovRes] = await Promise.allSettled([
            GW.Sources.IgnRelieve.fetchTerrainElevation(sectorProj, externalSignal),
            GW.Sources.IgnOrtofoto.fetchIgnOrtofoto(sectorProj, { textureSize: pnoaSize, signal: externalSignal }),
            GW.Sources.OsmCalles.fetchCombinedOverpass(sectorProj, true, externalSignal),
            GW.Sources.Catastro.tryFetchCatastroWfsParallel(sectorProj, this.useCorsRelay, externalSignal),
            ovP
          ]);

          const ortoVal = ortoRes.status === 'fulfilled' ? ortoRes.value : null;
          if ((externalSignal && externalSignal.aborted) || mySession !== this.sessionId) {
            if (ortoVal) this._disposeRawOrto(ortoVal);
            return { ok: false, total: total, downloaded: downloaded, skipped: skipped, failed: failed, aborted: true };
          }

          const samplerVal = relRes.status === 'fulfilled' ? relRes.value : null;
          const osmVal = osmRes.status === 'fulfilled' ? osmRes.value : null;
          const catVal = catRes.status === 'fulfilled' ? catRes.value : null;
          const ovVal = (ovRes.status === 'fulfilled' && Array.isArray(ovRes.value)) ? ovRes.value : [];

          if (samplerVal && ortoVal && ortoVal.canvas && (osmVal || ortoVal.hasImageData)) {
            const jpegBlob = await GW.Sources.IgnOrtofoto.exportCanvasToBlob(ortoVal.canvas, 0.86);
            if (jpegBlob) {
              const saved = await GW.Sources.SectorCacheDB.putSector(Object.assign({}, sectorProj.bounds), {
                dem: {
                  gridBuffer: samplerVal.grid.buffer.slice(0),
                  cols: samplerVal.cols,
                  rows: samplerVal.rows,
                  sourceName: samplerVal.sourceName
                },
                orto: { blob: jpegBlob, size: ortoVal.size || pnoaSize, sourceName: ortoVal.sourceName },
                osmRawData: osmVal,
                catWfs: (catVal && catVal.length > 0) ? { buildings: catVal, originLat: sectorProj.originLat, originLon: sectorProj.originLon } : null,
                overture: (ovVal.length > 0) ? { buildings: ovVal, originLat: sectorProj.originLat, originLon: sectorProj.originLon } : null
              });
              if (saved) downloaded++;
              else failed++;
            } else {
              failed++;
            }
          } else {
            failed++;
          }

          if (ortoVal) this._disposeRawOrto(ortoVal);
          if (this.callbacks.onCacheStatsChanged) this.callbacks.onCacheStatsChanged();
        } catch (err) {
          failed++;
        }

        done++;
        if (onProgress) {
          onProgress({ done: done, total: total, downloaded: downloaded, skipped: skipped, failed: failed, currentLabel: label, status: 'done' });
        }

        // Pausa cortés entre descargas Overpass para evitar 429
        if (i < coords.length - 1) {
          await new Promise(function (resolve) { setTimeout(resolve, 320); });
        }
      }

      return { ok: true, total: total, downloaded: downloaded, skipped: skipped, failed: failed, aborted: false };
    }

    forceMemoryCleanup() {
      const curKey = sectorKey(this.currentFocusSector.gx, this.currentFocusSector.gz);
      const fx = this.lastFocusWorld.x;
      const fz = this.lastFocusWorld.z;
      const keepMax = 3; // Mantener solo sector actual + 2 vecinos más cercanos
      let removedSectors = 0;

      if (this.loadedSectors.size > keepMax) {
        const list = [];
        this.loadedSectors.forEach(function (sec, key) {
          list.push({
            key: key,
            isCurrent: key === curKey,
            dist: distanceToBoundsEdge(fx, fz, sec.bounds)
          });
        });
        list.sort(function (a, b) {
          if (a.isCurrent !== b.isCurrent) return a.isCurrent ? -1 : 1;
          return a.dist - b.dist;
        });
        for (let i = keepMax; i < list.length; i++) {
          if (!list[i].isCurrent) {
            this._unmountSector(list[i].key);
            removedSectors++;
          }
        }
      }

      this._pruneRawCache();
      const prunedMats = this._pruneUnusedFacadeCache(0);
      if (GW.Sources && GW.Sources.IgnRelieve && GW.Sources.IgnRelieve.pruneTileCache) {
        GW.Sources.IgnRelieve.pruneTileCache(8);
      }

      if (removedSectors > 0) {
        this._rebuildAggregates();
        this._notifyWorldUpdated(null, true, false);
      }
      return { removedSectors: removedSectors, prunedMaterials: prunedMats };
    }

    _clearAllRawCache() {
      const self = this;
      this.rawCache.forEach(function (raw) {
        self._disposeRawSector(raw);
      });
      this.rawCache.clear();
    }

    disposeAllSectors() {
      const self = this;
      this.loadedSectors.forEach(function (sec) {
        self.worldRoot.remove(sec.group);
        if (sec.terrainCtrl && sec.terrainCtrl.dispose) sec.terrainCtrl.dispose();
        if (sec.buildingsCtrl && sec.buildingsCtrl.dispose) sec.buildingsCtrl.dispose();
        if (sec.streetsCtrl && sec.streetsCtrl.dispose) sec.streetsCtrl.dispose();
        self._disposeSectorMeshes(sec);
      });
      this.loadedSectors.clear();
      this.loadingSectors.clear();
      this._clearAllPlaceholders();
      this._rebuildAggregates();
    }

    _rebuildAggregates() {
      const buildings = [];
      const buildingRecords = [];
      const streets = [];
      const streetLabels = [];
      const walls = [];
      const terrainMeshes = [];
      const buildingGroups = [];
      const propColliders = [];
      const wallMap = new Map();
      const buildingMap = new Map();
      let treesTotal = 0;
      let boatsTotal = 0;

      this.loadedSectors.forEach(function (sec) {
        terrainMeshes.push(sec.terrainCtrl.mesh);
        buildingGroups.push(sec.buildingsCtrl.group);
        treesTotal += sec.treesCount;
        boatsTotal += (sec.boatsCount || 0);

        for (let i = 0; i < sec.buildings.length; i++) buildings.push(sec.buildings[i]);
        for (let i = 0; i < sec.streets.length; i++) streets.push(sec.streets[i]);
        for (let i = 0; i < sec.streetLabels.length; i++) streetLabels.push(sec.streetLabels[i]);
        if (sec.propColliders) {
          for (let i = 0; i < sec.propColliders.length; i++) propColliders.push(sec.propColliders[i]);
        }
        for (let i = 0; i < sec.walls.length; i++) {
          const w = sec.walls[i];
          walls.push(w);
          wallMap.set(w.wallUid, w);
        }
        for (let i = 0; i < sec.buildingRecords.length; i++) {
          const rec = sec.buildingRecords[i];
          buildingRecords.push(rec);
          buildingMap.set(rec.building.id, rec);
        }
      });

      this.allBuildings = buildings;
      this.allBuildingRecords = buildingRecords;
      this.allStreets = streets;
      this.allStreetLabels = streetLabels;
      this.allWallCatalog = walls;
      this.wallMap = wallMap;
      this.buildingMap = buildingMap;
      this.terrainMeshes = terrainMeshes;
      this.buildingGroups = buildingGroups;
      this.allPropColliders = propColliders;
      this.totalTreesCount = treesTotal;
      this.totalBoatsCount = boatsTotal;
    }

    _notifyWorldUpdated(newlyMountedSector, wasUnload, isInitialReset) {
      if (this.callbacks.onWorldUpdated) {
        this.callbacks.onWorldUpdated({
          newlyMountedSector: newlyMountedSector,
          wasUnload: Boolean(wasUnload),
          isInitialReset: Boolean(isInitialReset),
          loadedCount: this.loadedSectors.size,
          unloadedCount: this.totalUnloadedCount,
          cachedCount: this.rawCache.size,
          loadingCount: this.loadingSectors.size + this.queue.length
        });
      }
      this._notifyStreamingStatus();
    }

    _notifyStreamingStatus() {
      if (!this.callbacks.onStreamingStatus) return;
      let activeLoadingLabel = '';
      this.loadingSectors.forEach(function (info) {
        if (!activeLoadingLabel) activeLoadingLabel = info.dirLabel;
      });
      this.callbacks.onStreamingStatus({
        loadedCount: this.loadedSectors.size,
        unloadedCount: this.totalUnloadedCount,
        cachedCount: this.rawCache.size,
        loadingCount: this.loadingSectors.size,
        queuedCount: this.queue.length,
        activeLabel: activeLoadingLabel,
        autoStreamEnabled: this.autoStreamEnabled,
        zoneLabel: this.zoneKind === 'highway' ? 'Autovía (carga rápida)' : (this.zoneKind === 'interurban' ? 'Carretera amplia' : (this.zoneKind === 'semiurban' ? 'Periferia' : 'Núcleo urbano'))
      });
    }

    constrainToLoadedArea(prevX, prevZ, nextX, nextZ) {
      if (!this.anchorProjection || this.loadedSectors.size === 0) {
        return { x: nextX, z: nextZ, waitingSector: false, waitingLabel: '' };
      }

      const nextSc = this.anchorProjection.worldXZToSectorCoords(nextX, nextZ);
      const nextKey = sectorKey(nextSc.gx, nextSc.gz);
      if (this.loadedSectors.has(nextKey)) {
        return { x: nextX, z: nextZ, waitingSector: false, waitingLabel: '' };
      }

      const prevSc = this.anchorProjection.worldXZToSectorCoords(prevX, prevZ);
      const prevSec = this.loadedSectors.get(sectorKey(prevSc.gx, prevSc.gz));
      if (!prevSec) {
        return { x: nextX, z: nextZ, waitingSector: false, waitingLabel: '' };
      }

      const b = prevSec.bounds;
      const pad = 1.5;
      const cx = Math.max(b.minX + pad, Math.min(b.maxX - pad, nextX));
      const cz = Math.max(b.minZ + pad, Math.min(b.maxZ - pad, nextZ));

      if (this.autoStreamEnabled && !this.loadingSectors.has(nextKey)) {
        this.failedCooldown.delete(nextKey);
        this.queue = this.queue.filter(function (q) { return q.key !== nextKey; });
        this.queue.unshift({
          gx: nextSc.gx,
          gz: nextSc.gz,
          key: nextKey,
          priority: -99999,
          dx: nextSc.gx - prevSc.gx,
          dz: nextSc.gz - prevSc.gz,
          isCurrent: true
        });
        this._pumpQueue();
      }

      const lbl = directionLabel(nextSc.gx - prevSc.gx, nextSc.gz - prevSc.gz);
      return { x: cx, z: cz, waitingSector: true, waitingLabel: lbl };
    }

    /**
     * Calcula la distancia aproximada al mar/costa y a ríos/lagos en los sectores cargados
     * para modular el sonido procedural de olas, murmullo de agua y pisadas sobre arena/agua.
     */
    /**
     * Devuelve el tipo de terreno exacto en (x, z) fusionando OSM + Ortofoto + DEM:
     * { typeId, label, footstepSurface }
     */
    queryTerrainSurface(x, z) {
      const def = { typeId: 0, label: 'Terreno mixto', footstepSurface: 'pavement' };
      if (!this.anchorProjection || this.loadedSectors.size === 0) return def;
      const sc = this.anchorProjection.worldXZToSectorCoords(x, z);
      const sec = this.loadedSectors.get(sectorKey(sc.gx, sc.gz));
      if (!sec || !sec.terrainClass || !sec.terrainClass.queryAtXZ) return def;

      const tId = sec.terrainClass.queryAtXZ(x, z);
      const labels = (GW.Sources.TerrainClassifier && GW.Sources.TerrainClassifier.TERRAIN_LABELS) || {};
      let surf = 'pavement';
      if (tId === 7) surf = 'water';
      else if (tId === 6) surf = 'sand';
      else if (tId === 2 || tId === 3 || tId === 4) surf = 'bush';
      return { typeId: tId, label: labels[tId] || 'Terreno mixto', footstepSurface: surf };
    }

    /**
     * Evalúa el clima físico sobre el suelo en (x, z) combinando terreno + DEM + charcos/nieve/hielo.
     */
    querySurfaceWeather(x, z) {
      if (!this.weatherState || !this.compositeSampler) return null;
      const ts = this.queryTerrainSurface(x, z);
      const res = this.weatherState.sampleAt(x, z, this.compositeSampler, ts ? ts.typeId : 0);
      res.terrainLabel = ts ? ts.label : 'Terreno mixto';
      res.footstepSurface = (res.kind === 'ice') ? 'ice'
        : ((res.kind === 'snow' || res.kind === 'deep_snow') ? 'snow'
        : (res.kind === 'puddle' ? 'water' : (ts ? ts.footstepSurface : 'pavement')));
      return res;
    }

    queryWaterProximity(x, z) {
      const res = { seaDist: 999, riverDist: 999, onBeach: false, inWater: false };
      if (!this.anchorProjection || this.loadedSectors.size === 0) return res;

      const sc = this.anchorProjection.worldXZToSectorCoords(x, z);
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          const sec = this.loadedSectors.get(sectorKey(sc.gx + dx, sc.gz + dz));
          if (!sec || !sec.hydrology) continue;
          const hy = sec.hydrology;
          const b = sec.bounds;

          // Punto clampeado dentro del sector para muestrear el campo de distancia
          const cx = Math.max(b.minX, Math.min(b.maxX, x));
          const cz = Math.max(b.minZ, Math.min(b.maxZ, z));
          const extraDist = Math.hypot(x - cx, z - cz);

          const N = hy.gridSize || 128;
          const u = (cx - b.minX) / Math.max(1, b.sizeMeters);
          const v = (cz - b.minZ) / Math.max(1, b.sizeMeters);
          const col = Math.min(N - 1, Math.max(0, Math.round(u * (N - 1))));
          const row = Math.min(N - 1, Math.max(0, Math.round(v * (N - 1))));
          const idx = row * N + col;

          if (dx === 0 && dz === 0 && extraDist < 0.5 && hy.typeGrid) {
            const cls = hy.typeGrid[idx];
            if (cls === 4) res.onBeach = true;
            if (cls === 1 || cls === 2 || cls === 3 || cls === 5) res.inWater = true;
          }

          if (hy.hasWater && hy.distToWater) {
            const dW = hy.distToWater[idx] + extraDist;
            if (hy.counts && hy.counts.sea > 8) {
              if (dW < res.seaDist) res.seaDist = dW;
            }
            if (hy.counts && (hy.counts.river > 6 || hy.counts.lake > 8)) {
              if (dW < res.riverDist) res.riverDist = dW;
            }
          }
        }
      }
      return res;
    }

    getRadarSectors() {
      const loaded = [];
      const loading = [];
      this.loadedSectors.forEach(function (sec) { loaded.push(sec.bounds); });
      this.loadingSectors.forEach(function (info) { loading.push(info.bounds); });
      return { loaded: loaded, loading: loading };
    }

    setZoneKind(kind) {
      this.zoneKind = kind || 'urban';
    }

    setAutoStreamEnabled(enabled) {
      this.autoStreamEnabled = Boolean(enabled);
      if (!this.autoStreamEnabled) {
        this.queue = [];
      } else {
        this.updateFocus(
          this.lastFocusWorld.x,
          this.lastFocusWorld.z,
          this.lastFocusDir.x,
          this.lastFocusDir.z,
          this.lastViewOpts
        );
      }
      this._notifyStreamingStatus();
    }

    setPersistentCacheEnabled(enabled) {
      this.usePersistentCache = Boolean(enabled);
    }

    setOvertureEnabled(enabled) {
      this.useOvertureBuildings = Boolean(enabled);
    }

    setSmartViewEnabled(enabled) {
      this.smartViewEnabled = Boolean(enabled);
      this.updateFocus(
        this.lastFocusWorld.x,
        this.lastFocusWorld.z,
        this.lastFocusDir.x,
        this.lastFocusDir.z,
        this.lastViewOpts
      );
    }

    setLayerVisibility(layerName, visible) {
      this.layerFlags[layerName] = Boolean(visible);
      this.loadedSectors.forEach(function (sec) {
        if (layerName === 'terrain') { sec.terrainCtrl.mesh.visible = visible; if (sec.rocksCtrl) sec.rocksCtrl.group.visible = visible; }
        else if (layerName === 'water' && sec.terrainCtrl.setWaterVisible) sec.terrainCtrl.setWaterVisible(visible);
        else if (layerName === 'bridges' && sec.bridgesCtrl) sec.bridgesCtrl.group.visible = visible;
        else if (layerName === 'boats' && sec.boatsCtrl) sec.boatsCtrl.group.visible = visible;
        else if (layerName === 'buildings') sec.buildingsCtrl.group.visible = visible;
        else if (layerName === 'pnoaRoofs') sec.buildingsCtrl.setPnoaRoofs(visible);
        else if (layerName === 'roofs3d' && sec.buildingsCtrl.set3dRoofs) sec.buildingsCtrl.set3dRoofs(visible);
        else if (layerName === 'streets') sec.streetsCtrl.group.visible = visible;
        else if (layerName === 'trees') sec.vegetationCtrl.group.visible = visible;
        else if (layerName === 'furniture' && sec.streetsCtrl.furnitureGroup) sec.streetsCtrl.furnitureGroup.visible = visible;
        else if (layerName === 'wireframe') sec.terrainCtrl.setWireframe(visible);
      });
    }

    setReliefExaggeration(val) {
      if (!this.compositeSampler) return;
      this.compositeSampler.setExaggeration(val);
      const sampler = this.compositeSampler;
      this.loadedSectors.forEach(function (sec) {
        sec.terrainCtrl.updateRelief(sampler);
        if (sec.bridgesCtrl) sec.bridgesCtrl.updateRelief(sampler);
        if (sec.boatsCtrl) sec.boatsCtrl.updateRelief(sampler);
        sec.buildingsCtrl.updateRelief(sampler);
        sec.streetsCtrl.updateRelief(sampler);
        sec.vegetationCtrl.updateRelief(sampler);
        if (sec.rocksCtrl) sec.rocksCtrl.updateRelief(sampler);
      });
    }

    setSunLightParams(sunDir, skyColor, sunColor) {
      if (sunDir) this.sunDir.copy(sunDir);
      if (skyColor) this.skyColor.copy(skyColor);
      if (sunColor) this.sunColor.copy(sunColor);
      const sd = this.sunDir, sc = this.skyColor, snc = this.sunColor;
      this.loadedSectors.forEach(function (sec) {
        if (sec.terrainCtrl && sec.terrainCtrl.updateSun) {
          sec.terrainCtrl.updateSun(sd, sc, snc);
        }
      });
    }

    setRainWetness(wetAmt) {
      const w = Math.max(0, Math.min(1, Number(wetAmt) || 0));
      if (Math.abs(w - this.rainWetness) < 0.005) return;
      this.rainWetness = w;
      this.loadedSectors.forEach(function (sec) {
        if (sec.terrainCtrl && sec.terrainCtrl.setRainWetness) sec.terrainCtrl.setRainWetness(w);
        if (sec.streetsCtrl && sec.streetsCtrl.setRainWetness) sec.streetsCtrl.setRainWetness(w);
      });
    }

    syncSurfaceWeatherPreset(weather, immediateJump) {
      if (!this.weatherState) return;
      this.weatherState.syncFromWeatherPreset(weather, immediateJump);
      if (this.compositeSampler) {
        this.weatherState.update(0, weather, {
          min: this.compositeSampler.minElevation,
          max: this.compositeSampler.maxElevation,
          base: this.compositeSampler.baseMinElevation !== null ? this.compositeSampler.baseMinElevation : this.compositeSampler.minElevation,
          scale: this.compositeSampler.exaggeration || 1.0
        });
      }
      this.rainWetness = this.weatherState.rainWetness;
      const payload = this.weatherState.getUniformPayload();
      const sky = this.skyColor;
      this.loadedSectors.forEach(function (sec) {
        if (sec.terrainCtrl && sec.terrainCtrl.setWeatherSurface) sec.terrainCtrl.setWeatherSurface(payload, sky);
        if (sec.streetsCtrl && sec.streetsCtrl.setWeatherSurface) sec.streetsCtrl.setWeatherSurface(payload, sky);
        if (sec.rocksCtrl && sec.rocksCtrl.setSnowLevel) sec.rocksCtrl.setSnowLevel(payload.snowLevel);
      });
    }

    updateSurfaceWeather(dt, weather, skyColor) {
      if (!this.weatherState) return;
      const elevStats = this.compositeSampler ? {
        min: this.compositeSampler.minElevation,
        max: this.compositeSampler.maxElevation,
        base: this.compositeSampler.baseMinElevation !== null ? this.compositeSampler.baseMinElevation : this.compositeSampler.minElevation,
        scale: this.compositeSampler.exaggeration || 1.0
      } : null;
      this.weatherState.update(dt, weather, elevStats);
      this.rainWetness = this.weatherState.rainWetness;
      const payload = this.weatherState.getUniformPayload();
      const sky = skyColor || this.skyColor;
      this.loadedSectors.forEach(function (sec) {
        if (sec.terrainCtrl && sec.terrainCtrl.setWeatherSurface) sec.terrainCtrl.setWeatherSurface(payload, sky);
        if (sec.streetsCtrl && sec.streetsCtrl.setWeatherSurface) sec.streetsCtrl.setWeatherSurface(payload, sky);
        if (sec.rocksCtrl && sec.rocksCtrl.setSnowLevel) sec.rocksCtrl.setSnowLevel(payload.snowLevel);
      });
    }

    setNightIntensity(nightAmt) {
      this.nightIntensity = nightAmt;
      GW.Builders.Building.setGlobalWindowGlow(nightAmt * 1.05);
      this.loadedSectors.forEach(function (sec) {
        if (sec.streetsCtrl.setNightIntensity) sec.streetsCtrl.setNightIntensity(nightAmt);
        if (sec.boatsCtrl && sec.boatsCtrl.setNightIntensity) sec.boatsCtrl.setNightIntensity(nightAmt);
      });
    }

    flushLod1Updates() {
      this.loadedSectors.forEach(function (sec) {
        if (sec.buildingsCtrl && sec.buildingsCtrl.flushLod1Updates) {
          sec.buildingsCtrl.flushLod1Updates();
        }
      });
    }

    updateTime(elapsedSec) {
      this.loadedSectors.forEach(function (sec) {
        if (sec.terrainCtrl.updateTime) sec.terrainCtrl.updateTime(elapsedSec);
        if (sec.streetsCtrl && sec.streetsCtrl.updateTime) sec.streetsCtrl.updateTime(elapsedSec);
        if (sec.boatsCtrl && sec.boatsCtrl.updateTime) sec.boatsCtrl.updateTime(elapsedSec);
      });
    }
  }

  GW.World = GW.World || {};
  GW.World.SectorStreamer = SectorStreamer;
})(window.GeoWorld = window.GeoWorld || {});
