// ==========================================
// 1. CONFIGURACIÓN BASE Y UTILIDADES UI
// ==========================================
if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(e => console.error(e)));
}

const isTouchDevice = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isDesktopViewport = () => window.innerWidth >= 900;

fabric.Object.prototype.set({
    transparentCorners: false,
    cornerColor: '#ffffff',
    cornerStrokeColor: '#2680eb',
    borderColor: '#2680eb',
    cornerSize: isTouchDevice ? 18 : 10,
    touchCornerSize: 34,
    padding: isTouchDevice ? 8 : 4
});

const SERIALIZED_PROPS = [
    'name',
    'globalCompositeOperation',
    'locked',
    'selectable',
    'evented',
    'hasControls',
    'lockMovementX',
    'lockMovementY',
    'lockScalingX',
    'lockScalingY',
    'lockRotation'
];

const BLEND_MODE_LABELS = {
    'source-over': 'Normal',
    'multiply': 'Multiplicar',
    'screen': 'Trama',
    'overlay': 'Superponer',
    'darken': 'Oscurecer',
    'lighten': 'Aclarar',
    'color-dodge': 'Sobreexponer',
    'color-burn': 'Subexponer',
    'hard-light': 'Luz fuerte',
    'soft-light': 'Luz suave',
    'difference': 'Diferencia',
    'exclusion': 'Exclusión',
    'hue': 'Tono',
    'saturation': 'Saturación',
    'color': 'Color',
    'luminosity': 'Luminosidad'
};

const ICONS = {
    grip: '<svg class="ico ico-sm" viewBox="0 0 24 24"><circle cx="9" cy="6" r="1.2" fill="currentColor" stroke="none"/><circle cx="15" cy="6" r="1.2" fill="currentColor" stroke="none"/><circle cx="9" cy="12" r="1.2" fill="currentColor" stroke="none"/><circle cx="15" cy="12" r="1.2" fill="currentColor" stroke="none"/><circle cx="9" cy="18" r="1.2" fill="currentColor" stroke="none"/><circle cx="15" cy="18" r="1.2" fill="currentColor" stroke="none"/></svg>',
    lock: '<svg class="ico ico-sm" viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',
    unlock: '<svg class="ico ico-sm" viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.6-1.7"/></svg>',
    eye: '<svg class="ico ico-sm" viewBox="0 0 24 24"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>',
    eyeOff: '<svg class="ico ico-sm" viewBox="0 0 24 24"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/></svg>',
    image: '<svg class="ico ico-sm" viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>',
    text: '<svg class="ico ico-sm" viewBox="0 0 24 24"><polyline points="4 7 4 4 20 4 20 7"/><line x1="9" y1="20" x2="15" y2="20"/><line x1="12" y1="4" x2="12" y2="20"/></svg>',
    shape: '<svg class="ico ico-sm" viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="2"/></svg>'
};

let currentProjectName = 'Sin título';
const projectNameLabel = document.getElementById('project-name-label');
const autosaveIndicator = document.getElementById('autosave-indicator');

function setProjectName(name) {
    currentProjectName = (name && name.trim()) ? name.trim() : 'Sin título';
    if (projectNameLabel) projectNameLabel.textContent = currentProjectName;
    document.title = `${currentProjectName} · ProPhoto Editor`;
}

function setAutosaveUI(text, stateClass = '') {
    if (!autosaveIndicator) return;
    autosaveIndicator.textContent = text;
    autosaveIndicator.className = stateClass;
}

function sanitizeFilename(name) {
    return (name || 'prophoto')
        .trim()
        .replace(/[\\/:*?"<>|]+/g, '-')
        .replace(/\s+/g, '_')
        .slice(0, 80) || 'prophoto';
}

function formatBytes(bytes) {
    if (!bytes || bytes < 1024) return `${bytes || 0} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatRelativeTime(ts) {
    if (!ts) return '';
    const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
    if (diffSec < 60) return 'hace unos segundos';
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `hace ${diffMin} min`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `hace ${diffHr} h`;
    return new Date(ts).toLocaleDateString('es-ES', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}

const panelLayers = document.getElementById('panel-layers');
const mobileBackdrop = document.getElementById('mobile-sheet-backdrop');
const btnToggleLayers = document.getElementById('btnToggleLayers');
const btnUndo = document.getElementById('btnUndo');
const btnRedo = document.getElementById('btnRedo');
const contextBar = document.getElementById('context-bar');
const statusToast = document.getElementById('status-toast');
const fileDropdown = document.getElementById('file-dropdown');
const btnFileMenu = document.getElementById('btnFileMenu');
const exportDropdown = document.getElementById('export-dropdown');
const btnExportMenu = document.getElementById('btnExportMenu');

let toastTimer = null;
function showToast(message, type = 'info', duration = 2600) {
    clearTimeout(toastTimer);
    statusToast.textContent = message;
    statusToast.className = `visible ${type}`;
    if (duration > 0) {
        toastTimer = setTimeout(() => statusToast.classList.remove('visible'), duration);
    }
}

function hideToast() {
    clearTimeout(toastTimer);
    statusToast.classList.remove('visible');
}

function toHexColor(color, fallback = '#2680eb') {
    if (!color || color === 'transparent') return fallback;
    try {
        const hex = new fabric.Color(color).toHex();
        return hex ? `#${hex.slice(0, 6).toLowerCase()}` : fallback;
    } catch {
        return fallback;
    }
}

function hexToRgba(hex, alpha = 1) {
    const clean = toHexColor(hex, '#2680eb').replace('#', '');
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function isEditableSingleLayer(obj) {
    return !!obj && obj.name !== 'CropOverlay' && obj.type !== 'activeSelection';
}

function guardUnlocked(obj) {
    if (obj && obj.locked) {
        showToast('La capa está bloqueada. Desbloquéala desde el panel de Capas.', 'error');
        return false;
    }
    return true;
}

function isAnyModalOpen() {
    return !!document.querySelector('.modal-backdrop.open');
}

// Libera buffers de <canvas> inmediatamente en Safari iOS (WebKit)
function releaseCanvas(c) {
    if (!c) return;
    try {
        const ctx = c.getContext && c.getContext('2d');
        if (ctx) ctx.clearRect(0, 0, 1, 1);
        c.width = 0;
        c.height = 0;
    } catch {}
}

// Libera cachés de render/filtros de objetos Fabric descartados
function disposeFabricObjectResources(obj) {
    if (!obj) return;
    try {
        if (typeof obj.getObjects === 'function') {
            obj.getObjects().forEach(disposeFabricObjectResources);
        }
        if (obj.cacheKey && fabric.filterBackend && typeof fabric.filterBackend.evictCachesForKey === 'function') {
            fabric.filterBackend.evictCachesForKey(obj.cacheKey);
            fabric.filterBackend.evictCachesForKey(`${obj.cacheKey}_filtered`);
        }
        if (obj._cacheCanvas) {
            releaseCanvas(obj._cacheCanvas);
            obj._cacheCanvas = null;
            obj._cacheContext = null;
        }
        if (obj._filteredEl && obj._filteredEl instanceof HTMLCanvasElement) releaseCanvas(obj._filteredEl);
        if (obj._element && obj._element instanceof HTMLCanvasElement) releaseCanvas(obj._element);
        if (obj._originalElement && obj._originalElement instanceof HTMLCanvasElement) releaseCanvas(obj._originalElement);
        if (obj.type === 'image') {
            obj._filteredEl = null;
            obj._element = null;
            obj._originalElement = null;
        }
    } catch {}
}

// Pestañas del Dock (Capas / Propiedades / Historial)
const dockTabs = {
    layers: {
        btn: document.getElementById('tab-btn-layers'),
        pane: document.getElementById('tab-pane-layers')
    },
    props: {
        btn: document.getElementById('tab-btn-props'),
        pane: document.getElementById('tab-pane-props')
    },
    history: {
        btn: document.getElementById('tab-btn-history'),
        pane: document.getElementById('tab-pane-history')
    }
};

function switchDockTab(activeTab) {
    Object.entries(dockTabs).forEach(([key, { btn, pane }]) => {
        const isActive = key === activeTab;
        if (btn) {
            btn.classList.toggle('active', isActive);
            btn.setAttribute('aria-selected', String(isActive));
        }
        if (pane) pane.classList.toggle('active', isActive);
    });

    if (activeTab === 'props') syncPropertiesPanel();
    else if (activeTab === 'history') renderHistoryPanel();
}

dockTabs.layers.btn.addEventListener('click', () => switchDockTab('layers'));
dockTabs.props.btn.addEventListener('click', () => switchDockTab('props'));
dockTabs.history.btn.addEventListener('click', () => switchDockTab('history'));

// Panel de capas adaptativo
function setLayersPanelState(open) {
    if (isDesktopViewport()) {
        panelLayers.classList.toggle('collapsed', !open);
        panelLayers.classList.remove('open');
        mobileBackdrop.classList.remove('visible');
        btnToggleLayers.classList.toggle('active', open);
        setTimeout(() => canvas.calcOffset(), 220);
    } else {
        panelLayers.classList.remove('collapsed');
        panelLayers.classList.toggle('open', open);
        mobileBackdrop.classList.toggle('visible', open);
        btnToggleLayers.classList.toggle('active', open);
    }
}

btnToggleLayers.addEventListener('click', () => {
    const isOpen = isDesktopViewport()
        ? !panelLayers.classList.contains('collapsed')
        : panelLayers.classList.contains('open');
    setLayersPanelState(!isOpen);
});

document.getElementById('btnCloseLayers').addEventListener('click', () => setLayersPanelState(false));
mobileBackdrop.addEventListener('click', () => setLayersPanelState(false));

// Menús desplegables Archivo / Exportar
function closeAllDropdowns() {
    fileDropdown.classList.remove('open');
    exportDropdown.classList.remove('open');
}

btnFileMenu.addEventListener('click', (e) => {
    e.stopPropagation();
    const open = !fileDropdown.classList.contains('open');
    closeAllDropdowns();
    fileDropdown.classList.toggle('open', open);
});

btnExportMenu.addEventListener('click', (e) => {
    e.stopPropagation();
    const open = !exportDropdown.classList.contains('open');
    closeAllDropdowns();
    exportDropdown.classList.toggle('open', open);
});

document.addEventListener('click', closeAllDropdowns);

// ==========================================
// 2. INICIALIZACIÓN DEL LIENZO
// ==========================================
const container = document.getElementById('workspace-container');
const workspace = document.getElementById('workspace');

const canvas = new fabric.Canvas('mainCanvas', {
    width: window.innerWidth < 800 ? Math.round(window.innerWidth * 0.9) : 800,
    height: window.innerHeight < 600 ? Math.round(window.innerHeight * 0.58) : 600,
    backgroundColor: 'transparent',
    preserveObjectStacking: true
});

if (!isDesktopViewport()) {
    btnToggleLayers.classList.remove('active');
}

// ==========================================
// 3. ALMACÉN DE ASSETS DEDUPLICADO E HISTORIAL ACOTADO EN RAM
// ==========================================
const MAX_HISTORY = isIOS ? 12 : (isTouchDevice ? 18 : 30);
const MAX_HISTORY_BYTES = isIOS ? 60 * 1024 * 1024 : (isTouchDevice ? 100 * 1024 * 1024 : 250 * 1024 * 1024);
const MAX_IOS_CANVAS_DIM = 4096;
const ASSET_TOKEN_PREFIX = '__ASSET__:';
const MIN_ASSET_DATA_LEN = 1024;
const TRANSPARENT_PIXEL = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

let nextAssetSeq = 0;
const historyAssets = new Map();     // id -> { id, url, blob, bytes, hash }
const urlToAssetId = new Map();      // blobUrl -> id
const hashToAssetId = new Map();     // hash -> id
const pendingAssetRefs = new Map();  // id -> count de cargas asíncronas en vuelo

let canvasHistory = [];              // [{ jsonStr, assetIds }]
let historyStep = -1;
let isHistoryProcessing = false;
let pendingHistoryStep = null;
let isMaskProcessing = false;
let isBootstrapped = false;

function hashString53(str, seed = 0) {
    let h1 = 0xdeadbeef ^ seed;
    let h2 = 0x41c6ce57 ^ seed;
    for (let i = 0, ch; i < str.length; i++) {
        ch = str.charCodeAt(i);
        h1 = Math.imul(h1 ^ ch, 2654435761);
        h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

function dataUrlToBlob(dataUrl) {
    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx === -1) return null;
    const header = dataUrl.slice(0, commaIdx);
    const mimeMatch = header.match(/data:([^;]+)/);
    const mime = mimeMatch ? mimeMatch[1] : 'image/png';
    const body = dataUrl.slice(commaIdx + 1);
    if (!header.includes(';base64')) {
        return new Blob([decodeURIComponent(body)], { type: mime });
    }
    return base64ToBlob(body, mime);
}

function base64ToBlob(base64, mime = 'image/png') {
    const binStr = atob(base64);
    const len = binStr.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
        bytes[i] = binStr.charCodeAt(i);
    }
    return new Blob([bytes], { type: mime });
}

function blobToBase64(blob) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
            const res = String(reader.result || '');
            const idx = res.indexOf(',');
            resolve(idx >= 0 ? res.slice(idx + 1) : res);
        };
        reader.onerror = () => reject(reader.error || new Error('Error al leer Blob'));
        reader.readAsDataURL(blob);
    });
}

function registerAssetFromBlob(blob, hash = null) {
    if (hash && hashToAssetId.has(hash)) {
        const existing = historyAssets.get(hashToAssetId.get(hash));
        if (existing) return existing;
    }
    const id = `a${++nextAssetSeq}`;
    const url = URL.createObjectURL(blob);
    const entry = { id, url, blob, bytes: blob.size || 0, hash };
    historyAssets.set(id, entry);
    urlToAssetId.set(url, id);
    if (hash) hashToAssetId.set(hash, id);
    return entry;
}

function registerAssetFromDataUrl(dataUrl) {
    try {
        const hash = `${dataUrl.length}:${dataUrl.slice(0, 32)}:${hashString53(dataUrl)}`;
        if (hashToAssetId.has(hash)) {
            const existing = historyAssets.get(hashToAssetId.get(hash));
            if (existing) return existing;
        }
        const blob = dataUrlToBlob(dataUrl);
        if (!blob) return null;
        return registerAssetFromBlob(blob, hash);
    } catch {
        return null;
    }
}

function retainAsset(id) {
    if (!id) return;
    pendingAssetRefs.set(id, (pendingAssetRefs.get(id) || 0) + 1);
}

function releaseAsset(id) {
    if (!id) return;
    const next = (pendingAssetRefs.get(id) || 0) - 1;
    if (next <= 0) pendingAssetRefs.delete(id);
    else pendingAssetRefs.set(id, next);
}

function dehydrateNode(node, usedAssetIds, key = '') {
    if (typeof node === 'string') {
        if (key === 'src' || key === 'source') {
            if (node.startsWith('blob:')) {
                const id = urlToAssetId.get(node);
                if (id) {
                    usedAssetIds.add(id);
                    return ASSET_TOKEN_PREFIX + id;
                }
            } else if (node.startsWith('data:image/') && node.length >= MIN_ASSET_DATA_LEN) {
                const entry = registerAssetFromDataUrl(node);
                if (entry) {
                    usedAssetIds.add(entry.id);
                    return ASSET_TOKEN_PREFIX + entry.id;
                }
            }
        }
        return node;
    }
    if (Array.isArray(node)) {
        for (let i = 0; i < node.length; i++) {
            node[i] = dehydrateNode(node[i], usedAssetIds, key);
        }
        return node;
    }
    if (node && typeof node === 'object') {
        const keys = Object.keys(node);
        for (let i = 0; i < keys.length; i++) {
            const k = keys[i];
            node[k] = dehydrateNode(node[k], usedAssetIds, k);
        }
    }
    return node;
}

function hydrateNode(node, loadedAssetIds, key = '', idRemap = null) {
    if (typeof node === 'string') {
        if ((key === 'src' || key === 'source') && node.startsWith(ASSET_TOKEN_PREFIX)) {
            const rawId = node.slice(ASSET_TOKEN_PREFIX.length);
            const resolvedId = idRemap ? (idRemap.get(rawId) || rawId) : rawId;
            const entry = historyAssets.get(resolvedId);
            if (entry) {
                loadedAssetIds.add(resolvedId);
                return entry.url;
            }
            return TRANSPARENT_PIXEL;
        }
        return node;
    }
    if (Array.isArray(node)) {
        for (let i = 0; i < node.length; i++) {
            node[i] = hydrateNode(node[i], loadedAssetIds, key, idRemap);
        }
        return node;
    }
    if (node && typeof node === 'object') {
        const keys = Object.keys(node);
        for (let i = 0; i < keys.length; i++) {
            const k = keys[i];
            node[k] = hydrateNode(node[k], loadedAssetIds, k, idRemap);
        }
    }
    return node;
}

function collectLiveUrlIdsFromObject(obj, outSet) {
    if (!obj) return;
    if (typeof obj.getSrc === 'function') {
        const src = obj.getSrc();
        if (src && urlToAssetId.has(src)) outSet.add(urlToAssetId.get(src));
    }
    const fillSrc = obj.fill && typeof obj.fill === 'object'
        ? (typeof obj.fill.source === 'string' ? obj.fill.source : obj.fill.source?.src)
        : null;
    if (fillSrc && urlToAssetId.has(fillSrc)) outSet.add(urlToAssetId.get(fillSrc));

    const strokeSrc = obj.stroke && typeof obj.stroke === 'object'
        ? (typeof obj.stroke.source === 'string' ? obj.stroke.source : obj.stroke.source?.src)
        : null;
    if (strokeSrc && urlToAssetId.has(strokeSrc)) outSet.add(urlToAssetId.get(strokeSrc));

    if (obj.clipPath) collectLiveUrlIdsFromObject(obj.clipPath, outSet);
    if (typeof obj.getObjects === 'function') {
        obj.getObjects().forEach(child => collectLiveUrlIdsFromObject(child, outSet));
    }
}

function gcHistoryAssets() {
    const keepIds = new Set();

    for (let i = 0; i < canvasHistory.length; i++) {
        const ids = canvasHistory[i].assetIds;
        for (let j = 0; j < ids.length; j++) keepIds.add(ids[j]);
    }

    collectLiveUrlIdsFromObject(canvas.backgroundImage, keepIds);
    collectLiveUrlIdsFromObject(canvas.overlayImage, keepIds);
    canvas.getObjects().forEach(obj => collectLiveUrlIdsFromObject(obj, keepIds));

    pendingAssetRefs.forEach((count, id) => {
        if (count > 0) keepIds.add(id);
    });

    let totalBytes = 0;
    for (const [id, entry] of historyAssets.entries()) {
        if (!keepIds.has(id)) {
            URL.revokeObjectURL(entry.url);
            urlToAssetId.delete(entry.url);
            if (entry.hash) hashToAssetId.delete(entry.hash);
            historyAssets.delete(id);
        } else {
            totalBytes += entry.bytes;
        }
    }
    return { count: historyAssets.size, bytes: totalBytes };
}

function buildDehydratedSnapshot() {
    const usedAssetIds = new Set();
    const rawJson = canvas.toJSON(SERIALIZED_PROPS);
    if (Array.isArray(rawJson.objects)) {
        rawJson.objects = rawJson.objects.filter(o => o.name !== 'CropOverlay');
    }
    dehydrateNode(rawJson, usedAssetIds);
    return {
        width: canvas.width,
        height: canvas.height,
        backgroundColor: canvas.backgroundColor || 'transparent',
        json: rawJson,
        assetIds: Array.from(usedAssetIds)
    };
}

function canvasToFabricImage(sourceCanvas, props, onDone, onError) {
    const finalize = (blob) => {
        releaseCanvas(sourceCanvas);
        if (!blob) {
            if (onError) onError();
            else {
                isMaskProcessing = false;
                showToast('No se pudo generar la capa (memoria insuficiente).', 'error');
            }
            return;
        }
        const asset = registerAssetFromBlob(blob);
        retainAsset(asset.id);
        fabric.Image.fromURL(asset.url, function (finalImg) {
            if (!finalImg || !finalImg._element) {
                releaseAsset(asset.id);
                gcHistoryAssets();
                if (onError) onError();
                else {
                    isMaskProcessing = false;
                    showToast('No se pudo cargar la capa generada.', 'error');
                }
                return;
            }
            finalImg.set(props);
            onDone(finalImg, asset);
            releaseAsset(asset.id);
            gcHistoryAssets();
        });
    };

    if (typeof sourceCanvas.toBlob === 'function') {
        try {
            sourceCanvas.toBlob(finalize, 'image/png');
        } catch {
            finalize(null);
        }
    } else {
        try {
            finalize(dataUrlToBlob(sourceCanvas.toDataURL('image/png')));
        } catch {
            finalize(null);
        }
    }
}

const historyListEl = document.getElementById('history-list');
const historyRamText = document.getElementById('history-ram-text');
const historyRamFill = document.getElementById('history-ram-fill');
const historyStepsMeta = document.getElementById('history-steps-meta');
const historyAssetsMeta = document.getElementById('history-assets-meta');
const btnHistoryStepBack = document.getElementById('btnHistoryStepBack');
const btnHistoryStepForward = document.getElementById('btnHistoryStepForward');
const btnCompactHistory = document.getElementById('btnCompactHistory');

const HISTORY_ICONS = {
    doc: '<svg class="ico ico-sm" viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>',
    add: '<svg class="ico ico-sm" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="8" y1="12" x2="16" y2="12"/></svg>',
    del: '<svg class="ico ico-sm" viewBox="0 0 24 24"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>',
    brush: '<svg class="ico ico-sm" viewBox="0 0 24 24"><path d="M18.37 2.63 14 7l-1.59-1.59a2 2 0 0 0-2.82 0L8 7l9 9 1.59-1.59a2 2 0 0 0 0-2.82L17 10l4.37-4.37a2.12 2.12 0 1 0-3-3Z"/><path d="M9 8c-2 3-4 3.5-7 4l8 10c2-1 6-5 6-7"/></svg>',
    filter: '<svg class="ico ico-sm" viewBox="0 0 24 24"><line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/></svg>',
    crop: '<svg class="ico ico-sm" viewBox="0 0 24 24"><path d="M6.13 1L6 16a2 2 0 0 0 2 2h15"/><path d="M1 6.13L16 6a2 2 0 0 1 2 2v15"/></svg>',
    layers: '<svg class="ico ico-sm" viewBox="0 0 24 24"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>',
    ai: '<svg class="ico ico-sm" viewBox="0 0 24 24"><path d="M15 4V2"/><path d="M15 16v-2"/><path d="M8 9h2"/><path d="M20 9h2"/><path d="M3 21l9-9"/></svg>',
    edit: '<svg class="ico ico-sm" viewBox="0 0 24 24"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>'
};

function getHistoryMemoryStats() {
    let totalBytes = 0;
    for (const entry of historyAssets.values()) {
        totalBytes += entry.bytes;
    }
    return { count: historyAssets.size, bytes: totalBytes };
}

function captureHistoryMeta(snap) {
    const objs = (snap.json && Array.isArray(snap.json.objects)) ? snap.json.objects : [];
    return {
        width: snap.width,
        height: snap.height,
        bg: snap.backgroundColor,
        objs: objs.map(o => ({
            type: o.type || 'object',
            name: o.name || o.type || 'Capa',
            src: o.src || '',
            visible: o.visible !== false,
            locked: !!o.locked,
            blend: o.globalCompositeOperation || 'source-over',
            opacity: Math.round((o.opacity ?? 1) * 100),
            filters: JSON.stringify(o.filters || []),
            fill: typeof o.fill === 'string' ? o.fill : '',
            stroke: typeof o.stroke === 'string' ? o.stroke : '',
            text: o.text || '',
            font: `${o.fontFamily || ''}|${o.fontSize || ''}|${o.fontWeight || ''}|${o.fontStyle || ''}|${o.textAlign || ''}|${o.charSpacing || ''}|${o.lineHeight || ''}|${JSON.stringify(o.shadow || null)}`,
            angle: Math.round(o.angle || 0),
            flip: `${!!o.flipX}|${!!o.flipY}`,
            geom: `${Math.round(o.left || 0)},${Math.round(o.top || 0)},${Math.round((o.scaleX || 1) * 100)},${Math.round((o.scaleY || 1) * 100)}`
        }))
    };
}

function inferHistoryAction(prevMeta, nextMeta) {
    if (!prevMeta) {
        if (nextMeta.objs.length === 0) {
            return { label: `Lienzo (${nextMeta.width}×${nextMeta.height})`, icon: 'doc' };
        }
        return { label: `Proyecto: ${currentProjectName}`, icon: 'doc' };
    }

    if (nextMeta.width !== prevMeta.width || nextMeta.height !== prevMeta.height) {
        return { label: `Recortar lienzo (${nextMeta.width}×${nextMeta.height})`, icon: 'crop' };
    }

    const prevObjs = prevMeta.objs;
    const nextObjs = nextMeta.objs;

    if (nextObjs.length > prevObjs.length) {
        const added = nextObjs.find((o, idx) => !prevObjs[idx] || prevObjs[idx].name !== o.name || prevObjs[idx].type !== o.type) || nextObjs[nextObjs.length - 1];
        const name = added ? added.name : 'Capa';
        if (name.includes('(copia)')) return { label: `Duplicar: ${name.replace(' (copia)', '')}`, icon: 'layers' };
        if (name === 'Pincel' || name === 'Pincel Suave') return { label: name, icon: 'brush' };
        if (name.startsWith('Clonación')) return { label: name, icon: 'brush' };
        return { label: `Añadir: ${name}`, icon: 'add' };
    }

    if (nextObjs.length < prevObjs.length) {
        const merged = nextObjs.find(o => o.name === 'Capa Fusionada' && !prevObjs.some(p => p.src === o.src && p.name === 'Capa Fusionada'));
        if (merged) return { label: 'Fusionar capas', icon: 'layers' };
        return { label: 'Eliminar capa', icon: 'del' };
    }

    // Mismo número de capas: detectar qué propiedad cambió
    let changedIdx = -1;
    let diffCount = 0;
    for (let i = 0; i < nextObjs.length; i++) {
        if (JSON.stringify(prevObjs[i]) !== JSON.stringify(nextObjs[i])) {
            changedIdx = i;
            diffCount++;
        }
    }

    if (diffCount > 1) {
        const prevSig = prevObjs.map(o => `${o.name}|${o.type}|${o.src}`).sort().join(';;');
        const nextSig = nextObjs.map(o => `${o.name}|${o.type}|${o.src}`).sort().join(';;');
        if (prevSig === nextSig) return { label: 'Reordenar capas', icon: 'layers' };
        return { label: 'Editar múltiples capas', icon: 'layers' };
    }

    if (changedIdx >= 0) {
        const p = prevObjs[changedIdx];
        const n = nextObjs[changedIdx];
        if (p.src !== n.src) {
            if (n.name.includes('(Sin Fondo)')) return { label: 'Eliminar fondo IA', icon: 'ai' };
            if (n.name.includes('(x2 Res)')) return { label: 'Duplicar resolución (×2)', icon: 'ai' };
            if (isEraserMode) return { label: `Borrador: ${n.name}`, icon: 'brush' };
            if (isBlurBrushMode) return { label: `Suavizar: ${n.name}`, icon: 'brush' };
            return { label: `Recorte lazo: ${n.name}`, icon: 'crop' };
        }
        if (p.name !== n.name) return { label: `Renombrar: ${n.name}`, icon: 'edit' };
        if (p.visible !== n.visible) return { label: `${n.visible ? 'Mostrar' : 'Ocultar'}: ${n.name}`, icon: 'layers' };
        if (p.locked !== n.locked) return { label: `${n.locked ? 'Bloquear' : 'Desbloquear'}: ${n.name}`, icon: 'layers' };
        if (p.blend !== n.blend) return { label: `Fusión: ${BLEND_MODE_LABELS[n.blend] || n.blend}`, icon: 'layers' };
        if (p.filters !== n.filters) return { label: `Ajustes: ${n.name}`, icon: 'filter' };
        if (p.opacity !== n.opacity) return { label: `Opacidad ${n.opacity}% (${n.name})`, icon: 'filter' };
        if (p.text !== n.text || p.font !== n.font) return { label: `Texto: ${n.name}`, icon: 'edit' };
        if (p.fill !== n.fill || p.stroke !== n.stroke) return { label: `Color: ${n.name}`, icon: 'edit' };
        if (p.angle !== n.angle || p.flip !== n.flip) return { label: `Rotar/Voltear: ${n.name}`, icon: 'edit' };
        if (p.geom !== n.geom) return { label: `Transformar: ${n.name}`, icon: 'edit' };
    }

    return { label: 'Cambio en lienzo', icon: 'edit' };
}

function formatHistoryClock(ts) {
    return new Date(ts).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function updateHistoryButtons() {
    const canUndo = historyStep > 0;
    const canRedo = historyStep < canvasHistory.length - 1;
    btnUndo.disabled = !canUndo;
    btnRedo.disabled = !canRedo;
    if (btnHistoryStepBack) btnHistoryStepBack.disabled = !canUndo;
    if (btnHistoryStepForward) btnHistoryStepForward.disabled = !canRedo;
    if (btnCompactHistory) btnCompactHistory.disabled = canvasHistory.length <= 1;
}

function renderHistoryPanel() {
    if (!historyListEl) return;

    const stats = getHistoryMemoryStats();
    const usedMB = stats.bytes / (1024 * 1024);
    const budgetMB = MAX_HISTORY_BYTES / (1024 * 1024);
    const pct = Math.min(100, Math.round((stats.bytes / MAX_HISTORY_BYTES) * 100));

    if (historyRamText) historyRamText.textContent = `${usedMB.toFixed(2)} / ${budgetMB.toFixed(0)} MB`;
    if (historyRamFill) {
        historyRamFill.style.width = `${pct}%`;
        historyRamFill.classList.toggle('is-warn', pct >= 65 && pct < 85);
        historyRamFill.classList.toggle('is-danger', pct >= 85);
    }
    if (historyStepsMeta) historyStepsMeta.textContent = `${canvasHistory.length} / ${MAX_HISTORY} pasos`;
    if (historyAssetsMeta) {
        historyAssetsMeta.textContent = stats.count === 1 ? '1 imagen única' : `${stats.count} imágenes únicas`;
    }

    historyListEl.innerHTML = '';
    const frag = document.createDocumentFragment();
    let activeLi = null;

    for (let i = 0; i < canvasHistory.length; i++) {
        const entry = canvasHistory[i];
        const li = document.createElement('li');
        li.className = 'history-item';
        if (i === historyStep) {
            li.classList.add('active');
            activeLi = li;
        } else if (i > historyStep) {
            li.classList.add('is-future');
        }

        li.title = `Saltar al paso ${i + 1}: ${entry.label}`;
        li.innerHTML = `
            <span class="history-step-num">${i + 1}</span>
            <span class="history-icon">${HISTORY_ICONS[entry.icon] || HISTORY_ICONS.edit}</span>
            <span class="history-label"></span>
            <span class="history-time">${formatHistoryClock(entry.time)}</span>
        `;
        li.querySelector('.history-label').textContent = entry.label;
        li.addEventListener('click', () => jumpToHistoryStep(i));
        frag.appendChild(li);
    }

    historyListEl.appendChild(frag);
    if (activeLi && dockTabs.history.pane.classList.contains('active')) {
        activeLi.scrollIntoView({ block: 'nearest' });
    }
}

function jumpToHistoryStep(targetStep) {
    if (targetStep < 0 || targetStep >= canvasHistory.length || targetStep === historyStep) return;
    historyStep = targetStep;
    updateHistoryButtons();
    renderHistoryPanel();
    requestHistoryStep(historyStep);
}

function compactHistory() {
    if (isHistoryProcessing || isMaskProcessing || canvasHistory.length <= 1) return;
    const beforeBytes = getHistoryMemoryStats().bytes;
    const current = canvasHistory[historyStep];
    if (!current) return;

    canvasHistory = [current];
    historyStep = 0;
    const afterStats = gcHistoryAssets();
    const freed = Math.max(0, beforeBytes - afterStats.bytes);

    updateHistoryButtons();
    renderHistoryPanel();
    showToast(
        freed > 0
            ? `Historial compactado (${formatBytes(freed)} liberados).`
            : 'Historial compactado al estado actual.',
        'info'
    );
}

btnHistoryStepBack.addEventListener('click', undo);
btnHistoryStepForward.addEventListener('click', redo);
btnCompactHistory.addEventListener('click', compactHistory);

function saveHistory(triggerAutosave = true, customLabel = null) {
    if (isHistoryProcessing || isMaskProcessing) return;

    if (historyStep < canvasHistory.length - 1) {
        canvasHistory = canvasHistory.slice(0, historyStep + 1);
    }

    const snap = buildDehydratedSnapshot();
    const prevEntry = historyStep >= 0 ? canvasHistory[historyStep] : null;
    const meta = captureHistoryMeta(snap);
    const inferred = customLabel
        ? { label: customLabel, icon: 'edit' }
        : inferHistoryAction(prevEntry ? prevEntry.meta : null, meta);

    const jsonStr = JSON.stringify({
        width: snap.width,
        height: snap.height,
        backgroundColor: snap.backgroundColor,
        json: snap.json
    });

    canvasHistory.push({
        jsonStr,
        assetIds: snap.assetIds,
        meta,
        label: inferred.label,
        icon: inferred.icon,
        time: Date.now()
    });
    historyStep = canvasHistory.length - 1;

    while (canvasHistory.length > MAX_HISTORY) {
        canvasHistory.shift();
        historyStep--;
    }

    let stats = gcHistoryAssets();
    while (canvasHistory.length > 2 && stats.bytes > MAX_HISTORY_BYTES) {
        canvasHistory.shift();
        historyStep--;
        stats = gcHistoryAssets();
    }

    updateHistoryButtons();
    renderHistoryPanel();
    if (triggerAutosave && isBootstrapped) {
        scheduleAutosave();
    }
}

function requestHistoryStep(step) {
    if (isHistoryProcessing) {
        pendingHistoryStep = step;
        return;
    }
    loadHistoryState(step);
}

function loadHistoryState(step) {
    if (step < 0 || step >= canvasHistory.length) return;
    isHistoryProcessing = true;
    pendingHistoryStep = null;

    const entry = canvasHistory[step];
    const state = JSON.parse(entry.jsonStr);
    const loadedAssetIds = new Set();
    hydrateNode(state.json, loadedAssetIds);
    loadedAssetIds.forEach(retainAsset);

    const previousObjects = canvas.getObjects().slice();
    canvas.setWidth(state.width);
    canvas.setHeight(state.height);

    canvas.loadFromJSON(state.json, function () {
        canvas.backgroundColor = state.backgroundColor || state.json.background || 'transparent';
        const activeSet = new Set(canvas.getObjects());
        previousObjects.forEach(obj => {
            if (!activeSet.has(obj)) disposeFabricObjectResources(obj);
        });
        loadedAssetIds.forEach(releaseAsset);

        canvas.renderAll();
        updateLayersPanel();
        updateInfoBar();
        syncSelectQuickButtons();
        syncPropertiesPanel();
        syncSlidersFromActiveObject();
        isHistoryProcessing = false;
        updateHistoryButtons();
        gcHistoryAssets();
        renderHistoryPanel();
        scheduleAutosave();

        if (pendingHistoryStep !== null && pendingHistoryStep !== step) {
            const nextStep = pendingHistoryStep;
            pendingHistoryStep = null;
            loadHistoryState(nextStep);
        }
    });
}

function undo() {
    if (historyStep > 0) {
        jumpToHistoryStep(historyStep - 1);
        return true;
    }
    return false;
}

function redo() {
    if (historyStep < canvasHistory.length - 1) {
        jumpToHistoryStep(historyStep + 1);
        return true;
    }
    return false;
}

window.prophotoMemory = () => {
    const stats = gcHistoryAssets();
    renderHistoryPanel();
    return {
        steps: canvasHistory.length,
        currentStep: historyStep,
        maxSteps: MAX_HISTORY,
        uniqueAssets: stats.count,
        totalMB: Number((stats.bytes / (1024 * 1024)).toFixed(2)),
        budgetMB: Number((MAX_HISTORY_BYTES / (1024 * 1024)).toFixed(1)),
        isIOS
    };
};

// ==========================================
// 3B. AUTOGUARDADO EN INDEXEDDB (BLOBS NATIVOS)
// ==========================================
const IDB_NAME = 'ProPhotoEditorDB';
const IDB_VERSION = 1;
const IDB_STORE = 'autosave';
const IDB_KEY = 'current';
let idbPromise = null;
let autosaveTimer = null;

function openAutosaveDB() {
    if (idbPromise) return idbPromise;
    idbPromise = new Promise((resolve, reject) => {
        if (!window.indexedDB) return reject(new Error('IndexedDB no disponible'));
        const req = indexedDB.open(IDB_NAME, IDB_VERSION);
        req.onupgradeneeded = () => {
            const db = req.result;
            if (!db.objectStoreNames.contains(IDB_STORE)) {
                db.createObjectStore(IDB_STORE);
            }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error || new Error('Error abriendo IndexedDB'));
    });
    return idbPromise;
}

async function readAutosaveRecord() {
    try {
        const db = await openAutosaveDB();
        return await new Promise((resolve, reject) => {
            const tx = db.transaction(IDB_STORE, 'readonly');
            const req = tx.objectStore(IDB_STORE).get(IDB_KEY);
            req.onsuccess = () => resolve(req.result || null);
            req.onerror = () => reject(req.error);
        });
    } catch {
        return null;
    }
}

async function writeAutosaveRecord() {
    if (isHistoryProcessing || isMaskProcessing) return;
    const objects = canvas.getObjects().filter(o => o.name !== 'CropOverlay');
    if (objects.length === 0 && (!canvas.backgroundColor || canvas.backgroundColor === 'transparent')) {
        setAutosaveUI('Listo');
        return;
    }

    try {
        setAutosaveUI('Guardando…', 'is-saving');
        const snap = buildDehydratedSnapshot();
        const assetsBlobs = {};
        for (const id of snap.assetIds) {
            const entry = historyAssets.get(id);
            if (entry && entry.blob) assetsBlobs[id] = entry.blob;
        }

        const record = {
            format: 'prophoto-autosave',
            version: 1,
            updatedAt: Date.now(),
            projectName: currentProjectName,
            layerCount: (snap.json.objects || []).length,
            width: snap.width,
            height: snap.height,
            backgroundColor: snap.backgroundColor,
            json: snap.json,
            assets: assetsBlobs
        };

        const db = await openAutosaveDB();
        await new Promise((resolve, reject) => {
            const tx = db.transaction(IDB_STORE, 'readwrite');
            tx.objectStore(IDB_STORE).put(record, IDB_KEY);
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
        });
        setAutosaveUI('Guardado', 'is-saved');
    } catch (err) {
        console.warn('Autoguardado omitido:', err);
        setAutosaveUI('Sin autoguardado', 'is-error');
    }
}

async function clearAutosaveRecord() {
    try {
        const db = await openAutosaveDB();
        await new Promise((resolve, reject) => {
            const tx = db.transaction(IDB_STORE, 'readwrite');
            tx.objectStore(IDB_STORE).delete(IDB_KEY);
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
        });
    } catch {}
}

function scheduleAutosave() {
    clearTimeout(autosaveTimer);
    setAutosaveUI('Cambios…', 'is-saving');
    autosaveTimer = setTimeout(() => {
        writeAutosaveRecord();
    }, 1500);
}

// ==========================================
// 3C. PROYECTOS .PROPHOTO, NUEVO DOCUMENTO Y EXPORTACIÓN AVANZADA
// ==========================================
async function saveProPhotoProject() {
    closeAllDropdowns();
    try {
        showToast('Empaquetando proyecto .prophoto…', 'info', 0);
        const snap = buildDehydratedSnapshot();
        const serializedAssets = {};

        for (const id of snap.assetIds) {
            const entry = historyAssets.get(id);
            if (!entry || !entry.blob) continue;
            const b64 = await blobToBase64(entry.blob);
            serializedAssets[id] = {
                mime: entry.blob.type || 'image/png',
                data: b64
            };
        }

        const payload = {
            format: 'prophoto-project',
            version: 1,
            savedAt: new Date().toISOString(),
            projectName: currentProjectName,
            width: snap.width,
            height: snap.height,
            backgroundColor: snap.backgroundColor,
            json: snap.json,
            assets: serializedAssets
        };

        const blob = new Blob([JSON.stringify(payload)], { type: 'application/json' });
        const dlUrl = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.download = `${sanitizeFilename(currentProjectName)}.prophoto`;
        link.href = dlUrl;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(() => URL.revokeObjectURL(dlUrl), 10000);

        showToast(`Proyecto guardado (${formatBytes(blob.size)}).`, 'info');
    } catch (err) {
        console.error('Error guardando .prophoto:', err);
        showToast('No se pudo guardar el proyecto: ' + err.message, 'error', 4000);
    }
}

function loadProjectPayload(payload, toastMsg = 'Proyecto cargado.') {
    if (!payload || !payload.json || !payload.width || !payload.height) {
        return showToast('El archivo de proyecto no es válido o está dañado.', 'error', 3500);
    }

    isHistoryProcessing = true;
    closeAllTools();
    clearTimeout(autosaveTimer);

    const idRemap = new Map();
    const retainedIds = [];

    if (payload.assets && typeof payload.assets === 'object') {
        for (const [oldId, assetVal] of Object.entries(payload.assets)) {
            let blob = null;
            if (assetVal instanceof Blob) {
                blob = assetVal;
            } else if (assetVal && typeof assetVal === 'object' && typeof assetVal.data === 'string') {
                blob = base64ToBlob(assetVal.data, assetVal.mime || 'image/png');
            } else if (typeof assetVal === 'string' && assetVal.startsWith('data:')) {
                blob = dataUrlToBlob(assetVal);
            }
            if (blob) {
                const entry = registerAssetFromBlob(blob);
                idRemap.set(oldId, entry.id);
                retainAsset(entry.id);
                retainedIds.push(entry.id);
            }
        }
    }

    const clonedJson = JSON.parse(JSON.stringify(payload.json));
    const loadedAssetIds = new Set();
    hydrateNode(clonedJson, loadedAssetIds, '', idRemap);
    loadedAssetIds.forEach(id => {
        if (!retainedIds.includes(id)) {
            retainAsset(id);
            retainedIds.push(id);
        }
    });

    const previousObjects = canvas.getObjects().slice();
    canvas.discardActiveObject();
    canvas.setWidth(Math.max(16, Math.round(payload.width)));
    canvas.setHeight(Math.max(16, Math.round(payload.height)));

    canvas.loadFromJSON(clonedJson, function () {
        canvas.backgroundColor = payload.backgroundColor || clonedJson.background || 'transparent';
        const activeSet = new Set(canvas.getObjects());
        previousObjects.forEach(obj => {
            if (!activeSet.has(obj)) disposeFabricObjectResources(obj);
        });
        retainedIds.forEach(releaseAsset);

        setProjectName(payload.projectName || 'Proyecto importado');
        canvasHistory = [];
        historyStep = -1;
        isHistoryProcessing = false;
        isBootstrapped = true;

        resetToSelectTool();
        canvas.renderAll();
        fitCanvasToScreen();
        updateLayersPanel();
        updateInfoBar();
        syncSelectQuickButtons();
        syncPropertiesPanel();
        syncSlidersFromActiveObject();
        saveHistory(true);
        gcHistoryAssets();

        if (welcomeOverlay) welcomeOverlay.style.display = 'none';
        showToast(toastMsg, 'info');
    });
}

function openProPhotoFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
        try {
            const parsed = JSON.parse(String(reader.result || '{}'));
            if (parsed.format !== 'prophoto-project' && !parsed.json) {
                return showToast('Este archivo no tiene formato .prophoto válido.', 'error', 3500);
            }
            if (!parsed.projectName && file.name) {
                parsed.projectName = file.name.replace(/\.prophoto$/i, '');
            }
            loadProjectPayload(parsed, `Proyecto "${parsed.projectName || 'Sin título'}" abierto.`);
        } catch {
            showToast('No se pudo leer el archivo .prophoto (JSON inválido).', 'error', 3500);
        }
    };
    reader.readAsText(file);
}

// --- MODAL NUEVO DOCUMENTO ---
const modalNewDoc = document.getElementById('modal-new-doc');
const newDocNameInput = document.getElementById('new-doc-name');
const newDocWidthInput = document.getElementById('new-doc-width');
const newDocHeightInput = document.getElementById('new-doc-height');
const newDocBgType = document.getElementById('new-doc-bg-type');
const newDocBgColor = document.getElementById('new-doc-bg-color');
const newDocBgColorWrap = document.getElementById('new-doc-bg-color-wrap');
const docPresetBtns = document.querySelectorAll('.doc-preset-btn');

function openNewDocModal() {
    closeAllDropdowns();
    modalNewDoc.classList.add('open');
    newDocNameInput.focus();
    newDocNameInput.select();
}

function closeNewDocModal() {
    modalNewDoc.classList.remove('open');
}

docPresetBtns.forEach(btn => {
    btn.addEventListener('click', () => {
        docPresetBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        newDocWidthInput.value = btn.dataset.w;
        newDocHeightInput.value = btn.dataset.h;
        if (!newDocNameInput.value.trim() || newDocNameInput.value === 'Sin título' || Array.from(docPresetBtns).some(b => b.dataset.name === newDocNameInput.value)) {
            newDocNameInput.value = btn.dataset.name;
        }
    });
});

[newDocWidthInput, newDocHeightInput].forEach(inp => {
    inp.addEventListener('input', () => docPresetBtns.forEach(b => b.classList.remove('active')));
});

document.getElementById('btn-swap-doc-dims').addEventListener('click', () => {
    const tmp = newDocWidthInput.value;
    newDocWidthInput.value = newDocHeightInput.value;
    newDocHeightInput.value = tmp;
    docPresetBtns.forEach(b => b.classList.remove('active'));
});

newDocBgType.addEventListener('change', () => {
    newDocBgColorWrap.style.display = newDocBgType.value === 'custom' ? 'flex' : 'none';
});

function createNewDocument() {
    const w = Math.min(8192, Math.max(16, parseInt(newDocWidthInput.value, 10) || 1080));
    const h = Math.min(8192, Math.max(16, parseInt(newDocHeightInput.value, 10) || 1080));
    if (isIOS && (w > MAX_IOS_CANVAS_DIM || h > MAX_IOS_CANVAS_DIM)) {
        return showToast(`En Safari iOS el tamaño máximo seguro es ${MAX_IOS_CANVAS_DIM} × ${MAX_IOS_CANVAS_DIM} px.`, 'error', 4000);
    }

    let bg = 'transparent';
    if (newDocBgType.value === 'white') bg = '#ffffff';
    else if (newDocBgType.value === 'black') bg = '#000000';
    else if (newDocBgType.value === 'custom') bg = newDocBgColor.value;

    closeNewDocModal();
    if (welcomeOverlay) welcomeOverlay.style.display = 'none';

    isHistoryProcessing = true;
    closeAllTools();
    const previousObjects = canvas.getObjects().slice();
    canvas.clear();
    previousObjects.forEach(disposeFabricObjectResources);

    canvas.setWidth(w);
    canvas.setHeight(h);
    canvas.backgroundColor = bg;
    setProjectName(newDocNameInput.value || 'Sin título');

    canvasHistory = [];
    historyStep = -1;
    isHistoryProcessing = false;
    isBootstrapped = true;

    resetToSelectTool();
    canvas.renderAll();
    fitCanvasToScreen();
    updateLayersPanel();
    updateInfoBar();
    syncSelectQuickButtons();
    syncPropertiesPanel();
    saveHistory(true);
    gcHistoryAssets();
    showToast(`Nuevo documento ${w} × ${h} px creado.`, 'info');
}

document.getElementById('btnNewDoc').addEventListener('click', openNewDocModal);
document.getElementById('btn-close-new-doc').addEventListener('click', closeNewDocModal);
document.getElementById('btn-cancel-new-doc').addEventListener('click', closeNewDocModal);
document.getElementById('btn-create-new-doc').addEventListener('click', createNewDocument);
modalNewDoc.addEventListener('click', (e) => { if (e.target === modalNewDoc) closeNewDocModal(); });

document.getElementById('btnSaveProject').addEventListener('click', saveProPhotoProject);
document.getElementById('btnOpenProject').addEventListener('click', () => {
    closeAllDropdowns();
    document.getElementById('projectFileInput').click();
});
document.getElementById('projectFileInput').addEventListener('change', function (e) {
    if (e.target.files[0]) {
        openProPhotoFile(e.target.files[0]);
        this.value = '';
    }
});

// --- MODAL EXPORTAR AVANZADO (PNG / JPG / WEBP + CALIDAD + PESO REAL) ---
const modalExport = document.getElementById('modal-export');
const exportPreviewImg = document.getElementById('export-preview-img');
const exportOutDims = document.getElementById('export-out-dims');
const exportEstSize = document.getElementById('export-est-size');
const exportFilename = document.getElementById('export-filename');
const exportFormat = document.getElementById('export-format');
const exportScale = document.getElementById('export-scale');
const exportQualityRow = document.getElementById('export-quality-row');
const exportQuality = document.getElementById('export-quality');
const exportQualityVal = document.getElementById('export-quality-val');
const exportJpgBgRow = document.getElementById('export-jpg-bg-row');
const exportJpgBg = document.getElementById('export-jpg-bg');
const exportIosWarn = document.getElementById('export-ios-warn');

let exportPreviewTimer = null;
let exportPreviewToken = 0;
let lastExportBlob = null;
let lastExportPreviewUrl = null;
let lastExportExt = 'png';

// Detectar soporte de codificación WebP en el navegador actual
(function checkWebPSupport() {
    const testC = document.createElement('canvas');
    testC.width = 2;
    testC.height = 2;
    const supported = testC.toDataURL('image/webp').startsWith('data:image/webp');
    releaseCanvas(testC);
    if (!supported) {
        const opt = exportFormat.querySelector('option[value="image/webp"]');
        if (opt) {
            opt.disabled = true;
            opt.textContent = 'WebP (No soportado en este navegador)';
        }
    }
})();

function cleanupExportPreviewUrl() {
    if (lastExportPreviewUrl) {
        URL.revokeObjectURL(lastExportPreviewUrl);
        lastExportPreviewUrl = null;
    }
}

function getSafeExportScale() {
    let scale = parseFloat(exportScale.value) || 1;
    let clamped = false;
    if (isIOS && (canvas.width * scale > MAX_IOS_CANVAS_DIM || canvas.height * scale > MAX_IOS_CANVAS_DIM)) {
        scale = Math.min(scale, MAX_IOS_CANVAS_DIM / Math.max(canvas.width, canvas.height));
        scale = Math.max(0.25, Number(scale.toFixed(2)));
        clamped = true;
    }
    return { scale, clamped };
}

function updateExportModalControlsUI() {
    const mime = exportFormat.value;
    exportQualityRow.style.display = (mime === 'image/png') ? 'none' : 'flex';
    exportJpgBgRow.style.display = (mime === 'image/jpeg') ? 'flex' : 'none';
    exportQualityVal.textContent = `${exportQuality.value}%`;
}

function renderExportBlob(mime, quality, scale, jpgBgColor) {
    return new Promise((resolve) => {
        const originalVpt = canvas.viewportTransform.slice();
        const originalBg = canvas.backgroundColor;
        const activeObj = canvas.getActiveObject();

        canvas.discardActiveObject();
        canvas.setViewportTransform([1, 0, 0, 1, 0, 0]);

        const runCapture = () => {
            let outCanvas = null;
            try {
                outCanvas = canvas.toCanvasElement(scale);
            } catch {
                outCanvas = null;
            }

            const restore = () => {
                canvas.backgroundColor = originalBg;
                canvas.setViewportTransform(originalVpt);
                if (activeObj) canvas.setActiveObject(activeObj);
                canvas.renderAll();
            };

            if (!outCanvas) {
                restore();
                return resolve({ blob: null, width: 0, height: 0 });
            }

            const w = outCanvas.width;
            const h = outCanvas.height;
            const finish = (blob) => {
                releaseCanvas(outCanvas);
                restore();
                resolve({ blob, width: w, height: h });
            };

            if (typeof outCanvas.toBlob === 'function') {
                try {
                    outCanvas.toBlob(finish, mime, mime === 'image/png' ? undefined : quality);
                } catch {
                    finish(null);
                }
            } else {
                try {
                    finish(dataUrlToBlob(outCanvas.toDataURL(mime, quality)));
                } catch {
                    finish(null);
                }
            }
        };

        if (mime === 'image/jpeg' && (!originalBg || originalBg === 'transparent')) {
            canvas.backgroundColor = jpgBgColor || '#ffffff';
            canvas.renderAll();
        }
        runCapture();
    });
}

function scheduleExportEstimate() {
    updateExportModalControlsUI();
    const { scale, clamped } = getSafeExportScale();
    const estW = Math.round(canvas.width * scale);
    const estH = Math.round(canvas.height * scale);
    exportOutDims.textContent = `${estW} × ${estH} px`;
    exportEstSize.textContent = 'Calculando…';

    if (clamped) {
        exportIosWarn.textContent = `Escala ajustada a ${scale}× para no superar el límite seguro de ${MAX_IOS_CANVAS_DIM} px en Safari iOS.`;
        exportIosWarn.classList.add('visible');
    } else {
        exportIosWarn.classList.remove('visible');
    }

    lastExportBlob = null;
    clearTimeout(exportPreviewTimer);
    const token = ++exportPreviewToken;

    exportPreviewTimer = setTimeout(async () => {
        const mime = exportFormat.value;
        const quality = parseInt(exportQuality.value, 10) / 100;
        const jpgBg = exportJpgBg.value;
        const { blob, width, height } = await renderExportBlob(mime, quality, scale, jpgBg);
        if (token !== exportPreviewToken || !modalExport.classList.contains('open')) return;

        if (!blob) {
            exportEstSize.textContent = 'Error / Memoria';
            return;
        }

        lastExportBlob = blob;
        lastExportExt = mime === 'image/jpeg' ? 'jpg' : (mime === 'image/webp' ? 'webp' : 'png');
        exportOutDims.textContent = `${width} × ${height} px`;
        exportEstSize.textContent = formatBytes(blob.size);

        cleanupExportPreviewUrl();
        lastExportPreviewUrl = URL.createObjectURL(blob);
        exportPreviewImg.src = lastExportPreviewUrl;
    }, 180);
}

function openExportModal() {
    closeAllDropdowns();
    exportFilename.value = currentProjectName;
    modalExport.classList.add('open');
    scheduleExportEstimate();
}

function closeExportModal() {
    clearTimeout(exportPreviewTimer);
    exportPreviewToken++;
    modalExport.classList.remove('open');
    lastExportBlob = null;
    exportPreviewImg.removeAttribute('src');
    cleanupExportPreviewUrl();
}

[exportFormat, exportScale, exportQuality, exportJpgBg].forEach(el => {
    el.addEventListener('input', scheduleExportEstimate);
    el.addEventListener('change', scheduleExportEstimate);
});

document.getElementById('btnOpenExportModal').addEventListener('click', openExportModal);
document.getElementById('btn-close-export').addEventListener('click', closeExportModal);
document.getElementById('btn-cancel-export').addEventListener('click', closeExportModal);
modalExport.addEventListener('click', (e) => { if (e.target === modalExport) closeExportModal(); });

document.getElementById('btn-confirm-export').addEventListener('click', async () => {
    const mime = exportFormat.value;
    const ext = mime === 'image/jpeg' ? 'jpg' : (mime === 'image/webp' ? 'webp' : 'png');
    let blob = lastExportBlob;

    if (!blob || lastExportExt !== ext) {
        const { scale } = getSafeExportScale();
        const quality = parseInt(exportQuality.value, 10) / 100;
        const res = await renderExportBlob(mime, quality, scale, exportJpgBg.value);
        blob = res.blob;
    }

    if (!blob) return showToast('No se pudo exportar la imagen (memoria insuficiente).', 'error');

    const dlUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.download = `${sanitizeFilename(exportFilename.value || currentProjectName)}.${ext}`;
    link.href = dlUrl;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(dlUrl), 10000);

    closeExportModal();
    showToast(`Exportado ${ext.toUpperCase()} (${formatBytes(blob.size)}).`, 'info');
});

// ==========================================
// 4. GESTOR DE CAPAS PRO
// ==========================================
const layersList = document.getElementById('layers-list');
const layersCountBadge = document.getElementById('layers-count-badge');
const layerBlendSelect = document.getElementById('layer-blend-mode');
const layerOpacitySlider = document.getElementById('layer-opacity');
const layerOpacityVal = document.getElementById('layer-opacity-val');

const btnRenameLayer = document.getElementById('btnRenameLayer');
const btnDuplicateLayer = document.getElementById('btnDuplicateLayer');
const btnMergeLayerDown = document.getElementById('btnMergeLayerDown');
const btnDeleteLayer = document.getElementById('btnDeleteLayer');

function setLayerLocked(obj, locked) {
    if (!obj) return;
    obj.set({
        locked: !!locked,
        selectable: !locked,
        evented: !locked,
        hasControls: !locked,
        lockMovementX: !!locked,
        lockMovementY: !!locked,
        lockScalingX: !!locked,
        lockScalingY: !!locked,
        lockRotation: !!locked
    });
    if (locked && canvas.getActiveObject() === obj) obj.setCoords();
    canvas.renderAll();
    updateLayersPanel();
    syncSelectQuickButtons();
    syncPropertiesPanel();
    saveHistory();
}

function renderLayerThumbnail(obj, thumbCanvas) {
    const ctx = thumbCanvas.getContext('2d');
    const size = thumbCanvas.width;
    ctx.clearRect(0, 0, size, size);
    let el = null;
    try {
        const sw = Math.max(obj.getScaledWidth(), 1);
        const sh = Math.max(obj.getScaledHeight(), 1);
        const mult = Math.min(1, size / Math.max(sw, sh));
        const prevOpacity = obj.opacity;
        const prevVisible = obj.visible;
        obj.opacity = 1;
        obj.visible = true;
        el = obj.toCanvasElement({ multiplier: mult });
        obj.opacity = prevOpacity;
        obj.visible = prevVisible;

        if (!el || !el.width || !el.height) return false;
        const pad = 4;
        const avail = size - pad * 2;
        const scale = Math.min(avail / el.width, avail / el.height);
        const dw = el.width * scale;
        const dh = el.height * scale;
        ctx.drawImage(el, (size - dw) / 2, (size - dh) / 2, dw, dh);
        return true;
    } catch {
        return false;
    } finally {
        releaseCanvas(el);
    }
}

function syncLayerHeaderControls() {
    const activeObj = canvas.getActiveObject();
    const valid = isEditableSingleLayer(activeObj);
    const objects = canvas.getObjects().filter(o => o.name !== 'CropOverlay');
    const activeIdx = valid ? objects.indexOf(activeObj) : -1;
    const isLocked = valid && !!activeObj.locked;

    layerBlendSelect.disabled = !valid || isLocked;
    layerOpacitySlider.disabled = !valid || isLocked;

    if (valid) {
        layerBlendSelect.value = activeObj.globalCompositeOperation || 'source-over';
        const opPct = Math.round((activeObj.opacity ?? 1) * 100);
        layerOpacitySlider.value = opPct;
        layerOpacityVal.textContent = `${opPct}%`;
    } else {
        layerBlendSelect.value = 'source-over';
        layerOpacitySlider.value = 100;
        layerOpacityVal.textContent = '100%';
    }

    btnRenameLayer.disabled = !valid;
    btnDuplicateLayer.disabled = !valid;
    btnMergeLayerDown.disabled = !valid || isLocked || activeIdx <= 0 || !!(objects[activeIdx - 1] && objects[activeIdx - 1].locked);
    btnDeleteLayer.disabled = !valid || isLocked;
}

layerBlendSelect.addEventListener('change', () => {
    const obj = canvas.getActiveObject();
    if (!isEditableSingleLayer(obj) || !guardUnlocked(obj)) return;
    obj.set('globalCompositeOperation', layerBlendSelect.value);
    canvas.renderAll();
    updateLayersPanel();
    saveHistory();
});

layerOpacitySlider.addEventListener('input', () => {
    const obj = canvas.getActiveObject();
    if (!isEditableSingleLayer(obj) || obj.locked) return;
    const val = parseInt(layerOpacitySlider.value, 10);
    layerOpacityVal.textContent = `${val}%`;
    obj.set('opacity', val / 100);
    const filterOpacityEl = document.getElementById('filter-opacity');
    const filterOpacityValEl = document.getElementById('filter-opacity-val');
    if (filterOpacityEl && obj.type === 'image') {
        filterOpacityEl.value = (val / 100).toFixed(2);
        if (filterOpacityValEl) filterOpacityValEl.textContent = `${val}%`;
    }
    canvas.renderAll();
});

layerOpacitySlider.addEventListener('change', () => {
    const obj = canvas.getActiveObject();
    if (!isEditableSingleLayer(obj) || obj.locked) return;
    updateLayersPanel();
    saveHistory();
});

function startRenameLayer(obj, nameSpan) {
    const currentName = nameSpan.textContent;
    const input = document.createElement('input');
    input.type = 'text';
    input.value = currentName;
    input.className = 'layer-rename-input';

    let finished = false;
    const commit = () => {
        if (finished) return;
        finished = true;
        const newName = input.value.trim();
        if (newName && newName !== currentName) {
            obj.set('name', newName);
            saveHistory();
        }
        updateLayersPanel();
    };
    const cancel = () => {
        if (finished) return;
        finished = true;
        updateLayersPanel();
    };

    input.addEventListener('click', (e) => e.stopPropagation());
    input.addEventListener('dblclick', (e) => e.stopPropagation());
    input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); commit(); }
        else if (e.key === 'Escape') { e.preventDefault(); cancel(); }
    });
    input.addEventListener('blur', commit);

    nameSpan.replaceWith(input);
    input.focus();
    input.select();
}

function duplicateActiveLayer() {
    const activeObj = canvas.getActiveObject();
    if (!isEditableSingleLayer(activeObj)) return;

    activeObj.clone((cloned) => {
        const baseName = activeObj.name || activeObj.type;
        cloned.set({
            left: activeObj.left + 20,
            top: activeObj.top + 20,
            name: baseName.includes('(copia)') ? baseName : `${baseName} (copia)`,
            locked: false,
            selectable: true,
            evented: true,
            hasControls: true,
            lockMovementX: false,
            lockMovementY: false,
            lockScalingX: false,
            lockScalingY: false,
            lockRotation: false
        });

        const zIndex = canvas.getObjects().indexOf(activeObj);
        canvas.insertAt(cloned, zIndex + 1, false);
        canvas.setActiveObject(cloned);
        canvas.renderAll();
    }, ['name', 'globalCompositeOperation']);
}

btnRenameLayer.addEventListener('click', () => {
    const activeObj = canvas.getActiveObject();
    if (!isEditableSingleLayer(activeObj)) return;
    const activeLi = layersList.querySelector('.layer-item.active');
    const nameSpan = activeLi && activeLi.querySelector('.layer-name');
    if (nameSpan) startRenameLayer(activeObj, nameSpan);
});

btnDuplicateLayer.addEventListener('click', duplicateActiveLayer);
btnMergeLayerDown.addEventListener('click', () => {
    const activeObj = canvas.getActiveObject();
    if (isEditableSingleLayer(activeObj)) mergeLayerDown(activeObj);
});
btnDeleteLayer.addEventListener('click', () => {
    const activeObj = canvas.getActiveObject();
    if (!isEditableSingleLayer(activeObj) || !guardUnlocked(activeObj)) return;
    canvas.remove(activeObj);
    canvas.discardActiveObject();
    canvas.renderAll();
});

// Drag & Drop de capas con Pointer Events
function attachLayerDragReorder(handle, li) {
    handle.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        handle.setPointerCapture(e.pointerId);

        const startY = e.clientY;
        let moved = false;
        let dropTargetLi = null;
        let dropPosition = null;

        li.classList.add('is-dragging');

        const clearIndicators = () => {
            layersList.querySelectorAll('.layer-item').forEach(el => {
                el.classList.remove('drag-over-top', 'drag-over-bottom');
            });
        };

        const onMove = (ev) => {
            if (Math.abs(ev.clientY - startY) > 4) moved = true;
            if (!moved) return;

            clearIndicators();
            dropTargetLi = null;
            dropPosition = null;

            const items = Array.from(layersList.querySelectorAll('.layer-item'));
            for (const item of items) {
                if (item === li) continue;
                const rect = item.getBoundingClientRect();
                if (ev.clientY >= rect.top && ev.clientY <= rect.bottom) {
                    dropTargetLi = item;
                    dropPosition = ev.clientY < (rect.top + rect.height / 2) ? 'top' : 'bottom';
                    item.classList.add(dropPosition === 'top' ? 'drag-over-top' : 'drag-over-bottom');
                    break;
                }
            }
        };

        const onEnd = () => {
            handle.removeEventListener('pointermove', onMove);
            handle.removeEventListener('pointerup', onEnd);
            handle.removeEventListener('pointercancel', onEnd);
            li.classList.remove('is-dragging');
            clearIndicators();

            if (!moved || !dropTargetLi || !dropPosition) return;

            const items = Array.from(layersList.querySelectorAll('.layer-item')).filter(el => el !== li);
            const targetIdx = items.indexOf(dropTargetLi);
            if (targetIdx === -1) return;

            const insertIdx = dropPosition === 'top' ? targetIdx : targetIdx + 1;
            items.splice(insertIdx, 0, li);

            const bottomToTop = items.slice().reverse().map(el => el._fabricObj).filter(Boolean);
            bottomToTop.forEach((obj, idx) => canvas.moveTo(obj, idx));
            if (cropRect) cropRect.bringToFront();

            canvas.renderAll();
            updateLayersPanel();
            saveHistory();
        };

        handle.addEventListener('pointermove', onMove);
        handle.addEventListener('pointerup', onEnd);
        handle.addEventListener('pointercancel', onEnd);
    });
}

function updateLayersPanel() {
    layersList.querySelectorAll('canvas.layer-thumb').forEach(releaseCanvas);
    layersList.innerHTML = '';

    const objects = canvas.getObjects().filter(o => o.name !== 'CropOverlay');
    const activeObject = canvas.getActiveObject();

    if (layersCountBadge) layersCountBadge.textContent = objects.length;
    syncLayerHeaderControls();

    if (objects.length === 0) {
        layersList.innerHTML = '<li class="layer-empty">Sin capas en el lienzo</li>';
        return;
    }

    for (let i = objects.length - 1; i >= 0; i--) {
        const obj = objects[i];
        const li = document.createElement('li');
        li.className = 'layer-item';
        li._fabricObj = obj;
        if (obj === activeObject) li.classList.add('active');
        if (!obj.visible) li.classList.add('is-hidden');

        li.addEventListener('click', (e) => {
            if (!e.target.closest('button') && !e.target.closest('.layer-drag-handle') && e.target.tagName !== 'INPUT') {
                canvas.setActiveObject(obj);
                canvas.renderAll();
                updateLayersPanel();
                syncSelectQuickButtons();
                syncPropertiesPanel();
            }
        });

        const dragHandle = document.createElement('span');
        dragHandle.className = 'layer-drag-handle';
        dragHandle.title = 'Arrastrar para reordenar';
        dragHandle.innerHTML = ICONS.grip;
        attachLayerDragReorder(dragHandle, li);

        const thumbWrap = document.createElement('div');
        thumbWrap.className = 'layer-thumb-wrap';
        const thumbCanvas = document.createElement('canvas');
        thumbCanvas.className = 'layer-thumb';
        thumbCanvas.width = 64;
        thumbCanvas.height = 64;
        if (renderLayerThumbnail(obj, thumbCanvas)) {
            thumbWrap.appendChild(thumbCanvas);
        } else {
            releaseCanvas(thumbCanvas);
            thumbWrap.innerHTML = obj.type === 'image' ? ICONS.image : (obj.type === 'i-text' ? ICONS.text : ICONS.shape);
        }

        const metaDiv = document.createElement('div');
        metaDiv.className = 'layer-meta';

        const nameSpan = document.createElement('span');
        nameSpan.className = 'layer-name';
        nameSpan.title = 'Doble clic para renombrar';
        nameSpan.textContent = obj.name || `${obj.type.charAt(0).toUpperCase() + obj.type.slice(1)} ${i + 1}`;
        nameSpan.addEventListener('dblclick', (e) => {
            e.stopPropagation();
            startRenameLayer(obj, nameSpan);
        });

        const subMeta = document.createElement('span');
        subMeta.className = 'layer-submeta';
        const blendName = BLEND_MODE_LABELS[obj.globalCompositeOperation || 'source-over'] || 'Normal';
        const opPct = Math.round((obj.opacity ?? 1) * 100);
        subMeta.textContent = `${blendName} · ${opPct}%${obj.locked ? ' · Bloq.' : ''}`;

        metaDiv.append(nameSpan, subMeta);

        const actionsDiv = document.createElement('div');
        actionsDiv.className = 'layer-actions';

        const btnLock = document.createElement('button');
        btnLock.className = obj.locked ? 'is-locked' : '';
        btnLock.innerHTML = obj.locked ? ICONS.lock : ICONS.unlock;
        btnLock.title = obj.locked ? 'Desbloquear capa' : 'Bloquear capa';
        btnLock.onclick = (e) => {
            e.stopPropagation();
            setLayerLocked(obj, !obj.locked);
        };

        const btnVisibility = document.createElement('button');
        btnVisibility.innerHTML = obj.visible ? ICONS.eye : ICONS.eyeOff;
        btnVisibility.title = obj.visible ? 'Ocultar capa' : 'Mostrar capa';
        btnVisibility.onclick = (e) => {
            e.stopPropagation();
            obj.set('visible', !obj.visible);
            canvas.renderAll();
            updateLayersPanel();
            saveHistory();
        };

        actionsDiv.append(btnLock, btnVisibility);
        li.append(dragHandle, thumbWrap, metaDiv, actionsDiv);
        layersList.appendChild(li);
    }
}

function mergeLayerDown(topObj) {
    const objects = canvas.getObjects().filter(o => o.name !== 'CropOverlay');
    const topIdx = objects.indexOf(topObj);
    if (topIdx <= 0) return;

    const bottomObj = objects[topIdx - 1];
    if (topObj.locked || bottomObj.locked) {
        return showToast('Desbloquea ambas capas antes de fusionarlas.', 'error');
    }
    if (!topObj.visible && !bottomObj.visible) {
        return showToast('Ambas capas están ocultas; muestra al menos una para fusionar.', 'error');
    }

    const topBound = topObj.getBoundingRect(true, true);
    const bottomBound = bottomObj.getBoundingRect(true, true);

    const minX = Math.min(topBound.left, bottomBound.left);
    const minY = Math.min(topBound.top, bottomBound.top);
    const maxX = Math.max(topBound.left + topBound.width, bottomBound.left + bottomBound.width);
    const maxY = Math.max(topBound.top + topBound.height, bottomBound.top + bottomBound.height);
    const finalWidth = Math.max(1, maxX - minX);
    const finalHeight = Math.max(1, maxY - minY);

    const canUse2x = !isIOS || (finalWidth * 2 <= MAX_IOS_CANVAS_DIM && finalHeight * 2 <= MAX_IOS_CANVAS_DIM);
    const mult = canUse2x ? 2 : 1;

    const visibilityMap = new Map();
    canvas.getObjects().forEach(obj => {
        visibilityMap.set(obj, obj.visible);
        obj.visible = (obj === topObj || obj === bottomObj) && visibilityMap.get(obj);
    });

    const originalVpt = canvas.viewportTransform.slice();
    const originalBg = canvas.backgroundColor;
    canvas.backgroundColor = 'transparent';
    canvas.setViewportTransform([1, 0, 0, 1, 0, 0]);

    let mergedCanvas = null;
    try {
        mergedCanvas = canvas.toCanvasElement(mult, {
            left: minX,
            top: minY,
            width: finalWidth,
            height: finalHeight
        });
    } finally {
        canvas.backgroundColor = originalBg;
        canvas.setViewportTransform(originalVpt);
        canvas.getObjects().forEach(obj => obj.visible = visibilityMap.get(obj));
    }

    if (!mergedCanvas) return showToast('No se pudieron fusionar las capas.', 'error');

    isHistoryProcessing = true;
    canvasToFabricImage(
        mergedCanvas,
        {
            left: minX + (finalWidth / 2),
            top: minY + (finalHeight / 2),
            originX: 'center',
            originY: 'center',
            scaleX: 1 / mult,
            scaleY: 1 / mult,
            name: 'Capa Fusionada'
        },
        (mergedImg) => {
            const realInsertIdx = canvas.getObjects().indexOf(bottomObj);
            canvas.remove(topObj);
            canvas.remove(bottomObj);
            canvas.insertAt(mergedImg, Math.max(0, realInsertIdx), false);
            canvas.setActiveObject(mergedImg);

            isHistoryProcessing = false;
            saveHistory();
            updateLayersPanel();
            updateInfoBar();
            syncPropertiesPanel();
            canvas.renderAll();
        },
        () => {
            isHistoryProcessing = false;
            showToast('No se pudieron fusionar las capas (memoria insuficiente).', 'error');
        }
    );
}

// ==========================================
// 4B. PESTAÑA DE PROPIEDADES NUMÉRICAS Y ALINEACIÓN
// ==========================================
const propsEmpty = document.getElementById('props-empty');
const propsContent = document.getElementById('props-content');
const propsLockBanner = document.getElementById('props-lock-banner');
const propsLayerMeta = document.getElementById('props-layer-meta');
const propX = document.getElementById('prop-x');
const propY = document.getElementById('prop-y');
const propW = document.getElementById('prop-w');
const propH = document.getElementById('prop-h');
const btnPropLockRatio = document.getElementById('btn-prop-lock-ratio');
const propAngle = document.getElementById('prop-angle');
const propAngleSlider = document.getElementById('prop-angle-slider');
const propAlignBtns = document.querySelectorAll('.prop-align-btn');
const btnPropFitCanvas = document.getElementById('btn-prop-fit-canvas');
const btnPropResetTransform = document.getElementById('btn-prop-reset-transform');

function syncPropertiesPanel() {
    const obj = canvas.getActiveObject();
    const valid = isEditableSingleLayer(obj);

    propsEmpty.style.display = valid ? 'none' : 'block';
    propsContent.style.display = valid ? 'flex' : 'none';
    if (!valid) return;

    const locked = !!obj.locked;
    propsLockBanner.classList.toggle('visible', locked);
    propsLayerMeta.textContent = obj.type === 'image' ? 'Imagen' : (obj.type === 'i-text' ? 'Texto' : 'Vector');

    const br = obj.getBoundingRect(true, true);
    const angle = Math.round(((obj.angle || 0) + 180) % 360 - 180);

    if (document.activeElement !== propX) propX.value = Math.round(br.left);
    if (document.activeElement !== propY) propY.value = Math.round(br.top);
    if (document.activeElement !== propW) propW.value = Math.round(obj.getScaledWidth());
    if (document.activeElement !== propH) propH.value = Math.round(obj.getScaledHeight());
    if (document.activeElement !== propAngle) propAngle.value = Math.round(obj.angle || 0);
    if (document.activeElement !== propAngleSlider) propAngleSlider.value = Math.max(-180, Math.min(180, angle));

    [propX, propY, propW, propH, propAngle, propAngleSlider, btnPropFitCanvas, btnPropResetTransform].forEach(el => {
        el.disabled = locked;
    });
    propAlignBtns.forEach(btn => btn.disabled = locked);
}

document.getElementById('btn-props-unlock').addEventListener('click', () => {
    const obj = canvas.getActiveObject();
    if (isEditableSingleLayer(obj)) setLayerLocked(obj, false);
});

btnPropLockRatio.addEventListener('click', () => btnPropLockRatio.classList.toggle('active'));

function applyNumericPosition(axis, val, save = false) {
    const obj = canvas.getActiveObject();
    if (!isEditableSingleLayer(obj) || obj.locked || Number.isNaN(val)) return;
    const br = obj.getBoundingRect(true, true);
    if (axis === 'x') obj.set('left', obj.left + (val - br.left));
    else obj.set('top', obj.top + (val - br.top));
    obj.setCoords();
    canvas.renderAll();
    updateInfoBar();
    if (save) saveHistory();
}

propX.addEventListener('input', () => applyNumericPosition('x', parseFloat(propX.value), false));
propX.addEventListener('change', () => applyNumericPosition('x', parseFloat(propX.value), true));
propY.addEventListener('input', () => applyNumericPosition('y', parseFloat(propY.value), false));
propY.addEventListener('change', () => applyNumericPosition('y', parseFloat(propY.value), true));

function applyNumericSize(dim, val, save = false) {
    const obj = canvas.getActiveObject();
    if (!isEditableSingleLayer(obj) || obj.locked || Number.isNaN(val) || val < 1) return;

    const lockRatio = btnPropLockRatio.classList.contains('active');
    const baseW = Math.max(obj.width || 1, 1);
    const baseH = Math.max(obj.height || 1, 1);

    if (dim === 'w') {
        const prevScaleX = obj.scaleX || 1;
        const newScaleX = Math.max(0.01, val / baseW);
        if (lockRatio) {
            const factor = newScaleX / prevScaleX;
            obj.set({ scaleX: newScaleX, scaleY: Math.max(0.01, (obj.scaleY || 1) * factor) });
            propH.value = Math.round(obj.getScaledHeight());
        } else {
            obj.set('scaleX', newScaleX);
        }
    } else {
        const prevScaleY = obj.scaleY || 1;
        const newScaleY = Math.max(0.01, val / baseH);
        if (lockRatio) {
            const factor = newScaleY / prevScaleY;
            obj.set({ scaleY: newScaleY, scaleX: Math.max(0.01, (obj.scaleX || 1) * factor) });
            propW.value = Math.round(obj.getScaledWidth());
        } else {
            obj.set('scaleY', newScaleY);
        }
    }

    obj.setCoords();
    canvas.renderAll();
    updateInfoBar();
    if (save) {
        updateLayersPanel();
        saveHistory();
    }
}

propW.addEventListener('input', () => applyNumericSize('w', parseFloat(propW.value), false));
propW.addEventListener('change', () => applyNumericSize('w', parseFloat(propW.value), true));
propH.addEventListener('input', () => applyNumericSize('h', parseFloat(propH.value), false));
propH.addEventListener('change', () => applyNumericSize('h', parseFloat(propH.value), true));

function applyNumericAngle(deg, save = false) {
    const obj = canvas.getActiveObject();
    if (!isEditableSingleLayer(obj) || obj.locked || Number.isNaN(deg)) return;
    obj.rotate(deg);
    obj.setCoords();
    propAngle.value = Math.round(deg);
    propAngleSlider.value = Math.max(-180, Math.min(180, Math.round(deg)));
    canvas.renderAll();
    if (save) {
        syncPropertiesPanel();
        saveHistory();
    }
}

propAngleSlider.addEventListener('input', () => applyNumericAngle(parseFloat(propAngleSlider.value), false));
propAngleSlider.addEventListener('change', () => applyNumericAngle(parseFloat(propAngleSlider.value), true));
propAngle.addEventListener('input', () => applyNumericAngle(parseFloat(propAngle.value), false));
propAngle.addEventListener('change', () => applyNumericAngle(parseFloat(propAngle.value), true));

propAlignBtns.forEach(btn => {
    btn.addEventListener('click', () => {
        const obj = canvas.getActiveObject();
        if (!isEditableSingleLayer(obj) || !guardUnlocked(obj)) return;
        const br = obj.getBoundingRect(true, true);
        const mode = btn.dataset.align;

        if (mode === 'left') obj.set('left', obj.left - br.left);
        else if (mode === 'center-h') obj.set('left', obj.left + (canvas.width - br.width) / 2 - br.left);
        else if (mode === 'right') obj.set('left', obj.left + (canvas.width - br.width) - br.left);
        else if (mode === 'top') obj.set('top', obj.top - br.top);
        else if (mode === 'center-v') obj.set('top', obj.top + (canvas.height - br.height) / 2 - br.top);
        else if (mode === 'bottom') obj.set('top', obj.top + (canvas.height - br.height) - br.top);

        obj.setCoords();
        canvas.renderAll();
        syncPropertiesPanel();
        saveHistory();
    });
});

btnPropFitCanvas.addEventListener('click', () => {
    const obj = canvas.getActiveObject();
    if (!isEditableSingleLayer(obj) || !guardUnlocked(obj)) return;
    const scale = Math.min(canvas.width / Math.max(obj.width, 1), canvas.height / Math.max(obj.height, 1));
    obj.set({ scaleX: scale, scaleY: scale, angle: 0 });
    obj.setCoords();
    const br = obj.getBoundingRect(true, true);
    obj.set({
        left: obj.left + (canvas.width - br.width) / 2 - br.left,
        top: obj.top + (canvas.height - br.height) / 2 - br.top
    });
    obj.setCoords();
    canvas.renderAll();
    updateInfoBar();
    updateLayersPanel();
    syncPropertiesPanel();
    saveHistory();
});

btnPropResetTransform.addEventListener('click', () => {
    const obj = canvas.getActiveObject();
    if (!isEditableSingleLayer(obj) || !guardUnlocked(obj)) return;
    obj.set({ scaleX: 1, scaleY: 1, angle: 0, flipX: false, flipY: false });
    obj.setCoords();
    canvas.renderAll();
    updateInfoBar();
    updateLayersPanel();
    syncPropertiesPanel();
    saveHistory();
});

// ==========================================
// 5. IMPORTAR, EXPORTAR RÁPIDO Y EVENTOS GLOBALES
// ==========================================
function addImageToCanvas(file) {
    if (!file || !file.type.match('image.*')) return showToast('El archivo seleccionado no es una imagen válida.', 'error');

    const fileKey = (file.name && file.lastModified)
        ? `file:${file.name}:${file.size}:${file.lastModified}`
        : null;
    const asset = registerAssetFromBlob(file, fileKey);
    retainAsset(asset.id);

    const imgObj = new Image();
    imgObj.onload = function () {
        const fabricImg = new fabric.Image(imgObj);
        const scale = Math.min((canvas.width * 0.9) / fabricImg.width, (canvas.height * 0.9) / fabricImg.height, 1);
        fabricImg.scale(scale);
        const cleanName = file.name ? file.name.replace(/\.[^/.]+$/, '') : 'Foto';
        fabricImg.set({
            left: canvas.width / 2,
            top: canvas.height / 2,
            originX: 'center',
            originY: 'center',
            name: cleanName
        });
        if (canvas.getObjects().length === 0 && currentProjectName === 'Sin título') {
            setProjectName(cleanName);
        }
        isBootstrapped = true;
        canvas.add(fabricImg);
        canvas.setActiveObject(fabricImg);
        releaseAsset(asset.id);
        canvas.renderAll();
        fitCanvasToScreen();
    };
    imgObj.onerror = function () {
        releaseAsset(asset.id);
        gcHistoryAssets();
        showToast('No se pudo cargar la imagen seleccionada.', 'error');
    };
    imgObj.src = asset.url;
}

document.getElementById('btnUpload').addEventListener('click', () => {
    closeAllDropdowns();
    document.getElementById('fileInput').click();
});
btnUndo.addEventListener('click', undo);
btnRedo.addEventListener('click', redo);
document.getElementById('fileInput').addEventListener('change', function (e) {
    if (e.target.files[0]) {
        addImageToCanvas(e.target.files[0]);
        this.value = '';
    }
});

async function exportCanvasQuick(format) {
    closeAllDropdowns();
    const mime = format === 'jpeg' ? 'image/jpeg' : 'image/png';
    const ext = format === 'jpeg' ? 'jpg' : 'png';
    const canUse2x = !isIOS || (canvas.width * 2 <= MAX_IOS_CANVAS_DIM && canvas.height * 2 <= MAX_IOS_CANVAS_DIM);
    const mult = canUse2x ? 2 : 1;

    const { blob } = await renderExportBlob(mime, 0.95, mult, '#ffffff');
    if (!blob) return showToast('Memoria insuficiente para exportar.', 'error');

    const dlUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.download = `${sanitizeFilename(currentProjectName)}.${ext}`;
    link.href = dlUrl;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(dlUrl), 10000);
    showToast(`Exportado ${ext.toUpperCase()} (${mult}× · ${formatBytes(blob.size)}).`, 'info');
}

document.getElementById('btnExportPNG').addEventListener('click', () => exportCanvasQuick('png'));
document.getElementById('btnExportJPG').addEventListener('click', () => exportCanvasQuick('jpeg'));

// Drag & Drop de imágenes o proyectos .prophoto en el área de trabajo
['dragenter', 'dragover', 'dragleave', 'drop'].forEach(ev =>
    container.addEventListener(ev, e => { e.preventDefault(); e.stopPropagation(); })
);
['dragenter', 'dragover'].forEach(ev =>
    container.addEventListener(ev, () => workspace.style.boxShadow = '0 0 0 2px #2680eb, 0 12px 40px rgba(0,0,0,0.75)')
);
['dragleave', 'drop'].forEach(ev =>
    container.addEventListener(ev, () => workspace.style.boxShadow = '0 12px 40px rgba(0,0,0,0.75)')
);
container.addEventListener('drop', function (e) {
    const file = e.dataTransfer.files && e.dataTransfer.files[0];
    if (!file) return;
    if (file.name.toLowerCase().endsWith('.prophoto') || file.type === 'application/json') {
        openProPhotoFile(file);
    } else {
        addImageToCanvas(file);
    }
});

// Atajos de teclado estilo Photoshop
let isSpacePanning = false;
let arrowNudgeDirty = false;

const TOOL_SHORTCUTS = {
    v: 'tool-select',
    h: 'tool-pan',
    c: 'tool-crop',
    l: 'tool-lasso',
    b: 'tool-brush',
    s: 'tool-clone',
    e: 'tool-eraser',
    r: 'tool-blur-brush',
    t: 'tool-text',
    u: 'tool-shapes',
    i: 'tool-color',
    a: 'tool-filters'
};

function stepActiveBrushSize(delta) {
    let slider = null;
    if (isBrushMode) slider = document.getElementById('brush-size');
    else if (isEraserMode) slider = document.getElementById('eraser-size');
    else if (isCloneMode) slider = document.getElementById('clone-size');
    else if (isBlurBrushMode) slider = document.getElementById('blur-brush-size');
    if (!slider) return false;

    const min = parseInt(slider.min, 10) || 1;
    const max = parseInt(slider.max, 10) || 150;
    const next = Math.min(max, Math.max(min, parseInt(slider.value, 10) + delta));
    slider.value = next;
    slider.dispatchEvent(new Event('input'));
    slider.dispatchEvent(new Event('change'));
    refreshBrushCursorSize();
    return true;
}

window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && isAnyModalOpen()) {
        closeNewDocModal();
        closeExportModal();
        e.preventDefault();
        return;
    }

    if (isAnyModalOpen()) return;

    const activeObj = canvas.getActiveObject();
    const isEditingText = activeObj && activeObj.type === 'i-text' && activeObj.isEditing;
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT' || isEditingText) return;

    const key = e.key.toLowerCase();

    if (e.ctrlKey || e.metaKey) {
        if (key === 'z') { e.shiftKey ? redo() : undo(); e.preventDefault(); }
        else if (key === 'y') { redo(); e.preventDefault(); }
        else if (key === 'd') { duplicateActiveLayer(); e.preventDefault(); }
        else if (key === 's') { saveProPhotoProject(); e.preventDefault(); }
        else if (key === 'e' && e.shiftKey) { openExportModal(); e.preventDefault(); }
        else if (key === '0') { fitCanvasToScreen(); e.preventDefault(); }
        else if (key === '1') { setZoom(1); e.preventDefault(); }
        else if (e.key === '+' || e.key === '=') { zoomBy(1.15); e.preventDefault(); }
        else if (e.key === '-') { zoomBy(1 / 1.15); e.preventDefault(); }
        return;
    }

    if (e.key === '[' && stepActiveBrushSize(-5)) { e.preventDefault(); return; }
    if (e.key === ']' && stepActiveBrushSize(5)) { e.preventDefault(); return; }

    if (!e.altKey && TOOL_SHORTCUTS[key]) {
        const el = document.getElementById(TOOL_SHORTCUTS[key]);
        if (el) el.click();
        e.preventDefault();
        return;
    }

    if (e.code === 'Space' && !isSpacePanning) {
        isSpacePanning = true;
        canvas.defaultCursor = 'grab';
        canvas.selection = false;
        hideBrushCursor();
        e.preventDefault();
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (activeObj && activeObj.name !== 'CropOverlay') {
            if (!guardUnlocked(activeObj)) return e.preventDefault();
            canvas.remove(activeObj);
            canvas.discardActiveObject();
            canvas.renderAll();
            e.preventDefault();
        }
    } else if (e.key === 'Escape') {
        resetToSelectTool();
        canvas.discardActiveObject();
        canvas.renderAll();
    } else if (activeObj && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
        if (activeObj.locked) return e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        if (e.key === 'ArrowUp') activeObj.top -= step;
        if (e.key === 'ArrowDown') activeObj.top += step;
        if (e.key === 'ArrowLeft') activeObj.left -= step;
        if (e.key === 'ArrowRight') activeObj.left += step;
        activeObj.setCoords();
        canvas.renderAll();
        syncPropertiesPanel();
        arrowNudgeDirty = true;
        e.preventDefault();
    }
});

window.addEventListener('keyup', function (e) {
    if (e.code === 'Space' && isSpacePanning) {
        isSpacePanning = false;
        isDraggingCamera = false;
        canvas.defaultCursor = isPanMode ? 'grab' : 'default';
        canvas.selection = !isPanMode;
    }
    if (arrowNudgeDirty && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
        arrowNudgeDirty = false;
        saveHistory();
        updateInfoBar();
    }
});

// Botones rápidos de selección
const btnFlipX = document.getElementById('btn-flip-x');
const btnFlipY = document.getElementById('btn-flip-y');
const btnRotate90 = document.getElementById('btn-rotate-90');
const btnQuickDuplicate = document.getElementById('btn-quick-duplicate');
const btnQuickDelete = document.getElementById('btn-quick-delete');

function syncSelectQuickButtons() {
    const obj = canvas.getActiveObject();
    const hasValid = !!obj && obj.name !== 'CropOverlay';
    const isLocked = hasValid && !!obj.locked;
    const canDup = hasValid && obj.type !== 'activeSelection';

    btnFlipX.disabled = !hasValid || isLocked;
    btnFlipY.disabled = !hasValid || isLocked;
    btnRotate90.disabled = !hasValid || isLocked;
    btnQuickDuplicate.disabled = !canDup;
    btnQuickDelete.disabled = !hasValid || isLocked;

    contextBar.classList.toggle('has-selection', hasValid);
}

btnFlipX.addEventListener('click', () => {
    const obj = canvas.getActiveObject();
    if (obj && guardUnlocked(obj)) { obj.set('flipX', !obj.flipX); canvas.renderAll(); updateLayersPanel(); saveHistory(); }
});
btnFlipY.addEventListener('click', () => {
    const obj = canvas.getActiveObject();
    if (obj && guardUnlocked(obj)) { obj.set('flipY', !obj.flipY); canvas.renderAll(); updateLayersPanel(); saveHistory(); }
});
btnRotate90.addEventListener('click', () => {
    const obj = canvas.getActiveObject();
    if (obj && guardUnlocked(obj)) { obj.rotate((obj.angle || 0) + 90); canvas.renderAll(); syncPropertiesPanel(); updateLayersPanel(); saveHistory(); }
});
btnQuickDuplicate.addEventListener('click', duplicateActiveLayer);
btnQuickDelete.addEventListener('click', () => {
    const obj = canvas.getActiveObject();
    if (obj && obj.name !== 'CropOverlay' && guardUnlocked(obj)) {
        canvas.remove(obj);
        canvas.discardActiveObject();
        canvas.renderAll();
    }
});

function isTemporaryDrawingPath(obj) {
    return obj && obj.type === 'path' && (isBrushMode || isCloneMode || isLassoMode || isEraserMode || isBlurBrushMode);
}

canvas.on('object:added', (e) => {
    if ((e.target && e.target.name === 'CropOverlay') || isTemporaryDrawingPath(e.target)) return;
    updateLayersPanel(); updateInfoBar(); syncSelectQuickButtons(); syncPropertiesPanel(); saveHistory();
});
canvas.on('object:removed', (e) => {
    if ((e.target && e.target.name === 'CropOverlay') || isTemporaryDrawingPath(e.target)) return;
    if (!isHistoryProcessing && e.target) disposeFabricObjectResources(e.target);
    updateLayersPanel(); updateInfoBar(); syncSelectQuickButtons(); syncPropertiesPanel(); saveHistory();
});
canvas.on('object:modified', (e) => {
    if (e.target && e.target.name === 'CropOverlay') return;
    updateLayersPanel(); updateInfoBar(); syncPropertiesPanel(); saveHistory();
});
canvas.on('object:moving', syncPropertiesPanel);
canvas.on('object:scaling', syncPropertiesPanel);
canvas.on('object:rotating', syncPropertiesPanel);
canvas.on('selection:created', () => { updateLayersPanel(); syncSelectQuickButtons(); syncPropertiesPanel(); });
canvas.on('selection:updated', () => { updateLayersPanel(); syncSelectQuickButtons(); syncPropertiesPanel(); });
canvas.on('selection:cleared', () => { updateLayersPanel(); syncSelectQuickButtons(); syncPropertiesPanel(); });

// ==========================================
// 6. CONTROLADORES DE UI Y HERRAMIENTAS ACTIVAS
// ==========================================
let isPanMode = false, isBrushMode = false, isCloneMode = false, isCropMode = false, isLassoMode = false, isEyedropperMode = false, isEraserMode = false;
let cloneSource = { x: 0, y: 0 }, cloneImageSnapshot = null, cloneDeltaX = 0, cloneDeltaY = 0, isCloneDeltaSet = false, isSettingCloneSource = false, myCloneBrush = null;
let cropRect = null, cropOrigX = 0, cropOrigY = 0, isDrawingCrop = false, lassoTarget = null, eraserTarget = null;
let showBrushPreview = false, showEraserPreview = false, showClonePreview = false, isCloningActive = false;
let currentMouseX = 0, currentMouseY = 0;
let isBlurBrushMode = false, blurBrushTarget = null, showBlurPreview = false;

const toolBars = Array.from(document.querySelectorAll('#context-bar .ctx-panel'));

function setActiveUI(id) {
    document.querySelectorAll('.tool-item').forEach(el => el.classList.remove('active'));
    if (id) {
        const el = document.getElementById(id);
        if (el) el.classList.add('active');
    }
}

function showContextBar(barId) {
    toolBars.forEach(b => b.classList.remove('active-bar'));
    const bar = barId ? document.getElementById(barId) : null;
    if (bar) {
        bar.classList.add('active-bar');
        contextBar.classList.add('has-active-bar');
        contextBar.classList.toggle('is-select-default', barId === 'tool-select-bar');
    } else {
        contextBar.classList.remove('has-active-bar', 'is-select-default');
    }
    canvas.calcOffset();
}

function releaseCloneSnapshot() {
    if (cloneImageSnapshot) {
        releaseCanvas(cloneImageSnapshot);
        cloneImageSnapshot = null;
    }
}

function closeAllTools() {
    isPanMode = isBrushMode = isCloneMode = isCropMode = isLassoMode = isEyedropperMode = isEraserMode = false;
    showBrushPreview = showEraserPreview = showClonePreview = isCloningActive = false;
    isBlurBrushMode = false; showBlurPreview = false;
    releaseCloneSnapshot();
    canvas.isDrawingMode = false;
    canvas.freeDrawingCursor = 'crosshair';
    canvas.selection = true;
    canvas.defaultCursor = 'default';
    hideBrushCursor();
    if (cropRect) { canvas.remove(cropRect); cropRect = null; }
    canvas.getObjects().forEach(o => {
        const locked = !!o.locked;
        o.selectable = !locked;
        o.evented = !locked;
    });
    canvas.renderAll();
}

function resetToSelectTool() {
    closeAllTools();
    setActiveUI('tool-select');
    showContextBar('tool-select-bar');
    syncSelectQuickButtons();
}

document.getElementById('tool-select').addEventListener('click', resetToSelectTool);
document.getElementById('tool-pan').addEventListener('click', () => {
    closeAllTools();
    isPanMode = true;
    canvas.selection = false;
    canvas.defaultCursor = 'grab';
    canvas.getObjects().forEach(o => { o.selectable = false; o.evented = false; });
    canvas.discardActiveObject();
    canvas.requestRenderAll();
    setActiveUI('tool-pan');
    showContextBar('tool-pan-bar');
});

document.querySelectorAll('.bar-close-btn').forEach(btn => {
    btn.addEventListener('click', resetToSelectTool);
});

// ==========================================
// 6B. CURSOR CIRCULAR EN VIVO (SIGUE AL PUNTERO)
// ==========================================
const brushCursorEl = document.getElementById('brush-cursor');
const brushCursorInner = brushCursorEl.querySelector('.brush-cursor-inner');
let lastCursorClientX = null;
let lastCursorClientY = null;
let isBrushCursorVisible = false;

function getActiveLiveBrushSpec() {
    if (isSpacePanning || isDraggingCamera || isPinching) return null;
    if (isBrushMode) {
        return {
            mode: 'brush',
            size: parseInt(document.getElementById('brush-size').value, 10),
            hardness: parseInt(document.getElementById('brush-hardness').value, 10)
        };
    }
    if (isEraserMode) {
        return {
            mode: 'eraser',
            size: parseInt(document.getElementById('eraser-size').value, 10),
            hardness: parseInt(document.getElementById('eraser-hardness').value, 10)
        };
    }
    if (isBlurBrushMode) {
        return {
            mode: 'blur',
            size: parseInt(document.getElementById('blur-brush-size').value, 10),
            hardness: 100
        };
    }
    if (isCloneMode && !isSettingCloneSource) {
        return {
            mode: 'clone',
            size: parseInt(document.getElementById('clone-size').value, 10),
            hardness: parseInt(document.getElementById('clone-hardness').value, 10)
        };
    }
    return null;
}

function hideBrushCursor() {
    isBrushCursorVisible = false;
    brushCursorEl.style.display = 'none';
}

function updateLiveBrushCursor(clientX, clientY) {
    const spec = getActiveLiveBrushSpec();
    if (!spec) {
        hideBrushCursor();
        return;
    }

    lastCursorClientX = clientX;
    lastCursorClientY = clientY;

    const rect = container.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const diameter = Math.max(4, spec.size * currentZoom);

    brushCursorEl.className = `mode-${spec.mode}`;
    brushCursorEl.style.display = 'block';
    brushCursorEl.style.width = `${diameter}px`;
    brushCursorEl.style.height = `${diameter}px`;
    brushCursorEl.style.transform = `translate3d(${x - diameter / 2}px, ${y - diameter / 2}px, 0)`;

    if (spec.hardness < 100) {
        const innerSize = Math.max(2, diameter * (spec.hardness / 100));
        brushCursorInner.style.display = 'block';
        brushCursorInner.style.width = `${innerSize}px`;
        brushCursorInner.style.height = `${innerSize}px`;
    } else {
        brushCursorInner.style.display = 'none';
    }

    isBrushCursorVisible = true;
    canvas.freeDrawingCursor = 'none';
}

function refreshBrushCursorSize() {
    if (isBrushCursorVisible && lastCursorClientX !== null && lastCursorClientY !== null) {
        updateLiveBrushCursor(lastCursorClientX, lastCursorClientY);
    }
}

container.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') {
        hideBrushCursor();
        return;
    }
    if (getActiveLiveBrushSpec()) {
        updateLiveBrushCursor(e.clientX, e.clientY);
    } else {
        hideBrushCursor();
    }
});

container.addEventListener('pointerleave', hideBrushCursor);

// ==========================================
// 7. HERRAMIENTAS: PINCEL, CLONAR, CROP, LAZO, BORRADOR, SUAVIZAR
// ==========================================
const brushColorInput = document.getElementById('brush-color');
const brushSizeInput = document.getElementById('brush-size');
const brushSizeVal = document.getElementById('brush-size-val');
const brushOpacityInput = document.getElementById('brush-opacity');
const brushOpacityVal = document.getElementById('brush-opacity-val');
const brushHardnessInput = document.getElementById('brush-hardness');
const brushHardnessVal = document.getElementById('brush-hardness-val');

function syncFreehandBrush() {
    if (!isBrushMode) return;
    const size = parseInt(brushSizeInput.value, 10);
    const opacity = parseInt(brushOpacityInput.value, 10) / 100;
    const color = brushColorInput.value;

    if (!canvas.freeDrawingBrush || !(canvas.freeDrawingBrush instanceof fabric.PencilBrush)) {
        canvas.freeDrawingBrush = new fabric.PencilBrush(canvas);
    }
    canvas.freeDrawingBrush.width = size;
    canvas.freeDrawingBrush.color = hexToRgba(color, opacity);
    canvas.freeDrawingBrush.strokeLineCap = 'round';
    canvas.freeDrawingBrush.strokeLineJoin = 'round';
}

document.getElementById('tool-brush').addEventListener('click', () => {
    closeAllTools();
    setActiveUI('tool-brush');
    canvas.discardActiveObject();
    isBrushMode = true;
    brushColorInput.value = toHexColor(globalColorPicker.value, '#2680eb');
    canvas.isDrawingMode = true;
    canvas.freeDrawingBrush = new fabric.PencilBrush(canvas);
    syncFreehandBrush();
    showContextBar('tool-brush-bar');
});

brushColorInput.addEventListener('input', () => {
    globalColorPicker.value = brushColorInput.value;
    syncFreehandBrush();
});
brushSizeInput.addEventListener('input', () => {
    brushSizeVal.textContent = `${brushSizeInput.value}px`;
    syncFreehandBrush();
    if (isBrushMode) { showBrushPreview = true; canvas.requestRenderAll(); refreshBrushCursorSize(); }
});
brushSizeInput.addEventListener('change', () => { showBrushPreview = false; canvas.requestRenderAll(); });

brushOpacityInput.addEventListener('input', () => {
    brushOpacityVal.textContent = `${brushOpacityInput.value}%`;
    syncFreehandBrush();
});
brushHardnessInput.addEventListener('input', () => {
    brushHardnessVal.textContent = `${brushHardnessInput.value}%`;
    if (isBrushMode) { showBrushPreview = true; canvas.requestRenderAll(); refreshBrushCursorSize(); }
});
brushHardnessInput.addEventListener('change', () => { showBrushPreview = false; canvas.requestRenderAll(); });

// --- CLONAR ---
document.getElementById('tool-clone').addEventListener('click', () => {
    closeAllTools(); setActiveUI('tool-clone'); canvas.discardActiveObject();
    isCloneMode = true; isSettingCloneSource = true; isCloneDeltaSet = false;
    showContextBar('tool-options-bar');
    document.getElementById('clone-status').textContent = 'Clonar · Fija el origen';
    canvas.defaultCursor = 'crosshair';
});
document.getElementById('btn-reset-clone').addEventListener('click', () => {
    isSettingCloneSource = true; isCloneDeltaSet = false; canvas.isDrawingMode = false;
    releaseCloneSnapshot();
    hideBrushCursor();
    canvas.defaultCursor = 'crosshair';
    document.getElementById('clone-status').textContent = 'Clonar · Fija el origen';
});
document.getElementById('clone-size').addEventListener('input', e => {
    if (myCloneBrush) myCloneBrush.width = parseInt(e.target.value, 10);
    if (isCloneMode) { showClonePreview = true; canvas.requestRenderAll(); refreshBrushCursorSize(); }
});
document.getElementById('clone-size').addEventListener('change', () => { showClonePreview = false; canvas.requestRenderAll(); });
document.getElementById('clone-hardness').addEventListener('input', () => {
    if (isCloneMode) { showClonePreview = true; canvas.requestRenderAll(); refreshBrushCursorSize(); }
});
document.getElementById('clone-hardness').addEventListener('change', () => { showClonePreview = false; canvas.requestRenderAll(); });

// --- CROP ---
document.getElementById('tool-crop').addEventListener('click', () => {
    closeAllTools(); setActiveUI('tool-crop'); canvas.discardActiveObject();
    isCropMode = true; canvas.selection = false; canvas.defaultCursor = 'crosshair';
    canvas.getObjects().forEach(o => { o.selectable = false; o.evented = false; });
    document.getElementById('crop-width').value = Math.round(canvas.width);
    document.getElementById('crop-height').value = Math.round(canvas.height);
    showContextBar('tool-crop-bar');
});
document.getElementById('btn-apply-crop').addEventListener('click', () => {
    if (!cropRect) {
        const w = parseInt(document.getElementById('crop-width').value, 10) || canvas.width;
        const h = parseInt(document.getElementById('crop-height').value, 10) || canvas.height;
        cropRect = new fabric.Rect({ left: (canvas.width - w) / 2, top: (canvas.height - h) / 2, width: w, height: h });
    }
    const bound = cropRect.getBoundingRect(true, true);
    canvas.remove(cropRect);
    canvas.getObjects().forEach(obj => {
        obj.set({ left: obj.left - bound.left, top: obj.top - bound.top });
        obj.setCoords();
    });
    canvas.setWidth(Math.max(10, Math.round(bound.width)));
    canvas.setHeight(Math.max(10, Math.round(bound.height)));
    cropRect = null;
    resetToSelectTool();
    updateLayersPanel();
    updateInfoBar();
    syncPropertiesPanel();
    fitCanvasToScreen();
    saveHistory();
});

// --- LAZO ---
document.getElementById('tool-lasso').addEventListener('click', () => {
    lassoTarget = canvas.getActiveObject();
    if (!isEditableSingleLayer(lassoTarget)) return showToast('Selecciona primero la capa que quieres recortar.', 'error');
    if (!guardUnlocked(lassoTarget)) return;
    closeAllTools(); setActiveUI('tool-lasso'); isLassoMode = true;
    canvas.isDrawingMode = true;
    canvas.freeDrawingBrush = new fabric.PencilBrush(canvas);
    canvas.freeDrawingBrush.color = 'rgba(38, 128, 235, 0.7)';
    canvas.freeDrawingBrush.width = 4;
    showContextBar('tool-lasso-bar');
});

// --- BORRADOR ---
document.getElementById('tool-eraser').addEventListener('click', () => {
    eraserTarget = canvas.getActiveObject();
    if (!isEditableSingleLayer(eraserTarget)) return showToast('Selecciona primero la capa que quieres borrar.', 'error');
    if (!guardUnlocked(eraserTarget)) return;
    closeAllTools(); setActiveUI('tool-eraser'); isEraserMode = true;
    canvas.isDrawingMode = true;
    canvas.freeDrawingBrush = new fabric.PencilBrush(canvas);
    canvas.freeDrawingBrush.color = 'rgba(215, 55, 63, 0.45)';
    canvas.freeDrawingBrush.width = parseInt(document.getElementById('eraser-size').value, 10);
    showContextBar('tool-eraser-bar');
});
document.getElementById('eraser-size').addEventListener('input', e => {
    if (isEraserMode) { canvas.freeDrawingBrush.width = parseInt(e.target.value, 10); showEraserPreview = true; canvas.requestRenderAll(); refreshBrushCursorSize(); }
});
document.getElementById('eraser-size').addEventListener('change', () => { showEraserPreview = false; canvas.requestRenderAll(); });
document.getElementById('eraser-hardness').addEventListener('input', () => {
    if (isEraserMode) { showEraserPreview = true; canvas.requestRenderAll(); refreshBrushCursorSize(); }
});
document.getElementById('eraser-hardness').addEventListener('change', () => { showEraserPreview = false; canvas.requestRenderAll(); });

// --- SUAVIZAR ---
document.getElementById('tool-blur-brush').addEventListener('click', () => {
    blurBrushTarget = canvas.getActiveObject();
    if (!isEditableSingleLayer(blurBrushTarget)) return showToast('Selecciona primero la capa que quieres suavizar.', 'error');
    if (!guardUnlocked(blurBrushTarget)) return;
    closeAllTools(); setActiveUI('tool-blur-brush'); isBlurBrushMode = true;
    canvas.isDrawingMode = true;
    canvas.freeDrawingBrush = new fabric.PencilBrush(canvas);
    canvas.freeDrawingBrush.color = 'rgba(38, 128, 235, 0.25)';
    canvas.freeDrawingBrush.width = parseInt(document.getElementById('blur-brush-size').value, 10);
    showContextBar('tool-blur-brush-bar');
});
document.getElementById('blur-brush-size').addEventListener('input', e => {
    if (isBlurBrushMode) { canvas.freeDrawingBrush.width = parseInt(e.target.value, 10); showBlurPreview = true; canvas.requestRenderAll(); refreshBrushCursorSize(); }
});
document.getElementById('blur-brush-size').addEventListener('change', () => { showBlurPreview = false; canvas.requestRenderAll(); });

// ==========================================
// 8. PANEL DE COLOR Y PIPETA
// ==========================================
const globalColorPicker = document.getElementById('global-color-picker');
const colorTargetType = document.getElementById('color-apply-target');

document.getElementById('tool-color').addEventListener('click', () => {
    closeAllTools(); setActiveUI('tool-color');
    const obj = canvas.getActiveObject();
    if (obj && (obj.type === 'i-text' || ['rect', 'circle', 'triangle', 'ellipse', 'path', 'polygon'].includes(obj.type))) {
        const currentColor = colorTargetType.value === 'fill' ? obj.fill : obj.stroke;
        if (currentColor && currentColor !== 'transparent') globalColorPicker.value = toHexColor(currentColor);
    }
    showContextBar('tool-color-bar');
});

function applyGlobalColor(hexColor) {
    if (hexColor !== 'transparent') {
        const cleanHex = toHexColor(hexColor);
        globalColorPicker.value = cleanHex;
        if (brushColorInput) brushColorInput.value = cleanHex;
        if (isBrushMode) syncFreehandBrush();
    }
    const obj = canvas.getActiveObject();
    if (obj && (obj.type === 'i-text' || ['rect', 'circle', 'triangle', 'ellipse', 'path', 'polygon'].includes(obj.type))) {
        if (!guardUnlocked(obj)) return;
        if (colorTargetType.value === 'fill') obj.set('fill', hexColor);
        else {
            obj.set('stroke', hexColor);
            if (hexColor !== 'transparent' && obj.strokeWidth === 0) obj.set('strokeWidth', 3);
        }
        canvas.renderAll();
        updateLayersPanel();
        saveHistory();
    }
}

globalColorPicker.addEventListener('input', (e) => applyGlobalColor(e.target.value));
colorTargetType.addEventListener('change', () => {
    const obj = canvas.getActiveObject();
    if (obj) {
        const col = colorTargetType.value === 'fill' ? obj.fill : obj.stroke;
        if (col && col !== 'transparent') globalColorPicker.value = toHexColor(col);
    }
});
document.querySelectorAll('.color-swatch').forEach(swatch => {
    swatch.addEventListener('click', (e) => applyGlobalColor(e.currentTarget.dataset.color));
});
document.getElementById('btn-eyedropper').addEventListener('click', async () => {
    if (window.EyeDropper) {
        try {
            const dropper = new EyeDropper();
            const result = await dropper.open();
            applyGlobalColor(result.sRGBHex);
        } catch {}
    } else {
        isEyedropperMode = true;
        canvas.defaultCursor = 'crosshair';
        const statusEl = document.getElementById('color-status');
        statusEl.textContent = 'Pipeta · Toca un píxel';
        statusEl.style.color = '#ff8a8f';
    }
});

// ==========================================
// 9. FORMAS Y TEXTO (VECTORIAL)
// ==========================================
document.getElementById('tool-shapes').addEventListener('click', () => {
    closeAllTools(); setActiveUI('tool-shapes');
    showContextBar('tool-shapes-bar');
});
document.getElementById('shape-fill-type').addEventListener('change', (e) => {
    document.getElementById('shape-stroke-container').style.display = e.target.value === 'outline' ? 'inline-flex' : 'none';
});
document.getElementById('btn-add-shape').addEventListener('click', () => {
    const type = document.getElementById('shape-type').value;
    const isOutline = document.getElementById('shape-fill-type').value === 'outline';
    const strokeW = parseInt(document.getElementById('shape-stroke-width').value, 10);
    const color = globalColorPicker.value;
    const options = {
        left: canvas.width / 2, top: canvas.height / 2, originX: 'center', originY: 'center',
        fill: isOutline ? 'transparent' : color,
        stroke: isOutline ? color : null,
        strokeWidth: isOutline ? strokeW : 0
    };
    let shape;
    switch (type) {
        case 'square': shape = new fabric.Rect({ ...options, width: 100, height: 100 }); break;
        case 'rectangle': shape = new fabric.Rect({ ...options, width: 150, height: 100 }); break;
        case 'circle': shape = new fabric.Circle({ ...options, radius: 50 }); break;
        case 'triangle': shape = new fabric.Triangle({ ...options, width: 100, height: 100 }); break;
        case 'star': shape = new fabric.Polygon([
            { x: 50, y: 0 }, { x: 61, y: 35 }, { x: 98, y: 35 }, { x: 68, y: 57 }, { x: 79, y: 91 },
            { x: 50, y: 70 }, { x: 21, y: 91 }, { x: 32, y: 57 }, { x: 2, y: 35 }, { x: 39, y: 35 }
        ], options); break;
    }
    shape.name = 'Forma Vectorial';
    canvas.add(shape);
    canvas.setActiveObject(shape);
    canvas.renderAll();
});

// --- HERRAMIENTA DE TEXTO AVANZADA ---
const textFontFamily = document.getElementById('text-font-family');
const textFontSize = document.getElementById('text-font-size');
const textSizeVal = document.getElementById('text-size-val');
const btnTextBold = document.getElementById('btn-text-bold');
const btnTextItalic = document.getElementById('btn-text-italic');
const btnTextShadow = document.getElementById('btn-text-shadow');
const textAlignBtns = document.querySelectorAll('.text-align-btn');
const textCharSpacing = document.getElementById('text-char-spacing');
const textCharSpacingVal = document.getElementById('text-char-spacing-val');
const textLineHeight = document.getElementById('text-line-height');
const textLineHeightVal = document.getElementById('text-line-height-val');
const textShadowControls = document.getElementById('text-shadow-controls');
const textShadowColor = document.getElementById('text-shadow-color');
const textShadowBlur = document.getElementById('text-shadow-blur');
const textShadowOffset = document.getElementById('text-shadow-offset');
const textFillType = document.getElementById('text-fill-type');
const textStrokeWidth = document.getElementById('text-stroke-width');
const textStrokeContainer = document.getElementById('text-stroke-container');

function getActiveTextAlign() {
    const activeBtn = document.querySelector('.text-align-btn.active');
    return activeBtn ? activeBtn.dataset.align : 'center';
}

function setActiveTextAlignUI(align) {
    textAlignBtns.forEach(btn => btn.classList.toggle('active', btn.dataset.align === align));
}

function buildTextShadow() {
    if (!btnTextShadow.classList.contains('active')) return null;
    const offset = parseInt(textShadowOffset.value, 10);
    return new fabric.Shadow({
        color: textShadowColor.value,
        blur: parseInt(textShadowBlur.value, 10),
        offsetX: offset,
        offsetY: offset
    });
}

function applyTextStyleToActive(save = false) {
    const obj = canvas.getActiveObject();
    if (!obj || obj.type !== 'i-text' || !guardUnlocked(obj)) return;

    const isOutline = textFillType.value === 'outline';
    const strokeW = parseInt(textStrokeWidth.value, 10);
    const currentColor = (obj.fill && obj.fill !== 'transparent') ? obj.fill : (obj.stroke || globalColorPicker.value);

    obj.set({
        fontFamily: textFontFamily.value,
        fontSize: parseInt(textFontSize.value, 10),
        fontWeight: btnTextBold.classList.contains('active') ? 'bold' : 'normal',
        fontStyle: btnTextItalic.classList.contains('active') ? 'italic' : 'normal',
        textAlign: getActiveTextAlign(),
        charSpacing: parseInt(textCharSpacing.value, 10),
        lineHeight: parseFloat(textLineHeight.value),
        shadow: buildTextShadow(),
        fill: isOutline ? 'transparent' : currentColor,
        stroke: isOutline ? currentColor : null,
        strokeWidth: isOutline ? strokeW : 0
    });

    obj.setCoords();
    canvas.renderAll();
    if (save) {
        updateLayersPanel();
        saveHistory();
    }
}

function syncTextControlsFromActive() {
    const obj = canvas.getActiveObject();
    if (!obj || obj.type !== 'i-text') return;

    textFontFamily.value = obj.fontFamily || 'sans-serif';
    const size = Math.round(obj.fontSize || 60);
    textFontSize.value = size;
    textSizeVal.textContent = `${size}px`;

    btnTextBold.classList.toggle('active', obj.fontWeight === 'bold');
    btnTextItalic.classList.toggle('active', obj.fontStyle === 'italic');
    setActiveTextAlignUI(obj.textAlign || 'left');

    const spacing = Math.round(obj.charSpacing || 0);
    textCharSpacing.value = spacing;
    textCharSpacingVal.textContent = spacing;

    const lh = Number((obj.lineHeight || 1.16).toFixed(2));
    textLineHeight.value = lh;
    textLineHeightVal.textContent = lh;

    const hasShadow = !!obj.shadow;
    btnTextShadow.classList.toggle('active', hasShadow);
    textShadowControls.style.display = hasShadow ? 'inline-flex' : 'none';
    if (hasShadow) {
        textShadowColor.value = toHexColor(obj.shadow.color, '#000000');
        textShadowBlur.value = obj.shadow.blur ?? 8;
        textShadowOffset.value = obj.shadow.offsetX ?? 4;
    }

    const isOutline = obj.fill === 'transparent' && !!obj.stroke;
    textFillType.value = isOutline ? 'outline' : 'fill';
    textStrokeContainer.style.display = isOutline ? 'inline-flex' : 'none';
    if (isOutline && obj.strokeWidth) textStrokeWidth.value = obj.strokeWidth;
}

document.getElementById('tool-text').addEventListener('click', () => {
    closeAllTools();
    setActiveUI('tool-text');
    showContextBar('tool-text-bar');
    syncTextControlsFromActive();
});

textFontFamily.addEventListener('change', () => applyTextStyleToActive(true));
textFontSize.addEventListener('input', () => {
    textSizeVal.textContent = `${textFontSize.value}px`;
    applyTextStyleToActive(false);
});
textFontSize.addEventListener('change', () => applyTextStyleToActive(true));

btnTextBold.addEventListener('click', () => { btnTextBold.classList.toggle('active'); applyTextStyleToActive(true); });
btnTextItalic.addEventListener('click', () => { btnTextItalic.classList.toggle('active'); applyTextStyleToActive(true); });

textAlignBtns.forEach(btn => {
    btn.addEventListener('click', () => { setActiveTextAlignUI(btn.dataset.align); applyTextStyleToActive(true); });
});

textCharSpacing.addEventListener('input', () => {
    textCharSpacingVal.textContent = textCharSpacing.value;
    applyTextStyleToActive(false);
});
textCharSpacing.addEventListener('change', () => applyTextStyleToActive(true));

textLineHeight.addEventListener('input', () => {
    textLineHeightVal.textContent = parseFloat(textLineHeight.value).toFixed(2);
    applyTextStyleToActive(false);
});
textLineHeight.addEventListener('change', () => applyTextStyleToActive(true));

btnTextShadow.addEventListener('click', () => {
    const active = btnTextShadow.classList.toggle('active');
    textShadowControls.style.display = active ? 'inline-flex' : 'none';
    applyTextStyleToActive(true);
});

[textShadowColor, textShadowBlur, textShadowOffset].forEach(el => {
    el.addEventListener('input', () => applyTextStyleToActive(false));
    el.addEventListener('change', () => applyTextStyleToActive(true));
});

textFillType.addEventListener('change', (e) => {
    textStrokeContainer.style.display = e.target.value === 'outline' ? 'inline-flex' : 'none';
    applyTextStyleToActive(true);
});
textStrokeWidth.addEventListener('input', () => applyTextStyleToActive(false));
textStrokeWidth.addEventListener('change', () => applyTextStyleToActive(true));

document.getElementById('btn-add-text').addEventListener('click', () => {
    const isOutline = textFillType.value === 'outline';
    const strokeW = parseInt(textStrokeWidth.value, 10);
    const color = globalColorPicker.value;

    const text = new fabric.IText('Doble clic', {
        left: canvas.width / 2,
        top: canvas.height / 2,
        originX: 'center',
        originY: 'center',
        fontFamily: textFontFamily.value,
        fontSize: parseInt(textFontSize.value, 10),
        fontWeight: btnTextBold.classList.contains('active') ? 'bold' : 'normal',
        fontStyle: btnTextItalic.classList.contains('active') ? 'italic' : 'normal',
        textAlign: getActiveTextAlign(),
        charSpacing: parseInt(textCharSpacing.value, 10),
        lineHeight: parseFloat(textLineHeight.value),
        shadow: buildTextShadow(),
        fill: isOutline ? 'transparent' : color,
        stroke: isOutline ? color : null,
        strokeWidth: isOutline ? strokeW : 0,
        name: 'Texto'
    });
    canvas.add(text);
    canvas.setActiveObject(text);
    canvas.renderAll();
});

canvas.on('selection:created', syncTextControlsFromActive);
canvas.on('selection:updated', syncTextControlsFromActive);

// ==========================================
// 10. MOTOR DE CÁMARA PRO (ZOOM AL PUNTERO + GESTOS 2/3 DEDOS)
// ==========================================
let currentZoom = 1;
let currentPanX = 0;
let currentPanY = 0;
const infoZoom = document.getElementById('info-zoom');
const mobileZoom = document.getElementById('mobile-zoom');
const panZoomVal = document.getElementById('pan-zoom-val');
const infoCoords = document.getElementById('info-coords');

function updateCamera() {
    currentZoom = Math.min(Math.max(currentZoom, 0.1), 10);
    workspace.style.transform = `translate(${currentPanX}px, ${currentPanY}px) scale(${currentZoom})`;
    const pct = `${Math.round(currentZoom * 100)}%`;
    if (infoZoom) infoZoom.textContent = pct;
    if (mobileZoom) mobileZoom.textContent = pct;
    if (panZoomVal) panZoomVal.textContent = pct;
    canvas.calcOffset();
    refreshBrushCursorSize();
}

function zoomAtClientPoint(newZoom, clientX, clientY) {
    const clampedZoom = Math.min(Math.max(newZoom, 0.1), 10);
    const rect = container.getBoundingClientRect();
    const mx = clientX - (rect.left + rect.width / 2);
    const my = clientY - (rect.top + rect.height / 2);
    const ratio = clampedZoom / currentZoom;

    currentPanX = mx - (mx - currentPanX) * ratio;
    currentPanY = my - (my - currentPanY) * ratio;
    currentZoom = clampedZoom;
    updateCamera();
}

function zoomBy(factor) {
    const rect = container.getBoundingClientRect();
    zoomAtClientPoint(currentZoom * factor, rect.left + rect.width / 2, rect.top + rect.height / 2);
}

function setZoom(level) {
    const rect = container.getBoundingClientRect();
    zoomAtClientPoint(level, rect.left + rect.width / 2, rect.top + rect.height / 2);
}

function fitCanvasToScreen() {
    const padding = isDesktopViewport() ? 60 : 24;
    const availW = container.clientWidth - padding;
    const availH = container.clientHeight - padding;
    const fitScale = Math.min(availW / canvas.width, availH / canvas.height, 1);
    currentZoom = fitScale > 0 ? fitScale : 1;
    currentPanX = 0;
    currentPanY = 0;
    canvas.setViewportTransform([1, 0, 0, 1, 0, 0]);
    updateCamera();
    canvas.renderAll();
}

document.getElementById('btnResetView').addEventListener('click', fitCanvasToScreen);
document.getElementById('btn-zoom-fit').addEventListener('click', fitCanvasToScreen);
document.getElementById('btn-status-zoom-fit').addEventListener('click', fitCanvasToScreen);
document.getElementById('btn-zoom-100').addEventListener('click', () => setZoom(1));
document.getElementById('btn-zoom-in').addEventListener('click', () => zoomBy(1.2));
document.getElementById('btn-zoom-out').addEventListener('click', () => zoomBy(1 / 1.2));
document.getElementById('btn-status-zoom-in').addEventListener('click', () => zoomBy(1.2));
document.getElementById('btn-status-zoom-out').addEventListener('click', () => zoomBy(1 / 1.2));

window.addEventListener('resize', () => {
    canvas.calcOffset();
    if (isDesktopViewport()) {
        panelLayers.classList.remove('open');
        mobileBackdrop.classList.remove('visible');
        btnToggleLayers.classList.toggle('active', !panelLayers.classList.contains('collapsed'));
    } else {
        panelLayers.classList.remove('collapsed');
        btnToggleLayers.classList.toggle('active', panelLayers.classList.contains('open'));
    }
});

container.addEventListener('wheel', function (e) {
    e.preventDefault();
    const factor = 0.9985 ** e.deltaY;
    zoomAtClientPoint(currentZoom * factor, e.clientX, e.clientY);
}, { passive: false });

// Gestos táctiles: Pinch-to-Zoom centrado + Paneo + Tap 2 dedos (Undo) / 3 dedos (Redo)
let isPinching = false;
let isMultiTouchActive = false;
let pinchLastDist = 0;
let pinchLastMid = { x: 0, y: 0 };
let activeTouchMax = 0;
let tapStartTime = 0;
let tapInvalidated = false;
const tapStartPositions = new Map();

function getTouchDist(t1, t2) {
    return Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
}
function getTouchMid(t1, t2) {
    return { x: (t1.clientX + t2.clientX) / 2, y: (t1.clientY + t2.clientY) / 2 };
}

function abortInProgressStroke() {
    if (canvas.freeDrawingBrush && Array.isArray(canvas.freeDrawingBrush._points)) {
        canvas.freeDrawingBrush._points = [];
    }
    if (canvas.contextTop) {
        canvas.clearContext(canvas.contextTop);
    }
}

container.addEventListener('touchstart', function (e) {
    hideBrushCursor();

    for (const t of Array.from(e.changedTouches)) {
        tapStartPositions.set(t.identifier, { x: t.clientX, y: t.clientY });
    }

    if (e.touches.length >= 2) {
        if (!isMultiTouchActive) {
            isMultiTouchActive = true;
            tapStartTime = Date.now();
            tapInvalidated = false;
            abortInProgressStroke();
            canvas.isDrawingMode = false;
        }
        activeTouchMax = Math.max(activeTouchMax, e.touches.length);
        if (activeTouchMax > 3) tapInvalidated = true;

        if (e.touches.length === 2) {
            isPinching = true;
            pinchLastDist = getTouchDist(e.touches[0], e.touches[1]);
            pinchLastMid = getTouchMid(e.touches[0], e.touches[1]);
        } else {
            isPinching = false;
        }
        e.preventDefault();
    }
}, { passive: false });

container.addEventListener('touchmove', function (e) {
    if (!isMultiTouchActive) return;

    for (const t of Array.from(e.touches)) {
        const start = tapStartPositions.get(t.identifier);
        if (start && Math.hypot(t.clientX - start.x, t.clientY - start.y) > 14) {
            tapInvalidated = true;
            break;
        }
    }

    if (isPinching && e.touches.length === 2) {
        const dist = getTouchDist(e.touches[0], e.touches[1]);
        const mid = getTouchMid(e.touches[0], e.touches[1]);
        if (pinchLastDist > 0) {
            currentPanX += (mid.x - pinchLastMid.x);
            currentPanY += (mid.y - pinchLastMid.y);
            const scaleFactor = dist / pinchLastDist;
            if (Math.abs(scaleFactor - 1) > 0.03) tapInvalidated = true;
            zoomAtClientPoint(currentZoom * scaleFactor, mid.x, mid.y);
        }
        pinchLastDist = dist;
        pinchLastMid = mid;
        e.preventDefault();
    }
}, { passive: false });

function handleMultiTouchEnd(e) {
    if (e.touches.length < 2) {
        isPinching = false;
    }
    if (e.touches.length === 0) {
        if (isMultiTouchActive) {
            const elapsed = Date.now() - tapStartTime;
            if (!tapInvalidated && elapsed < 320 && e.type === 'touchend') {
                if (activeTouchMax === 2) {
                    if (undo()) showToast('Deshacer (2 dedos)', 'info', 1300);
                } else if (activeTouchMax === 3) {
                    if (redo()) showToast('Rehacer (3 dedos)', 'info', 1300);
                }
            }
            if (isBrushMode || isLassoMode || isEraserMode || isBlurBrushMode || (isCloneMode && !isSettingCloneSource)) {
                canvas.isDrawingMode = true;
            }
        }
        isMultiTouchActive = false;
        isPinching = false;
        activeTouchMax = 0;
        tapStartTime = 0;
        tapInvalidated = false;
        tapStartPositions.clear();
    }
}

container.addEventListener('touchend', handleMultiTouchEnd);
container.addEventListener('touchcancel', handleMultiTouchEnd);

let isDraggingCamera = false, lastPosX = 0, lastPosY = 0;

canvas.on('mouse:down', function (opt) {
    if (isPinching || isMultiTouchActive) return;
    const pointer = canvas.getPointer(opt.e);
    currentMouseX = pointer.x; currentMouseY = pointer.y;

    if (opt.e.altKey === true || isPanMode || isSpacePanning) {
        isDraggingCamera = true;
        canvas.selection = false;
        canvas.discardActiveObject();
        lastPosX = opt.e.clientX ?? (opt.e.touches && opt.e.touches[0].clientX);
        lastPosY = opt.e.clientY ?? (opt.e.touches && opt.e.touches[0].clientY);
        canvas.defaultCursor = 'grabbing';
        return;
    }

    if (isEyedropperMode) {
        const e = opt.e;
        const rect = canvas.lowerCanvasEl.getBoundingClientRect();
        const clientX = e.clientX ?? (e.touches && e.touches[0].clientX);
        const clientY = e.clientY ?? (e.touches && e.touches[0].clientY);
        const x = (clientX - rect.left) * (canvas.lowerCanvasEl.width / rect.width);
        const y = (clientY - rect.top) * (canvas.lowerCanvasEl.height / rect.height);
        const p = canvas.lowerCanvasEl.getContext('2d', { willReadFrequently: true }).getImageData(x, y, 1, 1).data;
        if (p[3] === 0) applyGlobalColor('transparent');
        else applyGlobalColor('#' + ('000000' + ((p[0] << 16) | (p[1] << 8) | p[2]).toString(16)).slice(-6));
        isEyedropperMode = false;
        canvas.defaultCursor = 'default';
        const statusEl = document.getElementById('color-status');
        statusEl.textContent = 'Color';
        statusEl.style.color = '';
        return;
    }

    if (isCloneMode) {
        if (isSettingCloneSource) {
            cloneSource = { x: pointer.x, y: pointer.y };
            isSettingCloneSource = false;
            releaseCloneSnapshot();

            const originalVpt = canvas.viewportTransform.slice();
            canvas.setViewportTransform([1, 0, 0, 1, 0, 0]);
            cloneImageSnapshot = canvas.toCanvasElement(1);
            canvas.setViewportTransform(originalVpt);

            document.getElementById('clone-status').textContent = 'Clonar · Pintando';
            canvas.defaultCursor = 'default';
            myCloneBrush = new fabric.PatternBrush(canvas);
            const originalDown = myCloneBrush.onMouseDown.bind(myCloneBrush);
            myCloneBrush.onMouseDown = function (ptr, options) {
                if (isCloneMode && cloneImageSnapshot && !isCloneDeltaSet) {
                    cloneDeltaX = ptr.x - cloneSource.x;
                    cloneDeltaY = ptr.y - cloneSource.y;
                    isCloneDeltaSet = true;
                    const tempC = document.createElement('canvas');
                    tempC.width = canvas.width;
                    tempC.height = canvas.height;
                    tempC.getContext('2d').drawImage(cloneImageSnapshot, cloneDeltaX, cloneDeltaY, tempC.width, tempC.height);
                    this.source = tempC;
                }
                originalDown(ptr, options);
            };
            myCloneBrush.width = parseInt(document.getElementById('clone-size').value, 10);
            canvas.freeDrawingBrush = myCloneBrush;
            canvas.isDrawingMode = true;
        } else {
            isCloningActive = true;
        }
    }

    if (isCropMode && !cropRect) {
        isDrawingCrop = true;
        cropOrigX = pointer.x; cropOrigY = pointer.y;
        cropRect = new fabric.Rect({
            left: cropOrigX, top: cropOrigY, width: 0, height: 0,
            fill: 'rgba(38, 128, 235, 0.18)', stroke: '#2680eb', strokeWidth: 2,
            strokeDashArray: [5, 5], hasRotatingPoint: false, name: 'CropOverlay'
        });
        canvas.add(cropRect);
        canvas.setActiveObject(cropRect);
    }
});

canvas.on('mouse:move', function (opt) {
    if (isPinching || isMultiTouchActive) return;
    const pointer = canvas.getPointer(opt.e);
    currentMouseX = pointer.x; currentMouseY = pointer.y;
    if (infoCoords) infoCoords.textContent = `${Math.round(pointer.x)}, ${Math.round(pointer.y)}`;

    if (isDraggingCamera) {
        const e = opt.e;
        const clientX = e.clientX ?? (e.touches && e.touches[0].clientX);
        const clientY = e.clientY ?? (e.touches && e.touches[0].clientY);
        currentPanX += (clientX - lastPosX);
        currentPanY += (clientY - lastPosY);
        updateCamera();
        lastPosX = clientX; lastPosY = clientY;
        return;
    }

    if (isCloneMode && isCloningActive) canvas.requestRenderAll();
    if (!isCropMode || !isDrawingCrop || !cropRect) return;

    const w = pointer.x - cropOrigX;
    const h = pointer.y - cropOrigY;
    cropRect.set({
        left: w < 0 ? pointer.x : cropOrigX,
        top: h < 0 ? pointer.y : cropOrigY,
        width: Math.abs(w),
        height: Math.abs(h)
    });
    document.getElementById('crop-width').value = Math.round(Math.abs(w));
    document.getElementById('crop-height').value = Math.round(Math.abs(h));
    canvas.renderAll();
});

canvas.on('mouse:up', function () {
    if (isDraggingCamera) {
        isDraggingCamera = false;
        canvas.selection = !isPanMode && !isSpacePanning;
        canvas.defaultCursor = (isPanMode || isSpacePanning) ? 'grab' : 'default';
        return;
    }
    if (isCropMode && isDrawingCrop) {
        isDrawingCrop = false;
        cropRect.setCoords();
        canvas.defaultCursor = 'default';
    }
    if (isCloneMode) { isCloningActive = false; canvas.requestRenderAll(); }
    verticalGuide = null; horizontalGuide = null;
    canvas.requestRenderAll();
});

// ==========================================
// 11. MOTOR DE TRAZOS Y MÁSCARAS (SIN BASE64 INTERMEDIO)
// ==========================================
function captureLayerAndPathCanvases(targetLayer, path) {
    const originalVpt = canvas.viewportTransform.slice();
    const originalBg = canvas.backgroundColor;
    canvas.backgroundColor = 'transparent';
    canvas.setViewportTransform([1, 0, 0, 1, 0, 0]);
    const visibilityMap = new Map();
    canvas.getObjects().forEach(obj => {
        visibilityMap.set(obj, obj.visible);
        obj.visible = false;
    });

    let imgCanvas = null;
    let pathCanvas = null;
    try {
        if (targetLayer) {
            targetLayer.visible = true;
            imgCanvas = canvas.toCanvasElement(1);
            targetLayer.visible = false;
        }
        path.visible = true;
        canvas.add(path);
        pathCanvas = canvas.toCanvasElement(1);
        canvas.remove(path);
    } finally {
        canvas.backgroundColor = originalBg;
        canvas.getObjects().forEach(obj => obj.visible = visibilityMap.get(obj));
        canvas.setViewportTransform(originalVpt);
        canvas.renderAll();
    }
    return { imgCanvas, pathCanvas };
}

canvas.on('path:created', function (opt) {
    const path = opt.path;

    if (isBrushMode) {
        const size = parseInt(brushSizeInput.value, 10);
        const opacity = parseInt(brushOpacityInput.value, 10) / 100;
        const hardness = parseInt(brushHardnessInput.value, 10);
        const color = brushColorInput.value;

        if (hardness >= 99) {
            path.set({ stroke: color, opacity, name: 'Pincel' });
            canvas.discardActiveObject();
            canvas.renderAll();
            updateLayersPanel();
            updateInfoBar();
            saveHistory();
        } else {
            isMaskProcessing = true;
            const br = path.getBoundingRect(true, true);
            path.set({ stroke: color, opacity: 1 });
            const rawEl = path.toCanvasElement({ multiplier: 1 });
            canvas.remove(path);

            const blurPx = Math.max(0.5, ((100 - hardness) / 100) * Math.max(4, size * 0.45));
            const pad = Math.ceil(blurPx * 3 + 4);
            const softC = document.createElement('canvas');
            softC.width = rawEl.width + pad * 2;
            softC.height = rawEl.height + pad * 2;
            const sCtx = softC.getContext('2d');
            sCtx.filter = `blur(${blurPx.toFixed(1)}px)`;
            sCtx.drawImage(rawEl, pad, pad);
            releaseCanvas(rawEl);

            canvasToFabricImage(
                softC,
                {
                    left: br.left + br.width / 2,
                    top: br.top + br.height / 2,
                    originX: 'center',
                    originY: 'center',
                    opacity,
                    name: 'Pincel Suave'
                },
                (finalImg) => {
                    canvas.add(finalImg);
                    canvas.discardActiveObject();
                    canvas.isDrawingMode = true;
                    isMaskProcessing = false;
                    saveHistory();
                    updateLayersPanel();
                    updateInfoBar();
                    canvas.renderAll();
                }
            );
        }
    } else if (isCloneMode) {
        const hEl = document.getElementById('clone-hardness');
        const hardness = hEl ? parseInt(hEl.value, 10) : 100;
        if (hardness >= 99) {
            path.name = 'Clonación';
            updateLayersPanel();
            saveHistory();
        } else {
            if (!cloneImageSnapshot) return;
            isMaskProcessing = true;
            canvas.remove(path);
            path.set({ stroke: 'black', opacity: 1, fill: 'transparent' });

            const { pathCanvas } = captureLayerAndPathCanvases(null, path);
            const tempC = document.createElement('canvas');
            tempC.width = canvas.width;
            tempC.height = canvas.height;
            const ctx = tempC.getContext('2d');
            ctx.drawImage(cloneImageSnapshot, cloneDeltaX, cloneDeltaY, tempC.width, tempC.height);

            const blurPx = Math.max(0, (100 - hardness) / 4);
            const maskC = document.createElement('canvas');
            maskC.width = canvas.width;
            maskC.height = canvas.height;
            const mCtx = maskC.getContext('2d');
            if (blurPx > 0) mCtx.filter = `blur(${blurPx}px)`;
            mCtx.drawImage(pathCanvas, 0, 0, maskC.width, maskC.height);
            releaseCanvas(pathCanvas);

            ctx.globalCompositeOperation = 'destination-in';
            ctx.drawImage(maskC, 0, 0);
            releaseCanvas(maskC);

            canvasToFabricImage(
                tempC,
                { left: 0, top: 0, name: 'Clonación Suave' },
                (finalImg) => {
                    canvas.add(finalImg);
                    canvas.setActiveObject(finalImg);
                    canvas.isDrawingMode = true;
                    isMaskProcessing = false;
                    saveHistory();
                    updateLayersPanel();
                    canvas.renderAll();
                }
            );
        }
    } else if (isLassoMode || isEraserMode) {
        const targetLayer = isLassoMode ? lassoTarget : eraserTarget;
        if (!targetLayer) return;

        isMaskProcessing = true;
        canvas.remove(path);
        if (isLassoMode) path.set({ fill: 'black', stroke: 'transparent' });
        if (isEraserMode) path.set({ stroke: 'black', opacity: 1, fill: 'transparent' });

        const { imgCanvas, pathCanvas } = captureLayerAndPathCanvases(targetLayer, path);

        const tempC = document.createElement('canvas');
        tempC.width = canvas.width;
        tempC.height = canvas.height;
        const ctx = tempC.getContext('2d');
        ctx.drawImage(imgCanvas, 0, 0, tempC.width, tempC.height);
        releaseCanvas(imgCanvas);

        const hardnessEl = document.getElementById(isEraserMode ? 'eraser-hardness' : 'clone-hardness');
        const hardness = hardnessEl ? parseInt(hardnessEl.value, 10) : 100;
        const blurPx = isEraserMode ? Math.max(0, (100 - hardness) / 4) : 0;

        const maskC = document.createElement('canvas');
        maskC.width = canvas.width;
        maskC.height = canvas.height;
        const mCtx = maskC.getContext('2d');
        if (blurPx > 0) mCtx.filter = `blur(${blurPx}px)`;
        mCtx.drawImage(pathCanvas, 0, 0, maskC.width, maskC.height);
        releaseCanvas(pathCanvas);

        if (isEraserMode) ctx.globalCompositeOperation = 'destination-out';
        else {
            const mode = document.getElementById('lasso-mode').value;
            ctx.globalCompositeOperation = (mode === 'invert') ? 'destination-out' : 'destination-in';
        }
        ctx.drawImage(maskC, 0, 0);
        releaseCanvas(maskC);

        canvasToFabricImage(
            tempC,
            {
                left: 0,
                top: 0,
                name: targetLayer.name,
                opacity: targetLayer.opacity,
                globalCompositeOperation: targetLayer.globalCompositeOperation
            },
            (finalImg) => {
                const zIndex = canvas.getObjects().indexOf(targetLayer);
                canvas.remove(targetLayer);
                canvas.insertAt(finalImg, Math.max(0, zIndex), false);
                canvas.setActiveObject(finalImg);
                if (isLassoMode) resetToSelectTool();
                else if (isEraserMode) { eraserTarget = finalImg; canvas.isDrawingMode = true; }
                isMaskProcessing = false;
                saveHistory();
                updateLayersPanel();
                canvas.renderAll();
            }
        );
    } else if (isBlurBrushMode) {
        const targetLayer = blurBrushTarget;
        if (!targetLayer) return;

        isMaskProcessing = true;
        canvas.remove(path);
        path.set({ stroke: 'black', opacity: 1, fill: 'transparent' });

        const { imgCanvas, pathCanvas } = captureLayerAndPathCanvases(targetLayer, path);

        const tempC = document.createElement('canvas');
        tempC.width = canvas.width;
        tempC.height = canvas.height;
        const ctx = tempC.getContext('2d');
        ctx.drawImage(imgCanvas, 0, 0, tempC.width, tempC.height);

        const blurC = document.createElement('canvas');
        blurC.width = canvas.width;
        blurC.height = canvas.height;
        const blurCtx = blurC.getContext('2d');
        const intensity = parseInt(document.getElementById('blur-brush-intensity').value, 10);
        blurCtx.filter = `blur(${intensity}px)`;
        blurCtx.drawImage(imgCanvas, 0, 0, blurC.width, blurC.height);
        releaseCanvas(imgCanvas);

        blurCtx.filter = 'none';
        blurCtx.globalCompositeOperation = 'destination-in';
        blurCtx.drawImage(pathCanvas, 0, 0, blurC.width, blurC.height);
        releaseCanvas(pathCanvas);

        ctx.globalCompositeOperation = 'source-over';
        ctx.drawImage(blurC, 0, 0);
        releaseCanvas(blurC);

        canvasToFabricImage(
            tempC,
            {
                left: 0,
                top: 0,
                name: targetLayer.name,
                opacity: targetLayer.opacity,
                globalCompositeOperation: targetLayer.globalCompositeOperation
            },
            (finalImg) => {
                const zIndex = canvas.getObjects().indexOf(targetLayer);
                canvas.remove(targetLayer);
                canvas.insertAt(finalImg, Math.max(0, zIndex), false);
                canvas.setActiveObject(finalImg);
                blurBrushTarget = finalImg;
                canvas.isDrawingMode = true;
                isMaskProcessing = false;
                saveHistory();
                updateLayersPanel();
                canvas.renderAll();
            }
        );
    }
});

// ==========================================
// 12. GUÍAS MAGNÉTICAS Y PREVIEW AL AJUSTAR SLIDERS
// ==========================================
const snapZone = 10;
let verticalGuide = null;
let horizontalGuide = null;

canvas.on('object:moving', function (opt) {
    const obj = opt.target;
    const canvasW = canvas.width, canvasH = canvas.height;
    const centerX = canvasW / 2, centerY = canvasH / 2;
    const objCenter = obj.getCenterPoint();
    const objLeft = objCenter.x - (obj.getScaledWidth() / 2);
    const objRight = objCenter.x + (obj.getScaledWidth() / 2);
    const objTop = objCenter.y - (obj.getScaledHeight() / 2);
    const objBottom = objCenter.y + (obj.getScaledHeight() / 2);

    verticalGuide = null; horizontalGuide = null;

    if (Math.abs(objCenter.x - centerX) < snapZone) { obj.set({ left: obj.left - (objCenter.x - centerX) }); verticalGuide = centerX; }
    else if (Math.abs(objLeft) < snapZone) { obj.set({ left: obj.left - objLeft }); verticalGuide = 0; }
    else if (Math.abs(objRight - canvasW) < snapZone) { obj.set({ left: obj.left - (objRight - canvasW) }); verticalGuide = canvasW; }

    if (Math.abs(objCenter.y - centerY) < snapZone) { obj.set({ top: obj.top - (objCenter.y - centerY) }); horizontalGuide = centerY; }
    else if (Math.abs(objTop) < snapZone) { obj.set({ top: obj.top - objTop }); horizontalGuide = 0; }
    else if (Math.abs(objBottom - canvasH) < snapZone) { obj.set({ top: obj.top - (objBottom - canvasH) }); horizontalGuide = canvasH; }
});

canvas.on('after:render', function (opt) {
    const ctx = opt.ctx;
    if (!ctx) return;

    if (verticalGuide !== null || horizontalGuide !== null) {
        ctx.save();
        ctx.strokeStyle = '#ff2eb2';
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 4]);
        if (verticalGuide !== null) { ctx.beginPath(); ctx.moveTo(verticalGuide, 0); ctx.lineTo(verticalGuide, canvas.height); ctx.stroke(); }
        if (horizontalGuide !== null) { ctx.beginPath(); ctx.moveTo(0, horizontalGuide); ctx.lineTo(canvas.width, horizontalGuide); ctx.stroke(); }
        ctx.restore();
    }

    ctx.save();
    const vpt = canvas.viewportTransform;

    if (showBrushPreview || showEraserPreview || showClonePreview || showBlurPreview) {
        const centerX = (canvas.width / 2 - vpt[4]) / vpt[0];
        const centerY = (canvas.height / 2 - vpt[5]) / vpt[3];

        const radiusId = showBrushPreview ? 'brush-size' : (showEraserPreview ? 'eraser-size' : (showBlurPreview ? 'blur-brush-size' : 'clone-size'));
        const radiusColor = showBrushPreview ? brushColorInput.value : (showEraserPreview ? '#e34850' : '#2680eb');
        const radius = parseInt(document.getElementById(radiusId).value, 10) / 2;

        ctx.beginPath();
        ctx.arc(centerX, centerY, radius, 0, 2 * Math.PI);
        ctx.strokeStyle = radiusColor;
        ctx.lineWidth = 2 / vpt[0];
        ctx.setLineDash([3, 3]);
        ctx.stroke();

        if (!showBlurPreview) {
            const hardnessId = showBrushPreview ? 'brush-hardness' : (showEraserPreview ? 'eraser-hardness' : 'clone-hardness');
            const hardness = parseInt(document.getElementById(hardnessId).value, 10);
            const innerRadius = radius * (hardness / 100);
            if (hardness < 100 && innerRadius > 0) {
                ctx.beginPath();
                ctx.arc(centerX, centerY, innerRadius, 0, 2 * Math.PI);
                ctx.strokeStyle = radiusColor;
                ctx.lineWidth = 1 / vpt[0];
                ctx.setLineDash([1, 4]);
                ctx.stroke();
            }
        }
    }

    if (isCloneMode && isCloningActive && isCloneDeltaSet) {
        const sourceX = currentMouseX - cloneDeltaX;
        const sourceY = currentMouseY - cloneDeltaY;
        const radius = parseInt(document.getElementById('clone-size').value, 10) / 2;
        ctx.beginPath();
        ctx.arc(sourceX, sourceY, radius, 0, 2 * Math.PI);
        ctx.strokeStyle = 'rgba(38, 128, 235, 0.85)';
        ctx.lineWidth = 2 / vpt[0];
        ctx.setLineDash([4, 4]);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(sourceX - 5 / vpt[0], sourceY); ctx.lineTo(sourceX + 5 / vpt[0], sourceY);
        ctx.moveTo(sourceX, sourceY - 5 / vpt[0]); ctx.lineTo(sourceX, sourceY + 5 / vpt[0]);
        ctx.setLineDash([]);
        ctx.stroke();
    }
    ctx.restore();
});

// ==========================================
// 13. MOTOR DE AUTO-MEJORA INTELIGENTE
// ==========================================
document.getElementById('tool-enhance').addEventListener('click', () => {
    const obj = canvas.getActiveObject();
    if (!obj || obj.type !== 'image') return showToast('Selecciona primero una capa de imagen.', 'error');
    if (!guardUnlocked(obj)) return;

    const sampleSize = 100;
    const tempCanvas = obj.toCanvasElement({ multiplier: sampleSize / Math.max(obj.width, obj.height) });
    const imgData = tempCanvas.getContext('2d').getImageData(0, 0, tempCanvas.width, tempCanvas.height).data;
    releaseCanvas(tempCanvas);

    let totalLuminance = 0, minL = 255, maxL = 0;
    const count = imgData.length / 4;

    for (let i = 0; i < imgData.length; i += 4) {
        const l = 0.2126 * imgData[i] + 0.7152 * imgData[i + 1] + 0.0722 * imgData[i + 2];
        totalLuminance += l;
        if (l < minL) minL = l;
        if (l > maxL) maxL = l;
    }

    const avgLuminance = totalLuminance / count;
    const currentRange = maxL - minL;
    let brightnessAdjust = 0;
    if (avgLuminance < 100) brightnessAdjust = ((100 - avgLuminance) / 255) * 0.35;
    else if (avgLuminance > 160) brightnessAdjust = ((160 - avgLuminance) / 255) * 0.2;

    let contrastAdjust = 0.08 + (currentRange < 180 ? ((180 - currentRange) / 255) * 0.3 : 0);

    obj.filters = obj.filters.filter(f => f.type !== 'Brightness' && f.type !== 'Contrast' && f.type !== 'Saturation');
    if (brightnessAdjust !== 0) obj.filters.push(new fabric.Image.filters.Brightness({ brightness: brightnessAdjust }));
    obj.filters.push(new fabric.Image.filters.Contrast({ contrast: contrastAdjust }));
    obj.filters.push(new fabric.Image.filters.Saturation({ saturation: 0.12 }));

    obj.applyFilters();
    canvas.renderAll();
    syncSlidersFromActiveObject();
    updateLayersPanel();
    saveHistory();
    showToast('Auto-mejora aplicada.', 'info');
});

// ==========================================
// 14. DUPLICAR RESOLUCIÓN (UPSCALING X2)
// ==========================================
document.getElementById('tool-upscale').addEventListener('click', () => {
    const obj = canvas.getActiveObject();
    if (!obj || obj.type !== 'image') return showToast('Selecciona primero una capa de imagen.', 'error');
    if (!guardUnlocked(obj)) return;

    const originalEl = obj._element;
    const targetWidth = originalEl.width * 2;
    const targetHeight = originalEl.height * 2;

    if (isIOS && (targetWidth > MAX_IOS_CANVAS_DIM || targetHeight > MAX_IOS_CANVAS_DIM)) {
        return showToast(`Supera el límite seguro en iOS (${MAX_IOS_CANVAS_DIM} px). Recorta antes o usa escritorio.`, 'error', 4000);
    }

    const offscreenCanvas = document.createElement('canvas');
    offscreenCanvas.width = targetWidth;
    offscreenCanvas.height = targetHeight;
    const ctx = offscreenCanvas.getContext('2d');
    if (!ctx) {
        releaseCanvas(offscreenCanvas);
        return showToast('Memoria gráfica insuficiente para duplicar la resolución.', 'error');
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(originalEl, 0, 0, targetWidth, targetHeight);

    const zIndex = canvas.getObjects().indexOf(obj);
    const baseName = obj.name || 'Foto';
    const prevFilters = obj.filters ? [...obj.filters] : [];
    isHistoryProcessing = true;

    canvasToFabricImage(
        offscreenCanvas,
        {
            left: obj.left,
            top: obj.top,
            angle: obj.angle,
            originX: obj.originX,
            originY: obj.originY,
            opacity: obj.opacity,
            globalCompositeOperation: obj.globalCompositeOperation,
            name: baseName.includes('(x2 Res)') ? baseName : `${baseName} (x2 Res)`,
            scaleX: obj.scaleX / 2,
            scaleY: obj.scaleY / 2
        },
        (newImg) => {
            if (prevFilters.length > 0) {
                newImg.filters = prevFilters;
                newImg.applyFilters();
            }
            canvas.remove(obj);
            canvas.insertAt(newImg, Math.max(0, zIndex), false);
            canvas.setActiveObject(newImg);
            isHistoryProcessing = false;
            saveHistory();
            updateLayersPanel();
            updateInfoBar();
            syncPropertiesPanel();
            canvas.renderAll();
            showToast(`Resolución duplicada a ${targetWidth} × ${targetHeight} px.`, 'info');
        },
        () => {
            isHistoryProcessing = false;
            showToast('No se pudo duplicar la resolución (memoria insuficiente).', 'error');
        }
    );
});

// ==========================================
// 15. BARRA DE ESTADO E INFORMACIÓN
// ==========================================
const infoCanvasSize = document.getElementById('info-canvas-size');
const infoLayerSize = document.getElementById('info-layer-size');
const mobileCanvasSize = document.getElementById('mobile-canvas-size');

function updateInfoBar() {
    const sizeText = `${Math.round(canvas.width)} × ${Math.round(canvas.height)} px`;
    if (infoCanvasSize) infoCanvasSize.textContent = sizeText;
    if (mobileCanvasSize) mobileCanvasSize.textContent = `${Math.round(canvas.width)}×${Math.round(canvas.height)}`;

    const activeObj = canvas.getActiveObject();
    if (infoLayerSize) {
        if (activeObj && activeObj.name !== 'CropOverlay') {
            infoLayerSize.textContent = `${Math.round(activeObj.getScaledWidth())} × ${Math.round(activeObj.getScaledHeight())} px`;
        } else {
            infoLayerSize.textContent = '-';
        }
    }
}

['selection:created', 'selection:updated', 'selection:cleared', 'object:scaling', 'object:modified']
    .forEach(ev => canvas.on(ev, updateInfoBar));
updateInfoBar();

// ==========================================
// 16. CONTROL NUMÉRICO DEL LIENZO (CROP)
// ==========================================
function updateCropRectFromInputs() {
    if (!isCropMode) return;
    const w = parseInt(document.getElementById('crop-width').value, 10) || 0;
    const h = parseInt(document.getElementById('crop-height').value, 10) || 0;
    if (w <= 0 || h <= 0) return;

    if (!cropRect) {
        cropRect = new fabric.Rect({
            fill: 'rgba(38, 128, 235, 0.18)', stroke: '#2680eb', strokeWidth: 2,
            strokeDashArray: [5, 5], hasRotatingPoint: false, name: 'CropOverlay'
        });
        canvas.add(cropRect);
    }
    cropRect.set({ left: (canvas.width - w) / 2, top: (canvas.height - h) / 2, width: w, height: h });
    cropRect.setCoords();
    canvas.setActiveObject(cropRect);
    canvas.renderAll();
}

document.getElementById('crop-width').addEventListener('input', updateCropRectFromInputs);
document.getElementById('crop-height').addEventListener('input', updateCropRectFromInputs);
canvas.on('object:scaling', function (opt) {
    if (isCropMode && opt.target && opt.target.name === 'CropOverlay') {
        document.getElementById('crop-width').value = Math.round(opt.target.getScaledWidth());
        document.getElementById('crop-height').value = Math.round(opt.target.getScaledHeight());
    }
});

// ==========================================
// 17. FILTROS AVANZADOS Y VISTA ANTES / DESPUÉS
// ==========================================
const MANAGED_FILTER_TYPES = ['Brightness', 'Contrast', 'Gamma', 'Saturation', 'Vibrance', 'HueRotation', 'Blur'];

function isSharpenFilter(f) {
    return f && f.type === 'Convolute' && Array.isArray(f.matrix) && f.matrix.length === 9 && f.matrix[1] < 0;
}

function updateFilterReadouts() {
    const b = parseFloat(document.getElementById('filter-brightness').value);
    const c = parseFloat(document.getElementById('filter-contrast').value);
    const g = parseFloat(document.getElementById('filter-gamma').value);
    const s = parseFloat(document.getElementById('filter-saturation').value);
    const v = parseFloat(document.getElementById('filter-vibrance').value);
    const h = parseFloat(document.getElementById('filter-hue').value);
    const sh = parseFloat(document.getElementById('filter-sharpen').value);
    const bl = parseFloat(document.getElementById('filter-blur').value);
    const op = parseFloat(document.getElementById('filter-opacity').value);

    document.getElementById('filter-brightness-val').textContent = Math.round(b * 100);
    document.getElementById('filter-contrast-val').textContent = Math.round(c * 100);
    document.getElementById('filter-gamma-val').textContent = g.toFixed(2);
    document.getElementById('filter-saturation-val').textContent = Math.round(s * 100);
    document.getElementById('filter-vibrance-val').textContent = Math.round(v * 100);
    document.getElementById('filter-hue-val').textContent = `${Math.round(h * 180)}°`;
    document.getElementById('filter-sharpen-val').textContent = `${Math.round(sh * 100)}%`;
    document.getElementById('filter-blur-val').textContent = `${Math.round(bl * 100)}%`;
    document.getElementById('filter-opacity-val').textContent = `${Math.round(op * 100)}%`;
}

function applyFiltersToActiveObject() {
    const obj = canvas.getActiveObject();
    if (!obj || obj.type !== 'image' || obj.locked) return;

    const brightnessVal = parseFloat(document.getElementById('filter-brightness').value);
    const contrastVal = parseFloat(document.getElementById('filter-contrast').value);
    const gammaVal = parseFloat(document.getElementById('filter-gamma').value);
    const saturationVal = parseFloat(document.getElementById('filter-saturation').value);
    const vibranceVal = parseFloat(document.getElementById('filter-vibrance').value);
    const hueVal = parseFloat(document.getElementById('filter-hue').value);
    const sharpenVal = parseFloat(document.getElementById('filter-sharpen').value);
    const blurVal = parseFloat(document.getElementById('filter-blur').value);
    const opacityVal = parseFloat(document.getElementById('filter-opacity').value);

    updateFilterReadouts();

    obj.filters = obj.filters.filter(f => !MANAGED_FILTER_TYPES.includes(f.type) && !isSharpenFilter(f));

    if (brightnessVal !== 0) obj.filters.push(new fabric.Image.filters.Brightness({ brightness: brightnessVal }));
    if (contrastVal !== 0) obj.filters.push(new fabric.Image.filters.Contrast({ contrast: contrastVal }));
    if (Math.abs(gammaVal - 1) > 0.005) obj.filters.push(new fabric.Image.filters.Gamma({ gamma: [gammaVal, gammaVal, gammaVal] }));
    if (saturationVal !== 0) obj.filters.push(new fabric.Image.filters.Saturation({ saturation: saturationVal }));
    if (vibranceVal !== 0) obj.filters.push(new fabric.Image.filters.Vibrance({ vibrance: vibranceVal }));
    if (hueVal !== 0) obj.filters.push(new fabric.Image.filters.HueRotation({ rotation: hueVal }));
    if (sharpenVal > 0) {
        obj.filters.push(new fabric.Image.filters.Convolute({
            matrix: [0, -sharpenVal, 0, -sharpenVal, 1 + 4 * sharpenVal, -sharpenVal, 0, -sharpenVal, 0]
        }));
    }
    if (blurVal > 0) obj.filters.push(new fabric.Image.filters.Blur({ blur: blurVal }));

    obj.set('opacity', opacityVal);
    obj.applyFilters();
    syncLayerHeaderControls();
    canvas.renderAll();
}

const filterSliders = [
    'filter-brightness', 'filter-contrast', 'filter-gamma',
    'filter-saturation', 'filter-vibrance', 'filter-hue',
    'filter-sharpen', 'filter-blur', 'filter-opacity'
];
filterSliders.forEach(id => {
    document.getElementById(id).addEventListener('input', applyFiltersToActiveObject);
    document.getElementById(id).addEventListener('change', () => {
        updateLayersPanel();
        saveHistory();
    });
});

function syncSlidersFromActiveObject() {
    const obj = canvas.getActiveObject();
    if (!obj || obj.type !== 'image') return;
    let b = 0, c = 0, g = 1, s = 0, v = 0, h = 0, sh = 0, bl = 0;

    (obj.filters || []).forEach(f => {
        if (f.type === 'Brightness') b = f.brightness;
        else if (f.type === 'Contrast') c = f.contrast;
        else if (f.type === 'Gamma' && Array.isArray(f.gamma)) g = f.gamma[0] ?? 1;
        else if (f.type === 'Saturation') s = f.saturation;
        else if (f.type === 'Vibrance') v = f.vibrance;
        else if (f.type === 'HueRotation') h = f.rotation;
        else if (isSharpenFilter(f)) sh = Math.abs(f.matrix[1]);
        else if (f.type === 'Blur') bl = f.blur;
    });

    document.getElementById('filter-brightness').value = b;
    document.getElementById('filter-contrast').value = c;
    document.getElementById('filter-gamma').value = g;
    document.getElementById('filter-saturation').value = s;
    document.getElementById('filter-vibrance').value = v;
    document.getElementById('filter-hue').value = h;
    document.getElementById('filter-sharpen').value = sh;
    document.getElementById('filter-blur').value = bl;
    document.getElementById('filter-opacity').value = obj.opacity ?? 1;
    updateFilterReadouts();
}

canvas.on('selection:created', syncSlidersFromActiveObject);
canvas.on('selection:updated', syncSlidersFromActiveObject);

// Comparador Antes / Después (mantener pulsado)
const btnFilterCompare = document.getElementById('btn-filter-compare');
let compareBackup = null;

function startBeforeAfterPreview(e) {
    const obj = canvas.getActiveObject();
    if (!obj || obj.type !== 'image' || compareBackup) return;
    e.preventDefault();
    if (btnFilterCompare.setPointerCapture) {
        try { btnFilterCompare.setPointerCapture(e.pointerId); } catch {}
    }
    compareBackup = {
        obj,
        filters: [...(obj.filters || [])],
        opacity: obj.opacity
    };
    obj.filters = [];
    obj.set('opacity', 1);
    obj.applyFilters();
    canvas.renderAll();
    btnFilterCompare.classList.add('comparing');
    btnFilterCompare.querySelector('span').textContent = 'Viendo original';
}

function endBeforeAfterPreview() {
    if (!compareBackup) return;
    const { obj, filters, opacity } = compareBackup;
    compareBackup = null;
    obj.filters = filters;
    obj.set('opacity', opacity);
    obj.applyFilters();
    canvas.renderAll();
    btnFilterCompare.classList.remove('comparing');
    btnFilterCompare.querySelector('span').textContent = 'Original';
}

btnFilterCompare.addEventListener('pointerdown', startBeforeAfterPreview);
btnFilterCompare.addEventListener('pointerup', endBeforeAfterPreview);
btnFilterCompare.addEventListener('pointercancel', endBeforeAfterPreview);
btnFilterCompare.addEventListener('lostpointercapture', endBeforeAfterPreview);

document.getElementById('btn-reset-filters').addEventListener('click', () => {
    const obj = canvas.getActiveObject();
    if (!obj || obj.type !== 'image' || !guardUnlocked(obj)) return;
    document.getElementById('filter-brightness').value = 0;
    document.getElementById('filter-contrast').value = 0;
    document.getElementById('filter-gamma').value = 1;
    document.getElementById('filter-saturation').value = 0;
    document.getElementById('filter-vibrance').value = 0;
    document.getElementById('filter-hue').value = 0;
    document.getElementById('filter-sharpen').value = 0;
    document.getElementById('filter-blur').value = 0;
    document.getElementById('filter-opacity').value = 1;
    updateFilterReadouts();

    obj.filters = [];
    obj.set('opacity', 1);
    obj.applyFilters();
    canvas.renderAll();
    updateLayersPanel();
    saveHistory();
});

document.getElementById('tool-filters').addEventListener('click', () => {
    const obj = canvas.getActiveObject();
    if (!obj || obj.type !== 'image') return showToast('Selecciona primero una capa de imagen.', 'error');
    if (!guardUnlocked(obj)) return;
    closeAllTools();
    setActiveUI('tool-filters');
    showContextBar('tool-filters-bar');
    syncSlidersFromActiveObject();
});

function applyQuickFilter(filterClass) {
    const obj = canvas.getActiveObject();
    if (!obj || obj.type !== 'image' || !guardUnlocked(obj)) return;
    const idx = obj.filters.findIndex(f => f instanceof filterClass);
    if (idx > -1) obj.filters.splice(idx, 1);
    else obj.filters.push(new filterClass());
    obj.applyFilters();
    canvas.renderAll();
    updateLayersPanel();
    saveHistory();
}

document.getElementById('btn-filter-gray').addEventListener('click', () => applyQuickFilter(fabric.Image.filters.Grayscale));
document.getElementById('btn-filter-sepia').addEventListener('click', () => applyQuickFilter(fabric.Image.filters.Sepia));
document.getElementById('btn-filter-invert').addEventListener('click', () => applyQuickFilter(fabric.Image.filters.Invert));

// ==========================================
// 18. IA: ELIMINAR FONDO (CARGA DIFERIDA)
// ==========================================
let aiSegmenter = null;

document.getElementById('tool-ai').addEventListener('click', async () => {
    const obj = canvas.getActiveObject();
    if (!obj || obj.type !== 'image') return showToast('Selecciona primero una capa de imagen para quitar el fondo.', 'error');
    if (!guardUnlocked(obj)) return;

    const btnAi = document.getElementById('tool-ai');
    let tempC = null;
    let resizeMaskC = null;

    try {
        btnAi.classList.add('is-loading');
        document.body.style.cursor = 'wait';
        showToast('Cargando motor de IA...', 'info', 0);

        if (!window.transformers) {
            const module = await import('https://cdn.jsdelivr.net/npm/@xenova/transformers@2.16.0');
            module.env.allowLocalModels = false;
            window.transformers = module;
        }
        if (!aiSegmenter) {
            showToast('Descargando modelo MODNet (solo la primera vez)...', 'info', 0);
            aiSegmenter = await window.transformers.pipeline('image-segmentation', 'Xenova/modnet');
        }

        showToast('Recortando fondo...', 'info', 0);
        const originalEl = obj._element;
        tempC = document.createElement('canvas');
        tempC.width = originalEl.width;
        tempC.height = originalEl.height;
        const ctx = tempC.getContext('2d');
        ctx.drawImage(originalEl, 0, 0);

        const result = await aiSegmenter(tempC.toDataURL('image/png'));
        const maskImage = Array.isArray(result) ? result[0].mask : (result.mask || result);
        const maskCanvas = maskImage.toCanvas();

        const imgData = ctx.getImageData(0, 0, tempC.width, tempC.height);
        resizeMaskC = document.createElement('canvas');
        resizeMaskC.width = tempC.width; resizeMaskC.height = tempC.height;
        const maskCtx = resizeMaskC.getContext('2d');
        maskCtx.drawImage(maskCanvas, 0, 0, tempC.width, tempC.height);
        const maskPixels = maskCtx.getImageData(0, 0, tempC.width, tempC.height);
        releaseCanvas(resizeMaskC);
        resizeMaskC = null;
        if (maskCanvas instanceof HTMLCanvasElement) releaseCanvas(maskCanvas);

        for (let i = 0; i < imgData.data.length; i += 4) {
            imgData.data[i + 3] = maskPixels.data[i];
        }
        ctx.putImageData(imgData, 0, 0);

        const zIndex = canvas.getObjects().indexOf(obj);
        const baseName = obj.name || 'Foto';
        const prevFilters = obj.filters ? [...obj.filters] : [];
        const outCanvas = tempC;
        tempC = null;
        isHistoryProcessing = true;

        canvasToFabricImage(
            outCanvas,
            {
                left: obj.left,
                top: obj.top,
                scaleX: obj.scaleX,
                scaleY: obj.scaleY,
                angle: obj.angle,
                originX: obj.originX,
                originY: obj.originY,
                opacity: obj.opacity,
                globalCompositeOperation: obj.globalCompositeOperation,
                name: baseName.includes('(Sin Fondo)') ? baseName : `${baseName} (Sin Fondo)`
            },
            (newImg) => {
                if (prevFilters.length > 0) {
                    newImg.filters = prevFilters;
                    newImg.applyFilters();
                }
                canvas.remove(obj);
                canvas.insertAt(newImg, Math.max(0, zIndex), false);
                canvas.setActiveObject(newImg);
                isHistoryProcessing = false;
                saveHistory();
                updateLayersPanel();
                updateInfoBar();
                syncPropertiesPanel();
                canvas.renderAll();
                showToast('Fondo eliminado correctamente.', 'info');
            },
            () => {
                isHistoryProcessing = false;
                showToast('No se pudo cargar el recorte de IA (memoria insuficiente).', 'error');
            }
        );
    } catch (error) {
        console.error('Error en IA:', error);
        hideToast();
        showToast('Error al procesar con IA: ' + error.message, 'error', 4500);
    } finally {
        releaseCanvas(tempC);
        releaseCanvas(resizeMaskC);
        btnAi.classList.remove('is-loading');
        document.body.style.cursor = 'default';
    }
});

// ==========================================
// 19. PANTALLA DE BIENVENIDA Y RECUPERACIÓN DE SESIÓN
// ==========================================
const welcomeOverlay = document.getElementById('welcome-overlay');
const welcomeRestoreWrap = document.getElementById('welcome-restore-wrap');
const welcomeRestoreMeta = document.getElementById('welcome-restore-meta');
let cachedAutosaveRecord = null;

document.getElementById('welcome-import').addEventListener('click', () => {
    welcomeOverlay.style.display = 'none';
    isBootstrapped = true;
    document.getElementById('fileInput').click();
});

document.getElementById('welcome-empty').addEventListener('click', () => {
    openNewDocModal();
});

document.getElementById('welcome-open-project').addEventListener('click', () => {
    document.getElementById('projectFileInput').click();
});

document.getElementById('welcome-restore').addEventListener('click', () => {
    if (cachedAutosaveRecord) {
        loadProjectPayload(cachedAutosaveRecord, 'Sesión autoguardada restaurada.');
    }
});

document.getElementById('welcome-discard-autosave').addEventListener('click', async () => {
    await clearAutosaveRecord();
    cachedAutosaveRecord = null;
    welcomeRestoreWrap.classList.remove('visible');
    showToast('Sesión autoguardada eliminada.', 'info');
});

// Comprueba si hay sesión previa en IndexedDB al arrancar
(async function initApp() {
    saveHistory(false);
    updateLayersPanel();
    syncSelectQuickButtons();
    syncPropertiesPanel();
    updateFilterReadouts();
    renderHistoryPanel();

    const saved = await readAutosaveRecord();
    if (saved && saved.json) {
        cachedAutosaveRecord = saved;
        const layersTxt = saved.layerCount === 1 ? '1 capa' : `${saved.layerCount || 0} capas`;
        welcomeRestoreMeta.textContent = `${saved.projectName || 'Sin título'} · ${saved.width}×${saved.height} px · ${layersTxt} · ${formatRelativeTime(saved.updatedAt)}`;
        welcomeRestoreWrap.classList.add('visible');
    }
})();