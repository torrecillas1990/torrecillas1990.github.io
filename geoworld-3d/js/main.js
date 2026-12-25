// Motor principal GeoWorld España 3D (100% HTML/CSS/JS — Con Modo Videojuego 1ª Persona)
(function (GW) {
  'use strict';

  const state = {
    projection: null,
    elevationSampler: null,
    terrainCtrl: null,
    buildingsCtrl: null,
    streetsCtrl: null,
    vegetationCtrl: null,
    trafficCtrl: null,
    trafficNetworkDirty: false,
    playerGridsDirty: true,
    fpsGridDirty: true,
    vehicleGridDirty: true,
    currentZoneLabel: 'Núcleo urbano',
    gpsGraphDirty: true,
    buildingsData: [],
    streetsData: [],
    wallCatalog: [],
    wallMap: new Map(),
    buildingMap: new Map(),
    appliedSavedWallMap: new Map(),
    selectedBuilding: null,
    activeEditWall: null,
    currentUv: GW.UvEditor.createDefaultUv(),
    currentQuad: GW.Perspective.createDefaultQuad(),
    previewMode: 'perspective',
    highlightMesh: null,
    cameraVisualGroup: new THREE.Group(),
    loadedOriginalImage: null,
    loadedPhotoUrl: null,
    pickingCameraPos: false,
    pickingGpsDest: false,
    walkMode: false,
    driveMode: false,
    fpsPanelsOpen: false,
    startMenuOpen: true,
    worldLoadedOnce: false,
    recenteringWorld: false,
    orbitKeys: new Set(),
    sunDirUnit: new THREE.Vector3(0.4, 0.75, 0.5).normalize(),
    lightDirUnit: new THREE.Vector3(0.4, 0.75, 0.5).normalize(),
    lastHorizonColor: new THREE.Color(0xc7e2f8),
    syncSystemTime: true,
    weatherMode: 'live',
    currentWeather: GW.Sources.LiveWeather.createPresetWeather('clear'),
    lastWeatherCoords: { lat: null, lon: null },
    lastWeatherFetchAt: 0,
    baseSunIntensity: 1.4,
    baseHemiIntensity: 0.7
  };

  const dom = {
    viewport: document.getElementById('viewport'),
    openStartMenuBtn: document.getElementById('openStartMenuBtn'),
    startMenuOverlay: document.getElementById('startMenuOverlay'),
    startClockPill: document.getElementById('startClockPill'),
    startMenuCancelBtn: document.getElementById('startMenuCancelBtn'),
    startSearchWrap: document.getElementById('startSearchWrap'),
    startSearchInput: document.getElementById('startSearchInput'),
    startSearchBtn: document.getElementById('startSearchBtn'),
    startSearchDropdown: document.getElementById('startSearchDropdown'),
    startGeoBtn: document.getElementById('startGeoBtn'),
    startCatTabs: document.getElementById('startCatTabs'),
    startPresetsGrid: document.getElementById('startPresetsGrid'),
    startSelectedLabel: document.getElementById('startSelectedLabel'),
    startLatInput: document.getElementById('startLatInput'),
    startLonInput: document.getElementById('startLonInput'),
    startModeGrid: document.getElementById('startModeGrid'),
    startSyncTime: document.getElementById('startSyncTime'),
    startSunHour: document.getElementById('startSunHour'),
    startSunHourVal: document.getElementById('startSunHourVal'),
    startWeatherMode: document.getElementById('startWeatherMode'),
    startQuality: document.getElementById('startQuality'),
    startAutoStream: document.getElementById('startAutoStream'),
    startLod1: document.getElementById('startLod1'),
    startPersistentCache: document.getElementById('startPersistentCache'),
    startTrafficDensity: document.getElementById('startTrafficDensity'),
    startTrafficDensityVal: document.getElementById('startTrafficDensityVal'),
    startAudioEnabled: document.getElementById('startAudioEnabled'),
    startAudioVolume: document.getElementById('startAudioVolume'),
    startAudioVolumeVal: document.getElementById('startAudioVolumeVal'),
    startLaunchSummary: document.getElementById('startLaunchSummary'),
    startLaunchBtn: document.getElementById('startLaunchBtn'),
    placeSearchWrap: document.getElementById('placeSearchWrap'),
    placeSearchInput: document.getElementById('placeSearchInput'),
    placeSearchBtn: document.getElementById('placeSearchBtn'),
    placeSearchDropdown: document.getElementById('placeSearchDropdown'),
    presetSelect: document.getElementById('presetSelect'),
    latInput: document.getElementById('latInput'),
    lonInput: document.getElementById('lonInput'),
    loadBtn: document.getElementById('loadBtn'),
    modeOrbitBtn: document.getElementById('modeOrbitBtn'),
    modeWalkBtn: document.getElementById('modeWalkBtn'),
    modeDriveBtn: document.getElementById('modeDriveBtn'),
    modePhotoBtn: document.getElementById('modePhotoBtn'),
    audioToggleBtn: document.getElementById('audioToggleBtn'),

    statusCatastro: document.getElementById('statusCatastro'),
    statusRelieve: document.getElementById('statusRelieve'),
    statusOrtofoto: document.getElementById('statusOrtofoto'),
    statusOsm: document.getElementById('statusOsm'),
    statusHydrology: document.getElementById('statusHydrology'),
    statusWeather: document.getElementById('statusWeather'),
    useCorsRelay: document.getElementById('useCorsRelay'),
    useOvertureBuildings: document.getElementById('useOvertureBuildings'),
    autoStreamSectors: document.getElementById('autoStreamSectors'),
    statusStreaming: document.getElementById('statusStreaming'),
    statusGpuPerf: document.getElementById('statusGpuPerf'),
    statusGpuMemory: document.getElementById('statusGpuMemory'),
    perfProfileSelect: document.getElementById('perfProfileSelect'),
    adaptiveDprToggle: document.getElementById('adaptiveDprToggle'),
    purgeMemoryBtn: document.getElementById('purgeMemoryBtn'),
    usePersistentCache: document.getElementById('usePersistentCache'),
    statusIdbCache: document.getElementById('statusIdbCache'),
    clearIdbCacheBtn: document.getElementById('clearIdbCacheBtn'),
    prefetchOffline3x3Btn: document.getElementById('prefetchOffline3x3Btn'),
    offlinePrefetchWrap: document.getElementById('offlinePrefetchWrap'),
    offlinePrefetchFill: document.getElementById('offlinePrefetchFill'),
    offlinePrefetchText: document.getElementById('offlinePrefetchText'),
    touchControlsToggle: document.getElementById('touchControlsToggle'),
    touchControlsOverlay: document.getElementById('touchControlsOverlay'),
    touchLookZone: document.getElementById('touchLookZone'),
    touchJoyBase: document.getElementById('touchJoyBase'),
    touchJoyKnob: document.getElementById('touchJoyKnob'),
    touchWalkPad: document.getElementById('touchWalkPad'),
    touchDrivePad: document.getElementById('touchDrivePad'),
    touchJumpBtn: document.getElementById('touchJumpBtn'),
    touchSprintBtn: document.getElementById('touchSprintBtn'),
    touchDroneBtn: document.getElementById('touchDroneBtn'),
    touchEnterCarBtn: document.getElementById('touchEnterCarBtn'),
    touchCamBtn: document.getElementById('touchCamBtn'),
    touchLightsBtn: document.getElementById('touchLightsBtn'),
    touchHornBtn: document.getElementById('touchHornBtn'),
    touchExitCarBtn: document.getElementById('touchExitCarBtn'),
    touchDriftBtn: document.getElementById('touchDriftBtn'),
    touchTurboBtn: document.getElementById('touchTurboBtn'),
    touchBrakeBtn: document.getElementById('touchBrakeBtn'),
    touchGasBtn: document.getElementById('touchGasBtn'),
    smartViewOpt: document.getElementById('smartViewOpt'),
    lod1Enabled: document.getElementById('lod1Enabled'),
    viewDistanceSlider: document.getElementById('viewDistanceSlider'),
    viewDistanceVal: document.getElementById('viewDistanceVal'),
    statusViewOpt: document.getElementById('statusViewOpt'),

    layerTerrain: document.getElementById('layerTerrain'),
    layerWater: document.getElementById('layerWater'),
    layerBridges: document.getElementById('layerBridges'),
    layerBoats: document.getElementById('layerBoats'),
    layerBuildings: document.getElementById('layerBuildings'),
    layer3dRoofs: document.getElementById('layer3dRoofs'),
    layerPnoaRoofs: document.getElementById('layerPnoaRoofs'),
    layerStreets: document.getElementById('layerStreets'),
    layerTrees: document.getElementById('layerTrees'),
    layerFurniture: document.getElementById('layerFurniture'),
    layerTraffic: document.getElementById('layerTraffic'),
    layerPedestrians: document.getElementById('layerPedestrians'),
    layerGpsRoute: document.getElementById('layerGpsRoute'),
    layerWireframe: document.getElementById('layerWireframe'),
    openGpsMapBtn: document.getElementById('openGpsMapBtn'),
    pickGpsDestBtn: document.getElementById('pickGpsDestBtn'),
    sidebarGpsStatus: document.getElementById('sidebarGpsStatus'),
    clearGpsBtn: document.getElementById('clearGpsBtn'),

    reliefScale: document.getElementById('reliefScale'),
    reliefScaleVal: document.getElementById('reliefScaleVal'),
    syncSystemTime: document.getElementById('syncSystemTime'),
    sunHour: document.getElementById('sunHour'),
    sunHourVal: document.getElementById('sunHourVal'),
    weatherModeSelect: document.getElementById('weatherModeSelect'),
    weatherLiveCard: document.getElementById('weatherLiveCard'),
    audioEnabled: document.getElementById('audioEnabled'),
    audioVolume: document.getElementById('audioVolume'),
    audioVolumeVal: document.getElementById('audioVolumeVal'),
    graphicsQualitySelect: document.getElementById('graphicsQualitySelect'),
    trafficDensity: document.getElementById('trafficDensity'),
    trafficDensityVal: document.getElementById('trafficDensityVal'),

    statBuildings: document.getElementById('statBuildings'),
    statWalls: document.getElementById('statWalls'),
    statStreets: document.getElementById('statStreets'),
    statTrees: document.getElementById('statTrees'),
    statVehicles: document.getElementById('statVehicles'),
    statPedestrians: document.getElementById('statPedestrians'),
    statBoats: document.getElementById('statBoats'),
    statSectors: document.getElementById('statSectors'),
    statUnloaded: document.getElementById('statUnloaded'),

    buildingInfo: document.getElementById('buildingInfo'),
    photoFileInput: document.getElementById('photoFileInput'),
    useSamplePhotoBtn: document.getElementById('useSamplePhotoBtn'),
    useCatastroPhotoBtn: document.getElementById('useCatastroPhotoBtn'),
    usePanoramaxPhotoBtn: document.getElementById('usePanoramaxPhotoBtn'),
    panoramaxThumbsRow: document.getElementById('panoramaxThumbsRow'),
    batchPanoramaxBtn: document.getElementById('batchPanoramaxBtn'),

    previewModePerspBtn: document.getElementById('previewModePerspBtn'),
    previewModeUvBtn: document.getElementById('previewModeUvBtn'),
    openPerspModalBtn: document.getElementById('openPerspModalBtn'),
    facadePreviewBox: document.getElementById('facadePreviewBox'),
    facadeCropCanvas: document.getElementById('facadeCropCanvas'),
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

    perspStatusPill: document.getElementById('perspStatusPill'),
    keystoneV: document.getElementById('keystoneV'),
    keystoneVVal: document.getElementById('keystoneVVal'),
    keystoneH: document.getElementById('keystoneH'),
    keystoneHVal: document.getElementById('keystoneHVal'),
    perspEnlargeBtn: document.getElementById('perspEnlargeBtn'),
    perspResetBtn: document.getElementById('perspResetBtn'),
    perspSaveBtn: document.getElementById('perspSaveBtn'),

    perspectiveModal: document.getElementById('perspectiveModal'),
    closePerspModalBtn: document.getElementById('closePerspModalBtn'),
    perspModalSrcCanvas: document.getElementById('perspModalSrcCanvas'),
    perspModalDstCanvas: document.getElementById('perspModalDstCanvas'),
    modalPerspResetBtn: document.getElementById('modalPerspResetBtn'),
    modalPerspApplyBtn: document.getElementById('modalPerspApplyBtn'),

    uvTargetPill: document.getElementById('uvTargetPill'),
    uvCropLeft: document.getElementById('uvCropLeft'),
    uvCropLeftVal: document.getElementById('uvCropLeftVal'),
    uvCropRight: document.getElementById('uvCropRight'),
    uvCropRightVal: document.getElementById('uvCropRightVal'),
    uvCropTop: document.getElementById('uvCropTop'),
    uvCropTopVal: document.getElementById('uvCropTopVal'),
    uvCropBottom: document.getElementById('uvCropBottom'),
    uvCropBottomVal: document.getElementById('uvCropBottomVal'),
    uvScaleX: document.getElementById('uvScaleX'),
    uvScaleXVal: document.getElementById('uvScaleXVal'),
    uvScaleY: document.getElementById('uvScaleY'),
    uvScaleYVal: document.getElementById('uvScaleYVal'),
    uvOffsetX: document.getElementById('uvOffsetX'),
    uvOffsetXVal: document.getElementById('uvOffsetXVal'),
    uvOffsetY: document.getElementById('uvOffsetY'),
    uvOffsetYVal: document.getElementById('uvOffsetYVal'),
    uvFlipX: document.getElementById('uvFlipX'),
    uvAutoFitBtn: document.getElementById('uvAutoFitBtn'),
    uvResetBtn: document.getElementById('uvResetBtn'),
    uvSaveBtn: document.getElementById('uvSaveBtn'),

    storageStatsPill: document.getElementById('storageStatsPill'),
    autoSaveFacades: document.getElementById('autoSaveFacades'),
    savedFacadesList: document.getElementById('savedFacadesList'),
    exportFacadesBtn: document.getElementById('exportFacadesBtn'),
    importFacadesBtn: document.getElementById('importFacadesBtn'),
    clearFacadesBtn: document.getElementById('clearFacadesBtn'),
    importJsonInput: document.getElementById('importJsonInput'),

    // Elementos HUD Videojuego 1ª Persona
    fpsHudRoot: document.getElementById('fpsHud'),
    fpsCompassCanvas: document.getElementById('fpsCompassCanvas'),
    fpsBearingDeg: document.getElementById('fpsBearingDeg'),
    fpsStreetBanner: document.getElementById('fpsStreetBanner'),
    fpsCounterBadge: document.getElementById('fpsCounterBadge'),
    fpsAudioBtn: document.getElementById('fpsAudioBtn'),
    fpsPhotoBtn: document.getElementById('fpsPhotoBtn'),
    photoModeOverlay: document.getElementById('photoModeOverlay'),
    photoVignetteLayer: document.getElementById('photoVignetteLayer'),
    photoGridLayer: document.getElementById('photoGridLayer'),
    photoFlashLayer: document.getElementById('photoFlashLayer'),
    photoFovSlider: document.getElementById('photoFovSlider'),
    photoFovVal: document.getElementById('photoFovVal'),
    photoRollSlider: document.getElementById('photoRollSlider'),
    photoRollVal: document.getElementById('photoRollVal'),
    photoExposureSlider: document.getElementById('photoExposureSlider'),
    photoExposureVal: document.getElementById('photoExposureVal'),
    photoSunSlider: document.getElementById('photoSunSlider'),
    photoSunVal: document.getElementById('photoSunVal'),
    photoFilterSelect: document.getElementById('photoFilterSelect'),
    photoFreezeToggle: document.getElementById('photoFreezeToggle'),
    photoVignetteToggle: document.getElementById('photoVignetteToggle'),
    photoGridToggle: document.getElementById('photoGridToggle'),
    photoHideUiBtn: document.getElementById('photoHideUiBtn'),
    photoCaptureBtn: document.getElementById('photoCaptureBtn'),
    photoExitBtn: document.getElementById('photoExitBtn'),
    fpsGpsMapBtn: document.getElementById('fpsGpsMapBtn'),
    fpsGarageBtn: document.getElementById('fpsGarageBtn'),
    fpsGarageMenu: document.getElementById('fpsGarageMenu'),
    closeGarageBtn: document.getElementById('closeGarageBtn'),
    fpsGarageCats: document.getElementById('fpsGarageCats'),
    fpsGarageGrid: document.getElementById('fpsGarageGrid'),
    fpsGarageColors: document.getElementById('fpsGarageColors'),
    fpsToggleVehicleBtn: document.getElementById('fpsToggleVehicleBtn'),
    fpsTogglePanelsBtn: document.getElementById('fpsTogglePanelsBtn'),
    fpsExitBtn: document.getElementById('fpsExitBtn'),
    fpsCrosshair: document.getElementById('fpsCrosshair'),
    fpsLookAtTag: document.getElementById('fpsLookAtTag'),
    fpsVehiclePrompt: document.getElementById('fpsVehiclePrompt'),
    fpsToast: document.getElementById('fpsToast'),
    fpsStreamBadge: document.getElementById('fpsStreamBadge'),
    fpsGpsNavBox: document.getElementById('fpsGpsNavBox'),
    fpsGpsArrow: document.getElementById('fpsGpsArrow'),
    fpsGpsTurnDist: document.getElementById('fpsGpsTurnDist'),
    fpsGpsMeta: document.getElementById('fpsGpsMeta'),
    fpsGpsTurnText: document.getElementById('fpsGpsTurnText'),
    gpsMapModal: document.getElementById('gpsMapModal'),
    closeGpsModalBtn: document.getElementById('closeGpsModalBtn'),
    gpsMapCanvas: document.getElementById('gpsMapCanvas'),
    gpsSearchInput: document.getElementById('gpsSearchInput'),
    gpsSearchResults: document.getElementById('gpsSearchResults'),
    gpsModalRouteCard: document.getElementById('gpsModalRouteCard'),
    gpsModalClearBtn: document.getElementById('gpsModalClearBtn'),
    gpsModalStartDriveBtn: document.getElementById('gpsModalStartDriveBtn'),
    gpsModalResumeBtn: document.getElementById('gpsModalResumeBtn'),
    fpsBoundaryBanner: document.getElementById('fpsBoundaryBanner'),
    fpsLockPrompt: document.getElementById('fpsLockPrompt'),
    fpsLockPromptTitle: document.getElementById('fpsLockPromptTitle'),
    fpsLockPromptSub: document.getElementById('fpsLockPromptSub'),
    fpsMinimapCanvas: document.getElementById('fpsMinimapCanvas'),
    fpsSpeedVal: document.getElementById('fpsSpeedVal'),
    fpsPostureVal: document.getElementById('fpsPostureVal'),
    fpsElevVal: document.getElementById('fpsElevVal'),
    fpsSurfacePill: document.getElementById('fpsSurfacePill'),
    fpsDriveRow: document.getElementById('fpsDriveRow'),
    fpsGearBadge: document.getElementById('fpsGearBadge'),
    fpsRpmFill: document.getElementById('fpsRpmFill'),
    fpsLightsBadge: document.getElementById('fpsLightsBadge'),
    fpsCamBadge: document.getElementById('fpsCamBadge'),
    fpsStaminaLabel: document.getElementById('fpsStaminaLabel'),
    fpsStaminaFill: document.getElementById('fpsStaminaFill'),
    fpsKeysLegendWalk: document.getElementById('fpsKeysLegendWalk'),
    fpsKeysLegendDrive: document.getElementById('fpsKeysLegendDrive'),

    hudCoords: document.getElementById('hudCoords'),
    hudClockWeather: document.getElementById('hudClockWeather'),
    hudHint: document.getElementById('hudHint'),
    loadingOverlay: document.getElementById('loadingOverlay'),
    loadingText: document.getElementById('loadingText'),
    loadingProgressFill: document.getElementById('loadingProgressFill'),
    loadPillDem: document.getElementById('loadPillDem'),
    loadPillOrto: document.getElementById('loadPillOrto'),
    loadPillOsm: document.getElementById('loadPillOsm'),
    loadPillCat: document.getElementById('loadPillCat')
  };

  // Escena Three.js + Cúpula Celeste Atmosférica
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x9ec5e8);
  scene.fog = new THREE.FogExp2(0xc7e2f8, 0.0014);

  const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.4, 3000);
  camera.position.set(120, 110, 140);

  function createSafeWebGLRenderer() {
    const attempts = [
      { antialias: true, powerPreference: 'high-performance' },
      { antialias: false, powerPreference: 'default', failIfMajorPerformanceCaveat: false },
      { antialias: false, alpha: false, preserveDrawingBuffer: false }
    ];
    let lastErr = null;
    for (let i = 0; i < attempts.length; i++) {
      try {
        return new THREE.WebGLRenderer(attempts[i]);
      } catch (e) {
        lastErr = e;
      }
    }
    // Mostrar aviso claro en la pantalla de inicio si el navegador tiene WebGL completamente desactivado
    const msgBox = document.createElement('div');
    msgBox.style.cssText = 'position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;background:#0b111a;color:#e2e8f0;padding:24px;font-family:system-ui,sans-serif;';
    msgBox.innerHTML =
      '<div style="max-width:560px;background:#111a28;border:1px solid rgba(239,68,68,.55);border-radius:14px;padding:22px 24px;line-height:1.55">' +
        '<h2 style="color:#fca5a5;margin-bottom:10px;font-size:18px">⚠️ WebGL está desactivado en tu navegador</h2>' +
        '<p style="margin-bottom:10px">El navegador no ha permitido crear el contexto gráfico 3D (<code>GL_VENDOR = Disabled</code>), por lo que la aplicación 3D no puede arrancar.</p>' +
        '<ol style="margin:0 0 12px 18px;font-size:13px;color:#cbd5e1">' +
          '<li>Abre <strong>chrome://settings/system</strong> (o <strong>edge://settings/system</strong>) y activa <em>"Usar aceleración de gráficos cuando esté disponible"</em>.</li>' +
          '<li>Cierra por completo el navegador y vuelve a abrirlo.</li>' +
          '<li>Si persiste, activa <strong>chrome://flags/#ignore-gpu-blocklist</strong> (<em>Override software rendering list</em> → Enabled) y reinicia.</li>' +
        '</ol>' +
        '<button onclick="location.reload()" style="background:#2563eb;color:#fff;border:none;border-radius:8px;padding:8px 16px;font-weight:600;cursor:pointer">Reintentar</button>' +
      '</div>';
    document.body.appendChild(msgBox);
    throw lastErr || new Error('WebGL no disponible');
  }

  const renderer = createSafeWebGLRenderer();
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  dom.viewport.appendChild(renderer.domElement);

  const controls = new THREE.OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.screenSpacePanning = false;
  controls.maxPolarAngle = Math.PI * 0.485;
  controls.minDistance = 8;
  controls.maxDistance = 1100;

  const skyDome = GW.Builders.Terrain.buildSkyDome();
  scene.add(skyDome.mesh);

  // PMREM Environment Map procedural para reflejos reales del cielo en cristales, agua y asfalto
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  pmremGenerator.compileEquirectangularShader();
  const envScene = new THREE.Scene();
  const envSky = GW.Builders.Terrain.buildSkyDome();
  envScene.add(envSky.mesh);
  let currentEnvRT = null;

  function refreshEnvironmentReflections(sunDir, solarInfo, weatherState) {
    envSky.updateSun(sunDir, solarInfo, weatherState);
    if (currentEnvRT) currentEnvRT.dispose();
    currentEnvRT = pmremGenerator.fromScene(envScene, 0.04);
    scene.environment = currentEnvRT.texture;
  }

  const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x5c5346, 0.74);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xfff7e6, 1.48);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.near = 10;
  sunLight.shadow.camera.far = 900;
  sunLight.shadow.bias = -0.00045;
  sunLight.shadow.normalBias = 0.03;
  scene.add(sunLight);
  scene.add(sunLight.target);

  function setShadowFrustumSize(halfSize) {
    sunLight.shadow.camera.left = -halfSize;
    sunLight.shadow.camera.right = halfSize;
    sunLight.shadow.camera.top = halfSize;
    sunLight.shadow.camera.bottom = -halfSize;
    sunLight.shadow.camera.updateProjectionMatrix();
  }
  setShadowFrustumSize(280);

  const worldRoot = new THREE.Group();
  scene.add(worldRoot);
  scene.add(state.cameraVisualGroup);

  const viewOptimizer = new GW.World.ViewOptimizer(scene, camera);
  const weatherSystem = new GW.World.WeatherSystem(scene);
  const audioEngine = new GW.World.AudioEngine();

  function syncAudioButtonsUI() {
    const on = audioEngine.enabled;
    if (dom.audioEnabled) dom.audioEnabled.checked = on;
    if (dom.audioToggleBtn) {
      dom.audioToggleBtn.classList.toggle('active', on);
      dom.audioToggleBtn.textContent = on ? '🔊 Audio' : '🔇 Silencio';
    }
    if (dom.fpsAudioBtn) {
      dom.fpsAudioBtn.textContent = on ? '🔊' : '🔇';
    }
  }

  function toggleAudioMute() {
    audioEngine.setEnabled(!audioEngine.enabled);
    syncAudioButtonsUI();
    if (isInGameMode()) {
      fpsHud.showToast(audioEngine.enabled ? 'Audio procedural activado (M)' : 'Audio silenciado (M)', 1300);
    }
  }

  // Desbloquear Web Audio API al primer clic o tecla (política autoplay de navegadores)
  const unlockAudioOnce = function () {
    if (audioEngine.enabled) audioEngine.unlock();
    if (audioEngine.isReady()) {
      window.removeEventListener('pointerdown', unlockAudioOnce);
      window.removeEventListener('keydown', unlockAudioOnce);
    }
  };
  window.addEventListener('pointerdown', unlockAudioOnce);
  window.addEventListener('keydown', unlockAudioOnce);

  const gpsNavigator = new GW.World.GpsNavigator(scene, {
    onRouteChanged: function (gpsState) {
      updateGpsPanelsUI(gpsState);
    },
    onArrived: function (destName) {
      updateGpsPanelsUI(null);
      fpsHud.showToast('¡Has llegado a ' + destName + '!', 3600);
    },
    onToast: function (msg, ms) {
      fpsHud.showToast(msg, ms);
    },
    onToggleGpsMap: function () {
      toggleGpsMapModal();
    },
    onCancelGps: function () {
      if (gpsNavigator.active) {
        gpsNavigator.clearRoute();
        fpsHud.showToast('Ruta GPS cancelada');
      }
    },
    onFootstep: function (stepInfo) {
      const wp = sectorStreamer.queryWaterProximity(stepInfo.x, stepInfo.z);
      const sw = sectorStreamer.querySurfaceWeather ? sectorStreamer.querySurfaceWeather(stepInfo.x, stepInfo.z) : null;
      const ts = sw || (sectorStreamer.queryTerrainSurface ? sectorStreamer.queryTerrainSurface(stepInfo.x, stepInfo.z) : null);
      let surf = ts ? ts.footstepSurface : 'pavement';
      if (wp.inWater) surf = 'water';
      else if (sw && (sw.kind === 'ice' || sw.kind === 'snow' || sw.kind === 'deep_snow' || sw.kind === 'puddle')) surf = sw.footstepSurface;
      else if (stepInfo.inBush) surf = 'bush';
      else if (wp.onBeach) surf = 'sand';
      audioEngine.playFootstep(surf, stepInfo.sprinting);
    },
    onLand: function (impactVel) {
      audioEngine.playLand(impactVel);
    }
  });

  function getActiveViewMode() {
    if (state.driveMode) {
      if (vehicleController && vehicleController.spec && vehicleController.spec.domain === 'air') return 'drone';
      return 'drive';
    }
    if (state.walkMode) return fpsController.flyMode ? 'drone' : 'walk';
    return 'orbit';
  }

  function syncActiveFog() {
    viewOptimizer.syncFog(getActiveViewMode(), state.lastHorizonColor, state.currentWeather);
  }

  const sectorStreamer = new GW.World.SectorStreamer(worldRoot, {
    onLoadProgress: function (prog) {
      if (!prog) return;
      if (dom.loadingProgressFill && Number.isFinite(prog.pct)) {
        dom.loadingProgressFill.style.width = Math.max(8, Math.min(100, prog.pct)) + '%';
      }
      if (prog.stage && dom.loadingText && !dom.loadingOverlay.classList.contains('hidden')) {
        dom.loadingText.textContent = prog.stage;
      }
      if (prog.flags) {
        if (dom.loadPillDem) setPill(dom.loadPillDem, prog.flags.dem ? 'DEM ✓' : 'DEM...', prog.flags.dem ? 'pill-ok' : 'pill-loading');
        if (dom.loadPillOrto) setPill(dom.loadPillOrto, prog.flags.orto ? 'Orto ✓' : 'Orto...', prog.flags.orto ? 'pill-ok' : 'pill-loading');
        if (dom.loadPillOsm) setPill(dom.loadPillOsm, prog.flags.osm ? 'OSM ✓' : 'OSM...', prog.flags.osm ? 'pill-ok' : 'pill-loading');
        if (dom.loadPillCat) setPill(dom.loadPillCat, prog.flags.cat ? 'Catastro ✓' : 'Catastro...', prog.flags.cat ? 'pill-ok' : 'pill-loading');
      }
    },
    onCacheStatsChanged: function () {
      refreshIdbCacheUI();
    },
    onBuildingBuilt: function (rec) {
      perfState.shadowDirty = true;
      // Restaurar automáticamente fachadas guardadas en localStorage en el instante en que el edificio se materializa
      if (rec && rec.walls && rec.walls.length > 0) {
        restoreSavedFacadesForWalls(rec.walls);
      }
    },
    onStreamingStatus: function (status) {
      const radarSectors = sectorStreamer.getRadarSectors();
      fpsHud.setStreamingStatus(status, radarSectors);
      if (dom.statUnloaded) dom.statUnloaded.textContent = status.unloadedCount || 0;
      const zTag = isInGameMode() && state.currentZoneLabel ? (' · ' + state.currentZoneLabel) : '';
      if (!status.autoStreamEnabled) {
        setPill(dom.statusStreaming, 'Pausado (' + status.loadedCount + ' act.)', 'pill-idle');
      } else if (status.loadingCount > 0) {
        setPill(dom.statusStreaming, 'Cargando ' + (status.activeLabel || 'sector') + ' (' + status.loadedCount + ' act.)' + zTag, 'pill-loading');
      } else {
        setPill(dom.statusStreaming, 'Infinito · ' + status.loadedCount + ' act.' + zTag, 'pill-ok');
      }
    },
    onWorldUpdated: function (info) {
      perfState.shadowDirty = true;
      // Sincronizar catálogos globales con todos los sectores cargados
      state.projection = sectorStreamer.anchorProjection;
      state.elevationSampler = sectorStreamer.compositeSampler;
      state.buildingsData = sectorStreamer.allBuildings;
      state.streetsData = sectorStreamer.allStreets;
      state.wallCatalog = sectorStreamer.allWallCatalog;
      state.wallMap = sectorStreamer.wallMap;
      state.buildingMap = sectorStreamer.buildingMap;

      // En vista Órbita diferimos grids de colisión, tráfico/peatones y grafo GPS para arranque instantáneo
      if (isInGameMode()) {
        syncPlayerWorldGrids(!info.isInitialReset, state.driveMode ? 'drive' : 'walk');
        ensureGameTrafficReady();
        const focusPos = state.driveMode
          ? { x: vehicleController.pos.x, z: vehicleController.pos.z }
          : { x: fpsController.pos.x, z: fpsController.pos.z };
        const curSpd = sectorStreamer.focusSpeedMs || 0;
        if (state.trafficCtrl) {
          const fastMoving = curSpd > 16 || sectorStreamer.loadingSectors.size > 0;
          if (!fastMoving || info.isInitialReset) {
            state.trafficCtrl.updateRoadNetwork(state.streetsData, state.buildingsData, state.elevationSampler, focusPos, curSpd);
            state.trafficNetworkDirty = false;
            syncTrafficZoneToStreamer();
          } else {
            // Ajustar densidades inmediatamente (0 ms) y diferir reconstrucción de grafo para no frenar la carga
            state.trafficCtrl.updateContextFocus(focusPos, curSpd, state.streetsData, state.buildingsData);
            syncTrafficZoneToStreamer();
            state.trafficNetworkDirty = true;
          }
          refreshTrafficStatsUI();
        }
      } else {
        state.playerGridsDirty = true;
        state.fpsGridDirty = true;
        state.vehicleGridDirty = true;
        state.trafficNetworkDirty = true;
        dom.statVehicles.textContent = '0';
        dom.statPedestrians.textContent = '0';
      }

      // Grafo GPS solo inmediato si hay ruta activa o el mapa GPS está abierto
      if (gpsNavigator.active || !dom.gpsMapModal.classList.contains('hidden')) {
        gpsNavigator.setWorldData(state.projection, state.elevationSampler, state.streetsData, state.buildingsData);
        state.gpsGraphDirty = false;
        if (!dom.gpsMapModal.classList.contains('hidden')) redrawGpsModalMap();
      } else {
        state.gpsGraphDirty = true;
      }

      // Si se limpiaron sectores lejanos, soltar cualquier referencia huérfana para evitar fugas de memoria
      if (info.wasUnload) {
        viewOptimizer.clearPendingQueue();
        if (state.selectedBuilding && !state.buildingMap.has(state.selectedBuilding.building.id)) {
          state.selectedBuilding = null;
          if (state.highlightMesh) {
            worldRoot.remove(state.highlightMesh);
            state.highlightMesh.geometry.dispose();
            state.highlightMesh.material.dispose();
            state.highlightMesh = null;
          }
        }
        if (state.activeEditWall && !state.wallMap.has(state.activeEditWall.wallUid)) {
          state.activeEditWall = null;
          syncEditorControlsFromState();
        }
        state.appliedSavedWallMap.forEach(function (w, recId) {
          if (!state.wallMap.has(w.wallUid)) state.appliedSavedWallMap.delete(recId);
        });
      } else {
        viewOptimizer.forceReevaluate();
      }

      // Estadísticas en panel izquierdo
      dom.statBuildings.textContent = state.buildingsData.length;
      dom.statWalls.textContent = state.wallCatalog.length;
      dom.statStreets.textContent = state.streetsData.length;
      dom.statTrees.textContent = sectorStreamer.totalTreesCount;
      dom.statBoats.textContent = sectorStreamer.totalBoatsCount || 0;
      dom.statSectors.textContent = info.loadedCount;
      if (dom.statUnloaded) dom.statUnloaded.textContent = info.unloadedCount || 0;
    }
  });

  // =========================================================================
  // Controlador FPS + HUD Videojuego
  // =========================================================================
  const fpsHud = new GW.Player.FpsHud({
    root: dom.fpsHudRoot,
    compassCanvas: dom.fpsCompassCanvas,
    bearingDeg: dom.fpsBearingDeg,
    streetBanner: dom.fpsStreetBanner,
    fpsBadge: dom.fpsCounterBadge,
    crosshair: dom.fpsCrosshair,
    lookAtTag: dom.fpsLookAtTag,
    vehiclePrompt: dom.fpsVehiclePrompt,
    toast: dom.fpsToast,
    streamBadge: dom.fpsStreamBadge,
    gpsNavBox: dom.fpsGpsNavBox,
    gpsArrow: dom.fpsGpsArrow,
    gpsTurnDist: dom.fpsGpsTurnDist,
    gpsMeta: dom.fpsGpsMeta,
    gpsTurnText: dom.fpsGpsTurnText,
    boundaryBanner: dom.fpsBoundaryBanner,
    lockPrompt: dom.fpsLockPrompt,
    lockPromptTitle: dom.fpsLockPromptTitle,
    lockPromptSub: dom.fpsLockPromptSub,
    minimapCanvas: dom.fpsMinimapCanvas,
    speedVal: dom.fpsSpeedVal,
    postureVal: dom.fpsPostureVal,
    elevVal: dom.fpsElevVal,
    surfacePill: dom.fpsSurfacePill,
    driveRow: dom.fpsDriveRow,
    gearBadge: dom.fpsGearBadge,
    rpmFill: dom.fpsRpmFill,
    lightsBadge: dom.fpsLightsBadge,
    camBadge: dom.fpsCamBadge,
    staminaLabel: dom.fpsStaminaLabel,
    staminaFill: dom.fpsStaminaFill,
    keysLegendWalk: dom.fpsKeysLegendWalk,
    keysLegendDrive: dom.fpsKeysLegendDrive
  });

  const fpsController = new GW.Player.FpsController(camera, renderer.domElement, {
    onPointerLockChange: function (locked) {
      fpsHud.setPointerLocked(locked);
    },
    onTogglePanels: function () {
      setFpsPanelsOpen(!state.fpsPanelsOpen);
    },
    onInspectLookAt: function (hit) {
      selectBuilding(hit.buildingId, hit.wallUid);
      setFpsPanelsOpen(true);
      fpsController.exitPointerLock();
      fpsHud.showToast('Edificio seleccionado en el inspector (pulsa Tab para volver al juego)');
    },
    onCapturePose: function (pose) {
      dom.camLat.value = pose.lat.toFixed(5);
      dom.camLon.value = pose.lon.toFixed(5);
      dom.compassSlider.value = Math.round(pose.azimuthDeg) % 360;
      dom.compassVal.textContent = GW.Geo.formatCardinal(pose.azimuthDeg);
      runWallMatchingAndProject();
      fpsHud.showToast('GPS y brújula (' + Math.round(pose.azimuthDeg) + '°) enviados al Proyector de Fachadas');
    },
    onToggleVehicle: function () {
      toggleEnterOrSummonVehicle();
    },
    onToggleGpsMap: function () {
      toggleGpsMapModal();
    },
    onCancelGps: function () {
      if (gpsNavigator.active) {
        gpsNavigator.clearRoute();
        fpsHud.showToast('Ruta GPS cancelada');
      }
    }
  });

  const vehicleController = new GW.Player.VehicleController(scene, camera, renderer.domElement, {
    onPointerLockChange: function (locked) {
      fpsHud.setPointerLocked(locked);
    },
    onTogglePanels: function () {
      setFpsPanelsOpen(!state.fpsPanelsOpen);
    },
    onToggleGarage: function () {
      toggleGarageMenu();
    },
    onCapturePose: function (pose) {
      dom.camLat.value = pose.lat.toFixed(5);
      dom.camLon.value = pose.lon.toFixed(5);
      dom.compassSlider.value = Math.round(pose.azimuthDeg) % 360;
      dom.compassVal.textContent = GW.Geo.formatCardinal(pose.azimuthDeg);
      runWallMatchingAndProject();
      fpsHud.showToast('GPS y brújula (' + Math.round(pose.azimuthDeg) + '°) enviados desde el vehículo');
    },
    onRequestExitVehicle: function (exitSpot) {
      exitVehicleToWalk(exitSpot);
    },
    onHorn: function (x, z, hornKind) {
      audioEngine.playHorn(hornKind);
      if (state.trafficCtrl && state.trafficCtrl.applyHornAlert) {
        state.trafficCtrl.applyHornAlert(x, z, hornKind === 'bicycle' ? 14 : 24);
      }
    },
    onImpact: function (speedMs, kind) {
      audioEngine.playImpact(speedMs, kind);
    },
    onToast: function (msg, ms) {
      fpsHud.showToast(msg, ms);
    }
  });

  const touchControls = new GW.Player.TouchControls({
    root: dom.touchControlsOverlay,
    lookZone: dom.touchLookZone,
    joyBase: dom.touchJoyBase,
    joyKnob: dom.touchJoyKnob,
    walkPad: dom.touchWalkPad,
    drivePad: dom.touchDrivePad,
    btnJump: dom.touchJumpBtn,
    btnSprint: dom.touchSprintBtn,
    btnDrone: dom.touchDroneBtn,
    btnEnterCar: dom.touchEnterCarBtn,
    btnCam: dom.touchCamBtn,
    btnLights: dom.touchLightsBtn,
    btnHorn: dom.touchHornBtn,
    btnExitCar: dom.touchExitCarBtn,
    btnDrift: dom.touchDriftBtn,
    btnTurbo: dom.touchTurboBtn,
    btnBrake: dom.touchBrakeBtn,
    btnGas: dom.touchGasBtn
  }, {
    onWalkMove: function (x, z, sprint) {
      fpsController.setTouchMove(x, z, sprint);
    },
    onLookDelta: function (dx, dy) {
      if (state.driveMode) vehicleController.addTouchLook(dx);
      else if (state.walkMode) fpsController.addTouchLook(dx, dy);
    },
    onJump: function () {
      fpsController.triggerTouchJump();
    },
    onToggleDrone: function () {
      fpsController.toggleFlyMode();
    },
    onToggleVehicle: function () {
      toggleEnterOrSummonVehicle();
    },
    onDriveInput: function (patch) {
      vehicleController.setTouchDrive(patch);
    },
    onDriveAction: function (action) {
      if (action === 'cam') vehicleController.toggleCameraMode();
      else if (action === 'lights') vehicleController.toggleHeadlights();
      else if (action === 'horn') vehicleController.triggerHorn();
    }
  });

  if (dom.touchControlsToggle) {
    dom.touchControlsToggle.checked = touchControls.enabled;
    dom.touchControlsToggle.addEventListener('change', function () {
      touchControls.setEnabled(dom.touchControlsToggle.checked);
    });
  }

  let photoPrevSyncTime = true;
  const photoMode = new GW.Player.PhotoMode(renderer, scene, camera, {
    overlay: dom.photoModeOverlay,
    vignetteLayer: dom.photoVignetteLayer,
    gridLayer: dom.photoGridLayer,
    flashLayer: dom.photoFlashLayer,
    fovSlider: dom.photoFovSlider,
    fovVal: dom.photoFovVal,
    rollSlider: dom.photoRollSlider,
    rollVal: dom.photoRollVal,
    exposureSlider: dom.photoExposureSlider,
    exposureVal: dom.photoExposureVal,
    sunSlider: dom.photoSunSlider,
    sunVal: dom.photoSunVal,
    filterSelect: dom.photoFilterSelect,
    freezeToggle: dom.photoFreezeToggle,
    vignetteToggle: dom.photoVignetteToggle,
    gridToggle: dom.photoGridToggle,
    hideUiBtn: dom.photoHideUiBtn,
    captureBtn: dom.photoCaptureBtn,
    exitBtn: dom.photoExitBtn
  }, {
    onEnter: function () {
      photoPrevSyncTime = state.syncSystemTime;
      if (isInGameMode()) {
        fpsController.exitPointerLock();
        vehicleController.exitPointerLock();
      }
      controls.enabled = false;
      state.orbitKeys.clear();
    },
    onSunHourChange: function (h) {
      state.syncSystemTime = false;
      updateSunPosition(h);
    },
    onExit: function () {
      state.syncSystemTime = photoPrevSyncTime;
      dom.syncSystemTime.checked = state.syncSystemTime;
      updateSunPosition(state.syncSystemTime ? null : parseFloat(dom.sunHour.value));
      if (!isInGameMode()) controls.enabled = true;
    },
    onCaptured: function (filename, w, h) {
      if (isInGameMode()) fpsHud.showToast('Captura PNG guardada (' + w + '×' + h + ')', 2000);
    }
  });

  function togglePhotoMode() {
    if (state.startMenuOpen || !state.worldLoadedOnce) return;
    if (photoMode.active) {
      photoMode.exit();
    } else {
      const curH = state.syncSystemTime
        ? (new Date().getHours() + new Date().getMinutes() / 60)
        : parseFloat(dom.sunHour.value);
      photoMode.enter(curH);
    }
  }

  if (dom.modePhotoBtn) dom.modePhotoBtn.addEventListener('click', togglePhotoMode);
  if (dom.fpsPhotoBtn) dom.fpsPhotoBtn.addEventListener('click', togglePhotoMode);

  function syncTrafficZoneToStreamer() {
    if (!state.trafficCtrl || !state.trafficCtrl.getZoneContext) return;
    const zc = state.trafficCtrl.getZoneContext();
    if (!zc) return;
    state.currentZoneLabel = zc.label || 'Núcleo urbano';
    if (sectorStreamer.setZoneKind) sectorStreamer.setZoneKind(zc.zoneKind);
  }

  function syncPlayerWorldGrids(preserveFpsState, onlyMode) {
    if (!state.projection || !state.elevationSampler) return;
    const clampFn = function (px, pz, nx, nz) {
      return sectorStreamer.constrainToLoadedArea(px, pz, nx, nz);
    };
    const propCols = sectorStreamer.allPropColliders || [];

    if (!onlyMode || onlyMode === 'walk') {
      fpsController.setWorldData(state.projection, state.elevationSampler, state.buildingsData, state.streetsData, {
        preserveState: Boolean(preserveFpsState),
        frontierClampFn: clampFn,
        propColliders: propCols
      });
      state.fpsGridDirty = false;
    } else {
      state.fpsGridDirty = true;
    }

    if (!onlyMode || onlyMode === 'drive') {
      vehicleController.setWorldData(state.projection, state.elevationSampler, state.buildingsData, state.streetsData, {
        frontierClampFn: clampFn,
        propColliders: propCols,
        waterSpawnFn: function (wx, wz) {
          return sectorStreamer.findNearestWaterPoint ? sectorStreamer.findNearestWaterPoint(wx, wz) : null;
        }
      });
      state.vehicleGridDirty = false;
    } else {
      state.vehicleGridDirty = true;
    }

    fpsHud.setWorldData(
      state.projection,
      state.buildingsData,
      state.streetsData,
      state.buildingMap,
      sectorStreamer.getRadarSectors()
    );
    state.playerGridsDirty = false;
  }

  function ensureGpsGraphReady() {
    if (!state.gpsGraphDirty || !state.projection) return;
    gpsNavigator.setWorldData(state.projection, state.elevationSampler, state.streetsData, state.buildingsData);
    state.gpsGraphDirty = false;
  }

  function ensureGameTrafficReady() {
    if (!state.projection || !state.elevationSampler) return;
    if (!state.trafficCtrl) {
      const densityMult = parseFloat(dom.trafficDensity.value) / 100;
      state.trafficCtrl = GW.World.Traffic.buildTrafficSystem(
        state.streetsData,
        state.buildingsData,
        state.projection,
        state.elevationSampler,
        densityMult
      );
      state.trafficCtrl.setVehiclesVisible(dom.layerTraffic.checked);
      state.trafficCtrl.setPedestriansVisible(dom.layerPedestrians.checked);
      if (state.trafficCtrl.setNightIntensity) {
        state.trafficCtrl.setNightIntensity(sectorStreamer.nightIntensity || 0);
      }
      worldRoot.add(state.trafficCtrl.group);
      state.trafficNetworkDirty = false;
    } else {
      state.trafficCtrl.group.visible = true;
      state.trafficCtrl.setVehiclesVisible(dom.layerTraffic.checked);
      state.trafficCtrl.setPedestriansVisible(dom.layerPedestrians.checked);
      if (state.trafficNetworkDirty) {
        const focusPos = state.driveMode
          ? { x: vehicleController.pos.x, z: vehicleController.pos.z }
          : { x: fpsController.pos.x, z: fpsController.pos.z };
        state.trafficCtrl.updateRoadNetwork(state.streetsData, state.buildingsData, state.elevationSampler, focusPos);
        state.trafficNetworkDirty = false;
      }
    }
    refreshTrafficStatsUI();
  }

  function pauseTrafficForOrbit() {
    if (state.trafficCtrl && state.trafficCtrl.group) {
      state.trafficCtrl.group.visible = false;
    }
    vehicleController.setOrbitHidden(true);
    dom.statVehicles.textContent = '0';
    dom.statPedestrians.textContent = '0';
  }

  function isInGameMode() {
    return state.walkMode || state.driveMode;
  }

  function syncModeButtonsUI() {
    dom.modeOrbitBtn.classList.toggle('active', !state.walkMode && !state.driveMode);
    dom.modeWalkBtn.classList.toggle('active', state.walkMode);
    dom.modeDriveBtn.classList.toggle('active', state.driveMode);
    if (dom.fpsToggleVehicleBtn) {
      dom.fpsToggleVehicleBtn.classList.toggle('active', state.driveMode);
      dom.fpsToggleVehicleBtn.textContent = state.driveMode ? 'Bajar (G)' : 'Vehículo (G)';
    }
    if (dom.fpsGarageBtn) {
      dom.fpsGarageBtn.classList.toggle('hidden', !state.driveMode);
    }
    if (!state.driveMode && dom.fpsGarageMenu) {
      dom.fpsGarageMenu.classList.add('hidden');
      if (dom.fpsGarageBtn) dom.fpsGarageBtn.classList.remove('active');
    }
    touchControls.setMode(state.driveMode ? 'drive' : (state.walkMode ? 'walk' : 'orbit'));
  }

  function setFpsPanelsOpen(open) {
    state.fpsPanelsOpen = Boolean(open);
    if (!isInGameMode()) {
      document.body.classList.remove('fps-immersive', 'fps-panels-open');
      return;
    }
    document.body.classList.toggle('fps-immersive', !state.fpsPanelsOpen);
    document.body.classList.toggle('fps-panels-open', state.fpsPanelsOpen);
    if (state.fpsPanelsOpen) {
      fpsController.exitPointerLock();
      vehicleController.exitPointerLock();
    }
  }

  function setWalkMode(enabled, customSpawn) {
    const wantWalk = Boolean(enabled);
    if (!wantWalk) {
      // Salir a modo Órbita desde A Pie o Conducir
      const pose = state.driveMode ? vehicleController.getPoseInfo() : fpsController.getPoseInfo();
      if (state.driveMode) vehicleController.exitVehicle(false);
      fpsController.disable();
      state.walkMode = false;
      state.driveMode = false;
      controls.enabled = true;
      fpsHud.setVisible(false);
      document.body.classList.remove('fps-immersive', 'fps-panels-open');
      pauseTrafficForOrbit();
      setShadowFrustumSize(280);
      syncActiveFog();
      syncModeButtonsUI();

      const groundY = state.elevationSampler ? state.elevationSampler.getSceneY(pose.x, pose.z) : 0;
      controls.target.set(pose.x, groundY + 6, pose.z);
      camera.position.set(pose.x + 70, groundY + 75, pose.z + 75);
      controls.update();
      updateSunLightCenter(pose.x, groundY, pose.z);
      dom.hudHint.textContent = 'WASD/Flechas o Clic der: moverse por el mundo · Clic izq: rotar/seleccionar · Rueda: zoom';
      return;
    }

    if (state.driveMode) {
      vehicleController.exitVehicle(false);
    }
    state.driveMode = false;
    state.walkMode = true;
    controls.enabled = false;

    if (state.playerGridsDirty || state.fpsGridDirty) syncPlayerWorldGrids(false, 'walk');
    vehicleController.setOrbitHidden(false);
    ensureGameTrafficReady();

    const spawnX = customSpawn ? customSpawn.x : controls.target.x;
    const spawnZ = customSpawn ? customSpawn.z : controls.target.z;
    const preserveYaw = Boolean(customSpawn && customSpawn.preserveYaw);
    const exactPosition = Boolean(customSpawn && customSpawn.exactPosition);
    fpsController.enable(spawnX, spawnZ, preserveYaw, exactPosition);

    fpsHud.setVisible(true);
    fpsHud.setPointerLocked(fpsController.pointerLocked);
    setFpsPanelsOpen(false);
    setShadowFrustumSize(95);
    syncActiveFog();
    viewOptimizer.forceReevaluate();
    syncModeButtonsUI();
  }

  function enterDriveMode(vehicleConfig, toastMsg) {
    if (state.walkMode) {
      fpsController.disable();
    }
    state.walkMode = false;
    state.driveMode = true;
    controls.enabled = false;

    if (state.playerGridsDirty || state.vehicleGridDirty) syncPlayerWorldGrids(false, 'drive');
    vehicleController.setOrbitHidden(false);
    vehicleController.enterVehicle(vehicleConfig || {
      nearX: controls.target.x,
      nearZ: controls.target.z
    });
    ensureGameTrafficReady();

    fpsHud.setVisible(true);
    fpsHud.setPointerLocked(vehicleController.pointerLocked);
    setFpsPanelsOpen(false);
    setShadowFrustumSize(115);
    syncActiveFog();
    viewOptimizer.forceReevaluate();
    syncModeButtonsUI();
    if (toastMsg) fpsHud.showToast(toastMsg);
  }

  function exitVehicleToWalk(exitSpot) {
    const spot = exitSpot || vehicleController.getExitSpot();
    vehicleController.exitVehicle(false);
    fpsController.yaw = spot.yaw;
    fpsController.pitch = -0.02;
    setWalkMode(true, { x: spot.x, z: spot.z, preserveYaw: true, exactPosition: true });
    fpsHud.showToast('Vehículo aparcado · Pulsa G cerca para volver a subir');
  }

  function toggleEnterOrSummonVehicle() {
    if (state.playerGridsDirty || state.vehicleGridDirty || state.fpsGridDirty) syncPlayerWorldGrids(false);
    if (state.driveMode) {
      exitVehicleToWalk(vehicleController.getExitSpot());
      return;
    }

    const px = state.walkMode ? fpsController.pos.x : controls.target.x;
    const pz = state.walkMode ? fpsController.pos.z : controls.target.z;

    // 1. Si estamos junto a nuestro coche aparcado -> subir de nuevo
    if (vehicleController.isPlayerNearParkedCar(px, pz, 6.0)) {
      enterDriveMode({}, 'De vuelta en ' + vehicleController.spec.name + ' (V: Cámara · L: Luces)');
      return;
    }

    // 2. Si hay un coche del tráfico OSM cerca -> capturar y conducir ese vehículo exacto
    if (state.trafficCtrl && state.trafficCtrl.findNearestVehicle) {
      const nearCar = state.trafficCtrl.findNearestVehicle(px, pz, 7.0);
      if (nearCar) {
        const captured = state.trafficCtrl.hijackVehicle(nearCar.index);
        if (captured) {
          enterDriveMode(captured, 'Conduciendo ' + captured.name + ' (V: Cabina · Esp: Derrape · Shift: Turbo)');
          return;
        }
      }
    }

    // 3. Si no hay ninguno cerca -> invocar tu vehículo en la calle más cercana
    const road = vehicleController.findBestRoadSpawn(px, pz);
    enterDriveMode({
      x: road.x,
      z: road.z,
      yaw: road.yaw,
      resetToDefault: !vehicleController.spawned
    }, 'Vehículo listo en la calle (V: Cabina · Esp: Derrape · Shift: Turbo)');
  }

  // =========================================================================
  // Navegador GPS Interactivo (Mapa 2D + Buscador + Ruta A*)
  // =========================================================================
  let lastGpsMapTransform = null;

  function getCurrentPlayerPositionXZ() {
    if (state.driveMode) return { x: vehicleController.pos.x, z: vehicleController.pos.z };
    if (state.walkMode) return { x: fpsController.pos.x, z: fpsController.pos.z };
    return { x: controls.target.x, z: controls.target.z };
  }

  function startGpsRouteTo(destX, destZ, destName) {
    ensureGpsGraphReady();
    const start = getCurrentPlayerPositionXZ();
    const profile = state.driveMode ? 'drive' : 'walk';
    const ok = gpsNavigator.setDestination(start.x, start.z, destX, destZ, destName, profile);
    if (ok) {
      const st = gpsNavigator.getHudState();
      if (st && isInGameMode()) {
        fpsHud.showToast('Ruta GPS: ' + st.remainingMeters + ' m hacia ' + (destName || 'destino') + ' (' + st.etaText + ')');
      }
      if (!dom.gpsMapModal.classList.contains('hidden')) redrawGpsModalMap();
    }
    return ok;
  }

  function updateGpsPanelsUI(gpsState) {
    const hasRoute = Boolean(gpsState && gpsState.active);
    dom.clearGpsBtn.disabled = !hasRoute;
    if (dom.fpsGpsMapBtn) dom.fpsGpsMapBtn.classList.toggle('active', hasRoute);

    if (!hasRoute) {
      dom.sidebarGpsStatus.innerHTML = 'Sin ruta activa. Pulsa <strong>N</strong> para abrir el mapa GPS o selecciona un edificio.';
      dom.gpsModalRouteCard.innerHTML = '<span class="muted">Haz clic en el mapa o elige un lugar de la lista para iniciar la navegación guiada.</span>';
      return;
    }

    const nm = gpsState.nextManeuver;
    const modeLabel = gpsState.profile === 'drive' ? 'Conducción (sentidos OSM)' : 'Peatón (calles y aceras)';
    const summaryHtml =
      '<div class="kv"><span>Destino</span><strong>' + escapeHtml(gpsState.destination.name) + '</strong></div>' +
      '<div class="kv"><span>Distancia / ETA</span><strong>' + gpsState.remainingMeters + ' m · ' + gpsState.etaText + '</strong></div>' +
      '<div class="kv"><span>Perfil</span><strong>' + modeLabel + '</strong></div>' +
      '<div style="margin-top:4px;color:#38bdf8;font-weight:600">' + nm.arrow + ' ' + escapeHtml(nm.text) + '</div>';

    dom.sidebarGpsStatus.innerHTML = summaryHtml;
    dom.gpsModalRouteCard.innerHTML = summaryHtml;
  }

  function redrawGpsModalMap() {
    const pos = getCurrentPlayerPositionXZ();
    lastGpsMapTransform = gpsNavigator.drawInteractiveMap(
      dom.gpsMapCanvas,
      pos,
      sectorStreamer.getRadarSectors()
    );
  }

  function renderGpsSearchList(queryText) {
    const items = gpsNavigator.searchPlaces(queryText, 12);
    dom.gpsSearchResults.innerHTML = '';
    if (items.length === 0) {
      dom.gpsSearchResults.innerHTML = '<span class="muted">Sin calles o edificios coincidentes en los sectores cargados.</span>';
      return;
    }
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const btn = document.createElement('button');
      btn.className = 'gps-result-item';
      btn.innerHTML = '<strong>' + escapeHtml(it.name) + '</strong><span>' + it.kind + '</span>';
      btn.addEventListener('click', (function (place) {
        return function () {
          startGpsRouteTo(place.x, place.z, place.name);
        };
      })(it));
      dom.gpsSearchResults.appendChild(btn);
    }
  }

  function openGpsMapModal() {
    ensureGpsGraphReady();
    fpsController.exitPointerLock();
    vehicleController.exitPointerLock();
    dom.gpsMapModal.classList.remove('hidden');
    dom.gpsSearchInput.value = '';
    renderGpsSearchList('');
    updateGpsPanelsUI(gpsNavigator.getHudState());
    redrawGpsModalMap();
  }

  function closeGpsMapModal() {
    dom.gpsMapModal.classList.add('hidden');
  }

  function toggleGpsMapModal() {
    if (dom.gpsMapModal.classList.contains('hidden')) openGpsMapModal();
    else closeGpsMapModal();
  }

  dom.openGpsMapBtn.addEventListener('click', openGpsMapModal);
  dom.fpsGpsMapBtn.addEventListener('click', openGpsMapModal);
  dom.closeGpsModalBtn.addEventListener('click', closeGpsMapModal);
  dom.gpsModalResumeBtn.addEventListener('click', closeGpsMapModal);

  dom.gpsModalClearBtn.addEventListener('click', function () {
    gpsNavigator.clearRoute();
    redrawGpsModalMap();
  });

  dom.gpsModalStartDriveBtn.addEventListener('click', function () {
    closeGpsMapModal();
    if (!state.driveMode) toggleEnterOrSummonVehicle();
  });

  dom.clearGpsBtn.addEventListener('click', function () {
    gpsNavigator.clearRoute();
  });

  dom.pickGpsDestBtn.addEventListener('click', function () {
    state.pickingGpsDest = !state.pickingGpsDest;
    if (state.pickingGpsDest) {
      state.pickingCameraPos = false;
      dom.pickCamOnMapBtn.textContent = 'Colocar cámara en mapa';
    }
    dom.pickGpsDestBtn.textContent = state.pickingGpsDest ? 'Haz clic en 3D...' : 'Marcar en 3D';
  });

  dom.layerGpsRoute.addEventListener('change', function () {
    gpsNavigator.setVisible3D(dom.layerGpsRoute.checked);
  });

  dom.gpsSearchInput.addEventListener('input', function () {
    renderGpsSearchList(dom.gpsSearchInput.value);
  });

  dom.gpsMapCanvas.addEventListener('click', function (e) {
    if (!lastGpsMapTransform) return;
    const rect = dom.gpsMapCanvas.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / Math.max(1, rect.width)) * dom.gpsMapCanvas.width;
    const py = ((e.clientY - rect.top) / Math.max(1, rect.height)) * dom.gpsMapCanvas.height;
    const worldPt = lastGpsMapTransform.canvasToWorld(px, py);
    const snap = gpsNavigator._snapToNearestSegment(worldPt.x, worldPt.z, state.driveMode ? 'drive' : 'walk');
    const label = (snap && snap.seg && snap.seg.name) ? snap.seg.name : 'Destino en mapa';
    startGpsRouteTo(worldPt.x, worldPt.z, label);
  });

  // Capturar Pointer Lock al hacer clic en el canvas estando en modo juego (A Pie o Conducir)
  renderer.domElement.addEventListener('click', function () {
    if (state.startMenuOpen || !isInGameMode() || state.fpsPanelsOpen || !dom.perspectiveModal.classList.contains('hidden') || !dom.gpsMapModal.classList.contains('hidden')) return;
    if (state.driveMode && !vehicleController.pointerLocked) {
      vehicleController.requestPointerLock();
    } else if (state.walkMode && !fpsController.pointerLocked) {
      fpsController.requestPointerLock();
    }
  });

  dom.fpsExitBtn.addEventListener('click', function () { setWalkMode(false); });
  dom.fpsTogglePanelsBtn.addEventListener('click', function () { setFpsPanelsOpen(!state.fpsPanelsOpen); });
  dom.fpsToggleVehicleBtn.addEventListener('click', function () { toggleEnterOrSummonVehicle(); });

  // =========================================================================
  // Submenú de Garaje (Selector de vehículos reales procedurales en conducción)
  // =========================================================================
  let activeGarageCategory = 'all';

  function renderGarageMenu() {
    const vm = GW.Builders && GW.Builders.VehicleModels;
    if (!vm || !dom.fpsGarageGrid || !dom.fpsGarageColors) return;
    const curId = vehicleController.spec.id || 'compacto';
    const curCat = vm.getVehicleById(curId);

    if (dom.fpsGarageCats && vm.VEHICLE_CATEGORIES) {
      dom.fpsGarageCats.innerHTML = '';
      for (let c = 0; c < vm.VEHICLE_CATEGORIES.length; c++) {
        const tab = vm.VEHICLE_CATEGORIES[c];
        const tBtn = document.createElement('button');
        tBtn.type = 'button';
        tBtn.className = 'garage-cat-btn' + (tab.id === activeGarageCategory ? ' active' : '');
        tBtn.textContent = tab.label;
        tBtn.addEventListener('click', (function (catId) {
          return function () {
            activeGarageCategory = catId;
            renderGarageMenu();
          };
        })(tab.id));
        dom.fpsGarageCats.appendChild(tBtn);
      }
    }

    dom.fpsGarageGrid.innerHTML = '';
    for (let i = 0; i < vm.VEHICLE_CATALOG.length; i++) {
      const cat = vm.VEHICLE_CATALOG[i];
      if (activeGarageCategory !== 'all' && cat.domain !== activeGarageCategory) continue;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'garage-car-btn' + (cat.id === curId ? ' active' : '');
      const kmhMax = Math.round(cat.physics.maxSpeed * 3.6);
      btn.innerHTML =
        '<span class="garage-car-ico">' + cat.icon + '</span>' +
        '<span class="garage-car-info">' +
          '<strong>' + escapeHtml(cat.name) + '</strong>' +
          '<span>' + escapeHtml(cat.classLabel) + ' · ~' + kmhMax + ' km/h · ' + escapeHtml(cat.description) + '</span>' +
        '</span>';
      btn.addEventListener('click', (function (carDef) {
        return function () {
          vehicleController.selectVehicleClass(carDef.id, carDef.defaultColor);
          syncActiveFog();
          viewOptimizer.forceReevaluate();
          renderGarageMenu();
        };
      })(cat));
      dom.fpsGarageGrid.appendChild(btn);
    }

    dom.fpsGarageColors.innerHTML = '';
    const palette = (curCat && curCat.colors) || [0x16325b, 0xf1f5f9, 0x1e293b, 0xb91c1c];
    for (let i = 0; i < palette.length; i++) {
      const hex = palette[i];
      const sw = document.createElement('button');
      sw.type = 'button';
      sw.className = 'garage-swatch' + (vehicleController.spec.colorHex === hex ? ' active' : '');
      sw.style.background = '#' + hex.toString(16).padStart(6, '0');
      sw.addEventListener('click', (function (cHex) {
        return function () {
          vehicleController.setVehicleColor(cHex);
          renderGarageMenu();
        };
      })(hex));
      dom.fpsGarageColors.appendChild(sw);
    }
  }

  function toggleGarageMenu() {
    if (!state.driveMode || !dom.fpsGarageMenu) return;
    const isHidden = dom.fpsGarageMenu.classList.contains('hidden');
    if (isHidden) {
      vehicleController.exitPointerLock();
      renderGarageMenu();
      dom.fpsGarageMenu.classList.remove('hidden');
      if (dom.fpsGarageBtn) dom.fpsGarageBtn.classList.add('active');
    } else {
      dom.fpsGarageMenu.classList.add('hidden');
      if (dom.fpsGarageBtn) dom.fpsGarageBtn.classList.remove('active');
    }
  }

  if (dom.fpsGarageBtn) dom.fpsGarageBtn.addEventListener('click', toggleGarageMenu);
  if (dom.closeGarageBtn) dom.closeGarageBtn.addEventListener('click', toggleGarageMenu);



  // =========================================================================
  // Utilidades de interacción y edición de fachadas
  // =========================================================================
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let pointerDownPos = { x: 0, y: 0 };
  let lastSidebarMetrics = null;
  let lastModalMetrics = null;
  let activeDragCornerSidebar = -1;
  let activeDragCornerModal = -1;

  function setPill(el, text, cls) {
    el.textContent = text;
    el.className = 'pill ' + cls;
  }

  function loadImageElement(url) {
    return new Promise(function (resolve, reject) {
      const img = new Image();
      if (/^https?:\/\//i.test(url)) img.crossOrigin = 'anonymous';
      img.onload = function () { resolve(img); };
      img.onerror = function () { reject(new Error('No se pudo cargar la imagen')); };
      img.src = url;
    });
  }

  function buildTextureFromSource(imgOrCanvas, uvConfig) {
    const tex = new THREE.Texture(imgOrCanvas);
    tex.encoding = THREE.sRGBEncoding;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    GW.UvEditor.applyUvToTexture(tex, uvConfig);
    tex.needsUpdate = true;
    return tex;
  }

  function getActiveOriginalImage() {
    if (state.activeEditWall && state.activeEditWall.originalImage) {
      return state.activeEditWall.originalImage;
    }
    return state.loadedOriginalImage;
  }

  function getActiveRectifiedOrOriginalImage(maxDim) {
    const orig = getActiveOriginalImage();
    if (!orig) return null;
    if (GW.Perspective.isQuadActive(state.currentQuad)) {
      const wallAspect = state.activeEditWall ? (state.activeEditWall.length / Math.max(1, state.activeEditWall.height)) : null;
      const rectCanvas = GW.Perspective.rectifyImageToCanvas(orig, state.currentQuad, {
        maxDim: maxDim || 512,
        wallAspect: wallAspect
      });
      if (rectCanvas) return rectCanvas;
    }
    return orig;
  }

  function setPreviewMode(mode) {
    state.previewMode = mode === 'uv' ? 'uv' : 'perspective';
    dom.previewModePerspBtn.classList.toggle('active', state.previewMode === 'perspective');
    dom.previewModeUvBtn.classList.toggle('active', state.previewMode === 'uv');
    redrawSidebarPreview();
  }

  function syncEditorControlsFromState() {
    const uv = GW.UvEditor.normalizeUv(state.currentUv);
    state.currentUv = uv;
    state.currentQuad = GW.Perspective.normalizeQuad(state.currentQuad);

    dom.uvCropLeft.value = Math.round(uv.cropLeft * 100);
    dom.uvCropLeftVal.textContent = Math.round(uv.cropLeft * 100) + '%';
    dom.uvCropRight.value = Math.round(uv.cropRight * 100);
    dom.uvCropRightVal.textContent = Math.round(uv.cropRight * 100) + '%';
    dom.uvCropTop.value = Math.round(uv.cropTop * 100);
    dom.uvCropTopVal.textContent = Math.round(uv.cropTop * 100) + '%';
    dom.uvCropBottom.value = Math.round(uv.cropBottom * 100);
    dom.uvCropBottomVal.textContent = Math.round(uv.cropBottom * 100) + '%';

    dom.uvScaleX.value = uv.scaleX.toFixed(2);
    dom.uvScaleXVal.textContent = uv.scaleX.toFixed(2) + 'x';
    dom.uvScaleY.value = uv.scaleY.toFixed(2);
    dom.uvScaleYVal.textContent = uv.scaleY.toFixed(2) + 'x';

    dom.uvOffsetX.value = Math.round(uv.offsetX * 100);
    dom.uvOffsetXVal.textContent = Math.round(uv.offsetX * 100) + '%';
    dom.uvOffsetY.value = Math.round(uv.offsetY * 100);
    dom.uvOffsetYVal.textContent = Math.round(uv.offsetY * 100) + '%';
    dom.uvFlipX.checked = uv.flipX;

    const perspActive = GW.Perspective.isQuadActive(state.currentQuad);
    setPill(dom.perspStatusPill, perspActive ? 'Homografía activa' : 'Sin rectificar', perspActive ? 'pill-ok' : 'pill-idle');

    const hasWall = Boolean(state.activeEditWall && state.activeEditWall.hasProjectedPhoto);
    if (hasWall) {
      setPill(dom.uvTargetPill, 'Pared #' + (state.activeEditWall.wallIndex + 1) + ' (vivo)', 'pill-ok');
      dom.uvSaveBtn.disabled = false;
      dom.perspSaveBtn.disabled = false;
    } else {
      setPill(dom.uvTargetPill, 'Previsualización', 'pill-idle');
      dom.uvSaveBtn.disabled = true;
      dom.perspSaveBtn.disabled = true;
    }

    redrawSidebarPreview();
    if (!dom.perspectiveModal.classList.contains('hidden')) {
      redrawPerspectiveModal(activeDragCornerModal >= 0 ? 360 : 560);
    }
  }

  function redrawSidebarPreview() {
    const orig = getActiveOriginalImage();
    if (!orig) {
      dom.facadeCropCanvas.classList.remove('visible');
      dom.facadePreviewEmpty.style.display = 'block';
      lastSidebarMetrics = null;
      return;
    }

    dom.facadeCropCanvas.classList.add('visible');
    dom.facadePreviewEmpty.style.display = 'none';

    if (state.previewMode === 'perspective') {
      lastSidebarMetrics = GW.Perspective.drawPerspectiveEditor(dom.facadeCropCanvas, orig, state.currentQuad, activeDragCornerSidebar);
    } else {
      const displayImg = getActiveRectifiedOrOriginalImage(384);
      lastSidebarMetrics = GW.UvEditor.drawCropPreview(dom.facadeCropCanvas, displayImg, state.currentUv);
    }
  }

  function redrawPerspectiveModal(maxDim) {
    const orig = getActiveOriginalImage();
    if (!orig) return;

    lastModalMetrics = GW.Perspective.drawPerspectiveEditor(dom.perspModalSrcCanvas, orig, state.currentQuad, activeDragCornerModal);

    const dstCanvas = dom.perspModalDstCanvas;
    const dstCtx = dstCanvas.getContext('2d');
    dstCtx.clearRect(0, 0, dstCanvas.width, dstCanvas.height);

    const wallAspect = state.activeEditWall ? (state.activeEditWall.length / Math.max(1, state.activeEditWall.height)) : null;
    const rectCanvas = GW.Perspective.rectifyImageToCanvas(orig, state.currentQuad, {
      maxDim: maxDim || 480,
      wallAspect: wallAspect
    });

    const previewImg = rectCanvas || orig;
    const pad = 12;
    const scale = Math.min((dstCanvas.width - pad * 2) / previewImg.width, (dstCanvas.height - pad * 2) / previewImg.height);
    const dw = previewImg.width * scale;
    const dh = previewImg.height * scale;
    const dx = (dstCanvas.width - dw) * 0.5;
    const dy = (dstCanvas.height - dh) * 0.5;
    dstCtx.drawImage(previewImg, dx, dy, dw, dh);
    dstCtx.strokeStyle = 'rgba(56, 189, 248, 0.7)';
    dstCtx.lineWidth = 1.5;
    dstCtx.strokeRect(dx, dy, dw, dh);
  }

  function applyLivePerspectiveToActiveWall(maxDim) {
    const w = state.activeEditWall;
    if (!w || !w.hasProjectedPhoto || !w.originalImage) return;
    applyPhotoToWall(w, w.originalImage, w.savedRecordId, state.currentUv, state.currentQuad, w.sourcePhotoUrl, maxDim || 512);
  }

  function applyLiveUvToActiveWall() {
    const w = state.activeEditWall;
    if (!w || !w.hasProjectedPhoto || !w.mesh.material || !w.mesh.material.map) return;
    w.uv = GW.UvEditor.normalizeUv(state.currentUv);
    GW.UvEditor.applyUvToTexture(w.mesh.material.map, w.uv);
  }

  function readUvFromControls() {
    state.currentUv = GW.UvEditor.normalizeUv({
      cropLeft: parseFloat(dom.uvCropLeft.value) / 100,
      cropRight: parseFloat(dom.uvCropRight.value) / 100,
      cropTop: parseFloat(dom.uvCropTop.value) / 100,
      cropBottom: parseFloat(dom.uvCropBottom.value) / 100,
      scaleX: parseFloat(dom.uvScaleX.value),
      scaleY: parseFloat(dom.uvScaleY.value),
      offsetX: parseFloat(dom.uvOffsetX.value) / 100,
      offsetY: parseFloat(dom.uvOffsetY.value) / 100,
      flipX: dom.uvFlipX.checked
    });
    syncEditorControlsFromState();
    applyLiveUvToActiveWall();
  }

  function bindWallToEditor(wallEntry) {
    if (!wallEntry || !wallEntry.hasProjectedPhoto) {
      state.activeEditWall = null;
      syncEditorControlsFromState();
      return;
    }
    state.activeEditWall = wallEntry;
    state.currentUv = GW.UvEditor.normalizeUv(wallEntry.uv || GW.UvEditor.createDefaultUv());
    state.currentQuad = GW.Perspective.normalizeQuad(wallEntry.quad || GW.Perspective.createDefaultQuad());
    dom.keystoneV.value = 0;
    dom.keystoneVVal.textContent = '0%';
    dom.keystoneH.value = 0;
    dom.keystoneHVal.textContent = '0%';
    syncEditorControlsFromState();
  }

  function persistActiveWallAdjustments(silent) {
    const w = state.activeEditWall;
    if (!w || !w.hasProjectedPhoto) return;

    if (w.savedRecordId) {
      const res = GW.Storage.updateAdjustmentsById(w.savedRecordId, {
        uv: state.currentUv,
        quad: state.currentQuad
      });
      if (res.ok) {
        renderSavedFacadesList();
  refreshIdbCacheUI();
        if (!silent) {
          dom.matchResult.innerHTML = '<span style="color:#86efac">Perspectiva y encuadre UV actualizados en localStorage para Pared #' + (w.wallIndex + 1) + '.</span>';
        }
      } else if (!silent) {
        dom.matchResult.innerHTML = '<span style="color:#fcd34d">' + escapeHtml(res.error) + '</span>';
      }
      return;
    }

    if (silent) return;

    const compressed = GW.Storage.compressImageToDataUrl(w.originalImage, w.sourcePhotoUrl || state.loadedPhotoUrl);
    if (!compressed.ok) {
      dom.matchResult.innerHTML = '<span style="color:#fca5a5">' + escapeHtml(compressed.error) + '</span>';
      return;
    }
    const midLL = state.projection.xzToLatLon(w.midpoint.x, w.midpoint.z);
    const saveRes = GW.Storage.saveFacade({
      wallUid: w.wallUid,
      buildingId: w.buildingId,
      buildingName: w.building.name,
      rc: w.building.rc || null,
      wallIndex: w.wallIndex,
      midLat: midLL.lat,
      midLon: midLL.lon,
      wallAzimuthDeg: w.azimuthDeg,
      wallLength: w.length,
      uv: GW.UvEditor.normalizeUv(state.currentUv),
      quad: GW.Perspective.normalizeQuad(state.currentQuad),
      imageDataUrl: compressed.dataUrl
    });
    if (saveRes.ok) {
      w.savedRecordId = saveRes.record.id;
      state.appliedSavedWallMap.set(saveRes.record.id, w);
      renderSavedFacadesList();
      dom.matchResult.innerHTML = '<span style="color:#86efac">Fachada, perspectiva y UV guardados en localStorage (~' + compressed.approxKB + ' KB).</span>';
    } else {
      dom.matchResult.innerHTML = '<span style="color:#fcd34d">' + escapeHtml(saveRes.error) + '</span>';
    }
  }

  function applyPhotoToWall(wallEntry, originalImg, savedRecordId, uvConfig, quadConfig, sourcePhotoUrl, maxRectifyDim) {
    if (wallEntry && wallEntry.buildingRecord) {
      if (!wallEntry.buildingRecord.built) wallEntry.buildingRecord.ensureBuilt();
      if (wallEntry.buildingRecord.setLod) wallEntry.buildingRecord.setLod(2);
      sectorStreamer.flushLod1Updates();
    }
    if (!wallEntry || !wallEntry.mesh) return;
    if (wallEntry.hasProjectedPhoto && wallEntry.mesh.material !== wallEntry.defaultMaterial) {
      const oldMat = wallEntry.mesh.material;
      if (oldMat.map) oldMat.map.dispose();
      oldMat.dispose();
    }

    const normalizedUv = GW.UvEditor.normalizeUv(uvConfig || GW.UvEditor.createDefaultUv());
    const normalizedQuad = GW.Perspective.normalizeQuad(quadConfig || GW.Perspective.createDefaultQuad());

    let texSource = originalImg;
    if (GW.Perspective.isQuadActive(normalizedQuad)) {
      const wallAspect = wallEntry.length / Math.max(1, wallEntry.height);
      const rectified = GW.Perspective.rectifyImageToCanvas(originalImg, normalizedQuad, {
        maxDim: maxRectifyDim || 640,
        wallAspect: wallAspect
      });
      if (rectified) texSource = rectified;
    }

    const wallTex = buildTextureFromSource(texSource, normalizedUv);
    wallEntry.mesh.material = new THREE.MeshStandardMaterial({
      map: wallTex,
      roughness: 0.78,
      metalness: 0.04
    });
    wallEntry.hasProjectedPhoto = true;
    if (wallEntry.buildingRecord) wallEntry.buildingRecord.hasCustomPhoto = true;
    wallEntry.originalImage = originalImg;
    wallEntry.uv = normalizedUv;
    wallEntry.quad = normalizedQuad;
    wallEntry.sourcePhotoUrl = sourcePhotoUrl || null;
    wallEntry.savedRecordId = savedRecordId || null;
    if (savedRecordId) state.appliedSavedWallMap.set(savedRecordId, wallEntry);
  }

  function restoreWallDefaultMaterial(wallEntry) {
    if (!wallEntry) return;
    if (wallEntry.hasProjectedPhoto && wallEntry.mesh.material !== wallEntry.defaultMaterial) {
      const oldMat = wallEntry.mesh.material;
      if (oldMat.map) oldMat.map.dispose();
      oldMat.dispose();
    }
    wallEntry.mesh.material = wallEntry.defaultMaterial;
    wallEntry.hasProjectedPhoto = false;
    if (wallEntry.buildingRecord && wallEntry.buildingRecord.walls) {
      wallEntry.buildingRecord.hasCustomPhoto = wallEntry.buildingRecord.walls.some(function (w) { return w.hasProjectedPhoto; });
    }
    wallEntry.originalImage = null;
    wallEntry.uv = null;
    wallEntry.quad = null;
    if (wallEntry.savedRecordId) {
      state.appliedSavedWallMap.delete(wallEntry.savedRecordId);
      wallEntry.savedRecordId = null;
    }
    if (state.activeEditWall === wallEntry) {
      state.activeEditWall = null;
      syncEditorControlsFromState();
    }
  }

  function focusCameraOnWall(wallEntry) {
    if (!wallEntry) return;
    setWalkMode(false);
    const rec = state.buildingMap.get(wallEntry.buildingId);
    const yOffset = rec ? rec.group.position.y : 0;
    const targetX = wallEntry.midpoint.x;
    const targetY = wallEntry.midpoint.y + yOffset;
    const targetZ = wallEntry.midpoint.z;

    const standDist = Math.max(20, Math.min(48, wallEntry.length * 1.45));
    controls.target.set(targetX, targetY, targetZ);
    camera.position.set(
      targetX + wallEntry.normal.x * standDist,
      targetY + 8,
      targetZ + wallEntry.normal.z * standDist
    );
    controls.update();
    selectBuilding(wallEntry.buildingId);
    if (wallEntry.hasProjectedPhoto) bindWallToEditor(wallEntry);
  }

  async function restoreSavedFacadesForWalls(targetWalls) {
    if (!targetWalls || targetWalls.length === 0 || !state.projection) return 0;
    const records = GW.Storage.loadAll();
    let restoredCount = 0;

    for (let i = 0; i < records.length; i++) {
      const rec = records[i];
      const wall = GW.Storage.findMatchingWall(rec, targetWalls, state.projection);
      if (!wall || wall.hasProjectedPhoto || !wall.mesh) continue;
      try {
        const origImg = await loadImageElement(rec.imageDataUrl);
        applyPhotoToWall(wall, origImg, rec.id, rec.uv, rec.quad, rec.imageDataUrl, 640);
        restoredCount++;
      } catch (err) {
        console.warn('[FacadeStorage] Error restaurando fachada guardada:', rec.id, err);
      }
    }
    if (restoredCount > 0) renderSavedFacadesList();
    return restoredCount;
  }

  async function restoreSavedFacadesForCurrentZone() {
    state.appliedSavedWallMap.clear();
    const count = await restoreSavedFacadesForWalls(state.wallCatalog);
    renderSavedFacadesList();
    return count;
  }

  function renderSavedFacadesList() {
    const records = GW.Storage.loadAll();
    const stats = GW.Storage.getStats();
    setPill(dom.storageStatsPill, stats.count + ' · ' + stats.sizeText, stats.count > 0 ? 'pill-ok' : 'pill-idle');

    if (records.length === 0) {
      dom.savedFacadesList.innerHTML = '<span class="muted">Ninguna fachada guardada todavía.</span>';
      return;
    }

    dom.savedFacadesList.innerHTML = '';
    for (let i = 0; i < records.length; i++) {
      const rec = records[i];
      const activeWall = state.appliedSavedWallMap.get(rec.id) ||
        (state.projection ? GW.Storage.findMatchingWall(rec, state.wallCatalog, state.projection) : null);

      const item = document.createElement('div');
      item.className = 'saved-item' + (activeWall ? ' in-zone' : '');

      const thumb = document.createElement('img');
      thumb.className = 'saved-thumb';
      thumb.src = rec.imageDataUrl;
      thumb.alt = rec.buildingName || 'Fachada';

      const meta = document.createElement('div');
      meta.className = 'saved-meta';
      const title = document.createElement('strong');
      title.textContent = (rec.buildingName || 'Edificio') + ' · Pared #' + ((rec.wallIndex || 0) + 1);
      title.title = title.textContent;
      const sub = document.createElement('span');
      const statusLabel = activeWall ? 'En zona' : 'Otra zona';
      const tags = [];
      if (GW.Perspective.isQuadActive(rec.quad)) tags.push('4E');
      if (rec.uv && (
        rec.uv.cropLeft > 0 || rec.uv.cropRight > 0 || rec.uv.cropTop > 0 || rec.uv.cropBottom > 0 ||
        Math.abs((rec.uv.scaleX || 1) - 1) > 0.01 || Math.abs((rec.uv.scaleY || 1) - 1) > 0.01 ||
        Math.abs(rec.uv.offsetX || 0) > 0.005 || Math.abs(rec.uv.offsetY || 0) > 0.005 || rec.uv.flipX
      )) tags.push('UV');
      sub.textContent = GW.Geo.formatCardinal(rec.wallAzimuthDeg || 0) + ' · ' + statusLabel + (tags.length ? ' · ' + tags.join('+') : '');
      meta.appendChild(title);
      meta.appendChild(sub);

      const actions = document.createElement('div');
      actions.className = 'saved-actions';

      const goBtn = document.createElement('button');
      goBtn.className = 'btn-secondary btn-mini';
      goBtn.textContent = activeWall ? 'Editar' : 'Ir';
      goBtn.title = activeWall ? 'Enfocar cámara y editar perspectiva/UV' : 'Cargar la zona de esta fachada';
      goBtn.addEventListener('click', (function (recordRef, wallRef) {
        return function () {
          if (wallRef) {
            focusCameraOnWall(wallRef);
          } else if (Number.isFinite(recordRef.midLat) && Number.isFinite(recordRef.midLon)) {
            dom.latInput.value = recordRef.midLat.toFixed(5);
            dom.lonInput.value = recordRef.midLon.toFixed(5);
            loadZone(recordRef.midLat, recordRef.midLon).then(function () {
              const matchedAfterLoad = state.appliedSavedWallMap.get(recordRef.id);
              if (matchedAfterLoad) focusCameraOnWall(matchedAfterLoad);
            });
          }
        };
      })(rec, activeWall));

      const delBtn = document.createElement('button');
      delBtn.className = 'btn-ghost btn-mini btn-mini-danger';
      delBtn.textContent = '×';
      delBtn.title = 'Eliminar fachada guardada y restaurar pared original';
      delBtn.addEventListener('click', (function (recordRef, wallRef) {
        return function () {
          GW.Storage.removeById(recordRef.id);
          if (wallRef) restoreWallDefaultMaterial(wallRef);
          renderSavedFacadesList();
        };
      })(rec, activeWall));

      actions.appendChild(goBtn);
      actions.appendChild(delBtn);
      item.appendChild(thumb);
      item.appendChild(meta);
      item.appendChild(actions);
      dom.savedFacadesList.appendChild(item);
    }
  }

  const lastShadowCenter = { x: NaN, y: NaN, z: NaN, lx: NaN, ly: NaN, lz: NaN };

  function updateSunLightCenter(cx, cy, cz, forceShadow) {
    // Ajuste en rejilla de texels (2m) para evitar parpadeo (shimmer) y solo refrescar sombras si algo se movió
    const snap = isInGameMode() ? 2.0 : 1.5;
    const sx = Math.round(cx / snap) * snap;
    const sy = Math.round(cy * 2) * 0.5;
    const sz = Math.round(cz / snap) * snap;
    const lx = state.lightDirUnit.x;
    const ly = state.lightDirUnit.y;
    const lz = state.lightDirUnit.z;

    const moved = forceShadow ||
      sx !== lastShadowCenter.x ||
      Math.abs(sy - lastShadowCenter.y) > 0.45 ||
      sz !== lastShadowCenter.z ||
      Math.abs(lx - lastShadowCenter.lx) > 0.002 ||
      Math.abs(ly - lastShadowCenter.ly) > 0.002 ||
      Math.abs(lz - lastShadowCenter.lz) > 0.002;

    if (!moved) return;

    lastShadowCenter.x = sx; lastShadowCenter.y = sy; lastShadowCenter.z = sz;
    lastShadowCenter.lx = lx; lastShadowCenter.ly = ly; lastShadowCenter.lz = lz;

    const dist = 360;
    sunLight.target.position.set(sx, sy, sz);
    sunLight.position.set(sx + lx * dist, sy + ly * dist, sz + lz * dist);
    sunLight.target.updateMatrixWorld();
    perfState.shadowDirty = true;
  }

  function getActiveCoordsForEnvironment() {
    if (state.projection) {
      const pos = getCurrentPlayerPositionXZ();
      return state.projection.xzToLatLon(pos.x, pos.z);
    }
    const lat = parseFloat(dom.latInput.value);
    const lon = parseFloat(dom.lonInput.value);
    return {
      lat: Number.isFinite(lat) ? lat : 38.0848,
      lon: Number.isFinite(lon) ? lon : -0.9440
    };
  }

  function updateClockWeatherHudBadge(decimalHour) {
    const timeStr = GW.Sources.LiveWeather.formatHourHHMM(decimalHour);
    const w = state.currentWeather || {};
    const icon = w.icon || '☀️';
    const tempTxt = Number.isFinite(w.temperatureC) ? (w.temperatureC + '°C') : '';
    const desc = w.label || 'Despejado';
    const clockBadgeStr = timeStr + (state.syncSystemTime ? ' (Sistema)' : ' (Manual)') +
      ' · ' + icon + ' ' + (tempTxt ? (tempTxt + ' ') : '') + desc;
    if (dom.hudClockWeather) dom.hudClockWeather.textContent = clockBadgeStr;
    if (dom.startClockPill) dom.startClockPill.textContent = clockBadgeStr;
  }

  function renderWeatherUI() {
    const w = state.currentWeather || {};
    const icon = w.icon || '☀️';
    const tempTxt = Number.isFinite(w.temperatureC) ? (w.temperatureC + ' °C') : '—';
    const humTxt = Number.isFinite(w.humidityPct) ? (w.humidityPct + '%') : '—';
    const pillTxt = icon + ' ' + (Number.isFinite(w.temperatureC) ? (w.temperatureC + '°C · ') : '') + (w.label || 'Despejado');
    setPill(dom.statusWeather, pillTxt, w.source === 'Open-Meteo' ? 'pill-ok' : 'pill-idle');

    if (dom.weatherLiveCard) {
      dom.weatherLiveCard.innerHTML =
        '<div class="kv"><span>Estado</span><strong>' + icon + ' ' + escapeHtml(w.label || 'Despejado') + '</strong></div>' +
        '<div class="kv"><span>Temperatura / Humedad</span><strong>' + escapeHtml(tempTxt) + ' · ' + escapeHtml(humTxt) + '</strong></div>' +
        '<div class="kv"><span>Nubosidad / Viento</span><strong>' + (w.cloudPct || 0) + '% · ' + (w.windSpeedKmh || 0) + ' km/h</strong></div>' +
        '<div class="kv"><span>Fuente</span><strong>' + escapeHtml(w.source || 'Open-Meteo') + '</strong></div>';
    }
  }

  async function refreshLiveWeather(lat, lon, force) {
    if (state.weatherMode !== 'live') {
      state.currentWeather = GW.Sources.LiveWeather.createPresetWeather(state.weatherMode);
      weatherSystem.applyWeather(state.currentWeather);
      if (sectorStreamer.syncSurfaceWeatherPreset) sectorStreamer.syncSurfaceWeatherPreset(state.currentWeather, true);
      renderWeatherUI();
      updateSunPosition(state.syncSystemTime ? null : parseFloat(dom.sunHour.value));
      return;
    }

    const now = Date.now();
    const prev = state.lastWeatherCoords;
    if (!force && prev.lat !== null && prev.lon !== null) {
      const dLat = Math.abs(lat - prev.lat);
      const dLon = Math.abs(lon - prev.lon);
      if (dLat < 0.022 && dLon < 0.022 && (now - state.lastWeatherFetchAt) < 10 * 60 * 1000) {
        return;
      }
    }

    state.lastWeatherCoords = { lat: lat, lon: lon };
    state.lastWeatherFetchAt = now;
    setPill(dom.statusWeather, 'Consultando...', 'pill-loading');

    try {
      const liveW = await GW.Sources.LiveWeather.fetchCurrentWeather(lat, lon);
      if (state.weatherMode !== 'live') return;
      state.currentWeather = liveW;
      weatherSystem.applyWeather(liveW);
      if (sectorStreamer.syncSurfaceWeatherPreset) sectorStreamer.syncSurfaceWeatherPreset(liveW, force);
      renderWeatherUI();
      updateSunPosition(state.syncSystemTime ? null : parseFloat(dom.sunHour.value));
    } catch (err) {
      console.warn('[LiveWeather] Error consultando Open-Meteo:', err);
      setPill(dom.statusWeather, 'Sin conexión', 'pill-warn');
      if (dom.weatherLiveCard) {
        dom.weatherLiveCard.innerHTML = '<span class="muted">No se pudo leer Open-Meteo; manteniendo clima actual.</span>';
      }
    }
  }

  function updateSunPosition(manualHourOrNull) {
    const nowDate = new Date();
    const coords = getActiveCoordsForEnvironment();
    const useSystem = state.syncSystemTime && !Number.isFinite(manualHourOrNull);

    const solar = GW.Sources.LiveWeather.computeAstronomicalSun(
      nowDate,
      coords.lat,
      coords.lon,
      useSystem ? null : manualHourOrNull
    );

    const timeStr = GW.Sources.LiveWeather.formatHourHHMM(solar.localHour);
    dom.sunHourVal.textContent = timeStr + (state.syncSystemTime ? ' (Sistema)' : ' (Manual)');
    if (useSystem) {
      dom.sunHour.value = solar.localHour.toFixed(2);
    }

    state.sunDirUnit.copy(solar.sunDir);
    const w = state.currentWeather || {};
    const cloud = Number.isFinite(w.cloudCover) ? w.cloudCover : 0.2;
    const rain = Number.isFinite(w.rainIntensity) ? w.rainIntensity : 0;
    const fog = Number.isFinite(w.fogFactor) ? w.fogFactor : 0;

    // De día la luz direccional viene del Sol real; de noche de la Luna (con elevación mínima para sombras limpias)
    const isNight = solar.elevationDeg < -1.5;
    if (isNight) {
      state.lightDirUnit.copy(solar.moonDir);
    } else {
      state.lightDirUnit.copy(solar.sunDir);
      if (state.lightDirUnit.y < 0.08) {
        state.lightDirUnit.y = 0.08;
        state.lightDirUnit.normalize();
      }
    }

    const skyInfo = skyDome.updateSun(state.sunDirUnit, solar, w);
    state.lastHorizonColor.copy(skyInfo.horizon);
    scene.background = skyInfo.horizon.clone();
    syncActiveFog();

    // Atenuación realista de la luz solar según nubosidad, lluvia y niebla
    const day = solar.daylight;
    const nightAmt = solar.nightIntensity;
    const weatherAtten = Math.max(0.22, 1.0 - cloud * 0.58 - rain * 0.32 - fog * 0.25);

    if (isNight) {
      state.baseSunIntensity = 0.24 * (1.0 - cloud * 0.45);
      sunLight.color.setHex(0x8fb4e8); // luz lunar fría
    } else {
      state.baseSunIntensity = (0.24 + day * 1.38) * weatherAtten;
      const sunSat = Math.max(0.06, (0.85 - day * 0.55) * (1.0 - cloud * 0.65));
      sunLight.color.setHSL(0.09 + day * 0.03, sunSat, 0.68 + day * 0.28);
    }
    state.baseHemiIntensity = (0.24 + day * 0.54) * (1.0 - rain * 0.28);

    sunLight.intensity = state.baseSunIntensity;
    hemiLight.intensity = state.baseHemiIntensity;
    hemiLight.color.copy(skyInfo.top).lerp(new THREE.Color(0xffffff), 0.32);
    renderer.toneMappingExposure = 0.90 + day * 0.16 - rain * 0.08;

    sectorStreamer.setNightIntensity(nightAmt);
    sectorStreamer.setSunLightParams(state.lightDirUnit, skyInfo.horizon, sunLight.color);
    if (state.trafficCtrl && state.trafficCtrl.setNightIntensity) {
      state.trafficCtrl.setNightIntensity(nightAmt);
    }
    vehicleController.setNightIntensity(nightAmt);

    refreshEnvironmentReflections(state.sunDirUnit, solar, w);
    updateClockWeatherHudBadge(solar.localHour);

    if (state.driveMode) {
      updateSunLightCenter(vehicleController.pos.x, vehicleController.pos.y, vehicleController.pos.z);
    } else if (state.walkMode) {
      updateSunLightCenter(fpsController.pos.x, fpsController.pos.y, fpsController.pos.z);
    } else {
      updateSunLightCenter(controls.target.x, controls.target.y, controls.target.z);
    }
  }

  let activeLoadSeq = 0;

  function disposeWorldRootObjectSafe(rootObj) {
    if (!rootObj) return;
    const texSlots = ['map', 'normalMap', 'roughnessMap', 'bumpMap', 'emissiveMap', 'alphaMap', 'metalnessMap'];
    rootObj.traverse(function (obj) {
      if (obj.geometry && (!obj.geometry.userData || !obj.geometry.userData.shared)) {
        obj.geometry.dispose();
      }
      if (obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (let i = 0; i < mats.length; i++) {
          const m = mats[i];
          if (!m || (m.userData && m.userData.shared)) continue;
          for (let s = 0; s < texSlots.length; s++) {
            const t = m[texSlots[s]];
            if (t && (!t.userData || !t.userData.shared)) t.dispose();
          }
          m.dispose();
        }
      }
    });
  }

  function clearWorld(preserveStats) {
    // 1. Cancelar al instante cualquier descarga/streaming/cola de la zona anterior y purgar sectores + caché VRAM/RAM
    sectorStreamer.cancelAndPurgeAll(Boolean(preserveStats));
    viewOptimizer.clearPendingQueue();

    // 2. Limpiar vehículo del jugador, humo, ruta GPS y tráfico/peatones (incluyendo su textura de sombra)
    vehicleController.exitVehicle(true);
    state.driveMode = false;
    gpsNavigator.clearRoute();
    gpsNavigator.setWorldData(null, null, [], []);

    if (state.trafficCtrl && state.trafficCtrl.group) {
      worldRoot.remove(state.trafficCtrl.group);
      disposeWorldRootObjectSafe(state.trafficCtrl.group);
    }
    if (state.highlightMesh) {
      worldRoot.remove(state.highlightMesh);
      state.highlightMesh.geometry.dispose();
      state.highlightMesh.material.dispose();
      state.highlightMesh = null;
    }
    clearCameraVisual();

    // 3. Barrido de seguridad: garantizar worldRoot 100% vacío antes de cargar la nueva zona
    while (worldRoot.children.length > 0) {
      const stray = worldRoot.children[worldRoot.children.length - 1];
      worldRoot.remove(stray);
      disposeWorldRootObjectSafe(stray);
    }

    // 4. Vaciar rejillas de colisión, minimapa y catálogos en memoria
    if (fpsController.clearWorldData) fpsController.clearWorldData();
    if (vehicleController.clearWorldData) vehicleController.clearWorldData();
    fpsHud.setWorldData(null, [], [], new Map(), { loaded: [], loading: [] });

    state.projection = null;
    state.elevationSampler = null;
    state.trafficCtrl = null;
    state.trafficNetworkDirty = false;
    state.playerGridsDirty = true;
    state.gpsGraphDirty = true;
    state.buildingsData = [];
    state.streetsData = [];
    state.wallCatalog = [];
    state.wallMap.clear();
    state.buildingMap.clear();
    state.appliedSavedWallMap.clear();
    state.selectedBuilding = null;
    state.activeEditWall = null;
    syncEditorControlsFromState();

    // Resetear estadísticas visibles y liberar listas internas de Three.js
    dom.statBuildings.textContent = '0';
    dom.statWalls.textContent = '0';
    dom.statStreets.textContent = '0';
    dom.statTrees.textContent = '0';
    dom.statVehicles.textContent = '0';
    dom.statPedestrians.textContent = '0';
    dom.statBoats.textContent = '0';
    dom.statSectors.textContent = '0';
    if (!preserveStats && dom.statUnloaded) dom.statUnloaded.textContent = '0';

    // 5. Purgar cachés de texturas procedurales de fachadas (worldRoot está vacío) y teselas DEM antiguas
    if (GW.Builders && GW.Builders.ProceduralFacades && GW.Builders.ProceduralFacades.purgeAll) {
      GW.Builders.ProceduralFacades.purgeAll();
    }
    if (!preserveStats && GW.Sources && GW.Sources.IgnRelieve && GW.Sources.IgnRelieve.clearTileCache) {
      GW.Sources.IgnRelieve.clearTileCache();
    }
    if (renderer && renderer.renderLists && renderer.renderLists.dispose) {
      renderer.renderLists.dispose();
    }
    refreshGpuMemoryUI();
  }

  async function loadZone(lat, lon, optsOrRadius, maybeOpts) {
    const myLoadSeq = ++activeLoadSeq;
    const options = (typeof optsOrRadius === 'object' && optsOrRadius !== null) ? optsOrRadius : (maybeOpts || {});
    const radius = GW.CONFIG.CHUNK_RADIUS_METERS || 140;
    if (state.driveMode && !options.keepDriveMode) {
      setWalkMode(false);
    }
    if (!options.silentRecenter) {
      dom.loadingOverlay.classList.remove('hidden');
      dom.loadingText.textContent = options.placeLabel
        ? ('Viajando a ' + options.placeLabel + '...')
        : 'Cargando zona inicial y preparando streaming infinito...';
      if (dom.loadingProgressFill) dom.loadingProgressFill.style.width = '10%';
      if (dom.loadPillDem) setPill(dom.loadPillDem, 'DEM...', 'pill-loading');
      if (dom.loadPillOrto) setPill(dom.loadPillOrto, 'Orto...', 'pill-loading');
      if (dom.loadPillOsm) setPill(dom.loadPillOsm, 'OSM...', 'pill-loading');
      if (dom.loadPillCat) setPill(dom.loadPillCat, 'Catastro...', 'pill-loading');
    }

    setPill(dom.statusCatastro, 'Cargando...', 'pill-loading');
    setPill(dom.statusRelieve, 'Cargando...', 'pill-loading');
    setPill(dom.statusOrtofoto, 'Cargando...', 'pill-loading');
    setPill(dom.statusOsm, 'Cargando...', 'pill-loading');
    setPill(dom.statusHydrology, 'Analizando...', 'pill-loading');
    setPill(dom.statusStreaming, 'Iniciando sector (0,0)...', 'pill-loading');

    clearWorld(Boolean(options.silentRecenter));

    dom.camLat.value = (lat - 0.00025).toFixed(5);
    dom.camLon.value = lon.toFixed(5);

    // Sincronizar flags de capas antes de montar el primer sector
    sectorStreamer.layerFlags = {
      terrain: dom.layerTerrain.checked,
      water: dom.layerWater.checked,
      bridges: dom.layerBridges.checked,
      boats: dom.layerBoats.checked,
      buildings: dom.layerBuildings.checked,
      pnoaRoofs: dom.layerPnoaRoofs.checked,
      roofs3d: dom.layer3dRoofs.checked,
      streets: dom.layerStreets.checked,
      trees: dom.layerTrees.checked,
      furniture: dom.layerFurniture.checked,
      wireframe: dom.layerWireframe.checked
    };

    const originSec = await sectorStreamer.resetAndLoadOrigin(lat, lon, radius, {
      useCorsRelay: dom.useCorsRelay.checked,
      useOvertureBuildings: dom.useOvertureBuildings.checked,
      graphicsQuality: dom.graphicsQualitySelect.value,
      autoStreamEnabled: dom.autoStreamSectors.checked,
      usePersistentCache: dom.usePersistentCache.checked,
      smartViewEnabled: dom.smartViewOpt.checked,
      reliefExaggeration: parseFloat(dom.reliefScale.value),
      preserveStats: Boolean(options.silentRecenter),
      viewOpts: {
        mode: getActiveViewMode(),
        drawDistance: viewOptimizer.getEffectiveDrawDistance(getActiveViewMode())
      }
    });

    if (myLoadSeq !== activeLoadSeq) return;

    if (originSec) {
      const m = originSec.meta;
      const es = sectorStreamer.compositeSampler;
      setPill(
        dom.statusRelieve,
        es.sourceName + ' (' + Math.round(es.minElevation) + '–' + Math.round(es.maxElevation) + 'm)',
        m.relieveOk ? 'pill-ok' : 'pill-warn'
      );
      const idbTag = m.fromIdbCache ? ' · ⚡IDB' : '';
      setPill(dom.statusOrtofoto, m.ortoSource + idbTag, m.ortoHasData ? 'pill-ok' : 'pill-warn');
      setPill(
        dom.statusCatastro,
        m.catSource + ' (' + originSec.buildings.length + ')' + idbTag,
        originSec.buildings.length > 0 ? 'pill-ok' : 'pill-err'
      );
      setPill(
        dom.statusOsm,
        m.osmOk ? ('OSM (' + originSec.streets.length + ' vías)' + idbTag) : 'Error Overpass',
        m.osmOk ? 'pill-ok' : 'pill-err'
      );
      const structParts = [];
      if (m.bridgeCount > 0) structParts.push(m.bridgeCount + ' puent.');
      if (m.pierCount > 0) structParts.push(m.pierCount + ' muell.');
      if (m.boatCount > 0) structParts.push(m.boatCount + ' barc.');
      const hydroTxt = (m.hydroSummary || 'Seco') + (structParts.length > 0 ? (' · ' + structParts.join(', ')) : '');
      setPill(
        dom.statusHydrology,
        hydroTxt,
        (m.hasWater || m.hasBeach || structParts.length > 0) ? 'pill-ok' : 'pill-idle'
      );
    }

    // En vista Órbita NO cargamos ni simulamos coches ni peatones (carga inmediata y máxima fluidez).
    // Se inicializan automáticamente en cuanto entras en "Jugar 1ª Persona" o "Conducir".
    updateSunPosition(state.syncSystemTime ? null : parseFloat(dom.sunHour.value));
    refreshLiveWeather(lat, lon, !options.silentRecenter);
    dom.statVehicles.textContent = '0';
    dom.statPedestrians.textContent = '0';

    const restoredCount = await restoreSavedFacadesForCurrentZone();
    if (myLoadSeq !== activeLoadSeq) return;
    if (restoredCount > 0) {
      dom.matchResult.innerHTML =
        '<span style="color:#86efac">Se restauraron automáticamente <strong>' +
        restoredCount + '</strong> fachada(s) con perspectiva y encuadre UV desde localStorage.</span>';
    }

    if (options.forceOrbitMode && (state.walkMode || state.driveMode)) {
      setWalkMode(false);
    }

    if (options.startInDriveMode) {
      enterDriveMode({
        nearX: 0,
        nearZ: 0,
        resetToDefault: true
      }, 'Vehículo listo en la calle · WASD Conducir · V Cabina · G Bajar');
    } else if (options.keepDriveMode) {
      enterDriveMode({
        x: 0,
        z: 0,
        yaw: Number.isFinite(options.keepCarYaw) ? options.keepCarYaw : 0,
        initialSpeed: Number.isFinite(options.keepSpeed) ? options.keepSpeed : 0
      });
    } else if (options.startInWalkMode || options.keepWalkMode || state.walkMode) {
      if (Number.isFinite(options.keepYaw)) fpsController.yaw = options.keepYaw;
      setWalkMode(true, { x: 0, z: 0, preserveYaw: Number.isFinite(options.keepYaw) });
    } else {
      const centerY = state.elevationSampler ? state.elevationSampler.getSceneY(0, 0) : 0;
      if (options.keepOrbitOffset) {
        controls.target.set(0, centerY + 8, 0);
        camera.position.set(
          options.keepOrbitOffset.x,
          Math.max(centerY + 18, centerY + 8 + options.keepOrbitOffset.y),
          options.keepOrbitOffset.z
        );
      } else {
        controls.target.set(0, centerY + 8, 0);
        camera.position.set(radius * 0.85, centerY + radius * 0.80, radius * 0.95);
      }
      controls.update();
      updateSunLightCenter(controls.target.x, controls.target.y, controls.target.z);
    }

    if (dom.loadingProgressFill) dom.loadingProgressFill.style.width = '100%';
    refreshGpuMemoryUI();
    dom.loadingOverlay.classList.add('hidden');
  }

  function selectBuilding(buildingId, clickedWallUid) {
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

    let customCount = 0;
    for (let i = 0; i < rec.walls.length; i++) {
      if (rec.walls[i].hasProjectedPhoto) customCount++;
    }

    const curStyle = rec.styleInfo || { type: 'residential', typeLabel: 'Edificio Residencial', variantIdx: 0, variantName: 'Clásico' };
    const typeOptions = GW.Builders.ProceduralFacades.getTypeCatalogList().map(function (t) {
      const sel = t.type === curStyle.type ? ' selected' : '';
      return '<option value="' + t.type + '"' + sel + '>' + escapeHtml(t.label) + '</option>';
    }).join('');

    dom.buildingInfo.innerHTML =
      '<div class="kv"><span>Edificio</span><strong>' + escapeHtml(b.name) + '</strong></div>' +
      '<div class="kv"><span>Tipología</span><strong>' + escapeHtml(curStyle.typeLabel) + '</strong></div>' +
      '<div class="kv"><span>Estilo procedural</span><strong>' + escapeHtml(curStyle.variantName) + '</strong></div>' +
      '<div class="kv"><span>Cubierta 3D</span><strong>' + escapeHtml(rec.roof3dLabel || 'Azotea') + '</strong></div>' +
      '<div class="kv"><span>Fuente</span><strong>' + (b.source === 'catastro' ? 'Catastro INSPIRE' : 'OpenStreetMap') + '</strong></div>' +
      '<div class="kv"><span>Ref. Catastral</span><strong>' + (b.rc || 'No disponible') + '</strong></div>' +
      '<div class="kv"><span>Plantas / Altura</span><strong>' + b.floors + ' plantas (' + b.heightMeters.toFixed(1) + ' m)</strong></div>' +
      '<div class="kv"><span>Superficie planta</span><strong>' + b.areaM2 + ' m²</strong></div>' +
      '<div class="kv"><span>Fachadas / Patios</span><strong>' + rec.walls.length + ' paredes (' + customCount + ' con foto) · ' + b.holes.length + ' patios</strong></div>' +
      '<div class="kv"><span>Coordenadas</span><strong>' + b.centroid.lat.toFixed(5) + ', ' + b.centroid.lon.toFixed(5) + '</strong></div>' +
      '<div class="style-override-row">' +
        '<select id="buildingStyleOverrideSelect" title="Cambiar tipo arquitectónico procedural en vivo">' + typeOptions + '</select>' +
        '<button id="cycleBuildingVariantBtn" class="btn-secondary btn-mini" title="Probar siguiente variante visual de esta tipología">Variante ↻</button>' +
      '</div>' +
      '<div class="btn-row" style="margin-top:6px"><button id="routeToSelectedBuildingBtn" class="btn-primary btn-mini">Navegar aquí (GPS)</button></div>';

    const styleSel = document.getElementById('buildingStyleOverrideSelect');
    const varBtn = document.getElementById('cycleBuildingVariantBtn');
    if (styleSel && rec.setProceduralStyle) {
      styleSel.addEventListener('change', function () {
        rec.setProceduralStyle(styleSel.value, 0);
        if (!rec.built) { rec.ensureBuilt(); if (rec.setLod) rec.setLod(2); }
        sectorStreamer.flushLod1Updates();
        selectBuilding(b.id, null);
      });
    }
    if (varBtn && rec.setProceduralStyle) {
      varBtn.addEventListener('click', function () {
        const nextVar = (rec.styleInfo ? rec.styleInfo.variantIdx : 0) + 1;
        rec.setProceduralStyle(rec.styleInfo ? rec.styleInfo.type : 'residential', nextVar);
        if (!rec.built) { rec.ensureBuilt(); if (rec.setLod) rec.setLod(2); }
        sectorStreamer.flushLod1Updates();
        selectBuilding(b.id, null);
      });
    }
    const routeBtn = document.getElementById('routeToSelectedBuildingBtn');
    if (routeBtn) {
      routeBtn.addEventListener('click', function () {
        startGpsRouteTo(b.centroid.x, b.centroid.z, b.name);
        if (!isInGameMode()) setWalkMode(true);
      });
    }

    dom.aimAtSelectedBtn.disabled = false;
    dom.useCatastroPhotoBtn.disabled = !b.fotoFachadaUrl;
    if (dom.usePanoramaxPhotoBtn) dom.usePanoramaxPhotoBtn.disabled = false;
    if (dom.panoramaxThumbsRow) { dom.panoramaxThumbsRow.innerHTML = ''; dom.panoramaxThumbsRow.classList.add('hidden'); }

    if (clickedWallUid) {
      const clickedWall = state.wallMap.get(clickedWallUid);
      if (clickedWall && clickedWall.hasProjectedPhoto) bindWallToEditor(clickedWall);
    }
  }

  function setFacadePhotoFromUrl(url) {
    state.loadedPhotoUrl = url;
    state.activeEditWall = null;
    state.currentUv = GW.UvEditor.createDefaultUv();
    state.currentQuad = GW.Perspective.createDefaultQuad();
    dom.keystoneV.value = 0;
    dom.keystoneVVal.textContent = '0%';
    dom.keystoneH.value = 0;
    dom.keystoneHVal.textContent = '0%';

    loadImageElement(url).then(
      function (img) {
        state.loadedOriginalImage = img;
        syncEditorControlsFromState();
      },
      function () {
        dom.matchResult.innerHTML = '<span style="color:#fca5a5">No se pudo cargar la foto remota (CORS o RC sin foto en Catastro). Puedes cargar una foto local desde tu equipo.</span>';
      }
    );
  }

  function generateSampleFacadeDataUrl() {
    const c = document.createElement('canvas');
    c.width = 640;
    c.height = 512;
    const ctx = c.getContext('2d');

    const sky = ctx.createLinearGradient(0, 0, 0, 512);
    sky.addColorStop(0, '#60a5fa');
    sky.addColorStop(0.75, '#bfdbfe');
    sky.addColorStop(0.76, '#475569');
    sky.addColorStop(1, '#334155');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 640, 512);

    const q = [
      { x: 110, y: 45 },
      { x: 530, y: 45 },
      { x: 595, y: 465 },
      { x: 45, y: 465 }
    ];
    const H = GW.Perspective.solveUnitSquareToQuad(q[0].x, q[0].y, q[1].x, q[1].y, q[2].x, q[2].y, q[3].x, q[3].y);

    function poly(uvPts, fill, stroke) {
      ctx.beginPath();
      for (let i = 0; i < uvPts.length; i++) {
        const p = GW.Perspective.applyHomography(H, uvPts[i][0], uvPts[i][1]);
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
      ctx.closePath();
      if (fill) { ctx.fillStyle = fill; ctx.fill(); }
      if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 2; ctx.stroke(); }
    }

    poly([[0, 0], [1, 0], [1, 1], [0, 1]], '#e5cca9', '#9c7c57');
    poly([[0, 0.74], [1, 0.74], [1, 1], [0, 1]], '#bfa07a', '#8c6e4b');

    for (let row = 0; row < 3; row++) {
      const v0 = 0.08 + row * 0.22;
      const v1 = v0 + 0.14;
      for (let col = 0; col < 3; col++) {
        const u0 = 0.10 + col * 0.30;
        const u1 = u0 + 0.20;
        poly([[u0 - 0.02, v0 - 0.015], [u1 + 0.02, v0 - 0.015], [u1 + 0.02, v1 + 0.015], [u0 - 0.02, v1 + 0.015]], '#4a6552');
        poly([[u0, v0], [u1, v0], [u1, v1], [u0, v1]], '#1e2f42', '#f8fafc');
      }
    }
    poly([[0.40, 0.79], [0.60, 0.79], [0.60, 1.0], [0.40, 1.0]], '#3e2723', '#e2c7a4');
    return c.toDataURL('image/jpeg', 0.92);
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
    const sourceImg = getActiveOriginalImage();
    let appliedMsg = 'Carga una foto para texturizar esta pared.';
    let appliedColor = '#cbd5e1';

    if (sourceImg) {
      const uvToUse = GW.UvEditor.normalizeUv(state.currentUv);
      const quadToUse = GW.Perspective.normalizeQuad(state.currentQuad);
      let savedId = null;

      if (dom.autoSaveFacades.checked) {
        const compressed = GW.Storage.compressImageToDataUrl(sourceImg, state.loadedPhotoUrl);
        if (compressed.ok) {
          const midLL = state.projection.xzToLatLon(w.midpoint.x, w.midpoint.z);
          const saveRes = GW.Storage.saveFacade({
            wallUid: w.wallUid,
            buildingId: w.buildingId,
            buildingName: w.building.name,
            rc: w.building.rc || null,
            wallIndex: w.wallIndex,
            midLat: midLL.lat,
            midLon: midLL.lon,
            wallAzimuthDeg: w.azimuthDeg,
            wallLength: w.length,
            camLat: camLat,
            camLon: camLon,
            camAzimuthDeg: azimuthDeg,
            fovDeg: fovDeg,
            uv: uvToUse,
            quad: quadToUse,
            imageDataUrl: compressed.dataUrl
          });
          if (saveRes.ok) {
            savedId = saveRes.record.id;
            appliedMsg = 'Foto proyectada y guardada (~' + compressed.approxKB + ' KB). Arrastra las 4 esquinas o abre "Editor grande" para rectificar perspectiva.';
            appliedColor = '#86efac';
          } else {
            appliedMsg = 'Foto proyectada (no guardada: ' + saveRes.error + ')';
            appliedColor = '#fcd34d';
          }
        } else {
          appliedMsg = 'Foto proyectada (sin persistencia: ' + compressed.error + ')';
          appliedColor = '#fcd34d';
        }
      } else {
        appliedMsg = 'Foto proyectada. Puedes ajustar perspectiva 4 esquinas y UV en vivo.';
        appliedColor = '#86efac';
      }

      applyPhotoToWall(w, sourceImg, savedId, uvToUse, quadToUse, state.loadedPhotoUrl, 640);
      bindWallToEditor(w);
      renderSavedFacadesList();
    }

    selectBuilding(w.buildingId);

    dom.matchResult.innerHTML =
      '<div class="kv"><span>Pared detectada</span><strong>#' + (w.wallIndex + 1) + ' (' + escapeHtml(w.building.name) + ')</strong></div>' +
      '<div class="kv"><span>Orientación pared</span><strong>' + GW.Geo.formatCardinal(match.wallAzimuthDeg) + '</strong></div>' +
      '<div class="kv"><span>Distancia cámara</span><strong>' + match.distanceMeters.toFixed(1) + ' m</strong></div>' +
      '<div class="kv"><span>Ángulo incidencia</span><strong>' + match.incidenceAngleDeg.toFixed(1) + '°</strong></div>' +
      '<div class="kv"><span>Dimensiones pared</span><strong>' + w.length.toFixed(1) + 'm × ' + w.height.toFixed(1) + 'm</strong></div>' +
      '<div class="kv"><span>Confianza</span><strong>' + match.confidence + '%</strong></div>' +
      '<div style="margin-top:6px;color:' + appliedColor + ';font-weight:600">' + appliedMsg + '</div>';
  }

  // =========================================================================
  // Interacción 3D en Modo Órbita
  // =========================================================================
  renderer.domElement.addEventListener('pointerdown', function (e) {
    pointerDownPos = { x: e.clientX, y: e.clientY };
  });

  window.addEventListener('pointermove', function (e) {
    if (state.startMenuOpen || isInGameMode() || !state.projection || sectorStreamer.terrainMeshes.length === 0 || !dom.perspectiveModal.classList.contains('hidden') || !dom.gpsMapModal.classList.contains('hidden')) return;
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(sectorStreamer.terrainMeshes, false);
    if (hits.length > 0) {
      const p = hits[0].point;
      const ll = state.projection.xzToLatLon(p.x, p.z);
      const elev = state.elevationSampler.getRawElevation(p.x, p.z);
      const tSurf = sectorStreamer.queryTerrainSurface ? sectorStreamer.queryTerrainSurface(p.x, p.z) : null;
      const swH = sectorStreamer.querySurfaceWeather ? sectorStreamer.querySurfaceWeather(p.x, p.z) : null;
      const swTagH = (swH && swH.kind !== 'dry') ? (' · ' + swH.label) : '';
      dom.hudCoords.textContent = 'Lat: ' + ll.lat.toFixed(5) + ' | Lon: ' + ll.lon.toFixed(5) + ' | Alt: ' + elev.toFixed(1) + ' m' + (tSurf ? (' | ' + tSurf.label) : '') + swTagH;
    }
  });

  window.addEventListener('pointerup', function (e) {
    if (state.startMenuOpen || isInGameMode() || !dom.perspectiveModal.classList.contains('hidden') || !dom.gpsMapModal.classList.contains('hidden')) return;

    const moved = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
    if (moved > 5 || e.button !== 0 || e.target !== renderer.domElement) return;

    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);

    if (state.pickingGpsDest && sectorStreamer.terrainMeshes.length > 0) {
      const gHits = raycaster.intersectObjects(sectorStreamer.terrainMeshes, false);
      if (gHits.length > 0) {
        const p = gHits[0].point;
        state.pickingGpsDest = false;
        dom.pickGpsDestBtn.textContent = 'Marcar en 3D';
        ensureGpsGraphReady();
        const snap = gpsNavigator._snapToNearestSegment(p.x, p.z, 'walk');
        const label = (snap && snap.seg && snap.seg.name) ? snap.seg.name : 'Destino 3D';
        startGpsRouteTo(p.x, p.z, label);
      }
      return;
    }

    if (state.pickingCameraPos && sectorStreamer.terrainMeshes.length > 0) {
      const tHits = raycaster.intersectObjects(sectorStreamer.terrainMeshes, false);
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

    if (sectorStreamer.buildingGroups.length > 0) {
      const hits = raycaster.intersectObjects(sectorStreamer.buildingGroups, true);
      if (hits.length > 0) {
        const ud = hits[0].object.userData || {};
        if (ud.buildingId) {
          let pickedWallUid = ud.wallUid || null;
          if (!pickedWallUid && ud.isBatchedWalls && ud.faceToWallUid && hits[0].faceIndex != null) {
            pickedWallUid = ud.faceToWallUid[Math.floor(hits[0].faceIndex / 2)] || null;
          }
          selectBuilding(ud.buildingId, pickedWallUid);
        } else if (ud.isLod1 && ud.buildingIds && hits[0].instanceId != null) {
          const pickedId = ud.buildingIds[hits[0].instanceId];
          if (pickedId) selectBuilding(pickedId, null);
        }
      }
    }
  });

  // =========================================================================
  // Interacción sobre Vista Previa Lateral y Modal Perspectiva
  // =========================================================================
  let isDraggingUvPreview = false;
  let uvDragStart = { x: 0, y: 0, ox: 0, oy: 0 };

  dom.facadePreviewBox.addEventListener('pointerdown', function (e) {
    if (!getActiveOriginalImage() || !lastSidebarMetrics) return;
    if (state.previewMode === 'perspective') {
      const idx = GW.Perspective.hitTestCorner(dom.facadeCropCanvas, lastSidebarMetrics, e.clientX, e.clientY, 18);
      if (idx >= 0) {
        activeDragCornerSidebar = idx;
        dom.facadePreviewBox.classList.add('dragging');
        redrawSidebarPreview();
        e.preventDefault();
      }
    } else {
      isDraggingUvPreview = true;
      dom.facadePreviewBox.classList.add('dragging');
      uvDragStart = { x: e.clientX, y: e.clientY, ox: state.currentUv.offsetX, oy: state.currentUv.offsetY };
      e.preventDefault();
    }
  });

  window.addEventListener('pointermove', function (e) {
    if (activeDragCornerSidebar >= 0 && lastSidebarMetrics) {
      const np = GW.Perspective.clientToNormPoint(dom.facadeCropCanvas, lastSidebarMetrics, e.clientX, e.clientY);
      const nextQuad = GW.Perspective.cloneQuad(state.currentQuad);
      nextQuad[activeDragCornerSidebar] = np;
      if (GW.Perspective.isConvexQuad(nextQuad)) {
        state.currentQuad = nextQuad;
        syncEditorControlsFromState();
        applyLivePerspectiveToActiveWall(320);
      }
      return;
    }

    if (isDraggingUvPreview && lastSidebarMetrics) {
      const rect = dom.facadeCropCanvas.getBoundingClientRect();
      const scaleXCanvas = dom.facadeCropCanvas.width / Math.max(1, rect.width);
      const scaleYCanvas = dom.facadeCropCanvas.height / Math.max(1, rect.height);
      const dxPx = (e.clientX - uvDragStart.x) * scaleXCanvas;
      const dyPx = (e.clientY - uvDragStart.y) * scaleYCanvas;

      const du = dxPx / Math.max(20, lastSidebarMetrics.drawW);
      const dv = -dyPx / Math.max(20, lastSidebarMetrics.drawH);

      state.currentUv = GW.UvEditor.normalizeUv(Object.assign({}, state.currentUv, {
        offsetX: uvDragStart.ox + du,
        offsetY: uvDragStart.oy + dv
      }));
      syncEditorControlsFromState();
      applyLiveUvToActiveWall();
    }
  });

  window.addEventListener('pointerup', function () {
    if (activeDragCornerSidebar >= 0) {
      activeDragCornerSidebar = -1;
      dom.facadePreviewBox.classList.remove('dragging');
      syncEditorControlsFromState();
      applyLivePerspectiveToActiveWall(640);
      if (dom.autoSaveFacades.checked) persistActiveWallAdjustments(true);
    }
    if (isDraggingUvPreview) {
      isDraggingUvPreview = false;
      dom.facadePreviewBox.classList.remove('dragging');
      if (dom.autoSaveFacades.checked) persistActiveWallAdjustments(true);
    }
  });

  function openPerspectiveModal() {
    if (!getActiveOriginalImage()) {
      dom.matchResult.innerHTML = '<span style="color:#fcd34d">Carga primero una foto de fachada para abrir el editor de perspectiva.</span>';
      return;
    }
    setPreviewMode('perspective');
    dom.perspectiveModal.classList.remove('hidden');
    redrawPerspectiveModal(560);
  }

  function closePerspectiveModal(applyHighRes) {
    dom.perspectiveModal.classList.add('hidden');
    activeDragCornerModal = -1;
    if (applyHighRes) {
      syncEditorControlsFromState();
      applyLivePerspectiveToActiveWall(640);
      if (dom.autoSaveFacades.checked) persistActiveWallAdjustments(true);
    }
  }

  dom.perspModalSrcCanvas.addEventListener('pointerdown', function (e) {
    if (!lastModalMetrics) return;
    const idx = GW.Perspective.hitTestCorner(dom.perspModalSrcCanvas, lastModalMetrics, e.clientX, e.clientY, 26);
    if (idx >= 0) {
      activeDragCornerModal = idx;
      redrawPerspectiveModal(320);
      e.preventDefault();
    }
  });

  window.addEventListener('pointermove', function (e) {
    if (activeDragCornerModal < 0 || !lastModalMetrics) return;
    const np = GW.Perspective.clientToNormPoint(dom.perspModalSrcCanvas, lastModalMetrics, e.clientX, e.clientY);
    const nextQuad = GW.Perspective.cloneQuad(state.currentQuad);
    nextQuad[activeDragCornerModal] = np;
    if (GW.Perspective.isConvexQuad(nextQuad)) {
      state.currentQuad = nextQuad;
      redrawPerspectiveModal(300);
    }
  });

  window.addEventListener('pointerup', function () {
    if (activeDragCornerModal >= 0) {
      activeDragCornerModal = -1;
      redrawPerspectiveModal(560);
      syncEditorControlsFromState();
      applyLivePerspectiveToActiveWall(640);
    }
  });

  dom.openPerspModalBtn.addEventListener('click', openPerspectiveModal);
  dom.perspEnlargeBtn.addEventListener('click', openPerspectiveModal);
  dom.closePerspModalBtn.addEventListener('click', function () { closePerspectiveModal(true); });
  dom.modalPerspApplyBtn.addEventListener('click', function () { closePerspectiveModal(true); });
  dom.modalPerspResetBtn.addEventListener('click', function () {
    state.currentQuad = GW.Perspective.createDefaultQuad();
    dom.keystoneV.value = 0;
    dom.keystoneVVal.textContent = '0%';
    dom.keystoneH.value = 0;
    dom.keystoneHVal.textContent = '0%';
    redrawPerspectiveModal(560);
    syncEditorControlsFromState();
    applyLivePerspectiveToActiveWall(640);
  });

  function onKeystoneInput(isFinal) {
    const vk = parseFloat(dom.keystoneV.value) / 100;
    const hk = parseFloat(dom.keystoneH.value) / 100;
    dom.keystoneVVal.textContent = dom.keystoneV.value + '%';
    dom.keystoneHVal.textContent = dom.keystoneH.value + '%';
    state.currentQuad = GW.Perspective.quadFromKeystone(vk, hk);
    setPreviewMode('perspective');
    syncEditorControlsFromState();
    applyLivePerspectiveToActiveWall(isFinal ? 640 : 320);
    if (isFinal && dom.autoSaveFacades.checked) persistActiveWallAdjustments(true);
  }

  dom.keystoneV.addEventListener('input', function () { onKeystoneInput(false); });
  dom.keystoneV.addEventListener('change', function () { onKeystoneInput(true); });
  dom.keystoneH.addEventListener('input', function () { onKeystoneInput(false); });
  dom.keystoneH.addEventListener('change', function () { onKeystoneInput(true); });

  dom.perspResetBtn.addEventListener('click', function () {
    state.currentQuad = GW.Perspective.createDefaultQuad();
    dom.keystoneV.value = 0;
    dom.keystoneVVal.textContent = '0%';
    dom.keystoneH.value = 0;
    dom.keystoneHVal.textContent = '0%';
    syncEditorControlsFromState();
    applyLivePerspectiveToActiveWall(640);
    if (dom.autoSaveFacades.checked) persistActiveWallAdjustments(true);
  });

  dom.perspSaveBtn.addEventListener('click', function () { persistActiveWallAdjustments(false); });
  dom.uvSaveBtn.addEventListener('click', function () { persistActiveWallAdjustments(false); });
  dom.previewModePerspBtn.addEventListener('click', function () { setPreviewMode('perspective'); });
  dom.previewModeUvBtn.addEventListener('click', function () { setPreviewMode('uv'); });

  const uvSliders = [
    dom.uvCropLeft, dom.uvCropRight, dom.uvCropTop, dom.uvCropBottom,
    dom.uvScaleX, dom.uvScaleY, dom.uvOffsetX, dom.uvOffsetY
  ];
  for (let i = 0; i < uvSliders.length; i++) {
    uvSliders[i].addEventListener('input', function () {
      setPreviewMode('uv');
      readUvFromControls();
    });
    uvSliders[i].addEventListener('change', function () {
      if (dom.autoSaveFacades.checked) persistActiveWallAdjustments(true);
    });
  }

  dom.uvFlipX.addEventListener('change', function () {
    setPreviewMode('uv');
    readUvFromControls();
    if (dom.autoSaveFacades.checked) persistActiveWallAdjustments(true);
  });

  dom.uvAutoFitBtn.addEventListener('click', function () {
    const img = getActiveRectifiedOrOriginalImage(384);
    if (!img) return;
    const refWall = state.activeEditWall ||
      (state.selectedBuilding && state.selectedBuilding.walls && state.selectedBuilding.walls[0]) ||
      null;
    if (!refWall) {
      dom.matchResult.innerHTML = '<span style="color:#fcd34d">Proyecta primero en una pared o selecciona un edificio para calcular la proporción exacta.</span>';
      return;
    }
    setPreviewMode('uv');
    state.currentUv = GW.UvEditor.computeAutoFitUv(img.width, img.height, refWall.length, refWall.height);
    syncEditorControlsFromState();
    applyLiveUvToActiveWall();
    if (dom.autoSaveFacades.checked) persistActiveWallAdjustments(true);
  });

  dom.uvResetBtn.addEventListener('click', function () {
    state.currentUv = GW.UvEditor.createDefaultUv();
    syncEditorControlsFromState();
    applyLiveUvToActiveWall();
    if (dom.autoSaveFacades.checked) persistActiveWallAdjustments(true);
  });

  // =========================================================================
  // Resto de controles de barra superior y paneles
  // =========================================================================
  window.addEventListener('keydown', function (e) {
    const tag = e.target && e.target.tagName;
    if (state.startMenuOpen) {
      if (e.code === 'Escape') {
        if (dom.startSearchDropdown && !dom.startSearchDropdown.classList.contains('hidden')) {
          closeStartSearchDropdown();
          dom.startSearchInput.blur();
        } else if (state.worldLoadedOnce) {
          closeStartMenu();
        }
      }
      return;
    }
    if (e.code === 'Escape') {
      if (dom.placeSearchDropdown && !dom.placeSearchDropdown.classList.contains('hidden')) {
        closePlaceSearchDropdown();
        dom.placeSearchInput.blur();
        return;
      }
      if (!dom.gpsMapModal.classList.contains('hidden')) {
        closeGpsMapModal();
        return;
      }
      if (!dom.perspectiveModal.classList.contains('hidden')) {
        closePerspectiveModal(true);
      }
    } else if (e.key === '/' && !isInGameMode() && tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
      e.preventDefault();
      dom.placeSearchInput.focus();
      dom.placeSearchInput.select();
    } else if (e.code === 'KeyK' && !photoMode.active && tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
      e.preventDefault();
      togglePhotoMode();
    } else if (e.code === 'KeyM' && tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
      toggleAudioMute();
    } else if (e.code === 'KeyN' && !isInGameMode() && tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
      toggleGpsMapModal();
    } else if (!isInGameMode() && tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight'].indexOf(e.code) !== -1) {
        state.orbitKeys.add(e.code);
      }
    }
  });

  window.addEventListener('keyup', function (e) {
    state.orbitKeys.delete(e.code);
  });
  window.addEventListener('blur', function () {
    state.orbitKeys.clear();
  });

  // =========================================================================
  // Buscador Global de Direcciones / Ciudades por Nombre (Nominatim OSM)
  // =========================================================================
  let placeSearchResults = [];
  let placeSearchHighlight = -1;
  let placeSearchDebounceTimer = null;

  function closePlaceSearchDropdown() {
    dom.placeSearchDropdown.classList.add('hidden');
    placeSearchHighlight = -1;
  }

  function jumpToSearchedPlace(place) {
    if (!place || !Number.isFinite(place.lat) || !Number.isFinite(place.lon)) return;
    closePlaceSearchDropdown();
    dom.placeSearchInput.value = place.name || place.fullLabel || '';
    dom.placeSearchInput.blur();
    dom.latInput.value = place.lat.toFixed(5);
    dom.lonInput.value = place.lon.toFixed(5);
    if (GW.Sources && GW.Sources.Geocoder) {
      GW.Sources.Geocoder.saveRecentPlace(place);
    }
    loadZone(place.lat, place.lon, { placeLabel: place.fullLabel || place.name });
  }

  function renderPlaceSearchDropdown(items, opts) {
    const o = opts || {};
    placeSearchResults = items || [];
    placeSearchHighlight = placeSearchResults.length > 0 ? 0 : -1;
    dom.placeSearchDropdown.innerHTML = '';

    if (o.loading) {
      dom.placeSearchDropdown.innerHTML = '<div class="place-search-status">Buscando en OpenStreetMap...</div>';
      dom.placeSearchDropdown.classList.remove('hidden');
      return;
    }

    if (o.error) {
      dom.placeSearchDropdown.innerHTML = '<div class="place-search-status err">' + escapeHtml(o.error) + '</div>';
      dom.placeSearchDropdown.classList.remove('hidden');
      return;
    }

    if (placeSearchResults.length === 0) {
      if (o.isRecents) {
        closePlaceSearchDropdown();
        return;
      }
      dom.placeSearchDropdown.innerHTML = '<div class="place-search-status">Sin resultados para "' + escapeHtml(o.query || '') + '"</div>';
      dom.placeSearchDropdown.classList.remove('hidden');
      return;
    }

    if (o.isRecents) {
      const head = document.createElement('div');
      head.className = 'place-search-section-head';
      head.innerHTML = '<span>Búsquedas recientes</span>';
      const clr = document.createElement('button');
      clr.className = 'place-search-clear-btn';
      clr.type = 'button';
      clr.textContent = 'Borrar';
      clr.addEventListener('mousedown', function (ev) {
        ev.preventDefault();
        if (GW.Sources && GW.Sources.Geocoder) GW.Sources.Geocoder.clearRecentPlaces();
        closePlaceSearchDropdown();
      });
      head.appendChild(clr);
      dom.placeSearchDropdown.appendChild(head);
    }

    for (let i = 0; i < placeSearchResults.length; i++) {
      const p = placeSearchResults[i];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'place-search-item' + (i === placeSearchHighlight ? ' active' : '');
      btn.setAttribute('role', 'option');
      btn.innerHTML =
        '<span class="place-search-icon">' + escapeHtml(p.icon || '📍') + '</span>' +
        '<span class="place-search-main">' +
          '<strong>' + escapeHtml(p.name || '') + '</strong>' +
          '<span>' + escapeHtml(p.subtitle || (p.lat.toFixed(4) + ', ' + p.lon.toFixed(4))) + '</span>' +
        '</span>' +
        '<span class="place-search-badge">' + escapeHtml(p.typeLabel || 'Lugar') + '</span>';

      btn.addEventListener('mouseenter', (function (idx) {
        return function () { updatePlaceSearchHighlight(idx); };
      })(i));

      btn.addEventListener('mousedown', (function (placeObj) {
        return function (ev) {
          ev.preventDefault();
          jumpToSearchedPlace(placeObj);
        };
      })(p));

      dom.placeSearchDropdown.appendChild(btn);
    }

    const foot = document.createElement('div');
    foot.className = 'place-search-footer';
    foot.innerHTML = '<span>' + escapeHtml(o.source || 'OpenStreetMap (Nominatim)') + '</span><span>↑↓ Elegir · Enter Ir</span>';
    dom.placeSearchDropdown.appendChild(foot);
    dom.placeSearchDropdown.classList.remove('hidden');
  }

  function updatePlaceSearchHighlight(newIdx) {
    const btns = dom.placeSearchDropdown.querySelectorAll('.place-search-item');
    if (btns.length === 0) { placeSearchHighlight = -1; return; }
    placeSearchHighlight = ((newIdx % btns.length) + btns.length) % btns.length;
    for (let i = 0; i < btns.length; i++) {
      btns[i].classList.toggle('active', i === placeSearchHighlight);
    }
    if (btns[placeSearchHighlight] && btns[placeSearchHighlight].scrollIntoView) {
      btns[placeSearchHighlight].scrollIntoView({ block: 'nearest' });
    }
  }

  async function executePlaceSearch(jumpOnFirst) {
    const q = String(dom.placeSearchInput.value || '').trim();
    if (!q) {
      const recents = GW.Sources && GW.Sources.Geocoder ? GW.Sources.Geocoder.loadRecentPlaces() : [];
      renderPlaceSearchDropdown(recents, { isRecents: true, source: 'Historial local' });
      return;
    }
    if (!GW.Sources || !GW.Sources.Geocoder) return;

    renderPlaceSearchDropdown([], { loading: true });
    try {
      const res = await GW.Sources.Geocoder.searchPlaces(q, { limit: 7 });
      if (res.aborted) return;
      if (jumpOnFirst && res.results.length > 0) {
        jumpToSearchedPlace(res.results[0]);
      } else {
        renderPlaceSearchDropdown(res.results, { query: q, source: res.source || 'Nominatim OSM' });
      }
    } catch (err) {
      renderPlaceSearchDropdown([], { error: 'Error buscando en OSM: ' + (err && err.message ? err.message : 'Sin conexión') });
    }
  }

  dom.placeSearchInput.addEventListener('input', function () {
    clearTimeout(placeSearchDebounceTimer);
    const q = String(dom.placeSearchInput.value || '').trim();
    if (q.length === 0) {
      const recents = GW.Sources && GW.Sources.Geocoder ? GW.Sources.Geocoder.loadRecentPlaces() : [];
      renderPlaceSearchDropdown(recents, { isRecents: true, source: 'Historial local' });
      return;
    }
    // Coordenadas pegadas -> mostrar sugerencia instantánea sin esperar
    if (GW.Sources && GW.Sources.Geocoder && GW.Sources.Geocoder.parseDirectCoordinates(q)) {
      executePlaceSearch(false);
      return;
    }
    if (q.length < 3) {
      closePlaceSearchDropdown();
      return;
    }
    placeSearchDebounceTimer = setTimeout(function () {
      executePlaceSearch(false);
    }, 420);
  });

  dom.placeSearchInput.addEventListener('focus', function () {
    const q = String(dom.placeSearchInput.value || '').trim();
    if (q.length === 0 && GW.Sources && GW.Sources.Geocoder) {
      const recents = GW.Sources.Geocoder.loadRecentPlaces();
      if (recents.length > 0) {
        renderPlaceSearchDropdown(recents, { isRecents: true, source: 'Historial local' });
      }
    } else if (placeSearchResults.length > 0) {
      dom.placeSearchDropdown.classList.remove('hidden');
    }
  });

  dom.placeSearchInput.addEventListener('keydown', function (e) {
    if (e.code === 'ArrowDown') {
      if (!dom.placeSearchDropdown.classList.contains('hidden') && placeSearchResults.length > 0) {
        e.preventDefault();
        updatePlaceSearchHighlight(placeSearchHighlight + 1);
      }
    } else if (e.code === 'ArrowUp') {
      if (!dom.placeSearchDropdown.classList.contains('hidden') && placeSearchResults.length > 0) {
        e.preventDefault();
        updatePlaceSearchHighlight(placeSearchHighlight - 1);
      }
    } else if (e.code === 'Enter') {
      e.preventDefault();
      clearTimeout(placeSearchDebounceTimer);
      if (!dom.placeSearchDropdown.classList.contains('hidden') && placeSearchHighlight >= 0 && placeSearchResults[placeSearchHighlight]) {
        jumpToSearchedPlace(placeSearchResults[placeSearchHighlight]);
      } else {
        executePlaceSearch(true);
      }
    } else if (e.code === 'Escape') {
      e.preventDefault();
      closePlaceSearchDropdown();
      dom.placeSearchInput.blur();
    }
  });

  dom.placeSearchBtn.addEventListener('click', function () {
    clearTimeout(placeSearchDebounceTimer);
    executePlaceSearch(true);
  });

  document.addEventListener('pointerdown', function (e) {
    if (dom.placeSearchWrap && !dom.placeSearchWrap.contains(e.target)) {
      closePlaceSearchDropdown();
    }
  });

  dom.presetSelect.addEventListener('change', function () {
    const parts = dom.presetSelect.value.split(',');
    dom.latInput.value = parts[0];
    dom.lonInput.value = parts[1];
    loadZone(parseFloat(parts[0]), parseFloat(parts[1]));
  });

  dom.loadBtn.addEventListener('click', function () {
    const lat = parseFloat(dom.latInput.value);
    const lon = parseFloat(dom.lonInput.value);
    if (Number.isFinite(lat) && Number.isFinite(lon)) loadZone(lat, lon);
  });

  dom.modeOrbitBtn.addEventListener('click', function () { setWalkMode(false); });
  dom.modeWalkBtn.addEventListener('click', function () { setWalkMode(true); });
  dom.modeDriveBtn.addEventListener('click', function () { toggleEnterOrSummonVehicle(); });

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

  dom.autoStreamSectors.addEventListener('change', function () {
    sectorStreamer.setAutoStreamEnabled(dom.autoStreamSectors.checked);
  });

  const perfState = {
    profile: 'balanced',
    adaptiveDpr: true,
    nativeDpr: Math.min(window.devicePixelRatio || 1, 2),
    maxDpr: Math.min(window.devicePixelRatio || 1, 1.5),
    minDpr: 0.85,
    currentDpr: Math.min(window.devicePixelRatio || 1, 1.5),
    emaFps: 60,
    lowFpsStreak: 0,
    highFpsStreak: 0,
    dprEvalTimer: 1.5,
    shadowTimer: 0,
    shadowDirty: true,
    shadowInterval: 0.033
  };

  function applyPerformanceProfile(profileName) {
    perfState.profile = profileName || 'balanced';
    const devDpr = Math.min(window.devicePixelRatio || 1, 2);
    perfState.nativeDpr = devDpr;

    let shadowRes = 1024;
    if (perfState.profile === 'quality') {
      perfState.maxDpr = devDpr;
      perfState.minDpr = Math.min(devDpr, 1.0);
      shadowRes = 2048;
      viewOptimizer.detailRatio = GW.CONFIG.FPS_DETAIL_RATIO || 0.52;
      viewOptimizer.shadowDistanceWalk = GW.CONFIG.FPS_SHADOW_DISTANCE || 78;
      perfState.shadowInterval = 0.016;
    } else if (perfState.profile === 'performance') {
      perfState.maxDpr = Math.min(devDpr, 1.0);
      perfState.minDpr = 0.72;
      shadowRes = 1024;
      viewOptimizer.detailRatio = 0.38;
      viewOptimizer.shadowDistanceWalk = 52;
      perfState.shadowInterval = 0.066;
    } else {
      perfState.maxDpr = Math.min(devDpr, 1.5);
      perfState.minDpr = 0.85;
      shadowRes = 1024;
      viewOptimizer.detailRatio = 0.48;
      viewOptimizer.shadowDistanceWalk = 68;
      perfState.shadowInterval = 0.033;
    }

    perfState.currentDpr = perfState.maxDpr;
    renderer.setPixelRatio(perfState.currentDpr);
    if (sunLight.shadow.mapSize.x !== shadowRes) {
      sunLight.shadow.mapSize.set(shadowRes, shadowRes);
      if (sunLight.shadow.map) {
        sunLight.shadow.map.dispose();
        sunLight.shadow.map = null;
      }
      renderer.shadowMap.needsUpdate = true;
    }
    viewOptimizer.forceReevaluate();
  }

  if (dom.perfProfileSelect) {
    dom.perfProfileSelect.addEventListener('change', function () {
      applyPerformanceProfile(dom.perfProfileSelect.value);
    });
  }
  if (dom.adaptiveDprToggle) {
    dom.adaptiveDprToggle.addEventListener('change', function () {
      perfState.adaptiveDpr = dom.adaptiveDprToggle.checked;
      if (!perfState.adaptiveDpr) {
        perfState.currentDpr = perfState.maxDpr;
        renderer.setPixelRatio(perfState.currentDpr);
      }
    });
  }
  applyPerformanceProfile(dom.perfProfileSelect ? dom.perfProfileSelect.value : 'balanced');

  function refreshGpuMemoryUI() {
    if (dom.statusGpuPerf && renderer && renderer.info && renderer.info.render) {
      const rInfo = renderer.info.render;
      const calls = rInfo.calls || 0;
      const kTris = Math.round((rInfo.triangles || 0) / 1000);
      const fpsInt = Math.round(perfState.emaFps);
      const clsP = fpsInt >= 48 ? 'pill-ok' : (fpsInt >= 30 ? 'pill-warn' : 'pill-err');
      setPill(dom.statusGpuPerf, fpsInt + ' FPS · ' + calls + ' calls · ' + kTris + 'k▲', clsP);
    }
    if (!dom.statusGpuMemory || !renderer || !renderer.info || !renderer.info.memory) return;
    const mem = renderer.info.memory;
    const geos = mem.geometries || 0;
    const texs = mem.textures || 0;
    const cls = (texs > 240 || geos > 3500) ? 'pill-warn' : 'pill-ok';
    setPill(dom.statusGpuMemory, geos + ' geo · ' + texs + ' tex', cls);
  }

  dom.purgeMemoryBtn.addEventListener('click', function () {
    const res = sectorStreamer.forceMemoryCleanup();
    viewOptimizer.clearPendingQueue();
    if (renderer && renderer.renderLists && renderer.renderLists.dispose) {
      renderer.renderLists.dispose();
    }
    refreshGpuMemoryUI();
    const msg = 'Memoria limpiada: ' + res.removedSectors + ' sectores y ' + res.prunedMaterials + ' fachadas liberadas';
    if (isInGameMode()) fpsHud.showToast(msg, 2200);
    else setPill(dom.statusStreaming, 'Limpio (-' + res.removedSectors + ' sec · -' + res.prunedMaterials + ' mat)', 'pill-ok');
  });

  async function refreshIdbCacheUI() {
    if (!dom.statusIdbCache || !GW.Sources || !GW.Sources.SectorCacheDB) return;
    const stats = await GW.Sources.SectorCacheDB.getStats();
    if (!stats.available) {
      setPill(dom.statusIdbCache, 'No disponible', 'pill-warn');
      if (dom.clearIdbCacheBtn) dom.clearIdbCacheBtn.disabled = true;
      return;
    }
    const hits = sectorStreamer.cacheHitsCount || 0;
    const hitsTxt = hits > 0 ? (' · ' + hits + '⚡') : '';
    setPill(dom.statusIdbCache, stats.count + ' sec · ' + stats.sizeText + hitsTxt, stats.count > 0 ? 'pill-ok' : 'pill-idle');
    if (dom.clearIdbCacheBtn) dom.clearIdbCacheBtn.disabled = stats.count === 0;
  }

  dom.usePersistentCache.addEventListener('change', function () {
    sectorStreamer.setPersistentCacheEnabled(dom.usePersistentCache.checked);
    if (dom.startPersistentCache) dom.startPersistentCache.checked = dom.usePersistentCache.checked;
  });

  let offlinePrefetchCtrl = null;

  if (dom.prefetchOffline3x3Btn) {
    dom.prefetchOffline3x3Btn.addEventListener('click', async function () {
      if (offlinePrefetchCtrl) {
        offlinePrefetchCtrl.abort();
        offlinePrefetchCtrl = null;
        return;
      }
      if (!state.projection) {
        alert('Carga primero una zona antes de descargar el área 3×3 offline.');
        return;
      }
      if (!dom.usePersistentCache.checked) {
        dom.usePersistentCache.checked = true;
        sectorStreamer.setPersistentCacheEnabled(true);
      }

      offlinePrefetchCtrl = new AbortController();
      const prevTxt = dom.prefetchOffline3x3Btn.textContent;
      dom.prefetchOffline3x3Btn.textContent = '⏹ Cancelar 3×3';
      if (dom.offlinePrefetchWrap) dom.offlinePrefetchWrap.classList.remove('hidden');
      if (dom.offlinePrefetchFill) dom.offlinePrefetchFill.style.width = '5%';
      if (dom.offlinePrefetchText) dom.offlinePrefetchText.textContent = 'Preparando 9 sectores...';

      const res = await sectorStreamer.prefetchOfflineGrid(1, function (p) {
        const pct = Math.round((p.done / Math.max(1, p.total)) * 100);
        if (dom.offlinePrefetchFill) dom.offlinePrefetchFill.style.width = Math.max(6, pct) + '%';
        if (dom.offlinePrefetchText) {
          const stTxt = p.status === 'cached' ? 'ya en disco' : (p.status === 'downloading' ? 'descargando...' : 'listo');
          dom.offlinePrefetchText.textContent = p.done + '/' + p.total + ' · Sector ' + p.currentLabel + ' (' + stTxt + ')';
        }
      }, offlinePrefetchCtrl.signal);

      offlinePrefetchCtrl = null;
      dom.prefetchOffline3x3Btn.textContent = prevTxt;
      await refreshIdbCacheUI();

      if (dom.offlinePrefetchText) {
        if (res.aborted) {
          dom.offlinePrefetchText.textContent = 'Descarga cancelada (' + res.downloaded + ' nuevos, ' + res.skipped + ' ya guardados).';
        } else {
          if (dom.offlinePrefetchFill) dom.offlinePrefetchFill.style.width = '100%';
          dom.offlinePrefetchText.textContent = 'Zona 3×3 lista offline: ' + (res.downloaded + res.skipped) + '/' + res.total + ' sectores guardados.';
        }
      }
      if (isInGameMode()) {
        fpsHud.showToast('Zona 3×3 guardada offline (' + (res.downloaded + res.skipped) + '/9 sectores)', 2500);
      }
    });
  }

  dom.clearIdbCacheBtn.addEventListener('click', async function () {
    if (!GW.Sources || !GW.Sources.SectorCacheDB) return;
    const st = await GW.Sources.SectorCacheDB.getStats();
    if (st.count === 0) return;
    if (!confirm('¿Vaciar los ' + st.count + ' sectores guardados en caché local (' + st.sizeText + ')?')) return;
    await GW.Sources.SectorCacheDB.clearAll();
    sectorStreamer.cacheHitsCount = 0;
    await refreshIdbCacheUI();
    if (isInGameMode()) fpsHud.showToast('Caché de disco (IndexedDB) vaciada', 1800);
  });
  function refreshViewDistanceLabel() {
    const val = Math.round(parseFloat(dom.viewDistanceSlider.value));
    if (dom.lod1Enabled.checked) {
      const det = Math.max(65, Math.round(val * (GW.CONFIG.FPS_DETAIL_RATIO || 0.52)));
      dom.viewDistanceVal.textContent = val + ' m (det. ' + det + ' m)';
    } else {
      dom.viewDistanceVal.textContent = val + ' m (todo det.)';
    }
  }
  dom.smartViewOpt.addEventListener('change', function () {
    const on = dom.smartViewOpt.checked;
    viewOptimizer.setEnabled(on);
    sectorStreamer.setSmartViewEnabled(on);
    syncActiveFog();
  });
  dom.lod1Enabled.addEventListener('change', function () {
    viewOptimizer.setLod1Enabled(dom.lod1Enabled.checked);
    refreshViewDistanceLabel();
  });
  dom.viewDistanceSlider.addEventListener('input', function () {
    const val = parseFloat(dom.viewDistanceSlider.value);
    viewOptimizer.setBaseDrawDistance(val);
    refreshViewDistanceLabel();
    syncActiveFog();
  });
  refreshViewDistanceLabel();
  dom.layerTerrain.addEventListener('change', function () {
    sectorStreamer.setLayerVisibility('terrain', dom.layerTerrain.checked);
  });
  dom.layerWater.addEventListener('change', function () {
    sectorStreamer.setLayerVisibility('water', dom.layerWater.checked);
  });
  dom.layerBridges.addEventListener('change', function () {
    sectorStreamer.setLayerVisibility('bridges', dom.layerBridges.checked);
  });
  dom.layerBoats.addEventListener('change', function () {
    sectorStreamer.setLayerVisibility('boats', dom.layerBoats.checked);
  });
  dom.layerBuildings.addEventListener('change', function () {
    sectorStreamer.setLayerVisibility('buildings', dom.layerBuildings.checked);
  });
  dom.layer3dRoofs.addEventListener('change', function () {
    sectorStreamer.setLayerVisibility('roofs3d', dom.layer3dRoofs.checked);
  });
  dom.layerPnoaRoofs.addEventListener('change', function () {
    sectorStreamer.setLayerVisibility('pnoaRoofs', dom.layerPnoaRoofs.checked);
  });
  dom.layerStreets.addEventListener('change', function () {
    sectorStreamer.setLayerVisibility('streets', dom.layerStreets.checked);
  });
  dom.layerTrees.addEventListener('change', function () {
    sectorStreamer.setLayerVisibility('trees', dom.layerTrees.checked);
  });
  dom.layerFurniture.addEventListener('change', function () {
    sectorStreamer.setLayerVisibility('furniture', dom.layerFurniture.checked);
  });
  function refreshTrafficStatsUI() {
    if (!state.trafficCtrl || !isInGameMode()) {
      dom.statVehicles.textContent = '0';
      dom.statPedestrians.textContent = '0';
      return;
    }
    const c = state.trafficCtrl.getCounts();
    dom.statVehicles.textContent = c.vehicles;
    dom.statPedestrians.textContent = c.pedestrians;
  }
  dom.layerTraffic.addEventListener('change', function () {
    if (state.trafficCtrl) {
      state.trafficCtrl.setVehiclesVisible(dom.layerTraffic.checked);
      refreshTrafficStatsUI();
    }
  });
  dom.layerPedestrians.addEventListener('change', function () {
    if (state.trafficCtrl) {
      state.trafficCtrl.setPedestriansVisible(dom.layerPedestrians.checked);
      refreshTrafficStatsUI();
    }
  });
  dom.trafficDensity.addEventListener('input', function () {
    dom.trafficDensityVal.textContent = dom.trafficDensity.value + '%';
    if (state.trafficCtrl) {
      state.trafficCtrl.setDensity(parseFloat(dom.trafficDensity.value) / 100);
      refreshTrafficStatsUI();
    }
  });
  dom.graphicsQualitySelect.addEventListener('change', function () {
    const lat = parseFloat(dom.latInput.value);
    const lon = parseFloat(dom.lonInput.value);
    if (Number.isFinite(lat) && Number.isFinite(lon)) loadZone(lat, lon);
  });
  dom.layerWireframe.addEventListener('change', function () {
    sectorStreamer.setLayerVisibility('wireframe', dom.layerWireframe.checked);
  });

  dom.reliefScale.addEventListener('input', function () {
    const val = parseFloat(dom.reliefScale.value);
    dom.reliefScaleVal.textContent = val.toFixed(1) + 'x';
    sectorStreamer.setReliefExaggeration(val);
    gpsNavigator.updateRelief(sectorStreamer.compositeSampler);
  });

  dom.syncSystemTime.addEventListener('change', function () {
    state.syncSystemTime = dom.syncSystemTime.checked;
    updateSunPosition(state.syncSystemTime ? null : parseFloat(dom.sunHour.value));
  });

  dom.sunHour.addEventListener('input', function () {
    if (state.syncSystemTime) {
      state.syncSystemTime = false;
      dom.syncSystemTime.checked = false;
    }
    updateSunPosition(parseFloat(dom.sunHour.value));
  });

  dom.weatherModeSelect.addEventListener('change', function () {
    state.weatherMode = dom.weatherModeSelect.value;
    const c = getActiveCoordsForEnvironment();
    refreshLiveWeather(c.lat, c.lon, true);
  });

  dom.audioToggleBtn.addEventListener('click', toggleAudioMute);
  dom.fpsAudioBtn.addEventListener('click', toggleAudioMute);
  dom.audioEnabled.addEventListener('change', function () {
    audioEngine.setEnabled(dom.audioEnabled.checked);
    syncAudioButtonsUI();
  });
  dom.audioVolume.addEventListener('input', function () {
    const pct = parseFloat(dom.audioVolume.value);
    dom.audioVolumeVal.textContent = Math.round(pct) + '%';
    audioEngine.setMasterVolume(pct / 100);
    if (pct > 0 && !audioEngine.enabled) {
      audioEngine.setEnabled(true);
      syncAudioButtonsUI();
    }
  });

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
    dom.matchResult.innerHTML = '<span style="color:#fde68a">Foto de prueba trapezoidal cargada: arrastra las 4 esquinas sobre los bordes del edificio o sube "Trapecio Vert." para rectificarla.</span>';
  });

  dom.useCatastroPhotoBtn.addEventListener('click', function () {
    const b = state.selectedBuilding && state.selectedBuilding.building;
    if (b && b.fotoFachadaUrl) setFacadePhotoFromUrl(b.fotoFachadaUrl);
  });

  dom.useOvertureBuildings.addEventListener('change', function () {
    sectorStreamer.setOvertureEnabled(dom.useOvertureBuildings.checked);
  });

  function applyPanoramaxPhoto(photoObj) {
    if (!photoObj) return;
    dom.camLat.value = photoObj.lat.toFixed(5);
    dom.camLon.value = photoObj.lon.toFixed(5);
    dom.compassSlider.value = Math.round(photoObj.azimuthDeg) % 360;
    dom.compassVal.textContent = GW.Geo.formatCardinal(photoObj.azimuthDeg);

    state.loadedPhotoUrl = photoObj.imageUrl;
    state.activeEditWall = null;
    state.currentUv = GW.UvEditor.createDefaultUv();
    state.currentQuad = GW.Perspective.createDefaultQuad();

    loadImageElement(photoObj.imageUrl).then(
      function (img) {
        state.loadedOriginalImage = img;
        syncEditorControlsFromState();
        runWallMatchingAndProject();
      },
      function () {
        dom.matchResult.innerHTML = '<span style="color:#fca5a5">No se pudo descargar la imagen de Panoramax (CORS/red). Prueba otra miniatura.</span>';
      }
    );
  }

  dom.usePanoramaxPhotoBtn.addEventListener('click', async function () {
    const b = state.selectedBuilding && state.selectedBuilding.building;
    if (!b || !GW.Sources || !GW.Sources.Panoramax) return;

    const prevTxt = dom.usePanoramaxPhotoBtn.textContent;
    dom.usePanoramaxPhotoBtn.disabled = true;
    dom.usePanoramaxPhotoBtn.textContent = 'Buscando...';
    dom.matchResult.innerHTML = '<span class="muted">Buscando fotos reales a pie de calle en Panoramax...</span>';

    try {
      const res = await GW.Sources.Panoramax.searchStreetPhotosNear(b.centroid.lat, b.centroid.lon, { radiusMeters: 55, limit: 16 });
      if (!res.photos || res.photos.length === 0) {
        dom.panoramaxThumbsRow.innerHTML = '';
        dom.panoramaxThumbsRow.classList.add('hidden');
        dom.matchResult.innerHTML = '<span style="color:#fcd34d">Sin fotos de Panoramax en 55 m alrededor de este edificio.</span>';
        return;
      }

      dom.panoramaxThumbsRow.innerHTML = '';
      for (let i = 0; i < res.photos.length; i++) {
        const ph = res.photos[i];
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'pano-thumb-btn' + (i === 0 ? ' active' : '');
        btn.title = res.source + ' · ' + Math.round(ph.distanceMeters) + ' m' + (ph.date ? (' · ' + ph.date) : '');
        const im = document.createElement('img');
        im.src = ph.thumbUrl;
        im.alt = 'Panoramax #' + (i + 1);
        btn.appendChild(im);
        btn.addEventListener('click', (function (photoRef, btnRef) {
          return function () {
            const all = dom.panoramaxThumbsRow.querySelectorAll('.pano-thumb-btn');
            for (let k = 0; k < all.length; k++) all[k].classList.toggle('active', all[k] === btnRef);
            applyPanoramaxPhoto(photoRef);
          };
        })(ph, btn));
        dom.panoramaxThumbsRow.appendChild(btn);
      }
      dom.panoramaxThumbsRow.classList.remove('hidden');
      applyPanoramaxPhoto(res.photos[0]);
    } catch (err) {
      dom.matchResult.innerHTML = '<span style="color:#fca5a5">Error consultando Panoramax: ' + escapeHtml(err && err.message ? err.message : 'Sin conexión') + '</span>';
    } finally {
      dom.usePanoramaxPhotoBtn.disabled = false;
      dom.usePanoramaxPhotoBtn.textContent = prevTxt;
    }
  });

  if (dom.batchPanoramaxBtn) {
    dom.batchPanoramaxBtn.addEventListener('click', async function () {
      if (!state.projection || !GW.Sources || !GW.Sources.Panoramax || state.wallCatalog.length === 0) {
        dom.matchResult.innerHTML = '<span style="color:#fcd34d">Carga primero una zona con edificios para texturizar calles.</span>';
        return;
      }
      const prevTxt = dom.batchPanoramaxBtn.textContent;
      dom.batchPanoramaxBtn.disabled = true;
      dom.batchPanoramaxBtn.textContent = 'Buscando fotos...';

      try {
        const focus = getCurrentPlayerPositionXZ();
        const ll = state.projection.xzToLatLon(focus.x, focus.z);
        const res = await GW.Sources.Panoramax.searchAreaPhotos(ll.lat, ll.lon, { radiusMeters: 95, limit: 36 });
        if (!res.photos || res.photos.length === 0) {
          dom.matchResult.innerHTML = '<span style="color:#fcd34d">Sin fotos planas con brújula en Panoramax a 95 m de tu posición.</span>';
          return;
        }

        // Emparejar cada foto con la pared frontal óptima (quedándonos con la mejor por wallUid)
        const bestByWall = new Map();
        for (let i = 0; i < res.photos.length; i++) {
          const ph = res.photos[i];
          const match = GW.Sources.FachadaMatcher.matchCameraToWall({
            camLat: ph.lat,
            camLon: ph.lon,
            azimuthDeg: ph.azimuthDeg,
            fovDeg: 58,
            maxDist: 45,
            projection: state.projection,
            wallCatalog: state.wallCatalog
          });
          if (!match.matched || match.confidence < 62 || match.incidenceAngleDeg > 48) continue;
          const w = match.wall;
          if (w.hasProjectedPhoto) continue;
          const prev = bestByWall.get(w.wallUid);
          if (!prev || match.confidence > prev.match.confidence) {
            bestByWall.set(w.wallUid, { photo: ph, wall: w, match: match });
          }
        }

        const targets = Array.from(bestByWall.values())
          .sort(function (a, b) { return b.match.confidence - a.match.confidence; })
          .slice(0, 10);

        if (targets.length === 0) {
          dom.matchResult.innerHTML = '<span style="color:#fcd34d">Se encontraron ' + res.photos.length + ' fotos en Panoramax, pero ninguna apunta frontalmente a fachadas libres cercanas.</span>';
          return;
        }

        let applied = 0;
        for (let i = 0; i < targets.length; i++) {
          const item = targets[i];
          dom.batchPanoramaxBtn.textContent = 'Aplicando ' + (i + 1) + '/' + targets.length + '...';
          try {
            const img = await loadImageElement(item.photo.imageUrl);
            const uvFit = GW.UvEditor.computeAutoFitUv(img.width, img.height, item.wall.length, item.wall.height);
            applyPhotoToWall(item.wall, img, null, uvFit, GW.Perspective.createDefaultQuad(), item.photo.imageUrl, 512);
            applied++;
          } catch (e) { /* omitir foto bloqueada */ }
        }

        dom.matchResult.innerHTML =
          '<span style="color:#86efac">✨ Texturizadas automáticamente <strong>' + applied +
          '</strong> fachada(s) reales desde ' + escapeHtml(res.source) + '.</span>';
        if (isInGameMode()) fpsHud.showToast('Texturizadas ' + applied + ' fachadas desde Panoramax', 2400);
      } catch (err) {
        dom.matchResult.innerHTML = '<span style="color:#fca5a5">Error en texturizado en lote: ' + escapeHtml(err && err.message ? err.message : 'Sin conexión') + '</span>';
      } finally {
        dom.batchPanoramaxBtn.disabled = false;
        dom.batchPanoramaxBtn.textContent = prevTxt;
      }
    });
  }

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

  dom.exportFacadesBtn.addEventListener('click', function () {
    const json = GW.Storage.exportJsonString();
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'geoworld_fachadas_' + new Date().toISOString().slice(0, 10) + '.json';
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1500);
  });

  dom.importFacadesBtn.addEventListener('click', function () {
    dom.importJsonInput.value = '';
    dom.importJsonInput.click();
  });

  dom.importJsonInput.addEventListener('change', async function (e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      const res = GW.Storage.importJsonString(text);
      if (res.ok) {
        const applied = await restoreSavedFacadesForCurrentZone();
        dom.matchResult.innerHTML =
          '<span style="color:#86efac">Importadas ' + res.importedCount +
          ' fachada(s) con perspectiva y UV (' + applied + ' visibles en la zona actual).</span>';
      } else {
        dom.matchResult.innerHTML = '<span style="color:#fca5a5">' + escapeHtml(res.error) + '</span>';
      }
    } catch (err) {
      dom.matchResult.innerHTML = '<span style="color:#fca5a5">Error leyendo JSON: ' + escapeHtml(err.message) + '</span>';
    }
  });

  dom.clearFacadesBtn.addEventListener('click', function () {
    const stats = GW.Storage.getStats();
    if (stats.count === 0) return;
    if (!confirm('¿Borrar las ' + stats.count + ' fachadas guardadas en localStorage?')) return;
    GW.Storage.clearAll();
    for (let i = 0; i < state.wallCatalog.length; i++) {
      if (state.wallCatalog[i].hasProjectedPhoto) restoreWallDefaultMaterial(state.wallCatalog[i]);
    }
    state.appliedSavedWallMap.clear();
    renderSavedFacadesList();
    if (state.selectedBuilding) selectBuilding(state.selectedBuilding.building.id);
    dom.matchResult.innerHTML = '<span class="muted">Fachadas guardadas eliminadas y paredes restauradas.</span>';
  });

  window.addEventListener('resize', function () {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  function escapeHtml(s) {
    const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
    return String(s).replace(/[&<>"']/g, function (c) { return map[c]; });
  }

  // =========================================================================
  // Bucle principal de renderizado (60 FPS)
  // =========================================================================
  const clock = new THREE.Clock();
  const TMP_ORBIT_DIR = new THREE.Vector3();
  const TMP_STREAM_DIR = new THREE.Vector3();
  let elapsedSec = 0;
  let streamFocusTimer = 0;
  let trafficContextTimer = 0;
  let trafficRebuildCooldown = 0;
  let uiOptTimer = 0;
  let systemClockTick = 0;
  let weatherCheckTimer = 0;
  let lastViewMode = 'orbit';

  function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(0.05, clock.getDelta());
    elapsedSec += dt;
    streamFocusTimer -= dt;
    trafficContextTimer -= dt;
    trafficRebuildCooldown -= dt;
    uiOptTimer -= dt;
    systemClockTick -= dt;
    weatherCheckTimer -= dt;

    const worldFrozen = photoMode.isWorldFrozen();
    const simDt = worldFrozen ? 0 : dt;
    if (!worldFrozen) {
      skyDome.updateTime(elapsedSec);
      sectorStreamer.updateTime(elapsedSec);
    }
    if (sectorStreamer.updateSurfaceWeather) {
      sectorStreamer.updateSurfaceWeather(simDt, state.currentWeather, state.lastHorizonColor);
    }

    // Efectos 3D meteorológicos (lluvia, nieve y relámpagos en tiempo real)
    const flash = weatherSystem.update(simDt, camera.position);
    skyDome.setLightningFlash(flash);
    if (flash > 0.01) {
      sunLight.intensity = state.baseSunIntensity + flash * 2.2;
      hemiLight.intensity = state.baseHemiIntensity + flash * 1.1;
    } else if (sunLight.intensity !== state.baseSunIntensity) {
      sunLight.intensity = state.baseSunIntensity;
      hemiLight.intensity = state.baseHemiIntensity;
    }

    // Reloj solar sincronizado en vivo con la hora del sistema
    if (state.syncSystemTime && systemClockTick <= 0) {
      systemClockTick = 15.0;
      updateSunPosition(null);
    }

    // Refrescar clima real si te desplazaste lejos o han pasado >10 min
    if (state.weatherMode === 'live' && weatherCheckTimer <= 0) {
      weatherCheckTimer = 20.0;
      const curLL = getActiveCoordsForEnvironment();
      refreshLiveWeather(curLL.lat, curLL.lon, false);
    }

    const viewMode = getActiveViewMode();
    if (viewMode !== lastViewMode) {
      lastViewMode = viewMode;
      syncActiveFog();
      viewOptimizer.forceReevaluate();
    }

    let activePlayerPos = null;
    let activeViewStats = null;
    let activeDrivePose = null;

    if (photoMode.active) {
      photoMode.update(dt, state.elevationSampler);
      if (state.trafficCtrl && !worldFrozen) {
        state.trafficCtrl.update(simDt, null, null);
      }
      const pFocus = { x: camera.position.x, z: camera.position.z };
      activeViewStats = viewOptimizer.update(dt, 'orbit', sectorStreamer, pFocus);
      skyDome.mesh.position.set(camera.position.x, 0, camera.position.z);
      updateSunLightCenter(camera.position.x, camera.position.y, camera.position.z);
    } else if (state.driveMode) {
      const radarEntities = state.trafficCtrl ? state.trafficCtrl.getRadarEntities() : {
        vehicles: [], vehicleCount: 0, pedestrians: [], pedestrianCount: 0
      };
      const surfaceQueryDrive = function (x, z) { return sectorStreamer.querySurfaceWeather ? sectorStreamer.querySurfaceWeather(x, z) : null; };
      const pose = vehicleController.update(dt, radarEntities, surfaceQueryDrive, { weather: state.currentWeather });
      if (state.trafficCtrl) {
        state.trafficCtrl.update(dt, pose, null);
      }
      if (pose) {
        activeDrivePose = pose;
        activePlayerPos = { x: pose.x, z: pose.z };
        activeViewStats = viewOptimizer.update(dt, viewMode, sectorStreamer, activePlayerPos);
        const gpsStateDrive = gpsNavigator.update(dt, pose);
        radarEntities.viewStats = activeViewStats;
        radarEntities.gpsState = gpsStateDrive;
        fpsHud.update(dt, pose, radarEntities);
        skyDome.mesh.position.set(pose.x, pose.y, pose.z);
        updateSunLightCenter(pose.x, pose.y, pose.z);

        if (streamFocusTimer <= 0) {
          streamFocusTimer = (pose.speedMs || 0) > 18 ? 0.14 : 0.22;
          sectorStreamer.updateFocus(pose.x, pose.z, pose.dirX, pose.dirZ, {
            mode: viewMode,
            drawDistance: viewOptimizer.getEffectiveDrawDistance(viewMode),
            speedMs: pose.speedMs || 0
          });
        }
        if (state.trafficCtrl && trafficContextTimer <= 0) {
          trafficContextTimer = 0.95;
          const ctxRes = state.trafficCtrl.updateContextFocus(activePlayerPos, pose.speedMs || 0, state.streetsData, state.buildingsData);
          syncTrafficZoneToStreamer();
          if (ctxRes.needPedGraph) state.trafficNetworkDirty = true;
          if (state.trafficNetworkDirty && trafficRebuildCooldown <= 0 && (sectorStreamer.loadingSectors.size === 0 || (pose.speedMs || 0) < 12)) {
            state.trafficCtrl.updateRoadNetwork(state.streetsData, state.buildingsData, state.elevationSampler, activePlayerPos, pose.speedMs || 0);
            state.trafficNetworkDirty = false;
            trafficRebuildCooldown = 1.8;
            syncTrafficZoneToStreamer();
          }
          refreshTrafficStatsUI();
        }
      }
    } else if (state.walkMode) {
      const nearVisible = viewOptimizer.getNearbyVisibleBuildingGroups();
      const radarEntities = state.trafficCtrl ? state.trafficCtrl.getRadarEntities() : {
        vehicles: [], vehicleCount: 0, pedestrians: [], pedestrianCount: 0
      };
      const parkedCarInfo = vehicleController.getParkedCarInfo();
      radarEntities.parkedCar = parkedCarInfo;

      const surfaceQueryWalk = function (x, z) { return sectorStreamer.querySurfaceWeather ? sectorStreamer.querySurfaceWeather(x, z) : null; };
      const pose = fpsController.update(
        dt,
        nearVisible.length > 0 ? nearVisible : sectorStreamer.buildingGroups,
        radarEntities,
        surfaceQueryWalk
      );
      vehicleController.update(dt, null, null, { weather: state.currentWeather });
      if (state.trafficCtrl) {
        state.trafficCtrl.update(dt, pose, null, parkedCarInfo);
      }
      if (pose) {
        activePlayerPos = { x: pose.x, z: pose.z };
        activeViewStats = viewOptimizer.update(dt, viewMode, sectorStreamer, activePlayerPos);

        const gpsStateWalk = gpsNavigator.update(dt, pose);
        radarEntities.viewStats = activeViewStats;
        radarEntities.gpsState = gpsStateWalk;

        if (vehicleController.isPlayerNearParkedCar(pose.x, pose.z, 6.0)) {
          radarEntities.nearbyVehicleLabel = 'Subir a tu ' + vehicleController.spec.name;
        } else if (state.trafficCtrl && state.trafficCtrl.findNearestVehicle) {
          const nearAi = state.trafficCtrl.findNearestVehicle(pose.x, pose.z, 7.0);
          radarEntities.nearbyVehicleLabel = nearAi ? ('Subir a ' + nearAi.name) : '';
        } else {
          radarEntities.nearbyVehicleLabel = '';
        }

        fpsHud.update(dt, pose, radarEntities);
        skyDome.mesh.position.set(pose.x, pose.y, pose.z);
        updateSunLightCenter(pose.x, pose.y, pose.z);

        if (streamFocusTimer <= 0) {
          streamFocusTimer = 0.24;
          sectorStreamer.updateFocus(pose.x, pose.z, -Math.sin(pose.yaw), -Math.cos(pose.yaw), {
            mode: viewMode,
            drawDistance: viewOptimizer.getEffectiveDrawDistance(viewMode),
            speedMs: pose.speedMs || 0
          });
        }
        if (state.trafficCtrl && trafficContextTimer <= 0) {
          trafficContextTimer = 1.2;
          const ctxResW = state.trafficCtrl.updateContextFocus(activePlayerPos, pose.speedMs || 0, state.streetsData, state.buildingsData);
          syncTrafficZoneToStreamer();
          if (ctxResW.needPedGraph) state.trafficNetworkDirty = true;
          if (state.trafficNetworkDirty && trafficRebuildCooldown <= 0 && sectorStreamer.loadingSectors.size === 0) {
            state.trafficCtrl.updateRoadNetwork(state.streetsData, state.buildingsData, state.elevationSampler, activePlayerPos, pose.speedMs || 0);
            state.trafficNetworkDirty = false;
            trafficRebuildCooldown = 1.6;
            syncTrafficZoneToStreamer();
          }
          refreshTrafficStatsUI();
        }
      }
    } else if (state.startMenuOpen) {
      // Fondo animado suave sobre la cúpula celeste sincronizada con la hora del sistema
      if (!state.worldLoadedOnce) {
        const ang = elapsedSec * 0.045;
        camera.position.set(Math.sin(ang) * 40, 28, Math.cos(ang) * 40);
        camera.lookAt(Math.sin(ang + 1.2) * 180, 56, Math.cos(ang + 1.2) * 180);
        skyDome.mesh.position.set(camera.position.x, 0, camera.position.z);
      } else {
        controls.update();
        skyDome.mesh.position.set(camera.position.x, 0, camera.position.z);
      }
    } else {
      // Desplazamiento fluido con teclado (WASD / Flechas + Shift rápido) en vista Orbital
      if (state.orbitKeys.size > 0 && dom.perspectiveModal.classList.contains('hidden') && dom.gpsMapModal.classList.contains('hidden')) {
        let moveFwd = 0, moveRight = 0;
        if (state.orbitKeys.has('KeyW') || state.orbitKeys.has('ArrowUp')) moveFwd += 1;
        if (state.orbitKeys.has('KeyS') || state.orbitKeys.has('ArrowDown')) moveFwd -= 1;
        if (state.orbitKeys.has('KeyD') || state.orbitKeys.has('ArrowRight')) moveRight += 1;
        if (state.orbitKeys.has('KeyA') || state.orbitKeys.has('ArrowLeft')) moveRight -= 1;

        if (moveFwd !== 0 || moveRight !== 0) {
          const camDir3 = TMP_ORBIT_DIR;
          camera.getWorldDirection(camDir3);
          let fx = camDir3.x, fz = camDir3.z;
          const fl = Math.hypot(fx, fz) || 1;
          fx /= fl; fz /= fl;
          const rx = -fz, rz = fx;

          let dx = fx * moveFwd + rx * moveRight;
          let dz = fz * moveFwd + rz * moveRight;
          const dl = Math.hypot(dx, dz) || 1;
          dx /= dl; dz /= dl;

          const camDistPan = camera.position.distanceTo(controls.target);
          const fast = (state.orbitKeys.has('ShiftLeft') || state.orbitKeys.has('ShiftRight')) ? 2.4 : 1.0;
          const panSpeed = Math.max(45, Math.min(380, camDistPan * 0.72)) * fast;
          const stepX = dx * panSpeed * dt;
          const stepZ = dz * panSpeed * dt;
          controls.target.x += stepX;
          controls.target.z += stepZ;
          camera.position.x += stepX;
          camera.position.z += stepZ;
        }
      }

      controls.update();

      // Adaptar altura del objetivo orbital al relieve real para no atravesar montañas/valles
      if (state.elevationSampler) {
        const tgtGround = state.elevationSampler.getSceneY(controls.target.x, controls.target.z);
        const desiredTgtY = tgtGround + 6.0;
        const dyTgt = (desiredTgtY - controls.target.y) * Math.min(1, dt * 3.5);
        controls.target.y += dyTgt;
        camera.position.y += dyTgt;
      }

      if (gpsNavigator.active) gpsNavigator.update(dt, null);
      const orbitFocusPos = { x: controls.target.x, z: controls.target.z };
      activeViewStats = viewOptimizer.update(dt, 'orbit', sectorStreamer, orbitFocusPos);
      skyDome.mesh.position.set(camera.position.x, 0, camera.position.z);
      updateSunLightCenter(controls.target.x, controls.target.y, controls.target.z);

      if (streamFocusTimer <= 0) {
        streamFocusTimer = 0.28;
        const camDistNow = camera.position.distanceTo(controls.target);
        setShadowFrustumSize(Math.max(130, Math.min(380, camDistNow * 0.85)));

        const camDirNow = TMP_STREAM_DIR;
        camera.getWorldDirection(camDirNow);
        const hLen = Math.hypot(camDirNow.x, camDirNow.z) || 1;

        const orbitFast = (state.orbitKeys.has('ShiftLeft') || state.orbitKeys.has('ShiftRight')) ? 2.4 : 1.0;
        const orbitSpd = state.orbitKeys.size > 0 ? Math.max(45, Math.min(380, camDistNow * 0.72)) * orbitFast : 0;
        sectorStreamer.updateFocus(
          controls.target.x,
          controls.target.z,
          camDirNow.x / hLen,
          camDirNow.z / hLen,
          {
            mode: 'orbit',
            cameraDist: camDistNow,
            drawDistance: Math.max(220, Math.min(520, camDistNow * 1.1)),
            speedMs: orbitSpd
          }
        );

        // Actualizar HUD de coordenadas al desplazarse por el mundo en Órbita
        if (state.projection && state.elevationSampler) {
          const llT = state.projection.xzToLatLon(controls.target.x, controls.target.z);
          const evT = state.elevationSampler.getRawElevation(controls.target.x, controls.target.z);
          const tSurfO = sectorStreamer.queryTerrainSurface ? sectorStreamer.queryTerrainSurface(controls.target.x, controls.target.z) : null;
          const swO = sectorStreamer.querySurfaceWeather ? sectorStreamer.querySurfaceWeather(controls.target.x, controls.target.z) : null;
          const swTagO = (swO && swO.kind !== 'dry') ? (' · ' + swO.label) : '';
          dom.hudCoords.textContent = 'Lat: ' + llT.lat.toFixed(5) + ' | Lon: ' + llT.lon.toFixed(5) + ' | Alt: ' + evT.toFixed(1) + ' m' + (tSurfO ? (' | ' + tSurfO.label) : '') + swTagO;
        }
      }
    }

    // Reanclado automático de origen flotante (Floating Origin) si te alejas > 10 km del origen inicial:
    // mantiene precisión milimétrica Float32 y proyección geográfica exacta por todo el planeta.
    const recenterLimit = GW.CONFIG.WORLD_RECENTER_DIST_M || 10000;
    const checkPos = activePlayerPos || { x: controls.target.x, z: controls.target.z };
    if (!state.recenteringWorld && state.projection && Math.hypot(checkPos.x, checkPos.z) > recenterLimit) {
      state.recenteringWorld = true;
      const newLL = state.projection.xzToLatLon(checkPos.x, checkPos.z);
      dom.latInput.value = newLL.lat.toFixed(5);
      dom.lonInput.value = newLL.lon.toFixed(5);
      const recOpts = { silentRecenter: true };
      if (state.driveMode) {
        recOpts.keepDriveMode = true;
        recOpts.keepCarYaw = vehicleController.yaw;
        recOpts.keepSpeed = vehicleController.forwardSpeed;
      } else if (state.walkMode) {
        recOpts.keepWalkMode = true;
        recOpts.keepYaw = fpsController.yaw;
      } else {
        recOpts.keepOrbitOffset = {
          x: camera.position.x - controls.target.x,
          y: camera.position.y - controls.target.y,
          z: camera.position.z - controls.target.z
        };
      }
      loadZone(newLL.lat, newLL.lon, recOpts).finally(function () {
        state.recenteringWorld = false;
      });
    }

    if (uiOptTimer <= 0 && activeViewStats) {
      uiOptTimer = 0.4;
      refreshGpuMemoryUI();
      if (gpsNavigator.active) updateGpsPanelsUI(gpsNavigator.getHudState());
      setPill(
        dom.statusViewOpt,
        activeViewStats.lod0Buildings + ' det + ' + activeViewStats.lod1Buildings + ' caja / ' + activeViewStats.totalBuildings,
        activeViewStats.visibleBuildings > 0 ? 'pill-ok' : 'pill-idle'
      );
    }

    // Actualizar motor de audio procedural (viento, lluvia, truenos, olas en costa, río y motor del coche)
    const audioPos = activePlayerPos || { x: camera.position.x, z: camera.position.z };
    const groundAtCam = state.elevationSampler ? state.elevationSampler.getSceneY(audioPos.x, audioPos.z) : 0;
    const camAltAboveGround = Math.max(0, camera.position.y - groundAtCam);
    const waterProx = sectorStreamer.queryWaterProximity(audioPos.x, audioPos.z);
    audioEngine.update(dt, {
      weather: state.currentWeather,
      lightningFlash: flash,
      waterProx: waterProx,
      cameraAltitude: camAltAboveGround,
      drivePose: activeDrivePose
    });

    // Medición EMA de FPS + Escalado dinámico de PixelRatio (Auto-DPR)
    if (dt > 0.0005) {
      const instFps = Math.min(120, 1 / dt);
      perfState.emaFps = perfState.emaFps * 0.92 + instFps * 0.08;
    }
    if (perfState.adaptiveDpr && !state.startMenuOpen) {
      perfState.dprEvalTimer -= dt;
      if (perfState.dprEvalTimer <= 0) {
        perfState.dprEvalTimer = 1.2;
        if (perfState.emaFps < 40 && perfState.currentDpr > perfState.minDpr + 0.02) {
          perfState.lowFpsStreak++;
          perfState.highFpsStreak = 0;
          if (perfState.lowFpsStreak >= 2) {
            perfState.currentDpr = Math.max(perfState.minDpr, Number((perfState.currentDpr - 0.15).toFixed(2)));
            renderer.setPixelRatio(perfState.currentDpr);
            perfState.lowFpsStreak = 0;
          }
        } else if (perfState.emaFps > 55 && perfState.currentDpr < perfState.maxDpr - 0.02) {
          perfState.highFpsStreak++;
          perfState.lowFpsStreak = 0;
          if (perfState.highFpsStreak >= 3) {
            perfState.currentDpr = Math.min(perfState.maxDpr, Number((perfState.currentDpr + 0.10).toFixed(2)));
            renderer.setPixelRatio(perfState.currentDpr);
            perfState.highFpsStreak = 0;
          }
        } else {
          perfState.lowFpsStreak = 0;
          perfState.highFpsStreak = 0;
        }
      }
    }

    // Actualización inteligente del Shadow Map (solo renderiza sombras cuando hay movimiento/tráfico/cambios reales)
    perfState.shadowTimer -= dt;
    const hasMovingEntities = isInGameMode() && !worldFrozen;
    if ((hasMovingEntities || perfState.shadowDirty) && perfState.shadowTimer <= 0) {
      renderer.shadowMap.needsUpdate = true;
      perfState.shadowDirty = false;
      perfState.shadowTimer = hasMovingEntities ? perfState.shadowInterval : 0.08;
    }

    renderer.render(scene, camera);
  }

  // =========================================================================
  // Menú Inicial de Selección de Destino y Opciones (Arranque)
  // =========================================================================
  const START_FEATURED_PLACES = [
    { name: 'Orihuela Centro', subtitle: 'Río Segura · Casco histórico', lat: 38.0848, lon: -0.9440, icon: '🏛️', cats: ['spain', 'coast'] },
    { name: 'Torrevieja Puerto y Mar', subtitle: 'Marina, barcos y costa mediterránea', lat: 37.9776, lon: -0.6828, icon: '⛵', cats: ['spain', 'coast'] },
    { name: 'Playa de La Mata', subtitle: 'Torrevieja · Arena y olas 3D', lat: 38.0235, lon: -0.6540, icon: '🏖️', cats: ['spain', 'coast'] },
    { name: 'Embalse de La Pedrera', subtitle: 'Alicante · Pantano y relieve', lat: 38.0155, lon: -0.8315, icon: '💧', cats: ['spain', 'coast'] },
    { name: 'San Sebastián', subtitle: 'Bahía de La Concha y monte Igueldo', lat: 43.3170, lon: -1.9885, icon: '🌊', cats: ['spain', 'coast'] },
    { name: 'Toledo Histórico', subtitle: 'Alcázar y meandro del Río Tajo', lat: 39.8571, lon: -4.0245, icon: '🏰', cats: ['spain'] },
    { name: 'Madrid Puerta del Sol', subtitle: 'Centro urbano monumental', lat: 40.4169, lon: -3.7035, icon: '🏙️', cats: ['spain'] },
    { name: 'Murcia Catedral', subtitle: 'Plaza Belluga y Río Segura', lat: 37.9840, lon: -1.1286, icon: '⛪', cats: ['spain'] },
    { name: 'París — Torre Eiffel', subtitle: 'Campo de Marte y Río Sena', lat: 48.8584, lon: 2.2945, icon: '🗼', cats: ['world'] },
    { name: 'Tokio — Shibuya', subtitle: 'Cruce de Shibuya y rascacielos', lat: 35.6595, lon: 139.7004, icon: '🗾', cats: ['world'] }
  ];

  const startMenuState = {
    category: 'all',
    selectedLat: 38.0848,
    selectedLon: -0.9440,
    selectedLabel: 'Orihuela Centro (Río Segura)',
    launchMode: 'orbit',
    searchResults: [],
    searchHighlight: -1,
    searchTimer: null
  };

  function closeStartSearchDropdown() {
    if (dom.startSearchDropdown) dom.startSearchDropdown.classList.add('hidden');
    startMenuState.searchHighlight = -1;
  }

  function updateStartMenuSummary() {
    const modeNames = { orbit: 'Órbita', walk: '1ª Persona', drive: 'Conducir' };
    const weatherSel = dom.startWeatherMode;
    const weatherLabel = weatherSel && weatherSel.selectedOptions[0]
      ? weatherSel.selectedOptions[0].textContent.replace(/^Manual:\s*/i, '')
      : 'Clima real';
    if (dom.startSelectedLabel) {
      dom.startSelectedLabel.textContent = startMenuState.selectedLabel;
    }
    if (dom.startLaunchSummary) {
      dom.startLaunchSummary.innerHTML =
        'Destino: <strong>' + escapeHtml(startMenuState.selectedLabel) + '</strong> · Modo <strong>' +
        (modeNames[startMenuState.launchMode] || 'Órbita') + '</strong> · ' + escapeHtml(weatherLabel);
    }
  }

  function selectStartDestination(lat, lon, label) {
    startMenuState.selectedLat = lat;
    startMenuState.selectedLon = lon;
    startMenuState.selectedLabel = label || (lat.toFixed(4) + ', ' + lon.toFixed(4));
    dom.startLatInput.value = lat.toFixed(5);
    dom.startLonInput.value = lon.toFixed(5);
    dom.latInput.value = lat.toFixed(5);
    dom.lonInput.value = lon.toFixed(5);

    // Actualizar cielo de vista previa según la posición solar real de ese lugar
    updateSunPosition(dom.startSyncTime.checked ? null : parseFloat(dom.startSunHour.value));
    renderStartPresetsGrid();
    updateStartMenuSummary();
  }

  function renderStartPresetsGrid() {
    if (!dom.startPresetsGrid) return;
    dom.startPresetsGrid.innerHTML = '';

    let items = [];
    if (startMenuState.category === 'recent') {
      const recents = (GW.Sources && GW.Sources.Geocoder) ? GW.Sources.Geocoder.loadRecentPlaces() : [];
      items = recents.map(function (r) {
        return {
          name: r.name || r.fullLabel || 'Lugar reciente',
          subtitle: r.subtitle || (r.lat.toFixed(4) + ', ' + r.lon.toFixed(4)),
          lat: r.lat,
          lon: r.lon,
          icon: r.icon || '🕒'
        };
      });
      if (items.length === 0) {
        dom.startPresetsGrid.innerHTML = '<div class="place-search-status" style="grid-column:1/-1">Todavía no hay lugares recientes. Usa el buscador de arriba o elige un destino destacado.</div>';
        return;
      }
    } else if (startMenuState.category === 'all') {
      items = START_FEATURED_PLACES;
    } else {
      items = START_FEATURED_PLACES.filter(function (p) {
        return p.cats.indexOf(startMenuState.category) !== -1;
      });
    }

    for (let i = 0; i < items.length; i++) {
      const p = items[i];
      const isSelected = Math.abs(p.lat - startMenuState.selectedLat) < 0.002 &&
        Math.abs(p.lon - startMenuState.selectedLon) < 0.002;

      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'start-place-card' + (isSelected ? ' selected' : '');
      card.innerHTML =
        '<span class="start-place-ico">' + escapeHtml(p.icon || '📍') + '</span>' +
        '<span class="start-place-text">' +
          '<strong>' + escapeHtml(p.name) + '</strong>' +
          '<span>' + escapeHtml(p.subtitle) + '</span>' +
        '</span>';

      card.addEventListener('click', (function (place) {
        return function () {
          selectStartDestination(place.lat, place.lon, place.name);
        };
      })(p));

      card.addEventListener('dblclick', (function (place) {
        return function () {
          selectStartDestination(place.lat, place.lon, place.name);
          launchFromStartMenu();
        };
      })(p));

      dom.startPresetsGrid.appendChild(card);
    }
  }

  function renderStartSearchDropdown(items, opts) {
    const o = opts || {};
    startMenuState.searchResults = items || [];
    startMenuState.searchHighlight = startMenuState.searchResults.length > 0 ? 0 : -1;
    dom.startSearchDropdown.innerHTML = '';

    if (o.loading) {
      dom.startSearchDropdown.innerHTML = '<div class="place-search-status">Buscando en OpenStreetMap...</div>';
      dom.startSearchDropdown.classList.remove('hidden');
      return;
    }
    if (o.error) {
      dom.startSearchDropdown.innerHTML = '<div class="place-search-status err">' + escapeHtml(o.error) + '</div>';
      dom.startSearchDropdown.classList.remove('hidden');
      return;
    }
    if (startMenuState.searchResults.length === 0) {
      dom.startSearchDropdown.innerHTML = '<div class="place-search-status">Sin resultados para "' + escapeHtml(o.query || '') + '"</div>';
      dom.startSearchDropdown.classList.remove('hidden');
      return;
    }

    for (let i = 0; i < startMenuState.searchResults.length; i++) {
      const p = startMenuState.searchResults[i];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'place-search-item' + (i === startMenuState.searchHighlight ? ' active' : '');
      btn.innerHTML =
        '<span class="place-search-icon">' + escapeHtml(p.icon || '📍') + '</span>' +
        '<span class="place-search-main">' +
          '<strong>' + escapeHtml(p.name || '') + '</strong>' +
          '<span>' + escapeHtml(p.subtitle || (p.lat.toFixed(4) + ', ' + p.lon.toFixed(4))) + '</span>' +
        '</span>' +
        '<span class="place-search-badge">' + escapeHtml(p.typeLabel || 'Lugar') + '</span>';

      btn.addEventListener('mousedown', (function (placeObj) {
        return function (ev) {
          ev.preventDefault();
          closeStartSearchDropdown();
          dom.startSearchInput.value = placeObj.name || placeObj.fullLabel || '';
          if (GW.Sources && GW.Sources.Geocoder) GW.Sources.Geocoder.saveRecentPlace(placeObj);
          selectStartDestination(placeObj.lat, placeObj.lon, placeObj.fullLabel || placeObj.name);
        };
      })(p));

      dom.startSearchDropdown.appendChild(btn);
    }

    const foot = document.createElement('div');
    foot.className = 'place-search-footer';
    foot.innerHTML = '<span>' + escapeHtml(o.source || 'OpenStreetMap (Nominatim)') + '</span><span>↑↓ Elegir · Enter Seleccionar</span>';
    dom.startSearchDropdown.appendChild(foot);
    dom.startSearchDropdown.classList.remove('hidden');
  }

  function updateStartSearchHighlight(newIdx) {
    const btns = dom.startSearchDropdown.querySelectorAll('.place-search-item');
    if (btns.length === 0) { startMenuState.searchHighlight = -1; return; }
    startMenuState.searchHighlight = ((newIdx % btns.length) + btns.length) % btns.length;
    for (let i = 0; i < btns.length; i++) {
      btns[i].classList.toggle('active', i === startMenuState.searchHighlight);
    }
    if (btns[startMenuState.searchHighlight] && btns[startMenuState.searchHighlight].scrollIntoView) {
      btns[startMenuState.searchHighlight].scrollIntoView({ block: 'nearest' });
    }
  }

  async function executeStartSearch(selectFirst) {
    const q = String(dom.startSearchInput.value || '').trim();
    if (!q || !GW.Sources || !GW.Sources.Geocoder) {
      closeStartSearchDropdown();
      return;
    }
    renderStartSearchDropdown([], { loading: true });
    try {
      const res = await GW.Sources.Geocoder.searchPlaces(q, { limit: 7 });
      if (res.aborted) return;
      if (selectFirst && res.results.length > 0) {
        const first = res.results[0];
        closeStartSearchDropdown();
        dom.startSearchInput.value = first.name || first.fullLabel || '';
        GW.Sources.Geocoder.saveRecentPlace(first);
        selectStartDestination(first.lat, first.lon, first.fullLabel || first.name);
      } else {
        renderStartSearchDropdown(res.results, { query: q, source: res.source || 'Nominatim OSM' });
      }
    } catch (err) {
      renderStartSearchDropdown([], { error: 'Error buscando en OSM: ' + (err && err.message ? err.message : 'Sin conexión') });
    }
  }

  function syncStartMenuFromAppState() {
    const curCoords = getActiveCoordsForEnvironment();
    startMenuState.selectedLat = curCoords.lat;
    startMenuState.selectedLon = curCoords.lon;
    dom.startLatInput.value = curCoords.lat.toFixed(5);
    dom.startLonInput.value = curCoords.lon.toFixed(5);

    startMenuState.launchMode = state.driveMode ? 'drive' : (state.walkMode ? 'walk' : 'orbit');
    const modeCards = dom.startModeGrid.querySelectorAll('.start-mode-card');
    for (let i = 0; i < modeCards.length; i++) {
      modeCards[i].classList.toggle('active', modeCards[i].getAttribute('data-mode') === startMenuState.launchMode);
    }

    dom.startSyncTime.checked = state.syncSystemTime;
    const nowDec = new Date().getHours() + new Date().getMinutes() / 60;
    const curHour = state.syncSystemTime ? nowDec : parseFloat(dom.sunHour.value);
    dom.startSunHour.value = curHour.toFixed(2);
    dom.startSunHourVal.textContent = GW.Sources.LiveWeather.formatHourHHMM(curHour) +
      (state.syncSystemTime ? ' (Sistema)' : ' (Manual)');

    dom.startWeatherMode.value = state.weatherMode;
    dom.startQuality.value = dom.graphicsQualitySelect.value;
    dom.startAutoStream.checked = dom.autoStreamSectors.checked;
    dom.startLod1.checked = dom.lod1Enabled.checked;
    dom.startPersistentCache.checked = dom.usePersistentCache.checked;
    dom.startTrafficDensity.value = dom.trafficDensity.value;
    dom.startTrafficDensityVal.textContent = dom.trafficDensity.value + '%';
    dom.startAudioEnabled.checked = audioEngine.enabled;
    dom.startAudioVolume.value = Math.round(audioEngine.masterVolume * 100);
    dom.startAudioVolumeVal.textContent = Math.round(audioEngine.masterVolume * 100) + '%';

    dom.startMenuCancelBtn.classList.toggle('hidden', !state.worldLoadedOnce);
    renderStartPresetsGrid();
    updateStartMenuSummary();
  }

  function openStartMenu() {
    if (isInGameMode()) {
      fpsController.exitPointerLock();
      vehicleController.exitPointerLock();
    }
    state.startMenuOpen = true;
    state.orbitKeys.clear();
    document.body.classList.add('start-menu-open');
    dom.startMenuOverlay.classList.remove('hidden');
    syncStartMenuFromAppState();
  }

  function closeStartMenu() {
    state.startMenuOpen = false;
    closeStartSearchDropdown();
    dom.startMenuOverlay.classList.add('hidden');
    document.body.classList.remove('start-menu-open');
  }

  function launchFromStartMenu() {
    const lat = parseFloat(dom.startLatInput.value);
    const lon = parseFloat(dom.startLonInput.value);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
      alert('Introduce coordenadas válidas o elige un destino.');
      return;
    }

    // 1. Aplicar todas las opciones elegidas al panel lateral y motores
    state.syncSystemTime = dom.startSyncTime.checked;
    dom.syncSystemTime.checked = state.syncSystemTime;
    if (!state.syncSystemTime) {
      dom.sunHour.value = dom.startSunHour.value;
    }

    state.weatherMode = dom.startWeatherMode.value;
    dom.weatherModeSelect.value = state.weatherMode;

    dom.graphicsQualitySelect.value = dom.startQuality.value;

    dom.autoStreamSectors.checked = dom.startAutoStream.checked;
    sectorStreamer.setAutoStreamEnabled(dom.startAutoStream.checked);

    dom.lod1Enabled.checked = dom.startLod1.checked;
    viewOptimizer.setLod1Enabled(dom.startLod1.checked);
    dom.usePersistentCache.checked = dom.startPersistentCache.checked;
    sectorStreamer.setPersistentCacheEnabled(dom.startPersistentCache.checked);
    refreshViewDistanceLabel();

    dom.trafficDensity.value = dom.startTrafficDensity.value;
    dom.trafficDensityVal.textContent = dom.startTrafficDensity.value + '%';

    const wantAudio = dom.startAudioEnabled.checked;
    const volPct = parseFloat(dom.startAudioVolume.value);
    dom.audioVolume.value = volPct;
    dom.audioVolumeVal.textContent = Math.round(volPct) + '%';
    audioEngine.setMasterVolume(volPct / 100);
    audioEngine.setEnabled(wantAudio);
    if (wantAudio) audioEngine.unlock();
    syncAudioButtonsUI();

    dom.latInput.value = lat.toFixed(5);
    dom.lonInput.value = lon.toFixed(5);

    // 2. Cerrar el menú inicial y arrancar la carga en el modo elegido
    state.worldLoadedOnce = true;
    closeStartMenu();

    const mode = startMenuState.launchMode;
    loadZone(lat, lon, {
      placeLabel: startMenuState.selectedLabel,
      startInWalkMode: mode === 'walk',
      startInDriveMode: mode === 'drive',
      forceOrbitMode: mode === 'orbit'
    });
  }

  // Listeners del Menú Inicial
  dom.openStartMenuBtn.addEventListener('click', openStartMenu);
  dom.startMenuCancelBtn.addEventListener('click', closeStartMenu);
  dom.startLaunchBtn.addEventListener('click', launchFromStartMenu);

  dom.startCatTabs.addEventListener('click', function (e) {
    const btn = e.target.closest('.start-cat-btn');
    if (!btn) return;
    startMenuState.category = btn.getAttribute('data-cat') || 'all';
    const allBtns = dom.startCatTabs.querySelectorAll('.start-cat-btn');
    for (let i = 0; i < allBtns.length; i++) {
      allBtns[i].classList.toggle('active', allBtns[i] === btn);
    }
    renderStartPresetsGrid();
  });

  dom.startModeGrid.addEventListener('click', function (e) {
    const card = e.target.closest('.start-mode-card');
    if (!card) return;
    startMenuState.launchMode = card.getAttribute('data-mode') || 'orbit';
    const allCards = dom.startModeGrid.querySelectorAll('.start-mode-card');
    for (let i = 0; i < allCards.length; i++) {
      allCards[i].classList.toggle('active', allCards[i] === card);
    }
    updateStartMenuSummary();
  });

  dom.startLatInput.addEventListener('change', function () {
    const lat = parseFloat(dom.startLatInput.value);
    const lon = parseFloat(dom.startLonInput.value);
    if (Number.isFinite(lat) && Number.isFinite(lon)) {
      selectStartDestination(lat, lon, 'Coordenadas (' + lat.toFixed(4) + ', ' + lon.toFixed(4) + ')');
    }
  });
  dom.startLonInput.addEventListener('change', function () {
    const lat = parseFloat(dom.startLatInput.value);
    const lon = parseFloat(dom.startLonInput.value);
    if (Number.isFinite(lat) && Number.isFinite(lon)) {
      selectStartDestination(lat, lon, 'Coordenadas (' + lat.toFixed(4) + ', ' + lon.toFixed(4) + ')');
    }
  });

  dom.startSearchInput.addEventListener('input', function () {
    clearTimeout(startMenuState.searchTimer);
    const q = String(dom.startSearchInput.value || '').trim();
    if (q.length === 0) {
      closeStartSearchDropdown();
      return;
    }
    if (GW.Sources && GW.Sources.Geocoder && GW.Sources.Geocoder.parseDirectCoordinates(q)) {
      executeStartSearch(false);
      return;
    }
    if (q.length < 3) {
      closeStartSearchDropdown();
      return;
    }
    startMenuState.searchTimer = setTimeout(function () { executeStartSearch(false); }, 420);
  });

  dom.startSearchInput.addEventListener('keydown', function (e) {
    if (e.code === 'ArrowDown') {
      if (!dom.startSearchDropdown.classList.contains('hidden') && startMenuState.searchResults.length > 0) {
        e.preventDefault();
        updateStartSearchHighlight(startMenuState.searchHighlight + 1);
      }
    } else if (e.code === 'ArrowUp') {
      if (!dom.startSearchDropdown.classList.contains('hidden') && startMenuState.searchResults.length > 0) {
        e.preventDefault();
        updateStartSearchHighlight(startMenuState.searchHighlight - 1);
      }
    } else if (e.code === 'Enter') {
      e.preventDefault();
      clearTimeout(startMenuState.searchTimer);
      if (!dom.startSearchDropdown.classList.contains('hidden') && startMenuState.searchHighlight >= 0 && startMenuState.searchResults[startMenuState.searchHighlight]) {
        const picked = startMenuState.searchResults[startMenuState.searchHighlight];
        closeStartSearchDropdown();
        dom.startSearchInput.value = picked.name || picked.fullLabel || '';
        if (GW.Sources && GW.Sources.Geocoder) GW.Sources.Geocoder.saveRecentPlace(picked);
        selectStartDestination(picked.lat, picked.lon, picked.fullLabel || picked.name);
      } else {
        executeStartSearch(true);
      }
    }
  });

  dom.startSearchBtn.addEventListener('click', function () {
    clearTimeout(startMenuState.searchTimer);
    executeStartSearch(true);
  });

  document.addEventListener('pointerdown', function (e) {
    if (dom.startSearchWrap && !dom.startSearchWrap.contains(e.target)) {
      closeStartSearchDropdown();
    }
  });

  dom.startGeoBtn.addEventListener('click', function () {
    if (!navigator.geolocation) {
      alert('Tu navegador no soporta geolocalización GPS.');
      return;
    }
    const prevTxt = dom.startGeoBtn.textContent;
    dom.startGeoBtn.disabled = true;
    dom.startGeoBtn.textContent = '📍 Buscando...';
    navigator.geolocation.getCurrentPosition(
      function (pos) {
        dom.startGeoBtn.disabled = false;
        dom.startGeoBtn.textContent = prevTxt;
        selectStartDestination(pos.coords.latitude, pos.coords.longitude, 'Mi ubicación GPS actual');
      },
      function (err) {
        dom.startGeoBtn.disabled = false;
        dom.startGeoBtn.textContent = prevTxt;
        alert('No se pudo obtener la ubicación GPS (' + (err && err.message ? err.message : 'permiso denegado') + ').');
      },
      { enableHighAccuracy: true, timeout: 9000 }
    );
  });

  dom.startSyncTime.addEventListener('change', function () {
    state.syncSystemTime = dom.startSyncTime.checked;
    dom.syncSystemTime.checked = state.syncSystemTime;
    const h = state.syncSystemTime ? null : parseFloat(dom.startSunHour.value);
    updateSunPosition(h);
    const dispH = state.syncSystemTime ? (new Date().getHours() + new Date().getMinutes() / 60) : parseFloat(dom.startSunHour.value);
    dom.startSunHour.value = dispH.toFixed(2);
    dom.startSunHourVal.textContent = GW.Sources.LiveWeather.formatHourHHMM(dispH) +
      (state.syncSystemTime ? ' (Sistema)' : ' (Manual)');
  });

  dom.startSunHour.addEventListener('input', function () {
    dom.startSyncTime.checked = false;
    state.syncSystemTime = false;
    dom.syncSystemTime.checked = false;
    const h = parseFloat(dom.startSunHour.value);
    dom.startSunHourVal.textContent = GW.Sources.LiveWeather.formatHourHHMM(h) + ' (Manual)';
    dom.sunHour.value = h;
    updateSunPosition(h);
  });

  dom.startWeatherMode.addEventListener('change', function () {
    state.weatherMode = dom.startWeatherMode.value;
    dom.weatherModeSelect.value = state.weatherMode;
    if (state.weatherMode !== 'live') {
      state.currentWeather = GW.Sources.LiveWeather.createPresetWeather(state.weatherMode);
      weatherSystem.applyWeather(state.currentWeather);
      if (sectorStreamer.syncSurfaceWeatherPreset) sectorStreamer.syncSurfaceWeatherPreset(state.currentWeather, true);
      updateSunPosition(state.syncSystemTime ? null : parseFloat(dom.startSunHour.value));
    }
    updateStartMenuSummary();
  });

  dom.startTrafficDensity.addEventListener('input', function () {
    dom.startTrafficDensityVal.textContent = dom.startTrafficDensity.value + '%';
  });

  dom.startAudioVolume.addEventListener('input', function () {
    const pct = Math.round(parseFloat(dom.startAudioVolume.value));
    dom.startAudioVolumeVal.textContent = pct + '%';
    if (pct > 0 && !dom.startAudioEnabled.checked) dom.startAudioEnabled.checked = true;
  });

  // Arranque inicial: mostrar Menú Inicial sobre la atmósfera viva SIN descargar ningún sector hasta elegir destino
  updateSunPosition(null);
  renderWeatherUI();
  syncAudioButtonsUI();
  syncEditorControlsFromState();
  renderSavedFacadesList();
  syncStartMenuFromAppState();
  animate();
})(window.GeoWorld = window.GeoWorld || {});
