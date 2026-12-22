// Constructor de calles OSM adaptadas al relieve + carteles 3D con nombres de calles
(function (GW) {
  'use strict';

  function buildStreetsGroup(streets, elevationSampler) {
    const group = new THREE.Group();
    group.name = 'StreetsGroup';

    const labelsGroup = new THREE.Group();
    labelsGroup.name = 'StreetLabelsGroup';

    const roadMat = new THREE.MeshStandardMaterial({
      color: 0x3b424d,
      roughness: 0.92,
      metalness: 0.04,
      transparent: true,
      opacity: 0.42,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    });

    const pedMat = new THREE.MeshStandardMaterial({
      color: 0xb79f83,
      roughness: 0.95,
      transparent: true,
      opacity: 0.35,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    });

    const placedLabels = [];
    const streetMeshes = [];

    for (let i = 0; i < streets.length; i++) {
      const st = streets[i];
      const densePts = subdividePolyline(st.points, 8.0);
      const geo = buildRibbonGeometry(densePts, st.width, elevationSampler);
      if (geo) {
        const isPed = ['pedestrian', 'footway', 'path', 'steps', 'living_street'].indexOf(st.highway) !== -1;
        const mesh = new THREE.Mesh(geo, isPed ? pedMat : roadMat);
        mesh.receiveShadow = true;
        group.add(mesh);
        streetMeshes.push({ mesh: mesh, densePts: densePts, width: st.width });
      }

      if (st.name) {
        const mid = densePts[Math.floor(densePts.length / 2)];
        const tooClose = placedLabels.some(function (l) {
          return l.name === st.name && Math.hypot(l.x - mid.x, l.z - mid.z) < 95;
        });
        if (!tooClose) {
          const sprite = createStreetLabelSprite(st.name);
          sprite.position.set(mid.x, elevationSampler.getSceneY(mid.x, mid.z) + 3.2, mid.z);
          labelsGroup.add(sprite);
          placedLabels.push({ name: st.name, x: mid.x, z: mid.z, sprite: sprite });
        }
      }
    }

    group.add(labelsGroup);

    return {
      group: group,
      updateRelief: function (newSampler) {
        for (let i = 0; i < streetMeshes.length; i++) {
          const item = streetMeshes[i];
          const newGeo = buildRibbonGeometry(item.densePts, item.width, newSampler);
          if (newGeo) {
            item.mesh.geometry.dispose();
            item.mesh.geometry = newGeo;
          }
        }
        for (let i = 0; i < placedLabels.length; i++) {
          const l = placedLabels[i];
          l.sprite.position.y = newSampler.getSceneY(l.x, l.z) + 3.2;
        }
      }
    };
  }

  function subdividePolyline(points, maxSegLen) {
    const out = [points[0]];
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1];
      const b = points[i];
      const dist = Math.hypot(b.x - a.x, b.z - a.z);
      const steps = Math.max(1, Math.ceil(dist / maxSegLen));
      for (let s = 1; s <= steps; s++) {
        const t = s / steps;
        out.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
      }
    }
    return out;
  }

  function buildRibbonGeometry(points, width, elevationSampler) {
    if (points.length < 2) return null;
    const halfW = width * 0.5;
    const positions = [];
    const indices = [];

    for (let i = 0; i < points.length; i++) {
      const prev = points[Math.max(0, i - 1)];
      const next = points[Math.min(points.length - 1, i + 1)];
      let dx = next.x - prev.x;
      let dz = next.z - prev.z;
      const len = Math.hypot(dx, dz) || 1;
      dx /= len;
      dz /= len;

      const px = -dz * halfW;
      const pz = dx * halfW;

      const lx = points[i].x + px;
      const lz = points[i].z + pz;
      const rx = points[i].x - px;
      const rz = points[i].z - pz;

      const ly = elevationSampler.getSceneY(lx, lz) + 0.14;
      const ry = elevationSampler.getSceneY(rx, rz) + 0.14;

      positions.push(lx, ly, lz, rx, ry, rz);

      if (i > 0) {
        const base = (i - 1) * 2;
        indices.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  function createStreetLabelSprite(text) {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    ctx.font = 'bold 24px system-ui, sans-serif';
    const metrics = ctx.measureText(text);
    const w = Math.min(512, Math.max(140, Math.ceil(metrics.width + 36)));
    const h = 46;
    canvas.width = w;
    canvas.height = h;

    ctx.fillStyle = 'rgba(248, 250, 252, 0.94)';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#1d4ed8';
    ctx.lineWidth = 5;
    ctx.strokeRect(3, 3, w - 6, h - 6);

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, w / 2, h / 2 + 1, w - 20);

    const tex = new THREE.CanvasTexture(canvas);
    tex.encoding = THREE.sRGBEncoding;
    const mat = new THREE.SpriteMaterial({ map: tex, depthTest: true, transparent: true });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(w / 34, h / 34, 1);
    return sprite;
  }

  GW.Builders = GW.Builders || {};
  GW.Builders.Street = {
    buildStreetsGroup: buildStreetsGroup
  };
})(window.GeoWorld = window.GeoWorld || {});
