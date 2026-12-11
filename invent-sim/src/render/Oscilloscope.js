// Osciloscopio Digital (DSO) de 2 canales con búfer circular,
// trigger por flanco con interpolación sub-muestra, pausa automática (Single)
// y selector de base de tiempos.

const SCOPE_BUF_CAP = 1440; // 24 s a 60 Hz
const SCOPE_DIVS_X = 8;
const SCOPE_DIVS_Y = 4;
const SCOPE_PRE_TRIG = 0.2; // Punto de trigger al 20% desde la izquierda

export class Oscilloscope {
  constructor(canvas, readoutEl, callbacks = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.readoutEl = readoutEl;
    this.onStatusChange = callbacks.onStatusChange || null;
    this.onAutoPause = callbacks.onAutoPause || null;

    this.sampleRate = 60;
    this.secPerDiv = 0.25; // 250 ms/div -> ventana de 2.0 s

    this.channels = [
      { id: 'ch1', compId: null, metric: 'v', color: '#38bdf8', enabled: true, autoFollow: true },
      { id: 'ch2', compId: null, metric: 'i', color: '#f59e0b', enabled: true, autoFollow: false }
    ];

    // Trigger y captura
    this.triggerMode = 'auto';      // 'auto' | 'normal' | 'single'
    this.triggerSlope = 'rising';   // 'off' | 'rising' | 'falling'
    this.triggerSource = 0;         // 0 = CH1, 1 = CH2
    this.triggerLevel = 0.0;        // En V o mA según el canal fuente

    this.paused = false;
    this.singleState = 'idle';      // 'idle' | 'armed' | 'captured'
    this.armedAt = 0;
    this.pendingTrigger = null;     // { idx, frac }
    this.capturedTrigger = null;    // { idx, frac }
    this.lastNormalTrigger = null;  // { idx, frac }
    this.status = 'AUTO';

    // Búfer circular sin asignaciones por frame
    this.buf = [
      new Float32Array(SCOPE_BUF_CAP),
      new Float32Array(SCOPE_BUF_CAP)
    ];
    this.totalSamples = 0;
  }

  // Compatible con llamadas previas (sigue selección en CH1 si autoFollow está activo)
  setTarget(compId) {
    if (!this.channels[0].autoFollow) return;
    if (this.channels[0].compId !== compId) {
      this.channels[0].compId = compId;
      this.clear();
    }
  }

  configureChannel(chIndex, { compId, metric, enabled, autoFollow } = {}) {
    const ch = this.channels[chIndex];
    if (!ch) return;
    if (compId !== undefined) ch.compId = compId;
    if (metric !== undefined) ch.metric = metric;
    if (enabled !== undefined) ch.enabled = enabled;
    if (autoFollow !== undefined) ch.autoFollow = autoFollow;
    this.clear();
  }

  setTimebase(secPerDiv) {
    this.secPerDiv = Math.max(0.05, Math.min(2.0, secPerDiv));
  }

  setTrigger({ mode, slope, source, level } = {}) {
    if (slope !== undefined) this.triggerSlope = slope;
    if (source !== undefined) this.triggerSource = source === 1 ? 1 : 0;
    if (level !== undefined && Number.isFinite(level)) this.triggerLevel = level;
    if (mode !== undefined) {
      this.triggerMode = mode;
      if (mode === 'single') {
        if (this.triggerSlope === 'off') this.triggerSlope = 'rising';
        this.armSingle();
      } else {
        this.singleState = 'idle';
        this.pendingTrigger = null;
        this.capturedTrigger = null;
        this.paused = false;
      }
    }
    this.emitStatus();
  }

  armSingle() {
    if (this.triggerSlope === 'off') this.triggerSlope = 'rising';
    this.triggerMode = 'single';
    this.singleState = 'armed';
    this.armedAt = this.totalSamples;
    this.pendingTrigger = null;
    this.capturedTrigger = null;
    this.paused = false;
    this.status = 'ARMADO';
    this.emitStatus();
  }

  togglePause() {
    if (this.triggerMode === 'single' && this.singleState === 'captured') {
      this.armSingle();
      return;
    }
    this.paused = !this.paused;
    this.status = this.paused ? 'PAUSA' : this.triggerMode.toUpperCase();
    this.emitStatus();
  }

  clear() {
    this.totalSamples = 0;
    this.pendingTrigger = null;
    this.capturedTrigger = null;
    this.lastNormalTrigger = null;
    if (this.triggerMode === 'single') {
      this.singleState = 'armed';
      this.armedAt = 0;
      this.paused = false;
      this.status = 'ARMADO';
    } else {
      this.status = this.paused ? 'PAUSA' : this.triggerMode.toUpperCase();
    }
    this.emitStatus();
  }

  emitStatus() {
    if (this.onStatusChange) {
      this.onStatusChange({
        status: this.status,
        paused: this.paused,
        triggerMode: this.triggerMode,
        singleState: this.singleState
      });
    }
  }

  getWindowSamples() {
    return Math.max(12, Math.min(SCOPE_BUF_CAP - 4, Math.round(this.secPerDiv * SCOPE_DIVS_X * this.sampleRate)));
  }

  readChannelValue(world, ch) {
    if (!ch.enabled || ch.compId == null) return 0;
    const comp = world.getComponent(ch.compId);
    if (!comp) return 0;
    return ch.metric === 'i' ? (comp.current || 0) * 1000 : (comp.voltageDrop || 0);
  }

  checkEdge(srcIdx, k) {
    const vPrev = this.buf[srcIdx][(k - 1) % SCOPE_BUF_CAP];
    const vCurr = this.buf[srcIdx][k % SCOPE_BUF_CAP];
    const lvl = this.triggerLevel;

    if (this.triggerSlope === 'rising' && vPrev < lvl && vCurr >= lvl) {
      const denom = vCurr - vPrev;
      return denom > 1e-9 ? (lvl - vPrev) / denom : 0;
    }
    if (this.triggerSlope === 'falling' && vPrev > lvl && vCurr <= lvl) {
      const denom = vCurr - vPrev;
      return Math.abs(denom) > 1e-9 ? (lvl - vPrev) / denom : 0;
    }
    return null;
  }

  sample(world) {
    if (this.paused) return;

    const v0 = this.readChannelValue(world, this.channels[0]);
    const v1 = this.readChannelValue(world, this.channels[1]);

    const idx = this.totalSamples;
    const slot = idx % SCOPE_BUF_CAP;
    this.buf[0][slot] = v0;
    this.buf[1][slot] = v1;
    this.totalSamples++;

    // Gestión de disparo y pausa automática en modo Single
    if (this.triggerMode === 'single' && this.singleState === 'armed' && this.triggerSlope !== 'off') {
      const srcIdx = this.triggerSource;
      if (this.pendingTrigger === null && idx > this.armedAt && idx > 0) {
        const frac = this.checkEdge(srcIdx, idx);
        if (frac !== null) {
          this.pendingTrigger = { idx, frac };
          this.status = 'CAPTURANDO';
          this.emitStatus();
        }
      }

      if (this.pendingTrigger !== null) {
        const winN = this.getWindowSamples();
        const postN = winN - Math.floor(winN * SCOPE_PRE_TRIG);
        if (this.totalSamples - 1 >= this.pendingTrigger.idx + postN - 1) {
          this.capturedTrigger = { ...this.pendingTrigger };
          this.pendingTrigger = null;
          this.singleState = 'captured';
          this.paused = true;
          this.status = 'AUTO-PAUSA';
          this.emitStatus();
          if (this.onAutoPause) this.onAutoPause();
        }
      }
    }
  }

  resolveViewWindow() {
    const winN = this.getWindowSamples();
    const preN = Math.floor(winN * SCOPE_PRE_TRIG);
    const postN = winN - preN;
    const oldest = Math.max(0, this.totalSamples - SCOPE_BUF_CAP);
    const newest = this.totalSamples - 1;

    if (this.totalSamples < 2) {
      return { startIdx: 0, count: 0, winN, frac: 0, triggered: false };
    }

    // 1. Ventana congelada de captura Single (permite zoom de base de tiempos post-disparo)
    if (this.triggerMode === 'single' && this.capturedTrigger) {
      const idealStart = this.capturedTrigger.idx - preN;
      const startIdx = Math.max(oldest, Math.min(idealStart, Math.max(oldest, newest - winN + 1)));
      const count = Math.min(winN, newest - startIdx + 1);
      return { startIdx, count, winN, frac: this.capturedTrigger.frac, triggered: true };
    }

    // 2. Sin trigger o pausado manualmente -> vista libre más reciente
    if (this.triggerSlope === 'off' || (this.paused && this.triggerMode !== 'normal')) {
      const count = Math.min(winN, this.totalSamples - oldest);
      const startIdx = newest - count + 1;
      if (!this.paused) this.status = 'ROLL';
      return { startIdx, count, winN, frac: 0, triggered: false };
    }

    // 3. Búsqueda de flanco más reciente con margen completo [preN, postN]
    const minT = Math.max(oldest + preN, oldest + 1);
    const maxT = newest - postN + 1;
    let found = null;

    if (maxT >= minT) {
      const srcIdx = this.triggerSource;
      for (let k = maxT; k >= minT; k--) {
        const frac = this.checkEdge(srcIdx, k);
        if (frac !== null) {
          found = { idx: k, frac };
          break;
        }
      }
    }

    if (found) {
      this.lastNormalTrigger = found;
      if (this.triggerMode !== 'single') this.status = 'TRIG';
      return { startIdx: found.idx - preN, count: winN, winN, frac: found.frac, triggered: true };
    }

    // 4. Si no hay flanco todavía
    if (this.triggerMode === 'normal') {
      this.status = 'ESPERANDO';
      if (this.lastNormalTrigger && this.lastNormalTrigger.idx - preN >= oldest) {
        const startIdx = this.lastNormalTrigger.idx - preN;
        const count = Math.min(winN, newest - startIdx + 1);
        return { startIdx, count, winN, frac: this.lastNormalTrigger.frac, triggered: true };
      }
      return { startIdx: oldest, count: 0, winN, frac: 0, triggered: false };
    }

    // Modo Auto o Single esperando: mostrar rodaje en vivo
    if (this.triggerMode === 'auto') this.status = 'AUTO';
    const count = Math.min(winN, this.totalSamples - oldest);
    return { startIdx: newest - count + 1, count, winN, frac: 0, triggered: false };
  }

  render(world) {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const halfH = h * 0.5;
    const usableHalfH = h * 0.44;

    ctx.fillStyle = '#070d19';
    ctx.fillRect(0, 0, w, h);

    // Rejilla 8×4 divisiones
    ctx.strokeStyle = 'rgba(51, 65, 85, 0.45)';
    ctx.lineWidth = 1;
    for (let i = 1; i < SCOPE_DIVS_X; i++) {
      const x = Math.round((w / SCOPE_DIVS_X) * i) + 0.5;
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    for (let j = 1; j < SCOPE_DIVS_Y; j++) {
      const y = Math.round((h / SCOPE_DIVS_Y) * j) + 0.5;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }

    // Eje central 0
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
    ctx.beginPath(); ctx.moveTo(0, Math.round(halfH) + 0.5); ctx.lineTo(w, Math.round(halfH) + 0.5); ctx.stroke();

    const ch0 = this.channels[0];
    const ch1 = this.channels[1];
    const c0 = ch0.enabled && ch0.compId != null ? world.getComponent(ch0.compId) : null;
    const c1 = ch1.enabled && ch1.compId != null ? world.getComponent(ch1.compId) : null;

    const view = this.resolveViewWindow();
    const { startIdx, count, winN, frac, triggered } = view;

    // Estadísticas por canal sobre la ventana visible
    const stats = [
      this.computeStats(0, startIdx, count, c0),
      this.computeStats(1, startIdx, count, c1)
    ];

    // Auto-escala vertical (compartida si ambos canales miden la misma magnitud)
    const sameUnit = Boolean(c0 && c1 && ch0.metric === ch1.metric);
    const trigMargin = (idx) => (this.triggerSlope !== 'off' && this.triggerSource === idx)
      ? Math.abs(this.triggerLevel) * 1.15 : 0;

    let maxVal0 = Math.max(ch0.metric === 'i' ? 5 : 1, stats[0].peak, trigMargin(0));
    let maxVal1 = Math.max(ch1.metric === 'i' ? 5 : 1, stats[1].peak, trigMargin(1));

    if (sameUnit) {
      const shared = scopeNiceRange(Math.max(maxVal0, maxVal1));
      maxVal0 = shared;
      maxVal1 = shared;
    } else {
      maxVal0 = scopeNiceRange(maxVal0);
      maxVal1 = scopeNiceRange(maxVal1);
    }

    const ranges = [maxVal0, maxVal1];

    // Guías visuales de Trigger (posición horizontal y nivel umbral)
    if (this.triggerSlope !== 'off') {
      const srcIdx = this.triggerSource;
      const srcCh = this.channels[srcIdx];
      const trigX = Math.round(w * SCOPE_PRE_TRIG) + 0.5;
      const normY = Math.max(-1, Math.min(1, this.triggerLevel / ranges[srcIdx]));
      const trigY = Math.round(halfH - normY * usableHalfH) + 0.5;

      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1;

      // Línea vertical de instante T=0
      ctx.strokeStyle = triggered ? 'rgba(34, 197, 94, 0.55)' : 'rgba(148, 163, 184, 0.35)';
      ctx.beginPath(); ctx.moveTo(trigX, 0); ctx.lineTo(trigX, h); ctx.stroke();

      // Línea horizontal de umbral de disparo
      ctx.strokeStyle = srcCh.color;
      ctx.globalAlpha = 0.65;
      ctx.beginPath(); ctx.moveTo(0, trigY); ctx.lineTo(w, trigY); ctx.stroke();
      ctx.restore();

      // Triángulo indicador en el borde izquierdo
      ctx.fillStyle = srcCh.color;
      ctx.beginPath();
      ctx.moveTo(0, trigY - 4);
      ctx.lineTo(7, trigY);
      ctx.lineTo(0, trigY + 4);
      ctx.closePath();
      ctx.fill();
    }

    // Dibujar trazas CH1 y CH2
    if (count >= 2) {
      const stepX = w / (winN - 1);
      const xOffset = triggered ? -frac * stepX : (winN - count) * stepX;

      [0, 1].forEach((chIdx) => {
        const comp = chIdx === 0 ? c0 : c1;
        if (!comp) return;
        const ch = this.channels[chIdx];
        const maxV = ranges[chIdx];

        ctx.beginPath();
        for (let i = 0; i < count; i++) {
          const val = this.buf[chIdx][(startIdx + i) % SCOPE_BUF_CAP];
          const x = xOffset + i * stepX;
          const norm = Math.max(-1.05, Math.min(1.05, val / maxV));
          const y = halfH - norm * usableHalfH;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = ch.color;
        ctx.lineWidth = 1.8;
        ctx.stroke();
      });
    }

    // Etiquetas de escala sobre el canvas
    ctx.font = '10px ui-monospace, SFMono-Regular, monospace';
    if (c0) {
      const u0 = ch0.metric === 'i' ? 'mA' : 'V';
      ctx.fillStyle = ch0.color;
      ctx.textAlign = 'left';
      ctx.fillText(`CH1 ${(ranges[0] / 2).toFixed(ranges[0] < 4 ? 2 : 1)}${u0}/div`, 10, 12);
    }
    if (c1) {
      const u1 = ch1.metric === 'i' ? 'mA' : 'V';
      ctx.fillStyle = ch1.color;
      ctx.textAlign = 'right';
      ctx.fillText(`CH2 ${(ranges[1] / 2).toFixed(ranges[1] < 4 ? 2 : 1)}${u1}/div`, w - 6, 12);
    }

    // Base de tiempos en esquina inferior derecha
    const tbTxt = this.secPerDiv < 1
      ? `${Math.round(this.secPerDiv * 1000)}ms/div`
      : `${this.secPerDiv.toFixed(1)}s/div`;
    ctx.fillStyle = '#94a3b8';
    ctx.textAlign = 'right';
    ctx.fillText(tbTxt, w - 6, h - 5);

    // Lecturas numéricas inferiores
    this.renderReadout(c0, c1, stats);
    this.emitStatus();
  }

  computeStats(chIdx, startIdx, count, comp) {
    if (!comp || count === 0) return { last: 0, min: 0, max: 0, vpp: 0, peak: 0 };
    let min = Infinity;
    let max = -Infinity;
    let last = 0;
    for (let i = 0; i < count; i++) {
      const v = this.buf[chIdx][(startIdx + i) % SCOPE_BUF_CAP];
      if (v < min) min = v;
      if (v > max) max = v;
      last = v;
    }
    return { last, min, max, vpp: max - min, peak: Math.max(Math.abs(min), Math.abs(max)) };
  }

  renderReadout(c0, c1, stats) {
    if (!c0 && !c1) {
      this.readoutEl.innerHTML = '<span style="color:#94a3b8">Asigna al menos un componente en CH1 o CH2</span>';
      return;
    }
    const fmtRow = (idx, comp) => {
      if (!comp) return '';
      const ch = this.channels[idx];
      const st = stats[idx];
      const unit = ch.metric === 'i' ? 'mA' : 'V';
      const dec = ch.metric === 'i' ? 1 : 2;
      const cls = idx === 0 ? 'scope-v' : 'scope-i';
      return `
        <div class="scope-ch-line ${cls}">
          <span>CH${idx + 1} · ${comp.name}</span>
          <span>${st.last.toFixed(dec)}${unit} <small>(pp ${st.vpp.toFixed(dec)})</small></span>
        </div>`;
    };
    this.readoutEl.innerHTML = fmtRow(0, c0) + fmtRow(1, c1);
  }
}

// Redondeo limpio a pasos 1-2-5 para lectura tipo osciloscopio real
function scopeNiceRange(rawMax) {
  const target = Math.max(0.2, rawMax * 1.15);
  const exp = Math.floor(Math.log10(target));
  const base = Math.pow(10, exp);
  const norm = target / base;
  if (norm <= 1) return 1 * base;
  if (norm <= 2) return 2 * base;
  if (norm <= 5) return 5 * base;
  return 10 * base;
}