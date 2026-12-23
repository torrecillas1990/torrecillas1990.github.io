// CONSTRUCTOR 3D DE CUBIERTAS Y TEJADOS ARQUITECTÓNICOS (100% Vanilla JS + Three.js r147)
// - Cubiertas a dos aguas (gable) y cuatro aguas (hipped) en teja árabe curva PBR para casas, casco antiguo y palacios.
// - Iglesias y templos: nave a dos aguas + cúpula sobre tambor con linterna (teja azul mediterránea / cobre / piedra)
//   + torre campanario con cuerpo de campanas, chapitel piramidal y cruz (o espadaña en ermitas pequeñas).
// - Naves industriales y almacenes: cubierta metálica grecada de baja pendiente con lucernarios translúcidos,
//   extractores eólicos (o diente de sierra en grandes naves).
// - Ayuntamientos, teatros, oficinas y bloques residenciales: torre reloj/templete, caja escénica, bóvedas,
//   lucernarios, casetones, placas solares inclinadas y unidades HVAC.
(function (GW) {
  'use strict';

  let sharedRoofMats = null;
  const gableWallMatCache = new Map();

  function hashString(str) {
    let h = 2166136261;
    const s = String(str || '');
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return Math.abs(h);
  }

  /**
   * Genera texturas PBR procedurales (Diffuse + Bump + Roughness) compartidas para cada tipo de cubierta.
   */
  function getSharedRoofMaterials() {
    if (sharedRoofMats) return sharedRoofMats;

    const terracottaTex = createBarrelTileTextures('#b25839', '#8f3f26', '#c8704c');
    const agedTileTex = createBarrelTileTextures('#9e5a42', '#7a4230', '#b57458');
    const slateTex = createSlateTileTextures('#464e59', '#313740', '#5b6573');
    const metalGreyTex = createCorrugatedMetalTextures('#8b95a1', '#6e7884');
    const metalBlueTex = createCorrugatedMetalTextures('#4c6782', '#384f66');
    const domeBlueTex = createGlazedDomeTextures('#1d4e89', '#e2e8f0');
    const domeCopperTex = createGlazedDomeTextures('#4a7c6f', '#7fa89b');
    const domeStoneTex = createGlazedDomeTextures('#c7b597', '#dfd2bc');
    const solarTex = createSolarPanelTexture();

    function makeStd(opts) {
      const m = new THREE.MeshStandardMaterial(opts);
      m.userData.shared = true;
      return m;
    }

    sharedRoofMats = {
      terracotta: makeStd({
        map: terracottaTex.diffuse,
        bumpMap: terracottaTex.bump,
        bumpScale: 0.14,
        roughness: 0.84,
        metalness: 0.04
      }),
      agedTile: makeStd({
        map: agedTileTex.diffuse,
        bumpMap: agedTileTex.bump,
        bumpScale: 0.14,
        roughness: 0.88,
        metalness: 0.04
      }),
      slate: makeStd({
        map: slateTex.diffuse,
        bumpMap: slateTex.bump,
        bumpScale: 0.10,
        roughness: 0.62,
        metalness: 0.14
      }),
      metalGrey: makeStd({
        map: metalGreyTex.diffuse,
        bumpMap: metalGreyTex.bump,
        bumpScale: 0.12,
        roughness: 0.42,
        metalness: 0.54
      }),
      metalBlue: makeStd({
        map: metalBlueTex.diffuse,
        bumpMap: metalBlueTex.bump,
        bumpScale: 0.12,
        roughness: 0.40,
        metalness: 0.56
      }),
      skylight: makeStd({
        color: 0xcbe8ff,
        roughness: 0.16,
        metalness: 0.35,
        emissive: new THREE.Color(0x9bd0ff),
        emissiveIntensity: 0.08
      }),
      domeBlue: makeStd({
        map: domeBlueTex.diffuse,
        bumpMap: domeBlueTex.bump,
        bumpScale: 0.09,
        roughness: 0.24,
        metalness: 0.22
      }),
      domeCopper: makeStd({
        map: domeCopperTex.diffuse,
        bumpMap: domeCopperTex.bump,
        bumpScale: 0.08,
        roughness: 0.38,
        metalness: 0.46
      }),
      domeStone: makeStd({
        map: domeStoneTex.diffuse,
        bumpMap: domeStoneTex.bump,
        bumpScale: 0.10,
        roughness: 0.86,
        metalness: 0.05
      }),
      stoneTrim: makeStd({ color: 0xd4c5aa, roughness: 0.88, metalness: 0.05 }),
      ridgeTerracotta: makeStd({ color: 0x9c482c, roughness: 0.86, metalness: 0.04 }),
      ridgeSlate: makeStd({ color: 0x333a44, roughness: 0.65, metalness: 0.16 }),
      ridgeMetal: makeStd({ color: 0x64748b, roughness: 0.40, metalness: 0.60 }),
      darkRecess: makeStd({ color: 0x1a1e26, roughness: 0.92, metalness: 0.05 }),
      bronze: makeStd({ color: 0x9a7b4f, roughness: 0.35, metalness: 0.72 }),
      iron: makeStd({ color: 0x262c34, roughness: 0.48, metalness: 0.75 }),
      hvac: makeStd({ color: 0xc8cfd6, roughness: 0.65, metalness: 0.32 }),
      chimney: makeStd({ color: 0xb05b42, roughness: 0.90, metalness: 0.04 }),
      solar: makeStd({
        map: solarTex,
        roughness: 0.18,
        metalness: 0.45
      })
    };

    return sharedRoofMats;
  }

  function getGableWallMaterial(wallHex) {
    const key = String(wallHex || '#dfd3c3').toLowerCase();
    if (gableWallMatCache.has(key)) return gableWallMatCache.get(key);
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(key),
      roughness: 0.90,
      metalness: 0.04
    });
    mat.userData.shared = true;
    gableWallMatCache.set(key, mat);
    return mat;
  }

  function createBarrelTileTextures(baseHex, shadowHex, lightHex) {
    const W = 256, H = 256;
    const diffC = document.createElement('canvas'); diffC.width = W; diffC.height = H;
    const bumpC = document.createElement('canvas'); bumpC.width = W; bumpC.height = H;
    const d = diffC.getContext('2d');
    const b = bumpC.getContext('2d');

    d.fillStyle = baseHex;
    d.fillRect(0, 0, W, H);
    b.fillStyle = '#808080';
    b.fillRect(0, 0, W, H);

    // Canaladuras verticales de teja árabe (16 columnas) + solapes horizontales (10 filas)
    const cols = 16;
    const colW = W / cols;
    for (let c = 0; c < cols; c++) {
      const x = c * colW;
      const g = d.createLinearGradient(x, 0, x + colW, 0);
      g.addColorStop(0.0, shadowHex);
      g.addColorStop(0.32, baseHex);
      g.addColorStop(0.55, lightHex);
      g.addColorStop(0.85, baseHex);
      g.addColorStop(1.0, shadowHex);
      d.fillStyle = g;
      d.fillRect(x, 0, colW + 0.5, H);

      const bg = b.createLinearGradient(x, 0, x + colW, 0);
      bg.addColorStop(0.0, '#2a2a2a');
      bg.addColorStop(0.5, '#f0f0f0');
      bg.addColorStop(1.0, '#2a2a2a');
      b.fillStyle = bg;
      b.fillRect(x, 0, colW + 0.5, H);
    }

    const rows = 10;
    const rowH = H / rows;
    for (let r = 0; r < rows; r++) {
      const y = r * rowH;
      // Variación sutil de cocción por teja individual
      for (let c = 0; c < cols; c++) {
        const h = ((r * 37 + c * 19) % 7) - 3;
        d.fillStyle = h >= 0 ? 'rgba(255,220,175,' + (h * 0.03) + ')' : 'rgba(20,8,0,' + (-h * 0.035) + ')';
        d.fillRect(c * colW, y, colW, rowH);
      }
      d.fillStyle = 'rgba(25,10,4,0.34)';
      d.fillRect(0, y, W, 2.2);
      b.fillStyle = '#202020';
      b.fillRect(0, y, W, 2.2);
    }

    const diffuse = new THREE.CanvasTexture(diffC);
    diffuse.encoding = THREE.sRGBEncoding;
    diffuse.wrapS = diffuse.wrapT = THREE.RepeatWrapping;
    diffuse.anisotropy = 8;

    const bump = new THREE.CanvasTexture(bumpC);
    bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
    bump.anisotropy = 4;

    return { diffuse: diffuse, bump: bump };
  }

  function createSlateTileTextures(baseHex, darkHex, lightHex) {
    const W = 256, H = 256;
    const diffC = document.createElement('canvas'); diffC.width = W; diffC.height = H;
    const bumpC = document.createElement('canvas'); bumpC.width = W; bumpC.height = H;
    const d = diffC.getContext('2d');
    const b = bumpC.getContext('2d');

    d.fillStyle = baseHex; d.fillRect(0, 0, W, H);
    b.fillStyle = '#909090'; b.fillRect(0, 0, W, H);

    const rows = 12, cols = 8;
    const rw = W / cols, rh = H / rows;
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * (rw * 0.5);
      for (let c = -1; c <= cols; c++) {
        const x = c * rw + off;
        const y = r * rh;
        const shade = ((r * 17 + c * 29) % 3);
        d.fillStyle = shade === 0 ? baseHex : (shade === 1 ? darkHex : lightHex);
        d.fillRect(x + 1, y + 1, rw - 2, rh - 2);
        b.fillStyle = shade === 1 ? '#707070' : '#b8b8b8';
        b.fillRect(x + 1, y + 1, rw - 2, rh - 2);
      }
      d.fillStyle = 'rgba(0,0,0,0.38)';
      d.fillRect(0, r * rh, W, 2);
      b.fillStyle = '#303030';
      b.fillRect(0, r * rh, W, 2);
    }

    const diffuse = new THREE.CanvasTexture(diffC);
    diffuse.encoding = THREE.sRGBEncoding;
    diffuse.wrapS = diffuse.wrapT = THREE.RepeatWrapping;
    diffuse.anisotropy = 8;

    const bump = new THREE.CanvasTexture(bumpC);
    bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
    return { diffuse: diffuse, bump: bump };
  }

  function createCorrugatedMetalTextures(baseHex, darkHex) {
    const W = 256, H = 256;
    const diffC = document.createElement('canvas'); diffC.width = W; diffC.height = H;
    const bumpC = document.createElement('canvas'); bumpC.width = W; bumpC.height = H;
    const d = diffC.getContext('2d');
    const b = bumpC.getContext('2d');

    d.fillStyle = baseHex; d.fillRect(0, 0, W, H);
    b.fillStyle = '#808080'; b.fillRect(0, 0, W, H);

    const ribs = 24;
    const rw = W / ribs;
    for (let i = 0; i < ribs; i++) {
      const x = i * rw;
      d.fillStyle = 'rgba(255,255,255,0.16)';
      d.fillRect(x, 0, rw * 0.35, H);
      d.fillStyle = darkHex;
      d.fillRect(x + rw * 0.55, 0, rw * 0.35, H);

      b.fillStyle = '#e8e8e8';
      b.fillRect(x, 0, rw * 0.42, H);
      b.fillStyle = '#3a3a3a';
      b.fillRect(x + rw * 0.52, 0, rw * 0.42, H);
    }
    // Juntas transversales de chapa
    for (let y = 0; y < H; y += 64) {
      d.fillStyle = 'rgba(0,0,0,0.18)';
      d.fillRect(0, y, W, 1.5);
    }

    const diffuse = new THREE.CanvasTexture(diffC);
    diffuse.encoding = THREE.sRGBEncoding;
    diffuse.wrapS = diffuse.wrapT = THREE.RepeatWrapping;
    diffuse.anisotropy = 8;

    const bump = new THREE.CanvasTexture(bumpC);
    bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
    return { diffuse: diffuse, bump: bump };
  }

  function createGlazedDomeTextures(mainHex, ribHex) {
    const W = 256, H = 256;
    const diffC = document.createElement('canvas'); diffC.width = W; diffC.height = H;
    const bumpC = document.createElement('canvas'); bumpC.width = W; bumpC.height = H;
    const d = diffC.getContext('2d');
    const b = bumpC.getContext('2d');

    d.fillStyle = mainHex; d.fillRect(0, 0, W, H);
    b.fillStyle = '#888888'; b.fillRect(0, 0, W, H);

    // Escamas cerámicas horizontales + 8 nervios meridianos blancos/claros (estilo cúpula mediterránea)
    for (let y = 0; y < H; y += 14) {
      d.fillStyle = 'rgba(255,255,255,0.10)';
      d.fillRect(0, y, W, 2);
      d.fillStyle = 'rgba(0,0,0,0.16)';
      d.fillRect(0, y + 12, W, 2);
      b.fillStyle = '#505050';
      b.fillRect(0, y + 12, W, 2);
    }
    for (let i = 0; i < 8; i++) {
      const x = (i / 8) * W;
      d.fillStyle = ribHex;
      d.fillRect(x, 0, 5, H);
      b.fillStyle = '#ffffff';
      b.fillRect(x, 0, 5, H);
    }

    const diffuse = new THREE.CanvasTexture(diffC);
    diffuse.encoding = THREE.sRGBEncoding;
    diffuse.wrapS = diffuse.wrapT = THREE.RepeatWrapping;

    const bump = new THREE.CanvasTexture(bumpC);
    bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
    return { diffuse: diffuse, bump: bump };
  }

  function createSolarPanelTexture() {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    const d = c.getContext('2d');
    d.fillStyle = '#132744';
    d.fillRect(0, 0, 128, 128);
    d.strokeStyle = '#94a3b8';
    d.lineWidth = 2;
    for (let x = 0; x <= 128; x += 32) {
      d.beginPath(); d.moveTo(x, 0); d.lineTo(x, 128); d.stroke();
    }
    for (let y = 0; y <= 128; y += 21.3) {
      d.beginPath(); d.moveTo(0, y); d.lineTo(128, y); d.stroke();
    }
    d.strokeStyle = '#cbd5e1';
    d.lineWidth = 4;
    d.strokeRect(2, 2, 124, 124);
    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  // ===========================================================================
  // CONSTRUCTORES GEOMÉTRICOS 3D (winding CCW verificado, UVs en metros reales)
  // Convención local: cumbrera a lo largo de X (L = largo, S = ancho/luz, H = altura)
  // ===========================================================================
  function createGableRoofGeometries(L, S, H, eaveOverhang) {
    const ov = eaveOverhang || 0.25;
    const hL = L * 0.5 + ov;
    const hS = S * 0.5 + ov;
    const slopeLen = Math.hypot(hS, H);
    const uScale = 0.28; // repetición tejas por metro

    // 1. Dos faldones inclinados
    const slopePos = new Float32Array([
      // Faldón +Z (CCW: F0, F1, R1, R0)
      -hL, 0,  hS,
       hL, 0,  hS,
       hL, H,   0,
      -hL, H,   0,
      // Faldón -Z (CCW: B1, B0, R0, R1)
       hL, 0, -hS,
      -hL, 0, -hS,
      -hL, H,   0,
       hL, H,   0
    ]);
    const slopeUvs = new Float32Array([
      0, 0,  L * uScale, 0,  L * uScale, slopeLen * uScale,  0, slopeLen * uScale,
      0, 0,  L * uScale, 0,  L * uScale, slopeLen * uScale,  0, slopeLen * uScale
    ]);
    const slopeGeo = new THREE.BufferGeometry();
    slopeGeo.setAttribute('position', new THREE.BufferAttribute(slopePos, 3));
    slopeGeo.setAttribute('uv', new THREE.BufferAttribute(slopeUvs, 2));
    slopeGeo.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
    slopeGeo.computeVertexNormals();

    // 2. Dos hastiales triangulares (enrasados al muro sin voladizo)
    const gL = L * 0.5;
    const gS = S * 0.5;
    const gablePos = new Float32Array([
      // Hastial +X: F1, B1, R1
       gL, 0,  gS,
       gL, 0, -gS,
       gL, H,   0,
      // Hastial -X: B0, F0, R0
      -gL, 0, -gS,
      -gL, 0,  gS,
      -gL, H,   0
    ]);
    const gableGeo = new THREE.BufferGeometry();
    gableGeo.setAttribute('position', new THREE.BufferAttribute(gablePos, 3));
    gableGeo.setIndex([0, 1, 2, 3, 4, 5]);
    gableGeo.computeVertexNormals();

    return { slopeGeo: slopeGeo, gableGeo: gableGeo, ridgeLen: L + ov * 2 };
  }

  function createHippedRoofGeometry(L, S, H, eaveOverhang) {
    const ov = eaveOverhang || 0.25;
    const hL = L * 0.5 + ov;
    const hS = S * 0.5 + ov;
    const ridgeHalf = Math.max(0.05, hL - hS * 0.88);
    const slopeLen = Math.hypot(hS, H);
    const hipLen = Math.hypot(hL - ridgeHalf, H);
    const uScale = 0.28;

    // 4 faldones en cuadriláteros/triángulos con normales planas limpias (vértices no compartidos)
    const pos = new Float32Array([
      // Faldón +Z: F0, F1, R1, R0
      -hL, 0,  hS,
       hL, 0,  hS,
       ridgeHalf, H, 0,
      -ridgeHalf, H, 0,
      // Faldón -Z: B1, B0, R0, R1
       hL, 0, -hS,
      -hL, 0, -hS,
      -ridgeHalf, H, 0,
       ridgeHalf, H, 0,
      // Faldón +X: F1, B1, R1
       hL, 0,  hS,
       hL, 0, -hS,
       ridgeHalf, H, 0,
      // Faldón -X: B0, F0, R0
      -hL, 0, -hS,
      -hL, 0,  hS,
      -ridgeHalf, H, 0
    ]);
    const uvs = new Float32Array([
      0, 0,  L * uScale, 0,  (L * 0.5 + ridgeHalf) * uScale, slopeLen * uScale,  (L * 0.5 - ridgeHalf) * uScale, slopeLen * uScale,
      0, 0,  L * uScale, 0,  (L * 0.5 + ridgeHalf) * uScale, slopeLen * uScale,  (L * 0.5 - ridgeHalf) * uScale, slopeLen * uScale,
      0, 0,  S * uScale, 0,  S * 0.5 * uScale, hipLen * uScale,
      0, 0,  S * uScale, 0,  S * 0.5 * uScale, hipLen * uScale
    ]);

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex([
      0, 1, 2, 0, 2, 3,
      4, 5, 6, 4, 6, 7,
      8, 9, 10,
      11, 12, 13
    ]);
    geo.computeVertexNormals();
    return { geo: geo, ridgeLen: ridgeHalf * 2 };
  }

  function createSkillionRoofGeometries(L, S, H) {
    const hL = L * 0.5 + 0.15;
    const hS = S * 0.5 + 0.15;
    const slopeLen = Math.hypot(S, H);
    const uScale = 0.28;

    const slopePos = new Float32Array([
      -hL, 0,  hS,
       hL, 0,  hS,
       hL, H, -hS,
      -hL, H, -hS
    ]);
    const slopeUvs = new Float32Array([
      0, 0,  L * uScale, 0,  L * uScale, slopeLen * uScale,  0, slopeLen * uScale
    ]);
    const slopeGeo = new THREE.BufferGeometry();
    slopeGeo.setAttribute('position', new THREE.BufferAttribute(slopePos, 3));
    slopeGeo.setAttribute('uv', new THREE.BufferAttribute(slopeUvs, 2));
    slopeGeo.setIndex([0, 1, 2, 0, 2, 3]);
    slopeGeo.computeVertexNormals();

    const gL = L * 0.5;
    const gS = S * 0.5;
    const wallPos = new Float32Array([
      // Muro trasero -Z (B1, B0, H0, H1)
       gL, 0, -gS,
      -gL, 0, -gS,
      -gL, H, -gS,
       gL, H, -gS,
      // Triángulo +X (F1, B1, H1)
       gL, 0,  gS,
       gL, 0, -gS,
       gL, H, -gS,
      // Triángulo -X (B0, F0, H0)
      -gL, 0, -gS,
      -gL, 0,  gS,
      -gL, H, -gS
    ]);
    const wallGeo = new THREE.BufferGeometry();
    wallGeo.setAttribute('position', new THREE.BufferAttribute(wallPos, 3));
    wallGeo.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 7, 8, 9]);
    wallGeo.computeVertexNormals();

    return { slopeGeo: slopeGeo, wallGeo: wallGeo };
  }

  function createSawtoothRoofGeometries(L, S, H, bayCount) {
    const n = Math.max(2, Math.min(6, bayCount || 3));
    const bayLen = L / n;
    const hL = L * 0.5;
    const hS = S * 0.5;
    const uScale = 0.25;

    const metalPos = [], metalUvs = [], metalIdx = [];
    const glassPos = [], glassIdx = [];
    const endPos = [], endIdx = [];
    let mOff = 0, gOff = 0, eOff = 0;

    for (let k = 0; k < n; k++) {
      const x0 = -hL + k * bayLen;
      const x1 = x0 + bayLen;
      const slopeLen = Math.hypot(bayLen, H);

      // Faldón metálico inclinado de (x0, 0) a (x1, H) (normal -X, +Y)
      // Vértices: (x0,0,-hS), (x0,0,+hS), (x1,H,+hS), (x1,H,-hS)
      metalPos.push(
        x0, 0, -hS,
        x0, 0,  hS,
        x1, H,  hS,
        x1, H, -hS
      );
      metalUvs.push(
        0, 0,  S * uScale, 0,  S * uScale, slopeLen * uScale,  0, slopeLen * uScale
      );
      metalIdx.push(mOff, mOff + 1, mOff + 2, mOff, mOff + 2, mOff + 3);
      mOff += 4;

      // Cara vertical acristalada en x1 mirando hacia +X
      glassPos.push(
        x1, 0,  hS,
        x1, 0, -hS,
        x1, H, -hS,
        x1, H,  hS
      );
      glassIdx.push(gOff, gOff + 1, gOff + 2, gOff, gOff + 2, gOff + 3);
      gOff += 4;

      // Tapas triangulares laterales en +Z y -Z
      endPos.push(
        x0, 0,  hS,  x1, 0,  hS,  x1, H,  hS, // +Z (CCW)
        x1, 0, -hS,  x0, 0, -hS,  x1, H, -hS  // -Z (CCW)
      );
      endIdx.push(eOff, eOff + 1, eOff + 2, eOff + 3, eOff + 4, eOff + 5);
      eOff += 6;
    }

    const metalGeo = new THREE.BufferGeometry();
    metalGeo.setAttribute('position', new THREE.Float32BufferAttribute(metalPos, 3));
    metalGeo.setAttribute('uv', new THREE.Float32BufferAttribute(metalUvs, 2));
    metalGeo.setIndex(metalIdx);
    metalGeo.computeVertexNormals();

    const glassGeo = new THREE.BufferGeometry();
    glassGeo.setAttribute('position', new THREE.Float32BufferAttribute(glassPos, 3));
    glassGeo.setIndex(glassIdx);
    glassGeo.computeVertexNormals();

    const endGeo = new THREE.BufferGeometry();
    endGeo.setAttribute('position', new THREE.Float32BufferAttribute(endPos, 3));
    endGeo.setIndex(endIdx);
    endGeo.computeVertexNormals();

    return { metalGeo: metalGeo, glassGeo: glassGeo, endGeo: endGeo };
  }

  /**
   * Comprueba si un punto en coordenadas locales OBB (lx, lz) cae dentro del polígono real del edificio.
   */
  function isLocalObbPointInside(obb, lx, lz, outerRing) {
    const cosY = Math.cos(obb.yaw);
    const sinY = Math.sin(obb.yaw);
    const wx = obb.cx + lx * cosY + lz * sinY;
    const wz = obb.cz - lx * sinY + lz * cosY;
    return GW.Geo.pointInPolygonXZ(wx, wz, outerRing);
  }

  /**
   * Decide y construye el grupo 3D de tejado arquitectónico para un edificio concreto.
   * Devuelve { group, label, extraHeight, shadowMeshes, hideParapet }.
   */
  function buildArchitecturalRoof3D(rec) {
    const bld = rec.building;
    const obb = rec.obb;
    const style = rec.styleInfo || { type: 'residential', variantIdx: 0, palette: { wall: '#dfd3c3' } };
    const tags = bld.tags || {};
    const mats = getSharedRoofMaterials();
    const gableWallMat = getGableWallMaterial(style.palette.wall);
    const hSeed = hashString(bld.id || bld.name || '0');

    const root = new THREE.Group();
    root.name = 'Roof3D_' + bld.id;
    root.position.set(obb.cx, rec.roofY, obb.cz);
    root.rotation.y = obb.yaw;

    const shadowMeshes = [];
    const ud = { buildingId: bld.id, isRoof: true };

    function addMesh(geo, mat, pos, rot, castShadow) {
      const mesh = new THREE.Mesh(geo, mat);
      if (pos) mesh.position.set(pos[0], pos[1], pos[2]);
      if (rot) mesh.rotation.set(rot[0], rot[1], rot[2]);
      mesh.castShadow = Boolean(castShadow && rec.shadowsEnabled);
      mesh.receiveShadow = true;
      mesh.userData = ud;
      root.add(mesh);
      if (castShadow) shadowMeshes.push(mesh);
      return mesh;
    }

    // Eje largo local: por defecto cumbrera a lo largo del lado mayor (o según OSM roof:orientation)
    let rotate90 = obb.wZ > obb.wX;
    if (String(tags['roof:orientation'] || '').toLowerCase() === 'across') {
      rotate90 = !rotate90;
    }
    const L = rotate90 ? obb.wZ : obb.wX;
    const S = rotate90 ? obb.wX : obb.wZ;

    // Subgrupo rotado para que el eje X siempre sea el lado largo L
    const aligned = new THREE.Group();
    if (rotate90) aligned.rotation.y = Math.PI * 0.5;
    root.add(aligned);

    function addAligned(geo, mat, pos, rot, castShadow) {
      const mesh = new THREE.Mesh(geo, mat);
      if (pos) mesh.position.set(pos[0], pos[1], pos[2]);
      if (rot) mesh.rotation.set(rot[0], rot[1], rot[2]);
      mesh.castShadow = Boolean(castShadow && rec.shadowsEnabled);
      mesh.receiveShadow = true;
      mesh.userData = ud;
      aligned.add(mesh);
      if (castShadow) shadowMeshes.push(mesh);
      return mesh;
    }

    const obbArea = Math.max(1, obb.wX * obb.wZ);
    const fillRatio = bld.areaM2 / obbArea;
    const hasHoles = Boolean(bld.holes && bld.holes.length > 0);
    const isRegularFootprint = fillRatio >= 0.66 && !hasHoles;
    const fitScale = isRegularFootprint ? 1.0 : Math.max(0.68, Math.min(0.88, Math.sqrt(fillRatio)));
    const effL = L * fitScale;
    const effS = S * fitScale;

    const explicitRoofShape = String(tags['roof:shape'] || '').toLowerCase();
    const explicitRoofH = parseFloat(String(tags['roof:height'] || '').replace(/[^\d.]/g, ''));
    const roofMatTag = String(tags['roof:material'] || '').toLowerCase();

    let extraHeight = 0.5;
    let label = 'Azotea plana';
    let hideParapet = false;

    // =========================================================================
    // 1. IGLESIAS, CATEDRALES Y ERMITAS (Nave a dos aguas + Cúpula + Campanario)
    // =========================================================================
    if (style.type === 'church' || explicitRoofShape === 'dome' || explicitRoofShape === 'onion') {
      const tileMat = style.variantIdx === 0 ? mats.agedTile : mats.terracotta;
      const domeMat = style.variantIdx === 2
        ? mats.domeBlue
        : (style.variantIdx === 1 ? mats.domeBlue : mats.domeCopper);

      // Nave principal a dos aguas
      const naveH = Number.isFinite(explicitRoofH) && explicitRoofH > 1
        ? Math.min(9.0, explicitRoofH)
        : Math.max(2.2, Math.min(5.2, effS * 0.28));
      const g = createGableRoofGeometries(effL, effS, naveH, isRegularFootprint ? 0.25 : 0.0);
      addAligned(g.slopeGeo, tileMat, null, null, true);
      addAligned(g.gableGeo, gableWallMat, null, null, false);
      addAligned(new THREE.BoxGeometry(g.ridgeLen, 0.24, 0.28), mats.ridgeTerracotta, [0, naveH + 0.04, 0], null, false);
      extraHeight = Math.max(extraHeight, naveH + 0.3);
      if (isRegularFootprint) hideParapet = true;

      if (bld.areaM2 >= 135 || explicitRoofShape === 'dome') {
        // Cúpula monumental sobre tambor octogonal + linterna + cruz
        const domeR = Math.max(2.4, Math.min(5.6, Math.min(effL, effS) * 0.27));
        const drumH = domeR * 0.72;
        const domeBaseY = naveH * 0.45;
        const domeOffX = effL > effS * 1.35 ? effL * 0.14 : 0;

        addAligned(new THREE.CylinderGeometry(domeR * 1.02, domeR * 1.05, drumH, 8), gableWallMat, [domeOffX, domeBaseY + drumH * 0.5, 0], null, true);
        addAligned(new THREE.CylinderGeometry(domeR * 1.09, domeR * 1.09, 0.32, 12), mats.stoneTrim, [domeOffX, domeBaseY + drumH, 0], null, false);

        const sphereGeo = new THREE.SphereGeometry(domeR, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.52);
        addAligned(sphereGeo, domeMat, [domeOffX, domeBaseY + drumH, 0], null, true);

        // Linterna y cruz metálica
        const lantR = domeR * 0.26;
        const lantH = domeR * 0.52;
        const topDomeY = domeBaseY + drumH + domeR;
        addAligned(new THREE.CylinderGeometry(lantR, lantR * 1.08, lantH, 8), mats.stoneTrim, [domeOffX, topDomeY + lantH * 0.4, 0], null, false);
        addAligned(new THREE.ConeGeometry(lantR * 1.15, lantR * 1.1, 8), domeMat, [domeOffX, topDomeY + lantH + lantR * 0.35, 0], null, false);
        addCross3D(aligned, mats.iron, domeOffX, topDomeY + lantH + lantR * 0.9, 0, 1.35, ud);

        extraHeight = Math.max(extraHeight, topDomeY + lantH + lantR + 1.5);

        // Torre campanario en un extremo de la nave
        const tw = Math.max(2.6, Math.min(4.4, effS * 0.26));
        const towerH = Math.max(6.5, Math.min(13.5, 5.5 + Math.sqrt(bld.areaM2) * 0.32));
        const tx = -effL * 0.36;
        const tz = effS * 0.26;
        const localX = rotate90 ? -tz : tx;
        const localZ = rotate90 ? tx : tz;
        const towerX = isLocalObbPointInside(obb, localX, localZ, bld.outerRing) ? tx : -effL * 0.22;
        const towerZ = isLocalObbPointInside(obb, localX, localZ, bld.outerRing) ? tz : 0;

        // Cuerpo principal de la torre
        addAligned(new THREE.BoxGeometry(tw, towerH, tw), gableWallMat, [towerX, towerH * 0.5, towerZ], null, true);
        // Cornisa intermedia + cuerpo de campanas con 4 vanos oscuros y campana de bronce
        const belfryH = tw * 0.95;
        const belfryY = towerH;
        addAligned(new THREE.BoxGeometry(tw * 1.10, 0.32, tw * 1.10), mats.stoneTrim, [towerX, belfryY, towerZ], null, false);
        addAligned(new THREE.BoxGeometry(tw * 0.96, belfryH, tw * 0.96), gableWallMat, [towerX, belfryY + belfryH * 0.5, towerZ], null, true);
        // 4 arcos oscuros del campanario
        addAligned(new THREE.BoxGeometry(tw * 1.00, belfryH * 0.56, tw * 0.44), mats.darkRecess, [towerX, belfryY + belfryH * 0.50, towerZ], null, false);
        addAligned(new THREE.BoxGeometry(tw * 0.44, belfryH * 0.56, tw * 1.00), mats.darkRecess, [towerX, belfryY + belfryH * 0.50, towerZ], null, false);
        // Campana interior de bronce
        addAligned(new THREE.ConeGeometry(tw * 0.16, tw * 0.26, 8), mats.bronze, [towerX, belfryY + belfryH * 0.48, towerZ], null, false);

        // Chapitel piramidal en pizarra o teja + cruz
        const spireH = tw * 1.15;
        const spireTopY = belfryY + belfryH;
        addAligned(new THREE.BoxGeometry(tw * 1.08, 0.28, tw * 1.08), mats.stoneTrim, [towerX, spireTopY, towerZ], null, false);
        addAligned(new THREE.ConeGeometry(tw * 0.78, spireH, 4), mats.slate, [towerX, spireTopY + spireH * 0.5, towerZ], [0, Math.PI * 0.25, 0], true);
        addCross3D(aligned, mats.iron, towerX, spireTopY + spireH, towerZ, 1.6, ud);

        extraHeight = Math.max(extraHeight, spireTopY + spireH + 1.8);
        label = 'Cúpula + Campanario 3D';
      } else {
        // Ermita o capilla pequeña: cubierta a dos aguas + espadaña tradicional con campana
        const espW = Math.min(2.8, effS * 0.45);
        const espH = 2.6;
        const espX = -effL * 0.44;
        addAligned(new THREE.BoxGeometry(0.45, espH, espW), gableWallMat, [espX, naveH + espH * 0.35, 0], null, true);
        addAligned(new THREE.BoxGeometry(0.50, espH * 0.42, espW * 0.42), mats.darkRecess, [espX, naveH + espH * 0.36, 0], null, false);
        addAligned(new THREE.ConeGeometry(0.24, 0.38, 8), mats.bronze, [espX, naveH + espH * 0.35, 0], null, false);
        addCross3D(aligned, mats.iron, espX, naveH + espH * 0.85, 0, 1.1, ud);
        extraHeight = naveH + espH + 1.2;
        label = 'Dos aguas + Espadaña';
      }
    }

    // =========================================================================
    // 2. ALMACENES / NAVES INDUSTRIALES (Cubierta metálica grecada + Lucernarios)
    // =========================================================================
    else if (style.type === 'warehouse' || explicitRoofShape === 'sawtooth' || roofMatTag === 'metal') {
      const metalMat = style.variantIdx === 0 ? mats.metalBlue : mats.metalGrey;

      if ((explicitRoofShape === 'sawtooth' || bld.areaM2 >= 850) && isRegularFootprint && effL >= 18) {
        // Cubierta industrial en diente de sierra con lucernarios orientados
        const bays = Math.max(3, Math.min(5, Math.round(effL / 9)));
        const toothH = Math.max(1.8, Math.min(3.2, effL / (bays * 3.2)));
        const st = createSawtoothRoofGeometries(effL, effS, toothH, bays);
        addAligned(st.metalGeo, metalMat, null, null, true);
        addAligned(st.glassGeo, mats.skylight, null, null, false);
        addAligned(st.endGeo, gableWallMat, null, null, false);
        extraHeight = toothH + 0.4;
        label = 'Cubierta metálica diente de sierra';
        hideParapet = true;
      } else {
        // Cubierta metálica a dos aguas de baja pendiente (10°–14°) + lucernarios corridos + extractores
        const pitchH = Number.isFinite(explicitRoofH) && explicitRoofH > 0.6
          ? Math.min(4.8, explicitRoofH)
          : Math.max(1.2, Math.min(3.4, effS * 0.14));
        const g = createGableRoofGeometries(effL, effS, pitchH, isRegularFootprint ? 0.22 : 0.0);
        addAligned(g.slopeGeo, metalMat, null, null, true);
        addAligned(g.gableGeo, gableWallMat, null, null, false);
        addAligned(new THREE.BoxGeometry(g.ridgeLen, 0.16, 0.34), mats.ridgeMetal, [0, pitchH + 0.04, 0], null, false);

        // Bandas de lucernarios translúcidos a lo largo de ambos faldones
        const slopeAng = Math.atan2(pitchH, effS * 0.5);
        const skyLen = effL * 0.72;
        const skyW = Math.max(1.1, effS * 0.14);
        const midZ = effS * 0.25;
        const midY = pitchH * 0.50 + 0.08;
        addAligned(new THREE.BoxGeometry(skyLen, 0.08, skyW), mats.skylight, [0, midY, midZ], [slopeAng, 0, 0], false);
        addAligned(new THREE.BoxGeometry(skyLen, 0.08, skyW), mats.skylight, [0, midY, -midZ], [-slopeAng, 0, 0], false);

        // Extractores eólicos cilíndricos sobre la cumbrera
        const vents = Math.max(2, Math.min(5, Math.floor(effL / 8)));
        for (let v = 0; v < vents; v++) {
          const vx = -effL * 0.36 + (vents > 1 ? (v / (vents - 1)) * (effL * 0.72) : 0);
          addAligned(new THREE.CylinderGeometry(0.32, 0.36, 0.65, 8), mats.hvac, [vx, pitchH + 0.35, 0], null, false);
          addAligned(new THREE.SphereGeometry(0.38, 8, 6), mats.ridgeMetal, [vx, pitchH + 0.72, 0], null, false);
        }

        extraHeight = pitchH + 1.1;
        label = 'Cubierta metálica + Lucernarios';
        if (isRegularFootprint) hideParapet = true;
      }
    }

    // =========================================================================
    // 3. CASAS UNIFAMILIARES Y ADOSADAS (Cubierta a dos o cuatro aguas en teja árabe)
    // =========================================================================
    else if (style.type === 'house' || explicitRoofShape === 'gabled' || explicitRoofShape === 'hipped' || explicitRoofShape === 'pyramidal') {
      const isModernHouse = style.type === 'house' && style.variantIdx === 2 && !explicitRoofShape;
      if (isModernHouse) {
        // Adosado moderno: cubierta inclinada a un agua (skillion) en pizarra/gris o azotea contemporánea
        const skH = Math.max(0.9, Math.min(2.0, effS * 0.16));
        const sk = createSkillionRoofGeometries(effL, effS, skH);
        addAligned(sk.slopeGeo, mats.slate, null, null, true);
        addAligned(sk.wallGeo, gableWallMat, null, null, false);
        extraHeight = skH + 0.2;
        label = 'Cubierta moderna a un agua';
        if (isRegularFootprint) hideParapet = true;
      } else {
        const useHipped = explicitRoofShape === 'hipped' || explicitRoofShape === 'pyramidal' ||
          (!explicitRoofShape && (effL / Math.max(1, effS) < 1.25 || (hSeed % 3 === 0)));
        const tileMat = style.variantIdx === 3 ? mats.agedTile : mats.terracotta;
        const roofH = Number.isFinite(explicitRoofH) && explicitRoofH > 0.8
          ? Math.min(5.0, explicitRoofH)
          : Math.max(1.5, Math.min(3.8, effS * 0.27));

        if (useHipped) {
          const hp = createHippedRoofGeometry(effL, effS, roofH, isRegularFootprint ? 0.28 : 0.0);
          addAligned(hp.geo, tileMat, null, null, true);
          if (hp.ridgeLen > 0.3) {
            addAligned(new THREE.BoxGeometry(hp.ridgeLen, 0.22, 0.26), mats.ridgeTerracotta, [0, roofH + 0.03, 0], null, false);
          }
          label = 'Cubierta a cuatro aguas (Teja)';
        } else {
          const g = createGableRoofGeometries(effL, effS, roofH, isRegularFootprint ? 0.28 : 0.0);
          addAligned(g.slopeGeo, tileMat, null, null, true);
          addAligned(g.gableGeo, gableWallMat, null, null, false);
          addAligned(new THREE.BoxGeometry(g.ridgeLen, 0.22, 0.26), mats.ridgeTerracotta, [0, roofH + 0.03, 0], null, false);
          label = 'Cubierta a dos aguas (Teja)';
        }

        // Pequeña chimenea tradicional
        if (effL >= 5 && effS >= 4.5) {
          addAligned(new THREE.BoxGeometry(0.65, 1.35, 0.65), mats.chimney, [effL * 0.22, roofH * 0.72 + 0.4, effS * 0.16], null, false);
          addAligned(new THREE.BoxGeometry(0.82, 0.14, 0.82), mats.stoneTrim, [effL * 0.22, roofH * 0.72 + 1.12, effS * 0.16], null, false);
        }

        extraHeight = roofH + 1.2;
        if (isRegularFootprint) hideParapet = true;
      }
    }

    // =========================================================================
    // 4. AYUNTAMIENTOS (Cuatro aguas + Torreta/Campanil central con reloj)
    // =========================================================================
    else if (style.type === 'townhall') {
      const roofMat = style.variantIdx === 0 ? mats.terracotta : mats.slate;
      const ridgeMat = style.variantIdx === 0 ? mats.ridgeTerracotta : mats.ridgeSlate;
      const roofH = Math.max(2.0, Math.min(4.0, effS * 0.22));
      const hp = createHippedRoofGeometry(effL, effS, roofH, isRegularFootprint ? 0.22 : 0.0);
      addAligned(hp.geo, roofMat, null, null, true);
      if (hp.ridgeLen > 0.3) {
        addAligned(new THREE.BoxGeometry(hp.ridgeLen, 0.24, 0.28), ridgeMat, [0, roofH + 0.03, 0], null, false);
      }

      // Templete / torreta del reloj consistorial
      const turW = Math.max(2.2, Math.min(3.6, effS * 0.24));
      const turH = 3.2;
      addAligned(new THREE.BoxGeometry(turW, turH, turW), mats.stoneTrim, [0, roofH * 0.75 + turH * 0.5, 0], null, true);
      addAligned(new THREE.ConeGeometry(turW * 0.76, turW * 0.85, 4), mats.slate, [0, roofH * 0.75 + turH + turW * 0.42, 0], [0, Math.PI * 0.25, 0], true);
      // Mástil/veleta metálica
      addAligned(new THREE.CylinderGeometry(0.05, 0.07, 1.8, 6), mats.iron, [0, roofH * 0.75 + turH + turW * 0.85 + 0.8, 0], null, false);

      extraHeight = roofH + turH + turW + 1.6;
      label = 'Cuatro aguas + Torreta consistorial';
      if (isRegularFootprint) hideParapet = true;
    }

    // =========================================================================
    // 5. GUBERNAMENTALES Y PALACIOS HISTÓRICOS (Cuatro aguas noble / Pizarra)
    // =========================================================================
    else if (style.type === 'government' || style.type === 'historic_palace') {
      const useSlate = (style.type === 'government' && style.variantIdx !== 0);
      const roofMat = useSlate ? mats.slate : mats.agedTile;
      const ridgeMat = useSlate ? mats.ridgeSlate : mats.ridgeTerracotta;
      const roofH = Math.max(1.8, Math.min(3.8, effS * 0.21));
      const hp = createHippedRoofGeometry(effL, effS, roofH, isRegularFootprint ? 0.22 : 0.0);
      addAligned(hp.geo, roofMat, null, null, true);
      if (hp.ridgeLen > 0.3) {
        addAligned(new THREE.BoxGeometry(hp.ridgeLen, 0.22, 0.26), ridgeMat, [0, roofH + 0.03, 0], null, false);
      }

      // Linterna central o lucernario de patio cubierto en palacios/ministerios grandes
      if (bld.areaM2 >= 260) {
        const lw = Math.min(5.2, effL * 0.22);
        const ld = Math.min(3.8, effS * 0.24);
        addAligned(new THREE.BoxGeometry(lw, 1.3, ld), mats.skylight, [0, roofH + 0.45, 0], null, false);
        addAligned(new THREE.BoxGeometry(lw + 0.25, 0.16, ld + 0.25), ridgeMat, [0, roofH + 1.15, 0], null, false);
        extraHeight = roofH + 1.4;
      } else {
        extraHeight = roofH + 0.4;
      }
      label = useSlate ? 'Cubierta noble de pizarra (4 aguas)' : 'Cubierta señorial de teja (4 aguas)';
      if (isRegularFootprint) hideParapet = true;
    }

    // =========================================================================
    // 6. TEATROS Y AUDITORIOS (Caja escénica elevada o bóveda contemporánea)
    // =========================================================================
    else if (style.type === 'theatre') {
      if (style.variantIdx === 1) {
        // Auditorio contemporáneo: bóveda cilíndrica metálica rebajada
        const rCyl = effS * 0.52;
        const vaultGeo = new THREE.CylinderGeometry(rCyl, rCyl, effL, 14, 1, false, -Math.PI * 0.5, Math.PI);
        vaultGeo.rotateZ(Math.PI * 0.5);
        vaultGeo.scale(1, 0.42, 1);
        addAligned(vaultGeo, mats.metalGrey, [0, 0, 0], null, true);
        extraHeight = rCyl * 0.45;
        label = 'Bóveda metálica contemporánea';
      } else {
        // Teatro histórico: cubierta a 4 aguas + torre de tramoya (caja escénica) trasera
        const roofH = Math.max(1.8, Math.min(3.4, effS * 0.20));
        const hp = createHippedRoofGeometry(effL, effS, roofH, isRegularFootprint ? 0.2 : 0.0);
        addAligned(hp.geo, mats.slate, null, null, true);
        const flyW = effL * 0.34;
        const flyD = effS * 0.62;
        const flyH = Math.max(3.2, Math.min(5.5, roofH + 2.2));
        addAligned(new THREE.BoxGeometry(flyW, flyH, flyD), gableWallMat, [-effL * 0.22, flyH * 0.5, 0], null, true);
        addAligned(new THREE.BoxGeometry(flyW + 0.3, 0.26, flyD + 0.3), mats.ridgeSlate, [-effL * 0.22, flyH + 0.12, 0], null, false);
        extraHeight = flyH + 0.5;
        label = 'Cubierta teatral + Torre escénica';
        if (isRegularFootprint) hideParapet = true;
      }
    }

    // =========================================================================
    // 7. GARAJES / ANEXOS (Cubierta inclinada a un agua)
    // =========================================================================
    else if (style.type === 'garage_shed' || explicitRoofShape === 'skillion') {
      const skH = Math.max(0.65, Math.min(1.5, effS * 0.16));
      const sk = createSkillionRoofGeometries(effL, effS, skH);
      const rMat = style.variantIdx === 0 ? mats.metalGrey : mats.terracotta;
      addAligned(sk.slopeGeo, rMat, null, null, true);
      addAligned(sk.wallGeo, gableWallMat, null, null, false);
      extraHeight = skH + 0.2;
      label = 'Cubierta a un agua';
      if (isRegularFootprint) hideParapet = true;
    }

    // =========================================================================
    // 8. EDIFICIOS DE OFICINAS (Azotea técnica: lucernario + HVAC + antena)
    // =========================================================================
    else if (style.type === 'office') {
      const coreW = Math.min(effL * 0.34, 7.5);
      const coreD = Math.min(effS * 0.34, 6.0);
      const coreH = 2.1;
      addAligned(new THREE.BoxGeometry(coreW, coreH, coreD), mats.hvac, [0, coreH * 0.5, 0], null, true);
      // Lucernario piramidal acristalado
      addAligned(new THREE.ConeGeometry(Math.min(coreW, coreD) * 0.45, 1.4, 4), mats.skylight, [0, coreH + 0.7, 0], [0, Math.PI * 0.25, 0], false);
      // Unidades HVAC laterales + antena de comunicaciones
      if (effL > 10) {
        addAligned(new THREE.BoxGeometry(1.8, 1.1, 1.3), mats.hvac, [effL * 0.28, 0.55, 0], null, false);
        addAligned(new THREE.BoxGeometry(1.4, 1.1, 1.2), mats.hvac, [-effL * 0.28, 0.55, 0], null, false);
      }
      addAligned(new THREE.CylinderGeometry(0.05, 0.10, 4.2, 6), mats.iron, [coreW * 0.35, coreH + 2.1, coreD * 0.25], null, false);
      extraHeight = coreH + 4.3;
      label = 'Azotea técnica + Lucernario';
    }

    // =========================================================================
    // 9. RESIDENCIALES, COMERCIALES Y EDUCATIVO/SANITARIO
    //    - Casco antiguo / Ensanche pequeño sin patios -> cubierta inclinada en teja
    //    - Bloques modernos / grandes -> azotea española con casetón + placas solares + HVAC
    // =========================================================================
    else {
      const wantsPitchedRes =
        (style.type === 'residential' && (style.variantIdx === 5 || (style.variantIdx === 0 && bld.floors <= 4))) &&
        isRegularFootprint && effS <= 16 && explicitRoofShape !== 'flat';

      if (wantsPitchedRes) {
        const roofH = Math.max(1.5, Math.min(3.2, effS * 0.20));
        const hp = createHippedRoofGeometry(effL, effS, roofH, 0.22);
        addAligned(hp.geo, style.variantIdx === 5 ? mats.agedTile : mats.terracotta, null, null, true);
        if (hp.ridgeLen > 0.3) {
          addAligned(new THREE.BoxGeometry(hp.ridgeLen, 0.20, 0.24), mats.ridgeTerracotta, [0, roofH + 0.03, 0], null, false);
        }
        extraHeight = roofH + 0.4;
        label = 'Tejado tradicional a 4 aguas';
        hideParapet = true;
      } else {
        // Azotea urbana española: casetón de escalera/ascensor + placas solares + HVAC (si centroide interior)
        const centroidInside = GW.Geo.pointInPolygonXZ(bld.centroid.x, bld.centroid.z, bld.outerRing);
        if (centroidInside && bld.areaM2 >= 80) {
          const cxLocal = (hSeed % 2 === 0 ? 1 : -1) * Math.min(2.2, effL * 0.12);
          const sx = 2.4 + (hSeed % 18) * 0.1;
          const sy = 1.6 + (hSeed % 10) * 0.1;
          const sz = 2.2 + ((hSeed >> 4) % 16) * 0.1;
          addAligned(new THREE.BoxGeometry(sx, sy, sz), gableWallMat, [cxLocal, sy * 0.5, 0], null, false);
          addAligned(new THREE.BoxGeometry(sx + 0.2, 0.14, sz + 0.2), mats.stoneTrim, [cxLocal, sy + 0.07, 0], null, false);

          // Placas solares fotovoltaicas inclinadas en edificios medianos/grandes
          if (bld.areaM2 >= 150 && (style.type === 'education_health' || style.type === 'commercial' || (hSeed % 2 === 0))) {
            const pW = Math.min(3.6, effL * 0.22);
            const pD = 1.5;
            const px = -cxLocal * 1.4;
            addAligned(new THREE.BoxGeometry(pW, 0.08, pD), mats.solar, [px, 0.65, effS * 0.16], [0.42, 0, 0], false);
            addAligned(new THREE.BoxGeometry(pW, 0.08, pD), mats.solar, [px, 0.65, -effS * 0.16], [0.42, 0, 0], false);
            label = 'Azotea + Casetón + Placas solares';
          } else {
            // Unidades de climatización
            addAligned(new THREE.BoxGeometry(1.1, 0.85, 0.85), mats.hvac, [-cxLocal, 0.42, 0], null, false);
            label = 'Azotea urbana + Casetón';
          }
          extraHeight = sy + 0.35;
        } else {
          label = 'Azotea plana';
        }
      }
    }

    // Fusionar submallas del tejado 3D que comparten (material, castShadow) -> reduce ~65% draw calls en tejados
    const bakedShadowMeshes = bakeRoofGroupByMaterial(root, ud, Boolean(rec.shadowsEnabled));

    return {
      group: root,
      label: label,
      extraHeight: extraHeight,
      shadowMeshes: bakedShadowMeshes,
      hideParapet: hideParapet
    };
  }

  function bakeRoofGroupByMaterial(rootGroup, userData, shadowsEnabled) {
    rootGroup.updateMatrixWorld(true);
    const invRoot = new THREE.Matrix4().copy(rootGroup.matrixWorld).invert();
    const relMat = new THREE.Matrix4();
    const buckets = new Map();
    const sourceMeshes = [];

    rootGroup.traverse(function (obj) {
      if (obj.isMesh && obj.geometry && obj.material && !Array.isArray(obj.material)) {
        sourceMeshes.push(obj);
      }
    });

    if (sourceMeshes.length <= 1) {
      const sh = [];
      for (let i = 0; i < sourceMeshes.length; i++) {
        sourceMeshes[i].matrixAutoUpdate = false;
        sourceMeshes[i].updateMatrix();
        if (sourceMeshes[i].castShadow) sh.push(sourceMeshes[i]);
      }
      rootGroup.matrixAutoUpdate = false;
      rootGroup.updateMatrix();
      return sh;
    }

    for (let i = 0; i < sourceMeshes.length; i++) {
      const m = sourceMeshes[i];
      const castFlag = Boolean(m.castShadow);
      let matMap = buckets.get(m.material);
      if (!matMap) {
        matMap = { shadow: [], noShadow: [] };
        buckets.set(m.material, matMap);
      }
      relMat.multiplyMatrices(invRoot, m.matrixWorld);
      (castFlag ? matMap.shadow : matMap.noShadow).push({
        geo: m.geometry,
        mat4: relMat.clone()
      });
    }

    // Limpiar submallas originales y liberar geometrías no compartidas
    for (let i = 0; i < sourceMeshes.length; i++) {
      const m = sourceMeshes[i];
      if (m.parent) m.parent.remove(m);
      if (m.geometry && (!m.geometry.userData || !m.geometry.userData.shared)) {
        m.geometry.dispose();
      }
    }
    while (rootGroup.children.length > 0) {
      rootGroup.remove(rootGroup.children[rootGroup.children.length - 1]);
    }

    const outShadowMeshes = [];
    buckets.forEach(function (entry, mat) {
      const pairs = [
        { list: entry.shadow, cast: true },
        { list: entry.noShadow, cast: false }
      ];
      for (let p = 0; p < 2; p++) {
        const list = pairs[p].list;
        if (list.length === 0) continue;
        const merged = mergeTransformedGeometries(list);
        if (!merged) continue;
        const mesh = new THREE.Mesh(merged, mat);
        mesh.castShadow = pairs[p].cast && shadowsEnabled;
        mesh.receiveShadow = true;
        mesh.userData = userData;
        mesh.matrixAutoUpdate = false;
        mesh.updateMatrix();
        rootGroup.add(mesh);
        if (pairs[p].cast) outShadowMeshes.push(mesh);
      }
    });

    rootGroup.matrixAutoUpdate = false;
    rootGroup.updateMatrix();
    return outShadowMeshes;
  }

  function mergeTransformedGeometries(items) {
    let totalVerts = 0;
    let totalIdx = 0;
    const prepared = [];

    for (let i = 0; i < items.length; i++) {
      const g = items[i].geo;
      const posAttr = g.attributes.position;
      if (!posAttr || posAttr.count === 0) continue;
      const idxAttr = g.index;
      const idxCount = idxAttr ? idxAttr.count : posAttr.count;
      totalVerts += posAttr.count;
      totalIdx += idxCount;
      prepared.push({ g: g, mat4: items[i].mat4, vCount: posAttr.count, idxAttr: idxAttr, idxCount: idxCount });
    }
    if (totalVerts === 0 || totalIdx === 0) return null;

    const positions = new Float32Array(totalVerts * 3);
    const normals = new Float32Array(totalVerts * 3);
    const uvs = new Float32Array(totalVerts * 2);
    const indices = totalVerts > 65535 ? new Uint32Array(totalIdx) : new Uint16Array(totalIdx);

    const tmpV = new THREE.Vector3();
    const tmpN = new THREE.Vector3();
    const normMat = new THREE.Matrix3();
    let vOff = 0;
    let iOff = 0;

    for (let i = 0; i < prepared.length; i++) {
      const item = prepared[i];
      const pos = item.g.attributes.position;
      const norm = item.g.attributes.normal;
      const uv = item.g.attributes.uv;
      normMat.getNormalMatrix(item.mat4);

      for (let v = 0; v < item.vCount; v++) {
        tmpV.fromBufferAttribute(pos, v).applyMatrix4(item.mat4);
        const po = (vOff + v) * 3;
        positions[po] = tmpV.x;
        positions[po + 1] = tmpV.y;
        positions[po + 2] = tmpV.z;

        if (norm) {
          tmpN.fromBufferAttribute(norm, v).applyMatrix3(normMat).normalize();
          normals[po] = tmpN.x;
          normals[po + 1] = tmpN.y;
          normals[po + 2] = tmpN.z;
        } else {
          normals[po] = 0; normals[po + 1] = 1; normals[po + 2] = 0;
        }

        const uo = (vOff + v) * 2;
        if (uv) {
          uvs[uo] = uv.getX(v);
          uvs[uo + 1] = uv.getY(v);
        } else {
          uvs[uo] = 0; uvs[uo + 1] = 0;
        }
      }

      if (item.idxAttr) {
        for (let k = 0; k < item.idxCount; k++) {
          indices[iOff++] = item.idxAttr.getX(k) + vOff;
        }
      } else {
        for (let k = 0; k < item.idxCount; k++) {
          indices[iOff++] = k + vOff;
        }
      }
      vOff += item.vCount;
    }

    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    out.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    out.setIndex(new THREE.BufferAttribute(indices, 1));
    return out;
  }

  function addCross3D(parent, mat, x, baseY, z, height, userData) {
    const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.10, height, 0.10), mat);
    vBar.position.set(x, baseY + height * 0.5, z);
    vBar.userData = userData;
    const hBar = new THREE.Mesh(new THREE.BoxGeometry(height * 0.58, 0.10, 0.10), mat);
    hBar.position.set(x, baseY + height * 0.68, z);
    hBar.userData = userData;
    parent.add(vBar, hBar);
  }

  GW.Builders = GW.Builders || {};
  GW.Builders.Roof = {
    buildArchitecturalRoof3D: buildArchitecturalRoof3D,
    createGableRoofGeometries: createGableRoofGeometries,
    createHippedRoofGeometry: createHippedRoofGeometry
  };
})(window.GeoWorld = window.GeoWorld || {});
