import { getMaterial } from '../core/Materials.js';
import { getPinOffsets } from '../core/World.js';
import { FLUID_TYPES } from '../solvers/FluidPBF.js';

export class Renderer2D {
  constructor(canvas, camera) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.camera = camera;
    this.showVectors = false;
    this.flowPhase = 0;
	this.showMagField = true;
  }

  render(world, selection, toolPreview, hoveredPin = null, magnetism = null) {
    const ctx = this.ctx;
    const dpr = window.devicePixelRatio || 1;
    const w = this.camera.width;
    const h = this.camera.height;
    this.flowPhase = (this.flowPhase + 0.016) % 1000;

    ctx.save();
    ctx.scale(dpr, dpr);

    ctx.fillStyle = '#0b1120';
    ctx.fillRect(0, 0, w, h);
    this.drawGrid(ctx);

    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.scale(this.camera.zoom, this.camera.zoom);
    ctx.translate(-this.camera.x, -this.camera.y);
	
	// 0. Líneas de campo magnético B (detrás de piezas y circuitos)
    if (this.showMagField && magnetism) {
      this.drawMagneticField(ctx, world, magnetism);
    }
	
	// 0.5 Partículas de fluido (agua y aceite)
    if (world.particles.length > 0) {
      this.drawFluids(ctx, world.particles);
    }

    // 1. Cuerpos mecánicos
	for (const body of world.bodies) {
      this.drawBody(ctx, body, selection?.kind === 'body' && selection.id === body.id);
    }
	
	// 2. Puntos de engrane
    for (const m of world.gearMeshes) {
      ctx.beginPath();
      ctx.arc(m.contactX, m.contactY, 0.045, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(56, 189, 248, 0.75)';
      ctx.fill();
    }
	
	// 3. Uniones mecánicas
    for (const joint of world.joints) {
      this.drawJoint(ctx, world, joint, selection?.kind === 'joint' && selection.id === joint.id);
    }
	
	// 3.5 Líneas de acoplamiento mecánico (Motor DC / Solenoide -> pieza vinculada)
	this.drawMechanicalLinks(ctx, world);
	
	// 3.8 Emisores de fluido
    for (const em of world.emitters) {
      this.drawEmitter(ctx, em, selection?.kind === 'emitter' && selection.id === em.id);
    }
	
	// 4. Cables eléctricos
    for (const wire of world.wires) {
      this.drawWire(ctx, world, wire, selection?.kind === 'wire' && selection.id === wire.id);
    }
	
	// 5. Componentes eléctricos
    for (const comp of world.components) {
      this.drawComponent(ctx, comp, selection?.kind === 'component' && selection.id === comp.id, hoveredPin);
    }
    if (this.showVectors) this.drawVectors(ctx, world);
    if (toolPreview) this.drawToolPreview(ctx, toolPreview);

    ctx.restore(); // restaura transformación de cámara
    ctx.restore(); // restaura ctx.scale(dpr, dpr)
  }

  drawGrid(ctx) {
    const cam = this.camera;
    const step = cam.gridStep;
    const pxStep = step * cam.zoom;
    const majorEvery = 4;

    const topLeft = cam.screenToWorld(0, 0);
    const bottomRight = cam.screenToWorld(cam.width, cam.height);
    const startX = Math.floor(topLeft.x / step) * step;
    const startY = Math.floor(topLeft.y / step) * step;

    ctx.lineWidth = 1;
    for (let x = startX; x <= bottomRight.x; x += step) {
      const sx = Math.round(cam.worldToScreen(x, 0).x) + 0.5;
      const isAxis = Math.abs(x) < 1e-4;
      const isMajor = Math.round(x / step) % majorEvery === 0;
      if (pxStep < 14 && !isMajor) continue;
      ctx.strokeStyle = isAxis ? 'rgba(56,189,248,0.35)' : isMajor ? 'rgba(51,65,85,0.55)' : 'rgba(30,41,59,0.45)';
      ctx.beginPath(); ctx.moveTo(sx, 0); ctx.lineTo(sx, cam.height); ctx.stroke();
    }
    for (let y = startY; y <= bottomRight.y; y += step) {
      const sy = Math.round(cam.worldToScreen(0, y).y) + 0.5;
      const isAxis = Math.abs(y) < 1e-4;
      const isMajor = Math.round(y / step) % majorEvery === 0;
      if (pxStep < 14 && !isMajor) continue;
      ctx.strokeStyle = isAxis ? 'rgba(56,189,248,0.35)' : isMajor ? 'rgba(51,65,85,0.55)' : 'rgba(30,41,59,0.45)';
      ctx.beginPath(); ctx.moveTo(0, sy); ctx.lineTo(cam.width, sy); ctx.stroke();
    }
  }

  // --- RENDERIZADO ELÉCTRICO ---
  drawWire(ctx, world, wire, isSelected) {
    const ep = world.getWireEndpoints(wire);
    if (!ep) return;
    const { pA, pB } = ep;
    const lw = 2.4 / this.camera.zoom;

    const v = wire.voltage || 0;
    let wireColor = '#64748b';
    if (v > 0.3) wireColor = '#22c55e';
    if (v > 4.0) wireColor = '#f59e0b';
    if (v < -0.3) wireColor = '#ef4444';

    ctx.beginPath();
    ctx.moveTo(pA.x, pA.y);
    ctx.lineTo(pB.x, pB.y);
    ctx.strokeStyle = isSelected ? '#38bdf8' : wireColor;
    ctx.lineWidth = isSelected ? lw * 1.9 : lw * 1.2;
    ctx.lineCap = 'round';
    ctx.stroke();

    const curr = wire.current || 0;
    const absI = Math.abs(curr);
    if (absI > 0.0003) {
      const dx = pB.x - pA.x;
      const dy = pB.y - pA.y;
      const len = Math.hypot(dx, dy);
      if (len > 0.05) {
        const spacing = 0.16;
        const speed = (0.18 + Math.log10(1 + absI * 120) * 0.45) * Math.sign(curr);
        const rawOffset = (this.flowPhase * speed) % spacing;
        const startOffset = rawOffset < 0 ? rawOffset + spacing : rawOffset;
        ctx.fillStyle = '#fef08a';
        for (let d = startOffset; d < len; d += spacing) {
          const t = d / len;
          ctx.beginPath();
          ctx.arc(pA.x + dx * t, pA.y + dy * t, 0.022, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  drawComponent(ctx, c, isSelected, hoveredPin) {
    const lw = 1.8 / this.camera.zoom;
    const pinOffsets = getPinOffsets(c.type);

    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.angle);

    // Marco de selección adaptado a 2 o 3 pines
    if (isSelected) {
      ctx.strokeStyle = '#38bdf8';
      ctx.fillStyle = 'rgba(56, 189, 248, 0.12)';
      ctx.lineWidth = lw;
      ctx.beginPath();
      if (c.type === 'npn' || c.type === 'opamp' || c.type === 'logic_gate') {
        ctx.roundRect(-0.29, -0.29, 0.58, 0.58, 0.06);
      } else if (c.type === 'potentiometer') {
        ctx.roundRect(-0.29, -0.29, 0.58, 0.45, 0.06);
      } else if (c.type === 'gnd') {
        ctx.roundRect(-0.18, -0.28, 0.36, 0.44, 0.05);
      } else {
        ctx.roundRect(-0.29, -0.17, 0.58, 0.34, 0.05);
      }
      ctx.fill();
      ctx.stroke();
    }

    // Patillas estándar solo para componentes horizontales de 2 pines
    if (!['npn', 'opamp', 'logic_gate', 'gnd'].includes(c.type)) {
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = lw * 1.2;
      ctx.beginPath();
      ctx.moveTo(-0.25, 0); ctx.lineTo(-0.12, 0);
      ctx.moveTo(0.12, 0);  ctx.lineTo(0.25, 0);
      ctx.stroke();
    }

    if (c.type === 'battery') {
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = lw * 1.5;
      ctx.beginPath(); ctx.moveTo(-0.06, -0.13); ctx.lineTo(-0.06, 0.13); ctx.stroke();

      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = lw * 3.0;
      ctx.beginPath(); ctx.moveTo(0.06, -0.07); ctx.lineTo(0.06, 0.07); ctx.stroke();

      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = lw * 1.2;
      ctx.beginPath();
      ctx.moveTo(-0.12, 0); ctx.lineTo(-0.06, 0);
      ctx.moveTo(0.06, 0);  ctx.lineTo(0.12, 0);
      ctx.stroke();

      this.drawMiniLabel(ctx, '+', -0.14, -0.10, '#fbbf24');
      this.drawMiniLabel(ctx, '−', 0.14, -0.10, '#94a3b8');
      this.drawMiniLabel(ctx, `${c.voltage}V`, 0, 0.21, '#e2e8f0');

    } else if (c.type === 'ac_source') {
      // Círculo generador AC con icono de onda en vivo
      ctx.beginPath();
      ctx.arc(0, 0, 0.12, 0, Math.PI * 2);
      ctx.fillStyle = '#0f172a';
      ctx.fill();
      ctx.strokeStyle = '#a78bfa';
      ctx.lineWidth = lw * 1.3;
      ctx.stroke();

      ctx.beginPath();
      ctx.strokeStyle = '#c4b5fd';
      ctx.lineWidth = lw * 1.1;
      if (c.waveform === 'square') {
        ctx.moveTo(-0.07, 0.03);
        ctx.lineTo(-0.07, -0.04);
        ctx.lineTo(0, -0.04);
        ctx.lineTo(0, 0.04);
        ctx.lineTo(0.07, 0.04);
        ctx.lineTo(0.07, -0.03);
      } else if (c.waveform === 'triangle') {
        ctx.moveTo(-0.07, 0.02);
        ctx.lineTo(-0.03, -0.05);
        ctx.lineTo(0.03, 0.05);
        ctx.lineTo(0.07, -0.02);
      } else {
        ctx.moveTo(-0.07, 0);
        ctx.bezierCurveTo(-0.035, -0.08, -0.005, -0.08, 0, 0);
        ctx.bezierCurveTo(0.005, 0.08, 0.035, 0.08, 0.07, 0);
      }
      ctx.stroke();

      this.drawMiniLabel(ctx, '~', -0.16, -0.10, '#c4b5fd');
      this.drawMiniLabel(ctx, `${c.amplitude}V ${c.frequency}Hz`, 0, 0.21, '#ddd6fe');

    } else if (c.type === 'resistor') {
      const heat = Math.max(0, Math.min(1, (c.temperature - 45) / 140));
      ctx.fillStyle = heat > 0.1 ? `rgba(239, 68, 68, ${0.25 + heat * 0.6})` : '#334155';
      ctx.strokeStyle = heat > 0.2 ? '#f97316' : '#cbd5e1';
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.roundRect(-0.14, -0.075, 0.28, 0.15, 0.03);
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(-0.12, 0);
      ctx.lineTo(-0.08, -0.045); ctx.lineTo(-0.04, 0.045);
      ctx.lineTo(0, -0.045);     ctx.lineTo(0.04, 0.045);
      ctx.lineTo(0.08, -0.045);  ctx.lineTo(0.12, 0);
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = lw * 0.9;
      ctx.stroke();

      this.drawMiniLabel(ctx, formatOhms(c.resistance), 0, 0.19, '#e2e8f0');

    } else if (c.type === 'potentiometer') {
      // Cuerpo resistivo
      ctx.fillStyle = '#1e293b';
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.roundRect(-0.14, -0.065, 0.28, 0.13, 0.03);
      ctx.fill();
      ctx.stroke();

      // Pista resistiva interior
      ctx.beginPath();
      ctx.moveTo(-0.11, 0); ctx.lineTo(0.11, 0);
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = lw * 0.9;
      ctx.stroke();

      // Posición visual del cursor (wiper) según c.wiper (0..1)
      const wx = -0.11 + Math.max(0.01, Math.min(0.99, c.wiper)) * 0.22;
      ctx.beginPath();
      ctx.moveTo(0, -0.25);
      ctx.lineTo(0, -0.16);
      ctx.lineTo(wx, -0.16);
      ctx.lineTo(wx, -0.065);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = lw * 1.25;
      ctx.stroke();

      // Flecha del cursor tocando la pista
      ctx.beginPath();
      ctx.moveTo(wx, -0.055);
      ctx.lineTo(wx - 0.032, -0.105);
      ctx.lineTo(wx + 0.032, -0.105);
      ctx.closePath();
      ctx.fillStyle = '#38bdf8';
      ctx.fill();

      this.drawMiniLabel(ctx, `${formatOhms(c.resistance)} · ${Math.round(c.wiper * 100)}%`, 0, 0.18, '#7dd3fc');

    } else if (c.type === 'inductor') {
      // Halo magnético proporcional a la corriente en la bobina
      const mag = Math.min(1, Math.abs(c.current || 0) / 0.15);
      if (mag > 0.05) {
        const grad = ctx.createRadialGradient(0, 0, 0.02, 0, 0, 0.22);
        grad.addColorStop(0, `rgba(56, 189, 248, ${0.35 * mag})`);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, 0.22, 0, Math.PI * 2);
        ctx.fill();
      }

      // 4 espiras de bobina
      const loops = 4;
      const startX = -0.12;
      const loopW = 0.24 / loops;
      ctx.beginPath();
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = lw * 1.5;
      for (let i = 0; i < loops; i++) {
        const cx = startX + (i + 0.5) * loopW;
        ctx.arc(cx, 0, loopW / 2, Math.PI, 0, false);
      }
      ctx.stroke();

      // Núcleo ferromagnético superior
      ctx.beginPath();
      ctx.moveTo(-0.11, -0.055);
      ctx.lineTo(0.11, -0.055);
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = lw * 0.9;
      ctx.stroke();

      const lLabel = c.inductance >= 1 ? `${c.inductance.toFixed(1)}H` : `${Math.round(c.inductance * 1000)}mH`;
      this.drawMiniLabel(ctx, lLabel, 0, 0.18, '#fcd34d');

    } else if (c.type === 'npn') {
      // Encapsulado circular del transistor
      const isOn = c.region === 'ACTIVA' || c.region === 'SATURACIÓN';
      ctx.beginPath();
      ctx.arc(0.02, 0, 0.155, 0, Math.PI * 2);
      ctx.fillStyle = c.region === 'SATURACIÓN'
        ? 'rgba(34, 197, 94, 0.16)'
        : c.region === 'ACTIVA'
          ? 'rgba(56, 189, 248, 0.16)'
          : '#0f172a';
      ctx.fill();
      ctx.strokeStyle = c.region === 'SATURACIÓN' ? '#22c55e' : c.region === 'ACTIVA' ? '#38bdf8' : '#94a3b8';
      ctx.lineWidth = lw * 1.25;
      ctx.stroke();

      // Patilla Base (pin 0 -> barra vertical)
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = lw * 1.2;
      ctx.beginPath();
      ctx.moveTo(-0.25, 0);
      ctx.lineTo(-0.04, 0);
      ctx.stroke();

      // Barra vertical de Base
      ctx.lineWidth = lw * 2.2;
      ctx.beginPath();
      ctx.moveTo(-0.04, -0.085);
      ctx.lineTo(-0.04, 0.085);
      ctx.stroke();

      // Colector (barra -> pin 1 en (0.25, -0.25))
      ctx.lineWidth = lw * 1.25;
      ctx.beginPath();
      ctx.moveTo(-0.04, -0.035);
      ctx.lineTo(0.09, -0.11);
      ctx.lineTo(0.25, -0.25);
      ctx.stroke();

      // Emisor (barra -> pin 2 en (0.25, 0.25))
      ctx.beginPath();
      ctx.moveTo(-0.04, 0.035);
      ctx.lineTo(0.09, 0.11);
      ctx.lineTo(0.25, 0.25);
      ctx.stroke();

      // Flecha NPN saliendo hacia el Emisor
      ctx.fillStyle = isOn ? '#38bdf8' : '#cbd5e1';
      ctx.beginPath();
      ctx.moveTo(0.095, 0.112);
      ctx.lineTo(0.025, 0.095);
      ctx.lineTo(0.055, 0.052);
      ctx.closePath();
      ctx.fill();

      this.drawMiniLabel(ctx, 'B', -0.18, -0.08, '#94a3b8');
      this.drawMiniLabel(ctx, 'C', 0.15, -0.24, '#94a3b8');
      this.drawMiniLabel(ctx, 'E', 0.15, 0.24, '#94a3b8');
      const regColor = c.region === 'SATURACIÓN' ? '#22c55e' : c.region === 'ACTIVA' ? '#38bdf8' : '#64748b';
      this.drawMiniLabel(ctx, c.region === 'SATURACIÓN' ? 'SAT' : c.region === 'ACTIVA' ? 'ACT' : 'OFF', -0.12, 0.22, regColor);

    } else if (c.type === 'switch') {
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = lw;
      for (const sx of [-0.11, 0.11]) {
        ctx.beginPath(); ctx.arc(sx, 0, 0.025, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(-0.11, 0);
      if (c.closed) ctx.lineTo(0.11, 0);
      else ctx.lineTo(0.09, -0.12);
      ctx.strokeStyle = c.closed ? '#22c55e' : '#f59e0b';
      ctx.lineWidth = lw * 1.8;
      ctx.stroke();
      this.drawMiniLabel(ctx, c.closed ? 'ON' : 'OFF', 0, 0.19, c.closed ? '#22c55e' : '#f59e0b');

    } else if (c.type === 'capacitor') {
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = lw * 2.0;
      ctx.beginPath();
      ctx.moveTo(-0.04, -0.12); ctx.lineTo(-0.04, 0.12);
      ctx.moveTo(0.04, -0.12);  ctx.lineTo(0.04, 0.12);
      ctx.stroke();

      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = lw * 1.2;
      ctx.beginPath();
      ctx.moveTo(-0.12, 0); ctx.lineTo(-0.04, 0);
      ctx.moveTo(0.04, 0);  ctx.lineTo(0.12, 0);
      ctx.stroke();
      this.drawMiniLabel(ctx, `${Math.round(c.capacitance * 1e6)}µF`, 0, 0.21, '#7dd3fc');

    } else if (c.type === 'fuse') {
      ctx.fillStyle = c.blown ? 'rgba(239, 68, 68, 0.18)' : 'rgba(148, 163, 184, 0.16)';
      ctx.strokeStyle = c.blown ? '#ef4444' : '#94a3b8';
      ctx.lineWidth = lw;
      ctx.beginPath(); ctx.roundRect(-0.13, -0.065, 0.26, 0.13, 0.04); ctx.fill(); ctx.stroke();

      ctx.beginPath();
      if (!c.blown) {
        ctx.moveTo(-0.12, 0); ctx.bezierCurveTo(-0.04, -0.05, 0.04, 0.05, 0.12, 0);
        ctx.strokeStyle = '#fbbf24';
      } else {
        ctx.moveTo(-0.12, 0); ctx.lineTo(-0.03, -0.03);
        ctx.moveTo(0.04, 0.03); ctx.lineTo(0.12, 0);
        ctx.strokeStyle = '#ef4444';
      }
      ctx.lineWidth = lw * 1.1;
      ctx.stroke();
      this.drawMiniLabel(ctx, c.blown ? 'FUNDIDO' : `${Math.round(c.maxCurrent * 1000)}mA`, 0, 0.19, c.blown ? '#ef4444' : '#cbd5e1');

    } else if (c.type === 'led') {
      if (!c.blown && c.brightness > 0.02) {
        const glowR = 0.18 + Math.min(0.28, c.brightness * 0.22);
        const grad = ctx.createRadialGradient(0, 0, 0.02, 0, 0, glowR);
        grad.addColorStop(0, c.color);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.globalAlpha = Math.min(0.95, 0.25 + c.brightness * 0.7);
        ctx.beginPath(); ctx.arc(0, 0, glowR, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 1;
      }

      ctx.fillStyle = c.blown ? '#450a0a' : (c.brightness > 0.05 ? c.color : '#1e293b');
      ctx.strokeStyle = c.blown ? '#ef4444' : c.color;
      ctx.lineWidth = lw * 1.3;
      ctx.beginPath();
      ctx.moveTo(-0.09, -0.09); ctx.lineTo(0.08, 0); ctx.lineTo(-0.09, 0.09);
      ctx.closePath();
      ctx.fill(); ctx.stroke();

      ctx.beginPath(); ctx.moveTo(0.08, -0.09); ctx.lineTo(0.08, 0.09); ctx.stroke();
      this.drawMiniLabel(ctx, c.blown ? 'QUEMADO' : `${(c.current * 1000).toFixed(1)}mA`, 0, 0.20, c.blown ? '#ef4444' : '#cbd5e1');
    } else if (c.type === 'zener') {
      const isZener = c.region === 'ZENER';
      const isFwd = c.region === 'DIRECTA';

      ctx.fillStyle = isZener ? '#7c3aed' : isFwd ? '#0284c7' : '#1e293b';
      ctx.strokeStyle = isZener ? '#c4b5fd' : '#38bdf8';
      ctx.lineWidth = lw * 1.3;
      ctx.beginPath();
      ctx.moveTo(-0.09, -0.09);
      ctx.lineTo(0.08, 0);
      ctx.lineTo(-0.09, 0.09);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Barra de cátodo doblada en forma de Z
      ctx.beginPath();
      ctx.moveTo(0.04, -0.12);
      ctx.lineTo(0.08, -0.09);
      ctx.lineTo(0.08, 0.09);
      ctx.lineTo(0.12, 0.12);
      ctx.strokeStyle = isZener ? '#e9d5ff' : '#7dd3fc';
      ctx.lineWidth = lw * 1.5;
      ctx.stroke();

      this.drawMiniLabel(ctx, `${c.vz}V`, 0, 0.20, isZener ? '#d8b4fe' : '#94a3b8');

    } else if (c.type === 'opamp') {
      // Patillas de entrada (+ arriba, - abajo) y salida
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = lw * 1.2;
      ctx.beginPath();
      ctx.moveTo(-0.25, -0.25); ctx.lineTo(-0.18, -0.25); ctx.lineTo(-0.18, -0.11); ctx.lineTo(-0.14, -0.11);
      ctx.moveTo(-0.25, 0.25);  ctx.lineTo(-0.18, 0.25);  ctx.lineTo(-0.18, 0.11);  ctx.lineTo(-0.14, 0.11);
      ctx.moveTo(0.16, 0);      ctx.lineTo(0.25, 0);
      ctx.stroke();

      // Triángulo del Op-Amp
      ctx.fillStyle = c.saturated ? 'rgba(245, 158, 11, 0.16)' : '#111827';
      ctx.strokeStyle = c.saturated ? '#f59e0b' : '#38bdf8';
      ctx.lineWidth = lw * 1.5;
      ctx.beginPath();
      ctx.moveTo(-0.14, -0.20);
      ctx.lineTo(0.16, 0);
      ctx.lineTo(-0.14, 0.20);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      this.drawMiniLabel(ctx, '+', -0.08, -0.09, '#22c55e');
      this.drawMiniLabel(ctx, '−', -0.08, 0.09, '#f87171');
      this.drawMiniLabel(ctx, `${c.vOut.toFixed(1)}V`, 0.0, 0.27, c.saturated ? '#fbbf24' : '#7dd3fc');

    } else if (c.type === 'logic_gate') {
      const isHigh = c.logicOut === 1;
      const gType = c.gateType || 'AND';
      const hasBubble = gType === 'NAND' || gType === 'NOR';
      const isOrLike = gType === 'OR' || gType === 'NOR' || gType === 'XOR';

      // Patillas de entrada A, B y salida OUT
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = lw * 1.2;
      ctx.beginPath();
      ctx.moveTo(-0.25, -0.25); ctx.lineTo(-0.17, -0.25); ctx.lineTo(-0.17, -0.09); ctx.lineTo(-0.11, -0.09);
      ctx.moveTo(-0.25, 0.25);  ctx.lineTo(-0.17, 0.25);  ctx.lineTo(-0.17, 0.09);  ctx.lineTo(-0.11, 0.09);
      ctx.moveTo(hasBubble ? 0.17 : 0.13, 0); ctx.lineTo(0.25, 0);
      ctx.stroke();

      ctx.fillStyle = isHigh ? 'rgba(34, 197, 94, 0.20)' : '#111827';
      ctx.strokeStyle = isHigh ? '#22c55e' : '#94a3b8';
      ctx.lineWidth = lw * 1.5;

      ctx.beginPath();
      if (!isOrLike) {
        // Forma D (AND / NAND)
        ctx.moveTo(-0.12, -0.15);
        ctx.lineTo(0.0, -0.15);
        ctx.arc(0.0, 0, 0.15, -Math.PI / 2, Math.PI / 2, false);
        ctx.lineTo(-0.12, 0.15);
        ctx.closePath();
      } else {
        // Forma curva (OR / NOR / XOR)
        ctx.moveTo(-0.13, -0.15);
        ctx.quadraticCurveTo(0.04, -0.15, 0.13, 0);
        ctx.quadraticCurveTo(0.04, 0.15, -0.13, 0.15);
        ctx.quadraticCurveTo(-0.06, 0, -0.13, -0.15);
        ctx.closePath();
      }
      ctx.fill();
      ctx.stroke();

      if (gType === 'XOR') {
        ctx.beginPath();
        ctx.moveTo(-0.17, -0.14);
        ctx.quadraticCurveTo(-0.10, 0, -0.17, 0.14);
        ctx.stroke();
      }

      if (hasBubble) {
        ctx.beginPath();
        ctx.arc(0.15, 0, 0.028, 0, Math.PI * 2);
        ctx.fillStyle = '#0f172a';
        ctx.fill();
        ctx.stroke();
      }

      this.drawMiniLabel(ctx, gType, -0.01, 0, isHigh ? '#86efac' : '#cbd5e1');
      this.drawMiniLabel(ctx, isHigh ? '1' : '0', 0.0, 0.25, isHigh ? '#22c55e' : '#64748b');

    } else if (c.type === 'logic_not') {
      const isHigh = c.logicOut === 1;
      ctx.fillStyle = isHigh ? 'rgba(34, 197, 94, 0.20)' : '#111827';
      ctx.strokeStyle = isHigh ? '#22c55e' : '#94a3b8';
      ctx.lineWidth = lw * 1.4;

      ctx.beginPath();
      ctx.moveTo(-0.11, -0.11);
      ctx.lineTo(0.08, 0);
      ctx.lineTo(-0.11, 0.11);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0.11, 0, 0.028, 0, Math.PI * 2);
      ctx.fillStyle = '#0f172a';
      ctx.fill();
      ctx.stroke();

      const tag = c.schmitt ? 'NOT ⎌' : 'NOT';
      this.drawMiniLabel(ctx, tag, 0, 0.20, isHigh ? '#86efac' : '#94a3b8');

    } else if (c.type === 'gnd') {
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = lw * 1.5;
      ctx.beginPath();
      ctx.moveTo(0, -0.25); ctx.lineTo(0, -0.04);
      ctx.moveTo(-0.12, -0.04); ctx.lineTo(0.12, -0.04);
      ctx.moveTo(-0.08, 0.02);  ctx.lineTo(0.08, 0.02);
      ctx.moveTo(-0.04, 0.08);  ctx.lineTo(0.04, 0.08);
      ctx.stroke();
    } else if (c.type === 'dc_motor') {
      const isGen = c.region === 'GENERADOR';
      const active = Math.abs(c.current || 0) > 0.01;
      const body = c.linkedBodyId != null ? null : null; // rotorAngle ya viene sincronizado por MagnetismEngine

      ctx.beginPath();
      ctx.arc(0, 0, 0.145, 0, Math.PI * 2);
      ctx.fillStyle = isGen ? 'rgba(34, 197, 94, 0.20)' : active ? 'rgba(245, 158, 11, 0.20)' : '#0f172a';
      ctx.fill();
      ctx.strokeStyle = isGen ? '#22c55e' : '#f59e0b';
      ctx.lineWidth = lw * 1.5;
      ctx.stroke();

      // Indicador giratorio del rotor
      ctx.save();
      ctx.rotate(c.rotorAngle - c.angle);
      ctx.beginPath();
      ctx.moveTo(-0.11, 0); ctx.lineTo(0.11, 0);
      ctx.moveTo(0, -0.05); ctx.lineTo(0.11, 0); ctx.lineTo(0, 0.05);
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = lw * 0.9;
      ctx.stroke();
      ctx.restore();

      this.drawMiniLabel(ctx, isGen ? 'G' : 'M', 0, 0, isGen ? '#86efac' : '#fde68a');
      const rpm = Math.round(((c.rotorOmega || 0) * 60) / (Math.PI * 2));
      this.drawMiniLabel(ctx, `${rpm} RPM`, 0, 0.23, isGen ? '#86efac' : '#fcd34d');

    } else if (c.type === 'electromagnet') {
      // Núcleo de hierro con polos N/S dinámicos según el sentido de la corriente
      const m = c.magneticMoment || 0;
      const hasField = Math.abs(m) > 0.05;
      ctx.fillStyle = '#334155';
      ctx.strokeStyle = hasField ? '#38bdf8' : '#94a3b8';
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.roundRect(-0.14, -0.085, 0.28, 0.17, 0.025);
      ctx.fill();
      ctx.stroke();

      // Devanado de cobre
      ctx.strokeStyle = hasField ? '#f59e0b' : '#b45309';
      ctx.lineWidth = lw * 1.4;
      for (let i = -3; i <= 3; i++) {
        const bx = i * 0.032;
        ctx.beginPath();
        ctx.moveTo(bx, -0.095);
        ctx.lineTo(bx + 0.015, 0.095);
        ctx.stroke();
      }

      if (hasField) {
        const nRight = m >= 0;
        this.drawMiniLabel(ctx, nRight ? 'S' : 'N', -0.17, -0.11, nRight ? '#60a5fa' : '#f87171');
        this.drawMiniLabel(ctx, nRight ? 'N' : 'S',  0.17, -0.11, nRight ? '#f87171' : '#60a5fa');
      }
      this.drawMiniLabel(ctx, `${(c.current * 1000).toFixed(0)}mA`, 0, 0.20, '#7dd3fc');

    } else if (c.type === 'solenoid') {
      const active = Math.abs(c.current || 0) > 0.02;
      const shift = Math.max(-0.07, Math.min(0.07, (c.current || 0) * 0.06));

      // Carcasa de bobina
      ctx.fillStyle = '#1e293b';
      ctx.strokeStyle = active ? '#38bdf8' : '#94a3b8';
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.roundRect(-0.14, -0.095, 0.28, 0.19, 0.03);
      ctx.fill();
      ctx.stroke();

      // Émbolo interior desplazable
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(-0.08 + shift, -0.035, 0.22, 0.07);

      // Flecha de dirección de empuje
      if (active) {
        const dir = Math.sign(c.axialForce || c.current);
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = lw * 1.3;
        ctx.beginPath();
        ctx.moveTo(-0.06 * dir, -0.14);
        ctx.lineTo(0.08 * dir, -0.14);
        ctx.lineTo(0.03 * dir, -0.175);
        ctx.stroke();
      }
      this.drawMiniLabel(ctx, `${(c.axialForce || 0).toFixed(1)}N`, 0, 0.21, '#fde68a');

    } else if (c.type === 'relay') {
      const isClosed = c.normallyClosed ? !c.energized : c.energized;

      // Encapsulado del relé
      ctx.fillStyle = c.energized ? 'rgba(56, 189, 248, 0.10)' : '#0f172a';
      ctx.strokeStyle = c.energized ? '#38bdf8' : '#64748b';
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.roundRect(-0.20, -0.22, 0.40, 0.44, 0.04);
      ctx.fill();
      ctx.stroke();

      // Patillas de los 4 pines
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = lw * 1.1;
      ctx.beginPath();
      ctx.moveTo(-0.25, -0.25); ctx.lineTo(-0.12, -0.25); ctx.lineTo(-0.12, -0.13);
      ctx.moveTo(-0.25,  0.25); ctx.lineTo(-0.12,  0.25); ctx.lineTo(-0.12,  0.13);
      ctx.moveTo( 0.25, -0.25); ctx.lineTo( 0.11, -0.25); ctx.lineTo( 0.11, -0.11);
      ctx.moveTo( 0.25,  0.25); ctx.lineTo( 0.11,  0.25); ctx.lineTo( 0.11,  0.11);
      ctx.stroke();

      // Bobina vertical izquierda
      ctx.fillStyle = c.energized ? 'rgba(245, 158, 11, 0.35)' : '#1e293b';
      ctx.strokeStyle = c.energized ? '#fbbf24' : '#94a3b8';
      ctx.beginPath();
      ctx.rect(-0.16, -0.13, 0.08, 0.26);
      ctx.fill();
      ctx.stroke();

      // Acoplamiento magnético punteado
      ctx.save();
      ctx.setLineDash([0.025, 0.025]);
      ctx.beginPath();
      ctx.moveTo(-0.07, 0); ctx.lineTo(0.06, 0);
      ctx.strokeStyle = c.energized ? '#38bdf8' : '#475569';
      ctx.stroke();
      ctx.restore();

      // Contacto móvil derecho
      ctx.beginPath();
      ctx.moveTo(0.11, 0.11);
      if (isClosed) ctx.lineTo(0.11, -0.11);
      else ctx.lineTo(0.03, -0.10);
      ctx.strokeStyle = isClosed ? '#22c55e' : '#f59e0b';
      ctx.lineWidth = lw * 1.8;
      ctx.stroke();

      this.drawMiniLabel(ctx, c.energized ? 'ACT' : 'OFF', 0, 0.30, c.energized ? '#38bdf8' : '#94a3b8');
	}

    // Pines terminales (soporte dinámico 2 o 3 pines)
    for (let p = 0; p < pinOffsets.length; p++) {
      const po = pinOffsets[p];
      const isHovered = hoveredPin && hoveredPin.comp.id === c.id && hoveredPin.pinIndex === p;
      ctx.beginPath();
      ctx.arc(po.x, po.y, isHovered ? 0.055 : 0.036, 0, Math.PI * 2);
      ctx.fillStyle = isHovered ? '#38bdf8' : '#f8fafc';
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = lw * 0.9;
      ctx.stroke();
    }

    ctx.restore();
  }

  drawMiniLabel(ctx, text, x, y, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1 / this.camera.zoom, 1 / this.camera.zoom);
    ctx.font = '600 10px ui-monospace, SFMono-Regular, monospace';
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 0, 0);
    ctx.restore();
  }

  // --- RENDERIZADO MECÁNICO (intacto) ---
  drawBody(ctx, b, isSelected) {
    const mat = getMaterial(b.materialId);
    const lw = 1.6 / this.camera.zoom;

    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.angle);

    ctx.fillStyle = mat.color;
    ctx.strokeStyle = isSelected ? '#38bdf8' : mat.stroke;
    ctx.lineWidth = isSelected ? lw * 2.2 : lw;

    if (b.type === 'box') {
      if (b.materialId === 'neodymium') {
        const flip = (b.magnetStrength || 0) < 0;
        // Mitad izquierda (Sur por defecto) y mitad derecha (Norte por defecto)
        ctx.fillStyle = flip ? '#dc2626' : '#2563eb';
        ctx.fillRect(-b.width / 2, -b.height / 2, b.width / 2, b.height);
        ctx.fillStyle = flip ? '#2563eb' : '#dc2626';
        ctx.fillRect(0, -b.height / 2, b.width / 2, b.height);
        ctx.beginPath();
        ctx.rect(-b.width / 2, -b.height / 2, b.width, b.height);
        ctx.stroke();
        this.drawMiniLabel(ctx, flip ? 'N' : 'S', -b.width * 0.26, 0, '#f8fafc');
        this.drawMiniLabel(ctx, flip ? 'S' : 'N',  b.width * 0.26, 0, '#f8fafc');
      } else {
        ctx.beginPath();
        ctx.rect(-b.width / 2, -b.height / 2, b.width, b.height);
        ctx.fill(); ctx.stroke();
        if (b.isStatic) {
          ctx.strokeStyle = 'rgba(255,255,255,0.12)';
          ctx.lineWidth = lw * 0.8;
          ctx.beginPath();
          for (let x = -b.width / 2; x < b.width / 2; x += 0.14) {
            ctx.moveTo(x, -b.height / 2);
            ctx.lineTo(Math.min(x + b.height * 0.5, b.width / 2), b.height / 2);
          }
          ctx.stroke();
        }
      }
    } else if (b.type === 'circle') {
      ctx.beginPath(); ctx.arc(0, 0, b.radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-b.radius * 0.35, 0); ctx.lineTo(b.radius, 0);
      ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = lw; ctx.stroke();
    } else if (b.type === 'gear') {
      this.traceGearPath(ctx, b.teeth, b.module);
      ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.setLineDash([0.04, 0.04]); ctx.arc(0, 0, b.radius, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.lineWidth = lw * 0.7; ctx.stroke(); ctx.setLineDash([]);
      const hubR = Math.min(b.radius * 0.32, 0.16);
      ctx.beginPath(); ctx.arc(0, 0, hubR, 0, Math.PI * 2);
      ctx.fillStyle = '#0f172a'; ctx.fill(); ctx.strokeStyle = mat.stroke; ctx.lineWidth = lw; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(hubR, 0); ctx.lineTo(b.radius * 0.82, 0);
      ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.stroke();
    } else if (b.type === 'turbine') {
      const hubR = b.hubRadius || b.radius * 0.25;
      const count = b.bladeCount || 8;
      const thick = b.bladeThickness || 0.045;
      const bladeLen = Math.max(0.08, b.radius - hubR);
      const step = (Math.PI * 2) / count;

      // Palas radiales
      for (let i = 0; i < count; i++) {
        ctx.save();
        ctx.rotate(i * step);
        ctx.fillStyle = mat.color;
        ctx.strokeStyle = isSelected ? '#38bdf8' : mat.stroke;
        ctx.lineWidth = isSelected ? lw * 1.8 : lw;
        ctx.beginPath();
        ctx.roundRect(hubR * 0.85, -thick * 0.5, bladeLen + hubR * 0.15, thick, thick * 0.25);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // Aro de referencia sutil
      ctx.beginPath();
      ctx.setLineDash([0.05, 0.05]);
      ctx.arc(0, 0, b.radius, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
      ctx.lineWidth = lw * 0.7;
      ctx.stroke();
      ctx.setLineDash([]);

      // Cubo central
      ctx.beginPath();
      ctx.arc(0, 0, hubR, 0, Math.PI * 2);
      ctx.fillStyle = '#1e293b';
      ctx.fill();
      ctx.strokeStyle = isSelected ? '#38bdf8' : mat.stroke;
      ctx.lineWidth = lw * 1.3;
      ctx.stroke();

      // Marca de giro
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(hubR * 0.85, 0);
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = lw * 1.2;
      ctx.stroke();
    }

    ctx.restore();
  }

  traceGearPath(ctx, teeth, mod) {
    const pitchR = (teeth * mod) / 2;
    const outerR = pitchR + mod * 0.85;
    const rootR = Math.max(0.06, pitchR - mod * 1.05);
    const step = (Math.PI * 2) / teeth;

    ctx.beginPath();
    for (let i = 0; i < teeth; i++) {
      const a0 = i * step;
      const a1 = a0 + step * 0.20, a2 = a0 + step * 0.32, a3 = a0 + step * 0.62, a4 = a0 + step * 0.74;
      if (i === 0) ctx.moveTo(Math.cos(a0) * rootR, Math.sin(a0) * rootR);
      else ctx.lineTo(Math.cos(a0) * rootR, Math.sin(a0) * rootR);
      ctx.lineTo(Math.cos(a1) * rootR, Math.sin(a1) * rootR);
      ctx.lineTo(Math.cos(a2) * outerR, Math.sin(a2) * outerR);
      ctx.lineTo(Math.cos(a3) * outerR, Math.sin(a3) * outerR);
      ctx.lineTo(Math.cos(a4) * rootR, Math.sin(a4) * rootR);
    }
    ctx.closePath();
  }

  drawJoint(ctx, world, j, isSelected) {
    const ep = world.getJointEndpoints(j);
    if (!ep) return;
    const { pA, pB } = ep;
    const lw = 2 / this.camera.zoom;
    const stressRatio = Math.min(1, j.currentStress / Math.max(1, j.maxStress));
    const stressColor = stressRatio < 0.5 ? '#94a3b8' : stressRatio < 0.8 ? '#f59e0b' : '#ef4444';

    if (j.type === 'pin') {
      const r = 0.055;
      ctx.beginPath(); ctx.arc(pA.x, pA.y, r, 0, Math.PI * 2);
      ctx.fillStyle = j.motorEnabled ? '#f59e0b' : '#e2e8f0'; ctx.fill();
      ctx.lineWidth = isSelected ? lw * 2 : lw;
      ctx.strokeStyle = isSelected ? '#38bdf8' : '#0f172a'; ctx.stroke();
      if (j.motorEnabled) {
        const dir = j.motorSpeed >= 0 ? 1 : -1;
        ctx.beginPath(); ctx.arc(pA.x, pA.y, r * 1.9, -0.8, 1.3);
        ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = lw; ctx.stroke();
        const ax = pA.x + Math.cos(dir > 0 ? 1.3 : -0.8) * r * 1.9;
        const ay = pA.y + Math.sin(dir > 0 ? 1.3 : -0.8) * r * 1.9;
        ctx.beginPath(); ctx.arc(ax, ay, 0.022, 0, Math.PI * 2); ctx.fillStyle = '#fbbf24'; ctx.fill();
      }
      return;
    }

    if (j.type === 'rod') {
      ctx.beginPath(); ctx.moveTo(pA.x, pA.y); ctx.lineTo(pB.x, pB.y);
      ctx.strokeStyle = isSelected ? '#38bdf8' : stressColor;
      ctx.lineWidth = lw * 2.4; ctx.lineCap = 'round'; ctx.stroke();
      for (const p of [pA, pB]) {
        ctx.beginPath(); ctx.arc(p.x, p.y, 0.042, 0, Math.PI * 2);
        ctx.fillStyle = '#cbd5e1'; ctx.fill();
        ctx.strokeStyle = '#0f172a'; ctx.lineWidth = lw * 0.8; ctx.stroke();
      }
      return;
    }

    if (j.type === 'spring') {
      const dx = pB.x - pA.x, dy = pB.y - pA.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 1e-4) return;
      const px = -dy / dist, py = dx / dist;
      ctx.beginPath(); ctx.moveTo(pA.x, pA.y);
      for (let i = 1; i < 10; i++) {
        const t = i / 10;
        const side = i % 2 === 0 ? 1 : -1;
        ctx.lineTo(pA.x + dx * t + px * 0.075 * side, pA.y + dy * t + py * 0.075 * side);
      }
      ctx.lineTo(pB.x, pB.y);
      ctx.strokeStyle = isSelected ? '#38bdf8' : '#22c55e';
      ctx.lineWidth = lw * 1.3; ctx.stroke();
    }
  }

  drawVectors(ctx, world) {
    const lw = 1.6 / this.camera.zoom;
    for (const b of world.bodies) {
      if (b.isStatic) continue;
      if (Math.hypot(b.vx, b.vy) > 0.05) {
        ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x + b.vx * 0.25, b.y + b.vy * 0.25);
        ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = lw; ctx.stroke();
      }
    }
  }

  drawToolPreview(ctx, preview) {
    const lw = 1.8 / this.camera.zoom;
    ctx.save();
    ctx.strokeStyle = '#38bdf8';
    ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
    ctx.lineWidth = lw;
    ctx.setLineDash([0.06, 0.04]);
    if (preview.type === 'prefab' && preview.prefab) {
      this.drawPrefabPreview(ctx, preview);
    } else if (preview.type === 'box') {
      ctx.beginPath(); ctx.rect(preview.x - preview.width / 2, preview.y - preview.height / 2, preview.width, preview.height); ctx.fill(); ctx.stroke();
    } else if (preview.type === 'circle') {
      ctx.beginPath(); ctx.arc(preview.x, preview.y, preview.radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else if (preview.type === 'gear') {
      ctx.translate(preview.x, preview.y); this.traceGearPath(ctx, preview.teeth, preview.module); ctx.fill(); ctx.stroke();
    } else if (preview.type === 'turbine') {
      ctx.beginPath();
      ctx.arc(preview.x, preview.y, preview.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        ctx.beginPath();
        ctx.moveTo(preview.x, preview.y);
        ctx.lineTo(preview.x + Math.cos(a) * preview.radius, preview.y + Math.sin(a) * preview.radius);
        ctx.stroke();
	  }
    } else if (preview.type === 'line') {
      ctx.beginPath(); ctx.moveTo(preview.x1, preview.y1); ctx.lineTo(preview.x2, preview.y2); ctx.stroke();
    }
    ctx.restore();
  }

  drawMagneticField(ctx, world, magnetism) {
    const dipoles = magnetism.getDipoles(world);
    if (dipoles.length === 0) return;

    const lw = 1.25 / this.camera.zoom;
    const raysPerDipole = 10;
    const stepSize = 0.065;
    const maxSteps = 58;

    ctx.save();
    ctx.lineCap = 'round';

    for (const d of dipoles) {
      const baseAngle = Math.atan2(d.my, d.mx);
      const startR = 0.14;

      for (let i = 0; i < raysPerDipole; i++) {
        const spread = ((i + 0.5) / raysPerDipole - 0.5) * Math.PI * 1.45;
        const a = baseAngle + spread;

        let x = d.x + Math.cos(a) * startR;
        let y = d.y + Math.sin(a) * startR;
        const pts = [{ x, y, bMag: 0 }];

        for (let s = 0; s < maxSteps; s++) {
          const b1 = magnetism.evalFieldAt(dipoles, x, y);
          const mag1 = Math.hypot(b1.bx, b1.by);
          if (mag1 < 0.03) break;

          const mx = x + (b1.bx / mag1) * (stepSize * 0.5);
          const my = y + (b1.by / mag1) * (stepSize * 0.5);
          const b2 = magnetism.evalFieldAt(dipoles, mx, my);
          const mag2 = Math.hypot(b2.bx, b2.by);
          if (mag2 < 0.03) break;

          x += (b2.bx / mag2) * stepSize;
          y += (b2.by / mag2) * stepSize;
          pts.push({ x, y, bMag: mag2 });

          let hitCore = false;
          for (const other of dipoles) {
            if (s > 3 && Math.hypot(x - other.x, y - other.y) < 0.12) {
              hitCore = true;
              break;
            }
          }
          if (hitCore) break;
        }

        if (pts.length < 3) continue;

        const alpha = Math.min(0.62, 0.14 + Math.log10(1 + d.strength) * 0.42);
        ctx.strokeStyle = `rgba(125, 211, 252, ${alpha.toFixed(2)})`;
        ctx.lineWidth = lw;
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k].x, pts[k].y);
        ctx.stroke();

        const mid = Math.floor(pts.length * 0.5);
        if (mid > 0 && mid < pts.length) {
          const p0 = pts[mid - 1];
          const p1 = pts[mid];
          const ang = Math.atan2(p1.y - p0.y, p1.x - p0.x);
          const arr = 0.045;
          ctx.beginPath();
          ctx.moveTo(p1.x, p1.y);
          ctx.lineTo(p1.x - Math.cos(ang - 0.55) * arr, p1.y - Math.sin(ang - 0.55) * arr);
          ctx.moveTo(p1.x, p1.y);
          ctx.lineTo(p1.x - Math.cos(ang + 0.55) * arr, p1.y - Math.sin(ang + 0.55) * arr);
          ctx.strokeStyle = `rgba(56, 189, 248, ${Math.min(0.9, alpha + 0.25).toFixed(2)})`;
          ctx.stroke();
        }
      }
    }

    ctx.restore();
  }

  drawMechanicalLinks(ctx, world) {
    const lw = 1.8 / this.camera.zoom;
    ctx.save();
    ctx.setLineDash([0.05, 0.04]);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.65)';
    ctx.lineWidth = lw;
    for (const c of world.components) {
      if ((c.type === 'dc_motor' || c.type === 'solenoid') && c.linkedBodyId != null) {
        const b = world.getBody(c.linkedBodyId);
        if (!b) continue;
        if (Math.hypot(b.x - c.x, b.y - c.y) > 0.04) {
          ctx.beginPath();
          ctx.moveTo(c.x, c.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
      }
    }
    ctx.restore();
  }
  
  // Renderizado por lotes (2 llamadas de relleno por tipo de fluido -> 60 FPS fluidos)
  drawFluids(ctx, particles) {
    const haloR = 0.054;
    const coreR = 0.030;

    for (const typeKey of ['water', 'oil']) {
      const f = FLUID_TYPES[typeKey];

      // Capa 1: halo cohesionador semitransparente
      ctx.beginPath();
      let hasAny = false;
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        if (p.type !== typeKey) continue;
        hasAny = true;
        ctx.moveTo(p.x + haloR, p.y);
        ctx.arc(p.x, p.y, haloR, 0, Math.PI * 2);
      }
      if (!hasAny) continue;
      ctx.fillStyle = f.halo;
      ctx.fill();

      // Capa 2: núcleo de fluido
      ctx.beginPath();
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        if (p.type !== typeKey) continue;
        ctx.moveTo(p.x + coreR, p.y);
        ctx.arc(p.x, p.y, coreR, 0, Math.PI * 2);
      }
      ctx.fillStyle = f.color;
      ctx.fill();

      // Capa 3: espuma / brillo en chorros rápidos
      ctx.beginPath();
      let hasFast = false;
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        if (p.type !== typeKey) continue;
        if (p.vx * p.vx + p.vy * p.vy > 4.5) {
          hasFast = true;
          ctx.moveTo(p.x + 0.015, p.y);
          ctx.arc(p.x, p.y, 0.015, 0, Math.PI * 2);
        }
      }
      if (hasFast) {
        ctx.fillStyle = f.highlight;
        ctx.fill();
      }
    }
  }

  drawEmitter(ctx, em, isSelected) {
    const lw = 1.8 / this.camera.zoom;
    const f = FLUID_TYPES[em.fluidType] || FLUID_TYPES.water;

    ctx.save();
    ctx.translate(em.x, em.y);
    ctx.rotate(em.angle);

    // Boquilla de salida
    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = isSelected ? '#38bdf8' : (em.enabled ? f.color : '#64748b');
    ctx.lineWidth = isSelected ? lw * 2 : lw * 1.3;

    ctx.beginPath();
    ctx.moveTo(-0.14, -0.09);
    ctx.lineTo(0.06, -0.09);
    ctx.lineTo(0.15, -0.05);
    ctx.lineTo(0.15, 0.05);
    ctx.lineTo(0.06, 0.09);
    ctx.lineTo(-0.14, 0.09);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Indicador de estado ON/OFF
    ctx.beginPath();
    ctx.arc(-0.04, 0, 0.036, 0, Math.PI * 2);
    ctx.fillStyle = em.enabled ? f.color : '#475569';
    ctx.fill();

    this.drawMiniLabel(ctx, em.enabled ? f.name : 'OFF', 0, -0.17, em.enabled ? f.color : '#94a3b8');
    ctx.restore();
  }
  
  drawPrefabPreview(ctx, preview) {
    const { prefab, x, y, angle } = preview;
    const { bodies = [], components = [], wires = [], emitters = [] } = prefab.data || {};
    const lw = 1.6 / this.camera.zoom;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle || 0);
    ctx.globalAlpha = 0.58;

    // Caja envolvente guía
    const bw = prefab.bounds?.width || 1.2;
    const bh = prefab.bounds?.height || 1.2;
    ctx.strokeStyle = '#38bdf8';
    ctx.fillStyle = 'rgba(56, 189, 248, 0.08)';
    ctx.lineWidth = lw;
    ctx.setLineDash([0.07, 0.05]);
    ctx.beginPath();
    ctx.rect(-bw * 0.5, -bh * 0.5, bw, bh);
    ctx.fill();
    ctx.stroke();
    ctx.setLineDash([]);

    // Siluetas de piezas mecánicas
    for (const b of bodies) {
      this.drawBody(ctx, { ...b, radius: b.type === 'gear' ? (b.teeth * b.module) / 2 : (b.radius || 0.4) }, false);
    }

    // Cables internos (referenciando posiciones locales del prefab)
    const compMap = new Map(components.map((c) => [c.id, c]));
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = lw * 1.2;
    for (const w of wires) {
      const cA = compMap.get(w.fromCompId);
      const cB = compMap.get(w.toCompId);
      if (!cA || !cB) continue;
      const pA = getPrefabPinLocal(cA, w.fromPin);
      const pB = getPrefabPinLocal(cB, w.toPin);
      ctx.beginPath();
      ctx.moveTo(pA.x, pA.y);
      ctx.lineTo(pB.x, pB.y);
      ctx.stroke();
    }

    // Siluetas de componentes eléctricos
    for (const c of components) {
      this.drawComponent(ctx, {
        ...c,
        voltageDrop: 0, current: 0, brightness: 0, temperature: 25,
        vOut: 0, logicOut: 0, rotorAngle: 0, rotorOmega: 0, axialForce: 0, magneticMoment: 0
      }, false, null);
    }

    // Emisores
    for (const em of emitters) {
      this.drawEmitter(ctx, em, false);
    }

    ctx.restore();
  }
}

function formatOhms(r) {
  if (r >= 1000) return `${(r / 1000).toFixed(r % 1000 === 0 ? 0 : 1)}kΩ`;
  return `${Math.round(r)}Ω`;
}

function getPrefabPinLocal(comp, pinIdx) {
  const offs = getPinOffsets(comp.type);
  const loc = offs[pinIdx] || offs[0];
  const c = Math.cos(comp.angle || 0);
  const s = Math.sin(comp.angle || 0);
  return {
    x: comp.x + loc.x * c - loc.y * s,
    y: comp.y + loc.x * s + loc.y * c
  };
}