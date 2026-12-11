import { getMaterial } from './Materials.js';

export function getPinOffsets(type) {
  if (type === 'potentiometer') {
    return [
      { x: -0.25, y: 0,     label: 'A' },
      { x: 0.25,  y: 0,     label: 'B' },
      { x: 0,     y: -0.25, label: 'W' }
    ];
  }
  if (type === 'npn') {
    return [
      { x: -0.25, y: 0,     label: 'B' },
      { x: 0.25,  y: -0.25, label: 'C' },
      { x: 0.25,  y: 0.25,  label: 'E' }
    ];
  }
  if (type === 'opamp') {
    return [
      { x: -0.25, y: -0.25, label: '+' },
      { x: -0.25, y: 0.25,  label: '−' },
      { x: 0.25,  y: 0,     label: 'OUT' }
    ];
  }
  if (type === 'logic_gate') {
    return [
      { x: -0.25, y: -0.25, label: 'A' },
      { x: -0.25, y: 0.25,  label: 'B' },
      { x: 0.25,  y: 0,     label: 'OUT' }
    ];
  }
  if (type === 'relay') {
    return [
      { x: -0.25, y: -0.25, label: 'C+' },
      { x: -0.25, y: 0.25,  label: 'C−' },
      { x: 0.25,  y: -0.25, label: 'K1' },
      { x: 0.25,  y: 0.25,  label: 'K2' }
    ];
  }
  if (type === 'gnd') {
    return [{ x: 0, y: -0.25, label: 'GND' }];
  }
  return [
    { x: -0.25, y: 0, label: '0' },
    { x: 0.25,  y: 0, label: '1' }
  ];
}

const COMP_DEFAULTS = {
  battery:       { label: 'Fuente DC',     voltage: 9, rInt: 0.05 },
  ac_source:     { label: 'Generador AC',  amplitude: 5, frequency: 2.0, waveform: 'sine', offset: 0, rInt: 0.05 },
  resistor:      { label: 'Resistencia',   resistance: 330 },
  potentiometer: { label: 'Potenciómetro', resistance: 10000, wiper: 0.5 },
  switch:        { label: 'Interruptor',   closed: false },
  led:           { label: 'LED',           vf: 2.0, color: '#22c55e', maxCurrent: 0.05, breakable: true },
  zener:         { label: 'Diodo Zener',   vz: 5.1, rZener: 6.0 },
  capacitor:     { label: 'Condensador',   capacitance: 0.0005 },
  inductor:      { label: 'Inductor',      inductance: 1.0, rSeries: 2.0 },
  fuse:          { label: 'Fusible',       maxCurrent: 0.08 },
  npn:           { label: 'Transistor NPN', beta: 100 },
  opamp:         { label: 'Op-Amp',        gain: 10000, vSatPos: 12, vSatNeg: -12, rOut: 20 },
  logic_gate:    { label: 'Puerta',        gateType: 'AND', vdd: 5.0, rOut: 40, schmitt: false },
  logic_not:     { label: 'Inversor NOT',  vdd: 5.0, rOut: 40, schmitt: false },
  gnd:           { label: 'Masa (0V)' },
  dc_motor:      { label: 'Motor DC / Gen.', ke: 0.85, rArmature: 4.0 },
  relay:         { label: 'Relé',            rCoil: 100, inductance: 0.15, pullCurrent: 0.03, dropCurrent: 0.015, normallyClosed: false },
  solenoid:      { label: 'Solenoide',       rCoil: 12, inductance: 0.08, forceConstant: 18, kMag: 2.2 },
  electromagnet: { label: 'Electroimán',     rCoil: 10, inductance: 0.12, kMag: 2.8 },
};

export class World {
  constructor() {
    this.bodies = [];
    this.joints = [];
    this.gearMeshes = [];
    this.components = [];
    this.wires = [];
    this.gravity = { x: 0, y: 9.81 };
    this.gravityEnabled = true;
    this.nextId = 1;
    this.time = 0;
	this.particles = [];
    this.emitters = [];
  }

  clear() {
    this.bodies = [];
    this.joints = [];
    this.gearMeshes = [];
    this.components = [];
    this.wires = [];
    this.nextId = 1;
    this.time = 0;
	this.particles = [];
    this.emitters = [];
  }

  // --- MECÁNICA ---
  addBody(spec) {
    const id = spec.id ?? this.nextId++;
    if (id >= this.nextId) this.nextId = id + 1;

    const body = {
      id,
      type: spec.type || 'box',
      name: spec.name || `${spec.type || 'box'}_${id}`,
      x: spec.x ?? 0,
      y: spec.y ?? 0,
      angle: spec.angle ?? 0,
      vx: spec.vx ?? 0,
      vy: spec.vy ?? 0,
      w: spec.w ?? 0,
      fx: 0,
      fy: 0,
      torque: 0,
      width: spec.width ?? 1.0,
      height: spec.height ?? 0.4,
      radius: spec.radius ?? 0.4,
      teeth: spec.teeth ?? 16,
      module: spec.module ?? 0.06,
	  hubRadius: spec.hubRadius ?? Math.max(0.1, (spec.radius ?? 0.55) * 0.25),
      bladeCount: spec.bladeCount ?? 8,
      bladeThickness: spec.bladeThickness ?? 0.045,
      materialId: spec.materialId || 'steel',
      isStatic: Boolean(spec.isStatic),
      collisionLayer: spec.collisionLayer ?? 1,
      frictionOverride: spec.frictionOverride ?? null,
	  magnetStrength: spec.magnetStrength ?? (spec.materialId === 'neodymium' ? 2.5 : 0),
      mass: 1,
      invMass: 1,
      inertia: 1,
      invInertia: 1
    };

    if (body.type === 'gear') {
      body.teeth = Math.max(6, Math.round(body.teeth));
      body.radius = (body.teeth * body.module) / 2;
    }

    this.recomputeMass(body);
    this.bodies.push(body);
    return body;
  }

  recomputeMass(body) {
    const mat = getMaterial(body.materialId);
    if (body.type === 'gear') body.radius = (body.teeth * body.module) / 2;

    if (body.isStatic) {
      body.mass = Infinity;
      body.invMass = 0;
      body.inertia = Infinity;
      body.invInertia = 0;
      body.vx = 0;
      body.vy = 0;
      body.w = 0;
      return;
    }

    let area = 1;
    if (body.type === 'box') {
      area = Math.max(0.01, body.width * body.height);
      body.mass = area * mat.density;
      body.inertia = (body.mass * (body.width ** 2 + body.height ** 2)) / 12;
    } else if (body.type === 'turbine') {
      const hubR = body.hubRadius || body.radius * 0.25;
      const bladeLen = Math.max(0.08, body.radius - hubR);
      const bladeArea = bladeLen * (body.bladeThickness || 0.045);
      const hubMass = Math.PI * hubR * hubR * mat.density;
      const oneBladeMass = bladeArea * mat.density;
      const rMid = hubR + bladeLen * 0.5;
      body.mass = Math.max(0.02, hubMass + body.bladeCount * oneBladeMass);
      const iHub = 0.5 * hubMass * hubR * hubR;
      const iBlades = body.bladeCount * oneBladeMass * ((bladeLen * bladeLen) / 12 + rMid * rMid);
      body.inertia = Math.max(0.002, iHub + iBlades);
    } else {
      area = Math.max(0.01, Math.PI * body.radius * body.radius);
      body.mass = area * mat.density;
      body.inertia = 0.5 * body.mass * body.radius * body.radius;
    }

    body.invMass = 1 / body.mass;
    body.invInertia = 1 / Math.max(0.0005, body.inertia);
  }

  addJoint(spec) {
    const id = spec.id ?? this.nextId++;
    if (id >= this.nextId) this.nextId = id + 1;

    const joint = {
      id,
      type: spec.type || 'pin',
      bodyAId: spec.bodyAId,
      bodyBId: spec.bodyBId ?? null,
      localA: spec.localA || { x: 0, y: 0 },
      localB: spec.localB || { x: 0, y: 0 },
      length: spec.length ?? 1.0,
      stiffness: spec.stiffness ?? 220,
      damping: spec.damping ?? 14,
      motorEnabled: Boolean(spec.motorEnabled),
      motorSpeed: spec.motorSpeed ?? 3.5,
      maxTorque: spec.maxTorque ?? 60,
      breakable: Boolean(spec.breakable),
      maxStress: spec.maxStress ?? 260,
      currentStress: 0
    };

    this.joints.push(joint);
    return joint;
  }

  // --- ELECTRICIDAD / ELECTRÓNICA ---
  addComponent(spec) {
    const id = spec.id ?? this.nextId++;
    if (id >= this.nextId) this.nextId = id + 1;

    const type = spec.type || 'resistor';
    const def = COMP_DEFAULTS[type] || COMP_DEFAULTS.resistor;
    const pinCount = getPinOffsets(type).length;

    const comp = {
      id,
      type,
      name: spec.name || `${def.label} ${id}`,
      x: spec.x ?? 0,
      y: spec.y ?? 0,
      angle: spec.angle ?? 0,
      // Parámetros eléctricos
      voltage: spec.voltage ?? def.voltage ?? 9,
      rInt: spec.rInt ?? def.rInt ?? 0.05,
      amplitude: spec.amplitude ?? def.amplitude ?? 5,
      frequency: spec.frequency ?? def.frequency ?? 2.0,
      waveform: spec.waveform ?? def.waveform ?? 'sine',
      offset: spec.offset ?? def.offset ?? 0,
      resistance: spec.resistance ?? def.resistance ?? 330,
      wiper: spec.wiper ?? def.wiper ?? 0.5,
      closed: spec.closed ?? def.closed ?? false,
      vf: spec.vf ?? def.vf ?? 2.0,
      color: spec.color ?? def.color ?? '#22c55e',
      vz: spec.vz ?? def.vz ?? 5.1,
      rZener: spec.rZener ?? def.rZener ?? 6.0,
      capacitance: spec.capacitance ?? def.capacitance ?? 0.0005,
      inductance: spec.inductance ?? def.inductance ?? 1.0,
      rSeries: spec.rSeries ?? def.rSeries ?? 2.0,
      maxCurrent: spec.maxCurrent ?? def.maxCurrent ?? 0.08,
      breakable: spec.breakable ?? def.breakable ?? true,
      blown: Boolean(spec.blown),
      beta: spec.beta ?? def.beta ?? 100,
      // Op-Amp
      gain: spec.gain ?? def.gain ?? 10000,
      vSatPos: spec.vSatPos ?? def.vSatPos ?? 12,
      vSatNeg: spec.vSatNeg ?? def.vSatNeg ?? -12,
      rOut: spec.rOut ?? def.rOut ?? 20,
      // Puertas lógicas
      gateType: spec.gateType ?? def.gateType ?? 'AND',
      vdd: spec.vdd ?? def.vdd ?? 5.0,
      schmitt: spec.schmitt ?? def.schmitt ?? false,
      schmittState: [0, 0],
      // Estados transitorios
      prevVoltage: spec.prevVoltage ?? 0,
      prevCurrent: spec.prevCurrent ?? 0,
      // Telemetría en vivo
      pinVoltages: new Array(pinCount).fill(0),
      voltageDrop: 0,
      current: 0,
      power: 0,
      brightness: 0,
      temperature: 25,
      overTime: 0,
      instVoltage: 0,
      wiperVoltage: 0,
      wiperCurrent: 0,
      vbe: 0, vbc: 0, vce: 0, ib: 0, ic: 0, ie: 0,
      vDiff: 0,
      vOut: 0,
      saturated: false,
      logicOut: 0,
      region: 'BLOQUEO',
	  // Fase 3: Electromecánica y Magnetismo
      linkedBodyId: spec.linkedBodyId ?? null,
      ke: spec.ke ?? def.ke ?? 0.85,
      rArmature: spec.rArmature ?? def.rArmature ?? 4.0,
      rotorAngle: 0,
      rotorOmega: 0,
      backEmf: 0,
      emTorque: 0,
      rCoil: spec.rCoil ?? def.rCoil ?? 100,
      pullCurrent: spec.pullCurrent ?? def.pullCurrent ?? 0.03,
      dropCurrent: spec.dropCurrent ?? def.dropCurrent ?? 0.015,
      normallyClosed: Boolean(spec.normallyClosed ?? def.normallyClosed),
      energized: false,
      relayTimer: 0,
      contactCurrent: 0,
      forceConstant: spec.forceConstant ?? def.forceConstant ?? 18,
      axialForce: 0,
      kMag: spec.kMag ?? def.kMag ?? 2.8,
      magneticMoment: 0
    };

    this.components.push(comp);
    return comp;
  }

  addWire(spec) {
    if (spec.fromCompId === spec.toCompId && spec.fromPin === spec.toPin) return null;
    const dup = this.wires.find((w) =>
      (w.fromCompId === spec.fromCompId && w.fromPin === spec.fromPin && w.toCompId === spec.toCompId && w.toPin === spec.toPin) ||
      (w.fromCompId === spec.toCompId && w.fromPin === spec.toPin && w.toCompId === spec.fromCompId && w.toPin === spec.fromPin)
    );
    if (dup) return dup;

    const id = spec.id ?? this.nextId++;
    if (id >= this.nextId) this.nextId = id + 1;

    const wire = {
      id,
      fromCompId: spec.fromCompId,
      fromPin: spec.fromPin,
      toCompId: spec.toCompId,
      toPin: spec.toPin,
      resistance: spec.resistance ?? 0.01,
      current: 0,
      voltage: 0
    };
    this.wires.push(wire);
    return wire;
  }

  getBody(id) { return id == null ? null : this.bodies.find((b) => b.id === id) || null; }
  getJoint(id) { return id == null ? null : this.joints.find((j) => j.id === id) || null; }
  getComponent(id) { return id == null ? null : this.components.find((c) => c.id === id) || null; }
  getWire(id) { return id == null ? null : this.wires.find((w) => w.id === id) || null; }

  removeBody(id) {
    this.bodies = this.bodies.filter((b) => b.id !== id);
    this.joints = this.joints.filter((j) => j.bodyAId !== id && j.bodyBId !== id);
    for (const c of this.components) {
      if (c.linkedBodyId === id) c.linkedBodyId = null;
    }
  }

  removeJoint(id) { this.joints = this.joints.filter((j) => j.id !== id); }

  removeComponent(id) {
    this.components = this.components.filter((c) => c.id !== id);
    this.wires = this.wires.filter((w) => w.fromCompId !== id && w.toCompId !== id);
  }

  removeWire(id) { this.wires = this.wires.filter((w) => w.id !== id); }

  localToWorld(entity, local) {
    const c = Math.cos(entity.angle);
    const s = Math.sin(entity.angle);
    return {
      x: entity.x + local.x * c - local.y * s,
      y: entity.y + local.x * s + local.y * c
    };
  }

  worldToLocal(entity, wx, wy) {
    const dx = wx - entity.x;
    const dy = wy - entity.y;
    const c = Math.cos(entity.angle);
    const s = Math.sin(entity.angle);
    return {
      x: dx * c + dy * s,
      y: -dx * s + dy * c
    };
  }

  getPinCount(comp) {
    return getPinOffsets(comp.type).length;
  }

  getPinWorldPos(comp, pinIndex) {
    const offsets = getPinOffsets(comp.type);
    const loc = offsets[pinIndex] || offsets[0];
    return this.localToWorld(comp, loc);
  }

  getWireEndpoints(wire) {
    const cA = this.getComponent(wire.fromCompId);
    const cB = this.getComponent(wire.toCompId);
    if (!cA || !cB) return null;
    return {
      pA: this.getPinWorldPos(cA, wire.fromPin),
      pB: this.getPinWorldPos(cB, wire.toPin)
    };
  }

  getJointEndpoints(joint) {
    const bodyA = this.getBody(joint.bodyAId);
    const bodyB = this.getBody(joint.bodyBId);
    if (!bodyA) return null;
    const pA = this.localToWorld(bodyA, joint.localA);
    const pB = bodyB ? this.localToWorld(bodyB, joint.localB) : { ...joint.localB };
    return { bodyA, bodyB, pA, pB };
  }

  // --- HIT TESTS ---
  hitTestPin(wx, wy, tolerance = 0.12) {
    let best = null;
    let bestD = tolerance;
    for (const c of this.components) {
      const count = this.getPinCount(c);
      for (let p = 0; p < count; p++) {
        const pos = this.getPinWorldPos(c, p);
        const d = Math.hypot(wx - pos.x, wy - pos.y);
        if (d < bestD) {
          bestD = d;
          best = { comp: c, pinIndex: p, x: pos.x, y: pos.y };
        }
      }
    }
    return best;
  }

  hitTestComponent(wx, wy) {
    for (let i = this.components.length - 1; i >= 0; i--) {
      const c = this.components[i];
      const loc = this.worldToLocal(c, wx, wy);
      if (c.type === 'npn' || c.type === 'opamp' || c.type === 'logic_gate') {
        if (Math.abs(loc.x) <= 0.29 && Math.abs(loc.y) <= 0.29) return c;
      } else if (c.type === 'potentiometer') {
        if (Math.abs(loc.x) <= 0.29 && loc.y >= -0.28 && loc.y <= 0.16) return c;
      } else if (c.type === 'gnd') {
        if (Math.abs(loc.x) <= 0.18 && loc.y >= -0.28 && loc.y <= 0.16) return c;
      } else if (['npn', 'opamp', 'logic_gate', 'relay'].includes(c.type)) {
        if (Math.abs(loc.x) <= 0.29 && Math.abs(loc.y) <= 0.29) return c;
      } else {
        if (Math.abs(loc.x) <= 0.29 && Math.abs(loc.y) <= 0.17) return c;
      }
    }
    return null;
  }

  hitTestWire(wx, wy, tolerance = 0.09) {
    for (let i = this.wires.length - 1; i >= 0; i--) {
      const w = this.wires[i];
      const ep = this.getWireEndpoints(w);
      if (!ep) continue;
      if (pointToSegmentDist(wx, wy, ep.pA.x, ep.pA.y, ep.pB.x, ep.pB.y) <= tolerance) return w;
    }
    return null;
  }

  hitTestBody(wx, wy) {
    for (let i = this.bodies.length - 1; i >= 0; i--) {
      const b = this.bodies[i];
      const local = this.worldToLocal(b, wx, wy);
      if (b.type === 'box') {
        if (Math.abs(local.x) <= b.width / 2 && Math.abs(local.y) <= b.height / 2) return b;
      } else {
        const r = b.type === 'gear' ? b.radius + b.module * 0.9 : b.radius;
        if (local.x * local.x + local.y * local.y <= r * r) return b;
      }
    }
    return null;
  }

  hitTestAllBodies(wx, wy) {
    const hits = [];
    for (let i = this.bodies.length - 1; i >= 0; i--) {
      const b = this.bodies[i];
      const local = this.worldToLocal(b, wx, wy);
      if (b.type === 'box') {
        if (Math.abs(local.x) <= b.width / 2 && Math.abs(local.y) <= b.height / 2) hits.push(b);
      } else {
        const r = b.type === 'gear' ? b.radius + b.module * 0.9 : b.radius;
        if (local.x * local.x + local.y * local.y <= r * r) hits.push(b);
      }
    }
    return hits;
  }

  hitTestJoint(wx, wy, tolerance = 0.14) {
    for (let i = this.joints.length - 1; i >= 0; i--) {
      const j = this.joints[i];
      const ep = this.getJointEndpoints(j);
      if (!ep) continue;
      if (j.type === 'pin') {
        if (Math.hypot(wx - ep.pA.x, wy - ep.pA.y) <= tolerance) return j;
      } else {
        if (pointToSegmentDist(wx, wy, ep.pA.x, ep.pA.y, ep.pB.x, ep.pB.y) <= tolerance * 0.75) return j;
      }
    }
    return null;
  }

  toJSON() {
    return {
      version: 2.2,
      gravityEnabled: this.gravityEnabled,
      gravity: this.gravity,
      bodies: this.bodies.map((b) => ({
        id: b.id, type: b.type, name: b.name,
        x: b.x, y: b.y, angle: b.angle,
        width: b.width, height: b.height, radius: b.radius,
        teeth: b.teeth, module: b.module,
        materialId: b.materialId, isStatic: b.isStatic,
        collisionLayer: b.collisionLayer, frictionOverride: b.frictionOverride, 
		magnetStrength: b.magnetStrength, 
		hubRadius: b.hubRadius, bladeCount: b.bladeCount, bladeThickness: b.bladeThickness
      })),
      joints: this.joints.map((j) => ({
        id: j.id, type: j.type,
        bodyAId: j.bodyAId, bodyBId: j.bodyBId,
        localA: j.localA, localB: j.localB,
        length: j.length, stiffness: j.stiffness, damping: j.damping,
        motorEnabled: j.motorEnabled, motorSpeed: j.motorSpeed, maxTorque: j.maxTorque,
        breakable: j.breakable, maxStress: j.maxStress
      })),
      components: this.components.map((c) => ({
        id: c.id, type: c.type, name: c.name,
        x: c.x, y: c.y, angle: c.angle,
        voltage: c.voltage, rInt: c.rInt,
        amplitude: c.amplitude, frequency: c.frequency, waveform: c.waveform, offset: c.offset,
        resistance: c.resistance, wiper: c.wiper,
        closed: c.closed, vf: c.vf, color: c.color,
        vz: c.vz, rZener: c.rZener,
        capacitance: c.capacitance, inductance: c.inductance, rSeries: c.rSeries,
        maxCurrent: c.maxCurrent, breakable: c.breakable, blown: c.blown, beta: c.beta,
        gain: c.gain, vSatPos: c.vSatPos, vSatNeg: c.vSatNeg, rOut: c.rOut,
        gateType: c.gateType, vdd: c.vdd, schmitt: c.schmitt,
		linkedBodyId: c.linkedBodyId, ke: c.ke, rArmature: c.rArmature,
        rCoil: c.rCoil, pullCurrent: c.pullCurrent, dropCurrent: c.dropCurrent,
        normallyClosed: c.normallyClosed, forceConstant: c.forceConstant, kMag: c.kMag
      })),
      wires: this.wires.map((w) => ({
        id: w.id, fromCompId: w.fromCompId, fromPin: w.fromPin,
        toCompId: w.toCompId, toPin: w.toPin, resistance: w.resistance
      })),
	  emitters: this.emitters.map((e) => ({
        id: e.id, name: e.name, x: e.x, y: e.y, angle: e.angle,
        fluidType: e.fluidType, speed: e.speed, rate: e.rate,
        enabled: e.enabled, particleLife: e.particleLife
      })),
      particles: this.particles.map((p) => [
        +p.x.toFixed(3), +p.y.toFixed(3), p.type === 'oil' ? 1 : 0, p.maxLife
      ])
    };
  }

  fromJSON(data) {
    this.clear();
    this.gravityEnabled = data.gravityEnabled ?? true;
    if (data.gravity) this.gravity = { ...data.gravity };
    (data.bodies || []).forEach((b) => this.addBody(b));
    (data.joints || []).forEach((j) => this.addJoint(j));
    (data.components || []).forEach((c) => this.addComponent(c));
    (data.wires || []).forEach((w) => this.addWire(w));
	(data.emitters || []).forEach((e) => this.addEmitter(e));
	(data.particles || []).forEach((p) => this.addParticle(p[0], p[1], p[2] ? 'oil' : 'water', 0, 0, p[3] || 0));
  }

// --- FLUIDOS Y EMISORES (Fase 4) ---
  addEmitter(spec) {
    const id = spec.id ?? this.nextId++;
    if (id >= this.nextId) this.nextId = id + 1;

    const emitter = {
      id,
      name: spec.name || `Emisor ${id}`,
      x: spec.x ?? 0,
      y: spec.y ?? -0.8,
      angle: spec.angle ?? Math.PI / 2,
      fluidType: spec.fluidType || 'water',
      speed: spec.speed ?? 3.4,
      rate: spec.rate ?? 48,
      enabled: spec.enabled ?? true,
      particleLife: spec.particleLife ?? 7.5,
      accum: 0
    };
    this.emitters.push(emitter);
    return emitter;
  }

  getEmitter(id) {
    return id == null ? null : this.emitters.find((e) => e.id === id) || null;
  }

  removeEmitter(id) {
    this.emitters = this.emitters.filter((e) => e.id !== id);
  }

  hitTestEmitter(wx, wy, tolerance = 0.16) {
    for (let i = this.emitters.length - 1; i >= 0; i--) {
      const e = this.emitters[i];
      if (Math.hypot(wx - e.x, wy - e.y) <= tolerance) return e;
    }
    return null;
  }

  addParticle(x, y, fluidType = 'water', vx = 0, vy = 0, maxLife = 0) {
    const isOil = fluidType === 'oil';
    this.particles.push({
      x, y, px: x, py: y, vx, vy,
      type: isOil ? 'oil' : 'water',
      density: isOil ? 0.78 : 1.0,
      viscosity: isOil ? 0.22 : 0.035,
      life: 0,
      maxLife
    });
  }

  clearFluids() {
    this.particles = [];
  }
}

function pointToSegmentDist(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-8) return Math.hypot(px - x1, py - y1);
  let t = ((px - x1) * dx + (py - y1) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}