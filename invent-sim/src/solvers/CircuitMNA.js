// Solver MNA de señal mixta (analógica + digital):
// DC/AC, R, Potenciómetro, C, L, Interruptor, Fusible, LED, Diodo Zener,
// Transistor NPN (Ebers-Moll), Op-Amp saturado, Puertas Lógicas (AND/OR/NAND/NOR/XOR/NOT) y GND.

const GMIN = 1e-8;
const LED_V_THERMAL = 0.0517;
const LED_RON = 8.0;

const ZENER_VT_FWD = 0.02585;
const ZENER_VT_REV = 0.035;
const ZENER_RON_FWD = 5.0;

const BJT_VT = 0.02585;
const BJT_IS = 1e-13;
const BJT_LOG_IS = Math.log(BJT_IS);
const BJT_GMAX = 10.0;
const BJT_BETA_R = 2.0;

export class CircuitMNA {
  constructor() {
    this.substeps = 4;
    this.maxNRIterations = 28;
  }

  step(world, dt) {
    if (world.components.length === 0) return;
    const subDt = dt / this.substeps;
    const baseTime = Math.max(0, world.time - dt);
    for (let s = 1; s <= this.substeps; s++) {
      this.solveSubstep(world, subDt, baseTime + s * subDt);
    }
  }

  solveSubstep(world, dt, simTime) {
    const comps = world.components;
    const wires = world.wires;

    // 1. Indexar pines
    const pinIndexMap = new Map();
    let totalPins = 0;
    for (const c of comps) {
      const count = world.getPinCount(c);
      for (let p = 0; p < count; p++) {
        pinIndexMap.set(`${c.id}:${p}`, totalPins++);
      }
    }

    // 2. Construir grafo de islas y asignar nodos de referencia 0 V
    const adj = Array.from({ length: totalPins }, () => []);
    for (const c of comps) {
      const count = world.getPinCount(c);
      if (count < 2) continue;
      if (c.type === 'relay') {
        // Bobina (0-1) aislada galvánicamente del contacto (2-3)
        const p0 = pinIndexMap.get(`${c.id}:0`);
        const p1 = pinIndexMap.get(`${c.id}:1`);
        const p2 = pinIndexMap.get(`${c.id}:2`);
        const p3 = pinIndexMap.get(`${c.id}:3`);
        adj[p0].push(p1); adj[p1].push(p0);
        adj[p2].push(p3); adj[p3].push(p2);
        continue;
      }
      const p0 = pinIndexMap.get(`${c.id}:0`);
      for (let p = 1; p < count; p++) {
        const pk = pinIndexMap.get(`${c.id}:${p}`);
        adj[p0].push(pk);
        adj[pk].push(p0);
      }
    }
    for (const w of wires) {
      const a = pinIndexMap.get(`${w.fromCompId}:${w.fromPin}`);
      const b = pinIndexMap.get(`${w.toCompId}:${w.toPin}`);
      if (a != null && b != null) {
        adj[a].push(b);
        adj[b].push(a);
      }
    }

    // Todos los símbolos GND se fijan directamente a 0 V
    const groundPins = new Set();
    for (const c of comps) {
      if (c.type === 'gnd') groundPins.add(pinIndexMap.get(`${c.id}:0`));
    }

    const sourceNegPins = new Set(
      comps
        .filter((c) => c.type === 'battery' || c.type === 'ac_source')
        .map((c) => pinIndexMap.get(`${c.id}:1`))
    );

    const visited = new Uint8Array(totalPins);
    for (let i = 0; i < totalPins; i++) {
      if (visited[i]) continue;
      const queue = [i];
      visited[i] = 1;
      const island = [];
      let hasExplicitGnd = false;
      while (queue.length > 0) {
        const curr = queue.shift();
        island.push(curr);
        if (groundPins.has(curr)) hasExplicitGnd = true;
        for (const nxt of adj[curr]) {
          if (!visited[nxt]) {
            visited[nxt] = 1;
            queue.push(nxt);
          }
        }
      }
      if (!hasExplicitGnd) {
        let ref = island.find((idx) => sourceNegPins.has(idx));
        if (ref == null) ref = island[0];
        groundPins.add(ref);
      }
    }

    // 3. Mapear incógnitas MNA: N nodos no-tierra + M fuentes de tensión
    const nodeRow = new Int32Array(totalPins).fill(-1);
    let N = 0;
    for (let i = 0; i < totalPins; i++) {
      if (!groundPins.has(i)) nodeRow[i] = N++;
    }

    const vSources = comps.filter((c) => c.type === 'battery' || c.type === 'ac_source');
    const M = vSources.length;
    const size = N + M;
    if (size === 0) return;

    const leds = comps.filter((c) => c.type === 'led' && !c.blown);
    const zeners = comps.filter((c) => c.type === 'zener');
    const npns = comps.filter((c) => c.type === 'npn');
    const opamps = comps.filter((c) => c.type === 'opamp');
    const smoothGates = comps.filter((c) => (c.type === 'logic_gate' || c.type === 'logic_not') && !c.schmitt);
    const hasNonlinear = leds.length > 0 || zeners.length > 0 || npns.length > 0 || opamps.length > 0 || smoothGates.length > 0;

    // Semillas iniciales para Newton-Raphson
    const ledVd = new Map();
    for (const led of leds) ledVd.set(led.id, Number.isFinite(led.voltageDrop) ? led.voltageDrop : 0);

    const zenerVd = new Map();
    for (const z of zeners) zenerVd.set(z.id, Number.isFinite(z.voltageDrop) ? z.voltageDrop : 0);

    const npnState = new Map();
    for (const t of npns) {
      npnState.set(t.id, {
        vbe: Number.isFinite(t.vbe) ? t.vbe : 0,
        vbc: Number.isFinite(t.vbc) ? t.vbc : 0
      });
    }

    const opampVd = new Map();
    for (const op of opamps) opampVd.set(op.id, Number.isFinite(op.vDiff) ? op.vDiff : 0);

    const gateState = new Map();
    for (const g of smoothGates) {
      gateState.set(g.id, {
        vA: Number.isFinite(g.pinVoltages[0]) ? g.pinVoltages[0] : 0,
        vB: Number.isFinite(g.pinVoltages[1]) ? g.pinVoltages[1] : 0
      });
    }

    const acInstantV = new Map();
    for (const c of vSources) {
      if (c.type === 'ac_source') acInstantV.set(c.id, evalAcWaveform(c, simTime));
    }

    let solution = new Float64Array(size);
    const maxIter = hasNonlinear ? this.maxNRIterations : 1;

    for (let iter = 0; iter < maxIter; iter++) {
      const A = new Float64Array(size * size);
      const z = new Float64Array(size);

      const addA = (row, col, val) => {
        if (row >= 0 && col >= 0) A[row * size + col] += val;
      };
      const addZ = (row, val) => {
        if (row >= 0) z[row] += val;
      };
      const stampG = (rA, rB, g) => {
        addA(rA, rA, g);
        addA(rB, rB, g);
        addA(rA, rB, -g);
        addA(rB, rA, -g);
      };
      const stampI = (rA, rB, currentAtoB) => {
        addZ(rA, -currentAtoB);
        addZ(rB, currentAtoB);
      };

      for (let i = 0; i < N; i++) A[i * size + i] += GMIN;

      // Cables
      for (const w of wires) {
        const pA = pinIndexMap.get(`${w.fromCompId}:${w.fromPin}`);
        const pB = pinIndexMap.get(`${w.toCompId}:${w.toPin}`);
        if (pA == null || pB == null) continue;
        stampG(nodeRow[pA], nodeRow[pB], 1 / Math.max(0.001, w.resistance));
      }

      // Componentes
      let vIdx = 0;
      for (const c of comps) {
        if (c.type === 'gnd') continue;

        const r0 = nodeRow[pinIndexMap.get(`${c.id}:0`)];
        const r1 = nodeRow[pinIndexMap.get(`${c.id}:1`)];

        if (c.type === 'resistor') {
          stampG(r0, r1, 1 / Math.max(0.01, c.resistance));
        } else if (c.type === 'potentiometer') {
          const r2 = nodeRow[pinIndexMap.get(`${c.id}:2`)];
          const wRatio = Math.max(0.01, Math.min(0.99, c.wiper));
          stampG(r0, r2, 1 / Math.max(0.5, c.resistance * wRatio));
          stampG(r2, r1, 1 / Math.max(0.5, c.resistance * (1 - wRatio)));
        } else if (c.type === 'switch') {
          stampG(r0, r1, c.closed ? 100 : 1e-8);
        } else if (c.type === 'fuse') {
          stampG(r0, r1, c.blown ? 1e-8 : 100);
        } else if (c.type === 'capacitor') {
          const geq = Math.max(1e-9, c.capacitance) / Math.max(1e-6, dt);
          const ieq = geq * (c.prevVoltage || 0);
          stampG(r0, r1, geq);
          stampI(r0, r1, -ieq);
        } else if (c.type === 'inductor') {
          const invLdt = Math.max(1e-6, c.inductance) / Math.max(1e-6, dt);
          const geq = 1 / (Math.max(0.05, c.rSeries) + invLdt);
          const ieq = geq * invLdt * (c.prevCurrent || 0);
          stampG(r0, r1, geq);
          stampI(r0, r1, ieq);
        } else if (c.type === 'led') {
          if (c.blown) {
            stampG(r0, r1, 1e-8);
          } else {
            const vd = ledVd.get(c.id) ?? 0;
            const { id, gd } = evalLedModel(vd, c.vf);
            stampG(r0, r1, gd);
            stampI(r0, r1, id - gd * vd);
          }
        } else if (c.type === 'zener') {
          const vd = zenerVd.get(c.id) ?? 0;
          const { id, gd } = evalZenerModel(vd, c.vz, c.rZener);
          stampG(r0, r1, gd);
          stampI(r0, r1, id - gd * vd);
        } else if (c.type === 'npn') {
          const rB = r0, rC = r1;
          const rE = nodeRow[pinIndexMap.get(`${c.id}:2`)];
          const st = npnState.get(c.id);
          const bF = Math.max(5, c.beta || 100);
          const bR = BJT_BETA_R;

          const { i: iF, g: gF } = evalBjtJunction(st.vbe);
          const { i: iR, g: gR } = evalBjtJunction(st.vbc);
          const iFeq = iF - gF * st.vbe;
          const iReq = iR - gR * st.vbc;

          addA(rB, rB, gF / bF + gR / bR);
          addA(rB, rC, -gR / bR);
          addA(rB, rE, -gF / bF);
          addZ(rB, -(iFeq / bF + iReq / bR));

          const kR = 1 + 1 / bR;
          addA(rC, rB, gF - kR * gR);
          addA(rC, rC, kR * gR);
          addA(rC, rE, -gF);
          addZ(rC, -(iFeq - kR * iReq));

          const kF = 1 + 1 / bF;
          addA(rE, rB, -kF * gF + gR);
          addA(rE, rC, -gR);
          addA(rE, rE, kF * gF);
          addZ(rE, -(-kF * iFeq + iReq));

          stampG(rC, rE, 1e-8);
        } else if (c.type === 'opamp') {
          // Pin 0: V+, Pin 1: V-, Pin 2: OUT
          const rPlus = r0;
          const rMinus = r1;
          const rOut = nodeRow[pinIndexMap.get(`${c.id}:2`)];
          stampG(rPlus, rMinus, 1e-7); // Rin = 10 MΩ

          const vd = opampVd.get(c.id) ?? 0;
          const { vTarget, gv } = evalOpAmpModel(vd, c);
          const vEq = vTarget - gv * vd;
          const gOut = 1 / Math.max(1, c.rOut ?? 20);

          addA(rOut, rOut, gOut);
          addA(rOut, rPlus, -gOut * gv);
          addA(rOut, rMinus, gOut * gv);
          addZ(rOut, gOut * vEq);
        } else if (c.type === 'logic_gate' || c.type === 'logic_not') {
          const isNot = c.type === 'logic_not';
          const rOut = isNot ? r1 : nodeRow[pinIndexMap.get(`${c.id}:2`)];
          const gOut = 1 / Math.max(5, c.rOut ?? 40);
          const vdd = Math.max(1.5, c.vdd ?? 5.0);

          if (c.schmitt) {
            const bitA = c.schmittState[0] ? 1 : 0;
            const bitB = c.schmittState[1] ? 1 : 0;
            const outBit = evalDigitalGate(isNot ? 'NOT' : c.gateType, bitA, bitB);
            addA(rOut, rOut, gOut);
            addZ(rOut, gOut * (outBit * vdd));
          } else {
            const st = gateState.get(c.id);
            const { vTarget, gA, gB } = evalSmoothGate(isNot ? 'NOT' : c.gateType, st.vA, st.vB, vdd);
            const vEq = vTarget - gA * st.vA - (isNot ? 0 : gB * st.vB);
            addA(rOut, rOut, gOut);
            addA(rOut, r0, -gOut * gA);
            if (!isNot) addA(rOut, r1, -gOut * gB);
            addZ(rOut, gOut * vEq);
          }
        } else if (c.type === 'battery' || c.type === 'ac_source') {
          const rowV = N + vIdx++;
          const rInt = Math.max(0.01, c.rInt ?? 0.05);
          const vs = c.type === 'ac_source' ? acInstantV.get(c.id) : c.voltage;
          addA(r0, rowV, 1);
          addA(rowV, r0, 1);
          addA(r1, rowV, -1);
          addA(rowV, r1, -1);
          A[rowV * size + rowV] -= rInt;
          z[rowV] = vs;
        } else if (c.type === 'dc_motor') {
          // Equivalente Norton: Ra en serie con fuente back-EMF E = Ke * omega
          const body = world.getBody(c.linkedBodyId);
          const omega = body ? body.w : (c.rotorOmega || 0);
          const backEmf = (c.ke || 0.85) * omega;
          const gA = 1 / Math.max(0.2, c.rArmature || 4.0);
          stampG(r0, r1, gA);
          stampI(r0, r1, -gA * backEmf);

        } else if (c.type === 'electromagnet') {
          const invLdt = Math.max(1e-5, c.inductance || 0.12) / Math.max(1e-6, dt);
          const geq = 1 / (Math.max(0.2, c.rCoil || 10) + invLdt);
          const ieq = geq * invLdt * (c.prevCurrent || 0);
          stampG(r0, r1, geq);
          stampI(r0, r1, ieq);

        } else if (c.type === 'solenoid') {
          // Bobina RL + back-EMF lineal E = Kf * v_axial si está vinculado a un pistón
          const body = world.getBody(c.linkedBodyId);
          let backEmf = 0;
          if (body && !body.isStatic) {
            const vAx = body.vx * Math.cos(c.angle) + body.vy * Math.sin(c.angle);
            backEmf = (c.forceConstant || 18) * 0.05 * vAx;
          }
          const invLdt = Math.max(1e-5, c.inductance || 0.08) / Math.max(1e-6, dt);
          const geq = 1 / (Math.max(0.2, c.rCoil || 12) + invLdt);
          const ieq = geq * (invLdt * (c.prevCurrent || 0) - backEmf);
          stampG(r0, r1, geq);
          stampI(r0, r1, ieq);

        } else if (c.type === 'relay') {
          // Bobina en pines 0-1
          const invLdt = Math.max(1e-5, c.inductance || 0.15) / Math.max(1e-6, dt);
          const geq = 1 / (Math.max(1, c.rCoil || 100) + invLdt);
          const ieq = geq * invLdt * (c.prevCurrent || 0);
          stampG(r0, r1, geq);
          stampI(r0, r1, ieq);

          // Contacto conmutado aislado en pines 2-3
          const r2 = nodeRow[pinIndexMap.get(`${c.id}:2`)];
          const r3 = nodeRow[pinIndexMap.get(`${c.id}:3`)];
          const isClosed = c.normallyClosed ? !c.energized : c.energized;
		  stampG(r2, r3, isClosed ? 100 : 1e-8);
		}
      }

      const nextSol = solveLinearSystem(A, z, size);
      if (!nextSol) break;
      solution = nextSol;

      if (!hasNonlinear) break;

      let maxDelta = 0;
      const getRowV = (row) => (row >= 0 ? solution[row] : 0);

      for (const led of leds) {
        const vNew = getRowV(nodeRow[pinIndexMap.get(`${led.id}:0`)]) - getRowV(nodeRow[pinIndexMap.get(`${led.id}:1`)]);
        const vOld = ledVd.get(led.id) ?? 0;
        maxDelta = Math.max(maxDelta, Math.abs(vNew - vOld));
        ledVd.set(led.id, Math.max(vOld - 0.6, Math.min(vOld + 0.3, vNew)));
      }

      for (const zn of zeners) {
        const vNew = getRowV(nodeRow[pinIndexMap.get(`${zn.id}:0`)]) - getRowV(nodeRow[pinIndexMap.get(`${zn.id}:1`)]);
        const vOld = zenerVd.get(zn.id) ?? 0;
        maxDelta = Math.max(maxDelta, Math.abs(vNew - vOld));
        zenerVd.set(zn.id, Math.max(vOld - 0.45, Math.min(vOld + 0.35, vNew)));
      }

      for (const t of npns) {
        const vB = getRowV(nodeRow[pinIndexMap.get(`${t.id}:0`)]);
        const vC = getRowV(nodeRow[pinIndexMap.get(`${t.id}:1`)]);
        const vE = getRowV(nodeRow[pinIndexMap.get(`${t.id}:2`)]);
        const st = npnState.get(t.id);
        const newVbe = vB - vE;
        const newVbc = vB - vC;
        maxDelta = Math.max(maxDelta, Math.abs(newVbe - st.vbe), Math.abs(newVbc - st.vbc));
        st.vbe = limitJunctionVoltage(newVbe, st.vbe);
        st.vbc = limitJunctionVoltage(newVbc, st.vbc);
      }

      for (const op of opamps) {
        const vP = getRowV(nodeRow[pinIndexMap.get(`${op.id}:0`)]);
        const vM = getRowV(nodeRow[pinIndexMap.get(`${op.id}:1`)]);
        const vNew = vP - vM;
        const vOld = opampVd.get(op.id) ?? 0;
        maxDelta = Math.max(maxDelta, Math.abs(vNew - vOld));

        const vHalf = Math.max(0.1, 0.5 * ((op.vSatPos ?? 12) - (op.vSatNeg ?? -12)));
        const linBand = vHalf / Math.max(10, op.gain ?? 10000);
        let vNext = vNew;
        // Si cruza de saturación a signo opuesto, saltar al centro de la banda lineal
        if (vOld * vNew < 0 && Math.abs(vOld) > linBand * 4) {
          vNext = 0;
        } else if (Math.abs(vNew - vOld) > 2.0) {
          vNext = vOld + Math.sign(vNew - vOld) * 2.0;
        }
        opampVd.set(op.id, vNext);
      }

      for (const g of smoothGates) {
        const vANew = getRowV(nodeRow[pinIndexMap.get(`${g.id}:0`)]);
        const vBNew = g.type === 'logic_not' ? 0 : getRowV(nodeRow[pinIndexMap.get(`${g.id}:1`)]);
        const st = gateState.get(g.id);
        maxDelta = Math.max(maxDelta, Math.abs(vANew - st.vA), Math.abs(vBNew - st.vB));
        st.vA = st.vA + Math.max(-0.6, Math.min(0.6, vANew - st.vA));
        st.vB = st.vB + Math.max(-0.6, Math.min(0.6, vBNew - st.vB));
      }

      if (maxDelta < 1e-5) break;
    }

    // 4. Extraer resultados y telemetría
    const getPinV = (compId, pin) => {
      const idx = pinIndexMap.get(`${compId}:${pin}`);
      if (idx == null) return 0;
      const r = nodeRow[idx];
      return r >= 0 ? solution[r] : 0;
    };
	
	let vIdx = 0;
    for (const c of comps) {
      const pCount = world.getPinCount(c);
      const pv = [];
      for (let p = 0; p < pCount; p++) pv.push(getPinV(c.id, p));
      c.pinVoltages = pv;

      if (c.type === 'gnd') {
        c.voltageDrop = 0;
        c.current = 0;
        c.power = 0;
        continue;
      }

      const v0 = pv[0];
      const v1 = pv[1] ?? 0;
      const vd = v0 - v1;
      c.voltageDrop = vd;

      if (c.type === 'resistor') {
        c.current = vd / Math.max(0.01, c.resistance);
        c.power = Math.abs(vd * c.current);
      } else if (c.type === 'potentiometer') {
        const v2 = pv[2];
        const wRatio = Math.max(0.01, Math.min(0.99, c.wiper));
        const rA = Math.max(0.5, c.resistance * wRatio);
        const rB = Math.max(0.5, c.resistance * (1 - wRatio));
        const i02 = (v0 - v2) / rA;
        const i21 = (v2 - v1) / rB;
        c.wiperVoltage = v2;
        c.wiperCurrent = i02 - i21;
        c.voltageDrop = v2 - v0;
        c.current = i02;
        c.power = Math.abs((v0 - v2) * i02) + Math.abs((v2 - v1) * i21);
      } else if (c.type === 'switch') {
        c.current = c.closed ? vd * 100 : 0;
        c.power = Math.abs(vd * c.current);
      } else if (c.type === 'fuse') {
        c.current = c.blown ? 0 : vd * 100;
        c.power = Math.abs(vd * c.current);
        if (!c.blown && Math.abs(c.current) > c.maxCurrent) {
          c.overTime = (c.overTime || 0) + dt;
          if (c.overTime >= 0.05) { c.blown = true; c.current = 0; }
        } else {
          c.overTime = Math.max(0, (c.overTime || 0) - dt * 2);
        }
      } else if (c.type === 'capacitor') {
        const geq = Math.max(1e-9, c.capacitance) / Math.max(1e-6, dt);
        c.current = geq * (vd - (c.prevVoltage || 0));
        c.prevVoltage = vd;
        c.power = Math.abs(vd * c.current);
      } else if (c.type === 'inductor') {
        const invLdt = Math.max(1e-6, c.inductance) / Math.max(1e-6, dt);
        const geq = 1 / (Math.max(0.05, c.rSeries) + invLdt);
        const ieq = geq * invLdt * (c.prevCurrent || 0);
        c.current = geq * vd + ieq;
        c.prevCurrent = c.current;
        c.power = Math.abs(vd * c.current);
      } else if (c.type === 'led') {
        if (c.blown) {
          c.current = 0;
          c.brightness = 0;
        } else {
          const { id } = evalLedModel(vd, c.vf);
          c.current = id;
          c.brightness = id > 0.0005 ? Math.min(1.6, id / 0.02) : 0;
          if (c.breakable && id > c.maxCurrent) {
            c.overTime = (c.overTime || 0) + dt;
            if (c.overTime >= 0.08) { c.blown = true; c.brightness = 0; }
          } else {
            c.overTime = Math.max(0, (c.overTime || 0) - dt * 2);
          }
        }
        c.power = Math.abs(vd * c.current);
      } else if (c.type === 'zener') {
        const { id } = evalZenerModel(vd, c.vz, c.rZener);
        c.current = id;
        c.power = Math.abs(vd * id);
        if (vd > 0.45) c.region = 'DIRECTA';
        else if (-vd >= c.vz - 0.25 && id < -0.0005) c.region = 'ZENER';
        else c.region = 'BLOQUEO';
      } else if (c.type === 'npn') {
        const vB = pv[0], vC = pv[1], vE = pv[2];
        const vbe = vB - vE, vbc = vB - vC, vce = vC - vE;
        const bF = Math.max(5, c.beta || 100), bR = BJT_BETA_R;
        const iF = evalBjtJunction(vbe).i;
        const iR = evalBjtJunction(vbc).i;

        const ib = iF / bF + iR / bR;
        const ic = iF - (1 + 1 / bR) * iR;
        c.vbe = vbe; c.vbc = vbc; c.vce = vce;
        c.ib = ib; c.ic = ic; c.ie = ib + ic;

        if (vbe < 0.45 && vbc < 0.45) c.region = 'CORTE';
        else if (vbe >= 0.45 && vbc < 0.45) c.region = 'ACTIVA';
        else if (vbe >= 0.45 && vbc >= 0.45) c.region = 'SATURACIÓN';
        else c.region = 'INVERSA';

        c.voltageDrop = vce;
        c.current = ic;
        c.power = Math.abs(vbe * ib + vce * ic);
      } else if (c.type === 'opamp') {
        const vPlus = pv[0], vMinus = pv[1], vOut = pv[2];
        const vDiff = vPlus - vMinus;
        const { vTarget, saturated } = evalOpAmpModel(vDiff, c);
        const gOut = 1 / Math.max(1, c.rOut ?? 20);
        c.vDiff = vDiff;
        c.vOut = vOut;
        c.saturated = saturated;
        c.region = saturated ? (vOut >= 0 ? 'SAT +' : 'SAT −') : 'LINEAL';
        c.voltageDrop = vOut;
        c.current = gOut * (vTarget - vOut);
        c.power = Math.abs(vOut * c.current);
      } else if (c.type === 'logic_gate' || c.type === 'logic_not') {
        const isNot = c.type === 'logic_not';
        const vdd = Math.max(1.5, c.vdd ?? 5.0);
        const gOut = 1 / Math.max(5, c.rOut ?? 40);
        const vOut = isNot ? pv[1] : pv[2];

        // Actualizar histéresis Schmitt para el siguiente sub-paso
        if (c.schmitt) {
          const vHigh = 0.65 * vdd;
          const vLow = 0.35 * vdd;
          if (pv[0] >= vHigh) c.schmittState[0] = 1;
          else if (pv[0] <= vLow) c.schmittState[0] = 0;
          if (!isNot) {
            if (pv[1] >= vHigh) c.schmittState[1] = 1;
            else if (pv[1] <= vLow) c.schmittState[1] = 0;
          }
        }

        const vTarget = c.schmitt
          ? evalDigitalGate(isNot ? 'NOT' : c.gateType, c.schmittState[0], c.schmittState[1]) * vdd
          : evalSmoothGate(isNot ? 'NOT' : c.gateType, pv[0], isNot ? 0 : pv[1], vdd).vTarget;

        c.vOut = vOut;
        c.logicOut = vOut >= 0.5 * vdd ? 1 : 0;
        c.voltageDrop = vOut;
        c.current = gOut * (vTarget - vOut);
        c.power = Math.abs(vOut * c.current);
      } else if (c.type === 'battery' || c.type === 'ac_source') {
        if (c.type === 'ac_source') c.instVoltage = acInstantV.get(c.id);
        c.current = -solution[N + vIdx++];
        c.power = Math.abs(vd * c.current);
      } else if (c.type === 'dc_motor') {
        const body = world.getBody(c.linkedBodyId);
        const omega = body ? body.w : (c.rotorOmega || 0);
        const backEmf = (c.ke || 0.85) * omega;
        const rA = Math.max(0.2, c.rArmature || 4.0);
        c.backEmf = backEmf;
        c.current = (vd - backEmf) / rA;
        c.emTorque = (c.ke || 0.85) * c.current;
        c.power = Math.abs(vd * c.current);
        c.region = (vd * c.current) < -0.005 ? 'GENERADOR' : (Math.abs(c.current) > 0.005 ? 'MOTOR' : 'REPOSO');

      } else if (c.type === 'electromagnet') {
        const invLdt = Math.max(1e-5, c.inductance || 0.12) / Math.max(1e-6, dt);
        const geq = 1 / (Math.max(0.2, c.rCoil || 10) + invLdt);
        const ieq = geq * invLdt * (c.prevCurrent || 0);
        c.current = geq * vd + ieq;
        c.prevCurrent = c.current;
        c.power = Math.abs(vd * c.current);

      } else if (c.type === 'solenoid') {
        const body = world.getBody(c.linkedBodyId);
        let backEmf = 0;
        if (body && !body.isStatic) {
          const vAx = body.vx * Math.cos(c.angle) + body.vy * Math.sin(c.angle);
          backEmf = (c.forceConstant || 18) * 0.05 * vAx;
        }
        const invLdt = Math.max(1e-5, c.inductance || 0.08) / Math.max(1e-6, dt);
        const geq = 1 / (Math.max(0.2, c.rCoil || 12) + invLdt);
        const ieq = geq * (invLdt * (c.prevCurrent || 0) - backEmf);
        c.backEmf = backEmf;
        c.current = geq * vd + ieq;
        c.prevCurrent = c.current;
        c.power = Math.abs(vd * c.current);

      } else if (c.type === 'relay') {
        const invLdt = Math.max(1e-5, c.inductance || 0.15) / Math.max(1e-6, dt);
        const geq = 1 / (Math.max(1, c.rCoil || 100) + invLdt);
        const ieq = geq * invLdt * (c.prevCurrent || 0);
        c.current = geq * vd + ieq;
        c.prevCurrent = c.current;

        const absI = Math.abs(c.current);
        if (!c.energized && absI >= (c.pullCurrent || 0.03)) {
          c.relayTimer += dt;
          if (c.relayTimer >= 0.012) { c.energized = true; c.relayTimer = 0; }
        } else if (c.energized && absI <= (c.dropCurrent || 0.015)) {
          c.relayTimer += dt;
          if (c.relayTimer >= 0.012) { c.energized = false; c.relayTimer = 0; }
        } else {
          c.relayTimer = 0;
        }

        const isClosed = c.normallyClosed ? !c.energized : c.energized;
        const vContact = pv[2] - pv[3];
        c.contactCurrent = isClosed ? vContact * 100 : 0;
        c.power = Math.abs(vd * c.current);
        c.region = c.energized ? 'ACTIVADO' : 'REPOSO';
	  }

      const targetTemp = 25 + Math.min(260, c.power * 55);
      c.temperature += (targetTemp - c.temperature) * Math.min(1, dt * 1.6);
    }

    // 5. Corrientes en cables
    for (const w of wires) {
      const vA = getPinV(w.fromCompId, w.fromPin);
      const vB = getPinV(w.toCompId, w.toPin);
      w.current = (vA - vB) / Math.max(0.001, w.resistance);
      w.voltage = (vA + vB) * 0.5;
    }
  }
}

function evalAcWaveform(c, t) {
  const phase = 2 * Math.PI * Math.max(0.05, c.frequency) * t;
  const amp = c.amplitude || 0;
  const off = c.offset || 0;
  if (c.waveform === 'square') return off + (Math.sin(phase) >= 0 ? amp : -amp);
  if (c.waveform === 'triangle') return off + amp * (2 / Math.PI) * Math.asin(Math.sin(phase));
  return off + amp * Math.sin(phase);
}

function evalLedModel(vd, vf = 2.0) {
  const gMax = 1 / LED_RON;
  const gLeak = 1e-7;
  const logIs = Math.log(0.02) - vf / LED_V_THERMAL;
  const vCrit = LED_V_THERMAL * (Math.log(gMax * LED_V_THERMAL) - logIs);

  if (vd <= vCrit) {
    const expArg = Math.max(-40, (vd - vf) / LED_V_THERMAL);
    const expTerm = 0.02 * Math.exp(expArg);
    const isVal = Math.exp(Math.max(-60, logIs));
    return { id: expTerm - isVal + gLeak * vd, gd: expTerm / LED_V_THERMAL + gLeak };
  }
  const iCrit = gMax * LED_V_THERMAL - Math.exp(Math.max(-60, logIs)) + gLeak * vCrit;
  return { id: iCrit + gMax * (vd - vCrit), gd: gMax };
}

// Diodo Zener: rama directa (0.7 V) + ruptura inversa suave en -Vz
function evalZenerModel(vd, vz = 5.1, rZener = 6.0) {
  const gLeak = 1e-7;

  // Rama directa (Ánodo > Cátodo)
  const gMaxF = 1 / ZENER_RON_FWD;
  const logIsF = Math.log(0.02) - 0.7 / ZENER_VT_FWD;
  const vCritF = ZENER_VT_FWD * (Math.log(gMaxF * ZENER_VT_FWD) - logIsF);
  let iFwd, gFwd;
  if (vd <= vCritF) {
    const expF = 0.02 * Math.exp(Math.max(-45, (vd - 0.7) / ZENER_VT_FWD));
    iFwd = expF;
    gFwd = expF / ZENER_VT_FWD;
  } else {
    iFwd = gMaxF * ZENER_VT_FWD + gMaxF * (vd - vCritF);
    gFwd = gMaxF;
  }

  // Rama Zener inversa (u = -vd - vz > 0)
  const u = -vd - Math.max(1.0, vz);
  const gMaxR = 1 / Math.max(0.5, rZener);
  const logIsR = Math.log(0.005); // 5 mA en el codo nominal Vz
  const uCrit = ZENER_VT_REV * (Math.log(gMaxR * ZENER_VT_REV) - logIsR);
  let iRev, gRev;
  if (u <= uCrit) {
    const expR = 0.005 * Math.exp(Math.max(-45, u / ZENER_VT_REV));
    iRev = expR;
    gRev = expR / ZENER_VT_REV;
  } else {
    iRev = gMaxR * ZENER_VT_REV + gMaxR * (u - uCrit);
    gRev = gMaxR;
  }

  return {
    id: iFwd - iRev + gLeak * vd,
    gd: gFwd + gRev + gLeak
  };
}

function evalOpAmpModel(vd, c) {
  const vSatPos = c.vSatPos ?? 12;
  const vSatNeg = c.vSatNeg ?? -12;
  const vMid = 0.5 * (vSatPos + vSatNeg);
  const vHalf = Math.max(0.1, 0.5 * (vSatPos - vSatNeg));
  const aol = Math.max(10, c.gain ?? 10000);

  const arg = (aol * vd) / vHalf;
  const clampedArg = Math.max(-25, Math.min(25, arg));
  const th = Math.tanh(clampedArg);
  const vTarget = vMid + vHalf * th;
  const gv = aol * (1 - th * th);
  const saturated = Math.abs(th) > 0.992;
  return { vTarget, gv, saturated };
}

function evalDigitalGate(gateType, a, b) {
  switch (gateType) {
    case 'NOT':  return a ? 0 : 1;
    case 'AND':  return (a && b) ? 1 : 0;
    case 'NAND': return (a && b) ? 0 : 1;
    case 'OR':   return (a || b) ? 1 : 0;
    case 'NOR':  return (a || b) ? 0 : 1;
    case 'XOR':  return (a !== b) ? 1 : 0;
    default:     return 0;
  }
}

function evalSmoothGate(gateType, vA, vB, vdd) {
  const vTh = 0.5 * vdd;
  const k = 14 / vdd;

  const sig = (v) => {
    const z = Math.max(-30, Math.min(30, k * (v - vTh)));
    const s = 1 / (1 + Math.exp(-z));
    return { s, ds: k * s * (1 - s) };
  };

  const { s: sA, ds: dsA } = sig(vA);
  const { s: sB, ds: dsB } = sig(vB);

  let y = 0, dyA = 0, dyB = 0;
  switch (gateType) {
    case 'NOT':
      y = 1 - sA; dyA = -1; dyB = 0; break;
    case 'AND':
      y = sA * sB; dyA = sB; dyB = sA; break;
    case 'NAND':
      y = 1 - sA * sB; dyA = -sB; dyB = -sA; break;
    case 'OR':
      y = sA + sB - sA * sB; dyA = 1 - sB; dyB = 1 - sA; break;
    case 'NOR':
      y = (1 - sA) * (1 - sB); dyA = -(1 - sB); dyB = -(1 - sA); break;
    case 'XOR':
      y = sA + sB - 2 * sA * sB; dyA = 1 - 2 * sB; dyB = 1 - 2 * sA; break;
  }

  return {
    vTarget: vdd * y,
    gA: vdd * dyA * dsA,
    gB: vdd * dyB * dsB
  };
}

function evalBjtJunction(v) {
  const gLeak = 1e-9;
  const vCrit = BJT_VT * (Math.log(BJT_GMAX * BJT_VT) - BJT_LOG_IS);
  if (v <= vCrit) {
    const arg = Math.max(-45, v / BJT_VT + BJT_LOG_IS);
    const expTerm = Math.exp(arg);
    return { i: expTerm - BJT_IS + gLeak * v, g: expTerm / BJT_VT + gLeak };
  }
  const iCrit = BJT_GMAX * BJT_VT - BJT_IS + gLeak * vCrit;
  return { i: iCrit + BJT_GMAX * (v - vCrit), g: BJT_GMAX };
}

function limitJunctionVoltage(vNew, vOld) {
  const dv = vNew - vOld;
  if (vNew > 0.55 && dv > 0.12) return vOld + 0.12;
  if (dv > 0.35) return vOld + 0.35;
  if (dv < -0.5) return vOld - 0.5;
  return vNew;
}

function solveLinearSystem(A, b, n) {
  const M = new Float64Array(A);
  const x = new Float64Array(b);

  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let maxVal = Math.abs(M[col * n + col]);
    for (let row = col + 1; row < n; row++) {
      const val = Math.abs(M[row * n + col]);
      if (val > maxVal) { maxVal = val; pivotRow = row; }
    }
    if (maxVal < 1e-13) return null;

    if (pivotRow !== col) {
      for (let k = col; k < n; k++) {
        const tmp = M[col * n + k];
        M[col * n + k] = M[pivotRow * n + k];
        M[pivotRow * n + k] = tmp;
      }
      const tmpB = x[col];
      x[col] = x[pivotRow];
      x[pivotRow] = tmpB;
    }

    const pivot = M[col * n + col];
    for (let row = col + 1; row < n; row++) {
      const factor = M[row * n + col] / pivot;
      if (Math.abs(factor) < 1e-15) continue;
      for (let k = col + 1; k < n; k++) M[row * n + k] -= factor * M[col * n + k];
      x[row] -= factor * x[col];
    }
  }

  for (let row = n - 1; row >= 0; row--) {
    let sum = x[row];
    for (let k = row + 1; k < n; k++) sum -= M[row * n + k] * x[k];
    x[row] = sum / M[row * n + row];
  }
  return x;
}