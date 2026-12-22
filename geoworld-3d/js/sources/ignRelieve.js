// FUENTE 2: Relieve / Modelo Digital del Terreno (100% navegador mediante teselas RGB Terrarium DEM CORS)
(function (GW) {
  'use strict';

  class ElevationSampler {
    constructor(projection, grid, cols, rows, sourceName) {
      this.projection = projection;
      this.grid = grid;
      this.cols = cols;
      this.rows = rows;
      this.sourceName = sourceName;
      this.exaggeration = 1.0;

      let min = Infinity, max = -Infinity;
      for (let i = 0; i < grid.length; i++) {
        if (grid[i] < min) min = grid[i];
        if (grid[i] > max) max = grid[i];
      }
      this.minElevation = Number.isFinite(min) ? min : 0;
      this.maxElevation = Number.isFinite(max) ? max : 0;
    }

    getRawElevation(x, z) {
      const b = this.projection.bounds;
      const u = Math.max(0, Math.min(1, (x - b.minX) / b.sizeMeters));
      const v = Math.max(0, Math.min(1, (z - b.minZ) / b.sizeMeters));

      const fx = u * (this.cols - 1);
      const fy = v * (this.rows - 1);

      const x0 = Math.floor(fx);
      const y0 = Math.floor(fy);
      const x1 = Math.min(this.cols - 1, x0 + 1);
      const y1 = Math.min(this.rows - 1, y0 + 1);

      const tx = fx - x0;
      const ty = fy - y0;

      const h00 = this.grid[y0 * this.cols + x0];
      const h10 = this.grid[y0 * this.cols + x1];
      const h01 = this.grid[y1 * this.cols + x0];
      const h11 = this.grid[y1 * this.cols + x1];

      const h0 = h00 * (1 - tx) + h10 * tx;
      const h1 = h01 * (1 - tx) + h11 * tx;
      return h0 * (1 - ty) + h1 * ty;
    }

    getSceneY(x, z) {
      return (this.getRawElevation(x, z) - this.minElevation) * this.exaggeration;
    }
  }

  async function fetchTerrainElevation(projection) {
    const cols = 65;
    const rows = 65;
    try {
      const grid = await fetchTerrariumGrid(projection, cols, rows);
      return new ElevationSampler(projection, grid, cols, rows, 'MDT DEM (Terrarium)');
    } catch (err) {
      console.warn('[Relieve] Error cargando DEM, usando terreno plano:', err);
      return new ElevationSampler(projection, new Float32Array(cols * rows), cols, rows, 'Plano (0m)');
    }
  }

  async function fetchTerrariumGrid(projection, cols, rows) {
    const z = 14;
    const b = projection.bounds;

    const nw = latLonToTilePixel(b.maxLat, b.minLon, z);
    const se = latLonToTilePixel(b.minLat, b.maxLon, z);

    const minTx = Math.floor(nw.tx);
    const maxTx = Math.floor(se.tx);
    const minTy = Math.floor(nw.ty);
    const maxTy = Math.floor(se.ty);

    const tileCanvases = new Map();
    const promises = [];

    for (let ty = minTy; ty <= maxTy; ty++) {
      for (let tx = minTx; tx <= maxTx; tx++) {
        (function (xTile, yTile) {
          const key = xTile + '_' + yTile;
          const url = GW.CONFIG.TERRARIUM_TILE_URL
            .replace('{z}', z)
            .replace('{x}', xTile)
            .replace('{y}', yTile);
          promises.push(
            loadImageData(url).then(function (imgData) { tileCanvases.set(key, imgData); })
          );
        })(tx, ty);
      }
    }
    await Promise.all(promises);

    const grid = new Float32Array(cols * rows);
    for (let r = 0; r < rows; r++) {
      const lat = b.maxLat - (r / (rows - 1)) * (b.maxLat - b.minLat);
      for (let c = 0; c < cols; c++) {
        const lon = b.minLon + (c / (cols - 1)) * (b.maxLon - b.minLon);
        const tp = latLonToTilePixel(lat, lon, z);
        const tx = Math.floor(tp.tx);
        const ty = Math.floor(tp.ty);
        const px = Math.min(255, Math.max(0, Math.floor((tp.tx - tx) * 256)));
        const py = Math.min(255, Math.max(0, Math.floor((tp.ty - ty) * 256)));

        const img = tileCanvases.get(tx + '_' + ty);
        let elev = 0;
        if (img) {
          const idx = (py * 256 + px) * 4;
          const R = img.data[idx];
          const G = img.data[idx + 1];
          const B = img.data[idx + 2];
          elev = R * 256 + G + B / 256 - 32768;
          if (elev < -100 || elev > 4000) elev = 0;
        }
        grid[r * cols + c] = elev;
      }
    }

    return grid;
  }

  function latLonToTilePixel(lat, lon, zoom) {
    const n = Math.pow(2, zoom);
    const latRad = (lat * Math.PI) / 180;
    const tx = ((lon + 180) / 360) * n;
    const ty = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
    return { tx: tx, ty: ty };
  }

  function loadImageData(url) {
    return new Promise(function (resolve, reject) {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = function () {
        const canvas = document.createElement('canvas');
        canvas.width = 256;
        canvas.height = 256;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(img, 0, 0);
        resolve(ctx.getImageData(0, 0, 256, 256));
      };
      img.onerror = function () { reject(new Error('Error cargando DEM ' + url)); };
      img.src = url;
    });
  }

  GW.Sources = GW.Sources || {};
  GW.Sources.IgnRelieve = {
    ElevationSampler: ElevationSampler,
    fetchTerrainElevation: fetchTerrainElevation
  };
})(window.GeoWorld = window.GeoWorld || {});
