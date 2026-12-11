import { getMaterial } from '../core/Materials.js';

export class PhysicsEngine {
  constructor() {
    this.substeps = 4;
    this.solverIterations = 10;
    this.dragTarget = null; // { bodyId, localAnchor, worldX, worldY }
  }

  step(world, dt, onSubstepForces = null) {
    const subDt = dt / this.substeps;
    const bodies = world.bodies;

    for (const j of world.joints) {
      j.currentStress *= 0.85;
    }

    for (let s = 0; s < this.substeps; s++) {
      // 1. Fuerzas externas (gravedad, muelles, mano virtual + magnetismo y pares motor)
      this.applyForces(world, subDt);
      if (onSubstepForces) onSubstepForces(world, subDt);

      // 2. Integrar velocidades
      for (const b of bodies) {
        if (b.isStatic) continue;
        b.vx += b.fx * b.invMass * subDt;
        b.vy += b.fy * b.invMass * subDt;
        b.w += b.torque * b.invInertia * subDt;

        // Amortiguación aérea sutil para estabilidad numérica
        b.vx *= 0.9992;
        b.vy *= 0.9992;
        b.w *= 0.9992;

        b.fx = 0;
        b.fy = 0;
        b.torque = 0;
      }

      // 3. Detectar colisiones y pares de engranajes en contacto
      const { contacts, meshes } = this.detectCollisionsAndGears(world);
      if (s === this.substeps - 1) {
        world.gearMeshes = meshes;
      }

      // 4. Resolver restricciones secuencialmente (colisiones + engranajes + uniones)
      for (let it = 0; it < this.solverIterations; it++) {
        for (const c of contacts) {
          this.solveContact(c);
        }
        for (const m of meshes) {
          this.solveGearMesh(m);
        }
        for (const j of world.joints) {
          if (j.type === 'pin') this.solvePinJoint(world, j, subDt);
          else if (j.type === 'rod') this.solveRodJoint(world, j, subDt);
        }
      }

      // 5. Corrección posicional de penetraciones (evita hundimiento)
      for (const c of contacts) {
        this.positionalCorrection(c);
      }

      // 6. Integrar posiciones
      for (const b of bodies) {
        if (b.isStatic) continue;
        b.x += b.vx * subDt;
        b.y += b.vy * subDt;
        b.angle += b.w * subDt;
      }
    }

    // 7. Evaluar rotura por exceso de esfuerzo en uniones
    for (let i = world.joints.length - 1; i >= 0; i--) {
      const j = world.joints[i];
      if (j.breakable && j.currentStress > j.maxStress) {
        world.joints.splice(i, 1);
      }
    }

    world.time += dt;
  }

  applyForces(world, dt) {
    if (world.gravityEnabled) {
      for (const b of world.bodies) {
        if (b.isStatic) continue;
        b.fx += world.gravity.x * b.mass;
        b.fy += world.gravity.y * b.mass;
      }
    }

    // Muelles amortiguados (Ley de Hooke + amortiguador viscoso)
    for (const j of world.joints) {
      if (j.type !== 'spring') continue;
      const ep = world.getJointEndpoints(j);
      if (!ep) continue;
      const { bodyA, bodyB, pA, pB } = ep;

      const dx = pB.x - pA.x;
      const dy = pB.y - pA.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 1e-6) continue;

      const nx = dx / dist;
      const ny = dy / dist;

      const rAx = pA.x - bodyA.x;
      const rAy = pA.y - bodyA.y;
      const vAx = bodyA.vx - bodyA.w * rAy;
      const vAy = bodyA.vy + bodyA.w * rAx;

      let vBx = 0, vBy = 0, rBx = 0, rBy = 0;
      if (bodyB) {
        rBx = pB.x - bodyB.x;
        rBy = pB.y - bodyB.y;
        vBx = bodyB.vx - bodyB.w * rBy;
        vBy = bodyB.vy + bodyB.w * rBx;
      }

      const relVel = (vBx - vAx) * nx + (vBy - vAy) * ny;
      const forceMag = j.stiffness * (dist - j.length) + j.damping * relVel;
      const fx = nx * forceMag;
      const fy = ny * forceMag;

      j.currentStress = Math.max(j.currentStress, Math.abs(forceMag));

      if (!bodyA.isStatic) {
        bodyA.fx += fx;
        bodyA.fy += fy;
        bodyA.torque += rAx * fy - rAy * fx;
      }
      if (bodyB && !bodyB.isStatic) {
        bodyB.fx -= fx;
        bodyB.fy -= fy;
        bodyB.torque -= rBx * fy - rBy * fx;
      }
    }

    // Mano virtual al arrastrar durante la simulación
    if (this.dragTarget) {
      const b = world.getBody(this.dragTarget.bodyId);
      if (b && !b.isStatic) {
        const p = world.localToWorld(b, this.dragTarget.localAnchor);
        const rx = p.x - b.x;
        const ry = p.y - b.y;
        const vx = b.vx - b.w * ry;
        const vy = b.vy + b.w * rx;
        const k = 160 * b.mass;
        const c = 18 * b.mass;
        const fx = (this.dragTarget.worldX - p.x) * k - vx * c;
        const fy = (this.dragTarget.worldY - p.y) * k - vy * c;
        b.fx += fx;
        b.fy += fy;
        b.torque += rx * fy - ry * fx;
      }
    }
  }

  detectCollisionsAndGears(world) {
    const contacts = [];
    const meshes = [];
    const bodies = world.bodies;

    // Pares unidos por pin no colisionan entre sí para permitir bisagras limpias
    const connectedPairs = new Set();
    for (const j of world.joints) {
      if (j.bodyBId != null && (j.type === 'pin' || j.type === 'rod')) {
        const a = Math.min(j.bodyAId, j.bodyBId);
        const b = Math.max(j.bodyAId, j.bodyBId);
        connectedPairs.add(`${a}:${b}`);
      }
    }

    for (let i = 0; i < bodies.length; i++) {
      for (let k = i + 1; k < bodies.length; k++) {
        const A = bodies[i];
        const B = bodies[k];
        if (A.isStatic && B.isStatic) continue;
        if (A.collisionLayer !== B.collisionLayer) continue;

        const pairKey = `${Math.min(A.id, B.id)}:${Math.max(A.id, B.id)}`;
        if (connectedPairs.has(pairKey)) continue;

        // Engranaje vs Engranaje: detección por círculo primitivo
        if (A.type === 'gear' && B.type === 'gear') {
          const dx = B.x - A.x;
          const dy = B.y - A.y;
          const dist = Math.hypot(dx, dy);
          const pitchSum = A.radius + B.radius;
          const tol = Math.max(A.module, B.module) * 0.75;

          if (dist <= pitchSum + tol && dist > 1e-4) {
            meshes.push({
              A, B,
              contactX: A.x + (dx / dist) * A.radius,
              contactY: A.y + (dy / dist) * A.radius
            });
            // Evitar que se superpongan los núcleos si no están fijados
            if (dist < pitchSum - tol * 0.35) {
              contacts.push(this.makeContact(A, B, dx / dist, dy / dist, (pitchSum - tol * 0.35) - dist, [
                { x: A.x + (dx / dist) * A.radius, y: A.y + (dy / dist) * A.radius }
              ]));
            }
          }
          continue;
        }

        const manifold = this.collidePair(A, B);
        if (manifold) contacts.push(manifold);
      }
    }

    return { contacts, meshes };
  }

  solveGearMesh(m) {
    const { A, B } = m;
    // Condición de rodadura sin deslizamiento en el punto primitivo: wA * RA + wB * RB = 0
    const C = A.w * A.radius + B.w * B.radius;
    const K = A.invInertia * A.radius * A.radius + B.invInertia * B.radius * B.radius;
    if (K <= 1e-9) return;

    const lambda = -C / K;
    A.w += lambda * A.radius * A.invInertia;
    B.w += lambda * B.radius * B.invInertia;
  }

  solvePinJoint(world, j, dt) {
    const ep = world.getJointEndpoints(j);
    if (!ep) return;
    const { bodyA, bodyB, pA, pB } = ep;

    const rAx = pA.x - bodyA.x;
    const rAy = pA.y - bodyA.y;
    const rBx = bodyB ? pB.x - bodyB.x : 0;
    const rBy = bodyB ? pB.y - bodyB.y : 0;

    const invMA = bodyA.invMass;
    const invIA = bodyA.invInertia;
    const invMB = bodyB ? bodyB.invMass : 0;
    const invIB = bodyB ? bodyB.invInertia : 0;

    // Matriz de masa efectiva 2x2 para anclaje puntual
    const K00 = invMA + invMB + invIA * rAy * rAy + invIB * rBy * rBy;
    const K01 = -invIA * rAx * rAy - invIB * rBx * rBy;
    const K11 = invMA + invMB + invIA * rAx * rAx + invIB * rBx * rBx;
    const det = K00 * K11 - K01 * K01;

    if (Math.abs(det) > 1e-9) {
      const vAx = bodyA.vx - bodyA.w * rAy;
      const vAy = bodyA.vy + bodyA.w * rAx;
      const vBx = bodyB ? bodyB.vx - bodyB.w * rBy : 0;
      const vBy = bodyB ? bodyB.vy + bodyB.w * rBx : 0;

      const beta = 0.25;
      const bx = (beta / dt) * (pB.x - pA.x);
      const by = (beta / dt) * (pB.y - pA.y);

      const rhsX = -(vBx - vAx + bx);
      const rhsY = -(vBy - vAy + by);

      const ix = (K11 * rhsX - K01 * rhsY) / det;
      const iy = (-K01 * rhsX + K00 * rhsY) / det;

      j.currentStress = Math.max(j.currentStress, Math.hypot(ix, iy) / dt);

      // Aplicar impulso (-i a A, +i a B)
      if (!bodyA.isStatic) {
        bodyA.vx -= ix * invMA;
        bodyA.vy -= iy * invMA;
        bodyA.w -= (rAx * iy - rAy * ix) * invIA;
      }
      if (bodyB && !bodyB.isStatic) {
        bodyB.vx += ix * invMB;
        bodyB.vy += iy * invMB;
        bodyB.w += (rBx * iy - rBy * ix) * invIB;
      }
    }

    // Motor angular opcional en el eje
    if (j.motorEnabled) {
      const invSum = invIA + invIB;
      if (invSum > 1e-9) {
        const wB = bodyB ? bodyB.w : 0;
        const wError = (bodyA.w - wB) - j.motorSpeed;
        const maxImp = j.maxTorque * dt;
        const impulseW = Math.max(-maxImp, Math.min(maxImp, -wError / invSum));

        if (!bodyA.isStatic) bodyA.w += impulseW * invIA;
        if (bodyB && !bodyB.isStatic) bodyB.w -= impulseW * invIB;
      }
    }
  }

  solveRodJoint(world, j, dt) {
    const ep = world.getJointEndpoints(j);
    if (!ep) return;
    const { bodyA, bodyB, pA, pB } = ep;

    const dx = pB.x - pA.x;
    const dy = pB.y - pA.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 1e-6) return;

    const nx = dx / dist;
    const ny = dy / dist;

    const rAx = pA.x - bodyA.x;
    const rAy = pA.y - bodyA.y;
    const rBx = bodyB ? pB.x - bodyB.x : 0;
    const rBy = bodyB ? pB.y - bodyB.y : 0;

    const invMA = bodyA.invMass;
    const invIA = bodyA.invInertia;
    const invMB = bodyB ? bodyB.invMass : 0;
    const invIB = bodyB ? bodyB.invInertia : 0;

    const rAn = rAx * ny - rAy * nx;
    const rBn = rBx * ny - rBy * nx;
    const K = invMA + invMB + invIA * rAn * rAn + invIB * rBn * rBn;
    if (K <= 1e-9) return;

    const vAx = bodyA.vx - bodyA.w * rAy;
    const vAy = bodyA.vy + bodyA.w * rAx;
    const vBx = bodyB ? bodyB.vx - bodyB.w * rBy : 0;
    const vBy = bodyB ? bodyB.vy + bodyB.w * rBx : 0;

    const relVel = (vBx - vAx) * nx + (vBy - vAy) * ny;
    const bias = (0.28 / dt) * (dist - j.length);
    const lambda = -(relVel + bias) / K;

    j.currentStress = Math.max(j.currentStress, Math.abs(lambda) / dt);

    const ix = nx * lambda;
    const iy = ny * lambda;

    if (!bodyA.isStatic) {
      bodyA.vx -= ix * invMA;
      bodyA.vy -= iy * invMA;
      bodyA.w -= (rAx * iy - rAy * ix) * invIA;
    }
    if (bodyB && !bodyB.isStatic) {
      bodyB.vx += ix * invMB;
      bodyB.vy += iy * invMB;
      bodyB.w += (rBx * iy - rBy * ix) * invIB;
    }
  }

  // --- DETECCIÓN DE COLISIONES (Círculo-Círculo, Caja-Círculo, Caja-Caja SAT) ---

  collidePair(A, B) {
    const aIsCircle = A.type !== 'box';
    const bIsCircle = B.type !== 'box';

    if (aIsCircle && bIsCircle) return this.collideCircleCircle(A, B);
    if (!aIsCircle && bIsCircle) return this.collideBoxCircle(A, B);
    if (aIsCircle && !bIsCircle) {
      const m = this.collideBoxCircle(B, A);
      if (!m) return null;
      return this.makeContact(A, B, -m.nx, -m.ny, m.penetration, m.points);
    }
    return this.collideBoxBox(A, B);
  }

  collideCircleCircle(A, B) {
    const dx = B.x - A.x;
    const dy = B.y - A.y;
    const rSum = A.radius + B.radius;
    const distSq = dx * dx + dy * dy;
    if (distSq >= rSum * rSum) return null;

    const dist = Math.sqrt(distSq);
    const nx = dist > 1e-5 ? dx / dist : 1;
    const ny = dist > 1e-5 ? dy / dist : 0;
    const penetration = rSum - dist;
    const pt = { x: A.x + nx * A.radius, y: A.y + ny * A.radius };
    return this.makeContact(A, B, nx, ny, penetration, [pt]);
  }

  collideBoxCircle(box, circle) {
    const c = Math.cos(box.angle);
    const s = Math.sin(box.angle);
    const dx = circle.x - box.x;
    const dy = circle.y - box.y;

    // Centro del círculo en espacio local de la caja
    const localX = dx * c + dy * s;
    const localY = -dx * s + dy * c;
    const hw = box.width / 2;
    const hh = box.height / 2;

    const clampedX = Math.max(-hw, Math.min(hw, localX));
    const clampedY = Math.max(-hh, Math.min(hh, localY));

    let diffX = localX - clampedX;
    let diffY = localY - clampedY;
    let distSq = diffX * diffX + diffY * diffY;

    if (distSq > circle.radius * circle.radius) return null;

    let localNx, localNy, penetration;
    if (distSq < 1e-8) {
      const penX = hw - Math.abs(localX);
      const penY = hh - Math.abs(localY);
      if (penX < penY) {
        localNx = localX >= 0 ? 1 : -1;
        localNy = 0;
        penetration = penX + circle.radius;
      } else {
        localNx = 0;
        localNy = localY >= 0 ? 1 : -1;
        penetration = penY + circle.radius;
      }
    } else {
      const dist = Math.sqrt(distSq);
      localNx = diffX / dist;
      localNy = diffY / dist;
      penetration = circle.radius - dist;
    }

    const nx = localNx * c - localNy * s;
    const ny = localNx * s + localNy * c;
    const pt = {
      x: box.x + clampedX * c - clampedY * s,
      y: box.y + clampedX * s + clampedY * c
    };
    return this.makeContact(box, circle, nx, ny, penetration, [pt]);
  }

  collideBoxBox(A, B) {
    const vertsA = getBoxVertices(A);
    const vertsB = getBoxVertices(B);
    const axes = [...getBoxAxes(A), ...getBoxAxes(B)];

    let minOverlap = Infinity;
    let bestAxis = null;

    for (const axis of axes) {
      const pA = projectVerts(vertsA, axis);
      const pB = projectVerts(vertsB, axis);
      const overlap = Math.min(pA.max, pB.max) - Math.max(pA.min, pB.min);
      if (overlap <= 0) return null;
      if (overlap < minOverlap) {
        minOverlap = overlap;
        bestAxis = axis;
      }
    }

    let nx = bestAxis.x;
    let ny = bestAxis.y;
    if ((B.x - A.x) * nx + (B.y - A.y) * ny < 0) {
      nx = -nx;
      ny = -ny;
    }

    // Buscar hasta 2 puntos de contacto (estabilidad en apoyo plano)
    const points = findSupportContacts(vertsA, vertsB, nx, ny);
    return this.makeContact(A, B, nx, ny, minOverlap, points);
  }

  makeContact(A, B, nx, ny, penetration, points) {
    const matA = getMaterial(A.materialId);
    const matB = getMaterial(B.materialId);
    const fA = A.frictionOverride ?? matA.friction;
    const fB = B.frictionOverride ?? matB.friction;
    return {
      A, B, nx, ny, penetration, points,
      friction: Math.sqrt(fA * fB),
      restitution: Math.min(matA.restitution, matB.restitution)
    };
  }

  solveContact(c) {
    const { A, B, nx, ny, points, friction, restitution } = c;
    const count = points.length || 1;

    for (const pt of points) {
      const rAx = pt.x - A.x;
      const rAy = pt.y - A.y;
      const rBx = pt.x - B.x;
      const rBy = pt.y - B.y;

      const vAx = A.vx - A.w * rAy;
      const vAy = A.vy + A.w * rAx;
      const vBx = B.vx - B.w * rBy;
      const vBy = B.vy + B.w * rBx;

      const rvx = vBx - vAx;
      const rvy = vBy - vAy;

      const vn = rvx * nx + rvy * ny;
      if (vn > 0) continue;

      const rAn = rAx * ny - rAy * nx;
      const rBn = rBx * ny - rBy * nx;
      const invMassSum = A.invMass + B.invMass + rAn * rAn * A.invInertia + rBn * rBn * B.invInertia;
      if (invMassSum <= 1e-9) continue;

      const e = Math.abs(vn) < 0.45 ? 0 : restitution;
      let j = (-(1 + e) * vn) / invMassSum;
      j /= count;

      const ix = j * nx;
      const iy = j * ny;

      if (!A.isStatic) {
        A.vx -= ix * A.invMass;
        A.vy -= iy * A.invMass;
        A.w -= (rAx * iy - rAy * ix) * A.invInertia;
      }
      if (!B.isStatic) {
        B.vx += ix * B.invMass;
        B.vy += iy * B.invMass;
        B.w += (rBx * iy - rBy * ix) * B.invInertia;
      }

      // Fricción tangencial
      const vAx2 = A.vx - A.w * rAy;
      const vAy2 = A.vy + A.w * rAx;
      const vBx2 = B.vx - B.w * rBy;
      const vBy2 = B.vy + B.w * rBx;
      const rvx2 = vBx2 - vAx2;
      const rvy2 = vBy2 - vAy2;

      const tx = -ny;
      const ty = nx;
      const vt = rvx2 * tx + rvy2 * ty;

      const rAt = rAx * ty - rAy * tx;
      const rBt = rBx * ty - rBy * tx;
      const invMassT = A.invMass + B.invMass + rAt * rAt * A.invInertia + rBt * rBt * B.invInertia;
      if (invMassT <= 1e-9) continue;

      let jt = -vt / invMassT;
      jt /= count;
      const maxFriction = j * friction;
      jt = Math.max(-maxFriction, Math.min(maxFriction, jt));

      const fx = jt * tx;
      const fy = jt * ty;

      if (!A.isStatic) {
        A.vx -= fx * A.invMass;
        A.vy -= fy * A.invMass;
        A.w -= (rAx * fy - rAy * fx) * A.invInertia;
      }
      if (!B.isStatic) {
        B.vx += fx * B.invMass;
        B.vy += fy * B.invMass;
        B.w += (rBx * fy - rBy * fx) * B.invInertia;
      }
    }
  }

  positionalCorrection(c) {
    const { A, B, nx, ny, penetration } = c;
    const invSum = A.invMass + B.invMass;
    if (invSum <= 1e-9) return;

    const slop = 0.004;
    const percent = 0.65;
    const corr = (Math.max(penetration - slop, 0) / invSum) * percent;

    if (!A.isStatic) {
      A.x -= nx * corr * A.invMass;
      A.y -= ny * corr * A.invMass;
    }
    if (!B.isStatic) {
      B.x += nx * corr * B.invMass;
      B.y += ny * corr * B.invMass;
    }
  }
}

function getBoxVertices(b) {
  const c = Math.cos(b.angle);
  const s = Math.sin(b.angle);
  const hw = b.width / 2;
  const hh = b.height / 2;
  const corners = [
    [-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]
  ];
  return corners.map(([lx, ly]) => ({
    x: b.x + lx * c - ly * s,
    y: b.y + lx * s + ly * c
  }));
}

function getBoxAxes(b) {
  const c = Math.cos(b.angle);
  const s = Math.sin(b.angle);
  return [
    { x: c, y: s },
    { x: -s, y: c }
  ];
}

function projectVerts(verts, axis) {
  let min = Infinity;
  let max = -Infinity;
  for (const v of verts) {
    const p = v.x * axis.x + v.y * axis.y;
    if (p < min) min = p;
    if (p > max) max = p;
  }
  return { min, max };
}

function findSupportContacts(vertsA, vertsB, nx, ny) {
  // Vértices más profundos de B en dirección -n y de A en dirección +n
  const eps = 0.015;
  let minB = Infinity;
  for (const v of vertsB) {
    const d = v.x * nx + v.y * ny;
    if (d < minB) minB = d;
  }
  const deepB = vertsB.filter((v) => v.x * nx + v.y * ny <= minB + eps);

  let maxA = -Infinity;
  for (const v of vertsA) {
    const d = v.x * nx + v.y * ny;
    if (d > maxA) maxA = d;
  }
  const deepA = vertsA.filter((v) => v.x * nx + v.y * ny >= maxA - eps);

  const tx = -ny;
  const ty = nx;
  const projT = (p) => p.x * tx + p.y * ty;

  // Filtrar los contactos dentro de la zona de solape tangencial
  const tA = deepA.map(projT);
  const tB = deepB.map(projT);
  const minT = Math.max(Math.min(...tA), Math.min(...tB)) - 0.02;
  const maxT = Math.min(Math.max(...tA), Math.max(...tB)) + 0.02;

  const candidates = [...deepA, ...deepB].filter((p) => {
    const t = projT(p);
    return t >= minT && t <= maxT;
  });

  if (candidates.length === 0) return [deepB[0]];
  if (candidates.length <= 2) return candidates;

  // Seleccionar los 2 extremos tangenciales para un contacto plano estable
  candidates.sort((p1, p2) => projT(p1) - projT(p2));
  return [candidates[0], candidates[candidates.length - 1]];
}