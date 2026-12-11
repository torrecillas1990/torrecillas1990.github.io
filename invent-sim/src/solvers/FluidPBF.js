// Solver de fluidos por partículas (Position Based Fluids — PBF 2D)
// con Spatial Hash Grid sin asignaciones por frame, estratificación agua/aceite
// y acoplamiento bidireccional con sólidos rígidos y turbinas.

export const FLUID_TYPES = {
  water: {
    id: 'water',
    name: 'Agua',
    density: 1.0,
    viscosity: 0.035,
    color: '#38bdf8',
    halo: 'rgba(56, 189, 248, 0.34)',
    highlight: '#e0f2fe'
  },
  oil: {
    id: 'oil',
    name: 'Aceite',
    density: 0.78,
    viscosity: 0.22,
    color: '#d97706',
    halo: 'rgba(217, 119, 6, 0.38)',
    highlight: '#fde68a'
  }
};

export function getFluidType(id) {
  return FLUID_TYPES[id] || FLUID_TYPES.water;
}

const PBF_H = 0.14;                                   // Radio de suavizado (m)
const PBF_H2 = PBF_H * PBF_H;
const PBF_R = 0.032;                                  // Radio físico de partícula (m)
const PBF_AREA = (PBF_R * 2) * (PBF_R * 2);           // Área efectiva por partícula
const PBF_N0 = 260.0;                                 // Densidad numérica objetivo (m^-2)
const PBF_EPS = 45.0;                                 // Relajación de estabilidad
const PBF_POLY6 = 4 / (Math.PI * Math.pow(PBF_H, 8));
const PBF_SPIKY_GRAD = -30 / (Math.PI * Math.pow(PBF_H, 5));
const PBF_MAX_PARTICLES = 650;
const PBF_HASH_SIZE = 2048;

export class FluidPBF {
  constructor() {
    this.substeps = 2;
    this.iterations = 3;
    this.maxParticles = PBF_MAX_PARTICLES;

    // Buffers reutilizables (evitan garbage collection a 60 FPS)
    this.head = new Int32Array(PBF_HASH_SIZE);
    this.next = new Int32Array(PBF_MAX_PARTICLES);
    this.lambda = new Float32Array(PBF_MAX_PARTICLES);
    this.dpX = new Float32Array(PBF_MAX_PARTICLES);
    this.dpY = new Float32Array(PBF_MAX_PARTICLES);
    this.dvX = new Float32Array(PBF_MAX_PARTICLES);
    this.dvY = new Float32Array(PBF_MAX_PARTICLES);
    this.neighbors = new Int32Array(64);
  }

  step(world, dt) {
    // 1. Emisión continua desde emisores activos
    this.updateEmitters(world, dt);

    const particles = world.particles;
    if (particles.length === 0) return;

    const subDt = dt / this.substeps;

    for (let s = 0; s < this.substeps; s++) {
      const n = particles.length;

      // 2. Gravedad, envejecimiento y predicción de posiciones
      const gx = world.gravityEnabled ? world.gravity.x : 0;
      const gy = world.gravityEnabled ? world.gravity.y : 0;

      for (let i = 0; i < n; i++) {
        const p = particles[i];
        p.life += subDt;
        p.px = p.x;
        p.py = p.y;
        p.vx += gx * subDt;
        p.vy += gy * subDt;
        p.x += p.vx * subDt;
        p.y += p.vy * subDt;
      }

      // 3. Reconstruir Spatial Hash Grid
      this.buildGrid(particles, n);

      // 4. Iteraciones PBF (incompresibilidad + colisión bidireccional con sólidos)
      for (let it = 0; it < this.iterations; it++) {
        this.computeLambdas(particles, n);
        this.computePositionDeltas(particles, n);

        for (let i = 0; i < n; i++) {
          const p = particles[i];
          p.x += this.dpX[i];
          p.y += this.dpY[i];
        }

        this.resolveSolidCollisions(world, particles, n, subDt);
      }

      // 5. Actualizar velocidades a partir del desplazamiento real
      const invDt = 1 / subDt;
      for (let i = 0; i < n; i++) {
        const p = particles[i];
        let vx = (p.x - p.px) * invDt;
        let vy = (p.y - p.py) * invDt;
        // Límite de seguridad numérica
        const spd = Math.hypot(vx, vy);
        if (spd > 14) {
          const k = 14 / spd;
          vx *= k;
          vy *= k;
        }
        p.vx = vx;
        p.vy = vy;
      }

      // 6. Viscosidad XSPH (diferencia agua ligera vs aceite denso)
      this.applyViscosity(particles, n);
    }

    // 7. Eliminar partículas expiradas o fuera de límites del mundo
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      if ((p.maxLife > 0 && p.life > p.maxLife) || p.y > 5.0 || Math.abs(p.x) > 12.0) {
        particles.splice(i, 1);
      }
    }
  }

  updateEmitters(world, dt) {
    for (const em of world.emitters) {
      if (!em.enabled) continue;
      em.accum = (em.accum || 0) + dt * Math.max(1, em.rate || 40);

      const ux = Math.cos(em.angle);
      const uy = Math.sin(em.angle);
      const px = -uy;
      const py = ux;

      while (em.accum >= 1) {
        em.accum -= 1;
        // Si alcanzamos el tope, reciclar la partícula más antigua
        if (world.particles.length >= this.maxParticles) {
          world.particles.shift();
        }
        const jitter = (Math.random() - 0.5) * 0.055;
        const speedJit = (em.speed || 3.2) * (0.94 + Math.random() * 0.12);
        world.addParticle(
          em.x + ux * 0.14 + px * jitter,
          em.y + uy * 0.14 + py * jitter,
          em.fluidType || 'water',
          ux * speedJit,
          uy * speedJit,
          em.particleLife ?? 7.5
        );
      }
    }
  }

  hashCell(cx, cy) {
    return ((cx * 73856093) ^ (cy * 19349663)) & (PBF_HASH_SIZE - 1);
  }

  buildGrid(particles, n) {
    this.head.fill(-1);
    const invH = 1 / PBF_H;
    for (let i = 0; i < n; i++) {
      const p = particles[i];
      const cx = Math.floor(p.x * invH);
      const cy = Math.floor(p.y * invH);
      const h = this.hashCell(cx, cy);
      this.next[i] = this.head[h];
      this.head[h] = i;
    }
  }

  queryNeighbors(particles, idx) {
    const p = particles[idx];
    const invH = 1 / PBF_H;
    const cx0 = Math.floor(p.x * invH);
    const cy0 = Math.floor(p.y * invH);
    let count = 0;

    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        let j = this.head[this.hashCell(cx0 + dx, cy0 + dy)];
        while (j !== -1) {
          if (j !== idx) {
            const q = particles[j];
            const rx = p.x - q.x;
            const ry = p.y - q.y;
            if (rx * rx + ry * ry < PBF_H2 && count < this.neighbors.length) {
              this.neighbors[count++] = j;
            }
          }
          j = this.next[j];
        }
      }
    }
    return count;
  }

  computeLambdas(particles, n) {
    const wSelf = PBF_POLY6 * Math.pow(PBF_H2, 3);

    for (let i = 0; i < n; i++) {
      const pi = particles[i];
      const rho0i = pi.density * PBF_N0;
      const invRho0i = 1 / rho0i;
      const count = this.queryNeighbors(particles, i);

      let rho = pi.density * wSelf;
      let gradIx = 0;
      let gradIy = 0;
      let sumGrad2 = 0;

      for (let k = 0; k < count; k++) {
        const j = this.neighbors[k];
        const pj = particles[j];
        const rx = pi.x - pj.x;
        const ry = pi.y - pj.y;
        const r2 = rx * rx + ry * ry;
        const diff = PBF_H2 - r2;
        rho += pj.density * PBF_POLY6 * diff * diff * diff;

        const r = Math.sqrt(r2);
        if (r > 1e-5) {
          const factor = (PBF_SPIKY_GRAD * (PBF_H - r) * (PBF_H - r) / r) * pj.density * invRho0i;
          const gx = rx * factor;
          const gy = ry * factor;
          gradIx += gx;
          gradIy += gy;
          // Ponderado por masa inversa relativa (1 / density) para flotabilidad entre fluidos
          sumGrad2 += (gx * gx + gy * gy) / pj.density;
        }
      }

      const C = rho * invRho0i - 1;
      if (C <= 0) {
        this.lambda[i] = 0;
      } else {
        sumGrad2 += (gradIx * gradIx + gradIy * gradIy) / pi.density;
        this.lambda[i] = -C / (sumGrad2 + PBF_EPS);
      }
    }
  }

  computePositionDeltas(particles, n) {
    for (let i = 0; i < n; i++) {
      const pi = particles[i];
      const li = this.lambda[i];
      const invRho0i = 1 / (pi.density * PBF_N0);
      const wi = 1 / pi.density;
      const count = this.queryNeighbors(particles, i);

      let dx = 0;
      let dy = 0;

      for (let k = 0; k < count; k++) {
        const j = this.neighbors[k];
        const pj = particles[j];
        const rx = pi.x - pj.x;
        const ry = pi.y - pj.y;
        const r = Math.hypot(rx, ry);
        if (r < 1e-5) continue;

        const invRho0j = 1 / (pj.density * PBF_N0);
        const symTerm = li * invRho0i * pj.density + this.lambda[j] * invRho0j * pi.density;
        const gradScale = (PBF_SPIKY_GRAD * (PBF_H - r) * (PBF_H - r)) / r;

        dx += wi * symTerm * gradScale * rx;
        dy += wi * symTerm * gradScale * ry;
      }

      // Límite de desplazamiento por iteración
      const mag = Math.hypot(dx, dy);
      if (mag > 0.032) {
        const scale = 0.032 / mag;
        dx *= scale;
        dy *= scale;
      }
      this.dpX[i] = dx;
      this.dpY[i] = dy;
    }
  }

  applyViscosity(particles, n) {
    for (let i = 0; i < n; i++) {
      const pi = particles[i];
      const count = this.queryNeighbors(particles, i);
      let vxSum = 0;
      let vySum = 0;

      for (let k = 0; k < count; k++) {
        const pj = particles[this.neighbors[k]];
        const rx = pi.x - pj.x;
        const ry = pi.y - pj.y;
        const diff = PBF_H2 - (rx * rx + ry * ry);
        const w = (PBF_POLY6 * diff * diff * diff) / PBF_N0;
        vxSum += (pj.vx - pi.vx) * w;
        vySum += (pj.vy - pi.vy) * w;
      }

      const c = Math.min(0.45, pi.viscosity);
      this.dvX[i] = vxSum * c;
      this.dvY[i] = vySum * c;
    }

    for (let i = 0; i < n; i++) {
      particles[i].vx += this.dvX[i];
      particles[i].vy += this.dvY[i];
    }
  }

  // Acoplamiento bidireccional fluido <-> piezas (box, circle, gear, turbine)
  resolveSolidCollisions(world, particles, n, subDt) {
    const bodies = world.bodies;
    if (bodies.length === 0) return;

    for (let bIdx = 0; bIdx < bodies.length; bIdx++) {
      const b = bodies[bIdx];
      const boundR = b.type === 'box'
        ? Math.hypot(b.width * 0.5, b.height * 0.5) + PBF_R
        : (b.type === 'gear' ? b.radius + b.module : b.radius) + PBF_R;

      const cosA = Math.cos(b.angle);
      const sinA = Math.sin(b.angle);

      for (let i = 0; i < n; i++) {
        const p = particles[i];
        const dx = p.x - b.x;
        const dy = p.y - b.y;
        if (dx * dx + dy * dy > boundR * boundR) continue;

        let hit = null;
        if (b.type === 'box') {
          hit = collideParticleLocalBox(dx * cosA + dy * sinA, -dx * sinA + dy * cosA, b.width * 0.5, b.height * 0.5, cosA, sinA);
        } else if (b.type === 'turbine') {
          hit = collideParticleTurbine(dx * cosA + dy * sinA, -dx * sinA + dy * cosA, b, cosA, sinA);
        } else {
          // circle o gear
          const rad = b.radius + PBF_R;
          const dist = Math.hypot(dx, dy);
          if (dist < rad) {
            const nx = dist > 1e-5 ? dx / dist : 1;
            const ny = dist > 1e-5 ? dy / dist : 0;
            hit = { nx, ny, pen: rad - dist };
          }
        }

        if (!hit || hit.pen <= 0) continue;

        // Proyectar la partícula fuera del sólido
        p.x += hit.nx * hit.pen;
        p.y += hit.ny * hit.pen;

        if (!b.isStatic) {
          // Transferencia de impulso exacta (conservación de momento + flotabilidad)
          const pMass = p.density * PBF_AREA;
          const wPart = 1 / pMass;
          const cx = p.x - hit.nx * PBF_R;
          const cy = p.y - hit.ny * PBF_R;
          const rx = cx - b.x;
          const ry = cy - b.y;
          const rCrossN = rx * hit.ny - ry * hit.nx;
          const wBody = b.invMass + rCrossN * rCrossN * b.invInertia;

          const impulse = (hit.pen / subDt) / (wPart + wBody);
          b.vx -= impulse * hit.nx * b.invMass;
          b.vy -= impulse * hit.ny * b.invMass;
          b.w  -= impulse * rCrossN * b.invInertia;

          // Amortiguación viscosa suave en la interfaz sólido-fluido
          const vSurfX = b.vx - b.w * ry;
          const vSurfY = b.vy + b.w * rx;
          const relVx = p.vx - vSurfX;
          const relVy = p.vy - vSurfY;
          const dragK = Math.min(0.12, p.viscosity * 0.45);
          const jx = (relVx * dragK) / (wPart + wBody);
          const jy = (relVy * dragK) / (wPart + wBody);
          b.vx += jx * b.invMass;
          b.vy += jy * b.invMass;
          b.w  += (rx * jy - ry * jx) * b.invInertia;
        }
      }
    }
  }
}

function collideParticleLocalBox(lx, ly, hw, hh, cosA, sinA) {
  const cx = Math.max(-hw, Math.min(hw, lx));
  const cy = Math.max(-hh, Math.min(hh, ly));
  const dx = lx - cx;
  const dy = ly - cy;
  const d2 = dx * dx + dy * dy;
  if (d2 >= PBF_R * PBF_R) return null;

  let lnx, lny, pen;
  if (d2 < 1e-9) {
    const px = hw - Math.abs(lx);
    const py = hh - Math.abs(ly);
    if (px < py) {
      lnx = lx >= 0 ? 1 : -1;
      lny = 0;
      pen = px + PBF_R;
    } else {
      lnx = 0;
      lny = ly >= 0 ? 1 : -1;
      pen = py + PBF_R;
    }
  } else {
    const d = Math.sqrt(d2);
    lnx = dx / d;
    lny = dy / d;
    pen = PBF_R - d;
  }

  return {
    nx: lnx * cosA - lny * sinA,
    ny: lnx * sinA + lny * cosA,
    pen
  };
}

function collideParticleTurbine(lx, ly, b, cosA, sinA) {
  let best = null;

  // 1. Cubo central
  const hubLim = (b.hubRadius || 0.14) + PBF_R;
  const distC = Math.hypot(lx, ly);
  if (distC < hubLim) {
    const lnx = distC > 1e-5 ? lx / distC : 1;
    const lny = distC > 1e-5 ? ly / distC : 0;
    best = {
      nx: lnx * cosA - lny * sinA,
      ny: lnx * sinA + lny * cosA,
      pen: hubLim - distC
    };
  }

  // 2. Palas radiales (cada pala es un rectángulo orientado de hubRadius a radius)
  const count = b.bladeCount || 8;
  const hubR = b.hubRadius || 0.14;
  const bladeLen = Math.max(0.08, b.radius - hubR);
  const bladeMid = hubR + bladeLen * 0.5;
  const hw = bladeLen * 0.5;
  const hh = (b.bladeThickness || 0.045) * 0.5;
  const step = (Math.PI * 2) / count;

  for (let k = 0; k < count; k++) {
    const a = k * step;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    // Coordenadas en el marco local de la pala k
    const bx = lx * ca + ly * sa - bladeMid;
    const by = -lx * sa + ly * ca;

    const hitLocal = collideParticleLocalBox(bx, by, hw, hh, ca, sa);
    if (hitLocal && (!best || hitLocal.pen > best.pen)) {
      best = {
        nx: hitLocal.nx * cosA - hitLocal.ny * sinA,
        ny: hitLocal.nx * sinA + hitLocal.ny * cosA,
        pen: hitLocal.pen
      };
    }
  }

  return best;
}