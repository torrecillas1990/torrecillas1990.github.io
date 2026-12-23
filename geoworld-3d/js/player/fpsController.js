// MOTOR DE PRIMERA PERSONA (FPS) PARA MUNDO ABIERTO
// - Pointer Lock API con respaldo automático de arrastre si no se bloquea el cursor.
// - Física suave con inercia, sprint con resistencia (estamina) + FOV dinámico, salto con gravedad/coyote-time,
//   agachado, balanceo natural al caminar (head-bob + strafe roll) y modo Vuelo Dron (tecla F).
// - Colisión 2D de alto rendimiento (Spatial Hash Grid) contra fachadas con deslizamiento suave (wall-sliding).
// - Aparición inteligente (spawn) sobre la calle OSM más cercana, detección de nombre de calle actual
//   y raycast central optimizado para inspeccionar edificios o capturar GPS+Brújula en primera persona.
(function (GW) {
  'use strict';

  const CELL_SIZE = 20.0;
  const PLAYER_RADIUS = 0.55;
  const EYE_STAND = 1.72;
  const EYE_CROUCH = 1.05;

  const WALK_SPEED = 5.4;       // ~19 km/h (ágil para mundo abierto)
  const SPRINT_SPEED = 11.8;    // ~42 km/h (carrera rápida urbana)
  const CROUCH_SPEED = 2.6;     // ~9 km/h
  const FLY_SPEED = 18.0;
  const FLY_TURBO = 42.0;

  const GRAVITY = -19.5;
  const JUMP_VELOCITY = 6.8;
  const GROUND_ACCEL = 42.0;
  const GROUND_FRICTION = 11.0;
  const AIR_ACCEL = 12.0;

  const BASE_FOV = 68;
  const SPRINT_FOV = 79;
  const CROUCH_FOV = 64;

  function cellKey(cx, cz) {
    return cx + ',' + cz;
  }

  function closestPointOnSegment2D(px, pz, ax, az, bx, bz) {
    const abx = bx - ax;
    const abz = bz - az;
    const lenSq = abx * abx + abz * abz;
    if (lenSq < 1e-8) {
      return { x: ax, z: az, t: 0, distSq: (px - ax) * (px - ax) + (pz - az) * (pz - az) };
    }
    let t = ((px - ax) * abx + (pz - az) * abz) / lenSq;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
    const cx = ax + abx * t;
    const cz = az + abz * t;
    const dx = px - cx;
    const dz = pz - cz;
    return { x: cx, z: cz, t: t, distSq: dx * dx + dz * dz };
  }

  class FpsController {
    constructor(camera, domElement, callbacks) {
      this.camera = camera;
      this.domElement = domElement;
      this.callbacks = callbacks || {};

      this.enabled = false;
      this.pointerLocked = false;
      this.flyMode = false;

      // Posición de los pies (x, y, z) y orientación
      this.pos = new THREE.Vector3(0, 0, 0);
      this.vel = new THREE.Vector3(0, 0, 0);
      this.yaw = 0;       // rad: 0 = mirando hacia -Z (Norte)
      this.pitch = -0.02; // rad

      // Estado físico del personaje
      this.grounded = true;
      this.crouching = false;
      this.sprinting = false;
      this.stamina = 1.0;          // 0..1
      this.staminaExhausted = false;
      this.eyeHeight = EYE_STAND;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
      this.landingDip = 0;         // compresión de rodillas al aterrizar
      this.landingDipVel = 0;
      this.bobPhase = 0;
      this.lastStepIndex = 0;
      this.bobAmp = 0;
      this.strafeRoll = 0;
      this.currentFov = BASE_FOV;

      // Referencias del mundo actual
      this.projection = null;
      this.elevationSampler = null;
      this.buildings = [];
      this.streets = [];
      this.wallGrid = new Map();
      this.streetGrid = new Map();
      this.propGrid = new Map();
      this.inBushFactor = 0;
      this.currentStreetName = '';
      this.surfaceKind = 'dry';
      this.surfaceLabel = 'Seco';
      this.streetHoldTimer = 0;
      this.waitingSector = false;
      this.waitingSectorLabel = '';
      this.frontierClampFn = null;

      // Entradas
      this.keys = new Set();
      this.touchMove = { x: 0, z: 0, sprint: false };
      this.isDragLooking = false;
      this.lastPointer = { x: 0, y: 0 };
      this.mouseSensitivity = 0.0021;

      // Look-at raycast (throttled ~12 Hz para máximo rendimiento)
      this.raycaster = new THREE.Raycaster();
      this.raycaster.far = 75;
      this.centerNDC = new THREE.Vector2(0, 0);
      this.lookAtTimer = 0;
      this.lookAtHit = null;

      this._bindEvents();
    }

    _bindEvents() {
      const self = this;

      this._onPointerLockChange = function () {
        const locked = document.pointerLockElement === self.domElement;
        self.pointerLocked = locked;
        if (self.callbacks.onPointerLockChange) {
          self.callbacks.onPointerLockChange(locked);
        }
      };

      this._onMouseMove = function (e) {
        if (!self.enabled) return;
        if (self.pointerLocked) {
          const mx = Math.max(-120, Math.min(120, e.movementX || 0));
          const my = Math.max(-120, Math.min(120, e.movementY || 0));
          self.yaw -= mx * self.mouseSensitivity;
          self.pitch = Math.max(-1.42, Math.min(1.42, self.pitch - my * self.mouseSensitivity));
        } else if (self.isDragLooking) {
          const dx = e.clientX - self.lastPointer.x;
          const dy = e.clientY - self.lastPointer.y;
          self.lastPointer.x = e.clientX;
          self.lastPointer.y = e.clientY;
          self.yaw -= dx * (self.mouseSensitivity * 1.45);
          self.pitch = Math.max(-1.42, Math.min(1.42, self.pitch - dy * (self.mouseSensitivity * 1.45)));
        }
      };

      this._onPointerDown = function (e) {
        if (!self.enabled || e.button !== 0) return;
        if (!self.pointerLocked) {
          self.isDragLooking = true;
          self.lastPointer.x = e.clientX;
          self.lastPointer.y = e.clientY;
        }
      };

      this._onPointerUp = function () {
        self.isDragLooking = false;
      };

      this._onKeyDown = function (e) {
        if (!self.enabled) return;
        const tag = e.target && e.target.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

        self.keys.add(e.code);

        if (e.code === 'Space') {
          e.preventDefault();
          self.jumpBufferTimer = 0.14;
        } else if (e.code === 'KeyF') {
          self.toggleFlyMode();
        } else if (e.code === 'KeyC') {
          if (!self.flyMode) self.crouching = !self.crouching;
        } else if (e.code === 'Tab') {
          e.preventDefault();
          if (self.callbacks.onTogglePanels) self.callbacks.onTogglePanels();
        } else if (e.code === 'KeyE') {
          if (self.lookAtHit && self.callbacks.onInspectLookAt) {
            self.callbacks.onInspectLookAt(self.lookAtHit);
          }
        } else if (e.code === 'KeyP') {
          if (self.callbacks.onCapturePose) {
            self.callbacks.onCapturePose(self.getPoseInfo());
          }
        } else if (e.code === 'KeyG') {
          if (self.callbacks.onToggleVehicle) {
            self.callbacks.onToggleVehicle(self.getPoseInfo());
          }
        } else if (e.code === 'KeyN') {
          if (self.callbacks.onToggleGpsMap) self.callbacks.onToggleGpsMap();
        } else if (e.code === 'KeyX') {
          if (self.callbacks.onCancelGps) self.callbacks.onCancelGps();
        }
      };

      this._onKeyUp = function (e) {
        self.keys.delete(e.code);
      };

      this._onBlur = function () {
        self.keys.clear();
        self.isDragLooking = false;
      };

      document.addEventListener('pointerlockchange', this._onPointerLockChange);
      window.addEventListener('mousemove', this._onMouseMove);
      this.domElement.addEventListener('pointerdown', this._onPointerDown);
      window.addEventListener('pointerup', this._onPointerUp);
      window.addEventListener('keydown', this._onKeyDown);
      window.addEventListener('keyup', this._onKeyUp);
      window.addEventListener('blur', this._onBlur);
    }

    requestPointerLock() {
      if (!this.enabled) return;
      try {
        if (this.domElement.requestPointerLock) {
          const p = this.domElement.requestPointerLock();
          if (p && typeof p.catch === 'function') p.catch(function () {});
        }
      } catch (e) { /* Fallback drag-look activo automáticamente */ }
    }

    exitPointerLock() {
      try {
        if (document.pointerLockElement && document.exitPointerLock) {
          document.exitPointerLock();
        }
      } catch (e) { /* noop */ }
    }

    /**
     * Construye los índices espaciales 2D para colisiones con edificios y detección de calles.
     */
    clearWorldData() {
      this.projection = null;
      this.elevationSampler = null;
      this.buildings = [];
      this.streets = [];
      this.wallGrid.clear();
      this.streetGrid.clear();
      this.propGrid.clear();
      this.lookAtHit = null;
      this.currentStreetName = '';
      this.waitingSector = false;
      this.waitingSectorLabel = '';
    }

    setWorldData(projection, elevationSampler, buildings, streets, opts) {
      const options = opts || {};
      this.projection = projection;
      this.elevationSampler = elevationSampler;
      this.buildings = buildings || [];
      this.streets = streets || [];
      if (options.frontierClampFn !== undefined) {
        this.frontierClampFn = options.frontierClampFn;
      }
      this.wallGrid.clear();
      this.streetGrid.clear();
      this.propGrid.clear();
      if (!options.preserveState) {
        this.currentStreetName = '';
        this.lookAtHit = null;
      }

      // 1. Indexar aristas de edificios (anillos exteriores) en rejilla espacial
      for (let b = 0; b < this.buildings.length; b++) {
        const ring = this.buildings[b].outerRing;
        if (!ring || ring.length < 3) continue;
        for (let i = 0; i < ring.length; i++) {
          const p0 = ring[i];
          const p1 = ring[(i + 1) % ring.length];
          const dx = p1.x - p0.x;
          const dz = p1.z - p0.z;
          if (dx * dx + dz * dz < 0.04) continue;
          const seg = { ax: p0.x, az: p0.z, bx: p1.x, bz: p1.z };
          this._insertSegmentIntoGrid(this.wallGrid, seg, PLAYER_RADIUS + 0.4);
        }
      }

      // 2. Indexar segmentos de calles OSM con nombre para detección instantánea de calle actual
      for (let s = 0; s < this.streets.length; s++) {
        const st = this.streets[s];
        const pts = st.points;
        if (!pts || pts.length < 2) continue;
        for (let i = 0; i < pts.length - 1; i++) {
          const seg = {
            ax: pts[i].x,
            az: pts[i].z,
            bx: pts[i + 1].x,
            bz: pts[i + 1].z,
            name: st.name || '',
            highway: st.highway || 'residential',
            width: st.width || 5.0
          };
          this._insertSegmentIntoGrid(this.streetGrid, seg, 12.0);
        }
      }

      // 3. Indexar obstáculos de vegetación (árboles/arbustos), rocas y farolas en rejilla espacial
      const props = options.propColliders || [];
      for (let i = 0; i < props.length; i++) {
        const pr = props[i];
        const cx = Math.floor(pr.x / CELL_SIZE);
        const cz = Math.floor(pr.z / CELL_SIZE);
        const k = cellKey(cx, cz);
        let bucket = this.propGrid.get(k);
        if (!bucket) { bucket = []; this.propGrid.set(k, bucket); }
        bucket.push(pr);
      }
    }

    _insertSegmentIntoGrid(grid, seg, pad) {
      const minCx = Math.floor((Math.min(seg.ax, seg.bx) - pad) / CELL_SIZE);
      const maxCx = Math.floor((Math.max(seg.ax, seg.bx) + pad) / CELL_SIZE);
      const minCz = Math.floor((Math.min(seg.az, seg.bz) - pad) / CELL_SIZE);
      const maxCz = Math.floor((Math.max(seg.az, seg.bz) + pad) / CELL_SIZE);
      for (let cx = minCx; cx <= maxCx; cx++) {
        for (let cz = minCz; cz <= maxCz; cz++) {
          const k = cellKey(cx, cz);
          let bucket = grid.get(k);
          if (!bucket) {
            bucket = [];
            grid.set(k, bucket);
          }
          bucket.push(seg);
        }
      }
    }

    isInsideAnyBuilding(x, z) {
      for (let i = 0; i < this.buildings.length; i++) {
        const b = this.buildings[i];
        const ring = b.outerRing;
        if (!ring || ring.length < 3) continue;
        // Filtro rápido por centroide (radio conservador 65m) o bbox
        const dx = x - b.centroid.x;
        const dz = z - b.centroid.z;
        if (dx * dx + dz * dz > 6400) continue;
        if (GW.Geo.pointInPolygonXZ(x, z, ring)) return true;
      }
      return false;
    }

    /**
     * Busca el punto más cercano en una calle transitable fuera de edificios para aparecer (spawn) de forma natural.
     */
    findSafeStreetSpawn(prefX, prefZ) {
      let best = null;
      let bestDistSq = Infinity;

      for (let s = 0; s < this.streets.length; s++) {
        const st = this.streets[s];
        const pts = st.points;
        if (!pts || pts.length < 2) continue;
        for (let i = 0; i < pts.length - 1; i++) {
          const a = pts[i];
          const b = pts[i + 1];
          const cp = closestPointOnSegment2D(prefX, prefZ, a.x, a.z, b.x, b.z);
          if (cp.distSq >= bestDistSq) continue;
          if (this.isInsideAnyBuilding(cp.x, cp.z)) continue;

          bestDistSq = cp.distSq;
          const dirX = b.x - a.x;
          const dirZ = b.z - a.z;
          // Three.js camera forward con rotation.y = yaw es (-sin(yaw), 0, -cos(yaw))
          // Por tanto yaw = atan2(-dirX, -dirZ)
          const streetYaw = Math.atan2(-dirX, -dirZ);
          best = { x: cp.x, z: cp.z, yaw: streetYaw, streetName: st.name || '' };
        }
      }

      if (best) return best;

      // Respaldo: espiral de búsqueda fuera de edificios
      let sx = prefX;
      let sz = prefZ;
      if (this.isInsideAnyBuilding(sx, sz)) {
        for (let r = 3; r <= 50; r += 3) {
          let found = false;
          for (let a = 0; a < 16; a++) {
            const ang = (a / 16) * Math.PI * 2;
            const tx = prefX + Math.cos(ang) * r;
            const tz = prefZ + Math.sin(ang) * r;
            if (!this.isInsideAnyBuilding(tx, tz)) {
              sx = tx;
              sz = tz;
              found = true;
              break;
            }
          }
          if (found) break;
        }
      }
      return { x: sx, z: sz, yaw: this.yaw, streetName: '' };
    }

    enable(spawnX, spawnZ, preserveYaw, exactPosition) {
      this.enabled = true;
      this.flyMode = false;
      this.crouching = false;
      this.sprinting = false;
      this.keys.clear();
      this.vel.set(0, 0, 0);
      this.landingDip = 0;
      this.landingDipVel = 0;
      this.bobPhase = 0;
      this.lastStepIndex = 0;
      this.bobAmp = 0;
      this.strafeRoll = 0;

      const safe = exactPosition
        ? { x: spawnX || 0, z: spawnZ || 0, yaw: this.yaw, streetName: this.currentStreetName }
        : this.findSafeStreetSpawn(spawnX || 0, spawnZ || 0);
      const groundY = this.elevationSampler ? (this.elevationSampler.getWalkableSceneY ? this.elevationSampler.getWalkableSceneY(safe.x, safe.z) : this.elevationSampler.getSceneY(safe.x, safe.z)) : 0;
      this.pos.set(safe.x, groundY, safe.z);
      if (!preserveYaw) {
        this.yaw = safe.yaw;
        this.pitch = -0.02;
      }
      this.grounded = true;
      this.eyeHeight = EYE_STAND;
      this.currentFov = BASE_FOV;
      this.camera.fov = BASE_FOV;
      this.camera.near = 0.15;
      this.camera.updateProjectionMatrix();

      if (safe.streetName) this.currentStreetName = safe.streetName;
      this._syncCameraTransform(0.016);
    }

    disable() {
      this.enabled = false;
      this.isDragLooking = false;
      this.keys.clear();
      this.exitPointerLock();
      this.camera.fov = 58;
      this.camera.near = 0.4;
      this.camera.rotation.z = 0;
      this.camera.updateProjectionMatrix();
    }

    toggleFlyMode() {
      this.flyMode = !this.flyMode;
      this.vel.set(0, 0, 0);
      if (this.flyMode) {
        this.crouching = false;
        this.grounded = false;
        // Elevarse un par de metros al despegar para sensación fluida
        this.pos.y += 2.0;
      } else {
        // Si aterrizamos dentro de un edificio, expulsar suavemente a la calle más cercana
        if (this.isInsideAnyBuilding(this.pos.x, this.pos.z)) {
          const safe = this.findSafeStreetSpawn(this.pos.x, this.pos.z);
          this.pos.x = safe.x;
          this.pos.z = safe.z;
        }
      }
    }

    _resolveBuildingCollisions(x, z) {
      let px = x;
      let pz = z;
      const rSq = PLAYER_RADIUS * PLAYER_RADIUS;

      // 3 iteraciones de resolución para esquinas cóncavas y callejones estrechos
      for (let iter = 0; iter < 3; iter++) {
        const cx = Math.floor(px / CELL_SIZE);
        const cz = Math.floor(pz / CELL_SIZE);
        let moved = false;

        for (let dxCell = -1; dxCell <= 1; dxCell++) {
          for (let dzCell = -1; dzCell <= 1; dzCell++) {
            const bucket = this.wallGrid.get(cellKey(cx + dxCell, cz + dzCell));
            if (!bucket) continue;

            for (let i = 0; i < bucket.length; i++) {
              const seg = bucket[i];
              const cp = closestPointOnSegment2D(px, pz, seg.ax, seg.az, seg.bx, seg.bz);
              if (cp.distSq < rSq && cp.distSq > 1e-10) {
                const dist = Math.sqrt(cp.distSq);
                const push = PLAYER_RADIUS - dist;
                const nx = (px - cp.x) / dist;
                const nz = (pz - cp.z) / dist;
                px += nx * push;
                pz += nz * push;

                // Eliminar componente de velocidad que entra en la pared (wall-sliding puro)
                const vn = this.vel.x * nx + this.vel.z * nz;
                if (vn < 0) {
                  this.vel.x -= vn * nx;
                  this.vel.z -= vn * nz;
                }
                moved = true;
              }
            }
          }
        }
        if (!moved) break;
      }

      return { x: px, z: pz };
    }

    /**
     * Resuelve colisiones del jugador a pie contra vegetación (troncos sólidos + arbustos con fricción),
     * rocas, farolas, peatones, vehículos del tráfico IA y el coche aparcado del jugador.
     */
    _resolvePropsAndDynamicCollisions(x, z, dynamicEntities) {
      let px = x;
      let pz = z;
      this.inBushFactor = 0;

      // 1. Obstáculos estáticos (árboles, rocas, farolas, arbustos)
      const cx = Math.floor(px / CELL_SIZE);
      const cz = Math.floor(pz / CELL_SIZE);
      for (let dxC = -1; dxC <= 1; dxC++) {
        for (let dzC = -1; dzC <= 1; dzC++) {
          const bucket = this.propGrid.get(cellKey(cx + dxC, cz + dzC));
          if (!bucket) continue;
          for (let i = 0; i < bucket.length; i++) {
            const pr = bucket[i];
            const minR = PLAYER_RADIUS + pr.radius;
            const dx = px - pr.x;
            const dz = pz - pr.z;
            const dSq = dx * dx + dz * dz;
            if (dSq >= minR * minR || dSq < 1e-8) continue;

            const dist = Math.sqrt(dSq);
            const nx = dx / dist;
            const nz = dz / dist;

            if (pr.kind === 'bush') {
              // Arbusto blando: empuje suave + resistencia al avanzar entre ramas
              this.inBushFactor = Math.max(this.inBushFactor, 0.55);
              px += nx * (minR - dist) * 0.22;
              pz += nz * (minR - dist) * 0.22;
            } else {
              // Tronco de árbol, roca o farola: obstáculo sólido con deslizamiento
              const push = minR - dist;
              px += nx * push;
              pz += nz * push;
              const vn = this.vel.x * nx + this.vel.z * nz;
              if (vn < 0) {
                this.vel.x -= vn * nx;
                this.vel.z -= vn * nz;
              }
            }
          }
        }
      }

      if (!dynamicEntities) return { x: px, z: pz };

      // 2. Peatones (colisión física cilindro-cilindro con empuje mutuo)
      const peds = dynamicEntities.pedestrians;
      const pedCount = dynamicEntities.pedestrianCount || 0;
      const pedMinR = PLAYER_RADIUS + 0.36;
      const pedMinRSq = pedMinR * pedMinR;

      if (peds && pedCount > 0) {
        for (let i = 0; i < pedCount; i++) {
          const p = peds[i];
          const dx = px - p.x;
          const dz = pz - p.z;
          const dSq = dx * dx + dz * dz;
          if (dSq >= pedMinRSq || dSq < 1e-6) continue;

          const dist = Math.sqrt(dSq);
          const nx = dx / dist;
          const nz = dz / dist;
          const overlap = pedMinR - dist;

          px += nx * (overlap * 0.55);
          pz += nz * (overlap * 0.55);
          p.x -= nx * (overlap * 0.55);
          p.z -= nz * (overlap * 0.55);
          p.knockVx = (p.knockVx || 0) - nx * 1.4;
          p.knockVz = (p.knockVz || 0) - nz * 1.4;
          p.pauseTimer = Math.max(p.pauseTimer || 0, 0.45);

          const vn = this.vel.x * nx + this.vel.z * nz;
          if (vn < 0) {
            this.vel.x -= vn * nx * 0.7;
            this.vel.z -= vn * nz * 0.7;
          }
        }
      }

      // 3. Vehículos del tráfico IA (casco orientado 2-círculos: eje delantero + eje trasero)
      const vehs = dynamicEntities.vehicles;
      const vehCount = dynamicEntities.vehicleCount || 0;
      if (vehs && vehCount > 0) {
        for (let i = 0; i < vehCount; i++) {
          const v = vehs[i];
          const dxC = px - v.x;
          const dzC = pz - v.z;
          if (dxC * dxC + dzC * dzC > 18.0) continue;

          const fwdX = Math.sin(v.yaw);
          const fwdZ = Math.cos(v.yaw);
          const halfSpan = (v.arch ? v.arch.len : 4.2) * 0.30;
          const carR = (v.arch ? v.arch.wid : 1.75) * 0.50;
          const minR = PLAYER_RADIUS + carR;
          const minRSq = minR * minR;

          for (let k = 0; k < 2; k++) {
            const off = k === 0 ? halfSpan : -halfSpan;
            const cxCar = v.x + fwdX * off;
            const czCar = v.z + fwdZ * off;
            const dx = px - cxCar;
            const dz = pz - czCar;
            const dSq = dx * dx + dz * dz;
            if (dSq >= minRSq || dSq < 1e-6) continue;

            const dist = Math.sqrt(dSq);
            const nx = dx / dist;
            const nz = dz / dist;
            const push = minR - dist;
            px += nx * push;
            pz += nz * push;

            const vn = this.vel.x * nx + this.vel.z * nz;
            if (vn < 0) {
              this.vel.x -= vn * nx;
              this.vel.z -= vn * nz;
            }
            if (v.speed > 1.2) {
              // Impulso si el coche venía en movimiento + frenado inmediato del coche IA
              this.vel.x += nx * Math.min(6.5, v.speed * 0.65);
              this.vel.z += nz * Math.min(6.5, v.speed * 0.65);
              v.speed *= 0.25;
              v.braking = true;
            }
          }
        }
      }

      // 4. Coche aparcado del propio jugador (casco 2-círculos orientado)
      const parked = dynamicEntities.parkedCar;
      if (parked) {
        const dxP = px - parked.x;
        const dzP = pz - parked.z;
        if (dxP * dxP + dzP * dzP < 18.0) {
          const fwdX = Math.sin(parked.yaw);
          const fwdZ = Math.cos(parked.yaw);
          const halfSpan = (parked.len || 4.25) * 0.30;
          const carR = (parked.wid || 1.78) * 0.50;
          const minR = PLAYER_RADIUS + carR;
          const minRSq = minR * minR;

          for (let k = 0; k < 2; k++) {
            const off = k === 0 ? halfSpan : -halfSpan;
            const cxCar = parked.x + fwdX * off;
            const czCar = parked.z + fwdZ * off;
            const dx = px - cxCar;
            const dz = pz - czCar;
            const dSq = dx * dx + dz * dz;
            if (dSq >= minRSq || dSq < 1e-6) continue;

            const dist = Math.sqrt(dSq);
            const nx = dx / dist;
            const nz = dz / dist;
            px += nx * (minR - dist);
            pz += nz * (minR - dist);
            const vn = this.vel.x * nx + this.vel.z * nz;
            if (vn < 0) {
              this.vel.x -= vn * nx;
              this.vel.z -= vn * nz;
            }
          }
        }
      }

      return { x: px, z: pz };
    }

    _updateCurrentStreet(dt) {
      this.streetHoldTimer = Math.max(0, this.streetHoldTimer - dt);
      if (this.streetHoldTimer > 0) return;
      this.streetHoldTimer = 0.25;

      const cx = Math.floor(this.pos.x / CELL_SIZE);
      const cz = Math.floor(this.pos.z / CELL_SIZE);
      let bestName = '';
      let bestDistSq = 28 * 28; // Máximo 28m de distancia para asignar calle

      for (let dx = -1; dx <= 1; dx++) {
        for (let dz = -1; dz <= 1; dz++) {
          const bucket = this.streetGrid.get(cellKey(cx + dx, cz + dz));
          if (!bucket) continue;
          for (let i = 0; i < bucket.length; i++) {
            const seg = bucket[i];
            if (!seg.name) continue;
            const cp = closestPointOnSegment2D(this.pos.x, this.pos.z, seg.ax, seg.az, seg.bx, seg.bz);
            if (cp.distSq < bestDistSq) {
              bestDistSq = cp.distSq;
              bestName = seg.name;
            }
          }
        }
      }

      if (bestName) {
        this.currentStreetName = bestName;
      }
    }

    _updateLookAt(dt, buildingsTarget) {
      this.lookAtTimer -= dt;
      if (this.lookAtTimer > 0 || !buildingsTarget) return;
      this.lookAtTimer = 0.09; // ~11 Hz

      let objectsToTest = [];
      if (Array.isArray(buildingsTarget)) {
        for (let i = 0; i < buildingsTarget.length; i++) {
          if (buildingsTarget[i] && buildingsTarget[i].visible) objectsToTest.push(buildingsTarget[i]);
        }
      } else if (buildingsTarget.visible) {
        objectsToTest = buildingsTarget.children;
      }
      if (objectsToTest.length === 0) {
        this.lookAtHit = null;
        return;
      }

      this.raycaster.setFromCamera(this.centerNDC, this.camera);
      const hits = this.raycaster.intersectObjects(objectsToTest, true);
      if (hits.length > 0 && hits[0].object && hits[0].object.userData && hits[0].object.userData.buildingId) {
        const ud = hits[0].object.userData;
        this.lookAtHit = {
          buildingId: ud.buildingId,
          wallUid: ud.wallUid || null,
          distance: hits[0].distance,
          point: hits[0].point
        };
      } else {
        this.lookAtHit = null;
      }
    }

    setTouchMove(x, z, sprint) {
      this.touchMove.x = Math.max(-1, Math.min(1, Number(x) || 0));
      this.touchMove.z = Math.max(-1, Math.min(1, Number(z) || 0));
      if (sprint != null) this.touchMove.sprint = Boolean(sprint);
    }

    addTouchLook(dx, dy) {
      if (!this.enabled) return;
      const sens = 0.0046;
      this.yaw -= dx * sens;
      this.pitch = Math.max(-1.42, Math.min(1.42, this.pitch - dy * sens));
    }

    triggerTouchJump() {
      if (!this.enabled) return;
      this.jumpBufferTimer = 0.16;
    }

    update(dt, buildingsGroup, dynamicEntities, surfaceQueryFn) {
      if (!this.enabled) return null;

      // Vectores base horizontales (forward = dirección donde mira yaw)
      const sinY = Math.sin(this.yaw);
      const cosY = Math.cos(this.yaw);
      const forwardX = -sinY;
      const forwardZ = -cosY;
      const rightX = cosY;
      const rightZ = -sinY;

      let inputFwd = 0;
      let inputRight = 0;
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) inputFwd += 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) inputFwd -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) inputRight += 1;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) inputRight -= 1;
      if (Math.abs(this.touchMove.z) > 0.04) inputFwd += this.touchMove.z;
      if (Math.abs(this.touchMove.x) > 0.04) inputRight += this.touchMove.x;
      inputFwd = Math.max(-1, Math.min(1, inputFwd));
      inputRight = Math.max(-1, Math.min(1, inputRight));

      const hasMoveInput = Math.abs(inputFwd) > 0.04 || Math.abs(inputRight) > 0.04;
      let wishX = forwardX * inputFwd + rightX * inputRight;
      let wishZ = forwardZ * inputFwd + rightZ * inputRight;
      const wishLen = Math.hypot(wishX, wishZ);
      if (wishLen > 0) {
        wishX /= wishLen;
        wishZ /= wishLen;
      }

      const wantSprint = (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchMove.sprint) && inputFwd > 0.25;
      const holdCrouch = this.keys.has('ControlLeft') || this.keys.has('ControlRight');

      if (this.flyMode) {
        // ---- MODO VUELO DRON ----
        const flySpd = (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) ? FLY_TURBO : FLY_SPEED;
        let wishY = 0;
        if (this.keys.has('Space') || this.keys.has('KeyE')) wishY += 1;
        if (this.keys.has('KeyQ') || this.keys.has('KeyC') || holdCrouch) wishY -= 1;

        const targetVx = wishX * flySpd;
        const targetVz = wishZ * flySpd;
        const targetVy = wishY * (flySpd * 0.65);

        const blend = Math.min(1, dt * 8.0);
        this.vel.x += (targetVx - this.vel.x) * blend;
        this.vel.y += (targetVy - this.vel.y) * blend;
        this.vel.z += (targetVz - this.vel.z) * blend;

        const prevX = this.pos.x;
        const prevZ = this.pos.z;
        this.pos.x += this.vel.x * dt;
        this.pos.y += this.vel.y * dt;
        this.pos.z += this.vel.z * dt;
        if (this.frontierClampFn) {
          const fr = this.frontierClampFn(prevX, prevZ, this.pos.x, this.pos.z);
          this.pos.x = fr.x;
          this.pos.z = fr.z;
          this.waitingSector = fr.waitingSector;
          this.waitingSectorLabel = fr.waitingLabel;
        }

        const floorY = this.elevationSampler ? this.elevationSampler.getSceneY(this.pos.x, this.pos.z) : 0;
        if (this.pos.y < floorY + 0.5) this.pos.y = floorY + 0.5;
        this.sprinting = false;
        this.stamina = Math.min(1.0, this.stamina + dt * 0.35);
      } else {
        // ---- MODO PEATÓN EN PRIMERA PERSONA ----
        const effectiveCrouch = this.crouching || holdCrouch;

        // Gestión de resistencia (estamina) para sprint
        if (wantSprint && !effectiveCrouch && !this.staminaExhausted && this.stamina > 0.02) {
          this.sprinting = true;
          this.stamina = Math.max(0, this.stamina - dt * 0.14);
          if (this.stamina <= 0.005) this.staminaExhausted = true;
        } else {
          this.sprinting = false;
          this.stamina = Math.min(1.0, this.stamina + dt * (hasMoveInput ? 0.18 : 0.34));
          if (this.staminaExhausted && this.stamina > 0.25) this.staminaExhausted = false;
        }

        const surf = surfaceQueryFn ? surfaceQueryFn(this.pos.x, this.pos.z) : null;
        const snowD = surf ? surf.snowDepth : 0;
        const iceA = surf ? surf.ice : 0;
        const puddleA = surf ? surf.puddle : 0;
        this.surfaceKind = surf ? surf.kind : 'dry';
        this.surfaceLabel = surf ? surf.label : 'Seco';

        let friction = GROUND_FRICTION;
        let accel = GROUND_ACCEL;
        let weatherSpeedMult = 1.0;

        if (iceA > 0.25) {
          friction = 1.65; // gran inercia al soltar WASD
          accel = 11.0;    // cuesta más frenar o cambiar de dirección
        } else if (snowD > 0.12) {
          friction = Math.max(2.6, 5.2 - snowD * 2.5);
          accel = Math.max(15.0, 26.0 - snowD * 10.0);
          weatherSpeedMult = Math.max(0.76, 1.0 - snowD * 0.22);
        } else if (puddleA > 0.20) {
          friction = 8.4;
          weatherSpeedMult = 0.94;
        }

        const bushMult = this.inBushFactor > 0 ? (1.0 - this.inBushFactor * 0.45) : 1.0;
        const maxSpeed = (effectiveCrouch ? CROUCH_SPEED : (this.sprinting ? SPRINT_SPEED : WALK_SPEED)) * bushMult * weatherSpeedMult;

        // Aceleración + fricción adaptada al estado climático del suelo
        if (this.grounded) {
          const drop = Math.min(1, friction * dt);
          this.vel.x *= (1 - drop);
          this.vel.z *= (1 - drop);
          if (hasMoveInput) {
            this.vel.x += wishX * accel * dt;
            this.vel.z += wishZ * accel * dt;
          }
          // Deslizamiento cuesta abajo sobre hielo o nieve en laderas pronunciadas
          if (surf && (iceA > 0.22 || snowD > 0.28) && surf.slope > 0.18) {
            const slideForce = (iceA > 0.22 ? 6.5 : 3.8) * (surf.slope - 0.14);
            this.vel.x -= surf.slopeX * slideForce * dt;
            this.vel.z -= surf.slopeZ * slideForce * dt;
          }
        } else if (hasMoveInput) {
          this.vel.x += wishX * AIR_ACCEL * dt;
          this.vel.z += wishZ * AIR_ACCEL * dt;
        }

        const horizSpeed = Math.hypot(this.vel.x, this.vel.z);
        if (horizSpeed > maxSpeed) {
          const clampScale = maxSpeed / horizSpeed;
          this.vel.x *= clampScale;
          this.vel.z *= clampScale;
        }

        // Salto con coyote time + jump buffering
        if (this.grounded) this.coyoteTimer = 0.12;
        else this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);

        if (this.jumpBufferTimer > 0) this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);

        if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0) {
          this.vel.y = JUMP_VELOCITY;
          this.grounded = false;
          this.coyoteTimer = 0;
          this.jumpBufferTimer = 0;
          this.crouching = false;
        }

        // Gravedad
        this.vel.y += GRAVITY * dt;

        // Integrar desplazamiento y resolver colisiones con edificios
        const prevX = this.pos.x;
        const prevZ = this.pos.z;
        let nextX = this.pos.x + this.vel.x * dt;
        let nextZ = this.pos.z + this.vel.z * dt;
        let resolved = this._resolveBuildingCollisions(nextX, nextZ);
        resolved = this._resolvePropsAndDynamicCollisions(resolved.x, resolved.z, dynamicEntities);
        resolved = this._resolveBuildingCollisions(resolved.x, resolved.z);
        if (this.frontierClampFn) {
          const fr = this.frontierClampFn(prevX, prevZ, resolved.x, resolved.z);
          this.pos.x = fr.x;
          this.pos.z = fr.z;
          this.waitingSector = fr.waitingSector;
          this.waitingSectorLabel = fr.waitingLabel;
        } else {
          this.pos.x = resolved.x;
          this.pos.z = resolved.z;
          this.waitingSector = false;
          this.waitingSectorLabel = '';
        }
        this.pos.y += this.vel.y * dt;

        // Seguimiento suave del relieve real del terreno + tableros 3D de puentes y muelles
        const deckY = (this.elevationSampler && this.elevationSampler.getDeckSceneY)
          ? this.elevationSampler.getDeckSceneY(this.pos.x, this.pos.z)
          : null;
        let groundY = this.elevationSampler ? this.elevationSampler.getSceneY(this.pos.x, this.pos.z) : 0;
        if (deckY !== null && deckY > groundY) {
          groundY = deckY;
        } else {
          const waterY = (this.elevationSampler && this.elevationSampler.getWaterSurfaceSceneY)
            ? this.elevationSampler.getWaterSurfaceSceneY(this.pos.x, this.pos.z)
            : null;
          if (waterY !== null && groundY < waterY - 0.55) {
            groundY = waterY - 0.55; // Permite vadear hasta la rodilla sin hundirse bajo el mar/río
          }
        }
        if (this.pos.y <= groundY) {
          if (!this.grounded && this.vel.y < -3.5) {
            // Impacto suave de cámara al aterrizar
            this.landingDipVel = Math.max(-2.6, this.vel.y * 0.22);
            if (this.callbacks.onLand) this.callbacks.onLand(-this.vel.y);
          }
          this.pos.y = groundY;
          this.vel.y = 0;
          this.grounded = true;
        } else if (this.grounded && this.pos.y - groundY < 0.45 && this.vel.y <= 0) {
          // Bajar cuestas pegado al suelo sin despegar
          this.pos.y = groundY;
          this.vel.y = 0;
        } else {
          this.grounded = false;
        }

        // Altura de ojos suave (de pie <-> agachado)
        const targetEye = effectiveCrouch ? EYE_CROUCH : EYE_STAND;
        this.eyeHeight += (targetEye - this.eyeHeight) * Math.min(1, dt * 12.0);
      }

      // Si se detuvo esperando un sector en descarga, anular inercia residual hacia el borde
      if (this.waitingSector) {
        this.vel.x *= 0.5;
        this.vel.z *= 0.5;
      }

      // Resorte de aterrizaje (landing dip)
      this.landingDip += this.landingDipVel * dt;
      const springForce = -this.landingDip * 85.0 - this.landingDipVel * 14.0;
      this.landingDipVel += springForce * dt;
      this.landingDip = Math.max(-0.28, Math.min(0.12, this.landingDip));

      // Balanceo natural al caminar (head-bob) + inclinación lateral al desplazarse (strafe roll)
      const speed2D = Math.hypot(this.vel.x, this.vel.z);
      const bobActive = !this.flyMode && this.grounded && speed2D > 0.35;
      const targetBobAmp = bobActive ? Math.min(0.065, 0.025 + speed2D * 0.0036) : 0;
      this.bobAmp += (targetBobAmp - this.bobAmp) * Math.min(1, dt * 10.0);
      if (bobActive) {
        const stepFreq = this.sprinting ? 11.5 : (this.crouching ? 6.2 : 8.4);
        this.bobPhase += dt * stepFreq;
        const stepIdx = Math.floor(this.bobPhase / Math.PI);
        if (stepIdx !== this.lastStepIndex) {
          this.lastStepIndex = stepIdx;
          if (this.callbacks.onFootstep) {
            this.callbacks.onFootstep({
              x: this.pos.x,
              z: this.pos.z,
              inBush: this.inBushFactor > 0.1,
              sprinting: this.sprinting
            });
          }
        }
      }

      const targetRoll = -inputRight * (this.sprinting ? 0.022 : 0.013);
      this.strafeRoll += (targetRoll - this.strafeRoll) * Math.min(1, dt * 10.0);

      // FOV dinámico suave (sensación de velocidad al correr)
      const targetFov = this.flyMode
        ? (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') ? 82 : 72)
        : (this.sprinting ? SPRINT_FOV : (this.crouching ? CROUCH_FOV : BASE_FOV));
      if (Math.abs(this.currentFov - targetFov) > 0.05) {
        this.currentFov += (targetFov - this.currentFov) * Math.min(1, dt * 7.5);
        this.camera.fov = this.currentFov;
        this.camera.updateProjectionMatrix();
      }

      this._syncCameraTransform(dt);
      this._updateCurrentStreet(dt);
      this._updateLookAt(dt, buildingsGroup);

      return this.getPoseInfo();
    }

    _syncCameraTransform() {
      const bobY = Math.sin(this.bobPhase * 2) * this.bobAmp;
      const bobSide = Math.cos(this.bobPhase) * (this.bobAmp * 0.55);
      const rightX = Math.cos(this.yaw);
      const rightZ = -Math.sin(this.yaw);

      this.camera.position.set(
        this.pos.x + rightX * bobSide,
        this.pos.y + this.eyeHeight + bobY + this.landingDip,
        this.pos.z + rightZ * bobSide
      );
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.y = this.yaw;
      this.camera.rotation.x = this.pitch;
      this.camera.rotation.z = this.strafeRoll;
    }

    getPoseInfo() {
      // Dirección hacia la que mira la cámara en plano XZ: (-sin(yaw), -cos(yaw))
      // Azimut geográfico (0°=Norte, 90°=Este, 180°=Sur, 270°=Oeste)
      const dirX = -Math.sin(this.yaw);
      const dirZ = -Math.cos(this.yaw);
      const azimuthDeg = GW.Geo.dirXZToAzimuth(dirX, dirZ);
      const ll = this.projection
        ? this.projection.xzToLatLon(this.pos.x, this.pos.z)
        : { lat: 0, lon: 0 };
      const rawElev = this.elevationSampler
        ? this.elevationSampler.getRawElevation(this.pos.x, this.pos.z)
        : 0;
      const speedMs = Math.hypot(this.vel.x, this.vel.z);

      let posture = 'A Pie';
      if (this.flyMode) posture = 'Vuelo Dron';
      else if (!this.grounded) posture = 'En el aire';
      else if (this.sprinting) posture = 'Corriendo';
      else if (this.crouching) posture = 'Agachado';

      return {
        x: this.pos.x,
        y: this.pos.y,
        z: this.pos.z,
        lat: ll.lat,
        lon: ll.lon,
        elevation: rawElev,
        yaw: this.yaw,
        pitch: this.pitch,
        azimuthDeg: azimuthDeg,
        speedMs: speedMs,
        speedKmh: speedMs * 3.6,
        stamina: this.stamina,
        posture: posture,
        grounded: this.grounded,
        sprinting: this.sprinting,
        flyMode: this.flyMode,
        streetName: this.currentStreetName,
        surfaceKind: this.surfaceKind,
        surfaceLabel: this.surfaceLabel,
        waitingSector: this.waitingSector,
        waitingSectorLabel: this.waitingSectorLabel,
        pointerLocked: this.pointerLocked,
        lookAtHit: this.lookAtHit
      };
    }
  }

  GW.Player = GW.Player || {};
  GW.Player.FpsController = FpsController;
})(window.GeoWorld = window.GeoWorld || {});
