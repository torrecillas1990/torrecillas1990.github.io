// Gestor de Prefabs / Sub-ensamblajes con persistencia en localStorage,
// centrado geométrico automático, rotación y remapeo completo de IDs.

const PREFAB_STORAGE_KEY = 'inventlab_prefabs_v1';

const BUILTIN_PREFABS = [
  {
    id: 'builtin_gearbox_2to1',
    name: 'Reductor 2:1 (12Z → 24Z)',
    builtin: true,
    counts: { bodies: 2, joints: 2, components: 0, wires: 0, emitters: 0 },
    bounds: { width: 2.16, height: 1.44 },
    data: {
      bodies: [
        { id: 1, type: 'gear', name: 'Piñón 12Z', x: -0.54, y: 0, angle: 0, teeth: 12, module: 0.06, materialId: 'brass', isStatic: false, collisionLayer: 1 },
        { id: 2, type: 'gear', name: 'Corona 24Z', x: 0.54, y: 0, angle: Math.PI / 24, teeth: 24, module: 0.06, materialId: 'steel', isStatic: false, collisionLayer: 1 }
      ],
      joints: [
        { id: 3, type: 'pin', bodyAId: 1, bodyBId: null, localA: { x: 0, y: 0 }, localB: { x: -0.54, y: 0 } },
        { id: 4, type: 'pin', bodyAId: 2, bodyBId: null, localA: { x: 0, y: 0 }, localB: { x: 0.54, y: 0 } }
      ],
      components: [],
      wires: [],
      emitters: []
    }
  },
  {
    id: 'builtin_zener_5v1',
    name: 'Regulador Zener 5.1V',
    builtin: true,
    counts: { bodies: 0, joints: 0, components: 3, wires: 2, emitters: 0 },
    bounds: { width: 1.25, height: 1.25 },
    data: {
      bodies: [],
      joints: [],
      components: [
        { id: 1, type: 'resistor', name: 'R serie 100Ω', x: -0.5, y: -0.5, angle: 0, resistance: 100 },
        { id: 2, type: 'zener', name: 'Zener 5.1V', x: 0.25, y: 0, angle: -Math.PI / 2, vz: 5.1, rZener: 6.0 },
        { id: 3, type: 'gnd', name: 'GND', x: 0.25, y: 0.75, angle: 0 }
      ],
      wires: [
        { id: 4, fromCompId: 1, fromPin: 1, toCompId: 2, toPin: 1, resistance: 0.01 },
        { id: 5, fromCompId: 2, fromPin: 0, toCompId: 3, toPin: 0, resistance: 0.01 }
      ],
      emitters: []
    }
  },
  {
    id: 'builtin_schmitt_clock',
    name: 'Módulo Reloj Schmitt (~1.6Hz)',
    builtin: true,
    counts: { bodies: 0, joints: 0, components: 4, wires: 4, emitters: 0 },
    bounds: { width: 1.25, height: 1.5 },
    data: {
      bodies: [],
      joints: [],
      components: [
        { id: 1, type: 'logic_not', name: 'NOT Schmitt', x: 0.25, y: 0, angle: 0, vdd: 5.0, schmitt: true },
        { id: 2, type: 'resistor', name: 'R realim. 1kΩ', x: 0.25, y: -0.75, angle: 0, resistance: 1000 },
        { id: 3, type: 'capacitor', name: 'C 500µF', x: -0.5, y: 0.25, angle: Math.PI / 2, capacitance: 0.0005 },
        { id: 4, type: 'gnd', name: 'GND', x: -0.5, y: 0.75, angle: 0 }
      ],
      wires: [
        { id: 5, fromCompId: 1, fromPin: 1, toCompId: 2, toPin: 1, resistance: 0.01 },
        { id: 6, fromCompId: 2, fromPin: 0, toCompId: 1, toPin: 0, resistance: 0.01 },
        { id: 7, fromCompId: 1, fromPin: 0, toCompId: 3, toPin: 0, resistance: 0.01 },
        { id: 8, fromCompId: 3, fromPin: 1, toCompId: 4, toPin: 0, resistance: 0.01 }
      ],
      emitters: []
    }
  }
];

export class PrefabManager {
  constructor() {
    this.customPrefabs = this.loadCustomFromStorage();
  }

  loadCustomFromStorage() {
    try {
      const raw = localStorage.getItem(PREFAB_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  persistCustom() {
    try {
      localStorage.setItem(PREFAB_STORAGE_KEY, JSON.stringify(this.customPrefabs));
      return true;
    } catch {
      alert('No se pudo guardar en localStorage (cuota llena o modo privado).');
      return false;
    }
  }

  getAll() {
    return [...this.customPrefabs, ...BUILTIN_PREFABS];
  }

  getById(id) {
    return this.getAll().find((p) => p.id === id) || null;
  }

  // Captura la escena actual de World, la centra en (0, 0) y la guarda como prefab
  captureFromWorld(world, name) {
    const cleanName = (name || '').trim() || `Módulo ${this.customPrefabs.length + 1}`;
    const snap = world.toJSON();

    const bodies = snap.bodies || [];
    const joints = snap.joints || [];
    const components = snap.components || [];
    const wires = snap.wires || [];
    const emitters = snap.emitters || [];

    if (bodies.length === 0 && components.length === 0 && emitters.length === 0) {
      return null;
    }

    const bounds = prefabComputeBounds(bodies, components, emitters);
    // Alinear el centro del prefab a la rejilla de 0.25 m para conservar pines alineados
    const cx = Math.round(bounds.cx / 0.25) * 0.25;
    const cy = Math.round(bounds.cy / 0.25) * 0.25;

    const normBodies = bodies.map((b) => ({
      ...b,
      x: +(b.x - cx).toFixed(4),
      y: +(b.y - cy).toFixed(4)
    }));

    const normJoints = joints.map((j) => ({
      ...j,
      localA: { ...j.localA },
      localB: j.bodyBId == null
        ? { x: +(j.localB.x - cx).toFixed(4), y: +(j.localB.y - cy).toFixed(4) }
        : { ...j.localB }
    }));

    const normComponents = components.map((c) => ({
      ...c,
      x: +(c.x - cx).toFixed(4),
      y: +(c.y - cy).toFixed(4),
      blown: false
    }));

    const normEmitters = emitters.map((e) => ({
      ...e,
      x: +(e.x - cx).toFixed(4),
      y: +(e.y - cy).toFixed(4)
    }));

    const prefab = {
      id: `pf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName,
      builtin: false,
      createdAt: new Date().toISOString(),
      counts: {
        bodies: normBodies.length,
        joints: normJoints.length,
        components: normComponents.length,
        wires: wires.length,
        emitters: normEmitters.length
      },
      bounds: {
        width: +Math.max(0.5, bounds.width).toFixed(2),
        height: +Math.max(0.5, bounds.height).toFixed(2)
      },
      data: {
        bodies: normBodies,
        joints: normJoints,
        components: normComponents,
        wires: wires.map((w) => ({ ...w })),
        emitters: normEmitters
      }
    };

    this.customPrefabs.unshift(prefab);
    this.persistCustom();
    return prefab;
  }

  deleteCustom(id) {
    const prevLen = this.customPrefabs.length;
    this.customPrefabs = this.customPrefabs.filter((p) => p.id !== id);
    if (this.customPrefabs.length !== prevLen) {
      this.persistCustom();
      return true;
    }
    return false;
  }

  // Inserta una copia independiente del prefab en (targetX, targetY) rotada angleOffset rad
  instantiate(world, prefab, targetX, targetY, angleOffset = 0) {
    if (!prefab || !prefab.data) return null;

    const { bodies = [], joints = [], components = [], wires = [], emitters = [] } = prefab.data;
    const bodyIdMap = new Map();
    const compIdMap = new Map();
    const created = { bodyIds: [], jointIds: [], compIds: [], wireIds: [], emitterIds: [] };

    // 1. Cuerpos mecánicos
    for (const b of bodies) {
      const pos = prefabTransformPoint(b.x, b.y, angleOffset, targetX, targetY);
      const copy = { ...b };
      delete copy.id;
      const newBody = world.addBody({
        ...copy,
        x: pos.x,
        y: pos.y,
        angle: (b.angle || 0) + angleOffset
      });
      bodyIdMap.set(b.id, newBody.id);
      created.bodyIds.push(newBody.id);
    }

    // 2. Uniones mecánicas (con remapeo de cuerpos y transformación de anclajes al mundo)
    for (const j of joints) {
      const newBodyAId = bodyIdMap.get(j.bodyAId);
      if (newBodyAId == null) continue;

      let newBodyBId = null;
      let newLocalB;
      if (j.bodyBId != null) {
        newBodyBId = bodyIdMap.get(j.bodyBId);
        if (newBodyBId == null) continue;
        newLocalB = { ...j.localB };
      } else {
        newLocalB = prefabTransformPoint(j.localB.x, j.localB.y, angleOffset, targetX, targetY);
      }

      const copy = { ...j };
      delete copy.id;
      const newJoint = world.addJoint({
        ...copy,
        bodyAId: newBodyAId,
        bodyBId: newBodyBId,
        localA: { ...j.localA },
        localB: newLocalB
      });
      created.jointIds.push(newJoint.id);
    }

    // 3. Componentes eléctricos y electromecánicos (remapeando linkedBodyId)
    for (const c of components) {
      const pos = prefabTransformPoint(c.x, c.y, angleOffset, targetX, targetY);
      const copy = { ...c };
      delete copy.id;
      const mappedLink = c.linkedBodyId != null ? (bodyIdMap.get(c.linkedBodyId) ?? null) : null;
      const newComp = world.addComponent({
        ...copy,
        x: pos.x,
        y: pos.y,
        angle: (c.angle || 0) + angleOffset,
        linkedBodyId: mappedLink
      });
      compIdMap.set(c.id, newComp.id);
      created.compIds.push(newComp.id);
    }

    // 4. Cables internos del prefab
    for (const w of wires) {
      const fromId = compIdMap.get(w.fromCompId);
      const toId = compIdMap.get(w.toCompId);
      if (fromId == null || toId == null) continue;
      const newWire = world.addWire({
        fromCompId: fromId,
        fromPin: w.fromPin,
        toCompId: toId,
        toPin: w.toPin,
        resistance: w.resistance ?? 0.01
      });
      if (newWire) created.wireIds.push(newWire.id);
    }

    // 5. Emisores de fluido
    for (const em of emitters) {
      const pos = prefabTransformPoint(em.x, em.y, angleOffset, targetX, targetY);
      const copy = { ...em };
      delete copy.id;
      const newEm = world.addEmitter({
        ...copy,
        x: pos.x,
        y: pos.y,
        angle: (em.angle || 0) + angleOffset
      });
      created.emitterIds.push(newEm.id);
    }

    return created;
  }

  exportLibraryJSON() {
    return JSON.stringify({ version: 1, prefabs: this.customPrefabs }, null, 2);
  }

  importLibraryJSON(jsonText) {
    const parsed = JSON.parse(jsonText);
    const list = Array.isArray(parsed) ? parsed : parsed.prefabs;
    if (!Array.isArray(list)) throw new Error('Formato de librería inválido');

    let added = 0;
    for (const item of list) {
      if (!item || !item.name || !item.data) continue;
      const imported = {
        ...item,
        id: `pf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        builtin: false
      };
      this.customPrefabs.unshift(imported);
      added++;
    }
    if (added > 0) this.persistCustom();
    return added;
  }
}

function prefabTransformPoint(lx, ly, angle, tx, ty) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return {
    x: tx + lx * c - ly * s,
    y: ty + lx * s + ly * c
  };
}

function prefabComputeBounds(bodies, components, emitters) {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  const expand = (x, y, padX = 0.25, padY = 0.25) => {
    if (x - padX < minX) minX = x - padX;
    if (x + padX > maxX) maxX = x + padX;
    if (y - padY < minY) minY = y - padY;
    if (y + padY > maxY) maxY = y + padY;
  };

  for (const b of bodies) {
    const rx = b.type === 'box' ? (b.width || 1) * 0.5 : (b.radius || 0.4);
    const ry = b.type === 'box' ? (b.height || 0.4) * 0.5 : (b.radius || 0.4);
    expand(b.x, b.y, rx, ry);
  }
  for (const c of components) expand(c.x, c.y, 0.3, 0.3);
  for (const e of emitters) expand(e.x, e.y, 0.2, 0.2);

  if (!Number.isFinite(minX)) return { cx: 0, cy: 0, width: 1, height: 1 };
  return {
    cx: (minX + maxX) * 0.5,
    cy: (minY + maxY) * 0.5,
    width: maxX - minX,
    height: maxY - minY
  };
}