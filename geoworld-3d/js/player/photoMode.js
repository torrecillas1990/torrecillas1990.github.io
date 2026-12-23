// MODO FOTO / CÁMARA CINEMÁTICA HD (100% Vanilla JS + Three.js r147)
// - Cámara libre independiente con vuelo suave (WASD + Q/E + arrastre de ratón + Shift rápido / Alt precisión).
// - Congelación del tiempo/tráfico/agua/clima, control en vivo de FOV, Inclinación (Roll), Exposición, Hora Solar,
//   Filtros fotográficos, Viñeta y Rejilla de tercios.
// - Exportación directa de captura PNG en alta resolución con filtros y viñeta aplicados y sin UI.
(function (GW) {
  'use strict';

  const FILTER_PRESETS = {
    none:      { label: 'Natural',         css: 'none' },
    cinematic: { label: 'Cinemático',      css: 'contrast(1.12) saturate(1.14) brightness(0.98)' },
    golden:    { label: 'Hora Dorada',     css: 'sepia(0.22) saturate(1.28) contrast(1.06) brightness(1.03)' },
    nordic:    { label: 'Frío Nórdico',    css: 'hue-rotate(10deg) saturate(0.84) contrast(1.10) brightness(1.02)' },
    bw:        { label: 'Blanco y Negro',  css: 'grayscale(1) contrast(1.22) brightness(1.02)' },
    vintage:   { label: 'Película 35mm',   css: 'sepia(0.32) contrast(0.95) saturate(0.88) brightness(1.04)' }
  };

  class PhotoMode {
    constructor(renderer, scene, camera, domRefs, callbacks) {
      this.renderer = renderer;
      this.scene = scene;
      this.camera = camera;
      this.dom = domRefs || {};
      this.callbacks = callbacks || {};

      this.active = false;
      this.frozen = true;
      this.uiHidden = false;
      this.filterKey = 'none';
      this.vignetteEnabled = true;
      this.gridEnabled = true;
      this.rollDeg = 0;
      this.moveSpeed = 16.0;

      this.pos = new THREE.Vector3();
      this.yaw = 0;
      this.pitch = 0;
      this.savedState = null;

      this.keys = new Set();
      this.dragging = false;
      this.lastPointer = { x: 0, y: 0 };

      this._bindEvents();
    }

    enter(initialSunHour) {
      if (this.active) return;
      this.active = true;
      this.uiHidden = false;
      this.keys.clear();

      // Guardar estado previo exacto para restaurarlo intacto al salir
      this.savedState = {
        pos: this.camera.position.clone(),
        quat: this.camera.quaternion.clone(),
        fov: this.camera.fov,
        exposure: this.renderer.toneMappingExposure,
        sunHour: Number.isFinite(initialSunHour) ? initialSunHour : 12
      };

      this.pos.copy(this.camera.position);
      const eul = new THREE.Euler().setFromQuaternion(this.camera.quaternion, 'YXZ');
      this.yaw = eul.y;
      this.pitch = Math.max(-1.45, Math.min(1.45, eul.x));
      this.rollDeg = 0;

      // Sincronizar sliders UI
      if (this.dom.fovSlider) {
        this.dom.fovSlider.value = Math.round(this.camera.fov);
        if (this.dom.fovVal) this.dom.fovVal.textContent = Math.round(this.camera.fov) + '°';
      }
      if (this.dom.rollSlider) {
        this.dom.rollSlider.value = 0;
        if (this.dom.rollVal) this.dom.rollVal.textContent = '0°';
      }
      if (this.dom.exposureSlider) {
        this.dom.exposureSlider.value = this.renderer.toneMappingExposure.toFixed(2);
        if (this.dom.exposureVal) this.dom.exposureVal.textContent = this.renderer.toneMappingExposure.toFixed(2);
      }
      if (this.dom.sunSlider) {
        this.dom.sunSlider.value = this.savedState.sunHour.toFixed(2);
        if (this.dom.sunVal && GW.Sources && GW.Sources.LiveWeather) {
          this.dom.sunVal.textContent = GW.Sources.LiveWeather.formatHourHHMM(this.savedState.sunHour);
        }
      }
      if (this.dom.freezeToggle) this.dom.freezeToggle.checked = this.frozen;
      if (this.dom.filterSelect) this.dom.filterSelect.value = this.filterKey;
      if (this.dom.vignetteToggle) this.dom.vignetteToggle.checked = this.vignetteEnabled;
      if (this.dom.gridToggle) this.dom.gridToggle.checked = this.gridEnabled;

      document.body.classList.add('photo-mode-active');
      if (this.dom.overlay) this.dom.overlay.classList.remove('hidden');
      this._applyVisualOverlays();
      this._syncCamera();

      if (this.callbacks.onEnter) this.callbacks.onEnter();
    }

    exit() {
      if (!this.active) return;
      this.active = false;
      this.dragging = false;
      this.keys.clear();

      // Quitar filtro CSS del canvas
      this.renderer.domElement.style.filter = 'none';
      document.body.classList.remove('photo-mode-active', 'photo-ui-hidden');
      if (this.dom.overlay) this.dom.overlay.classList.add('hidden');

      if (this.savedState) {
        this.camera.position.copy(this.savedState.pos);
        this.camera.quaternion.copy(this.savedState.quat);
        this.camera.fov = this.savedState.fov;
        this.camera.updateProjectionMatrix();
        this.renderer.toneMappingExposure = this.savedState.exposure;
      }

      if (this.callbacks.onExit) this.callbacks.onExit(this.savedState);
      this.savedState = null;
    }

    isWorldFrozen() {
      return this.active && this.frozen;
    }

    _applyVisualOverlays() {
      const preset = FILTER_PRESETS[this.filterKey] || FILTER_PRESETS.none;
      this.renderer.domElement.style.filter = preset.css;
      if (this.dom.vignetteLayer) {
        this.dom.vignetteLayer.classList.toggle('hidden', !this.vignetteEnabled);
      }
      if (this.dom.gridLayer) {
        this.dom.gridLayer.classList.toggle('hidden', !this.gridEnabled);
      }
      document.body.classList.toggle('photo-ui-hidden', this.uiHidden);
    }

    _syncCamera() {
      this.camera.position.copy(this.pos);
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.set(this.pitch, this.yaw, (this.rollDeg * Math.PI) / 180);
    }

    update(dt, elevationSampler) {
      if (!this.active) return;

      let fwd = 0, right = 0, up = 0;
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) fwd += 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) fwd -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) right += 1;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) right -= 1;
      if (this.keys.has('KeyE') || this.keys.has('PageUp')) up += 1;
      if (this.keys.has('KeyQ') || this.keys.has('KeyC') || this.keys.has('PageDown')) up -= 1;

      if (fwd !== 0 || right !== 0 || up !== 0) {
        const fast = (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) ? 2.6 : 1.0;
        const slow = (this.keys.has('AltLeft') || this.keys.has('AltRight')) ? 0.28 : 1.0;
        const spd = this.moveSpeed * fast * slow * dt;

        const dir = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ'));
        const rightVec = new THREE.Vector3(1, 0, 0).applyEuler(new THREE.Euler(0, this.yaw, 0, 'YXZ'));

        this.pos.addScaledVector(dir, fwd * spd);
        this.pos.addScaledVector(rightVec, right * spd);
        this.pos.y += up * spd;

        if (elevationSampler) {
          const minY = elevationSampler.getSceneY(this.pos.x, this.pos.z) + 0.35;
          if (this.pos.y < minY) this.pos.y = minY;
        }
      }

      this._syncCamera();
    }

    capturePngHD() {
      if (!this.active) return;

      // Renderizar frame fresco justo antes de copiar el buffer WebGL
      this.renderer.render(this.scene, this.camera);
      const srcCanvas = this.renderer.domElement;
      const w = srcCanvas.width;
      const h = srcCanvas.height;

      const out = document.createElement('canvas');
      out.width = w;
      out.height = h;
      const ctx = out.getContext('2d');

      const preset = FILTER_PRESETS[this.filterKey] || FILTER_PRESETS.none;
      if (preset.css && preset.css !== 'none' && 'filter' in ctx) {
        ctx.filter = preset.css;
      }
      ctx.drawImage(srcCanvas, 0, 0, w, h);
      ctx.filter = 'none';

      // Componer viñeta cinematográfica si está activada
      if (this.vignetteEnabled) {
        const grad = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.32, w * 0.5, h * 0.5, Math.hypot(w, h) * 0.54);
        grad.addColorStop(0, 'rgba(0,0,0,0)');
        grad.addColorStop(1, 'rgba(0,0,0,0.52)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
      }

      // Flash de obturador visual
      if (this.dom.flashLayer) {
        const fl = this.dom.flashLayer;
        fl.classList.remove('hidden', 'fade');
        void fl.offsetWidth;
        fl.classList.add('fade');
        setTimeout(function () { fl.classList.add('hidden'); }, 320);
      }

      const now = new Date();
      const stamp = now.getFullYear() +
        String(now.getMonth() + 1).padStart(2, '0') +
        String(now.getDate()).padStart(2, '0') + '_' +
        String(now.getHours()).padStart(2, '0') +
        String(now.getMinutes()).padStart(2, '0') +
        String(now.getSeconds()).padStart(2, '0');
      const filename = 'geoworld_foto_' + stamp + '.png';

      if (out.toBlob) {
        out.toBlob(function (blob) {
          if (!blob) return;
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = filename;
          a.click();
          setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
          out.width = 0; out.height = 0;
        }, 'image/png');
      } else {
        const a = document.createElement('a');
        a.href = out.toDataURL('image/png');
        a.download = filename;
        a.click();
        out.width = 0; out.height = 0;
      }

      if (this.callbacks.onCaptured) this.callbacks.onCaptured(filename, w, h);
    }

    _bindEvents() {
      const self = this;

      this.renderer.domElement.addEventListener('pointerdown', function (e) {
        if (!self.active) return;
        self.dragging = true;
        self.lastPointer.x = e.clientX;
        self.lastPointer.y = e.clientY;
      });

      window.addEventListener('pointermove', function (e) {
        if (!self.active || !self.dragging) return;
        const dx = e.clientX - self.lastPointer.x;
        const dy = e.clientY - self.lastPointer.y;
        self.lastPointer.x = e.clientX;
        self.lastPointer.y = e.clientY;
        self.yaw -= dx * 0.0034;
        self.pitch = Math.max(-1.45, Math.min(1.45, self.pitch - dy * 0.0034));
      });

      window.addEventListener('pointerup', function () {
        self.dragging = false;
      });

      this.renderer.domElement.addEventListener('wheel', function (e) {
        if (!self.active) return;
        e.preventDefault();
        const nextFov = Math.max(22, Math.min(105, self.camera.fov + Math.sign(e.deltaY) * 2.5));
        self.camera.fov = nextFov;
        self.camera.updateProjectionMatrix();
        if (self.dom.fovSlider) self.dom.fovSlider.value = Math.round(nextFov);
        if (self.dom.fovVal) self.dom.fovVal.textContent = Math.round(nextFov) + '°';
      }, { passive: false });

      window.addEventListener('keydown', function (e) {
        if (!self.active) return;
        const tag = e.target && e.target.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

        if (e.code === 'Escape' || e.code === 'KeyK') {
          e.preventDefault();
          self.exit();
          return;
        }
        if (e.code === 'KeyH') {
          e.preventDefault();
          self.uiHidden = !self.uiHidden;
          self._applyVisualOverlays();
          return;
        }
        if (e.code === 'Space') {
          e.preventDefault();
          self.capturePngHD();
          return;
        }
        self.keys.add(e.code);
      });

      window.addEventListener('keyup', function (e) {
        self.keys.delete(e.code);
      });

      if (this.dom.captureBtn) {
        this.dom.captureBtn.addEventListener('click', function () { self.capturePngHD(); });
      }
      if (this.dom.exitBtn) {
        this.dom.exitBtn.addEventListener('click', function () { self.exit(); });
      }
      if (this.dom.hideUiBtn) {
        this.dom.hideUiBtn.addEventListener('click', function () {
          self.uiHidden = !self.uiHidden;
          self._applyVisualOverlays();
        });
      }
      if (this.dom.freezeToggle) {
        this.dom.freezeToggle.addEventListener('change', function () {
          self.frozen = self.dom.freezeToggle.checked;
        });
      }
      if (this.dom.fovSlider) {
        this.dom.fovSlider.addEventListener('input', function () {
          const val = parseFloat(self.dom.fovSlider.value);
          self.camera.fov = val;
          self.camera.updateProjectionMatrix();
          if (self.dom.fovVal) self.dom.fovVal.textContent = Math.round(val) + '°';
        });
      }
      if (this.dom.rollSlider) {
        this.dom.rollSlider.addEventListener('input', function () {
          self.rollDeg = parseFloat(self.dom.rollSlider.value);
          if (self.dom.rollVal) self.dom.rollVal.textContent = Math.round(self.rollDeg) + '°';
        });
      }
      if (this.dom.exposureSlider) {
        this.dom.exposureSlider.addEventListener('input', function () {
          const val = parseFloat(self.dom.exposureSlider.value);
          self.renderer.toneMappingExposure = val;
          if (self.dom.exposureVal) self.dom.exposureVal.textContent = val.toFixed(2);
        });
      }
      if (this.dom.sunSlider) {
        this.dom.sunSlider.addEventListener('input', function () {
          const h = parseFloat(self.dom.sunSlider.value);
          if (self.dom.sunVal && GW.Sources && GW.Sources.LiveWeather) {
            self.dom.sunVal.textContent = GW.Sources.LiveWeather.formatHourHHMM(h);
          }
          if (self.callbacks.onSunHourChange) self.callbacks.onSunHourChange(h);
        });
      }
      if (this.dom.filterSelect) {
        this.dom.filterSelect.addEventListener('change', function () {
          self.filterKey = self.dom.filterSelect.value;
          self._applyVisualOverlays();
        });
      }
      if (this.dom.vignetteToggle) {
        this.dom.vignetteToggle.addEventListener('change', function () {
          self.vignetteEnabled = self.dom.vignetteToggle.checked;
          self._applyVisualOverlays();
        });
      }
      if (this.dom.gridToggle) {
        this.dom.gridToggle.addEventListener('change', function () {
          self.gridEnabled = self.dom.gridToggle.checked;
          self._applyVisualOverlays();
        });
      }
    }
  }

  GW.Player = GW.Player || {};
  GW.Player.PhotoMode = PhotoMode;
})(window.GeoWorld = window.GeoWorld || {});
