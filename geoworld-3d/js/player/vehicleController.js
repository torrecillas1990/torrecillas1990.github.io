// MOTOR DE CONDUCCIÓN DE VEHÍCULOS PARA MUNDO ABIERTO (100% Vanilla JS + Three.js r147)
// - Física arcade-sim con aceleración, frenada, marcha atrás, dirección sensible a velocidad,
//   derrape con freno de mano (Espacio), turbo/nitro (Shift) y caja automática de 6 marchas + RPM.
// - Modelo 3D PBR interactivo: 4 ruedas que giran y rotan, carrocería con cabeceo/balanceo de suspensión,
//   matrícula europea, luces delanteras reales (SpotLight + tecla L), luces de freno y marcha atrás,
//   cabina interior con volante móvil y partículas de humo al derrapar.
// - Dos cámaras seleccionables (tecla V): 3ª Persona dinámica (chase cam) y Cabina 1ª Persona.
// - Colisiones 2D multi-círculo (Spatial Hash Grid) contra edificios, interacción con tráfico OSM
//   y streaming continuo de sectores vecinos al conducir.
(function (GW) {
  'use strict';

  const CELL_SIZE = 20.0;
  const DEFAULT_VEHICLE_SPEC = {
    name: 'Compacto Deportivo',
    colorHex: 0x16325b, // azul oscuro metálico
    arch: {
      len: 4.25,
      wid: 1.78,
      bodyH: 0.64,
      cabLen: 2.15,
      cabH: 0.56,
      cabOffZ: -0.14,
      wheelR: 0.33
    }
  };

  const MAX_SMOKE = 26;

  function cellKey(cx, cz) {
    return cx + ',' + cz;
  }

  function clamp(v, mn, mx) {
    return v < mn ? mn : (v > mx ? mx : v);
  }

  function lerpAngle(a, b, t) {
    let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (diff < -Math.PI) diff += Math.PI * 2;
    return a + diff * t;
  }

  function closestPointOnSegment2D(px, pz, ax, az, bx, bz) {
    const abx = bx - ax;
    const abz = bz - az;
    const lenSq = abx * abx + abz * abz;
    if (lenSq < 1e-8) {
      return { x: ax, z: az, distSq: (px - ax) * (px - ax) + (pz - az) * (pz - az) };
    }
    let t = ((px - ax) * abx + (pz - az) * abz) / lenSq;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
    const cx = ax + abx * t;
    const cz = az + abz * t;
    const dx = px - cx;
    const dz = pz - cz;
    return { x: cx, z: cz, distSq: dx * dx + dz * dz };
  }

  function createLicensePlateTexture() {
    const c = document.createElement('canvas');
    c.width = 160;
    c.height = 40;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, 160, 40);
    // Franja azul europea
    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(0, 0, 22, 40);
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(11, 13, 5, 0, Math.PI * 2);
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('E', 11, 34);
    // Caracteres matrícula
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 20px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('2026 GWD', 92, 22);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, 158, 38);
    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  function createContactShadowTexture() {
    const c = document.createElement('canvas');
    c.width = 64; c.height = 64;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(32, 32, 8, 32, 32, 30);
    g.addColorStop(0, 'rgba(4, 8, 14, 0.65)');
    g.addColorStop(0.65, 'rgba(4, 8, 14, 0.30)');
    g.addColorStop(1, 'rgba(4, 8, 14, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c);
    return tex;
  }

  class VehicleController {
    constructor(scene, camera, domElement, callbacks) {
      this.scene = scene;
      this.camera = camera;
      this.domElement = domElement;
      this.callbacks = callbacks || {};

      this.active = false;          // true cuando el jugador está conduciendo
      this.spawned = false;         // true cuando el coche existe en escena (conduciendo o aparcado)
      this.pointerLocked = false;
      this.cameraMode = 'chase';    // 'chase' (3ª persona) | 'cockpit' (1ª persona interior)

      // Especificación del vehículo actual
      const defCat = (GW.Builders && GW.Builders.VehicleModels) ? GW.Builders.VehicleModels.getVehicleById('compacto') : null;
      this.spec = defCat ? {
        id: defCat.id,
        name: defCat.name,
        classLabel: defCat.classLabel,
        style: defCat.style,
        colorHex: defCat.defaultColor,
        arch: Object.assign({}, defCat.arch),
        physics: Object.assign({}, defCat.physics)
      } : {
        id: 'compacto',
        name: DEFAULT_VEHICLE_SPEC.name,
        classLabel: 'Compacto',
        style: 'hatchback',
        colorHex: DEFAULT_VEHICLE_SPEC.colorHex,
        arch: Object.assign({}, DEFAULT_VEHICLE_SPEC.arch),
        physics: { maxSpeed: 26.5, accel: 13.8, brake: 25.0, driftGrip: 2.1, grip: 8.8, steerRate: 7.5, boostSpeed: 35.5, boostAccel: 21.5, maxRpm: 6800, gears: [24, 48, 72, 98, 122, 160] }
      };

      // Cinemática y físicas (convención coche: frente local = +Z, yaw=0 mira hacia +Z)
      this.pos = new THREE.Vector3(0, 0, 0);
      this.vel = new THREE.Vector3(0, 0, 0);
      this.yaw = 0;
      this.pitch = 0;
      this.roll = 0;
      this.steerAngle = 0;       // rad (-0.58 .. +0.58)
      this.wheelSpin = 0;
      this.forwardSpeed = 0;     // m/s con signo (+ delante, - marcha atrás)
      this.lateralSpeed = 0;     // m/s (deslizamiento lateral en derrape)
      this.bodyPitchOffset = 0;  // cabeceo dinámico por aceleración/frenada
      this.bodyRollOffset = 0;   // balanceo dinámico en curvas
      this.drifting = false;
      this.braking = false;
      this.reversing = false;
      this.boosting = false;
      this.turbo = 1.0;          // 0..1
      this.turboExhausted = false;
      this.gearLabel = 'N';
      this.rpm = 850;
      this.headlightsOn = false;
      this.headlightsManual = null; // null = automático según hora, true/false = manual (tecla L)
      this.hornFlashTimer = 0;
      this.turnSignal = 0;
      this.blinkClock = 0;
      this.waitingSector = false;
      this.waitingSectorLabel = '';
      this.aquaplaning = false;
      this.surfaceKind = 'dry';
      this.surfaceLabel = 'Seco';

      // Cámara orbital auxiliar alrededor del coche
      this.camYawOffset = 0;
      this.camPitchOffset = 0.24;
      this.camIdleTimer = 0;
      this.camCurrentPos = new THREE.Vector3();
      this.camLookPos = new THREE.Vector3();
      this.currentFov = 68;

      // Entradas
      this.keys = new Set();
      this.touchDrive = { throttle: 0, brake: 0, steer: 0, handbrake: false, boost: false };
      this.isDragLooking = false;
      this.lastPointer = { x: 0, y: 0 };

      // Datos del mundo para colisiones, relieve y calle actual
      this.projection = null;
      this.elevationSampler = null;
      this.buildings = [];
      this.streets = [];
      this.wallGrid = new Map();
      this.streetGrid = new Map();
      this.propGrid = new Map();
      this.impactToastCooldown = 0;
      this.frontierClampFn = null;
      this.currentStreetName = '';
      this.streetCheckTimer = 0;

      // Modelo 3D + humo de derrape
      this.rootGroup = new THREE.Group();
      this.rootGroup.name = 'PlayerVehicle';
      this.rootGroup.visible = false;
      this.scene.add(this.rootGroup);

      this.smokeGroup = new THREE.Group();
      this.smokeGroup.name = 'VehicleSmokeGroup';
      this.scene.add(this.smokeGroup);
      this.smokeParticles = [];
      this.smokeCursor = 0;
      this.smokeEmitAccum = 0;

      this._buildVehicleMeshes();
      this._buildSmokePool();
      this._bindEvents();
    }

    _buildVehicleMeshes() {
      const plateTex = createLicensePlateTexture();
      const shadowTex = createContactShadowTexture();

      this.bodyMat = new THREE.MeshStandardMaterial({
        color: this.spec.colorHex,
        roughness: 0.26,
        metalness: 0.52
      });
      this.trimMat = new THREE.MeshStandardMaterial({
        color: 0x161b22,
        roughness: 0.72,
        metalness: 0.25
      });
      this.glassMat = new THREE.MeshStandardMaterial({
        color: 0x101c2a,
        roughness: 0.10,
        metalness: 0.65,
        transparent: true,
        opacity: 0.86
      });
      this.wheelMat = new THREE.MeshStandardMaterial({
        color: 0x171a20,
        roughness: 0.88,
        metalness: 0.08
      });
      this.rimMat = new THREE.MeshStandardMaterial({
        color: 0xcbd5e1,
        roughness: 0.30,
        metalness: 0.78
      });
      this.headlightMat = new THREE.MeshStandardMaterial({
        color: 0xfffbeb,
        emissive: new THREE.Color(0xfff4cc),
        emissiveIntensity: 0.4,
        roughness: 0.15
      });
      this.taillightMat = new THREE.MeshStandardMaterial({
        color: 0xb91c1c,
        emissive: new THREE.Color(0xff1e1e),
        emissiveIntensity: 0.35,
        roughness: 0.2
      });
      this.reverseLightMat = new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        emissive: new THREE.Color(0xffffff),
        emissiveIntensity: 0.0,
        roughness: 0.2
      });
      this.plateMat = new THREE.MeshStandardMaterial({
        map: plateTex,
        roughness: 0.55,
        metalness: 0.1
      });

      // Sombra de contacto
      const shGeo = new THREE.PlaneGeometry(1, 1);
      shGeo.rotateX(-Math.PI / 2);
      this.shadowMesh = new THREE.Mesh(
        shGeo,
        new THREE.MeshBasicMaterial({
          map: shadowTex,
          transparent: true,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -3
        })
      );
      this.rootGroup.add(this.shadowMesh);

      // Grupo suspendido (recibe pitch/roll dinámico de suspensión)
      this.chassisGroup = new THREE.Group();
      this.rootGroup.add(this.chassisGroup);

      // Carrocería principal + paragolpes + parrilla
      this.mainBodyMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), this.bodyMat);
      this.mainBodyMesh.castShadow = true;
      this.mainBodyMesh.receiveShadow = true;
      this.chassisGroup.add(this.mainBodyMesh);
      this.sculptExtrasGroup = new THREE.Group();
      this.chassisGroup.add(this.sculptExtrasGroup);

      this.lowerSkirtMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), this.trimMat);
      this.chassisGroup.add(this.lowerSkirtMesh);

      this.grilleMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), this.trimMat);
      this.chassisGroup.add(this.grilleMesh);

      // Cabina exterior (se oculta en cámara Cabina para que no tape la vista)
      this.cabinOuterGroup = new THREE.Group();
      this.cabinMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), this.glassMat);
      this.cabinMesh.castShadow = true;
      this.roofCapMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), this.bodyMat);
      this.roofCapMesh.castShadow = true;
      this.cabinOuterGroup.add(this.cabinMesh, this.roofCapMesh);
      this.chassisGroup.add(this.cabinOuterGroup);

      // Retrovisores
      this.mirrorL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.10, 0.12), this.bodyMat);
      this.mirrorR = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.10, 0.12), this.bodyMat);
      this.chassisGroup.add(this.mirrorL, this.mirrorR);

      // Matrículas delantera y trasera
      this.plateFront = new THREE.Mesh(new THREE.PlaneGeometry(0.50, 0.12), this.plateMat);
      this.plateRear = new THREE.Mesh(new THREE.PlaneGeometry(0.50, 0.12), this.plateMat);
      this.plateRear.rotation.y = Math.PI;
      this.chassisGroup.add(this.plateFront, this.plateRear);

      // Faros delanteros, traseros y marcha atrás
      const lampGeo = new THREE.BoxGeometry(0.34, 0.15, 0.08);
      this.hlLeft = new THREE.Mesh(lampGeo, this.headlightMat);
      this.hlRight = new THREE.Mesh(lampGeo, this.headlightMat);
      this.tlLeft = new THREE.Mesh(lampGeo, this.taillightMat);
      this.tlRight = new THREE.Mesh(lampGeo, this.taillightMat);
      const revGeo = new THREE.BoxGeometry(0.14, 0.10, 0.08);
      this.revLeft = new THREE.Mesh(revGeo, this.reverseLightMat);
      this.revRight = new THREE.Mesh(revGeo, this.reverseLightMat);

      this.brakeCenterMat = new THREE.MeshBasicMaterial({ color: 0xff1e1e });
      this.brakeCenterMesh = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.07, 0.06), this.brakeCenterMat);
      this.brakeCenterMesh.visible = false;

      const blinkGeo = new THREE.BoxGeometry(0.14, 0.13, 0.09);
      this.blinkerLMat = new THREE.MeshBasicMaterial({ color: 0xffaa00 });
      this.blinkerRMat = new THREE.MeshBasicMaterial({ color: 0xffaa00 });
      this.blinkerFL = new THREE.Mesh(blinkGeo, this.blinkerLMat);
      this.blinkerRL = new THREE.Mesh(blinkGeo, this.blinkerLMat);
      this.blinkerFR = new THREE.Mesh(blinkGeo, this.blinkerRMat);
      this.blinkerRR = new THREE.Mesh(blinkGeo, this.blinkerRMat);
      this.blinkerFL.visible = this.blinkerRL.visible = false;
      this.blinkerFR.visible = this.blinkerRR.visible = false;

      this.chassisGroup.add(
        this.hlLeft, this.hlRight, this.tlLeft, this.tlRight, this.revLeft, this.revRight,
        this.brakeCenterMesh, this.blinkerFL, this.blinkerRL, this.blinkerFR, this.blinkerRR
      );

      // Luz real delantera (SpotLight) para iluminar la calzada de noche
      this.headSpotLight = new THREE.SpotLight(0xfff6dc, 0, 58, Math.PI * 0.28, 0.45, 1.3);
      this.headSpotLight.castShadow = false;
      this.headSpotTarget = new THREE.Object3D();
      this.chassisGroup.add(this.headSpotLight);
      this.chassisGroup.add(this.headSpotTarget);
      this.headSpotLight.target = this.headSpotTarget;

      // Cabina interior (visible en modo cámara 1ª Persona "Cabina")
      this.cockpitGroup = new THREE.Group();
      this.cockpitGroup.visible = false;
      const dashMat = new THREE.MeshStandardMaterial({ color: 0x161b22, roughness: 0.78, metalness: 0.15 });
      const dashMesh = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.28, 0.52), dashMat);
      dashMesh.position.set(0, 0.78, 0.65);
      const pillarGeo = new THREE.BoxGeometry(0.06, 0.62, 0.06);
      const pillarL = new THREE.Mesh(pillarGeo, dashMat);
      pillarL.position.set(0.68, 1.12, 0.66);
      pillarL.rotation.x = -0.52;
      const pillarR = new THREE.Mesh(pillarGeo, dashMat);
      pillarR.position.set(-0.68, 1.12, 0.66);
      pillarR.rotation.x = -0.52;

      // Volante 3D giratorio (lado izquierdo del conductor en España: +X mirando hacia +Z!)
      this.steeringWheelPivot = new THREE.Group();
      this.steeringWheelPivot.position.set(0.36, 0.88, 0.40);
      this.steeringWheelPivot.rotation.x = -0.34;
      const wheelRim = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.022, 8, 22), dashMat);
      const spokeH = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.032, 0.024), this.rimMat);
      const spokeV = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.14, 0.024), this.rimMat);
      spokeV.position.set(0, -0.07, 0);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.03, 12), dashMat);
      hub.rotation.x = Math.PI / 2;
      this.steeringWheelPivot.add(wheelRim, spokeH, spokeV, hub);

      this.cockpitGroup.add(dashMesh, pillarL, pillarR, this.steeringWheelPivot);
      this.chassisGroup.add(this.cockpitGroup);

      // 4 Ruedas con pivote de dirección (las delanteras giran en Y, todas rotan en X)
      this.wheelPivots = [];
      this.wheelSpinMeshes = [];
      const tireGeo = new THREE.CylinderGeometry(1, 1, 0.26, 14);
      tireGeo.rotateZ(Math.PI / 2);
      const hubGeo = new THREE.CylinderGeometry(0.56, 0.56, 0.275, 10);
      hubGeo.rotateZ(Math.PI / 2);

      for (let i = 0; i < 4; i++) {
        const pivot = new THREE.Group();
        const spinGroup = new THREE.Group();
        const tire = new THREE.Mesh(tireGeo, this.wheelMat);
        tire.castShadow = true;
        const rim = new THREE.Mesh(hubGeo, this.rimMat);
        // Barra transversal en la llanta para que se perciba claramente el giro de la rueda
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.285, 0.95, 0.14), this.rimMat);
        spinGroup.add(tire, rim, bar);
        pivot.add(spinGroup);
        this.rootGroup.add(pivot);
        this.wheelPivots.push(pivot);
        this.wheelSpinMeshes.push(spinGroup);
      }

      this._applySpecToMeshes();
    }

    _buildSmokePool() {
      const geo = new THREE.IcosahedronGeometry(0.28, 1);
      for (let i = 0; i < MAX_SMOKE; i++) {
        const mat = new THREE.MeshBasicMaterial({
          color: 0xdbe4ee,
          transparent: true,
          opacity: 0,
          depthWrite: false
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.visible = false;
        this.smokeGroup.add(mesh);
        this.smokeParticles.push({
          mesh: mesh,
          mat: mat,
          life: 0,
          maxLife: 0.7,
          baseOpacity: 0.38,
          vx: 0, vy: 0, vz: 0
        });
      }
    }

    _emitSmoke(wx, wy, wz, colorHex, baseOpacity) {
      const p = this.smokeParticles[this.smokeCursor];
      this.smokeCursor = (this.smokeCursor + 1) % MAX_SMOKE;
      p.life = p.maxLife = 0.48 + Math.random() * 0.35;
      p.baseOpacity = baseOpacity != null ? baseOpacity : 0.38;
      p.mat.color.setHex(colorHex != null ? colorHex : 0xdbe4ee);
      p.vx = (Math.random() - 0.5) * 1.2;
      p.vy = 0.68 + Math.random() * 0.65;
      p.vz = (Math.random() - 0.5) * 1.2;
      p.mesh.position.set(wx, wy, wz);
      p.mesh.scale.setScalar(0.72);
      p.mat.opacity = p.baseOpacity;
      p.mesh.visible = true;
    }

    _updateSmoke(dt) {
      for (let i = 0; i < MAX_SMOKE; i++) {
        const p = this.smokeParticles[i];
        if (p.life <= 0) continue;
        p.life -= dt;
        if (p.life <= 0) {
          p.mesh.visible = false;
          continue;
        }
        const frac = p.life / p.maxLife;
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y += p.vy * dt;
        p.mesh.position.z += p.vz * dt;
        const sc = 0.8 + (1 - frac) * 2.2;
        p.mesh.scale.setScalar(sc);
        p.mat.opacity = frac * (p.baseOpacity || 0.38);
      }
    }

    _applySpecToMeshes() {
      const a = this.spec.arch;
      const clearance = a.wheelR * 0.88;
      this.bodyMat.color.setHex(this.spec.colorHex);

      // Sombra
      this.shadowMesh.scale.set(a.wid * 1.24, 1, a.len * 1.16);
      this.shadowMesh.position.y = 0.04;

      // Limpiar extras esculpidos anteriores
      if (this.sculptExtrasGroup) {
        while (this.sculptExtrasGroup.children.length > 0) {
          const ch = this.sculptExtrasGroup.children[0];
          this.sculptExtrasGroup.remove(ch);
          if (ch.geometry) ch.geometry.dispose();
        }
      }

      const vm = (GW.Builders && GW.Builders.VehicleModels) ? GW.Builders.VehicleModels : null;
      const cabBottom = clearance + a.bodyH - 0.03;
      if (vm && vm.buildVehicleBodyGeometries) {
        const built = vm.buildVehicleBodyGeometries(this.spec);
        if (this.mainBodyMesh.geometry) this.mainBodyMesh.geometry.dispose();
        this.mainBodyMesh.geometry = built.bodyGeo;
        this.mainBodyMesh.scale.set(1, 1, 1);
        this.mainBodyMesh.position.set(0, clearance, 0);

        if (built.glassGeo) {
          if (this.cabinMesh.geometry) this.cabinMesh.geometry.dispose();
          this.cabinMesh.geometry = built.glassGeo;
          this.cabinMesh.scale.set(1, 1, 1);
          this.cabinMesh.position.set(0, clearance, 0);
          this.roofCapMesh.visible = false;
        } else {
          this.cabinMesh.scale.set(a.wid * 0.85, a.cabH, a.cabLen);
          this.cabinMesh.position.set(0, cabBottom + a.cabH * 0.5, a.cabOffZ);
          this.roofCapMesh.visible = true;
          this.roofCapMesh.scale.set(a.wid * 0.82, 0.07, a.cabLen * 0.78);
          this.roofCapMesh.position.set(0, cabBottom + a.cabH + 0.015, a.cabOffZ - 0.04);
        }

        const matMap = { body: this.bodyMat, trim: this.trimMat, rim: this.rimMat, glass: this.glassMat };
        const exList = built.extras || [];
        for (let i = 0; i < exList.length; i++) {
          const ex = exList[i];
          const mat = matMap[ex.mat] || this.trimMat;
          let g;
          if (ex.type === 'cyl') {
            g = new THREE.CylinderGeometry(ex.r, ex.r, ex.l, 10);
            g.rotateX(Math.PI / 2);
          } else {
            g = new THREE.BoxGeometry(ex.w, ex.h, ex.d);
          }
          const m = new THREE.Mesh(g, mat);
          m.position.set(ex.x, clearance + ex.y, ex.z);
          m.castShadow = true;
          this.sculptExtrasGroup.add(m);
        }
      } else {
        this.mainBodyMesh.scale.set(a.wid, a.bodyH, a.len);
        this.mainBodyMesh.position.set(0, clearance + a.bodyH * 0.5, 0);
        this.cabinMesh.scale.set(a.wid * 0.85, a.cabH, a.cabLen);
        this.cabinMesh.position.set(0, cabBottom + a.cabH * 0.5, a.cabOffZ);
        this.roofCapMesh.visible = true;
        this.roofCapMesh.scale.set(a.wid * 0.82, 0.07, a.cabLen * 0.78);
        this.roofCapMesh.position.set(0, cabBottom + a.cabH + 0.015, a.cabOffZ - 0.04);
      }

      // Faldón inferior oscuro
      this.lowerSkirtMesh.scale.set(a.wid * 0.99, a.bodyH * 0.18, a.len * 0.94);
      this.lowerSkirtMesh.position.set(0, clearance + a.bodyH * 0.09, 0);

      // Parrilla delantera
      this.grilleMesh.scale.set(a.wid * 0.54, a.bodyH * 0.34, 0.08);
      this.grilleMesh.position.set(0, clearance + a.bodyH * 0.42, a.len * 0.50);

      // Retrovisores
      const mirY = cabBottom + a.cabH * 0.22;
      const mirZ = a.cabOffZ + a.cabLen * 0.34;
      this.mirrorL.position.set(a.wid * 0.50, mirY, mirZ);
      this.mirrorR.position.set(-a.wid * 0.50, mirY, mirZ);

      // Matrículas
      this.plateFront.position.set(0, clearance + a.bodyH * 0.24, a.len * 0.508);
      this.plateRear.position.set(0, clearance + a.bodyH * 0.34, -a.len * 0.508);

      // Luces
      const lx = a.wid * 0.34;
      const ly = clearance + a.bodyH * 0.62;
      this.hlLeft.position.set(lx, ly, a.len * 0.502);
      this.hlRight.position.set(-lx, ly, a.len * 0.502);
      this.tlLeft.position.set(lx, ly, -a.len * 0.502);
      this.tlRight.position.set(-lx, ly, -a.len * 0.502);
      this.revLeft.position.set(lx * 0.52, ly - 0.02, -a.len * 0.503);
      this.revRight.position.set(-lx * 0.52, ly - 0.02, -a.len * 0.503);
      this.brakeCenterMesh.position.set(0, cabBottom + a.cabH - 0.09, a.cabOffZ - a.cabLen * 0.506);
      const bx = a.wid * 0.46;
      this.blinkerFL.position.set(bx, ly, a.len * 0.504);
      this.blinkerFR.position.set(-bx, ly, a.len * 0.504);
      this.blinkerRL.position.set(bx, ly, -a.len * 0.504);
      this.blinkerRR.position.set(-bx, ly, -a.len * 0.504);

      // SpotLight de faros delanteros
      this.headSpotLight.position.set(0, ly + 0.1, a.len * 0.52);
      this.headSpotTarget.position.set(0, 0.15, a.len * 0.52 + 18.0);

      // 4 ruedas: 0=FL(+x,+z), 1=FR(-x,+z), 2=RL(+x,-z), 3=RR(-x,-z)
      const wx = a.wid * 0.49;
      const wzF = a.len * 0.31;
      const wzR = -a.len * 0.31;
      const wheelPos = [
        [ wx, a.wheelR, wzF],
        [-wx, a.wheelR, wzF],
        [ wx, a.wheelR, wzR],
        [-wx, a.wheelR, wzR]
      ];
      for (let i = 0; i < 4; i++) {
        this.wheelPivots[i].position.set(wheelPos[i][0], wheelPos[i][1], wheelPos[i][2]);
        this.wheelSpinMeshes[i].scale.set(1, a.wheelR, a.wheelR);
      }
    }

    _bindEvents() {
      const self = this;

      this._onPointerLockChange = function () {
        self.pointerLocked = document.pointerLockElement === self.domElement;
        if (self.active && self.callbacks.onPointerLockChange) {
          self.callbacks.onPointerLockChange(self.pointerLocked);
        }
      };

      this._onMouseMove = function (e) {
        if (!self.active) return;
        let dx = 0, dy = 0;
        if (self.pointerLocked) {
          dx = clamp(e.movementX || 0, -100, 100);
          dy = clamp(e.movementY || 0, -100, 100);
        } else if (self.isDragLooking) {
          dx = e.clientX - self.lastPointer.x;
          dy = e.clientY - self.lastPointer.y;
          self.lastPointer.x = e.clientX;
          self.lastPointer.y = e.clientY;
        } else {
          return;
        }
        const sens = self.pointerLocked ? 0.0024 : 0.0036;
        self.camYawOffset -= dx * sens;
        if (self.cameraMode === 'cockpit') {
          self.camYawOffset = clamp(self.camYawOffset, -1.15, 1.15);
          self.camPitchOffset = clamp(self.camPitchOffset - dy * sens, -0.32, 0.38);
        } else {
          self.camPitchOffset = clamp(self.camPitchOffset + dy * sens, 0.05, 0.85);
        }
        self.camIdleTimer = 0;
      };

      this._onPointerDown = function (e) {
        if (!self.active || e.button !== 0) return;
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
        if (!self.active) return;
        const tag = e.target && e.target.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

        self.keys.add(e.code);

        if (e.code === 'Space') {
          e.preventDefault();
        } else if (e.code === 'KeyG') {
          if (self.callbacks.onRequestExitVehicle) {
            self.callbacks.onRequestExitVehicle(self.getExitSpot());
          }
        } else if (e.code === 'KeyV') {
          self.toggleCameraMode();
        } else if (e.code === 'KeyL') {
          self.toggleHeadlights();
        } else if (e.code === 'KeyH') {
          self.triggerHorn();
        } else if (e.code === 'KeyQ') {
          self.turnSignal = self.turnSignal === -1 ? 0 : -1;
          if (self.callbacks.onToast) self.callbacks.onToast(self.turnSignal ? 'Intermitente izquierdo ON (Q)' : 'Intermitente OFF', 1000);
        } else if (e.code === 'KeyE') {
          self.turnSignal = self.turnSignal === 1 ? 0 : 1;
          if (self.callbacks.onToast) self.callbacks.onToast(self.turnSignal ? 'Intermitente derecho ON (E)' : 'Intermitente OFF', 1000);
        } else if (e.code === 'KeyB') {
          self.turnSignal = self.turnSignal === 2 ? 0 : 2;
          if (self.callbacks.onToast) self.callbacks.onToast(self.turnSignal === 2 ? 'Luces de emergencia ON (B)' : 'Emergencia OFF', 1100);
        } else if (e.code === 'Tab') {
          e.preventDefault();
          if (self.callbacks.onTogglePanels) self.callbacks.onTogglePanels();
        } else if (e.code === 'KeyP') {
          if (self.callbacks.onCapturePose) self.callbacks.onCapturePose(self.getPoseInfo());
        } else if (e.code === 'KeyC') {
          if (self.callbacks.onToggleGarage) self.callbacks.onToggleGarage();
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
      if (!this.active) return;
      try {
        if (this.domElement.requestPointerLock) {
          const p = this.domElement.requestPointerLock();
          if (p && typeof p.catch === 'function') p.catch(function () {});
        }
      } catch (e) { /* fallback drag */ }
    }

    exitPointerLock() {
      try {
        if (document.pointerLockElement && document.exitPointerLock) {
          document.exitPointerLock();
        }
      } catch (e) { /* noop */ }
    }

    clearWorldData() {
      this.projection = null;
      this.elevationSampler = null;
      this.buildings = [];
      this.streets = [];
      this.wallGrid.clear();
      this.streetGrid.clear();
      this.propGrid.clear();
      this.currentStreetName = '';
      this.waitingSector = false;
      this.waitingSectorLabel = '';
      for (let i = 0; i < this.smokeParticles.length; i++) {
        this.smokeParticles[i].life = 0;
        this.smokeParticles[i].mesh.visible = false;
      }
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

      for (let b = 0; b < this.buildings.length; b++) {
        const ring = this.buildings[b].outerRing;
        if (!ring || ring.length < 3) continue;
        for (let i = 0; i < ring.length; i++) {
          const p0 = ring[i];
          const p1 = ring[(i + 1) % ring.length];
          const dx = p1.x - p0.x;
          const dz = p1.z - p0.z;
          if (dx * dx + dz * dz < 0.04) continue;
          this._insertSegment(this.wallGrid, { ax: p0.x, az: p0.z, bx: p1.x, bz: p1.z }, 1.6);
        }
      }

      for (let s = 0; s < this.streets.length; s++) {
        const st = this.streets[s];
        const pts = st.points;
        if (!pts || pts.length < 2) continue;
        for (let i = 0; i < pts.length - 1; i++) {
          this._insertSegment(this.streetGrid, {
            ax: pts[i].x, az: pts[i].z,
            bx: pts[i + 1].x, bz: pts[i + 1].z,
            name: st.name || ''
          }, 14.0);
        }
      }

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

      // Si el coche está aparcado y cambia el relieve, ajustar altura
      if (this.spawned && !this.active && this.elevationSampler) {
        this._alignToTerrain(1.0);
      }
    }

    _insertSegment(grid, seg, pad) {
      const minCx = Math.floor((Math.min(seg.ax, seg.bx) - pad) / CELL_SIZE);
      const maxCx = Math.floor((Math.max(seg.ax, seg.bx) + pad) / CELL_SIZE);
      const minCz = Math.floor((Math.min(seg.az, seg.bz) - pad) / CELL_SIZE);
      const maxCz = Math.floor((Math.max(seg.az, seg.bz) + pad) / CELL_SIZE);
      for (let cx = minCx; cx <= maxCx; cx++) {
        for (let cz = minCz; cz <= maxCz; cz++) {
          const k = cellKey(cx, cz);
          let arr = grid.get(k);
          if (!arr) { arr = []; grid.set(k, arr); }
          arr.push(seg);
        }
      }
    }

    isInsideAnyBuilding(x, z) {
      for (let i = 0; i < this.buildings.length; i++) {
        const b = this.buildings[i];
        const dx = x - b.centroid.x;
        const dz = z - b.centroid.z;
        if (dx * dx + dz * dz > 6400) continue;
        if (GW.Geo.pointInPolygonXZ(x, z, b.outerRing)) return true;
      }
      return false;
    }

    findBestRoadSpawn(prefX, prefZ) {
      let best = null;
      let bestDistSq = Infinity;

      for (let s = 0; s < this.streets.length; s++) {
        const st = this.streets[s];
        const pts = st.points;
        if (!pts || pts.length < 2) continue;
        const drivableBonus = st.width >= 4.0 ? 0.55 : 1.4;
        for (let i = 0; i < pts.length - 1; i++) {
          const a = pts[i];
          const b = pts[i + 1];
          const cp = closestPointOnSegment2D(prefX, prefZ, a.x, a.z, b.x, b.z);
          const score = cp.distSq * drivableBonus;
          if (score >= bestDistSq) continue;
          if (this.isInsideAnyBuilding(cp.x, cp.z)) continue;
          bestDistSq = score;
          // Convención coche: frente local = +Z => yaw = atan2(dirX, dirZ)
          best = {
            x: cp.x,
            z: cp.z,
            yaw: Math.atan2(b.x - a.x, b.z - a.z),
            streetName: st.name || ''
          };
        }
      }

      if (best) return best;
      return { x: prefX, z: prefZ, yaw: 0, streetName: '' };
    }

    /**
     * Sube al jugador a un vehículo (ya sea uno capturado del tráfico, su coche aparcado o uno nuevo invocado).
     */
    selectVehicleClass(vehicleId, colorHex) {
      const vm = GW.Builders && GW.Builders.VehicleModels;
      if (!vm) return false;
      const cat = vm.getVehicleById(vehicleId);
      if (!cat) return false;
      this.spec.id = cat.id;
      this.spec.name = cat.name;
      this.spec.classLabel = cat.classLabel;
      this.spec.style = cat.style;
      this.spec.arch = Object.assign({}, cat.arch);
      this.spec.physics = Object.assign({}, cat.physics);
      this.spec.colorHex = (colorHex != null) ? colorHex : cat.defaultColor;
      this._applySpecToMeshes();
      if (this.spawned) this._alignToTerrain(1.0);
      if (this.callbacks.onToast) {
        this.callbacks.onToast('Vehículo cambiado: ' + cat.name + ' (' + cat.classLabel + ')', 1600);
      }
      return true;
    }

    setVehicleColor(colorHex) {
      if (colorHex == null) return;
      this.spec.colorHex = colorHex;
      if (this.bodyMat) this.bodyMat.color.setHex(colorHex);
    }

    enterVehicle(config) {
      const cfg = config || {};
      if (cfg.arch) {
        this.spec.arch = Object.assign({}, DEFAULT_VEHICLE_SPEC.arch, cfg.arch);
      } else if (!this.spawned || cfg.resetToDefault) {
        this.spec.arch = Object.assign({}, DEFAULT_VEHICLE_SPEC.arch);
      }
      if (cfg.colorHex != null) {
        this.spec.colorHex = cfg.colorHex;
      } else if (!this.spawned || cfg.resetToDefault) {
        this.spec.colorHex = DEFAULT_VEHICLE_SPEC.colorHex;
      }
      if (cfg.name) this.spec.name = cfg.name;
      this._applySpecToMeshes();

      if (Number.isFinite(cfg.x) && Number.isFinite(cfg.z)) {
        this.pos.x = cfg.x;
        this.pos.z = cfg.z;
        if (Number.isFinite(cfg.yaw)) this.yaw = cfg.yaw;
      } else if (!this.spawned) {
        const road = this.findBestRoadSpawn(cfg.nearX || 0, cfg.nearZ || 0);
        this.pos.x = road.x;
        this.pos.z = road.z;
        this.yaw = road.yaw;
        if (road.streetName) this.currentStreetName = road.streetName;
      }

      this.forwardSpeed = Number.isFinite(cfg.initialSpeed) ? cfg.initialSpeed : 0;
      this.lateralSpeed = 0;
      this.vel.set(Math.sin(this.yaw) * this.forwardSpeed, 0, Math.cos(this.yaw) * this.forwardSpeed);
      this.steerAngle = 0;
      this.bodyPitchOffset = 0;
      this.bodyRollOffset = 0;
      this.keys.clear();

      this.spawned = true;
      this.active = true;
      this.rootGroup.visible = true;
      this.camYawOffset = 0;
      this.camPitchOffset = this.cameraMode === 'cockpit' ? -0.04 : 0.24;

      this._alignToTerrain(1.0);
      this._applyCameraModeVisibility();

      // Inicializar posición de cámara sin salto brusco
      const backX = -Math.sin(this.yaw);
      const backZ = -Math.cos(this.yaw);
      this.camCurrentPos.set(this.pos.x + backX * 7.8, this.pos.y + 3.2, this.pos.z + backZ * 7.8);
      this.camLookPos.set(this.pos.x, this.pos.y + 1.3, this.pos.z);

      this.camera.near = 0.12;
      this.camera.fov = this.currentFov = 68;
      this.camera.updateProjectionMatrix();
    }

    /**
     * Baja del coche dejándolo aparcado en el mundo (o lo oculta si se vuelve a modo Órbita y se desea limpiar).
     */
    exitVehicle(hideCar) {
      this.active = false;
      this.keys.clear();
      this.isDragLooking = false;
      this.forwardSpeed = 0;
      this.lateralSpeed = 0;
      this.vel.set(0, 0, 0);
      this.braking = false;
      this.reversing = false;
      this.drifting = false;
      this.boosting = false;
      this.aquaplaning = false;
      this.surfaceKind = 'dry';
      this.surfaceLabel = 'Seco';
      this.bodyPitchOffset = 0;
      this.bodyRollOffset = 0;
      this.exitPointerLock();

      // Al bajar, siempre mostrar la cabina exterior completa
      this.cabinOuterGroup.visible = true;
      this.cockpitGroup.visible = false;
      this.headSpotLight.intensity = 0;
      this._updateLightsVisuals(0);

      if (hideCar) {
        this.spawned = false;
        this.rootGroup.visible = false;
      } else {
        this._syncMeshTransforms();
      }

      this.camera.rotation.z = 0;
    }

    getExitSpot() {
      // Intentar salir por el lado del conductor (+X local cuando frente es +Z => rightX = cos(yaw), rightZ = -sin(yaw))
      const leftDoorX = Math.cos(this.yaw);
      const leftDoorZ = -Math.sin(this.yaw);
      const offset = this.spec.arch.wid * 0.5 + 1.15;

      const c1x = this.pos.x + leftDoorX * offset;
      const c1z = this.pos.z + leftDoorZ * offset;
      if (!this.isInsideAnyBuilding(c1x, c1z)) {
        return { x: c1x, z: c1z, yaw: Math.atan2(-Math.sin(this.yaw), -Math.cos(this.yaw)) };
      }

      const c2x = this.pos.x - leftDoorX * offset;
      const c2z = this.pos.z - leftDoorZ * offset;
      if (!this.isInsideAnyBuilding(c2x, c2z)) {
        return { x: c2x, z: c2z, yaw: Math.atan2(-Math.sin(this.yaw), -Math.cos(this.yaw)) };
      }

      const backX = this.pos.x - Math.sin(this.yaw) * (this.spec.arch.len * 0.5 + 1.2);
      const backZ = this.pos.z - Math.cos(this.yaw) * (this.spec.arch.len * 0.5 + 1.2);
      return { x: backX, z: backZ, yaw: Math.atan2(-Math.sin(this.yaw), -Math.cos(this.yaw)) };
    }

    toggleCameraMode() {
      this.cameraMode = this.cameraMode === 'chase' ? 'cockpit' : 'chase';
      this.camYawOffset = 0;
      this.camPitchOffset = this.cameraMode === 'cockpit' ? -0.04 : 0.24;
      this._applyCameraModeVisibility();
      if (this.callbacks.onToast) {
        this.callbacks.onToast(this.cameraMode === 'cockpit' ? 'Cámara: Cabina 1ª Persona (V)' : 'Cámara: 3ª Persona (V)');
      }
    }

    _applyCameraModeVisibility() {
      const isCockpit = this.active && this.cameraMode === 'cockpit';
      this.cabinOuterGroup.visible = !isCockpit;
      this.cockpitGroup.visible = isCockpit;
    }

    toggleHeadlights() {
      this.headlightsOn = !this.headlightsOn;
      this.headlightsManual = this.headlightsOn;
      if (this.callbacks.onToast) {
        this.callbacks.onToast(this.headlightsOn ? 'Luces del vehículo: ENCENDIDAS (L)' : 'Luces del vehículo: APAGADAS (L)');
      }
    }

    setNightIntensity(nightAmt) {
      this._nightAmt = Math.max(0, Math.min(1, nightAmt));
      if (this.headlightsManual === null) {
        this.headlightsOn = this._nightAmt > 0.35;
      }
    }

    triggerHorn() {
      this.hornFlashTimer = 0.28;
      if (this.callbacks.onHorn) {
        this.callbacks.onHorn(this.pos.x, this.pos.z);
      }
      if (this.callbacks.onToast) {
        this.callbacks.onToast('¡Pi-pii! (Claxon)', 1100);
      }
    }

    setOrbitHidden(hidden) {
      if (!this.spawned) return;
      this.rootGroup.visible = !hidden;
      if (hidden) {
        this.smokeGroup.visible = false;
      } else {
        this.smokeGroup.visible = true;
      }
    }

    isPlayerNearParkedCar(px, pz, maxDist) {
      if (!this.spawned || this.active) return false;
      const dx = this.pos.x - px;
      const dz = this.pos.z - pz;
      const rad = maxDist || 5.2;
      return (dx * dx + dz * dz) <= rad * rad;
    }

    getParkedCarInfo() {
      if (!this.spawned || this.active) return null;
      return {
        x: this.pos.x,
        z: this.pos.z,
        yaw: this.yaw,
        name: this.spec.name,
        len: this.spec.arch.len,
        wid: this.spec.arch.wid,
        radius: Math.max(this.spec.arch.wid, this.spec.arch.len) * 0.45
      };
    }

    _resolveBuildingCollisions(prevX, prevZ, nextX, nextZ) {
      const a = this.spec.arch;
      const hullR = a.wid * 0.50;
      const halfSpan = a.len * 0.30;
      const fwdX = Math.sin(this.yaw);
      const fwdZ = Math.cos(this.yaw);

      let cx = nextX;
      let cz = nextZ;
      let impacted = false;

      // Resolver con 2 círculos (eje delantero y eje trasero) en 2 iteraciones
      for (let iter = 0; iter < 2; iter++) {
        const offsets = [halfSpan, -halfSpan];
        for (let k = 0; k < 2; k++) {
          const sx = cx + fwdX * offsets[k];
          const sz = cz + fwdZ * offsets[k];
          const cellX = Math.floor(sx / CELL_SIZE);
          const cellZ = Math.floor(sz / CELL_SIZE);

          for (let dxC = -1; dxC <= 1; dxC++) {
            for (let dzC = -1; dzC <= 1; dzC++) {
              const bucket = this.wallGrid.get(cellKey(cellX + dxC, cellZ + dzC));
              if (!bucket) continue;
              for (let i = 0; i < bucket.length; i++) {
                const seg = bucket[i];
                const cp = closestPointOnSegment2D(sx, sz, seg.ax, seg.az, seg.bx, seg.bz);
                if (cp.distSq < hullR * hullR && cp.distSq > 1e-8) {
                  const dist = Math.sqrt(cp.distSq);
                  const push = hullR - dist;
                  const nx = (sx - cp.x) / dist;
                  const nz = (sz - cp.z) / dist;
                  cx += nx * push;
                  cz += nz * push;

                  // Amortiguar componente de velocidad hacia la pared
                  const vn = this.vel.x * nx + this.vel.z * nz;
                  if (vn < 0) {
                    if (-vn > 2.4 && this.callbacks.onImpact) this.callbacks.onImpact(-vn, 'wall');
                    this.vel.x -= vn * nx * 1.25;
                    this.vel.z -= vn * nz * 1.25;
                    this.vel.x *= 0.86;
                    this.vel.z *= 0.86;
                    impacted = true;
                  }
                }
              }
            }
          }
        }
      }

      if (impacted) {
        // Recalcular velocidades locales tras el impacto
        this.forwardSpeed = this.vel.x * fwdX + this.vel.z * fwdZ;
        this.lateralSpeed = this.vel.x * (-fwdZ) + this.vel.z * fwdX;
      }

      return { x: cx, z: cz };
    }

    _resolvePropCollisions(cx, cz, dt) {
      const a = this.spec.arch;
      const hullR = a.wid * 0.48;
      const halfSpan = a.len * 0.31;
      const fwdX = Math.sin(this.yaw);
      const fwdZ = Math.cos(this.yaw);

      let px = cx;
      let pz = cz;
      let impacted = false;
      let hardHitSpeed = 0;
      let bushHit = false;

      const offsets = [halfSpan, -halfSpan];
      for (let k = 0; k < 2; k++) {
        const sx = px + fwdX * offsets[k];
        const sz = pz + fwdZ * offsets[k];
        const cellX = Math.floor(sx / CELL_SIZE);
        const cellZ = Math.floor(sz / CELL_SIZE);

        for (let dxC = -1; dxC <= 1; dxC++) {
          for (let dzC = -1; dzC <= 1; dzC++) {
            const bucket = this.propGrid.get(cellKey(cellX + dxC, cellZ + dzC));
            if (!bucket) continue;
            for (let i = 0; i < bucket.length; i++) {
              const pr = bucket[i];
              const minR = hullR + pr.radius;
              const dx = sx - pr.x;
              const dz = sz - pr.z;
              const dSq = dx * dx + dz * dz;
              if (dSq >= minR * minR || dSq < 1e-8) continue;

              const dist = Math.sqrt(dSq);
              const nx = dx / dist;
              const nz = dz / dist;

              if (pr.kind === 'bush') {
                // Arbusto/matorral: resistencia blanda que frena progresivamente el coche
                bushHit = true;
              } else {
                // Tronco de árbol, roca o farola: choque sólido con rebote y cabeceo de suspensión
                const push = minR - dist;
                px += nx * push;
                pz += nz * push;

                const vn = this.vel.x * nx + this.vel.z * nz;
                if (vn < 0) {
                  const hitSpd = -vn;
                  if (hitSpd > hardHitSpeed) hardHitSpeed = hitSpd;
                  this.vel.x -= vn * nx * 1.28;
                  this.vel.z -= vn * nz * 1.28;
                  this.vel.x *= 0.80;
                  this.vel.z *= 0.80;
                  impacted = true;
                }
              }
            }
          }
        }
      }

      if (bushHit && Math.abs(this.forwardSpeed) > 1.2) {
        const drag = Math.max(0.55, 1.0 - 2.6 * (dt || 0.016));
        this.vel.x *= drag;
        this.vel.z *= drag;
        this.forwardSpeed = this.vel.x * fwdX + this.vel.z * fwdZ;
        this.lateralSpeed = this.vel.x * (-fwdZ) + this.vel.z * fwdX;
      }

      if (impacted) {
        this.forwardSpeed = this.vel.x * fwdX + this.vel.z * fwdZ;
        this.lateralSpeed = this.vel.x * (-fwdZ) + this.vel.z * fwdX;
        if (hardHitSpeed > 2.2 && this.callbacks.onImpact) {
          this.callbacks.onImpact(hardHitSpeed, 'prop');
        }
        if (hardHitSpeed > 4.0) {
          this.bodyPitchOffset = clamp(this.bodyPitchOffset + 0.045, -0.08, 0.08);
          if (hardHitSpeed > 8.5 && this.impactToastCooldown <= 0 && this.callbacks.onToast) {
            this.impactToastCooldown = 2.0;
            this.callbacks.onToast('Impacto contra obstáculo (' + Math.round(hardHitSpeed * 3.6) + ' km/h)', 1300);
          }
        }
      }

      return { x: px, z: pz };
    }

    _resolveTrafficBumps(trafficEntities) {
      if (!trafficEntities) return;

      const a = this.spec.arch;
      const myR = a.wid * 0.49;
      const mySpan = a.len * 0.31;
      const fwdX = Math.sin(this.yaw);
      const fwdZ = Math.cos(this.yaw);
      let myImpacted = false;

      // 1. Colisión 2x2 orientada contra otros vehículos del tráfico IA
      const vehs = trafficEntities.vehicles;
      const vCount = trafficEntities.vehicleCount || 0;
      if (vehs && vCount > 0) {
        for (let i = 0; i < vCount; i++) {
          const o = vehs[i];
          const dxCenter = this.pos.x - o.x;
          const dzCenter = this.pos.z - o.z;
          if (dxCenter * dxCenter + dzCenter * dzCenter > 36.0) continue;

          const oFwdX = Math.sin(o.yaw);
          const oFwdZ = Math.cos(o.yaw);
          const oSpan = (o.arch ? o.arch.len : 4.2) * 0.31;
          const oR = (o.arch ? o.arch.wid : 1.75) * 0.49;
          const minD = myR + oR;
          const minDSq = minD * minD;

          for (let m = 0; m < 2; m++) {
            const mOff = m === 0 ? mySpan : -mySpan;
            const mx = this.pos.x + fwdX * mOff;
            const mz = this.pos.z + fwdZ * mOff;

            for (let n = 0; n < 2; n++) {
              const oOff = n === 0 ? oSpan : -oSpan;
              const ox = o.x + oFwdX * oOff;
              const oz = o.z + oFwdZ * oOff;

              const dx = mx - ox;
              const dz = mz - oz;
              const dSq = dx * dx + dz * dz;
              if (dSq >= minDSq || dSq < 1e-6) continue;

              const dist = Math.sqrt(dSq);
              const nx = dx / dist;
              const nz = dz / dist;
              const overlap = minD - dist;

              // Separación proporcional entre ambos vehículos
              this.pos.x += nx * (overlap * 0.58);
              this.pos.z += nz * (overlap * 0.58);
              o.x -= nx * (overlap * 0.48);
              o.z -= nz * (overlap * 0.48);

              const oVx = oFwdX * o.speed;
              const oVz = oFwdZ * o.speed;
              const relVx = this.vel.x - oVx;
              const relVz = this.vel.z - oVz;
              const relVn = relVx * nx + relVz * nz;

              if (relVn < 0) {
                const j = -relVn * 0.72;
                this.vel.x += nx * j;
                this.vel.z += nz * j;
                this.vel.multiplyScalar(0.84);

                // Transferir impulso de empuje al coche IA y detenerlo brevemente
                o.knockVx = clamp((o.knockVx || 0) - nx * j * 1.15, -14, 14);
                o.knockVz = clamp((o.knockVz || 0) - nz * j * 1.15, -14, 14);
                o.speed *= 0.20;
                o.braking = true;
                o.impactCooldown = 1.65;

                myImpacted = true;
                if (-relVn > 2.2 && this.callbacks.onImpact) {
                  this.callbacks.onImpact(-relVn, 'car');
                }
                if (-relVn > 5.0) {
                  this.bodyPitchOffset = clamp(this.bodyPitchOffset + 0.04, -0.08, 0.08);
                  this.bodyRollOffset = clamp(this.bodyRollOffset + (m === 0 ? 0.045 : -0.045), -0.09, 0.09);
                }
              }
            }
          }
        }
      }

      // 2. Colisión 2-círculos contra peatones (empuje lateral / esquiva física)
      const peds = trafficEntities.pedestrians;
      const pCount = trafficEntities.pedestrianCount || 0;
      if (peds && pCount > 0) {
        const pedMinD = myR + 0.42;
        const pedMinDSq = pedMinD * pedMinD;
        for (let i = 0; i < pCount; i++) {
          const p = peds[i];
          const dxC = this.pos.x - p.x;
          const dzC = this.pos.z - p.z;
          if (dxC * dxC + dzC * dzC > 18.0) continue;

          for (let m = 0; m < 2; m++) {
            const mOff = m === 0 ? mySpan : -mySpan;
            const mx = this.pos.x + fwdX * mOff;
            const mz = this.pos.z + fwdZ * mOff;
            const dx = p.x - mx;
            const dz = p.z - mz;
            const dSq = dx * dx + dz * dz;
            if (dSq >= pedMinDSq || dSq < 1e-6) continue;

            const dist = Math.sqrt(dSq);
            const nx = dx / dist;
            const nz = dz / dist;
            const push = pedMinD - dist + 0.25;

            p.x += nx * push;
            p.z += nz * push;
            const carSpd = Math.hypot(this.vel.x, this.vel.z);
            const pushPower = clamp(2.8 + carSpd * 0.55, 2.8, 10.5);
            p.knockVx = clamp((p.knockVx || 0) + nx * pushPower, -11, 11);
            p.knockVz = clamp((p.knockVz || 0) + nz * pushPower, -11, 11);
            p.staggerTimer = 1.15;
            p.pauseTimer = 0.7;

            // Amortiguación ligera al golpear un peatón + aviso si iba rápido
            this.vel.multiplyScalar(0.92);
            myImpacted = true;
            if (carSpd > 6.5 && this.impactToastCooldown <= 0 && this.callbacks.onToast) {
              this.impactToastCooldown = 2.2;
              this.callbacks.onToast('¡Cuidado con los peatones!', 1400);
            }
            break;
          }
        }
      }

      if (myImpacted) {
        this.forwardSpeed = this.vel.x * fwdX + this.vel.z * fwdZ;
        this.lateralSpeed = this.vel.x * (-fwdZ) + this.vel.z * fwdX;
      }
    }

    _alignToTerrain(blend) {
      if (!this.elevationSampler) return;
      const a = this.spec.arch;
      const halfL = a.len * 0.36;
      const halfW = a.wid * 0.45;
      const fwdX = Math.sin(this.yaw);
      const fwdZ = Math.cos(this.yaw);
      const leftX = Math.cos(this.yaw);
      const leftZ = -Math.sin(this.yaw);

      const sampleY = this.elevationSampler.getWalkableSceneY
        ? this.elevationSampler.getWalkableSceneY.bind(this.elevationSampler)
        : this.elevationSampler.getSceneY.bind(this.elevationSampler);
      const yFL = sampleY(this.pos.x + fwdX * halfL + leftX * halfW, this.pos.z + fwdZ * halfL + leftZ * halfW);
      const yFR = sampleY(this.pos.x + fwdX * halfL - leftX * halfW, this.pos.z + fwdZ * halfL - leftZ * halfW);
      const yRL = sampleY(this.pos.x - fwdX * halfL + leftX * halfW, this.pos.z - fwdZ * halfL + leftZ * halfW);
      const yRR = sampleY(this.pos.x - fwdX * halfL - leftX * halfW, this.pos.z - fwdZ * halfL - leftZ * halfW);

      const avgY = (yFL + yFR + yRL + yRR) * 0.25 + 0.14;
      const frontY = (yFL + yFR) * 0.5;
      const rearY = (yRL + yRR) * 0.5;
      const leftY = (yFL + yRL) * 0.5;
      const rightY = (yFR + yRR) * 0.5;

      const targetPitch = -Math.atan2(frontY - rearY, halfL * 2);
      const targetRoll = -Math.atan2(leftY - rightY, halfW * 2);

      this.pos.y = avgY;
      this.pitch += (targetPitch - this.pitch) * blend;
      this.roll += (targetRoll - this.roll) * blend;
    }

    _updateCurrentStreet(dt) {
      this.streetCheckTimer -= dt;
      if (this.streetCheckTimer > 0) return;
      this.streetCheckTimer = 0.25;

      const cx = Math.floor(this.pos.x / CELL_SIZE);
      const cz = Math.floor(this.pos.z / CELL_SIZE);
      let bestName = '';
      let bestDistSq = 30 * 30;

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
      if (bestName) this.currentStreetName = bestName;
    }

    _updateGearAndRpm(dt) {
      const kmh = Math.abs(this.forwardSpeed) * 3.6;
      let targetRpm = 850;
      if (this.forwardSpeed < -0.3) {
        this.gearLabel = 'R';
        targetRpm = 1100 + clamp(kmh / 34, 0, 1) * 4400;
      } else if (kmh < 1.2) {
        this.gearLabel = 'N';
        targetRpm = 850 + (this.keys.has('KeyW') ? 1600 : 0);
      } else {
        const bands = [24, 48, 72, 98, 122, 160];
        let g = 1;
        for (let i = 0; i < bands.length; i++) {
          if (kmh > bands[i]) g = Math.min(6, i + 2);
        }
        this.gearLabel = String(g);
        const low = g === 1 ? 0 : bands[g - 2] * 0.72;
        const high = bands[g - 1];
        const frac = clamp((kmh - low) / Math.max(10, high - low), 0, 1);
        targetRpm = 1450 + frac * (this.boosting ? 5300 : 4550);
      }
      this.rpm += (targetRpm - this.rpm) * Math.min(1, dt * 9.0);
    }

    _updateLightsVisuals(dt) {
      if (this.hornFlashTimer > 0) this.hornFlashTimer = Math.max(0, this.hornFlashTimer - dt);
      const flashBoost = this.hornFlashTimer > 0 ? 3.5 : 0;
      const night = this._nightAmt || 0;
      const lightsActive = this.headlightsOn || this.hornFlashTimer > 0;

      this.headlightMat.emissiveIntensity = (lightsActive ? 2.4 : 0.35) + flashBoost;
      this.headSpotLight.intensity = this.active && lightsActive ? (1.8 + night * 3.0 + flashBoost * 0.4) : 0;
      this.taillightMat.emissiveIntensity = this.braking ? 3.4 : (lightsActive ? 1.0 : 0.25);
      this.reverseLightMat.emissiveIntensity = this.reversing ? 2.6 : 0.0;
      if (this.brakeCenterMesh) this.brakeCenterMesh.visible = Boolean(this.braking);
      this.blinkClock += (dt || 0);
      const blinkOn = this.turnSignal !== 0 && (Math.sin(this.blinkClock * 13.0) > 0);
      const lVis = blinkOn && (this.turnSignal === -1 || this.turnSignal === 2);
      const rVis = blinkOn && (this.turnSignal === 1 || this.turnSignal === 2);
      if (this.blinkerFL) {
        this.blinkerFL.visible = this.blinkerRL.visible = lVis;
        this.blinkerFR.visible = this.blinkerRR.visible = rVis;
      }
    }

    _syncMeshTransforms() {
      this.rootGroup.position.copy(this.pos);
      this.rootGroup.rotation.order = 'YXZ';
      this.rootGroup.rotation.set(this.pitch, this.yaw, this.roll);

      // Suspensión dinámica (cabeceo + balanceo de carrocería)
      this.chassisGroup.rotation.set(this.bodyPitchOffset, 0, this.bodyRollOffset);

      // Dirección de ruedas delanteras y rotación de las 4 ruedas
      this.wheelPivots[0].rotation.y = this.steerAngle;
      this.wheelPivots[1].rotation.y = this.steerAngle;
      for (let i = 0; i < 4; i++) {
        this.wheelSpinMeshes[i].rotation.x = this.wheelSpin;
      }

      // Rotación del volante en cabina interior (multiplicado x2.8 como un coche real)
      if (this.steeringWheelPivot) {
        this.steeringWheelPivot.rotation.z = -this.steerAngle * 2.8;
      }
    }

    _updateCamera(dt) {
      const fwdX = Math.sin(this.yaw);
      const fwdZ = Math.cos(this.yaw);
      const leftX = Math.cos(this.yaw);
      const leftZ = -Math.sin(this.yaw);

      // Auto-recentrado suave de cámara cuando se conduce sin mover el ratón
      this.camIdleTimer += dt;
      if (this.camIdleTimer > 1.35 && Math.abs(this.forwardSpeed) > 1.2 && !this.isDragLooking) {
        this.camYawOffset += (0 - this.camYawOffset) * Math.min(1, dt * 3.2);
        const defPitch = this.cameraMode === 'cockpit' ? -0.04 : 0.24;
        this.camPitchOffset += (defPitch - this.camPitchOffset) * Math.min(1, dt * 2.6);
      }

      // FOV dinámico según velocidad y turbo
      const speedRatio = clamp(Math.abs(this.forwardSpeed) / 30.0, 0, 1);
      const targetFov = (this.cameraMode === 'cockpit' ? 72 : 66) + speedRatio * 14 + (this.boosting ? 5.5 : 0);
      if (Math.abs(this.currentFov - targetFov) > 0.05) {
        this.currentFov += (targetFov - this.currentFov) * Math.min(1, dt * 6.0);
        this.camera.fov = this.currentFov;
        this.camera.updateProjectionMatrix();
      }

      if (this.cameraMode === 'cockpit') {
        // Posición exacta de los ojos del conductor dentro de la cabina (izquierda +X)
        const driverLocal = new THREE.Vector3(0.36, this.spec.arch.wheelR * 0.88 + this.spec.arch.bodyH + 0.30, -0.02);
        driverLocal.applyQuaternion(this.rootGroup.quaternion);
        this.camera.position.set(
          this.pos.x + driverLocal.x,
          this.pos.y + driverLocal.y,
          this.pos.z + driverLocal.z
        );

        const lookYaw = this.yaw + this.camYawOffset;
        const lookDist = 25;
        const lookPitch = this.pitch - this.camPitchOffset;
        const lookTarget = new THREE.Vector3(
          this.camera.position.x + Math.sin(lookYaw) * Math.cos(lookPitch) * lookDist,
          this.camera.position.y - Math.sin(lookPitch) * lookDist,
          this.camera.position.z + Math.cos(lookYaw) * Math.cos(lookPitch) * lookDist
        );
        this.camera.lookAt(lookTarget);
      } else {
        // Cámara 3ª Persona (Chase Cam suave estilo GTA)
        const speedPull = clamp(Math.abs(this.forwardSpeed) * 0.075, 0, 2.2);
        const camDist = 6.9 + speedPull;
        const camAngle = this.yaw + this.camYawOffset;
        const elevAngle = clamp(this.camPitchOffset, 0.06, 0.82);

        const desiredX = this.pos.x - Math.sin(camAngle) * Math.cos(elevAngle) * camDist;
        const desiredZ = this.pos.z - Math.cos(camAngle) * Math.cos(elevAngle) * camDist;
        let desiredY = this.pos.y + 1.35 + Math.sin(elevAngle) * camDist;

        // Evitar que la cámara atraviese el relieve en cuestas empinadas
        if (this.elevationSampler) {
          const camGroundY = this.elevationSampler.getSceneY(desiredX, desiredZ);
          if (desiredY < camGroundY + 1.15) desiredY = camGroundY + 1.15;
        }

        const followRate = Math.min(1, dt * 8.5);
        this.camCurrentPos.x += (desiredX - this.camCurrentPos.x) * followRate;
        this.camCurrentPos.y += (desiredY - this.camCurrentPos.y) * followRate;
        this.camCurrentPos.z += (desiredZ - this.camCurrentPos.z) * followRate;

        const targetLookX = this.pos.x + fwdX * (2.6 + speedPull * 1.4) + leftX * (this.steerAngle * 0.6);
        const targetLookY = this.pos.y + 1.25;
        const targetLookZ = this.pos.z + fwdZ * (2.6 + speedPull * 1.4) + leftZ * (this.steerAngle * 0.6);
        const lookRate = Math.min(1, dt * 12.0);
        this.camLookPos.x += (targetLookX - this.camLookPos.x) * lookRate;
        this.camLookPos.y += (targetLookY - this.camLookPos.y) * lookRate;
        this.camLookPos.z += (targetLookZ - this.camLookPos.z) * lookRate;

        this.camera.position.copy(this.camCurrentPos);
        this.camera.lookAt(this.camLookPos);
      }
    }

    setTouchDrive(patch) {
      if (!patch) return;
      if (patch.throttle != null) this.touchDrive.throttle = Math.max(0, Math.min(1, patch.throttle));
      if (patch.brake != null) this.touchDrive.brake = Math.max(0, Math.min(1, patch.brake));
      if (patch.steer != null) this.touchDrive.steer = Math.max(-1, Math.min(1, patch.steer));
      if (patch.handbrake != null) this.touchDrive.handbrake = Boolean(patch.handbrake);
      if (patch.boost != null) this.touchDrive.boost = Boolean(patch.boost);
    }

    resetTouchDrive() {
      this.touchDrive.throttle = 0;
      this.touchDrive.brake = 0;
      this.touchDrive.steer = 0;
      this.touchDrive.handbrake = false;
      this.touchDrive.boost = false;
    }

    addTouchLook(dx) {
      if (!this.active) return;
      this.camYawOffset = Math.max(-1.25, Math.min(1.25, this.camYawOffset - dx * 0.0045));
    }

    update(dt, trafficEntities, surfaceQueryFn) {
      this._updateSmoke(dt);
      if (!this.active) {
        if (this.spawned) this._updateLightsVisuals(dt);
        return null;
      }

      // Muestreo climático de las ruedas delanteras izq/der y centro (charcos, nieve, hielo)
      const fwdX0 = Math.sin(this.yaw), fwdZ0 = Math.cos(this.yaw);
      const leftX0 = Math.cos(this.yaw), leftZ0 = -Math.sin(this.yaw);
      const wFront = this.spec.arch.len * 0.31;
      const wHalf = this.spec.arch.wid * 0.45;
      const sC = surfaceQueryFn ? surfaceQueryFn(this.pos.x, this.pos.z) : null;
      const sL = surfaceQueryFn ? surfaceQueryFn(this.pos.x + fwdX0 * wFront + leftX0 * wHalf, this.pos.z + fwdZ0 * wFront + leftZ0 * wHalf) : null;
      const sR = surfaceQueryFn ? surfaceQueryFn(this.pos.x + fwdX0 * wFront - leftX0 * wHalf, this.pos.z + fwdZ0 * wFront - leftZ0 * wHalf) : null;

      const puddleAvg = sC ? ((sC.puddle + (sL ? sL.puddle : 0) + (sR ? sR.puddle : 0)) / 3) : 0;
      const snowDepth = sC ? sC.snowDepth : 0;
      const iceAmt = sC ? sC.ice : 0;
      const wetAmt = sC ? sC.wetness : 0;
      const speedAbsPre = Math.abs(this.forwardSpeed);

      // Hidroplaneo progresivo en charcos a alta velocidad (> ~27 km/h)
      const hydroFactor = clamp((speedAbsPre - 7.5) / 14.0, 0, 1) * puddleAvg;

      let gripMult = 1.0;
      let brakeMult = 1.0;
      let accelMult = 1.0;
      let extraDrag = 0.0;
      let oversteerBoost = 0.0;

      if (iceAmt > 0.25) {
        gripMult = Math.min(gripMult, clamp(0.42 - iceAmt * 0.24, 0.14, 0.42));
        brakeMult = Math.min(brakeMult, 0.34);
        accelMult = 0.68;
        oversteerBoost = 0.42 * iceAmt;
      }
      if (snowDepth > 0.10) {
        gripMult = Math.min(gripMult, clamp(0.68 - snowDepth * 0.42, 0.26, 0.68));
        brakeMult = Math.min(brakeMult, clamp(0.65 - snowDepth * 0.28, 0.38, 0.65));
        accelMult = Math.min(accelMult, clamp(0.92 - snowDepth * 0.30, 0.62, 0.92));
        extraDrag += snowDepth * 1.45;
        oversteerBoost = Math.max(oversteerBoost, 0.28 * snowDepth);
      }
      if (puddleAvg > 0.14) {
        const hydroGrip = clamp(0.84 - hydroFactor * 0.64, 0.18, 0.84);
        gripMult = Math.min(gripMult, hydroGrip);
        brakeMult = Math.min(brakeMult, clamp(0.76 - hydroFactor * 0.32, 0.44, 0.76));
        extraDrag += puddleAvg * speedAbsPre * 0.065;
        oversteerBoost = Math.max(oversteerBoost, 0.50 * hydroFactor);
      } else if (wetAmt > 0.18) {
        gripMult = Math.min(gripMult, 0.78);
        brakeMult = Math.min(brakeMult, 0.82);
      }

      // Tirón asimétrico realista si solo un lado pisa un charco rápido
      if (sL && sR && speedAbsPre > 5.0) {
        const puddleDiff = sL.puddle - sR.puddle;
        if (Math.abs(puddleDiff) > 0.15) {
          this.yaw += puddleDiff * clamp(speedAbsPre / 22.0, 0, 1) * 0.55 * dt;
        }
      }

      this.aquaplaning = hydroFactor > 0.26;
      this.surfaceKind = this.aquaplaning ? 'puddle' : (sC ? sC.kind : 'dry');
      this.surfaceLabel = this.aquaplaning ? 'Charco · Hidroplaneo' : (sC ? sC.label : 'Seco');

      const throttle = Math.min(1, ((this.keys.has('KeyW') || this.keys.has('ArrowUp')) ? 1 : 0) + (this.touchDrive.throttle || 0));
      const brakeRev = Math.min(1, ((this.keys.has('KeyS') || this.keys.has('ArrowDown')) ? 1 : 0) + (this.touchDrive.brake || 0));
      const kbSteer =
        ((this.keys.has('KeyA') || this.keys.has('ArrowLeft')) ? 1 : 0) -
        ((this.keys.has('KeyD') || this.keys.has('ArrowRight')) ? 1 : 0);
      const steerInput = Math.max(-1, Math.min(1, kbSteer + (this.touchDrive.steer || 0)));
      const handbrake = this.keys.has('Space') || Boolean(this.touchDrive.handbrake);
      const wantBoost = (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || Boolean(this.touchDrive.boost)) && throttle > 0;

      // Gestión de Turbo / Nitro
      if (wantBoost && !this.turboExhausted && this.turbo > 0.02) {
        this.boosting = true;
        this.turbo = Math.max(0, this.turbo - dt * 0.24);
        if (this.turbo <= 0.005) this.turboExhausted = true;
      } else {
        this.boosting = false;
        this.turbo = Math.min(1.0, this.turbo + dt * 0.14);
        if (this.turboExhausted && this.turbo > 0.25) this.turboExhausted = false;
      }

      // Aceleración, frenada y marcha atrás
      const phys = this.spec.physics || { maxSpeed: 26.5, accel: 13.8, brake: 25.0, driftGrip: 2.1, grip: 8.8, steerRate: 7.5, boostSpeed: 35.5, boostAccel: 21.5, maxRpm: 6800, gears: [24, 48, 72, 98, 122, 160] };
      const maxForward = this.boosting ? phys.boostSpeed : phys.maxSpeed;
      const maxReverse = 10.0;
      const engineAccel = (this.boosting ? phys.boostAccel : phys.accel) * accelMult;
      const brakeDecel = phys.brake * brakeMult;
      const dragCoeff = 0.011;

      this.braking = false;
      this.reversing = false;
      let longAccel = 0;

      if (throttle > 0) {
        if (this.forwardSpeed < -0.5) {
          longAccel = brakeDecel;
          this.braking = true;
        } else {
          const powerCurve = Math.max(0.28, 1.0 - (this.forwardSpeed / (maxForward * 1.12)) * 0.65);
          longAccel = engineAccel * powerCurve;
        }
      } else if (brakeRev > 0) {
        if (this.forwardSpeed > 0.6) {
          longAccel = -brakeDecel;
          this.braking = true;
        } else {
          longAccel = -9.5;
          this.reversing = true;
        }
      }

      if (handbrake) {
        this.braking = true;
        const hbDecel = 14.0 * Math.sign(this.forwardSpeed);
        if (Math.abs(this.forwardSpeed) > 0.3) longAccel -= hbDecel;
        else this.forwardSpeed = 0;
      }

      // Resistencia aerodinámica y rozamiento de rodadura
      const drag = -this.forwardSpeed * Math.abs(this.forwardSpeed) * dragCoeff - this.forwardSpeed * (0.32 + extraDrag);
      this.forwardSpeed += (longAccel + drag) * dt;
      this.forwardSpeed = clamp(this.forwardSpeed, -maxReverse, maxForward);

      if (throttle === 0 && brakeRev === 0 && Math.abs(this.forwardSpeed) < 0.14) {
        this.forwardSpeed = 0;
      }

      // Dirección sensible a la velocidad (ágil en callejones, estable en avenidas)
      const speedAbs = Math.abs(this.forwardSpeed);
      const maxSteer = 0.56 / (1.0 + speedAbs * 0.036);
      const targetSteer = steerInput * maxSteer;
      const steerRate = steerInput !== 0 ? (phys.steerRate || 7.5) : 9.5;
      this.steerAngle += (targetSteer - this.steerAngle) * Math.min(1, dt * steerRate);

      // Modelo bicicleta + derrape con freno de mano
      const wheelbase = this.spec.arch.len * 0.62;
      let yawRate = 0;
      if (speedAbs > 0.12) {
        yawRate = (this.forwardSpeed / wheelbase) * Math.tan(this.steerAngle);
        if (handbrake && speedAbs > 4.0) {
          yawRate *= 1.48; // sobreviraje controlado para derrapes divertidos
        }
      }
      this.yaw += yawRate * dt;

      // Velocidad lateral (agarre normal alto vs agarre reducido en derrape)
      const lateralGrip = ((handbrake && speedAbs > 3.5) ? (phys.driftGrip || 2.1) : (phys.grip || 8.8)) * gripMult;
      // Fuerza centrífuga que empuja la trasera hacia afuera en curva rápida o superficie resbaladiza
      const cornerPush = -yawRate * this.forwardSpeed * ((handbrake ? 0.52 : 0.16) + oversteerBoost);
      this.lateralSpeed += cornerPush * dt;
      this.lateralSpeed *= Math.max(0, 1.0 - lateralGrip * dt);
      this.lateralSpeed = clamp(this.lateralSpeed, -11.0, 11.0);

      this.drifting = (handbrake && speedAbs > 5.0) || (Math.abs(this.lateralSpeed) > 2.4 && speedAbs > 6.5);

      // Velocidad en coordenadas mundo ENU (+Z frente local cuando yaw=0)
      const fwdX = Math.sin(this.yaw);
      const fwdZ = Math.cos(this.yaw);
      const leftX = Math.cos(this.yaw);
      const leftZ = -Math.sin(this.yaw);

      this.vel.x = fwdX * this.forwardSpeed + leftX * this.lateralSpeed;
      this.vel.z = fwdZ * this.forwardSpeed + leftZ * this.lateralSpeed;

      // Integrar posición + colisión contra edificios + frontera de sectores cargados + tráfico
      const prevX = this.pos.x;
      const prevZ = this.pos.z;
      let nextX = prevX + this.vel.x * dt;
      let nextZ = prevZ + this.vel.z * dt;

      if (this.impactToastCooldown > 0) this.impactToastCooldown = Math.max(0, this.impactToastCooldown - dt);
      let resolved = this._resolveBuildingCollisions(prevX, prevZ, nextX, nextZ);
      resolved = this._resolvePropCollisions(resolved.x, resolved.z, dt);
      if (this.frontierClampFn) {
        const fr = this.frontierClampFn(prevX, prevZ, resolved.x, resolved.z);
        this.pos.x = fr.x;
        this.pos.z = fr.z;
        this.waitingSector = fr.waitingSector;
        this.waitingSectorLabel = fr.waitingLabel;
        if (this.waitingSector) {
          this.forwardSpeed *= 0.65;
        }
      } else {
        this.pos.x = resolved.x;
        this.pos.z = resolved.z;
        this.waitingSector = false;
        this.waitingSectorLabel = '';
      }

      this._resolveTrafficBumps(trafficEntities);
      this._alignToTerrain(Math.min(1, dt * 12.0));

      // Giro de ruedas y suspensión dinámica
      this.wheelSpin += (this.forwardSpeed / Math.max(0.2, this.spec.arch.wheelR)) * dt;
      const targetBodyPitch = clamp(-longAccel * 0.0026, -0.055, 0.055);
      const targetBodyRoll = clamp(yawRate * this.forwardSpeed * 0.0042, -0.075, 0.075);
      this.bodyPitchOffset += (targetBodyPitch - this.bodyPitchOffset) * Math.min(1, dt * 9.0);
      this.bodyRollOffset += (targetBodyRoll - this.bodyRollOffset) * Math.min(1, dt * 9.0);

      // Humo de neumáticos al derrapar / salpicadura en charcos / estela de nieve
      const emitSpray = puddleAvg > 0.18 && speedAbs > 4.0;
      const emitSnow = snowDepth > 0.18 && speedAbs > 3.5;
      if (this.drifting || emitSpray || emitSnow) {
        this.smokeEmitAccum += dt;
        if (this.smokeEmitAccum >= (emitSpray ? 0.036 : 0.045)) {
          this.smokeEmitAccum = 0;
          const a = this.spec.arch;
          const rx = this.pos.x - fwdX * (a.len * 0.31);
          const rz = this.pos.z - fwdZ * (a.len * 0.31);
          const wx = a.wid * 0.45;
          const pCol = emitSpray ? 0xcde7ff : (emitSnow ? 0xf5f9ff : 0xdbe4ee);
          const pOp = emitSpray ? 0.50 : (emitSnow ? 0.56 : 0.40);
          this._emitSmoke(rx + leftX * wx, this.pos.y + 0.14, rz + leftZ * wx, pCol, pOp);
          this._emitSmoke(rx - leftX * wx, this.pos.y + 0.14, rz - leftZ * wx, pCol, pOp);
        }
      }

      this._updateGearAndRpm(dt);
      this._updateLightsVisuals(dt);
      this._syncMeshTransforms();
      this._updateCamera(dt);
      this._updateCurrentStreet(dt);

      return this.getPoseInfo();
    }

    getPoseInfo() {
      const fwdX = Math.sin(this.yaw);
      const fwdZ = Math.cos(this.yaw);
      const azimuthDeg = GW.Geo.dirXZToAzimuth(fwdX, fwdZ);
      const ll = this.projection
        ? this.projection.xzToLatLon(this.pos.x, this.pos.z)
        : { lat: 0, lon: 0 };
      const rawElev = this.elevationSampler
        ? this.elevationSampler.getRawElevation(this.pos.x, this.pos.z)
        : 0;
      const speedMs = Math.hypot(this.vel.x, this.vel.z);

      // Para que FpsHud/minimapa rote con el sentido de marcha del coche:
      // FpsHud espera forward = (-sin(hudYaw), -cos(hudYaw)) => hudYaw = atan2(-fwdX, -fwdZ)
      const hudYaw = Math.atan2(-fwdX, -fwdZ);

      let posture = this.cameraMode === 'cockpit' ? 'Cabina' : 'Conduciendo';
      if (this.aquaplaning) posture = 'Hidroplaneo';
      else if (this.drifting) posture = 'Derrape';
      else if (this.boosting) posture = 'Turbo';
      else if (this.reversing) posture = 'Marcha Atrás';

      return {
        x: this.pos.x,
        y: this.pos.y,
        z: this.pos.z,
        lat: ll.lat,
        lon: ll.lon,
        elevation: rawElev,
        yaw: hudYaw,
        carYaw: this.yaw,
        dirX: fwdX,
        dirZ: fwdZ,
        pitch: this.pitch,
        azimuthDeg: azimuthDeg,
        speedMs: speedMs,
        speedKmh: speedMs * 3.6,
        stamina: this.turbo,
        posture: posture,
        grounded: true,
        sprinting: this.boosting,
        flyMode: false,
        inVehicle: true,
        gearLabel: this.gearLabel,
        rpm: Math.round(this.rpm),
        drifting: this.drifting,
        aquaplaning: this.aquaplaning,
        surfaceKind: this.surfaceKind,
        surfaceLabel: this.surfaceLabel,
        headlightsOn: this.headlightsOn,
        cameraMode: this.cameraMode,
        vehicleName: this.spec.name,
        streetName: this.currentStreetName,
        waitingSector: this.waitingSector,
        waitingSectorLabel: this.waitingSectorLabel,
        pointerLocked: this.pointerLocked,
        lookAtHit: null
      };
    }
  }

  GW.Player = GW.Player || {};
  GW.Player.VehicleController = VehicleController;
})(window.GeoWorld = window.GeoWorld || {});
