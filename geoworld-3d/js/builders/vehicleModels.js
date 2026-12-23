// CATÁLOGO DE VEHÍCULOS REALES PROCEDURALES (100% Vanilla JS + Three.js r147)
// - 7 clases reales de vehículos europeos construidas íntegramente con código (THREE.Shape + ExtrudeGeometry
//   bevelled) para lograr perfiles laterales fieles, parabrisas/lunas inclinadas, capó esculpido, alerones,
//   parrillas, barras de techo, llantas de aleación multiparte y física propia de cada clase.
(function (GW) {
  'use strict';

  const VEHICLE_CATALOG = [
    {
      id: 'compacto',
      name: 'BMW Serie 1 (E81)',
      classLabel: 'Compacto',
      icon: '🚗',
      description: 'Hatchback 3 puertas ágil, morro largo y trasera deportiva',
      defaultColor: 0x16325b,
      colors: [0x16325b, 0xf1f5f9, 0x1e293b, 0x991b1b, 0x64748b, 0x065f46],
      arch: { len: 4.24, wid: 1.76, bodyH: 0.62, cabLen: 2.18, cabH: 0.56, cabOffZ: -0.22, wheelR: 0.32 },
      physics: { maxSpeed: 31.5, accel: 15.2, brake: 26.0, driftGrip: 2.0, grip: 9.2, steerRate: 8.2, boostSpeed: 40.0, boostAccel: 22.5, maxRpm: 6800, gears: [26, 52, 82, 112, 138, 175] },
      style: 'hatchback'
    },
    {
      id: 'utilitario',
      name: 'Utilitario Urbano',
      classLabel: 'Urbano',
      icon: '🚙',
      description: 'Corto, ligero y maniobrable en callejones estrechos',
      defaultColor: 0xdc2626,
      colors: [0xdc2626, 0xfef08a, 0xf8fafc, 0x2563eb, 0x1e293b, 0x10b981],
      arch: { len: 3.56, wid: 1.66, bodyH: 0.60, cabLen: 2.08, cabH: 0.60, cabOffZ: -0.18, wheelR: 0.29 },
      physics: { maxSpeed: 24.5, accel: 13.0, brake: 24.5, driftGrip: 2.3, grip: 9.0, steerRate: 9.2, boostSpeed: 31.0, boostAccel: 18.5, maxRpm: 6500, gears: [22, 42, 66, 92, 116, 145] },
      style: 'citycar'
    },
    {
      id: 'berlina',
      name: 'Berlina Ejecutiva',
      classLabel: 'Berlina',
      icon: '🚘',
      description: 'Sedán 3 volúmenes equilibrado, estable a alta velocidad',
      defaultColor: 0x334155,
      colors: [0x334155, 0x0f172a, 0xe2e8f0, 0x1e3a5f, 0x78716c, 0x7f1d1d],
      arch: { len: 4.72, wid: 1.82, bodyH: 0.62, cabLen: 2.28, cabH: 0.56, cabOffZ: -0.14, wheelR: 0.34 },
      physics: { maxSpeed: 33.5, accel: 15.8, brake: 27.0, driftGrip: 2.1, grip: 9.4, steerRate: 7.4, boostSpeed: 42.5, boostAccel: 23.5, maxRpm: 7000, gears: [28, 56, 88, 120, 150, 190] },
      style: 'sedan'
    },
    {
      id: 'deportivo',
      name: 'Coupé Deportivo GT',
      classLabel: 'Deportivo',
      icon: '🏎️',
      description: 'Perfil bajo, alerón trasero, doble escape y aceleración extrema',
      defaultColor: 0xb91c1c,
      colors: [0xb91c1c, 0xfacc15, 0x0284c7, 0xf8fafc, 0x111827, 0xea580c],
      arch: { len: 4.54, wid: 1.94, bodyH: 0.50, cabLen: 1.76, cabH: 0.46, cabOffZ: -0.18, wheelR: 0.35 },
      physics: { maxSpeed: 41.0, accel: 21.5, brake: 31.0, driftGrip: 1.8, grip: 10.6, steerRate: 8.8, boostSpeed: 50.0, boostAccel: 29.0, maxRpm: 8400, gears: [34, 68, 108, 148, 184, 230] },
      style: 'sportscar'
    },
    {
      id: 'suv',
      name: 'SUV Todoterreno 4x4',
      classLabel: 'SUV 4x4',
      icon: '🚐',
      description: 'Alta altura libre al suelo, barras de techo y gran agarre en nieve',
      defaultColor: 0x1e3a2f,
      colors: [0x1e3a2f, 0x1e293b, 0xf1f5f9, 0x475569, 0x7c2d12, 0x1d3557],
      arch: { len: 4.68, wid: 1.92, bodyH: 0.80, cabLen: 2.75, cabH: 0.68, cabOffZ: -0.26, wheelR: 0.40 },
      physics: { maxSpeed: 29.0, accel: 14.0, brake: 23.0, driftGrip: 2.5, grip: 9.8, steerRate: 6.8, boostSpeed: 36.5, boostAccel: 20.5, maxRpm: 6200, gears: [24, 48, 76, 104, 130, 165] },
      style: 'suv'
    },
    {
      id: 'pickup',
      name: 'Pick-Up Doble Cabina',
      classLabel: 'Pick-Up',
      icon: '🛻',
      description: 'Caja de carga trasera abierta, chasis robusto y rueda grande',
      defaultColor: 0x78350f,
      colors: [0x78350f, 0x1e293b, 0xe2e8f0, 0x1d4ed8, 0x991b1b, 0x3f6212],
      arch: { len: 5.28, wid: 1.92, bodyH: 0.82, cabLen: 2.15, cabH: 0.68, cabOffZ: 0.34, wheelR: 0.42 },
      physics: { maxSpeed: 27.5, accel: 12.6, brake: 22.0, driftGrip: 2.4, grip: 8.8, steerRate: 6.4, boostSpeed: 34.5, boostAccel: 18.5, maxRpm: 5800, gears: [22, 44, 70, 96, 120, 150] },
      style: 'pickup'
    },
    {
      id: 'furgoneta',
      name: 'Furgoneta Comercial',
      classLabel: 'Furgoneta',
      icon: '🚚',
      description: 'Gran volumen de carga, conducción elevada y distancia larga entre ejes',
      defaultColor: 0xf8fafc,
      colors: [0xf8fafc, 0x94a3b8, 0x1e3a5f, 0xd97706, 0x334155, 0x0f766e],
      arch: { len: 5.15, wid: 1.96, bodyH: 0.90, cabLen: 3.90, cabH: 0.92, cabOffZ: -0.34, wheelR: 0.36 },
      physics: { maxSpeed: 24.0, accel: 10.6, brake: 20.5, driftGrip: 2.8, grip: 8.2, steerRate: 6.0, boostSpeed: 30.0, boostAccel: 15.5, maxRpm: 5200, gears: [20, 38, 60, 84, 106, 132] },
      style: 'van'
    }
  ];

  function getVehicleById(id) {
    for (let i = 0; i < VEHICLE_CATALOG.length; i++) {
      if (VEHICLE_CATALOG[i].id === id) return VEHICLE_CATALOG[i];
    }
    return VEHICLE_CATALOG[0];
  }

  /**
   * Construye un perfil extruido centrado en X=0, con eje longitudinal en Z (+Z frente) e Y=0 en la base del chasis.
   */
  function extrudeProfile(points2D, width, bevelSize) {
    const sh = new THREE.Shape();
    sh.moveTo(points2D[0][0], points2D[0][1]);
    for (let i = 1; i < points2D.length; i++) {
      sh.lineTo(points2D[i][0], points2D[i][1]);
    }
    sh.closePath();

    const bv = bevelSize != null ? bevelSize : 0.05;
    const geo = new THREE.ExtrudeGeometry(sh, {
      depth: Math.max(0.1, width - bv * 2),
      bevelEnabled: bv > 0.005,
      bevelThickness: bv,
      bevelSize: bv,
      bevelSegments: 2
    });
    // Centrar en Z antes de rotar: Shape X -> World Z, Shape Y -> World Y, Extrude Z -> World X
    geo.translate(0, 0, -(width - bv * 2) * 0.5);
    geo.rotateY(-Math.PI / 2);
    geo.computeVertexNormals();
    return geo;
  }

  /**
   * Devuelve las geometrías esculpidas (carrocería + cabina acristalada + extras) para una clase de vehículo.
   */
  function buildVehicleBodyGeometries(spec) {
    const a = spec.arch;
    const halfL = a.len * 0.5;
    const h = a.bodyH;
    const ch = a.cabH;
    const w = a.wid;

    let bodyPts;
    let glassPts = null;
    const extras = [];

    switch (spec.style) {
      case 'sportscar':
        bodyPts = [
          [-halfL, 0.06],
          [ halfL - 0.18, 0.02],
          [ halfL, 0.14],
          [ halfL - 0.08, h * 0.72],
          [ halfL * 0.34, h],
          [-halfL * 0.48, h * 1.04],
          [-halfL + 0.08, h * 0.88],
          [-halfL, h * 0.56]
        ];
        glassPts = [
          [-halfL * 0.46, h * 0.96],
          [ halfL * 0.30, h * 0.94],
          [ halfL * 0.02, h + ch],
          [-halfL * 0.30, h + ch * 0.96]
        ];
        // Alerón trasero deportivo
        extras.push({ type: 'box', w: w * 0.88, h: 0.06, d: 0.30, x: 0, y: h + 0.24, z: -halfL + 0.18, mat: 'trim' });
        extras.push({ type: 'box', w: 0.08, h: 0.22, d: 0.16, x: w * 0.28, y: h + 0.12, z: -halfL + 0.18, mat: 'trim' });
        extras.push({ type: 'box', w: 0.08, h: 0.22, d: 0.16, x: -w * 0.28, y: h + 0.12, z: -halfL + 0.18, mat: 'trim' });
        // Doble salida de escape trasera
        extras.push({ type: 'cyl', r: 0.055, l: 0.16, x: w * 0.26, y: 0.12, z: -halfL - 0.02, mat: 'rim' });
        extras.push({ type: 'cyl', r: 0.055, l: 0.16, x: -w * 0.26, y: 0.12, z: -halfL - 0.02, mat: 'rim' });
        break;

      case 'sedan':
        bodyPts = [
          [-halfL, 0.04],
          [ halfL - 0.10, 0.04],
          [ halfL, 0.20],
          [ halfL - 0.06, h * 0.82],
          [ halfL * 0.42, h],
          [-halfL * 0.62, h],
          [-halfL + 0.04, h * 0.90],
          [-halfL, h * 0.34]
        ];
        glassPts = [
          [-halfL * 0.56, h - 0.02],
          [ halfL * 0.38, h - 0.02],
          [ halfL * 0.12, h + ch],
          [-halfL * 0.36, h + ch]
        ];
        // Escape cromado discreto
        extras.push({ type: 'cyl', r: 0.045, l: 0.14, x: w * 0.28, y: 0.12, z: -halfL - 0.01, mat: 'rim' });
        break;

      case 'suv':
        bodyPts = [
          [-halfL, 0.06],
          [ halfL - 0.10, 0.06],
          [ halfL, 0.26],
          [ halfL - 0.05, h * 0.90],
          [ halfL * 0.44, h],
          [-halfL + 0.08, h],
          [-halfL, h * 0.55]
        ];
        glassPts = [
          [-halfL + 0.14, h - 0.02],
          [ halfL * 0.40, h - 0.02],
          [ halfL * 0.18, h + ch],
          [-halfL + 0.28, h + ch * 0.98]
        ];
        // Barras longitudinales de techo
        extras.push({ type: 'box', w: 0.07, h: 0.07, d: a.len * 0.56, x: w * 0.34, y: h + ch + 0.05, z: -0.35, mat: 'rim' });
        extras.push({ type: 'box', w: 0.07, h: 0.07, d: a.len * 0.56, x: -w * 0.34, y: h + ch + 0.05, z: -0.35, mat: 'rim' });
        // Cubre-cárter frontal
        extras.push({ type: 'box', w: w * 0.52, h: 0.14, d: 0.10, x: 0, y: 0.12, z: halfL + 0.01, mat: 'rim' });
        break;

      case 'pickup':
        bodyPts = [
          [-halfL, 0.06],
          [ halfL - 0.10, 0.06],
          [ halfL, 0.26],
          [ halfL - 0.05, h * 0.90],
          [ halfL * 0.46, h],
          [-halfL + 0.06, h],
          [-halfL, h * 0.58]
        ];
        glassPts = [
          [-0.22, h - 0.02],
          [ halfL * 0.42, h - 0.02],
          [ halfL * 0.18, h + ch],
          [-0.12, h + ch]
        ];
        // Caja de carga trasera oscura (bed liner) + arco antivuelco
        extras.push({ type: 'box', w: w * 0.86, h: 0.14, d: a.len * 0.36, x: 0, y: h + 0.02, z: -halfL * 0.52, mat: 'trim' });
        extras.push({ type: 'box', w: w * 0.84, h: ch * 0.82, d: 0.08, x: 0, y: h + ch * 0.42, z: -0.28, mat: 'trim' });
        break;

      case 'van':
        bodyPts = [
          [-halfL, 0.05],
          [ halfL - 0.08, 0.05],
          [ halfL, 0.28],
          [ halfL - 0.10, h * 0.82],
          [ halfL * 0.58, h],
          [-halfL + 0.06, h + ch],
          [-halfL, h + ch * 0.94],
          [-halfL, h * 0.45]
        ];
        glassPts = [
          [ halfL * 0.20, h - 0.02],
          [ halfL * 0.56, h - 0.02],
          [ halfL * 0.38, h + ch * 0.92],
          [ halfL * 0.18, h + ch * 0.92]
        ];
        break;

      case 'citycar':
        bodyPts = [
          [-halfL, 0.04],
          [ halfL - 0.08, 0.04],
          [ halfL, 0.22],
          [ halfL - 0.08, h * 0.84],
          [ halfL * 0.42, h],
          [-halfL + 0.10, h],
          [-halfL, h * 0.55]
        ];
        glassPts = [
          [-halfL + 0.14, h - 0.02],
          [ halfL * 0.40, h - 0.02],
          [ halfL * 0.14, h + ch],
          [-halfL + 0.32, h + ch]
        ];
        break;

      case 'hatchback':
      default:
        // Silueta clásica BMW Serie 1 E81 (morro largo, cintura marcada, zaga compacta)
        bodyPts = [
          [-halfL, 0.04],
          [ halfL - 0.12, 0.04],
          [ halfL, 0.20],
          [ halfL - 0.06, h * 0.80],
          [ halfL * 0.36, h],
          [-halfL + 0.10, h * 1.02],
          [-halfL, h * 0.56]
        ];
        glassPts = [
          [-halfL + 0.16, h],
          [ halfL * 0.32, h - 0.02],
          [ halfL * 0.06, h + ch],
          [-halfL + 0.38, h + ch]
        ];
        // Pequeño spoiler de techo trasero + doble riñón / detalle parrilla
        extras.push({ type: 'box', w: w * 0.78, h: 0.07, d: 0.24, x: 0, y: h + ch - 0.02, z: -halfL + 0.32, mat: 'body' });
        extras.push({ type: 'cyl', r: 0.05, l: 0.14, x: w * 0.25, y: 0.12, z: -halfL - 0.01, mat: 'rim' });
        break;
    }

    const bodyGeo = extrudeProfile(bodyPts, w, 0.06);
    const glassGeo = glassPts ? extrudeProfile(glassPts, w * 0.86, 0.04) : null;

    return { bodyGeo: bodyGeo, glassGeo: glassGeo, extras: extras };
  }

  GW.Builders = GW.Builders || {};
  GW.Builders.VehicleModels = {
    VEHICLE_CATALOG: VEHICLE_CATALOG,
    getVehicleById: getVehicleById,
    buildVehicleBodyGeometries: buildVehicleBodyGeometries
  };
})(window.GeoWorld = window.GeoWorld || {});
