import { getMaterial } from '../core/Materials.js';

const K_B = 0.12;        // Constante de escala del campo dipolar
const SOFT_SQ = 0.045;   // Radio de suavizado² (evita singularidades en contacto)
const FERRO_CHI = 0.35;  // Susceptibilidad magnética efectiva del acero
const FERRO_MSAT = 2.2;  // Saturación magnética del acero
const MAX_MAG_FORCE = 120;
const MAX_MAG_TORQUE = 25;

export class MagnetismEngine {
  // Recolecta todos los dipolos activos (imanes permanentes + electroimanes + solenoides)
  getDipoles(world) {
    const dipoles = [];

    for (const b of world.bodies) {
      const mat = getMaterial(b.materialId);
      if (mat.magnetic === 'permanent' && Math.abs(b.magnetStrength || 0) > 1e-4) {
        const m = b.magnetStrength;
        dipoles.push({
          kind: 'body',
          entity: b,
          body: b,
          x: b.x,
          y: b.y,
          mx: m * Math.cos(b.angle),
          my: m * Math.sin(b.angle),
          strength: Math.abs(m)
        });
      }
    }

    for (const c of world.components) {
      if (c.type === 'electromagnet' || c.type === 'solenoid') {
        const linked = c.type === 'electromagnet' ? world.getBody(c.linkedBodyId) : null;
        if (linked) {
          c.x = linked.x;
          c.y = linked.y;
          c.angle = linked.angle;
        }
        const m = (c.kMag || 2.5) * (c.current || 0);
        c.magneticMoment = m;
        if (Math.abs(m) > 0.02) {
          dipoles.push({
            kind: 'component',
            entity: c,
            body: linked,
            x: c.x,
            y: c.y,
            mx: m * Math.cos(c.angle),
            my: m * Math.sin(c.angle),
            strength: Math.abs(m)
          });
        }
      }
    }

    return dipoles;
  }

  evalDipoleB(src, x, y) {
    const dx = x - src.x;
    const dy = y - src.y;
    const r2 = dx * dx + dy * dy + SOFT_SQ;
    const r = Math.sqrt(r2);
    const r5 = r2 * r2 * r;
    const mDotR = src.mx * dx + src.my * dy;
    const scale = K_B / r5;
    return {
      bx: scale * (3 * mDotR * dx - src.mx * r2),
      by: scale * (3 * mDotR * dy - src.my * r2)
    };
  }

  evalFieldAt(dipoles, x, y, excludeEntity = null) {
    let bx = 0;
    let by = 0;
    for (const d of dipoles) {
      if (d.entity === excludeEntity) continue;
      const b = this.evalDipoleB(d, x, y);
      bx += b.bx;
      by += b.by;
    }
    return { bx, by };
  }

  // Llamado dentro de cada sub-paso de PhysicsEngine.step()
  applyForces(world, subDt) {
    // 1. Acoplamiento electromecánico: Motor DC / Generador y Solenoide actuador
    for (const c of world.components) {
      if (c.type === 'dc_motor') {
        const torque = (c.ke || 0.8) * (c.current || 0);
        c.emTorque = torque;
        const body = world.getBody(c.linkedBodyId);
        if (body && !body.isStatic) {
          body.torque += torque;
          c.rotorOmega = body.w;
          c.rotorAngle = body.angle;
        } else {
          // Rotor interno libre si no está vinculado a una pieza
          const inertia = 0.025;
          const friction = 0.008;
          const netTorque = torque - friction * c.rotorOmega;
          c.rotorOmega += (netTorque / inertia) * subDt;
          c.rotorAngle = (c.rotorAngle + c.rotorOmega * subDt) % (Math.PI * 2);
        }
      } else if (c.type === 'solenoid') {
        const body = world.getBody(c.linkedBodyId);
        const forceMag = (c.forceConstant || 18) * (c.current || 0);
        c.axialForce = forceMag;
        if (body && !body.isStatic) {
          const ux = Math.cos(c.angle);
          const uy = Math.sin(c.angle);
          body.fx += ux * forceMag;
          body.fy += uy * forceMag;
        }
      }
    }

    // 2. Interacciones magnéticas entre dipolos (permanentes y electroimanes)
    const dipoles = this.getDipoles(world);
    if (dipoles.length === 0) return;

    const eps = 0.012;

    for (let i = 0; i < dipoles.length; i++) {
      for (let j = i + 1; j < dipoles.length; j++) {
        const dA = dipoles[i];
        const dB = dipoles[j];
        const canMoveA = dA.body && !dA.body.isStatic;
        const canMoveB = dB.body && !dB.body.isStatic;
        if (!canMoveA && !canMoveB) continue;

        // Fuerza sobre B debida al campo de A: F = grad(mB · BA)
        const bxP = this.evalDipoleB(dA, dB.x + eps, dB.y);
        const bxM = this.evalDipoleB(dA, dB.x - eps, dB.y);
        const byP = this.evalDipoleB(dA, dB.x, dB.y + eps);
        const byM = this.evalDipoleB(dA, dB.x, dB.y - eps);

        let fx = (dB.mx * (bxP.bx - bxM.bx) + dB.my * (bxP.by - bxM.by)) / (2 * eps);
        let fy = (dB.mx * (byP.bx - byM.bx) + dB.my * (byP.by - byM.by)) / (2 * eps);

        const fMag = Math.hypot(fx, fy);
        if (fMag > MAX_MAG_FORCE) {
          fx = (fx / fMag) * MAX_MAG_FORCE;
          fy = (fy / fMag) * MAX_MAG_FORCE;
        }

        // Acción y reacción (3ª ley de Newton)
        if (canMoveB) {
          dB.body.fx += fx;
          dB.body.fy += fy;
          const bAtB = this.evalDipoleB(dA, dB.x, dB.y);
          const tB = clamp(dB.mx * bAtB.by - dB.my * bAtB.bx, -MAX_MAG_TORQUE, MAX_MAG_TORQUE);
          dB.body.torque += tB;
        }
        if (canMoveA) {
          dA.body.fx -= fx;
          dA.body.fy -= fy;
          const bAtA = this.evalDipoleB(dB, dA.x, dA.y);
          const tA = clamp(dA.mx * bAtA.by - dA.my * bAtA.bx, -MAX_MAG_TORQUE, MAX_MAG_TORQUE);
          dA.body.torque += tA;
        }
      }
    }

    // 3. Atracción ferromagnética sobre piezas de acero (F = m_ind(|B|) · grad(|B|))
    for (const b of world.bodies) {
      const mat = getMaterial(b.materialId);
      if (mat.magnetic !== 'ferro') continue;

      const centerB = this.evalFieldAt(dipoles, b.x, b.y, b);
      const bMag = Math.hypot(centerB.bx, centerB.by);
      if (bMag < 1e-4) continue;

      const bXP = this.evalFieldAt(dipoles, b.x + eps, b.y, b);
      const bXM = this.evalFieldAt(dipoles, b.x - eps, b.y, b);
      const bYP = this.evalFieldAt(dipoles, b.x, b.y + eps, b);
      const bYM = this.evalFieldAt(dipoles, b.x, b.y - eps, b);

      const dBdx = (Math.hypot(bXP.bx, bXP.by) - Math.hypot(bXM.bx, bXM.by)) / (2 * eps);
      const dBdy = (Math.hypot(bYP.bx, bYP.by) - Math.hypot(bYM.bx, bYM.by)) / (2 * eps);

      // Dipolo inducido con saturación ferromagnética suave
      const mInd = (FERRO_CHI * bMag) / (1 + (FERRO_CHI * bMag) / FERRO_MSAT);
      let fx = mInd * dBdx;
      let fy = mInd * dBdy;

      const fMag = Math.hypot(fx, fy);
      if (fMag > MAX_MAG_FORCE) {
        fx = (fx / fMag) * MAX_MAG_FORCE;
        fy = (fy / fMag) * MAX_MAG_FORCE;
      }

      if (!b.isStatic) {
        b.fx += fx;
        b.fy += fy;
      }

      // Reacción sobre los dipolos móviles (permite que un imán libre se pegue a una pared de acero)
      let totalWeight = 0;
      const weights = dipoles.map((d) => {
        const contrib = this.evalDipoleB(d, b.x, b.y);
        const w = Math.hypot(contrib.bx, contrib.by);
        totalWeight += w;
        return w;
      });
      if (totalWeight > 1e-5) {
        for (let i = 0; i < dipoles.length; i++) {
          const d = dipoles[i];
          if (d.body && !d.body.isStatic) {
            const share = weights[i] / totalWeight;
            d.body.fx -= fx * share;
            d.body.fy -= fy * share;
          }
        }
      }
    }
  }
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}