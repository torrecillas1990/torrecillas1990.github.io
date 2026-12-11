export class Camera {
  constructor() {
    this.x = 0.5;
    this.y = 0;
    this.zoom = 135; // píxeles por metro
    this.minZoom = 28;
    this.maxZoom = 480;
    this.width = 800;
    this.height = 600;
    this.snapEnabled = true;
    this.gridStep = 0.25; // metros
  }

  resize(width, height) {
    this.width = width;
    this.height = height;
  }

  worldToScreen(wx, wy) {
    return {
      x: (wx - this.x) * this.zoom + this.width / 2,
      y: (wy - this.y) * this.zoom + this.height / 2
    };
  }

  screenToWorld(sx, sy) {
    return {
      x: (sx - this.width / 2) / this.zoom + this.x,
      y: (sy - this.height / 2) / this.zoom + this.y
    };
  }

  snap(val) {
    if (!this.snapEnabled) return val;
    return Math.round(val / this.gridStep) * this.gridStep;
  }

  zoomAt(screenX, screenY, factor) {
    const before = this.screenToWorld(screenX, screenY);
    this.zoom = Math.max(this.minZoom, Math.min(this.maxZoom, this.zoom * factor));
    const after = this.screenToWorld(screenX, screenY);
    this.x += before.x - after.x;
    this.y += before.y - after.y;
  }
}