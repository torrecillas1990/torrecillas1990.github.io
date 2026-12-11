import { MATERIALS } from './core/Materials.js';
import { World } from './core/World.js';
import { PhysicsEngine } from './solvers/PhysicsEngine.js';
import { CircuitMNA } from './solvers/CircuitMNA.js';
import { Camera } from './render/Camera.js';
import { Renderer2D } from './render/Renderer2D.js';
import { Oscilloscope } from './render/Oscilloscope.js';
import { ToolManager } from './tools/ToolManager.js';
import { BLUEPRINTS } from './tools/Blueprints.js';
import { MagnetismEngine } from './solvers/Magnetism.js';
import { FluidPBF, FLUID_TYPES } from './solvers/FluidPBF.js';
import { PrefabManager } from './core/PrefabManager.js';

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

const canvas = document.getElementById('sim-canvas');
const scopeCanvas = document.getElementById('scope-canvas');
const scopeReadout = document.getElementById('scope-readout');
const scopePanel = document.getElementById('scope-panel');

const camera = new Camera();
const world = new World();
const engine = new PhysicsEngine();
const circuitSolver = new CircuitMNA();
const renderer = new Renderer2D(canvas, camera);

const magnetism = new MagnetismEngine();
const btnMagField = document.getElementById('btn-magfield');
btnMagField.addEventListener('click', () => {
  renderer.showMagField = !renderer.showMagField;
  btnMagField.classList.toggle('active', renderer.showMagField);
});

const fluidSolver = new FluidPBF();
document.getElementById('select-default-fluid').addEventListener('change', (e) => {
  tools.defaultFluid = e.target.value;
});
document.getElementById('btn-clear-fluids').addEventListener('click', () => {
  world.clearFluids();
});

let isRunning = true;
let timeScale = 1.0;

const btnPlay = document.getElementById('btn-play');
const btnStep = document.getElementById('btn-step');
const btnGravity = document.getElementById('btn-gravity');
const btnSnap = document.getElementById('btn-snap');
const btnVectors = document.getElementById('btn-vectors');
const btnScope = document.getElementById('btn-scope');
const selectTimescale = document.getElementById('select-timescale');
const selectBlueprint = document.getElementById('select-blueprint');
const selectDefaultMat = document.getElementById('select-default-material');
const chkDefaultStatic = document.getElementById('chk-default-static');
const inspectorContent = document.getElementById('inspector-content');
const hudCoords = document.getElementById('hud-coords');
const hudStats = document.getElementById('hud-stats');

for (const mat of Object.values(MATERIALS)) {
  const opt = document.createElement('option');
  opt.value = mat.id;
  opt.textContent = mat.name;
  selectDefaultMat.appendChild(opt);
}

const prefabManager = new PrefabManager();

const tools = new ToolManager(canvas, camera, world, engine, {
  isRunning: () => isRunning,
  onCursorMove: (wx, wy) => {
    hudCoords.textContent = `X: ${wx.toFixed(2)}m · Y: ${wy.toFixed(2)}m`;
  },
  onSelectionChange: (sel) => {
    if (sel?.kind === 'component') scope.setTarget(sel.id);
    renderInspector(sel);
  },
  onStampPrefab: (prefab, wx, wy, angle) => {
    const res = prefabManager.instantiate(world, prefab, wx, wy, angle);
    if (res) {
      syncScopeSelectors(true);
      if (res.compIds.length > 0) tools.select({ kind: 'component', id: res.compIds[0] });
      else if (res.bodyIds.length > 0) tools.select({ kind: 'body', id: res.bodyIds[0] });
    }
  },
  onExitPrefabStamp: () => exitPrefabStamp()
});

const scopeStatusEl = document.getElementById('scope-status');
const btnScopeSingle = document.getElementById('btn-scope-single');
const btnScopePause = document.getElementById('btn-scope-pause');
const btnScopeClear = document.getElementById('btn-scope-clear');
const selCh1Comp = document.getElementById('scope-ch1-comp');
const selCh1Metric = document.getElementById('scope-ch1-metric');
const btnCh1Lock = document.getElementById('btn-ch1-lock');
const selCh2Comp = document.getElementById('scope-ch2-comp');
const selCh2Metric = document.getElementById('scope-ch2-metric');
const btnCh2FromSel = document.getElementById('btn-ch2-from-sel');
const selTimebase = document.getElementById('scope-timebase');
const selTrigMode = document.getElementById('scope-trig-mode');
const selTrigSlope = document.getElementById('scope-trig-slope');
const selTrigSrc = document.getElementById('scope-trig-src');
const inpTrigLvl = document.getElementById('scope-trig-lvl');
const chkFreezeSim = document.getElementById('chk-scope-freeze-sim');

const scope = new Oscilloscope(scopeCanvas, scopeReadout, {
  onStatusChange: ({ status, paused, triggerMode, singleState }) => {
    scopeStatusEl.textContent = status;
    scopeStatusEl.className = 'scope-pill';
    if (status === 'TRIG') scopeStatusEl.classList.add('trig');
    else if (status === 'ARMADO' || status === 'CAPTURANDO') scopeStatusEl.classList.add('armed');
    else if (paused || status === 'AUTO-PAUSA') scopeStatusEl.classList.add('paused');

    btnScopePause.textContent = (triggerMode === 'single' && singleState === 'captured')
      ? 'Re-armar'
      : paused ? 'Reanudar' : 'Pausar';
    selTrigMode.value = triggerMode;
  },
  onAutoPause: () => {
    if (chkFreezeSim.checked) {
      isRunning = false;
      updatePlayButton();
    }
  }
});

const btnPrefabs = document.getElementById('btn-prefabs');
const prefabPanel = document.getElementById('prefab-panel');
const inpPrefabName = document.getElementById('inp-prefab-name');
const prefabListEl = document.getElementById('prefab-list');
const prefabBanner = document.getElementById('prefab-stamp-banner');
const prefabStampLabel = document.getElementById('prefab-stamp-label');

function exitPrefabStamp() {
  prefabBanner.classList.add('hidden');
  document.querySelector('.tool-btn[data-tool="select"]')?.click();
  renderPrefabList();
}

function renderPrefabList() {
  const list = prefabManager.getAll();
  prefabListEl.innerHTML = '';

  for (const pf of list) {
    const c = pf.counts || {};
    const summary = [
      c.bodies ? `${c.bodies}⚙` : '',
      c.components ? `${c.components}⚡` : '',
      c.emitters ? `${c.emitters}💧` : ''
    ].filter(Boolean).join(' · ') || 'Vacío';

    const isActive = tools.activeTool === 'prefab_stamp' && tools.activePrefab?.id === pf.id;
    const card = document.createElement('div');
    card.className = `prefab-card${isActive ? ' active' : ''}`;
    card.innerHTML = `
      <div class="prefab-meta">
        <strong>${pf.name}</strong>
        <span>${summary}${pf.builtin ? ' · Base' : ''}</span>
      </div>
      <div class="prefab-card-actions">
        <button class="btn-mini btn-pf-insert">${isActive ? 'Activo' : 'Insertar'}</button>
        ${pf.builtin ? '' : '<button class="btn-mini btn-pf-del" title="Eliminar">🗑</button>'}
      </div>`;

    card.querySelector('.btn-pf-insert').onclick = () => {
      document.querySelectorAll('.tool-btn').forEach((b) => b.classList.remove('active'));
      tools.setPrefabStamp(pf);
      prefabStampLabel.textContent = `Estampando: ${pf.name}`;
      prefabBanner.classList.remove('hidden');
      renderPrefabList();
    };

    const delBtn = card.querySelector('.btn-pf-del');
    if (delBtn) {
      delBtn.onclick = () => {
        if (tools.activePrefab?.id === pf.id) exitPrefabStamp();
        prefabManager.deleteCustom(pf.id);
        renderPrefabList();
      };
    }
    prefabListEl.appendChild(card);
  }
}

btnPrefabs.addEventListener('click', () => {
  prefabPanel.classList.toggle('hidden');
  btnPrefabs.classList.toggle('active', !prefabPanel.classList.contains('hidden'));
  if (!prefabPanel.classList.contains('hidden')) renderPrefabList();
});

document.getElementById('btn-prefab-close').addEventListener('click', () => {
  prefabPanel.classList.add('hidden');
  btnPrefabs.classList.remove('active');
});

document.getElementById('btn-prefab-save').addEventListener('click', () => {
  const pf = prefabManager.captureFromWorld(world, inpPrefabName.value);
  if (!pf) {
    alert('No hay piezas ni componentes en la escena para guardar.');
    return;
  }
  inpPrefabName.value = '';
  renderPrefabList();
});

document.getElementById('btn-prefab-rot').addEventListener('click', () => tools.rotatePrefabStamp());
document.getElementById('btn-prefab-cancel').addEventListener('click', () => exitPrefabStamp());

document.getElementById('btn-prefab-exp').addEventListener('click', () => {
  const blob = new Blob([prefabManager.exportLibraryJSON()], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `inventlab-prefabs-${Date.now()}.json`;
  a.click();
});

const filePrefabImp = document.getElementById('file-prefab-import');
document.getElementById('btn-prefab-imp').addEventListener('click', () => filePrefabImp.click());
filePrefabImp.addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    const n = prefabManager.importLibraryJSON(await file.text());
    renderPrefabList();
    alert(`Se importaron ${n} prefabs a tu librería.`);
  } catch {
    alert('Archivo de prefabs no válido.');
  }
  filePrefabImp.value = '';
});

let lastScopeSig = '';

function syncScopeSelectors(force = false) {
  const sig = world.components.map((c) => `${c.id}:${c.name}`).join('|');
  if (!force && sig === lastScopeSig) return;
  lastScopeSig = sig;

  const opts = '<option value="">— Off —</option>' +
    world.components
      .filter((c) => c.type !== 'gnd')
      .map((c) => `<option value="${c.id}">${c.name}</option>`)
      .join('');

  selCh1Comp.innerHTML = opts;
  selCh2Comp.innerHTML = opts;
  selCh1Comp.value = scope.channels[0].compId ?? '';
  selCh2Comp.value = scope.channels[1].compId ?? '';
  selCh1Metric.value = scope.channels[0].metric;
  selCh2Metric.value = scope.channels[1].metric;
}

selCh1Comp.addEventListener('change', (e) => {
  const id = e.target.value ? parseInt(e.target.value, 10) : null;
  scope.configureChannel(0, { compId: id, enabled: id != null, autoFollow: false });
  btnCh1Lock.textContent = 'Fijo';
  btnCh1Lock.classList.add('active');
});

selCh1Metric.addEventListener('change', (e) => {
  scope.configureChannel(0, { metric: e.target.value });
});

btnCh1Lock.addEventListener('click', () => {
  const nextAuto = !scope.channels[0].autoFollow;
  scope.channels[0].autoFollow = nextAuto;
  btnCh1Lock.textContent = nextAuto ? 'Auto' : 'Fijo';
  btnCh1Lock.classList.toggle('active', !nextAuto);
});

selCh2Comp.addEventListener('change', (e) => {
  const id = e.target.value ? parseInt(e.target.value, 10) : null;
  scope.configureChannel(1, { compId: id, enabled: id != null });
});

selCh2Metric.addEventListener('change', (e) => {
  scope.configureChannel(1, { metric: e.target.value });
});

btnCh2FromSel.addEventListener('click', () => {
  if (tools.selection?.kind === 'component') {
    const id = tools.selection.id;
    scope.configureChannel(1, { compId: id, enabled: true });
    selCh2Comp.value = id;
  }
});

selTimebase.addEventListener('change', (e) => scope.setTimebase(parseFloat(e.target.value)));
selTrigMode.addEventListener('change', (e) => scope.setTrigger({ mode: e.target.value }));
selTrigSlope.addEventListener('change', (e) => scope.setTrigger({ slope: e.target.value }));
selTrigSrc.addEventListener('change', (e) => scope.setTrigger({ source: parseInt(e.target.value, 10) }));
inpTrigLvl.addEventListener('input', (e) => scope.setTrigger({ level: parseFloat(e.target.value) || 0 }));

btnScopeSingle.addEventListener('click', () => {
  if (selTrigSlope.value === 'off') selTrigSlope.value = 'rising';
  scope.armSingle();
});

btnScopePause.addEventListener('click', () => scope.togglePause());
btnScopeClear.addEventListener('click', () => scope.clear());

function resizeCanvas() {
  const wrap = canvas.parentElement;
  const dpr = window.devicePixelRatio || 1;
  const w = wrap.clientWidth;
  const h = wrap.clientHeight;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  camera.resize(w, h);
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

function loadBlueprint(name) {
  const fn = BLUEPRINTS[name];
  if (!fn) return;
  const focusCompId = fn(world);
  applyScopePreset(name, focusCompId);
  if (focusCompId != null) {
    tools.select({ kind: 'component', id: focusCompId });
  } else {
    scope.setTarget(null);
    tools.select(null);
  }
  camera.x = 0.25;
  camera.y = -0.1;
  camera.zoom = 135;
}

loadBlueprint('opamp_amp');
loadBlueprint('motor_generator');
loadBlueprint('hydro_turbine');
updatePlayButton();

function updatePlayButton() {
  btnPlay.textContent = isRunning ? '⏸ Pausar' : '▶ Simular';
  btnPlay.classList.toggle('running', isRunning);
}

btnPlay.addEventListener('click', () => { isRunning = !isRunning; updatePlayButton(); });
btnStep.addEventListener('click', () => { isRunning = false; updatePlayButton(); stepSimulation(1 / 60); });
selectTimescale.addEventListener('change', (e) => { timeScale = parseFloat(e.target.value); });

btnGravity.addEventListener('click', () => {
  world.gravityEnabled = !world.gravityEnabled;
  btnGravity.textContent = world.gravityEnabled ? 'G: ON' : 'G: OFF';
  btnGravity.classList.toggle('active', world.gravityEnabled);
});
btnSnap.addEventListener('click', () => {
  camera.snapEnabled = !camera.snapEnabled;
  btnSnap.classList.toggle('active', camera.snapEnabled);
});
btnVectors.addEventListener('click', () => {
  renderer.showVectors = !renderer.showVectors;
  btnVectors.classList.toggle('active', renderer.showVectors);
});
btnScope.addEventListener('click', () => {
  scopePanel.classList.toggle('hidden');
  btnScope.classList.toggle('active', !scopePanel.classList.contains('hidden'));
});
selectBlueprint.addEventListener('change', (e) => loadBlueprint(e.target.value));

document.querySelectorAll('.tool-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tool-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    tools.setTool(btn.dataset.tool);
  });
});

selectDefaultMat.addEventListener('change', (e) => { tools.defaultMaterial = e.target.value; });
chkDefaultStatic.addEventListener('change', (e) => { tools.defaultStatic = e.target.checked; });

document.getElementById('btn-export').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(world.toJSON(), null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `invento-${Date.now()}.json`;
  a.click();
});

const fileImport = document.getElementById('file-import');
document.getElementById('btn-import').addEventListener('click', () => fileImport.click());
fileImport.addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    world.fromJSON(JSON.parse(await file.text()));
    scope.clear();
    tools.select(null);
  } catch {
    alert('El archivo JSON no es válido.');
  }
  fileImport.value = '';
});

window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
  if (e.code === 'Space') {
    e.preventDefault();
    isRunning = !isRunning;
    updatePlayButton();
    return;
  }
  if (e.key.toLowerCase() === 'e' && tools.selection?.kind === 'emitter') {
    const em = world.getEmitter(tools.selection.id);
    if (em) em.angle = (em.angle + Math.PI / 12) % (Math.PI * 2);
    return;
  }
  if (e.key === 'Escape' && tools.activeTool === 'prefab_stamp') {
    exitPrefabStamp();
    return;
  }
  if (e.key.toLowerCase() === 'e' && tools.activeTool === 'prefab_stamp') {
    tools.rotatePrefabStamp();
    return;
  }
  const map = { v: 'select', w: 'wire', b: 'box', c: 'circle', g: 'gear', p: 'pin', r: 'rod', s: 'spring', x: 'delete' };
  const tool = map[e.key.toLowerCase()];
  if (tool) document.querySelector(`.tool-btn[data-tool="${tool}"]`)?.click();
});

// --- Inspector dinámico ---
function renderInspector(sel) {
  if (!sel) {
    inspectorContent.className = 'inspector-empty';
    inspectorContent.innerHTML = 'Selecciona una pieza, unión o componente eléctrico para editar sus propiedades.';
    return;
  }
  inspectorContent.className = '';

  if (sel.kind === 'component') {
    const c = world.getComponent(sel.id);
    if (!c) return renderInspector(null);

    // Helper para desplegable de piezas vinculables
    const bodyOptions = `<option value="">— Ninguna (libre) —</option>` +
      world.bodies.filter((b) => !b.isStatic)
        .map((b) => `<option value="${b.id}" ${c.linkedBodyId === b.id ? 'selected' : ''}>${b.name} (#${b.id})</option>`)
        .join('');
		
    let specificHtml = '';
    if (c.type === 'battery') {
      specificHtml = `
        <div class="prop-grid-2">
          <div class="prop-row"><label>Tensión (V)</label><input type="number" id="inp-volt" step="0.5" value="${c.voltage}" /></div>
          <div class="prop-row"><label>R interna (Ω)</label><input type="number" id="inp-rint" min="0.01" step="0.05" value="${c.rInt}" /></div>
        </div>`;
    } else if (c.type === 'ac_source') {
      specificHtml = `
        <div class="prop-row">
          <label>Forma de onda</label>
          <select id="inp-wave">
            <option value="sine" ${c.waveform === 'sine' ? 'selected' : ''}>Senoidal (Sine)</option>
            <option value="square" ${c.waveform === 'square' ? 'selected' : ''}>Cuadrada (Square)</option>
            <option value="triangle" ${c.waveform === 'triangle' ? 'selected' : ''}>Triangular</option>
          </select>
        </div>
        <div class="prop-grid-2">
          <div class="prop-row"><label>Amplitud (Vp)</label><input type="number" id="inp-amp" min="0.1" step="0.5" value="${c.amplitude}" /></div>
          <div class="prop-row"><label>Frecuencia (Hz)</label><input type="number" id="inp-freq" min="0.1" max="20" step="0.2" value="${c.frequency}" /></div>
        </div>
        <div class="prop-row"><label>Offset DC (V)</label><input type="number" id="inp-offset" step="0.5" value="${c.offset}" /></div>`;
    } else if (c.type === 'resistor') {
      specificHtml = `<div class="prop-row"><label>Resistencia (Ω)</label><input type="number" id="inp-res" min="1" step="10" value="${c.resistance}" /></div>`;
    } else if (c.type === 'potentiometer') {
      const pct = Math.round(c.wiper * 100);
      specificHtml = `
        <div class="prop-row">
          <label><span>Cursor (Wiper)</span><strong id="lbl-wiper">${pct}%</strong></label>
          <input type="range" id="inp-wiper" min="1" max="99" step="1" value="${pct}" class="range-slider" />
        </div>
        <div class="prop-row"><label>Resistencia total (Ω)</label><input type="number" id="inp-res" min="10" step="100" value="${c.resistance}" /></div>`;
    } else if (c.type === 'inductor') {
      specificHtml = `
        <div class="prop-grid-2">
          <div class="prop-row"><label>Inductancia (mH)</label><input type="number" id="inp-ind" min="1" step="50" value="${Math.round(c.inductance * 1000)}" /></div>
          <div class="prop-row"><label>R devanado (Ω)</label><input type="number" id="inp-rser" min="0.1" step="0.5" value="${c.rSeries}" /></div>
        </div>`;
    } else if (c.type === 'npn') {
      specificHtml = `
        <div class="prop-row"><label>Ganancia directa (β / hFE)</label><input type="number" id="inp-beta" min="10" max="500" step="10" value="${c.beta}" /></div>`;
    } else if (c.type === 'switch') {
      specificHtml = `<button id="btn-toggle-sw" class="btn ${c.closed ? 'btn-ok' : ''}">${c.closed ? 'Estado: CERRADO (ON)' : 'Estado: ABIERTO (OFF)'}</button>`;
    } else if (c.type === 'capacitor') {
      specificHtml = `<div class="prop-row"><label>Capacidad (µF)</label><input type="number" id="inp-cap" min="1" step="50" value="${Math.round(c.capacitance * 1e6)}" /></div>`;
    } else if (c.type === 'fuse') {
      specificHtml = `
        <div class="prop-row"><label>Corriente máx (mA)</label><input type="number" id="inp-imax" min="5" step="10" value="${Math.round(c.maxCurrent * 1000)}" /></div>
        ${c.blown ? '<button id="btn-reset-blown" class="btn btn-ok">Reemplazar fusible</button>' : ''}`;
    } else if (c.type === 'led') {
      specificHtml = `
        <div class="prop-grid-2">
          <div class="prop-row"><label>Vf (V)</label><input type="number" id="inp-vf" min="1.2" max="4.0" step="0.1" value="${c.vf}" /></div>
          <div class="prop-row"><label>I máx (mA)</label><input type="number" id="inp-imax" min="10" step="5" value="${Math.round(c.maxCurrent * 1000)}" /></div>
        </div>
        <div class="prop-row">
          <label>Color del LED</label>
          <select id="inp-led-color">
            <option value="#22c55e" ${c.color === '#22c55e' ? 'selected' : ''}>Verde (2.0V)</option>
            <option value="#ef4444" ${c.color === '#ef4444' ? 'selected' : ''}>Rojo (1.8V)</option>
            <option value="#38bdf8" ${c.color === '#38bdf8' ? 'selected' : ''}>Azul (3.0V)</option>
            <option value="#f59e0b" ${c.color === '#f59e0b' ? 'selected' : ''}>Ámbar (2.1V)</option>
          </select>
        </div>
        ${c.blown ? '<button id="btn-reset-blown" class="btn btn-ok">Reemplazar LED quemado</button>' : ''}`;
    } else if (c.type === 'zener') {
      specificHtml = `
        <div class="prop-grid-2">
          <div class="prop-row"><label>Tensión Vz (V)</label><input type="number" id="inp-vz" min="1.5" max="30" step="0.1" value="${c.vz}" /></div>
          <div class="prop-row"><label>R dinámica (Ω)</label><input type="number" id="inp-rz" min="1" step="1" value="${c.rZener}" /></div>
        </div>`;
    } else if (c.type === 'opamp') {
      specificHtml = `
        <div class="prop-grid-2">
          <div class="prop-row"><label>Vsat + (V)</label><input type="number" id="inp-vsatp" step="1" value="${c.vSatPos}" /></div>
          <div class="prop-row"><label>Vsat − (V)</label><input type="number" id="inp-vsatn" step="1" value="${c.vSatNeg}" /></div>
        </div>
        <div class="prop-row"><label>Ganancia lazo abierto (Aol)</label><input type="number" id="inp-aol" min="100" max="100000" step="1000" value="${c.gain}" /></div>`;
    } else if (c.type === 'logic_gate' || c.type === 'logic_not') {
      specificHtml = `
        ${c.type === 'logic_gate' ? `
        <div class="prop-row">
          <label>Función lógica</label>
          <select id="inp-gtype">
            ${['AND', 'OR', 'NAND', 'NOR', 'XOR'].map((g) => `<option value="${g}" ${c.gateType === g ? 'selected' : ''}>${g}</option>`).join('')}
          </select>
        </div>` : ''}
        <div class="prop-row"><label>Nivel lógico VDD (V)</label><input type="number" id="inp-vdd" min="1.8" max="15" step="0.5" value="${c.vdd}" /></div>
        <label class="check-row"><input type="checkbox" id="inp-schmitt" ${c.schmitt ? 'checked' : ''} /><span>Trigger Schmitt (histéresis)</span></label>`;
    } else if (c.type === 'gnd') {
      specificHtml = `<div class="prop-row"><label>Nodo de referencia global: 0.00 V</label></div>`;
    } else if (c.type === 'dc_motor') {
      specificHtml = `
        <div class="prop-row"><label>Pieza mecánica vinculada</label><select id="inp-link">${bodyOptions}</select></div>
        <div class="prop-grid-2">
          <div class="prop-row"><label>Const. Ke/Kt</label><input type="number" id="inp-ke" min="0.1" step="0.1" value="${c.ke}" /></div>
          <div class="prop-row"><label>R armadura (Ω)</label><input type="number" id="inp-ra" min="0.5" step="0.5" value="${c.rArmature}" /></div>
        </div>`;
    } else if (c.type === 'relay') {
      specificHtml = `
        <div class="prop-grid-2">
          <div class="prop-row"><label>R bobina (Ω)</label><input type="number" id="inp-rcoil" min="5" step="10" value="${c.rCoil}" /></div>
          <div class="prop-row"><label>I disparo (mA)</label><input type="number" id="inp-ipull" min="5" step="5" value="${Math.round(c.pullCurrent * 1000)}" /></div>
        </div>
        <label class="check-row"><input type="checkbox" id="inp-nc" ${c.normallyClosed ? 'checked' : ''} /><span>Contacto Normalmente Cerrado (NC)</span></label>`;
    } else if (c.type === 'solenoid') {
      specificHtml = `
        <div class="prop-row"><label>Pistón / pieza vinculada</label><select id="inp-link">${bodyOptions}</select></div>
        <div class="prop-grid-2">
          <div class="prop-row"><label>Fuerza Kf (N/A)</label><input type="number" id="inp-kf" min="1" step="2" value="${c.forceConstant}" /></div>
          <div class="prop-row"><label>R bobina (Ω)</label><input type="number" id="inp-rcoil" min="1" step="2" value="${c.rCoil}" /></div>
        </div>`;
    } else if (c.type === 'electromagnet') {
      specificHtml = `
        <div class="prop-row"><label>Montar sobre pieza</label><select id="inp-link">${bodyOptions}</select></div>
        <div class="prop-grid-2">
          <div class="prop-row"><label>Factor mag. Km</label><input type="number" id="inp-kmag" min="0.2" step="0.3" value="${c.kMag}" /></div>
          <div class="prop-row"><label>R bobina (Ω)</label><input type="number" id="inp-rcoil" min="1" step="2" value="${c.rCoil}" /></div>
        </div>`;
    }

    inspectorContent.innerHTML = `
      <div class="prop-group">
        <div class="prop-row"><label>Nombre</label><input type="text" id="inp-name" value="${c.name}" /></div>
        ${specificHtml}
        <button id="btn-rotate-comp" class="btn">↻ Rotar 90° (Tecla E)</button>
      </div>
      <div class="prop-group">
        <div class="telemetry-box" id="live-telemetry">Calculando...</div>
      </div>
      <button id="btn-del-sel" class="btn btn-danger">Eliminar componente</button>
    `;

    document.getElementById('inp-name').oninput = (e) => { c.name = e.target.value; };
    document.getElementById('btn-rotate-comp').onclick = () => { c.angle = (c.angle + Math.PI / 2) % (Math.PI * 2); };

    if (c.type === 'battery') {
      document.getElementById('inp-volt').oninput = (e) => { c.voltage = parseFloat(e.target.value) || 0; };
      document.getElementById('inp-rint').oninput = (e) => { c.rInt = Math.max(0.01, parseFloat(e.target.value) || 0.05); };
    } else if (c.type === 'ac_source') {
      document.getElementById('inp-wave').onchange = (e) => { c.waveform = e.target.value; };
      document.getElementById('inp-amp').oninput = (e) => { c.amplitude = Math.max(0.1, parseFloat(e.target.value) || 1); };
      document.getElementById('inp-freq').oninput = (e) => { c.frequency = Math.max(0.1, Math.min(20, parseFloat(e.target.value) || 1)); };
      document.getElementById('inp-offset').oninput = (e) => { c.offset = parseFloat(e.target.value) || 0; };
    } else if (c.type === 'resistor') {
      document.getElementById('inp-res').oninput = (e) => { c.resistance = Math.max(1, parseFloat(e.target.value) || 1); };
    } else if (c.type === 'potentiometer') {
      const lbl = document.getElementById('lbl-wiper');
      document.getElementById('inp-wiper').oninput = (e) => {
        const pct = parseInt(e.target.value, 10) || 50;
        c.wiper = pct / 100;
        lbl.textContent = `${pct}%`;
      };
      document.getElementById('inp-res').oninput = (e) => { c.resistance = Math.max(10, parseFloat(e.target.value) || 100); };
    } else if (c.type === 'inductor') {
      document.getElementById('inp-ind').oninput = (e) => { c.inductance = Math.max(1, parseFloat(e.target.value) || 10) / 1000; };
      document.getElementById('inp-rser').oninput = (e) => { c.rSeries = Math.max(0.1, parseFloat(e.target.value) || 1); };
    } else if (c.type === 'npn') {
      document.getElementById('inp-beta').oninput = (e) => { c.beta = Math.max(10, Math.min(500, parseFloat(e.target.value) || 100)); };
    } else if (c.type === 'switch') {
      document.getElementById('btn-toggle-sw').onclick = () => { c.closed = !c.closed; renderInspector(sel); };
    } else if (c.type === 'capacitor') {
      document.getElementById('inp-cap').oninput = (e) => { c.capacitance = Math.max(1, parseFloat(e.target.value) || 1) * 1e-6; };
    } else if (c.type === 'fuse' || c.type === 'led') {
      document.getElementById('inp-imax').oninput = (e) => { c.maxCurrent = Math.max(5, parseFloat(e.target.value) || 50) / 1000; };
      const btnReset = document.getElementById('btn-reset-blown');
      if (btnReset) btnReset.onclick = () => { c.blown = false; c.overTime = 0; renderInspector(sel); };
      if (c.type === 'led') {
        document.getElementById('inp-vf').oninput = (e) => { c.vf = Math.max(1.0, parseFloat(e.target.value) || 2.0); };
        document.getElementById('inp-led-color').onchange = (e) => {
          c.color = e.target.value;
          const vfMap = { '#22c55e': 2.0, '#ef4444': 1.8, '#38bdf8': 3.0, '#f59e0b': 2.1 };
          c.vf = vfMap[c.color] || 2.0;
          renderInspector(sel);
        };
      }
    } else if (c.type === 'zener') {
      document.getElementById('inp-vz').oninput = (e) => { c.vz = Math.max(1.5, parseFloat(e.target.value) || 5.1); };
      document.getElementById('inp-rz').oninput = (e) => { c.rZener = Math.max(0.5, parseFloat(e.target.value) || 6); };
    } else if (c.type === 'opamp') {
      document.getElementById('inp-vsatp').oninput = (e) => { c.vSatPos = parseFloat(e.target.value) || 12; };
      document.getElementById('inp-vsatn').oninput = (e) => { c.vSatNeg = parseFloat(e.target.value) || -12; };
      document.getElementById('inp-aol').oninput = (e) => { c.gain = Math.max(100, parseFloat(e.target.value) || 10000); };
    } else if (c.type === 'logic_gate' || c.type === 'logic_not') {
      const selG = document.getElementById('inp-gtype');
      if (selG) selG.onchange = (e) => { c.gateType = e.target.value; };
      document.getElementById('inp-vdd').oninput = (e) => { c.vdd = Math.max(1.8, parseFloat(e.target.value) || 5); };
      document.getElementById('inp-schmitt').onchange = (e) => { c.schmitt = e.target.checked; };
    } else if (c.type === 'dc_motor') {
      document.getElementById('inp-link').onchange = (e) => { c.linkedBodyId = e.target.value ? parseInt(e.target.value, 10) : null; };
      document.getElementById('inp-ke').oninput = (e) => { c.ke = Math.max(0.1, parseFloat(e.target.value) || 0.8); };
      document.getElementById('inp-ra').oninput = (e) => { c.rArmature = Math.max(0.2, parseFloat(e.target.value) || 4); };
    } else if (c.type === 'relay') {
      document.getElementById('inp-rcoil').oninput = (e) => { c.rCoil = Math.max(5, parseFloat(e.target.value) || 100); };
      document.getElementById('inp-ipull').oninput = (e) => {
        c.pullCurrent = Math.max(0.005, (parseFloat(e.target.value) || 30) / 1000);
        c.dropCurrent = c.pullCurrent * 0.5;
      };
      document.getElementById('inp-nc').onchange = (e) => { c.normallyClosed = e.target.checked; };
    } else if (c.type === 'solenoid') {
      document.getElementById('inp-link').onchange = (e) => { c.linkedBodyId = e.target.value ? parseInt(e.target.value, 10) : null; };
      document.getElementById('inp-kf').oninput = (e) => { c.forceConstant = Math.max(1, parseFloat(e.target.value) || 18); };
      document.getElementById('inp-rcoil').oninput = (e) => { c.rCoil = Math.max(1, parseFloat(e.target.value) || 12); };
    } else if (c.type === 'electromagnet') {
      document.getElementById('inp-link').onchange = (e) => { c.linkedBodyId = e.target.value ? parseInt(e.target.value, 10) : null; };
      document.getElementById('inp-kmag').oninput = (e) => { c.kMag = Math.max(0.2, parseFloat(e.target.value) || 2.5); };
      document.getElementById('inp-rcoil').oninput = (e) => { c.rCoil = Math.max(1, parseFloat(e.target.value) || 10); };
	}

    document.getElementById('btn-del-sel').onclick = () => { world.removeComponent(c.id); tools.select(null); };
    return;
  }

  if (sel.kind === 'wire') {
    const w = world.getWire(sel.id);
    if (!w) return renderInspector(null);
    inspectorContent.innerHTML = `
      <div class="prop-group"><strong>Cable conductor #${w.id}</strong><div class="telemetry-box" id="live-telemetry">I: 0.0 mA</div></div>
      <button id="btn-del-sel" class="btn btn-danger">Eliminar cable</button>`;
    document.getElementById('btn-del-sel').onclick = () => { world.removeWire(w.id); tools.select(null); };
    return;
  }

  if (sel.kind === 'body') {
    const b = world.getBody(sel.id);
    if (!b) return renderInspector(null);
    const matOptions = Object.values(MATERIALS)
      .map((m) => `<option value="${m.id}" ${m.id === b.materialId ? 'selected' : ''}>${m.name}</option>`).join('');
    inspectorContent.innerHTML = `
      <div class="prop-group">
        <div class="prop-row"><label>Nombre</label><input type="text" id="inp-name" value="${b.name}" /></div>
        <div class="prop-row"><label>Material</label><select id="inp-mat">${matOptions}</select></div>
        <label class="check-row"><input type="checkbox" id="inp-static" ${b.isStatic ? 'checked' : ''} /><span>Pieza estática</span></label>
        <div class="prop-row"><label>Capa de colisión</label><input type="number" id="inp-layer" min="1" max="5" value="${b.collisionLayer}" /></div>
      </div>
      ${b.type === 'gear' ? `<div class="prop-group"><div class="prop-row"><label>Dientes (Z)</label><input type="number" id="inp-teeth" min="6" max="60" value="${b.teeth}" /></div></div>` : ''}
      ${b.materialId === 'neodymium' ? `
      <div class="prop-group">
        <div class="prop-row"><label>Fuerza magnética</label><input type="number" id="inp-magstr" step="0.5" value="${b.magnetStrength || 2.5}" /></div>
        <button id="btn-flip-poles" class="btn">⇄ Invertir polos (N ↔ S)</button>
      </div>` : ''}
	  ${b.type === 'turbine' ? `<div class="prop-group"><div class="prop-row"><label>Número de palas</label><input type="number" id="inp-blades" min="4" max="16" value="${b.bladeCount}" /></div></div>` : ''}
      <div class="prop-group"><div class="telemetry-box" id="live-telemetry"></div></div>
      <button id="btn-del-sel" class="btn btn-danger">Eliminar pieza</button>`;
    document.getElementById('inp-name').oninput = (e) => { b.name = e.target.value; };
    document.getElementById('inp-mat').onchange = (e) => { b.materialId = e.target.value; world.recomputeMass(b); renderInspector(sel); };
    document.getElementById('inp-static').onchange = (e) => { b.isStatic = e.target.checked; world.recomputeMass(b); renderInspector(sel); };
    document.getElementById('inp-layer').onchange = (e) => { b.collisionLayer = parseInt(e.target.value, 10) || 1; };
    const inpTeeth = document.getElementById('inp-teeth');
    if (inpTeeth) inpTeeth.onchange = (e) => { b.teeth = Math.max(6, Math.min(60, parseInt(e.target.value, 10) || 12)); world.recomputeMass(b); renderInspector(sel); };
	const inpMag = document.getElementById('inp-magstr');
    if (inpMag) {
      inpMag.oninput = (e) => { b.magnetStrength = parseFloat(e.target.value) || 0; };
      document.getElementById('btn-flip-poles').onclick = () => {
        b.magnetStrength = -(b.magnetStrength || 2.5);
        renderInspector(sel);
      };
    }
	const inpBlades = document.getElementById('inp-blades');
	if (inpBlades) inpBlades.onchange = (e) => {
	  b.bladeCount = Math.max(4, Math.min(16, parseInt(e.target.value, 10) || 8));
	  world.recomputeMass(b);
	  renderInspector(sel);
	};
    document.getElementById('btn-del-sel').onclick = () => { world.removeBody(b.id); tools.select(null); };
    return;
  }

  if (sel.kind === 'joint') {
    const j = world.getJoint(sel.id);
    if (!j) return renderInspector(null);
    inspectorContent.innerHTML = `
      <div class="prop-group">
        <strong>Unión: ${j.type.toUpperCase()}</strong>
        ${j.type === 'pin' ? `
          <label class="check-row"><input type="checkbox" id="inp-motor" ${j.motorEnabled ? 'checked' : ''} /><span>Activar motor rotativo</span></label>
          <div class="prop-grid-2">
            <div class="prop-row"><label>Vel (rad/s)</label><input type="number" id="inp-mspeed" step="0.5" value="${j.motorSpeed}" /></div>
            <div class="prop-row"><label>Par máx</label><input type="number" id="inp-mtorque" min="1" step="10" value="${j.maxTorque}" /></div>
          </div>` : ''}
        ${j.type === 'spring' ? `
          <div class="prop-grid-2">
            <div class="prop-row"><label>Rigidez k</label><input type="number" id="inp-stiff" min="5" step="20" value="${j.stiffness}" /></div>
            <div class="prop-row"><label>Amortig. c</label><input type="number" id="inp-damp" min="0" step="2" value="${j.damping}" /></div>
          </div>` : ''}
        <label class="check-row"><input type="checkbox" id="inp-break" ${j.breakable ? 'checked' : ''} /><span>Rompible por sobrecarga</span></label>
        <div class="prop-row"><label>Límite esfuerzo (N)</label><input type="number" id="inp-maxstress" min="10" step="20" value="${j.maxStress}" /></div>
      </div>
      <div class="prop-group"><div class="telemetry-box" id="live-telemetry"></div></div>
      <button id="btn-del-sel" class="btn btn-danger">Eliminar unión</button>`;
    const inpMotor = document.getElementById('inp-motor');
    if (inpMotor) {
      inpMotor.onchange = (e) => { j.motorEnabled = e.target.checked; };
      document.getElementById('inp-mspeed').oninput = (e) => { j.motorSpeed = parseFloat(e.target.value) || 0; };
      document.getElementById('inp-mtorque').oninput = (e) => { j.maxTorque = Math.max(1, parseFloat(e.target.value) || 10); };
    }
    const inpStiff = document.getElementById('inp-stiff');
    if (inpStiff) {
      inpStiff.oninput = (e) => { j.stiffness = Math.max(1, parseFloat(e.target.value) || 50); };
      document.getElementById('inp-damp').oninput = (e) => { j.damping = Math.max(0, parseFloat(e.target.value) || 0); };
    }
    document.getElementById('inp-break').onchange = (e) => { j.breakable = e.target.checked; };
    document.getElementById('inp-maxstress').oninput = (e) => { j.maxStress = Math.max(10, parseFloat(e.target.value) || 100); };
    document.getElementById('btn-del-sel').onclick = () => { world.removeJoint(j.id); tools.select(null); };
  }
  
  if (sel.kind === 'emitter') {
	const em = world.getEmitter(sel.id);
	if (!em) return renderInspector(null);
	const deg = Math.round(((em.angle * 180) / Math.PI + 360) % 360);
	inspectorContent.innerHTML = `
		<div class="prop-group">
		  <div class="prop-row"><label>Nombre</label><input type="text" id="inp-name" value="${em.name}" /></div>
		  <button id="btn-em-toggle" class="btn ${em.enabled ? 'btn-ok' : ''}">${em.enabled ? 'Emisor: ACTIVO (ON)' : 'Emisor: APAGADO (OFF)'}</button>
		  <div class="prop-row">
			<label>Tipo de fluido</label>
			<select id="inp-em-fluid">
			  <option value="water" ${em.fluidType === 'water' ? 'selected' : ''}>Agua (ρ=1.0, baja visc.)</option>
			  <option value="oil" ${em.fluidType === 'oil' ? 'selected' : ''}>Aceite (ρ=0.78, alta visc.)</option>
			</select>
		  </div>
		  <div class="prop-grid-2">
			<div class="prop-row"><label>Caudal (part/s)</label><input type="number" id="inp-em-rate" min="5" max="90" step="5" value="${em.rate}" /></div>
			<div class="prop-row"><label>Vel. chorro (m/s)</label><input type="number" id="inp-em-speed" min="0.5" max="8" step="0.3" value="${em.speed}" /></div>
		  </div>
		  <div class="prop-row">
			<label><span>Ángulo boquilla</span><strong id="lbl-em-ang">${deg}°</strong></label>
			<input type="range" id="inp-em-ang" min="0" max="355" step="5" value="${deg}" class="range-slider" />
		  </div>
		</div>
		<button id="btn-del-sel" class="btn btn-danger">Eliminar emisor</button>`;

	document.getElementById('inp-name').oninput = (e) => { em.name = e.target.value; };
	document.getElementById('btn-em-toggle').onclick = () => { em.enabled = !em.enabled; renderInspector(sel); };
	document.getElementById('inp-em-fluid').onchange = (e) => { em.fluidType = e.target.value; };
	document.getElementById('inp-em-rate').oninput = (e) => { em.rate = Math.max(5, Math.min(90, parseFloat(e.target.value) || 40)); };
	document.getElementById('inp-em-speed').oninput = (e) => { em.speed = Math.max(0.5, Math.min(8, parseFloat(e.target.value) || 3)); };
	document.getElementById('inp-em-ang').oninput = (e) => {
	  const d = parseInt(e.target.value, 10) || 0;
	  em.angle = (d * Math.PI) / 180;
	document.getElementById('lbl-em-ang').textContent = `${d}°`;
	};
	document.getElementById('btn-del-sel').onclick = () => { world.removeEmitter(em.id); tools.select(null); };
	return;
  }
}

function stepSimulation(dt) {
  engine.step(world, dt, (w, subDt) => magnetism.applyForces(w, subDt));
  fluidSolver.step(world, dt);
  circuitSolver.step(world, dt);
  scope.sample(world);
}

let lastTime = performance.now();
let accumulator = 0;
let fpsFrames = 0;
let fpsLast = performance.now();
let currentFps = 60;
const FIXED_DT = 1 / 60;

function loop(now) {
  const frameDt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  if (isRunning) {
    accumulator += frameDt * timeScale;
    let steps = 0;
    while (accumulator >= FIXED_DT && steps < 4) {
      stepSimulation(FIXED_DT);
      accumulator -= FIXED_DT;
      steps++;
    }
  }

  renderer.render(world, tools.selection, tools.preview, tools.hoveredPin, magnetism);
  scope.render(world);

  const telem = document.getElementById('live-telemetry');
  if (telem && tools.selection) {
    if (tools.selection.kind === 'component') {
      const c = world.getComponent(tools.selection.id);
      if (c) {
        if (c.type === 'npn') {
          telem.innerHTML = `
            <div>Región: <strong>${c.region}</strong></div>
            <div>Vbe: ${c.vbe.toFixed(2)}V · Vce: ${c.vce.toFixed(2)}V</div>
            <div>Ib: ${(c.ib * 1000).toFixed(2)}mA · Ic: ${(c.ic * 1000).toFixed(2)}mA</div>
            <div>P: ${(c.power * 1000).toFixed(1)} mW · T: ${c.temperature.toFixed(1)}°C</div>`;
        } else if (c.type === 'potentiometer') {
          telem.innerHTML = `
            <div>V cursor: ${c.wiperVoltage.toFixed(2)} V</div>
            <div>I cursor: ${(c.wiperCurrent * 1000).toFixed(2)} mA</div>
            <div>P total: ${(c.power * 1000).toFixed(1)} mW</div>`;
        } else if (c.type === 'opamp') {
          telem.innerHTML = `
            <div>Estado: <strong>${c.region}</strong></div>
            <div>V+: ${c.pinVoltages[0].toFixed(2)}V · V−: ${(c.pinVoltages[1] ?? 0).toFixed(2)}V</div>
            <div>Vout: ${c.vOut.toFixed(2)}V · Iout: ${(c.current * 1000).toFixed(1)}mA</div>`;
        } else if (c.type === 'zener') {
          telem.innerHTML = `
            <div>Región: <strong>${c.region}</strong></div>
            <div>V(K−A): ${(-c.voltageDrop).toFixed(2)}V · I: ${(c.current * 1000).toFixed(1)}mA</div>
            <div>P: ${(c.power * 1000).toFixed(0)} mW · T: ${c.temperature.toFixed(1)}°C</div>`;
        } else if (c.type === 'logic_gate' || c.type === 'logic_not') {
          const inTxt = c.type === 'logic_not'
            ? `IN: ${c.pinVoltages[0].toFixed(2)}V`
            : `A: ${c.pinVoltages[0].toFixed(2)}V · B: ${(c.pinVoltages[1] ?? 0).toFixed(2)}V`;
          telem.innerHTML = `
            <div>Salida lógica: <strong>${c.logicOut ? '1 (HIGH)' : '0 (LOW)'}</strong></div>
            <div>${inTxt}</div>
            <div>Vout: ${c.vOut.toFixed(2)}V · Iout: ${(c.current * 1000).toFixed(1)}mA</div>`;
		} else if (c.type === 'dc_motor') {
          const rpm = ((c.rotorOmega || 0) * 60) / (Math.PI * 2);
          telem.innerHTML = `
            <div>Modo: <strong>${c.region}</strong> · ${rpm.toFixed(1)} RPM</div>
            <div>ΔV: ${c.voltageDrop.toFixed(2)}V · E (FEM): ${c.backEmf.toFixed(2)}V</div>
            <div>I: ${(c.current * 1000).toFixed(1)}mA · Par: ${c.emTorque.toFixed(2)} N·m</div>`;
        } else if (c.type === 'relay') {
          telem.innerHTML = `
            <div>Estado: <strong>${c.region}</strong> (${c.normallyClosed ? 'NC' : 'NA'})</div>
            <div>I bobina: ${(c.current * 1000).toFixed(1)} mA</div>
            <div>I contacto: ${(c.contactCurrent * 1000).toFixed(1)} mA</div>`;
        } else if (c.type === 'solenoid') {
          telem.innerHTML = `
            <div>Fuerza axial: <strong>${(c.axialForce || 0).toFixed(2)} N</strong></div>
            <div>I: ${(c.current * 1000).toFixed(1)} mA · ΔV: ${c.voltageDrop.toFixed(2)} V</div>`;
        } else if (c.type === 'electromagnet') {
          telem.innerHTML = `
            <div>Momento m: <strong>${(c.magneticMoment || 0).toFixed(2)} A·m²</strong></div>
            <div>I: ${(c.current * 1000).toFixed(1)} mA · P: ${(c.power * 1000).toFixed(0)} mW</div>`;
		} else {
          telem.innerHTML = `
            <div>ΔV: ${c.voltageDrop.toFixed(3)} V (${c.pinVoltages[0].toFixed(2)}V → ${(c.pinVoltages[1] ?? 0).toFixed(2)}V)</div>
            <div>I: ${(c.current * 1000).toFixed(2)} mA · P: ${(c.power * 1000).toFixed(1)} mW</div>
            <div>Temp: ${c.temperature.toFixed(1)} °C ${c.blown ? '· ⚠️ FUNDIDO' : ''}</div>`;
        }
      }
    } else if (tools.selection.kind === 'wire') {
      const w = world.getWire(tools.selection.id);
      if (w) telem.innerHTML = `<div>Corriente: ${(w.current * 1000).toFixed(2)} mA</div><div>Potencial: ${w.voltage.toFixed(2)} V</div>`;
    } else if (tools.selection.kind === 'body') {
      const b = world.getBody(tools.selection.id);
      if (b) {
        const rpm = (b.w * 60) / (Math.PI * 2);
        telem.innerHTML = `<div>Masa: ${b.isStatic ? '∞' : b.mass.toFixed(2) + ' kg'}</div><div>Vel: ${Math.hypot(b.vx, b.vy).toFixed(2)} m/s · ${rpm.toFixed(1)} RPM</div>`;
      }
    } else if (tools.selection.kind === 'joint') {
      const j = world.getJoint(tools.selection.id);
      if (j) telem.innerHTML = `<div>Esfuerzo: ${j.currentStress.toFixed(1)} N / ${j.maxStress} N</div>`;
    }
  }

  fpsFrames++;
  if (now - fpsLast >= 500) {
    currentFps = Math.round((fpsFrames * 1000) / (now - fpsLast));
    fpsFrames = 0;
    fpsLast = now;
    hudStats.textContent = `Piezas: ${world.bodies.length} · Eléctricos: ${world.components.length} · Cables: ${world.wires.length} · Fluido: ${world.particles.length} · FPS: ${currentFps}`;
  }

  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);

function applyScopePreset(name, focusCompId) {
  const byType = (t) => world.components.filter((c) => c.type === t);

  if (name === 'opamp_amp') {
    const ac = byType('ac_source')[0];
    const op = byType('opamp')[0];
    scope.configureChannel(0, { compId: ac?.id ?? null, metric: 'v', enabled: true, autoFollow: false });
    scope.configureChannel(1, { compId: op?.id ?? null, metric: 'v', enabled: true });
    scope.setTrigger({ mode: 'auto', slope: 'rising', source: 0, level: 0 });
    scope.setTimebase(0.25);
  } else if (name === 'zener_regulator') {
    const ac = byType('ac_source')[0];
    const loads = byType('resistor');
    const rl = loads[loads.length - 1];
    scope.configureChannel(0, { compId: ac?.id ?? null, metric: 'v', enabled: true, autoFollow: false });
    scope.configureChannel(1, { compId: rl?.id ?? null, metric: 'v', enabled: true });
    scope.setTrigger({ mode: 'auto', slope: 'rising', source: 0, level: 10 });
    scope.setTimebase(0.25);
  } else if (name === 'rlc_resonance') {
    const ac = byType('ac_source')[0];
    const cap = byType('capacitor')[0];
    scope.configureChannel(0, { compId: ac?.id ?? null, metric: 'v', enabled: true, autoFollow: false });
    scope.configureChannel(1, { compId: cap?.id ?? null, metric: 'v', enabled: true });
    scope.setTrigger({ mode: 'auto', slope: 'rising', source: 0, level: 0 });
    scope.setTimebase(0.1);
  } else if (name === 'motor_generator') {
    const motors = byType('dc_motor');
    scope.configureChannel(0, { compId: motors[0]?.id ?? null, metric: 'v', enabled: true, autoFollow: false });
    scope.configureChannel(1, { compId: motors[1]?.id ?? null, metric: 'v', enabled: true });
    scope.setTrigger({ mode: 'auto', slope: 'off', source: 0, level: 0 });
    scope.setTimebase(0.5);
  } else {
    scope.configureChannel(0, { compId: focusCompId, metric: 'v', enabled: focusCompId != null, autoFollow: true });
    scope.configureChannel(1, { compId: focusCompId, metric: 'i', enabled: focusCompId != null });
    scope.setTrigger({ mode: 'auto', slope: 'off', source: 0, level: 0 });
    scope.setTimebase(0.25);
  }

  btnCh1Lock.textContent = scope.channels[0].autoFollow ? 'Auto' : 'Fijo';
  btnCh1Lock.classList.toggle('active', !scope.channels[0].autoFollow);
  selTimebase.value = String(scope.secPerDiv);
  selTrigSlope.value = scope.triggerSlope;
  selTrigSrc.value = String(scope.triggerSource);
  inpTrigLvl.value = String(scope.triggerLevel);
  syncScopeSelectors(true);
}