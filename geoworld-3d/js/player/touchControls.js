// CONTROLES TÁCTILES VIRTUALES PARA MÓVIL / TABLET (1ª Persona, Dron y Conducción)
// - Joystick analógico izquierdo multi-táctil (soporta Pointer Events y Touch Events).
// - Zona derecha de mirada libre 360° arrastrando el dedo sin necesidad de Pointer Lock.
// - Botonera contextual automática: A Pie/Dron (Saltar, Correr, Dron, Coche) vs Conducir (Acelerar, Freno, Derrape, Turbo, Cámara, Luces, Claxon, Bajar).
(function (GW) {
  'use strict';

  function detectTouchDevice() {
    if (typeof window === 'undefined') return false;
    return Boolean(('ontouchstart' in window) || (navigator.maxTouchPoints && navigator.maxTouchPoints > 0));
  }

  class TouchControls {
    constructor(domRefs, handlers) {
      this.dom = domRefs || {};
      this.handlers = handlers || {};
      this.enabled = detectTouchDevice();
      this.mode = 'orbit'; // 'orbit' | 'walk' | 'drive'

      this.joyPointerId = null;
      this.joyOrigin = { x: 0, y: 0 };
      this.joyRadius = 46;
      this.sprintToggle = false;

      this.lookPointerId = null;
      this.lookLast = { x: 0, y: 0 };

      this._bindEvents();
      this._syncVisibility();
    }

    isTouchDevice() {
      return detectTouchDevice();
    }

    setEnabled(enabled) {
      this.enabled = Boolean(enabled);
      if (!this.enabled) this.resetInputs();
      this._syncVisibility();
    }

    setMode(mode) {
      this.mode = mode || 'orbit';
      this.resetInputs();
      this._syncVisibility();
    }

    resetInputs() {
      this.joyPointerId = null;
      this.lookPointerId = null;
      this.sprintToggle = false;
      this._setKnobOffset(0, 0);
      if (this.dom.btnSprint) this.dom.btnSprint.classList.remove('active');
      if (this.handlers.onWalkMove) this.handlers.onWalkMove(0, 0, false);
      if (this.handlers.onDriveInput) {
        this.handlers.onDriveInput({ throttle: 0, brake: 0, steer: 0, handbrake: false, boost: false });
      }
    }

    _syncVisibility() {
      const root = this.dom.root;
      if (!root) return;
      const show = this.enabled && (this.mode === 'walk' || this.mode === 'drive');
      root.classList.toggle('hidden', !show);
      if (this.dom.walkPad) this.dom.walkPad.classList.toggle('hidden', this.mode !== 'walk');
      if (this.dom.drivePad) this.dom.drivePad.classList.toggle('hidden', this.mode !== 'drive');
    }

    _setKnobOffset(dx, dy) {
      if (!this.dom.joyKnob) return;
      this.dom.joyKnob.style.transform = 'translate(' + dx.toFixed(1) + 'px, ' + dy.toFixed(1) + 'px)';
    }

    _applyJoystickVector(nx, ny) {
      // nx: -1 (izq) .. +1 (der), ny: -1 (arriba/adelante) .. +1 (abajo/atrás)
      if (this.mode === 'walk') {
        const fwd = -ny;
        const mag = Math.hypot(nx, fwd);
        const autoSprint = this.sprintToggle || (fwd > 0.86 && mag > 0.90);
        if (this.handlers.onWalkMove) this.handlers.onWalkMove(nx, fwd, autoSprint);
      } else if (this.mode === 'drive') {
        // En conducción el joystick izquierdo gira el volante (izquierda = +1, derecha = -1)
        const steer = -nx;
        if (this.handlers.onDriveInput) this.handlers.onDriveInput({ steer: steer });
      }
    }

    _bindHoldButton(el, onDown, onUp) {
      if (!el) return;
      let activePid = null;
      el.addEventListener('pointerdown', function (e) {
        e.preventDefault();
        e.stopPropagation();
        activePid = e.pointerId;
        if (el.setPointerCapture) {
          try { el.setPointerCapture(e.pointerId); } catch (err) { /* noop */ }
        }
        el.classList.add('pressed');
        if (onDown) onDown();
      });
      const release = function (e) {
        if (activePid !== null && e.pointerId !== activePid) return;
        activePid = null;
        el.classList.remove('pressed');
        if (onUp) onUp();
      };
      el.addEventListener('pointerup', release);
      el.addEventListener('pointercancel', release);
    }

    _bindTapButton(el, onTap) {
      if (!el) return;
      el.addEventListener('pointerdown', function (e) {
        e.preventDefault();
        e.stopPropagation();
        el.classList.add('pressed');
        if (onTap) onTap();
      });
      const rel = function () { el.classList.remove('pressed'); };
      el.addEventListener('pointerup', rel);
      el.addEventListener('pointercancel', rel);
    }

    _bindEvents() {
      const self = this;

      // 1. Joystick izquierdo analógico
      const base = this.dom.joyBase;
      if (base) {
        base.addEventListener('pointerdown', function (e) {
          if (!self.enabled || self.joyPointerId !== null) return;
          e.preventDefault();
          e.stopPropagation();
          self.joyPointerId = e.pointerId;
          if (base.setPointerCapture) {
            try { base.setPointerCapture(e.pointerId); } catch (err) { /* noop */ }
          }
          const rect = base.getBoundingClientRect();
          self.joyOrigin.x = rect.left + rect.width * 0.5;
          self.joyOrigin.y = rect.top + rect.height * 0.5;
          self.joyRadius = Math.max(32, rect.width * 0.40);
          self._updateJoyFromPoint(e.clientX, e.clientY);
        });

        base.addEventListener('pointermove', function (e) {
          if (e.pointerId !== self.joyPointerId) return;
          e.preventDefault();
          self._updateJoyFromPoint(e.clientX, e.clientY);
        });

        const endJoy = function (e) {
          if (e.pointerId !== self.joyPointerId) return;
          self.joyPointerId = null;
          self._setKnobOffset(0, 0);
          self._applyJoystickVector(0, 0);
        };
        base.addEventListener('pointerup', endJoy);
        base.addEventListener('pointercancel', endJoy);
      }

      // 2. Zona de mirada táctil 360° (mitad derecha de la pantalla)
      const lookZone = this.dom.lookZone;
      if (lookZone) {
        lookZone.addEventListener('pointerdown', function (e) {
          if (!self.enabled || self.lookPointerId !== null) return;
          e.preventDefault();
          self.lookPointerId = e.pointerId;
          self.lookLast.x = e.clientX;
          self.lookLast.y = e.clientY;
          if (lookZone.setPointerCapture) {
            try { lookZone.setPointerCapture(e.pointerId); } catch (err) { /* noop */ }
          }
        });
        lookZone.addEventListener('pointermove', function (e) {
          if (e.pointerId !== self.lookPointerId) return;
          e.preventDefault();
          const dx = e.clientX - self.lookLast.x;
          const dy = e.clientY - self.lookLast.y;
          self.lookLast.x = e.clientX;
          self.lookLast.y = e.clientY;
          if (self.handlers.onLookDelta) self.handlers.onLookDelta(dx, dy);
        });
        const endLook = function (e) {
          if (e.pointerId !== self.lookPointerId) return;
          self.lookPointerId = null;
        };
        lookZone.addEventListener('pointerup', endLook);
        lookZone.addEventListener('pointercancel', endLook);
      }

      // 3. Botones A Pie / Dron
      this._bindTapButton(this.dom.btnJump, function () {
        if (self.handlers.onJump) self.handlers.onJump();
      });
      this._bindTapButton(this.dom.btnSprint, function () {
        self.sprintToggle = !self.sprintToggle;
        if (self.dom.btnSprint) self.dom.btnSprint.classList.toggle('active', self.sprintToggle);
      });
      this._bindTapButton(this.dom.btnDrone, function () {
        if (self.handlers.onToggleDrone) self.handlers.onToggleDrone();
      });
      this._bindTapButton(this.dom.btnEnterCar, function () {
        if (self.handlers.onToggleVehicle) self.handlers.onToggleVehicle();
      });

      // 4. Pedales y botones de Conducción
      this._bindHoldButton(
        this.dom.btnGas,
        function () { if (self.handlers.onDriveInput) self.handlers.onDriveInput({ throttle: 1 }); },
        function () { if (self.handlers.onDriveInput) self.handlers.onDriveInput({ throttle: 0 }); }
      );
      this._bindHoldButton(
        this.dom.btnBrake,
        function () { if (self.handlers.onDriveInput) self.handlers.onDriveInput({ brake: 1 }); },
        function () { if (self.handlers.onDriveInput) self.handlers.onDriveInput({ brake: 0 }); }
      );
      this._bindHoldButton(
        this.dom.btnDrift,
        function () { if (self.handlers.onDriveInput) self.handlers.onDriveInput({ handbrake: true }); },
        function () { if (self.handlers.onDriveInput) self.handlers.onDriveInput({ handbrake: false }); }
      );
      this._bindHoldButton(
        this.dom.btnTurbo,
        function () { if (self.handlers.onDriveInput) self.handlers.onDriveInput({ boost: true, throttle: 1 }); },
        function () { if (self.handlers.onDriveInput) self.handlers.onDriveInput({ boost: false, throttle: 0 }); }
      );
      this._bindTapButton(this.dom.btnCam, function () {
        if (self.handlers.onDriveAction) self.handlers.onDriveAction('cam');
      });
      this._bindTapButton(this.dom.btnLights, function () {
        if (self.handlers.onDriveAction) self.handlers.onDriveAction('lights');
      });
      this._bindTapButton(this.dom.btnHorn, function () {
        if (self.handlers.onDriveAction) self.handlers.onDriveAction('horn');
      });
      this._bindTapButton(this.dom.btnExitCar, function () {
        if (self.handlers.onToggleVehicle) self.handlers.onToggleVehicle();
      });
    }

    _updateJoyFromPoint(cx, cy) {
      let dx = cx - this.joyOrigin.x;
      let dy = cy - this.joyOrigin.y;
      const dist = Math.hypot(dx, dy);
      if (dist > this.joyRadius) {
        dx = (dx / dist) * this.joyRadius;
        dy = (dy / dist) * this.joyRadius;
      }
      this._setKnobOffset(dx, dy);
      this._applyJoystickVector(dx / this.joyRadius, dy / this.joyRadius);
    }
  }

  GW.Player = GW.Player || {};
  GW.Player.TouchControls = TouchControls;
})(window.GeoWorld = window.GeoWorld || {});
