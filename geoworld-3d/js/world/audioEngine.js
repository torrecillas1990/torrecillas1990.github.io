// MOTOR DE AUDIO PROCEDURAL 100% WEB AUDIO API (CERO ARCHIVOS EXTERNOS, COMPATIBLE file://)
// - Clima en vivo: viento con ráfagas y altura, lluvia bicapa (lavado + gotas) y truenos con retardo físico.
// - Hidrología espacial: oleaje rítmico costero (resaca/espuma) y murmullo de ríos/lagos según distancia real.
// - Vehículo: motor multi-oscilador por RPM/marcha/turbo, chirrido de derrape, claxon bitono europeo e impactos.
// - 1ª Persona: pasos sincronizados con la zancada según superficie (asfalto, arena, agua, arbustos) y aterrizaje.
(function (GW) {
  'use strict';

  function clamp(v, mn, mx) {
    return v < mn ? mn : (v > mx ? mx : v);
  }

  class AudioEngine {
    constructor() {
      this.ctx = null;
      this.initialized = false;
      this.enabled = true;
      this.masterVolume = 0.75;

      this.masterGain = null;
      this.compressor = null;
      this.whiteNoiseBuf = null;
      this.pinkNoiseBuf = null;
      this.brownNoiseBuf = null;

      // Nodos de ambiente continuo
      this.windGain = null;
      this.windFilter = null;
      this.rainLowGain = null;
      this.rainLowFilter = null;
      this.rainHighGain = null;
      this.waveGain = null;
      this.waveFilter = null;
      this.riverGain = null;

      // Nodos del vehículo
      this.engineMaster = null;
      this.engineFilter = null;
      this.engOscMain = null;
      this.engOscSub = null;
      this.engOscHarm = null;
      this.engHarmGain = null;
      this.turboOsc = null;
      this.turboGain = null;
      this.driftGain = null;
      this.driftFilter1 = null;
      this.driftFilter2 = null;

      this.elapsed = 0;
      this.prevFlash = 0;
      this.prevGear = 'N';
      this.gearShiftDip = 0;
      this.pendingThunderTimers = [];
      this.lastImpactAt = 0;
    }

    /**
     * Inicializa y desbloquea AudioContext de forma segura tras la primera interacción del usuario.
     */
    unlock() {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return false;

      if (!this.ctx) {
        try {
          this.ctx = new AudioCtx();
          this._buildAudioGraph();
          this.initialized = true;
        } catch (err) {
          console.warn('[AudioEngine] No se pudo crear AudioContext:', err);
          return false;
        }
      }

      if (this.ctx.state === 'suspended') {
        try {
          const p = this.ctx.resume();
          if (p && typeof p.catch === 'function') p.catch(function () {});
        } catch (e) { /* noop */ }
      }
      this._syncMasterGain();
      return true;
    }

    isReady() {
      return Boolean(this.initialized && this.ctx && this.ctx.state === 'running');
    }

    setEnabled(enabled) {
      this.enabled = Boolean(enabled);
      if (this.enabled) this.unlock();
      this._syncMasterGain();
    }

    setMasterVolume(vol01) {
      this.masterVolume = clamp(Number(vol01), 0, 1);
      this._syncMasterGain();
    }

    _syncMasterGain() {
      if (!this.masterGain || !this.ctx) return;
      const now = this.ctx.currentTime;
      const target = this.enabled ? this.masterVolume : 0.0;
      this.masterGain.gain.setTargetAtTime(target, now, 0.06);
    }

    _createNoiseBuffers() {
      const ctx = this.ctx;
      const sr = ctx.sampleRate;
      const len = sr * 3; // 3 segundos sin repetición perceptible

      // Ruido blanco
      const wBuf = ctx.createBuffer(1, len, sr);
      const wData = wBuf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        wData[i] = Math.random() * 2 - 1;
      }

      // Ruido rosa (filtro Paul Kellet -> ideal para lluvia, viento y olas)
      const pBuf = ctx.createBuffer(1, len, sr);
      const pData = pBuf.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < len; i++) {
        const w = wData[i];
        b0 = 0.99886 * b0 + w * 0.0555179;
        b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.96900 * b2 + w * 0.1538520;
        b3 = 0.86650 * b3 + w * 0.3104856;
        b4 = 0.55000 * b4 + w * 0.5329522;
        b5 = -0.7616 * b5 - w * 0.0168980;
        pData[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
        b6 = w * 0.115926;
      }

      // Ruido marrón (baja frecuencia -> ideal para truenos y oleaje profundo)
      const brBuf = ctx.createBuffer(1, len, sr);
      const brData = brBuf.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < len; i++) {
        lastOut = (lastOut + 0.02 * wData[i]) / 1.02;
        brData[i] = clamp(lastOut * 3.5, -1, 1);
      }

      this.whiteNoiseBuf = wBuf;
      this.pinkNoiseBuf = pBuf;
      this.brownNoiseBuf = brBuf;
    }

    _makeLoopedNoise(buf) {
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.start(0);
      return src;
    }

    _buildAudioGraph() {
      const ctx = this.ctx;
      this._createNoiseBuffers();

      // Limitador dinámico + Volumen maestro
      this.compressor = ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -14;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 6;
      this.compressor.attack.value = 0.008;
      this.compressor.release.value = 0.18;

      this.masterGain = ctx.createGain();
      this.masterGain.gain.value = this.enabled ? this.masterVolume : 0;

      this.masterGain.connect(this.compressor);
      this.compressor.connect(ctx.destination);

      // -----------------------------------------------------------------------
      // 1. VIENTO PROCEDURAL (Pink noise -> Bandpass variable con ráfagas)
      // -----------------------------------------------------------------------
      const windSrc = this._makeLoopedNoise(this.pinkNoiseBuf);
      this.windFilter = ctx.createBiquadFilter();
      this.windFilter.type = 'bandpass';
      this.windFilter.frequency.value = 340;
      this.windFilter.Q.value = 1.65;
      this.windGain = ctx.createGain();
      this.windGain.gain.value = 0;
      windSrc.connect(this.windFilter);
      this.windFilter.connect(this.windGain);
      this.windGain.connect(this.masterGain);

      // -----------------------------------------------------------------------
      // 2. LLUVIA BICAPA (Capa grave envolvente + Capa aguda de gotas)
      // -----------------------------------------------------------------------
      const rainLowSrc = this._makeLoopedNoise(this.pinkNoiseBuf);
      this.rainLowFilter = ctx.createBiquadFilter();
      this.rainLowFilter.type = 'lowpass';
      this.rainLowFilter.frequency.value = 1450;
      this.rainLowGain = ctx.createGain();
      this.rainLowGain.gain.value = 0;
      rainLowSrc.connect(this.rainLowFilter);
      this.rainLowFilter.connect(this.rainLowGain);
      this.rainLowGain.connect(this.masterGain);

      const rainHighSrc = this._makeLoopedNoise(this.whiteNoiseBuf);
      const rainHighFilter = ctx.createBiquadFilter();
      rainHighFilter.type = 'bandpass';
      rainHighFilter.frequency.value = 4600;
      rainHighFilter.Q.value = 0.7;
      this.rainHighGain = ctx.createGain();
      this.rainHighGain.gain.value = 0;
      rainHighSrc.connect(rainHighFilter);
      rainHighFilter.connect(this.rainHighGain);
      this.rainHighGain.connect(this.masterGain);

      // -----------------------------------------------------------------------
      // 3. OLAS COSTERAS (Surf rítmico) y MURMULLO DE RÍO/LAGO
      // -----------------------------------------------------------------------
      const waveSrc = this._makeLoopedNoise(this.pinkNoiseBuf);
      this.waveFilter = ctx.createBiquadFilter();
      this.waveFilter.type = 'lowpass';
      this.waveFilter.frequency.value = 420;
      this.waveFilter.Q.value = 0.85;
      this.waveGain = ctx.createGain();
      this.waveGain.gain.value = 0;
      waveSrc.connect(this.waveFilter);
      this.waveFilter.connect(this.waveGain);
      this.waveGain.connect(this.masterGain);

      const riverSrc = this._makeLoopedNoise(this.pinkNoiseBuf);
      const riverFilter = ctx.createBiquadFilter();
      riverFilter.type = 'bandpass';
      riverFilter.frequency.value = 980;
      riverFilter.Q.value = 1.1;
      this.riverGain = ctx.createGain();
      this.riverGain.gain.value = 0;
      riverSrc.connect(riverFilter);
      riverFilter.connect(this.riverGain);
      this.riverGain.connect(this.masterGain);

      // -----------------------------------------------------------------------
      // 4. MOTOR DEL COCHE (Multi-oscilador RPM + Filtro + Silbido Turbo)
      // -----------------------------------------------------------------------
      this.engineMaster = ctx.createGain();
      this.engineMaster.gain.value = 0;

      this.engineFilter = ctx.createBiquadFilter();
      this.engineFilter.type = 'lowpass';
      this.engineFilter.frequency.value = 260;
      this.engineFilter.Q.value = 2.2;

      this.engOscMain = ctx.createOscillator();
      this.engOscMain.type = 'sawtooth';
      this.engOscMain.frequency.value = 45;
      const mainMix = ctx.createGain();
      mainMix.gain.value = 0.42;

      this.engOscSub = ctx.createOscillator();
      this.engOscSub.type = 'triangle';
      this.engOscSub.frequency.value = 22.5;
      const subMix = ctx.createGain();
      subMix.gain.value = 0.52;

      this.engOscHarm = ctx.createOscillator();
      this.engOscHarm.type = 'sawtooth';
      this.engOscHarm.frequency.value = 90;
      this.engHarmGain = ctx.createGain();
      this.engHarmGain.gain.value = 0.14;

      this.engOscMain.connect(mainMix);
      this.engOscSub.connect(subMix);
      this.engOscHarm.connect(this.engHarmGain);
      mainMix.connect(this.engineFilter);
      subMix.connect(this.engineFilter);
      this.engHarmGain.connect(this.engineFilter);
      this.engineFilter.connect(this.engineMaster);
      this.engineMaster.connect(this.masterGain);

      this.engOscMain.start(0);
      this.engOscSub.start(0);
      this.engOscHarm.start(0);

      // Silbido de turbo
      this.turboOsc = ctx.createOscillator();
      this.turboOsc.type = 'sine';
      this.turboOsc.frequency.value = 1500;
      this.turboGain = ctx.createGain();
      this.turboGain.gain.value = 0;
      this.turboOsc.connect(this.turboGain);
      this.turboGain.connect(this.masterGain);
      this.turboOsc.start(0);

      // -----------------------------------------------------------------------
      // 5. CHIRRIDO DE NEUMÁTICOS AL DERRAPAR (2 resonadores estrechos)
      // -----------------------------------------------------------------------
      const driftSrc = this._makeLoopedNoise(this.whiteNoiseBuf);
      this.driftFilter1 = ctx.createBiquadFilter();
      this.driftFilter1.type = 'bandpass';
      this.driftFilter1.frequency.value = 1180;
      this.driftFilter1.Q.value = 9.5;

      this.driftFilter2 = ctx.createBiquadFilter();
      this.driftFilter2.type = 'bandpass';
      this.driftFilter2.frequency.value = 2240;
      this.driftFilter2.Q.value = 11.0;

      this.driftGain = ctx.createGain();
      this.driftGain.gain.value = 0;

      driftSrc.connect(this.driftFilter1);
      driftSrc.connect(this.driftFilter2);
      this.driftFilter1.connect(this.driftGain);
      this.driftFilter2.connect(this.driftGain);
      this.driftGain.connect(this.masterGain);
    }

    /**
     * Actualiza en tiempo real todas las capas continuas (clima, olas/río, motor y derrape).
     */
    update(dt, stateCtx) {
      this.elapsed += dt;
      if (!this.isReady() || !this.enabled || !stateCtx) return;

      const ctx = this.ctx;
      const now = ctx.currentTime;
      const w = stateCtx.weather || {};
      const water = stateCtx.waterProx || { seaDist: 999, riverDist: 999 };
      const camAlt = Math.max(0, stateCtx.cameraAltitude || 0);
      const inCockpit = Boolean(stateCtx.drivePose && stateCtx.drivePose.cameraMode === 'cockpit');
      const cockpitMuffle = inCockpit ? 0.42 : 1.0;

      // 1. VIENTO (velocidad real de Open-Meteo + ráfagas orgánicas + leve aumento con altura)
      const windKmh = Number.isFinite(w.windSpeedKmh) ? w.windSpeedKmh : 10;
      const windNorm = clamp(windKmh / 55.0, 0.04, 1.0);
      const altBoost = clamp(camAlt / 220.0, 0, 0.45);
      const gust = 0.72 + 0.28 * Math.sin(this.elapsed * 0.43) * Math.cos(this.elapsed * 0.27);
      const windLevel = clamp((0.03 + windNorm * 0.26 + altBoost * 0.08) * gust * cockpitMuffle, 0, 0.34);
      const windFreq = 220 + windNorm * 520 + altBoost * 180 + gust * 90;

      this.windGain.gain.setTargetAtTime(windLevel, now, 0.14);
      this.windFilter.frequency.setTargetAtTime(windFreq, now, 0.18);

      // 2. LLUVIA (sincronizada con rainIntensity real + amortiguación dentro de la cabina del coche)
      const rain = clamp(w.rainIntensity || 0, 0, 1);
      const rainLowLvl = rain > 0.02 ? (0.06 + rain * 0.30) * (inCockpit ? 0.65 : 1.0) : 0;
      const rainHighLvl = rain > 0.02 ? (0.02 + rain * 0.11) * (inCockpit ? 0.22 : 1.0) : 0;
      this.rainLowGain.gain.setTargetAtTime(rainLowLvl, now, 0.2);
      this.rainLowFilter.frequency.setTargetAtTime(inCockpit ? 620 : (1100 + rain * 900), now, 0.2);
      this.rainHighGain.gain.setTargetAtTime(rainHighLvl, now, 0.2);

      // 3. TRUENOS (disparados al detectar el flanco de subida de un relámpago de WeatherSystem)
      const flash = stateCtx.lightningFlash || 0;
      if (flash > 0.65 && this.prevFlash <= 0.65) {
        const delayMs = 320 + Math.random() * 1400; // retardo realista luz -> sonido
        const self = this;
        const tid = setTimeout(function () {
          self.playThunder(0.7 + Math.random() * 0.35);
        }, delayMs);
        this.pendingThunderTimers.push(tid);
        if (this.pendingThunderTimers.length > 6) this.pendingThunderTimers.shift();
      }
      this.prevFlash = flash;

      // 4. OLAS EN LA COSTA Y MURMULLO DE RÍO / LAGO
      const altFade = clamp(1.0 - Math.max(0, camAlt - 25) / 260, 0.12, 1.0);
      const seaDist = Number.isFinite(water.seaDist) ? water.seaDist : 999;
      const seaProx = clamp(1.0 - seaDist / 165.0, 0, 1);
      if (seaProx > 0.01) {
        // Ciclo de ola mediterránea (~7.5 s) + armónico de resaca
        const waveCycle = 0.5 + 0.5 * Math.sin(this.elapsed * 0.82);
        const swell = Math.pow(waveCycle, 1.7);
        const waveVol = seaProx * seaProx * (0.07 + swell * 0.22) * altFade * cockpitMuffle;
        const waveCut = 230 + swell * 760 + seaProx * 180;
        this.waveGain.gain.setTargetAtTime(waveVol, now, 0.12);
        this.waveFilter.frequency.setTargetAtTime(waveCut, now, 0.12);
      } else {
        this.waveGain.gain.setTargetAtTime(0, now, 0.25);
      }

      const riverDist = Number.isFinite(water.riverDist) ? water.riverDist : 999;
      const riverProx = clamp(1.0 - riverDist / 75.0, 0, 1);
      const riverVol = riverProx * riverProx * (0.08 + 0.025 * Math.sin(this.elapsed * 1.9)) * altFade * cockpitMuffle;
      this.riverGain.gain.setTargetAtTime(riverVol, now, 0.16);

      // 5. MOTOR DEL COCHE + TURBO + CHIRRIDO DE DERRAPE
      const dp = stateCtx.drivePose;
      if (dp && dp.inVehicle) {
        const rpm = clamp(dp.rpm || 850, 750, 7200);
        const rpmNorm = clamp((rpm - 800) / 5700, 0, 1);
        const speedKmh = Math.abs(dp.speedKmh || 0);

        // Detectar cambio de marcha para dar un pequeño corte/petardeo realista
        if (dp.gearLabel !== this.prevGear) {
          if (this.prevGear !== 'N' && dp.gearLabel !== 'N') {
            this.gearShiftDip = 0.16;
          }
          this.prevGear = dp.gearLabel;
        }
        if (this.gearShiftDip > 0) this.gearShiftDip = Math.max(0, this.gearShiftDip - dt);

        const baseFreq = 26 + rpmNorm * 135; // 26 Hz ralentí -> ~161 Hz alto régimen
        this.engOscMain.frequency.setTargetAtTime(baseFreq, now, 0.04);
        this.engOscSub.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.04);
        this.engOscHarm.frequency.setTargetAtTime(baseFreq * (dp.sprinting ? 2.02 : 1.5), now, 0.04);
        this.engHarmGain.gain.setTargetAtTime(0.08 + rpmNorm * 0.22 + (dp.sprinting ? 0.10 : 0), now, 0.05);

        const cutoff = (inCockpit ? 210 : 290) + rpmNorm * (inCockpit ? 880 : 1350) + (dp.sprinting ? 280 : 0);
        this.engineFilter.frequency.setTargetAtTime(cutoff, now, 0.05);

        const shiftAtten = this.gearShiftDip > 0 ? 0.62 : 1.0;
        const engVol = (0.10 + rpmNorm * 0.15 + (dp.sprinting ? 0.04 : 0)) * (inCockpit ? 0.78 : 1.0) * shiftAtten;
        this.engineMaster.gain.setTargetAtTime(engVol, now, 0.045);

        // Silbido de turbo al pulsar Shift
        const wantTurbo = Boolean(dp.sprinting && speedKmh > 12);
        this.turboOsc.frequency.setTargetAtTime(1250 + rpmNorm * 1350, now, 0.08);
        this.turboGain.gain.setTargetAtTime(wantTurbo ? 0.032 : 0, now, 0.09);

        // Chirrido de neumáticos al derrapar
        const driftAmt = dp.drifting ? clamp((speedKmh - 14) / 48, 0.15, 1.0) : 0;
        this.driftGain.gain.setTargetAtTime(driftAmt * (inCockpit ? 0.10 : 0.17), now, 0.05);
        if (driftAmt > 0.01) {
          const pitchMod = 1.0 + Math.sin(this.elapsed * 26) * 0.035 + driftAmt * 0.12;
          this.driftFilter1.frequency.setTargetAtTime(1140 * pitchMod, now, 0.04);
          this.driftFilter2.frequency.setTargetAtTime(2180 * pitchMod, now, 0.04);
        }
      } else {
        this.prevGear = 'N';
        this.engineMaster.gain.setTargetAtTime(0, now, 0.08);
        this.turboGain.gain.setTargetAtTime(0, now, 0.08);
        this.driftGain.gain.setTargetAtTime(0, now, 0.06);
      }
    }

    /**
     * Trueno procedural con retumbo grave y eco rodante.
     */
    playThunder(strength) {
      if (!this.isReady() || !this.enabled) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const s = clamp(strength || 0.9, 0.3, 1.2);
      const dur = 3.2 + Math.random() * 1.4;

      // Ruido marrón filtrado (crack inicial -> retumbo profundo)
      const noise = ctx.createBufferSource();
      noise.buffer = this.brownNoiseBuf;
      noise.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(340, now);
      filter.frequency.exponentialRampToValueAtTime(110, now + 0.55);
      filter.frequency.exponentialRampToValueAtTime(48, now + dur);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.68 * s, now + 0.07);
      gain.gain.exponentialRampToValueAtTime(0.28 * s, now + 0.65);
      gain.gain.linearRampToValueAtTime(0.36 * s, now + 1.15); // eco secundario
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);

      // Sub-grave sísmico
      const sub = ctx.createOscillator();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(64, now);
      sub.frequency.exponentialRampToValueAtTime(28, now + 1.6);
      const subGain = ctx.createGain();
      subGain.gain.setValueAtTime(0.001, now);
      subGain.gain.linearRampToValueAtTime(0.24 * s, now + 0.09);
      subGain.gain.exponentialRampToValueAtTime(0.001, now + 1.8);

      sub.connect(subGain);
      subGain.connect(this.masterGain);

      noise.start(now);
      noise.stop(now + dur + 0.05);
      sub.start(now);
      sub.stop(now + 1.85);
    }

    /**
     * Claxon bitono europeo realista (dos pulsaciones cortas "pi-pii").
     */
    playHorn() {
      if (!this.enabled) return;
      this.unlock();
      if (!this.isReady()) return;

      const ctx = this.ctx;
      const now = ctx.currentTime;
      const pulses = [
        { start: 0.0, dur: 0.13 },
        { start: 0.17, dur: 0.24 }
      ];

      for (let p = 0; p < pulses.length; p++) {
        const t0 = now + pulses[p].start;
        const t1 = t0 + pulses[p].dur;

        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        osc1.type = 'sawtooth';
        osc2.type = 'sawtooth';
        osc1.frequency.setValueAtTime(415, t0); // G#4
        osc2.frequency.setValueAtTime(523, t0); // C5

        const filt = ctx.createBiquadFilter();
        filt.type = 'bandpass';
        filt.frequency.value = 950;
        filt.Q.value = 1.4;

        const g = ctx.createGain();
        g.gain.setValueAtTime(0.001, t0);
        g.gain.linearRampToValueAtTime(0.18, t0 + 0.015);
        g.gain.setValueAtTime(0.17, t1 - 0.025);
        g.gain.exponentialRampToValueAtTime(0.001, t1);

        osc1.connect(filt);
        osc2.connect(filt);
        filt.connect(g);
        g.connect(this.masterGain);

        osc1.start(t0);
        osc2.start(t0);
        osc1.stop(t1 + 0.02);
        osc2.stop(t1 + 0.02);
      }
    }

    /**
     * Golpe de colisión de vehículo (edificio, árbol/roca u otro coche).
     */
    playImpact(speedMs, kind) {
      if (!this.isReady() || !this.enabled) return;
      const nowMs = Date.now();
      if (nowMs - this.lastImpactAt < 180) return;
      this.lastImpactAt = nowMs;

      const intensity = clamp((speedMs || 4) / 14.0, 0.18, 1.0);
      const ctx = this.ctx;
      const now = ctx.currentTime;

      // Golpe grave de carrocería
      const thud = ctx.createOscillator();
      thud.type = 'triangle';
      thud.frequency.setValueAtTime(kind === 'car' ? 115 : 92, now);
      thud.frequency.exponentialRampToValueAtTime(32, now + 0.18);

      const thudG = ctx.createGain();
      thudG.gain.setValueAtTime(0.42 * intensity, now);
      thudG.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

      thud.connect(thudG);
      thudG.connect(this.masterGain);
      thud.start(now);
      thud.stop(now + 0.24);

      // Crujido metálico/superficie breve
      const crunch = ctx.createBufferSource();
      crunch.buffer = this.whiteNoiseBuf;
      const filt = ctx.createBiquadFilter();
      filt.type = 'bandpass';
      filt.frequency.value = kind === 'car' ? 1650 : 950;
      filt.Q.value = 1.2;

      const cG = ctx.createGain();
      cG.gain.setValueAtTime(0.28 * intensity, now);
      cG.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

      crunch.connect(filt);
      filt.connect(cG);
      cG.connect(this.masterGain);
      crunch.start(now, Math.random() * 1.5, 0.16);
    }

    /**
     * Paso en 1ª persona adaptado a la superficie (asfalto, arena, agua o arbusto).
     */
    playFootstep(surface, sprinting) {
      if (!this.isReady() || !this.enabled) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const vol = sprinting ? 0.15 : 0.095;

      const src = ctx.createBufferSource();
      src.buffer = surface === 'water' ? this.pinkNoiseBuf : this.whiteNoiseBuf;
      const filt = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      let dur = 0.075;
      if (surface === 'water') {
        filt.type = 'bandpass';
        filt.frequency.setValueAtTime(1100 + Math.random() * 450, now);
        filt.Q.value = 1.1;
        dur = 0.16;
      } else if (surface === 'sand') {
        filt.type = 'bandpass';
        filt.frequency.setValueAtTime(650 + Math.random() * 200, now);
        filt.Q.value = 0.9;
        dur = 0.11;
      } else if (surface === 'bush') {
        filt.type = 'highpass';
        filt.frequency.setValueAtTime(2200 + Math.random() * 600, now);
        dur = 0.12;
      } else if (surface === 'snow') {
        // Crujido de nieve fresca
        filt.type = 'bandpass';
        filt.frequency.setValueAtTime(1650 + Math.random() * 550, now);
        filt.Q.value = 0.75;
        dur = 0.135;
      } else if (surface === 'ice') {
        // Raspado agudo y breve sobre hielo
        filt.type = 'highpass';
        filt.frequency.setValueAtTime(3200 + Math.random() * 900, now);
        dur = 0.08;
      } else {
        // Asfalto / acera: tacón breve y limpio
        filt.type = 'bandpass';
        filt.frequency.setValueAtTime(820 + Math.random() * 260, now);
        filt.Q.value = 1.8;
        dur = 0.065;
      }

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(vol, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

      src.connect(filt);
      filt.connect(gain);
      gain.connect(this.masterGain);
      src.start(now, Math.random() * 2.0, dur + 0.02);
    }

    /**
     * Sonido suave al aterrizar tras un salto.
     */
    playLand(impactVel) {
      if (!this.isReady() || !this.enabled) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const s = clamp(Math.abs(impactVel || 4) / 10.0, 0.2, 1.0);

      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(86, now);
      osc.frequency.exponentialRampToValueAtTime(36, now + 0.12);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.20 * s, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.15);
    }
  }

  GW.World = GW.World || {};
  GW.World.AudioEngine = AudioEngine;
})(window.GeoWorld = window.GeoWorld || {});
