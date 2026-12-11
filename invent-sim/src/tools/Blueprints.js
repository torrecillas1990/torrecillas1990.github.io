export const BLUEPRINTS = {
  // --- NUEVAS DEMOS MNA AVANZADO ---
  rlc_resonance: (world) => {
    world.clear();
    world.gravityEnabled = true;

    // Resonancia RLC serie: L = 1.5 H, C = 2500 µF -> f0 ≈ 2.6 Hz (Q ≈ 1.75)
    const ac  = world.addComponent({ type: 'ac_source', name: 'Generador AC', x: -1.25, y: 0, angle: Math.PI / 2, amplitude: 5, frequency: 2.6, waveform: 'sine', offset: 0 });
    const res = world.addComponent({ type: 'resistor',  name: 'R amortiguación', x: -0.25, y: -0.75, angle: 0, resistance: 12 });
    const ind = world.addComponent({ type: 'inductor',  name: 'Bobina 1.5 H', x: 0.75, y: -0.75, angle: 0, inductance: 1.5, rSeries: 2.0 });
    const cap = world.addComponent({ type: 'capacitor', name: 'Condensador 2500µF', x: 1.5, y: 0, angle: Math.PI / 2, capacitance: 0.0025 });

    world.addWire({ fromCompId: ac.id,  fromPin: 0, toCompId: res.id, toPin: 0 });
    world.addWire({ fromCompId: res.id, fromPin: 1, toCompId: ind.id, toPin: 0 });
    world.addWire({ fromCompId: ind.id, fromPin: 1, toCompId: cap.id, toPin: 0 });
    world.addWire({ fromCompId: cap.id, fromPin: 1, toCompId: ac.id,  toPin: 1 });

    return cap.id;
  },

  npn_driver: (world) => {
    world.clear();
    world.gravityEnabled = true;

    // Amplificador / regulador con NPN controlado por potenciómetro deslizante
    const bat = world.addComponent({ type: 'battery',       name: 'Fuente 9V', x: -1.5, y: 0, angle: Math.PI / 2, voltage: 9 });
    const pot = world.addComponent({ type: 'potentiometer', name: 'Potenciómetro 10kΩ', x: -0.5, y: 0.75, angle: 0, resistance: 10000, wiper: 0.28 });
    const rb  = world.addComponent({ type: 'resistor',      name: 'R Base 10kΩ', x: 0.25, y: 0, angle: 0, resistance: 10000 });
    const npn = world.addComponent({ type: 'npn',           name: 'Q1 NPN (β=100)', x: 1.0, y: 0, angle: 0, beta: 100 });
    const rc  = world.addComponent({ type: 'resistor',      name: 'R Colector 220Ω', x: 0.25, y: -1.0, angle: 0, resistance: 220 });
    const led = world.addComponent({ type: 'led',           name: 'LED Carga', x: 1.25, y: -0.75, angle: Math.PI / 2, vf: 2.0, color: '#22c55e', maxCurrent: 0.05 });

    // Alimentación potenciómetro (pin 0 = GND, pin 1 = +9V -> subir % sube Vbase)
    world.addWire({ fromCompId: pot.id, fromPin: 0, toCompId: bat.id, toPin: 1 });
    world.addWire({ fromCompId: pot.id, fromPin: 1, toCompId: bat.id, toPin: 0 });
    // Cursor -> R Base -> Base NPN
    world.addWire({ fromCompId: pot.id, fromPin: 2, toCompId: rb.id,  toPin: 0 });
    world.addWire({ fromCompId: rb.id,  fromPin: 1, toCompId: npn.id, toPin: 0 });
    // Rama Colector (+9V -> Rc -> LED -> Colector; Emisor -> GND)
    world.addWire({ fromCompId: bat.id, fromPin: 0, toCompId: rc.id,  toPin: 0 });
    world.addWire({ fromCompId: rc.id,  fromPin: 1, toCompId: led.id, toPin: 0 });
    world.addWire({ fromCompId: led.id, fromPin: 1, toCompId: npn.id, toPin: 1 });
    world.addWire({ fromCompId: npn.id, fromPin: 2, toCompId: bat.id, toPin: 1 });

    return pot.id; // Seleccionamos el potenciómetro para poder mover el deslizador al instante
  },

  ac_rectifier: (world) => {
    world.clear();
    world.gravityEnabled = true;

    // Rectificador de media onda con LED + condensador de filtrado
    const ac   = world.addComponent({ type: 'ac_source', name: 'AC 6V 2Hz', x: -1.25, y: 0, angle: Math.PI / 2, amplitude: 6, frequency: 2.0, waveform: 'sine', offset: 0 });
    const led  = world.addComponent({ type: 'led',       name: 'LED Rectificador', x: -0.25, y: -0.75, angle: 0, vf: 2.0, color: '#38bdf8', maxCurrent: 0.08 });
    const rSer = world.addComponent({ type: 'resistor',  name: 'R serie 120Ω', x: 0.75, y: -0.75, angle: 0, resistance: 120 });
    const cap  = world.addComponent({ type: 'capacitor', name: 'Filtro 1500µF', x: 1.5, y: 0, angle: Math.PI / 2, capacitance: 0.0015 });
    const rLd  = world.addComponent({ type: 'resistor',  name: 'Carga 470Ω', x: 2.25, y: 0, angle: Math.PI / 2, resistance: 470 });

    world.addWire({ fromCompId: ac.id,   fromPin: 0, toCompId: led.id,  toPin: 0 });
    world.addWire({ fromCompId: led.id,  fromPin: 1, toCompId: rSer.id, toPin: 0 });
    world.addWire({ fromCompId: rSer.id, fromPin: 1, toCompId: cap.id,  toPin: 0 });
    world.addWire({ fromCompId: cap.id,  fromPin: 0, toCompId: rLd.id,  toPin: 0 });
    world.addWire({ fromCompId: cap.id,  fromPin: 1, toCompId: rLd.id,  toPin: 1 });
    world.addWire({ fromCompId: cap.id,  fromPin: 1, toCompId: ac.id,   toPin: 1 });

    return cap.id;
  },

  // --- DEMOS PREVIAS ---
  led_circuit: (world) => {
    world.clear();
    world.gravityEnabled = true;

    const bat = world.addComponent({ type: 'battery', name: 'Batería 9V', x: -1.0, y: 0, angle: Math.PI / 2, voltage: 9 });
    const sw  = world.addComponent({ type: 'switch',  name: 'Interruptor', x: -0.25, y: -0.75, angle: 0, closed: true });
    const res = world.addComponent({ type: 'resistor', name: 'R limitadora', x: 0.75, y: -0.75, angle: 0, resistance: 330 });
    const led = world.addComponent({ type: 'led',     name: 'LED Verde', x: 1.5, y: 0, angle: Math.PI / 2, vf: 2.0, color: '#22c55e', maxCurrent: 0.05 });
    const fus = world.addComponent({ type: 'fuse',    name: 'Fusible 80mA', x: 0.25, y: 0.75, angle: 0, maxCurrent: 0.08 });

    world.addWire({ fromCompId: bat.id, fromPin: 0, toCompId: sw.id,  toPin: 0 });
    world.addWire({ fromCompId: sw.id,  fromPin: 1, toCompId: res.id, toPin: 0 });
    world.addWire({ fromCompId: res.id, fromPin: 1, toCompId: led.id, toPin: 0 });
    world.addWire({ fromCompId: led.id, fromPin: 1, toCompId: fus.id, toPin: 1 });
    world.addWire({ fromCompId: fus.id, fromPin: 0, toCompId: bat.id, toPin: 1 });

    return led.id;
  },

  crank_gears: (world) => {
    world.clear();
    world.gravityEnabled = true;

    const mod = 0.06;
    const g1 = world.addBody({ type: 'gear', name: 'Piñón motor', x: -0.60, y: 0, teeth: 12, module: mod, materialId: 'brass' });
    world.addJoint({ type: 'pin', bodyAId: g1.id, bodyBId: null, localA: { x: 0, y: 0 }, localB: { x: g1.x, y: g1.y }, motorEnabled: true, motorSpeed: 4.2, maxTorque: 120 });

    const g2 = world.addBody({ type: 'gear', name: 'Corona conducida', x: 0.48, y: 0, angle: Math.PI / 24, teeth: 24, module: mod, materialId: 'steel' });
    world.addJoint({ type: 'pin', bodyAId: g2.id, bodyBId: null, localA: { x: 0, y: 0 }, localB: { x: g2.x, y: g2.y } });

    const piston = world.addBody({ type: 'box', name: 'Pistón', x: 2.38, y: 0, width: 0.46, height: 0.32, materialId: 'aluminum', frictionOverride: 0.04 });
    world.addBody({ type: 'box', name: 'Guía superior', x: 1.95, y: -0.24, width: 1.75, height: 0.12, materialId: 'steel', isStatic: true, frictionOverride: 0.04 });
    world.addBody({ type: 'box', name: 'Guía inferior', x: 1.95, y: 0.24, width: 1.75, height: 0.12, materialId: 'steel', isStatic: true, frictionOverride: 0.04 });

    const crankLocal = { x: 0.44, y: 0 };
    const crankWorld = world.localToWorld(g2, crankLocal);
    const rodLen = Math.hypot(piston.x - crankWorld.x, piston.y - crankWorld.y);
    world.addJoint({ type: 'rod', bodyAId: g2.id, bodyBId: piston.id, localA: crankLocal, localB: { x: 0, y: 0 }, length: rodLen, maxStress: 320 });
    return null;
  },
  
  opamp_amp: (world) => {
    world.clear();
    world.gravityEnabled = true;

    // Amplificador inversor con ganancia G = -Rf/R1 = -2.5 y saturación en ±6 V
    const ac  = world.addComponent({ type: 'ac_source', name: 'Señal AC 2Vp', x: -1.75, y: 0, angle: Math.PI / 2, amplitude: 2.0, frequency: 1.5, waveform: 'sine', offset: 0 });
    const gnd = world.addComponent({ type: 'gnd',       name: 'GND', x: -1.75, y: 0.75 });
    const r1  = world.addComponent({ type: 'resistor',  name: 'R1 (1kΩ)', x: -0.75, y: 0.25, resistance: 1000 });
    const op  = world.addComponent({ type: 'opamp',     name: 'Op-Amp ±6V', x: 0.25, y: 0, gain: 10000, vSatPos: 6, vSatNeg: -6 });
    const rf  = world.addComponent({ type: 'resistor',  name: 'Rf (2.5kΩ)', x: 0.25, y: 0.75, resistance: 2500 });
    const rl  = world.addComponent({ type: 'resistor',  name: 'Carga 1kΩ', x: 1.25, y: 0.25, angle: Math.PI / 2, resistance: 1000 });
    const g2  = world.addComponent({ type: 'gnd',       name: 'GND Carga', x: 1.25, y: 0.75 });

    world.addWire({ fromCompId: ac.id,  fromPin: 1, toCompId: gnd.id, toPin: 0 });
    world.addWire({ fromCompId: ac.id,  fromPin: 0, toCompId: r1.id,  toPin: 0 });
    world.addWire({ fromCompId: r1.id,  fromPin: 1, toCompId: op.id,  toPin: 1 }); // V-
    world.addWire({ fromCompId: op.id,  fromPin: 0, toCompId: gnd.id, toPin: 0 }); // V+ a GND
    world.addWire({ fromCompId: op.id,  fromPin: 1, toCompId: rf.id,  toPin: 0 });
    world.addWire({ fromCompId: rf.id,  fromPin: 1, toCompId: op.id,  toPin: 2 }); // OUT
    world.addWire({ fromCompId: op.id,  fromPin: 2, toCompId: rl.id,  toPin: 0 });
    world.addWire({ fromCompId: rl.id,  fromPin: 1, toCompId: g2.id,  toPin: 0 });

    return op.id;
  },

  zener_regulator: (world) => {
    world.clear();
    world.gravityEnabled = true;

    // Entrada rizada 7 V .. 13 V regulada a 5.1 V mediante Diodo Zener
    const ac  = world.addComponent({ type: 'ac_source', name: 'Entrada 10V ±3V', x: -1.5, y: 0, angle: Math.PI / 2, amplitude: 3.0, frequency: 1.0, waveform: 'sine', offset: 10.0 });
    const g1  = world.addComponent({ type: 'gnd',       name: 'GND', x: -1.5, y: 0.75 });
    const rs  = world.addComponent({ type: 'resistor',  name: 'R serie 100Ω', x: -0.5, y: -0.5, resistance: 100 });
    const zen = world.addComponent({ type: 'zener',     name: 'Zener 5.1V', x: 0.5, y: 0, angle: -Math.PI / 2, vz: 5.1, rZener: 6.0 });
    const rl  = world.addComponent({ type: 'resistor',  name: 'Carga 1kΩ', x: 1.5, y: 0, angle: Math.PI / 2, resistance: 1000 });
    const g2  = world.addComponent({ type: 'gnd',       name: 'GND Salida', x: 0.5, y: 0.75 });

    world.addWire({ fromCompId: ac.id,  fromPin: 1, toCompId: g1.id,  toPin: 0 });
    world.addWire({ fromCompId: ac.id,  fromPin: 0, toCompId: rs.id,  toPin: 0 });
    world.addWire({ fromCompId: rs.id,  fromPin: 1, toCompId: zen.id, toPin: 1 }); // Cátodo
    world.addWire({ fromCompId: zen.id, fromPin: 1, toCompId: rl.id,  toPin: 0 });
    world.addWire({ fromCompId: zen.id, fromPin: 0, toCompId: g2.id,  toPin: 0 }); // Ánodo a GND
    world.addWire({ fromCompId: rl.id,  fromPin: 1, toCompId: g2.id,  toPin: 0 });

    return rl.id;
  },

  logic_sandbox: (world) => {
    world.clear();
    world.gravityEnabled = true;

    // Puerta lógica configurable (XOR por defecto) + Inversor NOT + LEDs de salida
    const vcc  = world.addComponent({ type: 'battery',    name: 'VDD 5V', x: -2.0, y: 0, angle: Math.PI / 2, voltage: 5 });
    const g1   = world.addComponent({ type: 'gnd',        name: 'GND', x: -2.0, y: 0.75 });
    const swA  = world.addComponent({ type: 'switch',     name: 'Entrada A', x: -1.0, y: -0.25, closed: true });
    const swB  = world.addComponent({ type: 'switch',     name: 'Entrada B', x: -1.0, y: 0.25,  closed: false });
    const pdA  = world.addComponent({ type: 'resistor',   name: 'Pull-down A', x: -0.5, y: -0.75, angle: Math.PI / 2, resistance: 10000 });
    const pdB  = world.addComponent({ type: 'resistor',   name: 'Pull-down B', x: -0.5, y: 0.75,  angle: Math.PI / 2, resistance: 10000 });
    const gPdA = world.addComponent({ type: 'gnd',        name: 'GND A', x: -0.5, y: -1.25, angle: Math.PI });
    const gPdB = world.addComponent({ type: 'gnd',        name: 'GND B', x: -0.5, y: 1.25 });

    const gate = world.addComponent({ type: 'logic_gate', name: 'Puerta XOR', x: 0.25, y: 0, gateType: 'XOR', vdd: 5.0 });
    const rOut = world.addComponent({ type: 'resistor',   name: 'R LED 180Ω', x: 1.0, y: -0.5, resistance: 180 });
    const led1 = world.addComponent({ type: 'led',        name: 'LED Q', x: 1.75, y: -0.25, angle: Math.PI / 2, vf: 2.0, color: '#22c55e' });

    const inv  = world.addComponent({ type: 'logic_not',  name: 'NOT Q̅', x: 1.0, y: 0.5, vdd: 5.0 });
    const rInv = world.addComponent({ type: 'resistor',   name: 'R LED 180Ω', x: 1.75, y: 0.5, resistance: 180 });
    const led2 = world.addComponent({ type: 'led',        name: 'LED Q̅', x: 2.25, y: 0.75, angle: Math.PI / 2, vf: 1.8, color: '#ef4444' });
    const gOut = world.addComponent({ type: 'gnd',        name: 'GND LEDs', x: 1.75, y: 1.25 });

    world.addWire({ fromCompId: vcc.id,  fromPin: 1, toCompId: g1.id,   toPin: 0 });
    world.addWire({ fromCompId: vcc.id,  fromPin: 0, toCompId: swA.id,  toPin: 0 });
    world.addWire({ fromCompId: vcc.id,  fromPin: 0, toCompId: swB.id,  toPin: 0 });
    world.addWire({ fromCompId: swA.id,  fromPin: 1, toCompId: gate.id, toPin: 0 });
    world.addWire({ fromCompId: swB.id,  fromPin: 1, toCompId: gate.id, toPin: 1 });
    world.addWire({ fromCompId: gate.id, fromPin: 0, toCompId: pdA.id,  toPin: 1 });
    world.addWire({ fromCompId: pdA.id,  fromPin: 0, toCompId: gPdA.id, toPin: 0 });
    world.addWire({ fromCompId: gate.id, fromPin: 1, toCompId: pdB.id,  toPin: 0 });
    world.addWire({ fromCompId: pdB.id,  fromPin: 1, toCompId: gPdB.id, toPin: 0 });

    world.addWire({ fromCompId: gate.id, fromPin: 2, toCompId: rOut.id, toPin: 0 });
    world.addWire({ fromCompId: rOut.id, fromPin: 1, toCompId: led1.id, toPin: 0 });
    world.addWire({ fromCompId: led1.id, fromPin: 1, toCompId: gOut.id, toPin: 0 });

    world.addWire({ fromCompId: gate.id, fromPin: 2, toCompId: inv.id,  toPin: 0 });
    world.addWire({ fromCompId: inv.id,  fromPin: 1, toCompId: rInv.id, toPin: 0 });
    world.addWire({ fromCompId: rInv.id, fromPin: 1, toCompId: led2.id, toPin: 0 });
    world.addWire({ fromCompId: led2.id, fromPin: 1, toCompId: gOut.id, toPin: 0 });

    return gate.id;
  },

  schmitt_clock: (world) => {
    world.clear();
    world.gravityEnabled = true;

    // Oscilador de relajación RC con inversor Schmitt (~1.6 Hz)
    const inv = world.addComponent({ type: 'logic_not', name: 'NOT Schmitt', x: 0, y: 0, vdd: 5.0, schmitt: true });
    const rFb = world.addComponent({ type: 'resistor',  name: 'R realim. 1kΩ', x: 0, y: -0.75, resistance: 1000 });
    const cap = world.addComponent({ type: 'capacitor', name: 'C 500µF', x: -0.75, y: 0.25, angle: Math.PI / 2, capacitance: 0.0005 });
    const rLd = world.addComponent({ type: 'resistor',  name: 'R LED 180Ω', x: 0.75, y: 0, resistance: 180 });
    const led = world.addComponent({ type: 'led',       name: 'LED Reloj', x: 1.5, y: 0.25, angle: Math.PI / 2, vf: 2.0, color: '#38bdf8' });
    const gnd = world.addComponent({ type: 'gnd',       name: 'GND', x: 0.25, y: 1.0 });

    world.addWire({ fromCompId: inv.id, fromPin: 1, toCompId: rFb.id, toPin: 1 });
    world.addWire({ fromCompId: rFb.id, fromPin: 0, toCompId: inv.id, toPin: 0 });
    world.addWire({ fromCompId: inv.id, fromPin: 0, toCompId: cap.id, toPin: 0 });
    world.addWire({ fromCompId: cap.id, fromPin: 1, toCompId: gnd.id, toPin: 0 });
    world.addWire({ fromCompId: inv.id, fromPin: 1, toCompId: rLd.id, toPin: 0 });
    world.addWire({ fromCompId: rLd.id, fromPin: 1, toCompId: led.id, toPin: 0 });
    world.addWire({ fromCompId: led.id, fromPin: 1, toCompId: gnd.id, toPin: 0 });

    return inv.id;
  },
  
  motor_generator: (world) => {
    world.clear();
    world.gravityEnabled = true;

    // Grupo Motor-Generador acoplado por tren de engranajes 1:1
    const mod = 0.06;
    const g1 = world.addBody({ type: 'gear', name: 'Engranaje Motor', x: -0.48, y: 0.45, teeth: 16, module: mod, materialId: 'brass' });
    const g2 = world.addBody({ type: 'gear', name: 'Engranaje Generador', x: 0.48, y: 0.45, angle: Math.PI / 16, teeth: 16, module: mod, materialId: 'steel' });

    world.addJoint({ type: 'pin', bodyAId: g1.id, bodyBId: null, localA: { x: 0, y: 0 }, localB: { x: g1.x, y: g1.y } });
    world.addJoint({ type: 'pin', bodyAId: g2.id, bodyBId: null, localA: { x: 0, y: 0 }, localB: { x: g2.x, y: g2.y } });

    // Circuito 1 (Izquierda): Alimentación DC 12V -> Interruptor -> Motor DC vinculado a g1
    const bat = world.addComponent({ type: 'battery',  name: 'Batería 12V', x: -2.0, y: -0.5, angle: Math.PI / 2, voltage: 12 });
    const sw  = world.addComponent({ type: 'switch',   name: 'Arranque', x: -1.25, y: -1.0, closed: true });
    const m1  = world.addComponent({ type: 'dc_motor', name: 'Motor M1', x: -0.5, y: -0.5, ke: 0.9, rArmature: 4.0, linkedBodyId: g1.id });

    world.addWire({ fromCompId: bat.id, fromPin: 0, toCompId: sw.id,  toPin: 0 });
    world.addWire({ fromCompId: sw.id,  fromPin: 1, toCompId: m1.id,  toPin: 0 });
    world.addWire({ fromCompId: m1.id,  fromPin: 1, toCompId: bat.id, toPin: 1 });

    // Circuito 2 (Derecha): Generador G2 vinculado a g2 -> R 330Ω -> LED Verde
    const g2c = world.addComponent({ type: 'dc_motor', name: 'Generador G2', x: 0.5, y: -0.5, ke: 0.9, rArmature: 4.0, linkedBodyId: g2.id });
    const res = world.addComponent({ type: 'resistor', name: 'R carga 330Ω', x: 1.25, y: -1.0, resistance: 330 });
    const led = world.addComponent({ type: 'led',      name: 'LED Generado', x: 2.0, y: -0.5, angle: Math.PI / 2, vf: 2.0, color: '#22c55e', maxCurrent: 0.06 });

    // Como g2 gira en sentido inverso a g1 (w2 < 0), el pin 1 de G2 es el polo positivo generado
    world.addWire({ fromCompId: g2c.id, fromPin: 1, toCompId: res.id, toPin: 0 });
    world.addWire({ fromCompId: res.id, fromPin: 1, toCompId: led.id, toPin: 0 });
    world.addWire({ fromCompId: led.id, fromPin: 1, toCompId: g2c.id, toPin: 0 });

    return m1.id;
  },

  relay_electromagnet: (world) => {
    world.clear();
    world.gravityEnabled = true;

    // Circuito de control (5V) -> Interruptor -> Bobina del Relé
    const vCtrl = world.addComponent({ type: 'battery', name: 'Control 5V', x: -2.0, y: -0.25, angle: Math.PI / 2, voltage: 5 });
    const sw    = world.addComponent({ type: 'switch',  name: 'Botón Grúa', x: -1.25, y: -0.75, closed: true });
    const rel   = world.addComponent({ type: 'relay',   name: 'Relé 5V', x: -0.25, y: -0.25, rCoil: 100, pullCurrent: 0.03, dropCurrent: 0.015 });

    world.addWire({ fromCompId: vCtrl.id, fromPin: 0, toCompId: sw.id,    toPin: 0 });
    world.addWire({ fromCompId: sw.id,    fromPin: 1, toCompId: rel.id,   toPin: 0 });
    world.addWire({ fromCompId: rel.id,   fromPin: 1, toCompId: vCtrl.id, toPin: 1 });

    // Circuito de potencia aislado (12V) -> Contacto del Relé -> Electroimán
    const vPwr = world.addComponent({ type: 'battery',       name: 'Potencia 12V', x: 0.5, y: -1.0, voltage: 12 });
    const em   = world.addComponent({ type: 'electromagnet', name: 'Electroimán Grúa', x: 1.5, y: -0.25, angle: Math.PI / 2, rCoil: 10, kMag: 2.9 });

    world.addWire({ fromCompId: vPwr.id, fromPin: 0, toCompId: rel.id,  toPin: 2 });
    world.addWire({ fromCompId: rel.id,  fromPin: 3, toCompId: em.id,   toPin: 0 });
    world.addWire({ fromCompId: em.id,   fromPin: 1, toCompId: vPwr.id, toPin: 1 });

    // Tope no magnético (madera) bajo el electroimán + bloque de acero sobre la mesa
    world.addBody({ type: 'box', name: 'Carcasa madera', x: 1.5, y: 0.02, width: 0.55, height: 0.08, materialId: 'wood', isStatic: true });
    world.addBody({ type: 'box', name: 'Bloque Acero',   x: 1.5, y: 0.34, width: 0.38, height: 0.18, materialId: 'steel' });
    world.addBody({ type: 'box', name: 'Mesa trabajo',   x: 1.5, y: 0.55, width: 1.8,  height: 0.18, materialId: 'wood', isStatic: true });

    return em.id;
  },

  magnetic_compass: (world) => {
    world.clear();
    world.gravityEnabled = false;

    // Generador AC cuadrado invirtiendo un electroimán + brújula de neodimio + solenoide con pistón
    const ac  = world.addComponent({ type: 'ac_source',     name: 'AC Cuadrada 0.4Hz', x: -1.75, y: -0.25, angle: Math.PI / 2, amplitude: 12, frequency: 0.4, waveform: 'square', offset: 0 });
    const em  = world.addComponent({ type: 'electromagnet', name: 'Estator AC', x: -0.5, y: -0.25, angle: 0, rCoil: 10, kMag: 2.8 });
    const sol = world.addComponent({ type: 'solenoid',      name: 'Solenoide Lineal', x: -0.5, y: 0.75, angle: 0, rCoil: 12, forceConstant: 20, kMag: 1.8 });

    world.addWire({ fromCompId: ac.id,  fromPin: 0, toCompId: em.id,  toPin: 0 });
    world.addWire({ fromCompId: em.id,  fromPin: 1, toCompId: ac.id,  toPin: 1 });
    world.addWire({ fromCompId: ac.id,  fromPin: 0, toCompId: sol.id, toPin: 0 });
    world.addWire({ fromCompId: sol.id, fromPin: 1, toCompId: ac.id,  toPin: 1 });

    // Brújula de neodimio pivoteada en el centro (gira 180° cada vez que se invierte el campo B)
    const compass = world.addBody({
      type: 'box', name: 'Brújula Neodimio', x: 0.55, y: -0.25, angle: 0.6,
      width: 0.54, height: 0.15, materialId: 'neodymium', magnetStrength: 2.4
    });
    world.addJoint({ type: 'pin', bodyAId: compass.id, bodyBId: null, localA: { x: 0, y: 0 }, localB: { x: compass.x, y: compass.y } });

    // Émbolo deslizante vinculado al solenoide con muelle de retorno
    const plunger = world.addBody({
      type: 'box', name: 'Émbolo actuador', x: 0.55, y: 0.75,
      width: 0.44, height: 0.16, materialId: 'aluminum', frictionOverride: 0.05
    });
    sol.linkedBodyId = plunger.id;

    world.addBody({ type: 'box', name: 'Guía sup.', x: 0.65, y: 0.59, width: 1.5, height: 0.08, materialId: 'wood', isStatic: true, frictionOverride: 0.05 });
    world.addBody({ type: 'box', name: 'Guía inf.', x: 0.65, y: 0.91, width: 1.5, height: 0.08, materialId: 'wood', isStatic: true, frictionOverride: 0.05 });
    world.addJoint({
      type: 'spring', bodyAId: plunger.id, bodyBId: null,
      localA: { x: 0.22, y: 0 }, localB: { x: 1.35, y: 0.75 },
      length: 0.58, stiffness: 45, damping: 6
    });

    return em.id;
  },
  
  hydro_turbine: (world) => {
    world.clear();
    world.gravityEnabled = true;

    // 1. Turbina hidráulica de 8 palas (madera ligera para respuesta ágil)
    const turbine = world.addBody({
      type: 'turbine', name: 'Turbina Hidro', x: -0.45, y: 0.20,
      radius: 0.56, hubRadius: 0.14, bladeCount: 8, bladeThickness: 0.045,
      materialId: 'wood'
    });
    world.addJoint({
      type: 'pin', bodyAId: turbine.id, bodyBId: null,
      localA: { x: 0, y: 0 }, localB: { x: turbine.x, y: turbine.y }
    });

    // 2. Canal de desagüe inclinado bajo la turbina
    world.addBody({
      type: 'box', name: 'Desagüe', x: -0.35, y: 1.05, angle: 0.22,
      width: 1.7, height: 0.12, materialId: 'steel', isStatic: true
    });

    // 3. Emisor de agua apuntando a las palas superiores derechas (giro horario -> w > 0)
    world.addEmitter({
      name: 'Chorro Presa', x: -0.95, y: -0.85, angle: 0.52,
      fluidType: 'water', speed: 3.4, rate: 54, enabled: true, particleLife: 5.5
    });

    // 4. Generador DC acoplado al eje de la turbina + Interruptor de carga + R 120Ω + LED Verde
    const gen = world.addComponent({
      type: 'dc_motor', name: 'Generador Hidro', x: 0.95, y: -0.25,
      ke: 0.95, rArmature: 3.5, linkedBodyId: turbine.id
    });
    const sw  = world.addComponent({ type: 'switch',   name: 'Carga LED', x: 1.75, y: -0.75, closed: true });
    const res = world.addComponent({ type: 'resistor', name: 'R limit. 120Ω', x: 2.50, y: -0.75, resistance: 120 });
    const led = world.addComponent({ type: 'led',      name: 'LED Hidro', x: 3.00, y: 0.0, angle: Math.PI / 2, vf: 2.0, color: '#22c55e', maxCurrent: 0.08 });

    // Con w > 0 el pin 0 del generador es positivo (+) y el pin 1 negativo (-)
    world.addWire({ fromCompId: gen.id, fromPin: 0, toCompId: sw.id,  toPin: 0 });
    world.addWire({ fromCompId: sw.id,  fromPin: 1, toCompId: res.id, toPin: 0 });
    world.addWire({ fromCompId: res.id, fromPin: 1, toCompId: led.id, toPin: 0 });
    world.addWire({ fromCompId: led.id, fromPin: 1, toCompId: gen.id, toPin: 1 });

    return gen.id;
  },

  buoyancy_tank: (world) => {
    world.clear();
    world.gravityEnabled = true;

    // Depósito rígido
    world.addBody({ type: 'box', name: 'Fondo tanque', x: 0,     y: 1.15, width: 3.0,  height: 0.18, materialId: 'steel', isStatic: true });
    world.addBody({ type: 'box', name: 'Pared izq.',   x: -1.41, y: 0.20, width: 0.18, height: 1.90, materialId: 'steel', isStatic: true });
    world.addBody({ type: 'box', name: 'Pared der.',   x: 1.41,  y: 0.20, width: 0.18, height: 1.90, materialId: 'steel', isStatic: true });

    // Agua abajo (densidad 1.0) y aceite arriba (densidad 0.78)
    for (let y = 0.56; y <= 0.99; y += 0.070) {
      for (let x = -1.24; x <= 1.24; x += 0.072) {
        world.addParticle(x + (Math.random() - 0.5) * 0.01, y, 'water', 0, 0, 0);
      }
    }
    for (let y = 0.28; y <= 0.49; y += 0.072) {
      for (let x = -1.22; x <= 1.22; x += 0.076) {
        world.addParticle(x + (Math.random() - 0.5) * 0.01, y, 'oil', 0, 0, 0);
      }
    }

    // 3 bloques de distinta densidad: Madera (0.75 flota), Caucho (1.20 se hunde lento), Acero (7.85 se hunde rápido)
    world.addBody({ type: 'box', name: 'Madera (0.75)', x: -0.78, y: -0.02, width: 0.44, height: 0.24, materialId: 'wood' });
    world.addBody({ type: 'box', name: 'Caucho (1.20)', x: 0.0,   y: -0.02, width: 0.36, height: 0.24, materialId: 'rubber' });
    world.addBody({ type: 'box', name: 'Acero (7.85)',  x: 0.78,  y: -0.02, width: 0.34, height: 0.22, materialId: 'steel' });

    // Emisor superior listo para activar y añadir más aceite o agua
    world.addEmitter({
      name: 'Grifo superior', x: -0.85, y: -0.95, angle: Math.PI / 2,
      fluidType: 'oil', speed: 2.2, rate: 36, enabled: false, particleLife: 0
    });

    return null;
  },

  empty: (world) => {
    world.clear();
    world.gravityEnabled = true;
    world.addBody({ type: 'box', name: 'Mesa de trabajo', x: 0, y: 1.6, width: 6.0, height: 0.25, materialId: 'steel', isStatic: true });
    return null;
  }
};