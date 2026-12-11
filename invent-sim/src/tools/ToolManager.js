const ELEC_TOOLS = new Set([
  'battery', 'ac_source', 'resistor', 'potentiometer',
  'switch', 'led', 'zener', 'capacitor', 'inductor', 'fuse',
  'npn', 'opamp', 'logic_gate', 'logic_not', 'gnd',
  'dc_motor', 'relay', 'solenoid', 'electromagnet'
]);

export class ToolManager {
  constructor(canvas, camera, world, engine, callbacks) {
    this.canvas = canvas;
    this.camera = camera;
    this.world = world;
    this.engine = engine;
    this.callbacks = callbacks;

    this.activeTool = 'select';
    this.defaultMaterial = 'steel';
    this.defaultStatic = false;
    this.gearModule = 0.06;

    this.selection = null; // { kind: 'body' | 'joint' | 'component' | 'wire', id }
    this.preview = null;
    this.hoveredPin = null;

    this.isPointerDown = false;
    this.isPanning = false;
    this.didDrag = false;
    this.startScreen = { x: 0, y: 0 };
    this.startWorld = { x: 0, y: 0 };
    this.camStart = { x: 0, y: 0 };
    this.dragOffset = null;
    this.linkStart = null;
    this.wireStartPin = null;
	
	this.defaultFluid = 'water';
    this.lastBrushTime = 0;
	
	this.activePrefab = null;
    this.prefabAngle = 0;
	
    this.bindEvents();
  }

  setTool(tool) {
    this.activeTool = tool;
    this.preview = null;
    this.linkStart = null;
    this.wireStartPin = null;
    if (tool !== 'prefab_stamp') {
      this.activePrefab = null;
    }
    this.canvas.style.cursor = tool === 'pan' ? 'grab' : tool === 'select' ? 'default' : 'crosshair';
  }

  setPrefabStamp(prefab) {
    this.activePrefab = prefab;
    this.prefabAngle = 0;
    this.activeTool = 'prefab_stamp';
    this.preview = { type: 'prefab', prefab, x: this.camera.x, y: this.camera.y, angle: 0 };
    this.canvas.style.cursor = 'copy';
  }

  rotatePrefabStamp() {
    if (this.activeTool !== 'prefab_stamp' || !this.activePrefab) return;
    this.prefabAngle = (this.prefabAngle + Math.PI / 2) % (Math.PI * 2);
    if (this.preview?.type === 'prefab') {
      this.preview.angle = this.prefabAngle;
    }
  }

  bindEvents() {
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    this.canvas.addEventListener('pointerdown', (e) => this.onPointerDown(e));
    window.addEventListener('pointermove', (e) => this.onPointerMove(e));
    window.addEventListener('pointerup', (e) => this.onPointerUp(e));
    this.canvas.addEventListener('wheel', (e) => this.onWheel(e), { passive: false });
  }

  getCanvasPos(e) {
    const rect = this.canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  onWheel(e) {
    e.preventDefault();
    const pos = this.getCanvasPos(e);
    this.camera.zoomAt(pos.x, pos.y, e.deltaY < 0 ? 1.12 : 1 / 1.12);
  }

  onPointerDown(e) {
    const screen = this.getCanvasPos(e);
    const rawWorld = this.camera.screenToWorld(screen.x, screen.y);
    const snapped = { x: this.camera.snap(rawWorld.x), y: this.camera.snap(rawWorld.y) };

    this.isPointerDown = true;
    this.didDrag = false;
    this.startScreen = screen;
    this.startWorld = snapped;
	
	if (this.activeTool === 'prefab_stamp' && e.button === 2) {
      this.isPointerDown = false;
      this.callbacks.onExitPrefabStamp?.();
      return;
    }

    if (e.button === 2 || e.button === 1 || this.activeTool === 'pan') {
      this.isPanning = true;
      this.camStart = { x: this.camera.x, y: this.camera.y };
      this.canvas.style.cursor = 'grabbing';
      return;
    }
	
	if (this.activeTool === 'prefab_stamp' && this.activePrefab) {
      this.callbacks.onStampPrefab?.(this.activePrefab, snapped.x, snapped.y, this.prefabAngle);
      this.isPointerDown = false;
      return;
    }

    // Borrar cualquier elemento
    if (this.activeTool === 'delete') {
      const comp = this.world.hitTestComponent(rawWorld.x, rawWorld.y);
      if (comp) { this.world.removeComponent(comp.id); this.select(null); return; }
      const wire = this.world.hitTestWire(rawWorld.x, rawWorld.y);
      if (wire) { this.world.removeWire(wire.id); this.select(null); return; }
      const joint = this.world.hitTestJoint(rawWorld.x, rawWorld.y);
      if (joint) { this.world.removeJoint(joint.id); this.select(null); return; }
	  const em = this.world.hitTestEmitter(rawWorld.x, rawWorld.y);
	  if (em) { this.world.removeEmitter(em.id); this.select(null); return; }
      const body = this.world.hitTestBody(rawWorld.x, rawWorld.y);
      if (body) { this.world.removeBody(body.id); this.select(null); }
      return;
    }

    // Colocar componente eléctrico con 1 clic
    if (ELEC_TOOLS.has(this.activeTool)) {
      let linkedBodyId = null;
      if (['dc_motor', 'solenoid', 'electromagnet'].includes(this.activeTool)) {
        const hitBody = this.world.hitTestBody(rawWorld.x, rawWorld.y);
        if (hitBody && !hitBody.isStatic) linkedBodyId = hitBody.id;
      }
      const comp = this.world.addComponent({
        type: this.activeTool,
        x: snapped.x,
        y: snapped.y,
        angle: 0,
        linkedBodyId
      });
      this.select({ kind: 'component', id: comp.id });
      return;
    }
	
    if (this.activeTool === 'emitter') {
      const em = this.world.addEmitter({
        x: snapped.x, y: snapped.y,
        angle: Math.PI / 2,
        fluidType: this.defaultFluid
      });
      this.select({ kind: 'emitter', id: em.id });
      return;
    }

    if (this.activeTool === 'fluid_brush') {
      this.paintFluid(rawWorld.x, rawWorld.y);
      return;
    }

    // Herramienta Cable (arrastrar de pin a pin)
    if (this.activeTool === 'wire') {
      const pin = this.world.hitTestPin(rawWorld.x, rawWorld.y, 0.14);
      if (!pin) return;
      this.wireStartPin = pin;
      this.preview = { type: 'line', x1: pin.x, y1: pin.y, x2: pin.x, y2: pin.y };
      return;
    }

    // Selección / arrastre / conmutación rápida de interruptores
    if (this.activeTool === 'select') {
      const comp = this.world.hitTestComponent(rawWorld.x, rawWorld.y);
      if (comp) {
        this.select({ kind: 'component', id: comp.id });
        this.dragOffset = { x: comp.x - rawWorld.x, y: comp.y - rawWorld.y };
        return;
      }
      const wire = this.world.hitTestWire(rawWorld.x, rawWorld.y);
      if (wire) {
        this.select({ kind: 'wire', id: wire.id });
        return;
      }
      const joint = this.world.hitTestJoint(rawWorld.x, rawWorld.y);
      if (joint) {
        this.select({ kind: 'joint', id: joint.id });
        return;
      }
	  const em = this.world.hitTestEmitter(rawWorld.x, rawWorld.y);
      if (em) {
        this.select({ kind: 'emitter', id: em.id });
        this.dragOffset = { x: em.x - rawWorld.x, y: em.y - rawWorld.y };
        return;
      }
      const body = this.world.hitTestBody(rawWorld.x, rawWorld.y);
      if (body) {
        this.select({ kind: 'body', id: body.id });
        if (this.callbacks.isRunning() && !body.isStatic) {
          this.engine.dragTarget = {
            bodyId: body.id,
            localAnchor: this.world.worldToLocal(body, rawWorld.x, rawWorld.y),
            worldX: rawWorld.x,
            worldY: rawWorld.y
          };
        } else {
          this.dragOffset = { x: body.x - rawWorld.x, y: body.y - rawWorld.y };
        }
      } else {
        this.select(null);
      }
      return;
    }

    // Herramientas mecánicas (Eje, Biela, Muelle)
    if (this.activeTool === 'pin') {
      const hits = this.world.hitTestAllBodies(rawWorld.x, rawWorld.y);
      if (hits.length >= 2) {
        const [A, B] = hits;
        const j = this.world.addJoint({
          type: 'pin', bodyAId: A.id, bodyBId: B.id,
          localA: this.world.worldToLocal(A, rawWorld.x, rawWorld.y),
          localB: this.world.worldToLocal(B, rawWorld.x, rawWorld.y)
        });
        this.select({ kind: 'joint', id: j.id });
      } else if (hits.length === 1) {
        const A = hits[0];
        const distCenter = Math.hypot(rawWorld.x - A.x, rawWorld.y - A.y);
        const px = distCenter < 0.14 ? A.x : rawWorld.x;
        const py = distCenter < 0.14 ? A.y : rawWorld.y;
        const j = this.world.addJoint({
          type: 'pin', bodyAId: A.id, bodyBId: null,
          localA: this.world.worldToLocal(A, px, py),
          localB: { x: px, y: py }
        });
        this.select({ kind: 'joint', id: j.id });
      }
      return;
    }

    if (this.activeTool === 'rod' || this.activeTool === 'spring') {
      const bodyA = this.world.hitTestBody(rawWorld.x, rawWorld.y);
      if (!bodyA) return;
      this.linkStart = {
        bodyA, worldX: rawWorld.x, worldY: rawWorld.y,
        localA: this.world.worldToLocal(bodyA, rawWorld.x, rawWorld.y)
      };
      this.preview = { type: 'line', x1: rawWorld.x, y1: rawWorld.y, x2: rawWorld.x, y2: rawWorld.y };
    }
  }

  onPointerMove(e) {
    const screen = this.getCanvasPos(e);
    const rawWorld = this.camera.screenToWorld(screen.x, screen.y);
    this.callbacks.onCursorMove(rawWorld.x, rawWorld.y);

    // Resaltar pines automáticamente cuando la herramienta Cable está activa
    this.hoveredPin = this.activeTool === 'wire'
      ? this.world.hitTestPin(rawWorld.x, rawWorld.y, 0.14)
      : null;
	  
	if (this.activeTool === 'prefab_stamp' && this.activePrefab) {
      this.preview = {
        type: 'prefab',
        prefab: this.activePrefab,
        x: this.camera.snap(rawWorld.x),
        y: this.camera.snap(rawWorld.y),
        angle: this.prefabAngle
      };
      return;
    }

    if (!this.isPointerDown) return;

    if (Math.hypot(screen.x - this.startScreen.x, screen.y - this.startScreen.y) > 4) {
      this.didDrag = true;
    }

    if (this.isPanning) {
      const dx = (screen.x - this.startScreen.x) / this.camera.zoom;
      const dy = (screen.y - this.startScreen.y) / this.camera.zoom;
      this.camera.x = this.camStart.x - dx;
      this.camera.y = this.camStart.y - dy;
      return;
    }

    if (this.activeTool === 'wire' && this.wireStartPin) {
      const targetX = this.hoveredPin ? this.hoveredPin.x : rawWorld.x;
      const targetY = this.hoveredPin ? this.hoveredPin.y : rawWorld.y;
      this.preview = { type: 'line', x1: this.wireStartPin.x, y1: this.wireStartPin.y, x2: targetX, y2: targetY };
      return;
    }	
		
	if (this.activeTool === 'fluid_brush') {
      this.paintFluid(rawWorld.x, rawWorld.y);
      return;
	}

    if (this.activeTool === 'select') {
      if (this.engine.dragTarget) {
        this.engine.dragTarget.worldX = rawWorld.x;
        this.engine.dragTarget.worldY = rawWorld.y;
      } else if (this.selection?.kind === 'component' && this.dragOffset && this.didDrag) {
        const c = this.world.getComponent(this.selection.id);
        if (c) {
          c.x = this.camera.snap(rawWorld.x + this.dragOffset.x);
          c.y = this.camera.snap(rawWorld.y + this.dragOffset.y);
        }
      } else if (this.selection?.kind === 'body' && this.dragOffset && this.didDrag) {
        const b = this.world.getBody(this.selection.id);
        if (b) {
          b.x = this.camera.snap(rawWorld.x + this.dragOffset.x);
          b.y = this.camera.snap(rawWorld.y + this.dragOffset.y);
          b.vx = 0; b.vy = 0; b.w = 0;
        }
      } else if (this.selection?.kind === 'emitter' && this.dragOffset && this.didDrag) {
        const em = this.world.getEmitter(this.selection.id);
        if (em) {
          em.x = this.camera.snap(rawWorld.x + this.dragOffset.x);
          em.y = this.camera.snap(rawWorld.y + this.dragOffset.y);
        }
	  }
      return;
    }

    const curr = { x: this.camera.snap(rawWorld.x), y: this.camera.snap(rawWorld.y) };

    if (this.activeTool === 'box' || this.activeTool === 'magnet') {
      this.preview = {
        type: 'box',
        x: (this.startWorld.x + curr.x) / 2,
        y: (this.startWorld.y + curr.y) / 2,
        width: Math.max(0.12, Math.abs(curr.x - this.startWorld.x)),
        height: Math.max(0.12, Math.abs(curr.y - this.startWorld.y)),
		isMagnet: this.activeTool === 'magnet'
      };
    } else if (this.activeTool === 'circle') {
      const radius = Math.max(0.1, Math.hypot(curr.x - this.startWorld.x, curr.y - this.startWorld.y));
      this.preview = { type: 'circle', x: this.startWorld.x, y: this.startWorld.y, radius };
    } else if (this.activeTool === 'gear') {
      const rawR = Math.max(0.18, Math.hypot(curr.x - this.startWorld.x, curr.y - this.startWorld.y));
      const teeth = Math.max(8, Math.round((2 * rawR) / this.gearModule));
      this.preview = { type: 'gear', x: this.startWorld.x, y: this.startWorld.y, teeth, module: this.gearModule };
    } else if (this.activeTool === 'turbine') {
      const radius = Math.max(0.25, Math.hypot(curr.x - this.startWorld.x, curr.y - this.startWorld.y));
      this.preview = { type: 'turbine', x: this.startWorld.x, y: this.startWorld.y, radius, bladeCount: 8 };
    } else if ((this.activeTool === 'rod' || this.activeTool === 'spring') && this.linkStart) {
      this.preview = { type: 'line', x1: this.linkStart.worldX, y1: this.linkStart.worldY, x2: rawWorld.x, y2: rawWorld.y };
    }
  }

  onPointerUp(e) {
    if (!this.isPointerDown) return;
    this.isPointerDown = false;
    this.engine.dragTarget = null;
    this.dragOffset = null;

    if (this.isPanning) {
      this.isPanning = false;
      this.canvas.style.cursor = this.activeTool === 'pan'
        ? 'grab'
        : this.activeTool === 'select' ? 'default' : 'crosshair';
      return;
    }

    // Clic sin arrastre sobre interruptor -> conmutar ON/OFF al instante
    if (this.activeTool === 'select' && !this.didDrag && this.selection?.kind === 'component') {
      const c = this.world.getComponent(this.selection.id);
      if (c && c.type === 'switch') {
        c.closed = !c.closed;
        this.callbacks.onSelectionChange(this.selection);
      }
    }

    // Finalizar cableado
    if (this.activeTool === 'wire' && this.wireStartPin) {
      const screen = this.getCanvasPos(e);
      const rawWorld = this.camera.screenToWorld(screen.x, screen.y);
      const endPin = this.world.hitTestPin(rawWorld.x, rawWorld.y, 0.15);
      if (endPin && (endPin.comp.id !== this.wireStartPin.comp.id || endPin.pinIndex !== this.wireStartPin.pinIndex)) {
        const w = this.world.addWire({
          fromCompId: this.wireStartPin.comp.id,
          fromPin: this.wireStartPin.pinIndex,
          toCompId: endPin.comp.id,
          toPin: endPin.pinIndex
        });
        if (w) this.select({ kind: 'wire', id: w.id });
      }
      this.wireStartPin = null;
      this.preview = null;
      return;
    }

    // Finalizar creación de cuerpos y uniones mecánicas
    if (this.preview) {
      if (this.preview.type === 'box' || this.preview.type === 'circle' || this.preview.type === 'gear' || this.preview.type === 'turbine') {
        const { isMagnet, ...shapeProps } = this.preview;
        const isMag = Boolean(isMagnet);

        if (this.preview.type === 'box' && isMag) {
          shapeProps.width = Math.max(0.45, shapeProps.width);
          shapeProps.height = Math.max(0.18, shapeProps.height);
        }

        const body = this.world.addBody({
          ...shapeProps,
          materialId: isMag ? 'neodymium' : this.defaultMaterial,
          magnetStrength: isMag ? 2.5 : 0,
          isStatic: this.defaultStatic
        });
        this.select({ kind: 'body', id: body.id });
      } else if (this.preview.type === 'line' && this.linkStart) {
        const screen = this.getCanvasPos(e);
        const rawWorld = this.camera.screenToWorld(screen.x, screen.y);
        const bodyB = this.world.hitTestBody(rawWorld.x, rawWorld.y);
        const len = Math.hypot(rawWorld.x - this.linkStart.worldX, rawWorld.y - this.linkStart.worldY);
        if (len > 0.08 && (!bodyB || bodyB.id !== this.linkStart.bodyA.id)) {
          const j = this.world.addJoint({
            type: this.activeTool,
            bodyAId: this.linkStart.bodyA.id,
            bodyBId: bodyB ? bodyB.id : null,
            localA: this.linkStart.localA,
            localB: bodyB ? this.world.worldToLocal(bodyB, rawWorld.x, rawWorld.y) : { x: rawWorld.x, y: rawWorld.y },
            length: len
          });
          this.select({ kind: 'joint', id: j.id });
        }
      }
    }

    this.preview = null;
    this.linkStart = null;
  }

  select(sel) {
    this.selection = sel;
    this.callbacks.onSelectionChange(sel);
  }

paintFluid(wx, wy) {
  const now = performance.now();
  if (now - this.lastBrushTime < 28) return;
  this.lastBrushTime = now;
  for (let k = 0; k < 3; k++) {
    if (this.world.particles.length >= 650) this.world.particles.shift();
    const ox = (Math.random() - 0.5) * 0.14;
    const oy = (Math.random() - 0.5) * 0.14;
    this.world.addParticle(wx + ox, wy + oy, this.defaultFluid, 0, 0.2, 0);
  }
}
}