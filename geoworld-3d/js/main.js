// Motor principal GeoWorld España 3D (100% HTML/CSS/JS, sin Python ni servidor)
(function (GW) {
  'use strict';

  const state = {
    projection: null,
    elevationSampler: null,
    terrainCtrl: null,
    buildingsCtrl: null,
    streetsCtrl: null,
    vegetationCtrl: null,
    wallCatalog: [],
    buildingMap: new Map(),
    selectedBuilding: null,
    highlightMesh: null,
    cameraVisualGroup: new THREE.Group(),
    loadedPhotoTexture: null,
    loadedPhotoUrl: null,
    pickingCameraPos: false,
    walkMode: false,
    walkYaw: 0,
    walkPitch: -0.05,
    keys: new Set()
  };

  const dom = {
    viewport: document.getElementById('viewport'),
    presetSelect: document.getElementById('presetSelect'),
    latInput: document.getElementById('latInput'),
    lonInput: document.getElementById('lonInput'),
    radiusSelect: document.getElementById('radiusSelect'),
    loadBtn: document.getElementById('loadBtn'),
    modeOrbitBtn: document.getElementById('modeOrbitBtn'),
    modeWalkBtn: document.getElementById('modeWalkBtn'),

    statusCatastro: document.getElementById('statusCatastro'),
    statusRelieve: document.getElementById('statusRelieve'),
    statusOrtofoto: document.getElementById('statusOrtofoto'),
    statusOsm: document.getElementById('statusOsm'),
    useCorsRelay: document.getElementById('useCorsRelay'),

    layerTerrain: document.getElementById('layerTerrain'),
    layerBuildings: document.getElementById('layerBuildings'),
    layerPnoaRoofs: document.getElementById('layerPnoaRoofs'),
    layerStreets: document.getElementById('layerStreets'),
    layerTrees: document.getElementById('layerTrees'),
    layerWireframe: document.getElementById('layerWireframe'),

    reliefScale: document.getElementById('reliefScale'),
    reliefScaleVal: document.getElementById('reliefScaleVal'),
    sunHour: document.getElementById('sunHour'),
    sunHourVal: document.getElementById('sunHourVal'),

    statBuildings: document.getElementById('statBuildings'),
    statWalls: document.getElementById('statWalls'),
    statStreets: document.getElementById('statStreets'),
    statTrees: document.getElementById('statTrees'),

    buildingInfo: document.getElementById('buildingInfo'),
    photoFileInput: document.getElementById('photoFileInput'),
    useSamplePhotoBtn: document.getElementById('useSamplePhotoBtn'),
    useCatastroPhotoBtn: document.getElementById('useCatastroPhotoBtn'),
    facadePreview: document.getElementById('facadePreview'),
    facadePreviewEmpty: document.getElementById('facadePreviewEmpty'),

    camLat: document.getElementById('camLat'),
    camLon: document.getElementById('camLon'),
    pickCamOnMapBtn: document.getElementById('pickCamOnMapBtn'),
    aimAtSelectedBtn: document.getElementById('aimAtSelectedBtn'),
    compassSlider: document.getElementById('compassSlider'),
    compassVal: document.getElementById('compassVal'),
    fovSlider: document.getElementById('fovSlider'),
    fovVal: document.getElementById('fovVal'),
    matchWallBtn: document.getElementById('matchWallBtn'),
    clearRayBtn: document.getElementById('clearRayBtn'),
    matchResult: document.getElementById('matchResult'),

    hudCoords: document.getElementById('hudCoords'),
    hudHint: document.getElementById('hudHint'),
    loadingOverlay: document.getElementById('loadingOverlay'),
    loadingText: document.getElementById('loadingText')
  };

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x9ec5e8);
  scene.fog = new THREE.FogExp2(0x9ec5e8, 0.0011);

  const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.4, 3000);
  camera.position.set(120, 110, 140);

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  dom.viewport.appendChild(renderer.domElement);

  const controls = new THREE.OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.maxPolarAngle = Math.PI * 0.485;
  controls.minDistance = 8;
  controls.maxDistance = 900;

  const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x5c5346, 0.72);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xfff7e6, 1.45);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.near = 10;
  sunLight.shadow.camera.far = 900;
  const d = 280;
  sunLight.shadow.camera.left = -d;
  sunLight.shadow.camera.right = d;
  sunLight.shadow.camera.top = d;
  sunLight.shadow.camera.bottom = -d;
  sunLight.shadow.bias = -0.0005;
  scene.add(sunLight);

  const worldRoot = new THREE.Group();
  scene.add(worldRoot);
  scene.add(state.cameraVisualGroup);

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let pointerDownPos = { x: 0, y: 0 };

  function setPill(el, text, cls) {
    el.textContent = text;
    el.className = 'pill ' + cls;
  }

  function updateSunPosition(hour) {
    const h = Math.floor(hour);
    const m = Math.round((hour - h) * 60);
    dom.sunHourVal.textContent = String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
    const t = (hour - 6) / 14;
    const elev = Math.sin(Math.max(0.08, Math.min(0.92, t)) * Math.PI) * 1.15;
    const az = (t - 0.5) * Math.PI * 1.15;
    const dist = 360;
    sunLight.position.set(
      Math.sin(az) * Math.cos(elev) * dist,
      Math.sin(elev) * dist,
      Math.cos(az) * Math.cos(elev) * dist
    );
    const skyColor = new THREE.Color().setHSL(0.57, 0.52, 0.35 + Math.sin(t * Math.PI) * 0.38);
    scene.background = skyColor;
    scene.fog.color = skyColor;
  }

  function clearWorld() {
    while (worldRoot.children.length > 0) {
      const child = worldRoot.children[0];
      worldRoot.remove(child);
      child.traverse(function (obj) {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (let i = 0; i < mats.length; i++) mats[i].dispose();
        }
      });
    }
    clearCameraVisual();
    state.wallCatalog = [];
    state.buildingMap.clear();
    state.selectedBuilding = null;
    state.highlightMesh = null;
  }

  async function loadZone(lat, lon, radius) {
    dom.loadingOverlay.classList.remove('hidden');
    dom.loadingText.textContent = 'Consultando Catastro, Relieve DEM, IGN PNOA y OpenStreetMap...';

    setPill(dom.statusCatastro, 'Cargando...', 'pill-loading');
    setPill(dom.statusRelieve, 'Cargando...', 'pill-loading');
    setPill(dom.statusOrtofoto, 'Cargando...', 'pill-loading');
    setPill(dom.statusOsm, 'Cargando...', 'pill-loading');

    clearWorld();

    const projection = new GW.Geo.LocalProjection(lat, lon, radius);
    state.projection = projection;

    dom.camLat.value = (lat - 0.00025).toFixed(5);
    dom.camLon.value = lon.toFixed(5);

    const results = await Promise.allSettled([
      GW.Sources.IgnRelieve.fetchTerrainElevation(projection),
      GW.Sources.IgnOrtofoto.fetchIgnOrtofoto(projection),
      GW.Sources.Catastro.fetchCatastroBuildings(projection, { useCorsRelay: dom.useCorsRelay.checked }),
      GW.Sources.OsmCalles.fetchOsmStreets(projection)
    ]);

    const relieveRes = results[0];
    const ortoRes = results[1];
    const catastroRes = results[2];
    const osmRes = results[3];

    const elevationSampler = relieveRes.status === 'fulfilled'
      ? relieveRes.value
      : { getSceneY: function () { return 0; }, getRawElevation: function () { return 0; }, minElevation: 0, maxElevation: 0, exaggeration: 1, sourceName: 'Plano' };
    elevationSampler.exaggeration = parseFloat(dom.reliefScale.value);
    state.elevationSampler = elevationSampler;
    setPill(
      dom.statusRelieve,
      elevationSampler.sourceName + ' (' + Math.round(elevationSampler.minElevation) + '–' + Math.round(elevationSampler.maxElevation) + 'm)',
      relieveRes.status === 'fulfilled' ? 'pill-ok' : 'pill-warn'
    );

    const orto = ortoRes.status === 'fulfilled'
      ? ortoRes.value
      : { texture: null, imageData: null, sourceName: 'Error' };
    setPill(dom.statusOrtofoto, orto.sourceName, orto.imageData ? 'pill-ok' : 'pill-warn');

    const catData = catastroRes.status === 'fulfilled'
      ? catastroRes.value
      : { buildings: [], sourceName: 'Error', usedFallback: true };
    setPill(
      dom.statusCatastro,
      catData.sourceName + ' (' + catData.buildings.length + ')',
      catData.buildings.length > 0 ? 'pill-ok' : 'pill-err'
    );

    const streets = osmRes.status === 'fulfilled' ? osmRes.value : [];
    setPill(
      dom.statusOsm,
      osmRes.status === 'fulfilled' ? ('OSM (' + streets.length + ' vías)') : 'Error Overpass',
      osmRes.status === 'fulfilled' ? 'pill-ok' : 'pill-err'
    );

    dom.loadingText.textContent = 'Construyendo geometría 3D de terreno, edificios, calles y árboles...';

    state.terrainCtrl = GW.Builders.Terrain.buildTerrainMesh(projection, elevationSampler, orto.texture);
    state.terrainCtrl.mesh.visible = dom.layerTerrain.checked;
    state.terrainCtrl.setWireframe(dom.layerWireframe.checked);
    worldRoot.add(state.terrainCtrl.mesh);

    state.buildingsCtrl = GW.Builders.Building.buildBuildingsGroup(catData.buildings, projection, elevationSampler, orto.texture);
    state.buildingsCtrl.group.visible = dom.layerBuildings.checked;
    state.buildingsCtrl.setPnoaRoofs(dom.layerPnoaRoofs.checked);
    worldRoot.add(state.buildingsCtrl.group);

    state.wallCatalog = state.buildingsCtrl.wallCatalog;
    for (let i = 0; i < state.buildingsCtrl.buildingRecords.length; i++) {
      const rec = state.buildingsCtrl.buildingRecords[i];
      state.buildingMap.set(rec.building.id, rec);
    }

    state.streetsCtrl = GW.Builders.Street.buildStreetsGroup(streets, elevationSampler);
    state.streetsCtrl.group.visible = dom.layerStreets.checked;
    worldRoot.add(state.streetsCtrl.group);

    const trees = GW.Sources.IgnOrtofoto.detectVegetationFromOrtofoto(orto.imageData, projection, catData.buildings);
    state.vegetationCtrl = GW.Builders.Terrain.buildVegetationGroup(trees, elevationSampler);
    state.vegetationCtrl.group.visible = dom.layerTrees.checked;
    worldRoot.add(state.vegetationCtrl.group);

    dom.statBuildings.textContent = catData.buildings.length;
    dom.statWalls.textContent = state.wallCatalog.length;
    dom.statStreets.textContent = streets.length;
    dom.statTrees.textContent = trees.length;

    const centerY = elevationSampler.getSceneY(0, 0);
    controls.target.set(0, centerY + 8, 0);
    camera.position.set(radius * 0.55, centerY + radius * 0.55, radius * 0.65);
    controls.update();

    dom.loadingOverlay.classList.add('hidden');
  }

  function selectBuilding(buildingId) {
    if (state.highlightMesh) {
      worldRoot.remove(state.highlightMesh);
      state.highlightMesh.geometry.dispose();
      state.highlightMesh.material.dispose();
      state.highlightMesh = null;
    }

    const rec = state.buildingMap.get(buildingId);
    if (!rec) return;
    state.selectedBuilding = rec;
    const b = rec.building;

    const pts = b.outerRing.map(function (p) {
      return new THREE.Vector3(p.x, rec.roofY + 0.6 + rec.group.position.y, p.z);
    });
    pts.push(pts[0].clone());
    const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
    const lineMat = new THREE.LineBasicMaterial({ color: 0x38bdf8, linewidth: 2 });
    state.highlightMesh = new THREE.Line(lineGeo, lineMat);
    worldRoot.add(state.highlightMesh);

    dom.buildingInfo.innerHTML =
      '<div class="kv"><span>Edificio</span><strong>' + escapeHtml(b.name) + '</strong></div>' +
      '<div class="kv"><span>Fuente</span><strong>' + (b.source === 'catastro' ? 'Catastro INSPIRE' : 'OpenStreetMap') + '</strong></div>' +
      '<div class="kv"><span>Ref. Catastral</span><strong>' + (b.rc || 'No disponible') + '</strong></div>' +
      '<div class="kv"><span>Plantas / Altura</span><strong>' + b.floors + ' plantas (' + b.heightMeters.toFixed(1) + ' m)</strong></div>' +
      '<div class="kv"><span>Superficie planta</span><strong>' + b.areaM2 + ' m²</strong></div>' +
      '<div class="kv"><span>Fachadas / Patios</span><strong>' + rec.walls.length + ' paredes · ' + b.holes.length + ' patios</strong></div>' +
      '<div class="kv"><span>Coordenadas</span><strong>' + b.centroid.lat.toFixed(5) + ', ' + b.centroid.lon.toFixed(5) + '</strong></div>';

    dom.aimAtSelectedBtn.disabled = false;
    dom.useCatastroPhotoBtn.disabled = !b.fotoFachadaUrl;
  }

  function setFacadePhotoFromUrl(url) {
    state.loadedPhotoUrl = url;
    dom.facadePreview.src = url;
    dom.facadePreview.classList.add('visible');
    dom.facadePreviewEmpty.style.display = 'none';

    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin('anonymous');
    loader.load(
      url,
      function (tex) {
        tex.encoding = THREE.sRGBEncoding;
        tex.anisotropy = 8;
        state.loadedPhotoTexture = tex;
      },
      undefined,
      function () {
        dom.matchResult.innerHTML = '<span style="color:#fca5a5">No se pudo cargar la foto remota (CORS o RC sin foto en Catastro). Puedes cargar una foto local desde tu equipo.</span>';
      }
    );
  }

  function generateSampleFacadeDataUrl() {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#e2c7a4';
    ctx.fillRect(0, 0, 512, 512);
    ctx.fillStyle = '#b48a60';
    ctx.fillRect(0, 380, 512, 132);
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 3; col++) {
        const x = 44 + col * 150;
        const y = 38 + row * 110;
        ctx.fillStyle = '#47624f';
        ctx.fillRect(x - 10, y - 6, 108, 78);
        ctx.fillStyle = '#1f2e3d';
        ctx.fillRect(x, y, 88, 66);
        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = 3;
        ctx.strokeRect(x, y, 88, 66);
      }
    }
    ctx.fillStyle = '#3e2723';
    ctx.fillRect(200, 405, 112, 107);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText('FACHADA PROYECTADA (GPS+BRÚJULA)', 256, 396);
    return c.toDataURL('image/jpeg', 0.9);
  }

  function clearCameraVisual() {
    while (state.cameraVisualGroup.children.length > 0) {
      const ch = state.cameraVisualGroup.children[0];
      state.cameraVisualGroup.remove(ch);
      if (ch.geometry) ch.geometry.dispose();
      if (ch.material) ch.material.dispose();
    }
  }

  function drawCameraConeAndHit(match, azimuthDeg, fovDeg) {
    clearCameraVisual();
    if (!state.elevationSampler) return;

    const camY = state.elevationSampler.getSceneY(match.camXZ.x, match.camXZ.z) + 1.75;

    const camMarker = new THREE.Mesh(
      new THREE.SphereGeometry(1.1, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0x3b82f6 })
    );
    camMarker.position.set(match.camXZ.x, camY, match.camXZ.z);
    state.cameraVisualGroup.add(camMarker);

    const coneDist = match.matched ? Math.min(70, match.distanceMeters + 8) : 45;
    const radL = ((azimuthDeg - fovDeg * 0.5) * Math.PI) / 180;
    const radR = ((azimuthDeg + fovDeg * 0.5) * Math.PI) / 180;
    const radC = (azimuthDeg * Math.PI) / 180;

    const pCam = new THREE.Vector3(match.camXZ.x, camY, match.camXZ.z);
    const pLeft = new THREE.Vector3(match.camXZ.x + Math.sin(radL) * coneDist, camY, match.camXZ.z - Math.cos(radL) * coneDist);
    const pRight = new THREE.Vector3(match.camXZ.x + Math.sin(radR) * coneDist, camY, match.camXZ.z - Math.cos(radR) * coneDist);
    const pCenter = match.matched
      ? new THREE.Vector3(match.hitPoint.x, camY, match.hitPoint.z)
      : new THREE.Vector3(match.camXZ.x + Math.sin(radC) * coneDist, camY, match.camXZ.z - Math.cos(radC) * coneDist);

    const coneGeo = new THREE.BufferGeometry().setFromPoints([pCam, pLeft, pRight, pCam]);
    state.cameraVisualGroup.add(new THREE.Line(coneGeo, new THREE.LineBasicMaterial({ color: 0x60a5fa })));

    const rayGeo = new THREE.BufferGeometry().setFromPoints([pCam, pCenter]);
    state.cameraVisualGroup.add(new THREE.Line(rayGeo, new THREE.LineBasicMaterial({ color: match.matched ? 0x22c55e : 0xef4444 })));

    if (match.matched) {
      const hitDot = new THREE.Mesh(
        new THREE.SphereGeometry(0.9, 12, 12),
        new THREE.MeshBasicMaterial({ color: 0x22c55e })
      );
      hitDot.position.copy(pCenter);
      state.cameraVisualGroup.add(hitDot);
    }
  }

  function runWallMatchingAndProject() {
    if (!state.projection || state.wallCatalog.length === 0) return;
    const camLat = parseFloat(dom.camLat.value);
    const camLon = parseFloat(dom.camLon.value);
    const azimuthDeg = parseFloat(dom.compassSlider.value);
    const fovDeg = parseFloat(dom.fovSlider.value);
    if (!Number.isFinite(camLat) || !Number.isFinite(camLon)) return;

    const match = GW.Sources.FachadaMatcher.matchCameraToWall({
      camLat: camLat,
      camLon: camLon,
      azimuthDeg: azimuthDeg,
      fovDeg: fovDeg,
      projection: state.projection,
      wallCatalog: state.wallCatalog
    });

    drawCameraConeAndHit(match, azimuthDeg, fovDeg);

    if (!match.matched) {
      dom.matchResult.innerHTML = '<span style="color:#fca5a5">' + match.reason + '</span>';
      return;
    }

    const w = match.wall;
    selectBuilding(w.buildingId);

    let appliedMsg = 'Carga una foto para texturizar esta pared.';
    if (state.loadedPhotoTexture) {
      w.mesh.material = new THREE.MeshStandardMaterial({
        map: state.loadedPhotoTexture,
        roughness: 0.78,
        metalness: 0.04
      });
      w.hasProjectedPhoto = true;
      appliedMsg = 'Foto proyectada sobre la pared detectada.';
    }

    dom.matchResult.innerHTML =
      '<div class="kv"><span>Pared detectada</span><strong>#' + (w.wallIndex + 1) + ' (' + escapeHtml(w.building.name) + ')</strong></div>' +
      '<div class="kv"><span>Orientación pared</span><strong>' + GW.Geo.formatCardinal(match.wallAzimuthDeg) + '</strong></div>' +
      '<div class="kv"><span>Distancia cámara</span><strong>' + match.distanceMeters.toFixed(1) + ' m</strong></div>' +
      '<div class="kv"><span>Ángulo incidencia</span><strong>' + match.incidenceAngleDeg.toFixed(1) + '°</strong></div>' +
      '<div class="kv"><span>Dimensiones pared</span><strong>' + w.length.toFixed(1) + 'm × ' + w.height.toFixed(1) + 'm</strong></div>' +
      '<div class="kv"><span>Confianza</span><strong>' + match.confidence + '%</strong></div>' +
      '<div style="margin-top:6px;color:#86efac;font-weight:600">' + appliedMsg + '</div>';
  }

  function setWalkMode(enabled) {
    state.walkMode = enabled;
    dom.modeWalkBtn.classList.toggle('active', enabled);
    dom.modeOrbitBtn.classList.toggle('active', !enabled);
    controls.enabled = !enabled;

    if (enabled) {
      const y = state.elevationSampler ? state.elevationSampler.getSceneY(controls.target.x, controls.target.z) : 0;
      camera.position.set(controls.target.x, y + 1.75, controls.target.z + 12);
      state.walkYaw = 0;
      state.walkPitch = 0;
      dom.hudHint.textContent = 'Modo A Pie: WASD moverse · Shift correr · Arrastrar ratón mirar · Q/E subir-bajar (dron)';
    } else {
      dom.hudHint.textContent = 'Clic izq: rotar / seleccionar edificio · Rueda: zoom · Clic der: desplazar';
    }
  }

  let isDraggingLook = false;
  let lastMouse = { x: 0, y: 0 };

  renderer.domElement.addEventListener('pointerdown', function (e) {
    pointerDownPos = { x: e.clientX, y: e.clientY };
    if (state.walkMode && e.button === 0) {
      isDraggingLook = true;
      lastMouse = { x: e.clientX, y: e.clientY };
    }
  });

  window.addEventListener('pointermove', function (e) {
    if (state.walkMode && isDraggingLook) {
      const dx = e.clientX - lastMouse.x;
      const dy = e.clientY - lastMouse.y;
      lastMouse = { x: e.clientX, y: e.clientY };
      state.walkYaw -= dx * 0.004;
      state.walkPitch = Math.max(-1.2, Math.min(1.2, state.walkPitch - dy * 0.004));
      return;
    }

    if (!state.projection || !state.terrainCtrl) return;
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObject(state.terrainCtrl.mesh, false);
    if (hits.length > 0) {
      const p = hits[0].point;
      const ll = state.projection.xzToLatLon(p.x, p.z);
      const elev = state.elevationSampler.getRawElevation(p.x, p.z);
      dom.hudCoords.textContent = 'Lat: ' + ll.lat.toFixed(5) + ' | Lon: ' + ll.lon.toFixed(5) + ' | Altitud terreno: ' + elev.toFixed(1) + ' m';
    }
  });

  window.addEventListener('pointerup', function (e) {
    isDraggingLook = false;
    if (state.walkMode) return;

    const moved = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
    if (moved > 5 || e.button !== 0) return;

    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);

    if (state.pickingCameraPos && state.terrainCtrl) {
      const tHits = raycaster.intersectObject(state.terrainCtrl.mesh, false);
      if (tHits.length > 0) {
        const p = tHits[0].point;
        const ll = state.projection.xzToLatLon(p.x, p.z);
        dom.camLat.value = ll.lat.toFixed(5);
        dom.camLon.value = ll.lon.toFixed(5);
        state.pickingCameraPos = false;
        dom.pickCamOnMapBtn.textContent = 'Colocar cámara en mapa';
        runWallMatchingAndProject();
      }
      return;
    }

    if (state.buildingsCtrl) {
      const hits = raycaster.intersectObjects(state.buildingsCtrl.group.children, true);
      if (hits.length > 0) {
        const bId = hits[0].object.userData && hits[0].object.userData.buildingId;
        if (bId) selectBuilding(bId);
      }
    }
  });

  window.addEventListener('keydown', function (e) { state.keys.add(e.code); });
  window.addEventListener('keyup', function (e) { state.keys.delete(e.code); });

  dom.presetSelect.addEventListener('change', function () {
    const parts = dom.presetSelect.value.split(',');
    dom.latInput.value = parts[0];
    dom.lonInput.value = parts[1];
    dom.radiusSelect.value = parts[2];
    loadZone(parseFloat(parts[0]), parseFloat(parts[1]), parseFloat(parts[2]));
  });

  dom.loadBtn.addEventListener('click', function () {
    const lat = parseFloat(dom.latInput.value);
    const lon = parseFloat(dom.lonInput.value);
    const r = parseFloat(dom.radiusSelect.value);
    if (Number.isFinite(lat) && Number.isFinite(lon)) loadZone(lat, lon, r);
  });

  dom.modeOrbitBtn.addEventListener('click', function () { setWalkMode(false); });
  dom.modeWalkBtn.addEventListener('click', function () { setWalkMode(true); });

  document.getElementById('toggleLeftBtn').addEventListener('click', function (e) {
    const p = document.getElementById('leftPanel');
    p.classList.toggle('collapsed');
    e.target.textContent = p.classList.contains('collapsed') ? '+' : '−';
  });

  document.getElementById('toggleRightBtn').addEventListener('click', function (e) {
    const p = document.getElementById('rightPanel');
    p.classList.toggle('collapsed');
    e.target.textContent = p.classList.contains('collapsed') ? '+' : '−';
  });

  dom.layerTerrain.addEventListener('change', function () {
    if (state.terrainCtrl) state.terrainCtrl.mesh.visible = dom.layerTerrain.checked;
  });
  dom.layerBuildings.addEventListener('change', function () {
    if (state.buildingsCtrl) state.buildingsCtrl.group.visible = dom.layerBuildings.checked;
  });
  dom.layerPnoaRoofs.addEventListener('change', function () {
    if (state.buildingsCtrl) state.buildingsCtrl.setPnoaRoofs(dom.layerPnoaRoofs.checked);
  });
  dom.layerStreets.addEventListener('change', function () {
    if (state.streetsCtrl) state.streetsCtrl.group.visible = dom.layerStreets.checked;
  });
  dom.layerTrees.addEventListener('change', function () {
    if (state.vegetationCtrl) state.vegetationCtrl.group.visible = dom.layerTrees.checked;
  });
  dom.layerWireframe.addEventListener('change', function () {
    if (state.terrainCtrl) state.terrainCtrl.setWireframe(dom.layerWireframe.checked);
  });

  dom.reliefScale.addEventListener('input', function () {
    const val = parseFloat(dom.reliefScale.value);
    dom.reliefScaleVal.textContent = val.toFixed(1) + 'x';
    if (!state.elevationSampler) return;
    state.elevationSampler.exaggeration = val;
    if (state.terrainCtrl) state.terrainCtrl.updateRelief(state.elevationSampler);
    if (state.buildingsCtrl) state.buildingsCtrl.updateRelief(state.elevationSampler);
    if (state.streetsCtrl) state.streetsCtrl.updateRelief(state.elevationSampler);
    if (state.vegetationCtrl) state.vegetationCtrl.updateRelief(state.elevationSampler);
  });

  dom.sunHour.addEventListener('input', function () { updateSunPosition(parseFloat(dom.sunHour.value)); });

  dom.compassSlider.addEventListener('input', function () {
    dom.compassVal.textContent = GW.Geo.formatCardinal(parseFloat(dom.compassSlider.value));
  });
  dom.fovSlider.addEventListener('input', function () {
    dom.fovVal.textContent = dom.fovSlider.value + '°';
  });

  dom.photoFileInput.addEventListener('change', async function (e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    setFacadePhotoFromUrl(URL.createObjectURL(file));

    const exif = await GW.Sources.FachadaMatcher.extractExifGpsAndCompass(file);
    if (exif) {
      if (exif.lat !== null && exif.lon !== null) {
        dom.camLat.value = exif.lat.toFixed(5);
        dom.camLon.value = exif.lon.toFixed(5);
      }
      if (exif.compass !== null) {
        dom.compassSlider.value = Math.round(exif.compass);
        dom.compassVal.textContent = GW.Geo.formatCardinal(exif.compass);
      }
      dom.matchResult.innerHTML = '<span style="color:#93c5fd">EXIF detectado automáticamente (GPS/Brújula cargados). Pulsa "Calcular y Proyectar Pared".</span>';
    }
  });

  dom.useSamplePhotoBtn.addEventListener('click', function () {
    setFacadePhotoFromUrl(generateSampleFacadeDataUrl());
  });

  dom.useCatastroPhotoBtn.addEventListener('click', function () {
    const b = state.selectedBuilding && state.selectedBuilding.building;
    if (b && b.fotoFachadaUrl) setFacadePhotoFromUrl(b.fotoFachadaUrl);
  });

  dom.pickCamOnMapBtn.addEventListener('click', function () {
    state.pickingCameraPos = !state.pickingCameraPos;
    dom.pickCamOnMapBtn.textContent = state.pickingCameraPos ? 'Haz clic en la calle...' : 'Colocar cámara en mapa';
  });

  dom.aimAtSelectedBtn.addEventListener('click', function () {
    if (!state.selectedBuilding || !state.projection) return;
    const b = state.selectedBuilding.building;
    const camXZ = state.projection.latLonToXZ(parseFloat(dom.camLat.value), parseFloat(dom.camLon.value));
    const az = GW.Geo.dirXZToAzimuth(b.centroid.x - camXZ.x, b.centroid.z - camXZ.z);
    dom.compassSlider.value = Math.round(az);
    dom.compassVal.textContent = GW.Geo.formatCardinal(az);
    runWallMatchingAndProject();
  });

  dom.matchWallBtn.addEventListener('click', runWallMatchingAndProject);
  dom.clearRayBtn.addEventListener('click', clearCameraVisual);

  window.addEventListener('resize', function () {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  function escapeHtml(s) {
    const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
    return String(s).replace(/[&<>"']/g, function (c) { return map[c]; });
  }

  const clock = new THREE.Clock();
  let extraDroneHeight = 0;

  function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(0.05, clock.getDelta());

    if (state.walkMode) {
      const speed = (state.keys.has('ShiftLeft') || state.keys.has('ShiftRight')) ? 28 : 11;
      const forwardX = -Math.sin(state.walkYaw);
      const forwardZ = -Math.cos(state.walkYaw);
      const rightX = Math.cos(state.walkYaw);
      const rightZ = -Math.sin(state.walkYaw);

      let mx = 0, mz = 0;
      if (state.keys.has('KeyW') || state.keys.has('ArrowUp')) { mx += forwardX; mz += forwardZ; }
      if (state.keys.has('KeyS') || state.keys.has('ArrowDown')) { mx -= forwardX; mz -= forwardZ; }
      if (state.keys.has('KeyD') || state.keys.has('ArrowRight')) { mx += rightX; mz += rightZ; }
      if (state.keys.has('KeyA') || state.keys.has('ArrowLeft')) { mx -= rightX; mz -= rightZ; }
      if (state.keys.has('KeyE')) extraDroneHeight += 14 * dt;
      if (state.keys.has('KeyQ')) extraDroneHeight = Math.max(0, extraDroneHeight - 14 * dt);

      const len = Math.hypot(mx, mz);
      if (len > 0) {
        camera.position.x += (mx / len) * speed * dt;
        camera.position.z += (mz / len) * speed * dt;
      }

      if (state.elevationSampler) {
        const groundY = state.elevationSampler.getSceneY(camera.position.x, camera.position.z);
        camera.position.y = groundY + 1.75 + extraDroneHeight;
      }

      camera.rotation.order = 'YXZ';
      camera.rotation.y = state.walkYaw;
      camera.rotation.x = state.walkPitch;
    } else {
      controls.update();
    }

    renderer.render(scene, camera);
  }

  updateSunPosition(parseFloat(dom.sunHour.value));
  animate();
  loadZone(parseFloat(dom.latInput.value), parseFloat(dom.lonInput.value), parseFloat(dom.radiusSelect.value));
})(window.GeoWorld = window.GeoWorld || {});
