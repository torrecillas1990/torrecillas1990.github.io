export class Oscilloscope {
  constructor(canvas, readoutEl) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.readoutEl = readoutEl;

    this.maxSamples = 220;
    this.samples = []; // { v, iMa, pMw }
    this.targetCompId = null;
    this.paused = false;
  }

  setTarget(compId) {
    if (this.targetCompId !== compId) {
      this.targetCompId = compId;
      this.samples = [];
    }
  }

  clear() {
    this.samples = [];
  }

  sample(world) {
    if (this.paused) return;
    const comp = this.targetCompId != null ? world.getComponent(this.targetCompId) : null;
    if (!comp) return;

    this.samples.push({
      v: comp.voltageDrop || 0,
      iMa: (comp.current || 0) * 1000,
      pMw: (comp.power || 0) * 1000
    });
    if (this.samples.length > this.maxSamples) {
      this.samples.shift();
    }
  }

  render(world) {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const comp = this.targetCompId != null ? world.getComponent(this.targetCompId) : null;

    ctx.fillStyle = '#070d19';
    ctx.fillRect(0, 0, w, h);

    // Rejilla tipo osciloscopio
    ctx.strokeStyle = 'rgba(51, 65, 85, 0.45)';
    ctx.lineWidth = 1;
    const cols = 8;
    const rows = 4;
    for (let i = 1; i < cols; i++) {
      const x = Math.round((w / cols) * i) + 0.5;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let j = 1; j < rows; j++) {
      const y = Math.round((h / rows) * j) + 0.5;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Línea de 0
    const midY = Math.round(h / 2) + 0.5;
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
    ctx.beginPath();
    ctx.moveTo(0, midY);
    ctx.lineTo(w, midY);
    ctx.stroke();

    if (!comp) {
      this.readoutEl.innerHTML = '<span style="color:#94a3b8">Selecciona un componente eléctrico</span>';
      return;
    }

    const last = this.samples[this.samples.length - 1] || {
      v: comp.voltageDrop || 0,
      iMa: (comp.current || 0) * 1000,
      pMw: (comp.power || 0) * 1000
    };

    this.readoutEl.innerHTML = `
      <span class="scope-name">${comp.name}</span>
      <span class="scope-v">V: ${last.v.toFixed(2)} V</span>
      <span class="scope-i">I: ${last.iMa.toFixed(1)} mA</span>
      <span class="scope-p">P: ${last.pMw.toFixed(0)} mW</span>
    `;

    if (this.samples.length < 2) return;

    // Auto-escala independiente por canal
    let maxV = 1.0;
    let maxI = 5.0;
    for (const s of this.samples) {
      maxV = Math.max(maxV, Math.abs(s.v) * 1.25);
      maxI = Math.max(maxI, Math.abs(s.iMa) * 1.25);
    }

    const drawTrace = (getter, maxVal, color) => {
      ctx.beginPath();
      const stepX = w / (this.maxSamples - 1);
      const offset = this.maxSamples - this.samples.length;
      for (let i = 0; i < this.samples.length; i++) {
        const x = (i + offset) * stepX;
        const norm = Math.max(-1, Math.min(1, getter(this.samples[i]) / maxVal));
        const y = h / 2 - norm * (h * 0.44);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.8;
      ctx.stroke();
    };

    drawTrace((s) => s.v, maxV, '#38bdf8');
    drawTrace((s) => s.iMa, maxI, '#f59e0b');

    // Etiquetas de escala
    ctx.font = '10px ui-monospace, monospace';
    ctx.fillStyle = '#38bdf8';
    ctx.fillText(`±${maxV.toFixed(1)}V`, 6, 12);
    ctx.fillStyle = '#f59e0b';
    ctx.fillText(`±${maxI.toFixed(0)}mA`, 6, h - 5);
  }
}