// ==========================================
// 1. CONFIGURACIÓN BASE Y UTILIDADES UI
// ==========================================
if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(e => console.error(e)));
}

const $ = (id) => document.getElementById(id);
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
    'name', 'globalCompositeOperation', 'locked', 'selectable', 'evented',
    'hasControls', 'lockMovementX', 'lockMovementY', 'lockScalingX', 'lockScalingY', 'lockRotation'
];

const BLEND_MODE_LABELS = {
    'source-over': 'Normal', 'multiply': 'Multiplicar', 'screen': 'Trama', 'overlay': 'Superponer',
    'darken': 'Oscurecer', 'lighten': 'Aclarar', 'color-dodge': 'Sobreexponer', 'color-burn': 'Subexponer',
    'hard-light': 'Luz fuerte', 'soft-light': 'Luz suave', 'difference': 'Diferencia', 'exclusion': 'Exclusión',
    'hue': 'Tono', 'saturation': 'Saturación', 'color': 'Color', 'luminosity': 'Luminosidad'
};

const ICONS = {
    grip: '<svg class="ico ico-sm" viewBox="0 0 24 24"><circle cx="9" cy="6" r="1.2" fill="currentColor" stroke="none"/><circle cx="15" cy="6" r="1.2" fill="currentColor" stroke="none"/><circle cx="9" cy="12" r="1.2" fill="currentColor" stroke="none"/><circle cx="15" cy="12" r="1.2" fill="currentColor" stroke="none"/><circle cx="9" cy="18" r="1.2" fill="currentColor" stroke="none"/><circle cx="15" cy="18" r="1.2" fill="currentColor" stroke="none"/></svg>',
    lock: '<svg class="ico ico-sm" viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',
    unlock: '<svg class="ico ico-sm" viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.6-1.7"/></svg>',
    eye: '<svg class="ico ico-sm" viewBox="0 0 24 24"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>',
    eyeOff: '<svg class="ico ico-sm" viewBox="0 0 24 24"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/></svg>',
    image: '<svg class="ico ico-sm" viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>',
    text: '<svg class="ico ico-sm" viewBox="0 0 24 24"><polyline points="4 7 4 4 20 4 20 7"/><line x1="9" y1="20" x2="15" y2="20"/><line x1="12" y1="4" x2="12" y2="20"/></svg>',
    shape: '<svg class="ico ico-sm" viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="2"/></svg>',
    group: '<svg class="ico ico-sm" viewBox="0 0 24 24"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>',
	chevronRight: '<svg class="ico ico-sm" viewBox="0 0 24 24"><polyline points="9 18 15 12 9 6"/></svg>',
    edit: '<svg class="ico ico-sm" viewBox="0 0 24 24"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>',
	chevronUp: '<svg class="ico ico-sm" viewBox="0 0 24 24"><polyline points="18 15 12 9 6 15"/></svg>',
    chevronDown: '<svg class="ico ico-sm" viewBox="0 0 24 24"><polyline points="6 9 12 15 18 9"/></svg>',
	extract: '<svg class="ico ico-sm" viewBox="0 0 24 24"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>'
};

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

let currentProjectName = 'Sin título';
const projectNameLabel = $('project-name-label');
const autosaveIndicator = $('autosave-indicator');
const panelLayers = $('panel-layers');
const mobileBackdrop = $('mobile-sheet-backdrop');
const btnToggleLayers = $('btnToggleLayers');
const btnUndo = $('btnUndo');
const btnRedo = $('btnRedo');
const contextBar = $('context-bar');
const statusToast = $('status-toast');
const fileDropdown = $('file-dropdown');
const viewDropdown = $('view-dropdown');
const exportDropdown = $('export-dropdown');
const welcomeOverlay = $('welcome-overlay');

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
    return (name || 'prophoto').trim().replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, '_').slice(0, 80) || 'prophoto';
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

let toastTimer = null;
function showToast(message, type = 'info', duration = 2600) {
    clearTimeout(toastTimer);
    statusToast.textContent = message;
    statusToast.className = `visible ${type}`;
    if (duration > 0) toastTimer = setTimeout(() => statusToast.classList.remove('visible'), duration);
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
    } catch { return fallback; }
}

function hexToRgba(hex, alpha = 1) {
    const clean = toHexColor(hex, '#2680eb').replace('#', '');
    return `rgba(${parseInt(clean.slice(0, 2), 16)}, ${parseInt(clean.slice(2, 4), 16)}, ${parseInt(clean.slice(4, 6), 16)}, ${alpha})`;
}

const isEditableSingleLayer = (obj) => !!obj && obj.name !== 'CropOverlay' && obj.type !== 'activeSelection';
const isAnyModalOpen = () => !!document.querySelector('.modal-backdrop.open');

function guardUnlocked(obj) {
    if (obj && obj.locked) {
        showToast('La capa está bloqueada. Desbloquéala desde el panel de Capas.', 'error');
        return false;
    }
    return true;
}

function releaseCanvas(c) {
    if (!c) return;
    try {
        const ctx = c.getContext && c.getContext('2d');
        if (ctx) ctx.clearRect(0, 0, 1, 1);
        c.width = 0;
        c.height = 0;
    } catch {}
}

function disposeFabricObjectResources(obj) {
    if (!obj) return;
    try {
        if (typeof obj.getObjects === 'function') obj.getObjects().forEach(disposeFabricObjectResources);
        if (obj.cacheKey && fabric.filterBackend && typeof fabric.filterBackend.evictCachesForKey === 'function') {
            fabric.filterBackend.evictCachesForKey(obj.cacheKey);
            fabric.filterBackend.evictCachesForKey(`${obj.cacheKey}_filtered`);
        }
        if (obj._cacheCanvas) { releaseCanvas(obj._cacheCanvas); obj._cacheCanvas = null; obj._cacheContext = null; }
        if (obj._filteredEl instanceof HTMLCanvasElement) releaseCanvas(obj._filteredEl);
        if (obj._element instanceof HTMLCanvasElement) releaseCanvas(obj._element);
        if (obj._originalElement instanceof HTMLCanvasElement) releaseCanvas(obj._originalElement);
        if (obj.type === 'image') { obj._filteredEl = null; obj._element = null; obj._originalElement = null; }
    } catch {}
}

// Pestañas del Dock (Capas / Propiedades / Historial)
const dockTabs = {
    layers: { btn: $('tab-btn-layers'), pane: $('tab-pane-layers') },
    props: { btn: $('tab-btn-props'), pane: $('tab-pane-props') },
    history: { btn: $('tab-btn-history'), pane: $('tab-pane-history') }
};

function switchDockTab(activeTab) {
    Object.entries(dockTabs).forEach(([key, { btn, pane }]) => {
        const active = key === activeTab;
        if (btn) { btn.classList.toggle('active', active); btn.setAttribute('aria-selected', String(active)); }
        if (pane) pane.classList.toggle('active', active);
    });
    if (activeTab === 'props') syncPropertiesPanel();
    else if (activeTab === 'history') renderHistoryPanel();
}

dockTabs.layers.btn.addEventListener('click', () => switchDockTab('layers'));
dockTabs.props.btn.addEventListener('click', () => switchDockTab('props'));
dockTabs.history.btn.addEventListener('click', () => switchDockTab('history'));

function setLayersPanelState(open) {
    if (isDesktopViewport()) {
        panelLayers.classList.toggle('collapsed', !open);
        panelLayers.classList.remove('open');
        mobileBackdrop.classList.remove('visible');
        btnToggleLayers.classList.toggle('active', open);
        setTimeout(() => { canvas.calcOffset(); resizeWorkspaceOverlays(); }, 220);
    } else {
        panelLayers.classList.remove('collapsed');
        panelLayers.classList.toggle('open', open);
        mobileBackdrop.classList.toggle('visible', open);
        btnToggleLayers.classList.toggle('active', open);
    }
}

btnToggleLayers.addEventListener('click', () => {
    const isOpen = isDesktopViewport() ? !panelLayers.classList.contains('collapsed') : panelLayers.classList.contains('open');
    setLayersPanelState(!isOpen);
});
$('btnCloseLayers').addEventListener('click', () => setLayersPanelState(false));
mobileBackdrop.addEventListener('click', () => setLayersPanelState(false));

function closeAllDropdowns() {
    fileDropdown.classList.remove('open');
    exportDropdown.classList.remove('open');
    if (viewDropdown) viewDropdown.classList.remove('open');
}

[['btnFileMenu', fileDropdown], ['btnViewMenu', viewDropdown], ['btnExportMenu', exportDropdown]].forEach(([btnId, menu]) => {
    $(btnId).addEventListener('click', (e) => {
        e.stopPropagation();
        const open = !menu.classList.contains('open');
        closeAllDropdowns();
        menu.classList.toggle('open', open);
    });
});
document.addEventListener('click', closeAllDropdowns);

// ==========================================
// 2. INICIALIZACIÓN DEL LIENZO
// ==========================================
const container = $('workspace-container');
const workspace = $('workspace');

const canvas = new fabric.Canvas('mainCanvas', {
    width: window.innerWidth < 800 ? Math.round(window.innerWidth * 0.9) : 800,
    height: window.innerHeight < 600 ? Math.round(window.innerHeight * 0.58) : 600,
    backgroundColor: 'transparent',
    preserveObjectStacking: true
});
if (!isDesktopViewport()) btnToggleLayers.classList.remove('active');

// ==========================================
// 3. ASSETS DEDUPLICADOS E HISTORIAL VISUAL EN RAM
// ==========================================
const MAX_HISTORY = isIOS ? 12 : (isTouchDevice ? 18 : 30);
const MAX_HISTORY_BYTES = isIOS ? 60 * 1024 * 1024 : (isTouchDevice ? 100 * 1024 * 1024 : 250 * 1024 * 1024);
const MAX_IOS_CANVAS_DIM = 4096;
const ASSET_TOKEN_PREFIX = '__ASSET__:';
const MIN_ASSET_DATA_LEN = 1024;
const TRANSPARENT_PIXEL = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

let nextAssetSeq = 0;
const historyAssets = new Map();
const urlToAssetId = new Map();
const hashToAssetId = new Map();
const pendingAssetRefs = new Map();

let canvasHistory = [];
let historyStep = -1;
let isHistoryProcessing = false;
let pendingHistoryStep = null;
let isMaskProcessing = false;
let isBootstrapped = false;

function hashString53(str, seed = 0) {
    let h1 = 0xdeadbeef ^ seed, h2 = 0x41c6ce57 ^ seed;
    for (let i = 0, ch; i < str.length; i++) {
        ch = str.charCodeAt(i);
        h1 = Math.imul(h1 ^ ch, 2654435761);
        h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

function base64ToBlob(base64, mime = 'image/png') {
    const binStr = atob(base64), len = binStr.length, bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) bytes[i] = binStr.charCodeAt(i);
    return new Blob([bytes], { type: mime });
}

function dataUrlToBlob(dataUrl) {
    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx === -1) return null;
    const header = dataUrl.slice(0, commaIdx);
    const mimeMatch = header.match(/data:([^;]+)/);
    const mime = mimeMatch ? mimeMatch[1] : 'image/png';
    const body = dataUrl.slice(commaIdx + 1);
    return header.includes(';base64') ? base64ToBlob(body, mime) : new Blob([decodeURIComponent(body)], { type: mime });
}

function blobToBase64(blob) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
            const res = String(reader.result || ''), idx = res.indexOf(',');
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
    const id = `a${++nextAssetSeq}`, url = URL.createObjectURL(blob);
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
        return blob ? registerAssetFromBlob(blob, hash) : null;
    } catch { return null; }
}

const retainAsset = (id) => { if (id) pendingAssetRefs.set(id, (pendingAssetRefs.get(id) || 0) + 1); };
const releaseAsset = (id) => {
    if (!id) return;
    const next = (pendingAssetRefs.get(id) || 0) - 1;
    if (next <= 0) pendingAssetRefs.delete(id);
    else pendingAssetRefs.set(id, next);
};

function dehydrateNode(node, usedAssetIds, key = '') {
    if (typeof node === 'string') {
        if (key === 'src' || key === 'source') {
            if (node.startsWith('blob:')) {
                const id = urlToAssetId.get(node);
                if (id) { usedAssetIds.add(id); return ASSET_TOKEN_PREFIX + id; }
            } else if (node.startsWith('data:image/') && node.length >= MIN_ASSET_DATA_LEN) {
                const entry = registerAssetFromDataUrl(node);
                if (entry) { usedAssetIds.add(entry.id); return ASSET_TOKEN_PREFIX + entry.id; }
            }
        }
        return node;
    }
    if (Array.isArray(node)) {
        for (let i = 0; i < node.length; i++) node[i] = dehydrateNode(node[i], usedAssetIds, key);
        return node;
    }
    if (node && typeof node === 'object') {
        for (const k of Object.keys(node)) node[k] = dehydrateNode(node[k], usedAssetIds, k);
    }
    return node;
}

function hydrateNode(node, loadedAssetIds, key = '', idRemap = null) {
    if (typeof node === 'string') {
        if ((key === 'src' || key === 'source') && node.startsWith(ASSET_TOKEN_PREFIX)) {
            const rawId = node.slice(ASSET_TOKEN_PREFIX.length);
            const resolvedId = idRemap ? (idRemap.get(rawId) || rawId) : rawId;
            const entry = historyAssets.get(resolvedId);
            if (entry) { loadedAssetIds.add(resolvedId); return entry.url; }
            return TRANSPARENT_PIXEL;
        }
        return node;
    }
    if (Array.isArray(node)) {
        for (let i = 0; i < node.length; i++) node[i] = hydrateNode(node[i], loadedAssetIds, key, idRemap);
        return node;
    }
    if (node && typeof node === 'object') {
        for (const k of Object.keys(node)) node[k] = hydrateNode(node[k], loadedAssetIds, k, idRemap);
    }
    return node;
}

function collectLiveUrlIdsFromObject(obj, outSet) {
    if (!obj) return;
    if (typeof obj.getSrc === 'function') {
        const src = obj.getSrc();
        if (src && urlToAssetId.has(src)) outSet.add(urlToAssetId.get(src));
    }
    for (const prop of ['fill', 'stroke']) {
        const val = obj[prop];
        const src = val && typeof val === 'object' ? (typeof val.source === 'string' ? val.source : val.source?.src) : null;
        if (src && urlToAssetId.has(src)) outSet.add(urlToAssetId.get(src));
    }
    if (obj.clipPath) collectLiveUrlIdsFromObject(obj.clipPath, outSet);
    if (typeof obj.getObjects === 'function') obj.getObjects().forEach(c => collectLiveUrlIdsFromObject(c, outSet));
}

function gcHistoryAssets() {
    const keepIds = new Set();
    for (const step of canvasHistory) for (const id of step.assetIds) keepIds.add(id);
    collectLiveUrlIdsFromObject(canvas.backgroundImage, keepIds);
    collectLiveUrlIdsFromObject(canvas.overlayImage, keepIds);
    canvas.getObjects().forEach(obj => collectLiveUrlIdsFromObject(obj, keepIds));
    pendingAssetRefs.forEach((count, id) => { if (count > 0) keepIds.add(id); });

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
    if (Array.isArray(rawJson.objects)) rawJson.objects = rawJson.objects.filter(o => o.name !== 'CropOverlay');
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
            else { isMaskProcessing = false; showToast('No se pudo generar la capa (memoria insuficiente).', 'error'); }
            return;
        }
        const asset = registerAssetFromBlob(blob);
        retainAsset(asset.id);
        fabric.Image.fromURL(asset.url, function (finalImg) {
            if (!finalImg || !finalImg._element) {
                releaseAsset(asset.id);
                gcHistoryAssets();
                if (onError) onError();
                else { isMaskProcessing = false; showToast('No se pudo cargar la capa generada.', 'error'); }
                return;
            }
            finalImg.set(props);
            onDone(finalImg, asset);
            releaseAsset(asset.id);
            gcHistoryAssets();
        });
    };

    if (typeof sourceCanvas.toBlob === 'function') {
        try { sourceCanvas.toBlob(finalize, 'image/png'); } catch { finalize(null); }
    } else {
        try { finalize(dataUrlToBlob(sourceCanvas.toDataURL('image/png'))); } catch { finalize(null); }
    }
}

// --- PANEL DE HISTORIAL VISUAL Y MEDIDOR RAM ---
const historyListEl = $('history-list');
const historyRamText = $('history-ram-text');
const historyRamFill = $('history-ram-fill');
const historyStepsMeta = $('history-steps-meta');
const historyAssetsMeta = $('history-assets-meta');
const btnHistoryStepBack = $('btnHistoryStepBack');
const btnHistoryStepForward = $('btnHistoryStepForward');
const btnCompactHistory = $('btnCompactHistory');

function getHistoryMemoryStats() {
    let totalBytes = 0;
    for (const entry of historyAssets.values()) totalBytes += entry.bytes;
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
            childCount: Array.isArray(o.objects) ? o.objects.length : 0,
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
        return nextMeta.objs.length === 0
            ? { label: `Lienzo (${nextMeta.width}×${nextMeta.height})`, icon: 'doc' }
            : { label: `Proyecto: ${currentProjectName}`, icon: 'doc' };
    }
    if (nextMeta.width !== prevMeta.width || nextMeta.height !== prevMeta.height) {
        return { label: `Recortar lienzo (${nextMeta.width}×${nextMeta.height})`, icon: 'crop' };
    }
    const prevObjs = prevMeta.objs, nextObjs = nextMeta.objs;
    if (nextObjs.length > prevObjs.length) {
        const added = nextObjs.find((o, idx) => !prevObjs[idx] || prevObjs[idx].name !== o.name || prevObjs[idx].type !== o.type) || nextObjs[nextObjs.length - 1];
        const name = added ? added.name : 'Capa';
        if (name.includes('(copia)')) return { label: `Duplicar: ${name.replace(' (copia)', '')}`, icon: 'layers' };
        if (name === 'Relleno') return { label: 'Relleno de lienzo', icon: 'brush' };
        if (name === 'Relleno Degradado') return { label: 'Relleno degradado', icon: 'brush' };
        if (name === 'Pincel' || name === 'Pincel Suave' || name.startsWith('Clonación')) return { label: name, icon: 'brush' };
        return { label: `Añadir: ${name}`, icon: 'add' };
    }
    if (nextObjs.length < prevObjs.length) {
        const merged = nextObjs.find(o => o.name === 'Capa Fusionada' && !prevObjs.some(p => p.src === o.src && p.name === 'Capa Fusionada'));
        return merged ? { label: 'Fusionar capas', icon: 'layers' } : { label: 'Eliminar capa', icon: 'del' };
    }
    let changedIdx = -1, diffCount = 0;
    for (let i = 0; i < nextObjs.length; i++) {
        if (JSON.stringify(prevObjs[i]) !== JSON.stringify(nextObjs[i])) { changedIdx = i; diffCount++; }
    }
    if (diffCount > 1) {
        const prevSig = prevObjs.map(o => `${o.name}|${o.type}|${o.src}`).sort().join(';;');
        const nextSig = nextObjs.map(o => `${o.name}|${o.type}|${o.src}`).sort().join(';;');
        return { label: prevSig === nextSig ? 'Reordenar capas' : 'Editar múltiples capas', icon: 'layers' };
    }
    if (changedIdx >= 0) {
        const p = prevObjs[changedIdx], n = nextObjs[changedIdx];
        if (p.src !== n.src) {
            if (n.name.includes('(Sin Fondo)')) return { label: 'Eliminar fondo IA', icon: 'ai' };
            if (n.name.includes('(x2 Res)')) return { label: 'Duplicar resolución (×2)', icon: 'ai' };
            if (isEraserMode) return { label: `Borrador: ${n.name}`, icon: 'brush' };
            if (isBlurBrushMode) return { label: `Suavizar: ${n.name}`, icon: 'brush' };
            if (isWandMode) return { label: `Varita mágica: ${n.name}`, icon: 'ai' };
            if (isBucketMode) return { label: `Bote de pintura: ${n.name}`, icon: 'brush' };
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

function updateHistoryButtons() {
    const canUndo = historyStep > 0, canRedo = historyStep < canvasHistory.length - 1;
    btnUndo.disabled = !canUndo;
    btnRedo.disabled = !canRedo;
    if (btnHistoryStepBack) btnHistoryStepBack.disabled = !canUndo;
    if (btnHistoryStepForward) btnHistoryStepForward.disabled = !canRedo;
    if (btnCompactHistory) btnCompactHistory.disabled = canvasHistory.length <= 1;
}

function renderHistoryPanel() {
    if (!historyListEl) return;
    const stats = getHistoryMemoryStats();
    const usedMB = stats.bytes / (1024 * 1024), budgetMB = MAX_HISTORY_BYTES / (1024 * 1024);
    const pct = Math.min(100, Math.round((stats.bytes / MAX_HISTORY_BYTES) * 100));

    historyRamText.textContent = `${usedMB.toFixed(2)} / ${budgetMB.toFixed(0)} MB`;
    historyRamFill.style.width = `${pct}%`;
    historyRamFill.classList.toggle('is-warn', pct >= 65 && pct < 85);
    historyRamFill.classList.toggle('is-danger', pct >= 85);
    historyStepsMeta.textContent = `${canvasHistory.length} / ${MAX_HISTORY} pasos`;
    historyAssetsMeta.textContent = stats.count === 1 ? '1 imagen única' : `${stats.count} imágenes únicas`;

    historyListEl.innerHTML = '';
    const frag = document.createDocumentFragment();
    let activeLi = null;

    for (let i = 0; i < canvasHistory.length; i++) {
        const entry = canvasHistory[i];
        const li = document.createElement('li');
        li.className = 'history-item';
        if (i === historyStep) { li.classList.add('active'); activeLi = li; }
        else if (i > historyStep) li.classList.add('is-future');

        const clock = new Date(entry.time).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        li.title = `Saltar al paso ${i + 1}: ${entry.label}`;
        li.innerHTML = `<span class="history-step-num">${i + 1}</span><span class="history-icon">${HISTORY_ICONS[entry.icon] || HISTORY_ICONS.edit}</span><span class="history-label"></span><span class="history-time">${clock}</span>`;
        li.querySelector('.history-label').textContent = entry.label;
        li.addEventListener('click', () => jumpToHistoryStep(i));
        frag.appendChild(li);
    }
    historyListEl.appendChild(frag);
    if (activeLi && dockTabs.history.pane.classList.contains('active')) activeLi.scrollIntoView({ block: 'nearest' });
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
    const freed = Math.max(0, beforeBytes - gcHistoryAssets().bytes);
    updateHistoryButtons();
    renderHistoryPanel();
    showToast(freed > 0 ? `Historial compactado (${formatBytes(freed)} liberados).` : 'Historial compactado al estado actual.', 'info');
}

btnHistoryStepBack.addEventListener('click', undo);
btnHistoryStepForward.addEventListener('click', redo);
btnCompactHistory.addEventListener('click', compactHistory);

function saveHistory(triggerAutosave = true, customLabel = null, customIcon = 'edit') {
    if (isHistoryProcessing || isMaskProcessing) return;
    if (historyStep < canvasHistory.length - 1) canvasHistory = canvasHistory.slice(0, historyStep + 1);

    const snap = buildDehydratedSnapshot();
    const prevEntry = historyStep >= 0 ? canvasHistory[historyStep] : null;
    const meta = captureHistoryMeta(snap);
    const inferred = customLabel
        ? { label: customLabel, icon: customIcon }
        : inferHistoryAction(prevEntry ? prevEntry.meta : null, meta);

    canvasHistory.push({
        jsonStr: JSON.stringify({ width: snap.width, height: snap.height, backgroundColor: snap.backgroundColor, json: snap.json }),
        assetIds: snap.assetIds, meta, label: inferred.label, icon: inferred.icon, time: Date.now()
    });
    historyStep = canvasHistory.length - 1;

    while (canvasHistory.length > MAX_HISTORY) { canvasHistory.shift(); historyStep--; }
    let stats = gcHistoryAssets();
    while (canvasHistory.length > 2 && stats.bytes > MAX_HISTORY_BYTES) {
        canvasHistory.shift(); historyStep--; stats = gcHistoryAssets();
    }

    updateHistoryButtons();
    renderHistoryPanel();
    if (triggerAutosave && isBootstrapped) scheduleAutosave();
}

function requestHistoryStep(step) {
    if (isHistoryProcessing) { pendingHistoryStep = step; return; }
    loadHistoryState(step);
}

function loadHistoryState(step) {
    if (step < 0 || step >= canvasHistory.length) return;
    isHistoryProcessing = true;
    pendingHistoryStep = null;

    const state = JSON.parse(canvasHistory[step].jsonStr);
    const loadedAssetIds = new Set();
    hydrateNode(state.json, loadedAssetIds);
    loadedAssetIds.forEach(retainAsset);

    const previousObjects = canvas.getObjects().slice();
    canvas.setWidth(state.width);
    canvas.setHeight(state.height);
	
	const savedExpandedPaths = getExpandedGroupPaths();

    canvas.loadFromJSON(state.json, function () {
        canvas.backgroundColor = state.backgroundColor || state.json.background || 'transparent';
        const activeSet = new Set(canvas.getObjects());
        previousObjects.forEach(obj => { if (!activeSet.has(obj)) disposeFabricObjectResources(obj); });
        loadedAssetIds.forEach(releaseAsset);

        canvas.renderAll();
		restoreExpandedGroupPaths(savedExpandedPaths);
        updateLayersPanel();
        updateInfoBar();
        syncSelectQuickButtons();
        syncPropertiesPanel();
        syncSlidersFromActiveObject();
        renderWorkspaceOverlays();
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

function undo() { if (historyStep > 0) { jumpToHistoryStep(historyStep - 1); return true; } return false; }
function redo() { if (historyStep < canvasHistory.length - 1) { jumpToHistoryStep(historyStep + 1); return true; } return false; }

window.prophotoMemory = () => {
    const stats = gcHistoryAssets();
    renderHistoryPanel();
    return {
        steps: canvasHistory.length, currentStep: historyStep, maxSteps: MAX_HISTORY,
        uniqueAssets: stats.count, totalMB: Number((stats.bytes / (1024 * 1024)).toFixed(2)),
        budgetMB: Number((MAX_HISTORY_BYTES / (1024 * 1024)).toFixed(1)), isIOS
    };
};

// ==========================================
// 3B. AUTOGUARDADO EN INDEXEDDB (BLOBS NATIVOS)
// ==========================================
const IDB_NAME = 'ProPhotoEditorDB', IDB_STORE = 'autosave', IDB_KEY = 'current';
let idbPromise = null, autosaveTimer = null;

function openAutosaveDB() {
    if (idbPromise) return idbPromise;
    idbPromise = new Promise((resolve, reject) => {
        if (!window.indexedDB) return reject(new Error('IndexedDB no disponible'));
        const req = indexedDB.open(IDB_NAME, 1);
        req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains(IDB_STORE)) req.result.createObjectStore(IDB_STORE); };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error || new Error('Error IndexedDB'));
    });
    return idbPromise;
}

async function readAutosaveRecord() {
    try {
        const db = await openAutosaveDB();
        return await new Promise((resolve, reject) => {
            const req = db.transaction(IDB_STORE, 'readonly').objectStore(IDB_STORE).get(IDB_KEY);
            req.onsuccess = () => resolve(req.result || null);
            req.onerror = () => reject(req.error);
        });
    } catch { return null; }
}

async function writeAutosaveRecord() {
    if (isHistoryProcessing || isMaskProcessing) return;
    const objects = canvas.getObjects().filter(o => o.name !== 'CropOverlay');
    if (objects.length === 0 && userGuides.length === 0 && (!canvas.backgroundColor || canvas.backgroundColor === 'transparent')) {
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
            format: 'prophoto-autosave', version: 1, updatedAt: Date.now(),
            projectName: currentProjectName, layerCount: (snap.json.objects || []).length,
            width: snap.width, height: snap.height, backgroundColor: snap.backgroundColor,
            guides: userGuides.map(g => ({ axis: g.axis, pos: g.pos })), json: snap.json, assets: assetsBlobs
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
    autosaveTimer = setTimeout(writeAutosaveRecord, 1500);
}

// ==========================================
// 3C. PROYECTOS .PROPHOTO, NUEVO DOCUMENTO Y EXPORTAR AVANZADO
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
            serializedAssets[id] = { mime: entry.blob.type || 'image/png', data: await blobToBase64(entry.blob) };
        }
        const payload = {
            format: 'prophoto-project', version: 1, savedAt: new Date().toISOString(),
            projectName: currentProjectName, width: snap.width, height: snap.height,
            backgroundColor: snap.backgroundColor, guides: userGuides.map(g => ({ axis: g.axis, pos: g.pos })),
            json: snap.json, assets: serializedAssets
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

    const idRemap = new Map(), retainedIds = [];
    if (payload.assets && typeof payload.assets === 'object') {
        for (const [oldId, assetVal] of Object.entries(payload.assets)) {
            let blob = null;
            if (assetVal instanceof Blob) blob = assetVal;
            else if (assetVal && typeof assetVal.data === 'string') blob = base64ToBlob(assetVal.data, assetVal.mime || 'image/png');
            else if (typeof assetVal === 'string' && assetVal.startsWith('data:')) blob = dataUrlToBlob(assetVal);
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
    loadedAssetIds.forEach(id => { if (!retainedIds.includes(id)) { retainAsset(id); retainedIds.push(id); } });

    const previousObjects = canvas.getObjects().slice();
    canvas.discardActiveObject();
    canvas.setWidth(Math.max(16, Math.round(payload.width)));
    canvas.setHeight(Math.max(16, Math.round(payload.height)));

    canvas.loadFromJSON(clonedJson, function () {
        canvas.backgroundColor = payload.backgroundColor || clonedJson.background || 'transparent';
        const activeSet = new Set(canvas.getObjects());
        previousObjects.forEach(obj => { if (!activeSet.has(obj)) disposeFabricObjectResources(obj); });
        retainedIds.forEach(releaseAsset);

        setProjectName(payload.projectName || 'Proyecto importado');
        canvasHistory = [];
        historyStep = -1;
        isHistoryProcessing = false;
        isBootstrapped = true;

        resetToSelectTool();
        restoreSavedGuides(payload.guides);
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
            if (parsed.format !== 'prophoto-project' && !parsed.json) return showToast('Archivo .prophoto no válido.', 'error', 3500);
            if (!parsed.projectName && file.name) parsed.projectName = file.name.replace(/\.prophoto$/i, '');
            loadProjectPayload(parsed, `Proyecto "${parsed.projectName || 'Sin título'}" abierto.`);
        } catch { showToast('No se pudo leer el archivo .prophoto (JSON inválido).', 'error', 3500); }
    };
    reader.readAsText(file);
}

// Modal Nuevo Documento
const modalNewDoc = $('modal-new-doc');
const newDocNameInput = $('new-doc-name'), newDocWidthInput = $('new-doc-width'), newDocHeightInput = $('new-doc-height');
const newDocBgType = $('new-doc-bg-type'), newDocBgColor = $('new-doc-bg-color'), newDocBgColorWrap = $('new-doc-bg-color-wrap');
const docPresetBtns = document.querySelectorAll('.doc-preset-btn');

const openNewDocModal = () => { closeAllDropdowns(); modalNewDoc.classList.add('open'); newDocNameInput.focus(); newDocNameInput.select(); };
const closeNewDocModal = () => modalNewDoc.classList.remove('open');

docPresetBtns.forEach(btn => btn.addEventListener('click', () => {
    docPresetBtns.forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    newDocWidthInput.value = btn.dataset.w;
    newDocHeightInput.value = btn.dataset.h;
    if (!newDocNameInput.value.trim() || newDocNameInput.value === 'Sin título' || Array.from(docPresetBtns).some(b => b.dataset.name === newDocNameInput.value)) {
        newDocNameInput.value = btn.dataset.name;
    }
}));
[newDocWidthInput, newDocHeightInput].forEach(inp => inp.addEventListener('input', () => docPresetBtns.forEach(b => b.classList.remove('active'))));
$('btn-swap-doc-dims').addEventListener('click', () => {
    [newDocWidthInput.value, newDocHeightInput.value] = [newDocHeightInput.value, newDocWidthInput.value];
    docPresetBtns.forEach(b => b.classList.remove('active'));
});
newDocBgType.addEventListener('change', () => { newDocBgColorWrap.style.display = newDocBgType.value === 'custom' ? 'flex' : 'none'; });

function createNewDocument() {
    const w = Math.min(8192, Math.max(16, parseInt(newDocWidthInput.value, 10) || 1080));
    const h = Math.min(8192, Math.max(16, parseInt(newDocHeightInput.value, 10) || 1080));
    if (isIOS && (w > MAX_IOS_CANVAS_DIM || h > MAX_IOS_CANVAS_DIM)) {
        return showToast(`En Safari iOS el tamaño máximo seguro es ${MAX_IOS_CANVAS_DIM} × ${MAX_IOS_CANVAS_DIM} px.`, 'error', 4000);
    }
    const bgMap = { transparent: 'transparent', white: '#ffffff', black: '#000000', custom: newDocBgColor.value };
    closeNewDocModal();
    if (welcomeOverlay) welcomeOverlay.style.display = 'none';

    isHistoryProcessing = true;
    closeAllTools();
    clearAllGuides(true);
    const prev = canvas.getObjects().slice();
    canvas.clear();
    prev.forEach(disposeFabricObjectResources);

    canvas.setWidth(w);
    canvas.setHeight(h);
    canvas.backgroundColor = bgMap[newDocBgType.value] || 'transparent';
    setProjectName(newDocNameInput.value || 'Sin título');

    canvasHistory = [];
    historyStep = -1;
    isHistoryProcessing = false;
    isBootstrapped = true;

    resetToSelectTool();
    canvas.renderAll();
    fitCanvasToScreen();
    renderWorkspaceOverlays();
    updateLayersPanel();
    updateInfoBar();
    syncSelectQuickButtons();
    syncPropertiesPanel();
    saveHistory(true);
    gcHistoryAssets();
    showToast(`Nuevo documento ${w} × ${h} px creado.`, 'info');
}

$('btnNewDoc').addEventListener('click', openNewDocModal);
$('btn-close-new-doc').addEventListener('click', closeNewDocModal);
$('btn-cancel-new-doc').addEventListener('click', closeNewDocModal);
$('btn-create-new-doc').addEventListener('click', createNewDocument);
modalNewDoc.addEventListener('click', (e) => { if (e.target === modalNewDoc) closeNewDocModal(); });
$('btnSaveProject').addEventListener('click', saveProPhotoProject);
$('btnOpenProject').addEventListener('click', () => { closeAllDropdowns(); $('projectFileInput').click(); });
$('projectFileInput').addEventListener('change', function (e) { if (e.target.files[0]) { openProPhotoFile(e.target.files[0]); this.value = ''; } });

// Modal Exportar Avanzado
const modalExport = $('modal-export'), exportPreviewImg = $('export-preview-img');
const exportOutDims = $('export-out-dims'), exportEstSize = $('export-est-size'), exportFilename = $('export-filename');
const exportFormat = $('export-format'), exportScale = $('export-scale');
const exportQualityRow = $('export-quality-row'), exportQuality = $('export-quality'), exportQualityVal = $('export-quality-val');
const exportJpgBgRow = $('export-jpg-bg-row'), exportJpgBg = $('export-jpg-bg'), exportIosWarn = $('export-ios-warn');

let exportPreviewTimer = null, exportPreviewToken = 0, lastExportBlob = null, lastExportPreviewUrl = null, lastExportExt = 'png';

(function checkWebPSupport() {
    const testC = document.createElement('canvas');
    testC.width = 2; testC.height = 2;
    const supported = testC.toDataURL('image/webp').startsWith('data:image/webp');
    releaseCanvas(testC);
    if (!supported) {
        const opt = exportFormat.querySelector('option[value="image/webp"]');
        if (opt) { opt.disabled = true; opt.textContent = 'WebP (No soportado en este navegador)'; }
    }
})();

function cleanupExportPreviewUrl() {
    if (lastExportPreviewUrl) { URL.revokeObjectURL(lastExportPreviewUrl); lastExportPreviewUrl = null; }
}

function getSafeExportScale() {
    let scale = parseFloat(exportScale.value) || 1, clamped = false;
    if (isIOS && (canvas.width * scale > MAX_IOS_CANVAS_DIM || canvas.height * scale > MAX_IOS_CANVAS_DIM)) {
        scale = Math.max(0.25, Number(Math.min(scale, MAX_IOS_CANVAS_DIM / Math.max(canvas.width, canvas.height)).toFixed(2)));
        clamped = true;
    }
    return { scale, clamped };
}

function renderExportBlob(mime, quality, scale, jpgBgColor) {
    return new Promise((resolve) => {
        const originalVpt = canvas.viewportTransform.slice(), originalBg = canvas.backgroundColor, activeObj = canvas.getActiveObject();
        canvas.discardActiveObject();
        canvas.setViewportTransform([1, 0, 0, 1, 0, 0]);
        if (mime === 'image/jpeg' && (!originalBg || originalBg === 'transparent')) {
            canvas.backgroundColor = jpgBgColor || '#ffffff';
            canvas.renderAll();
        }
        let outCanvas = null;
        try { outCanvas = canvas.toCanvasElement(scale); } catch { outCanvas = null; }
        const restore = () => {
            canvas.backgroundColor = originalBg;
            canvas.setViewportTransform(originalVpt);
            if (activeObj) canvas.setActiveObject(activeObj);
            canvas.renderAll();
        };
        if (!outCanvas) { restore(); return resolve({ blob: null, width: 0, height: 0 }); }
        const w = outCanvas.width, h = outCanvas.height;
        const finish = (blob) => { releaseCanvas(outCanvas); restore(); resolve({ blob, width: w, height: h }); };
        if (typeof outCanvas.toBlob === 'function') {
            try { outCanvas.toBlob(finish, mime, mime === 'image/png' ? undefined : quality); } catch { finish(null); }
        } else {
            try { finish(dataUrlToBlob(outCanvas.toDataURL(mime, quality))); } catch { finish(null); }
        }
    });
}

function scheduleExportEstimate() {
    const mime = exportFormat.value;
    exportQualityRow.style.display = (mime === 'image/png') ? 'none' : 'flex';
    exportJpgBgRow.style.display = (mime === 'image/jpeg') ? 'flex' : 'none';
    exportQualityVal.textContent = `${exportQuality.value}%`;

    const { scale, clamped } = getSafeExportScale();
    exportOutDims.textContent = `${Math.round(canvas.width * scale)} × ${Math.round(canvas.height * scale)} px`;
    exportEstSize.textContent = 'Calculando…';
    exportIosWarn.textContent = clamped ? `Escala ajustada a ${scale}× para no superar el límite de ${MAX_IOS_CANVAS_DIM} px en Safari iOS.` : '';
    exportIosWarn.classList.toggle('visible', clamped);

    lastExportBlob = null;
    clearTimeout(exportPreviewTimer);
    const token = ++exportPreviewToken;
    exportPreviewTimer = setTimeout(async () => {
        const { blob, width, height } = await renderExportBlob(mime, parseInt(exportQuality.value, 10) / 100, scale, exportJpgBg.value);
        if (token !== exportPreviewToken || !modalExport.classList.contains('open')) return;
        if (!blob) { exportEstSize.textContent = 'Error / Memoria'; return; }
        lastExportBlob = blob;
        lastExportExt = mime === 'image/jpeg' ? 'jpg' : (mime === 'image/webp' ? 'webp' : 'png');
        exportOutDims.textContent = `${width} × ${height} px`;
        exportEstSize.textContent = formatBytes(blob.size);
        cleanupExportPreviewUrl();
        lastExportPreviewUrl = URL.createObjectURL(blob);
        exportPreviewImg.src = lastExportPreviewUrl;
    }, 180);
}

const openExportModal = () => { closeAllDropdowns(); exportFilename.value = currentProjectName; modalExport.classList.add('open'); scheduleExportEstimate(); };
function closeExportModal() {
    clearTimeout(exportPreviewTimer); exportPreviewToken++;
    modalExport.classList.remove('open'); lastExportBlob = null;
    exportPreviewImg.removeAttribute('src'); cleanupExportPreviewUrl();
}

[exportFormat, exportScale, exportQuality, exportJpgBg].forEach(el => {
    el.addEventListener('input', scheduleExportEstimate);
    el.addEventListener('change', scheduleExportEstimate);
});
$('btnOpenExportModal').addEventListener('click', openExportModal);
$('btn-close-export').addEventListener('click', closeExportModal);
$('btn-cancel-export').addEventListener('click', closeExportModal);
modalExport.addEventListener('click', (e) => { if (e.target === modalExport) closeExportModal(); });
$('btn-confirm-export').addEventListener('click', async () => {
    const mime = exportFormat.value, ext = mime === 'image/jpeg' ? 'jpg' : (mime === 'image/webp' ? 'webp' : 'png');
    let blob = lastExportBlob;
    if (!blob || lastExportExt !== ext) {
        const { scale } = getSafeExportScale();
        blob = (await renderExportBlob(mime, parseInt(exportQuality.value, 10) / 100, scale, exportJpgBg.value)).blob;
    }
    if (!blob) return showToast('No se pudo exportar la imagen (memoria insuficiente).', 'error');
    const dlUrl = URL.createObjectURL(blob), link = document.createElement('a');
    link.download = `${sanitizeFilename(exportFilename.value || currentProjectName)}.${ext}`;
    link.href = dlUrl;
    document.body.appendChild(link); link.click(); document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(dlUrl), 10000);
    closeExportModal();
    showToast(`Exportado ${ext.toUpperCase()} (${formatBytes(blob.size)}).`, 'info');
});

// ==========================================
// 4. GESTOR DE CAPAS PRO, GRUPOS Y PROPIEDADES NUMÉRICAS
// ==========================================
const layersList = $('layers-list'), layersCountBadge = $('layers-count-badge');
const layerBlendSelect = $('layer-blend-mode'), layerOpacitySlider = $('layer-opacity'), layerOpacityVal = $('layer-opacity-val');
const btnRenameLayer = $('btnRenameLayer'), btnDuplicateLayer = $('btnDuplicateLayer');
const btnMergeLayerDown = $('btnMergeLayerDown'), btnDeleteLayer = $('btnDeleteLayer');

const btnToggleMultiSelect = $('btnToggleMultiSelect');
const layersMultiBar = $('layers-multi-bar');
const layersMultiCount = $('layers-multi-count');
const btnMultiSelectAll = $('btnMultiSelectAll');
const btnMultiGroup = $('btnMultiGroup');
const btnMultiUngroup = $('btnMultiUngroup');
const btnMultiGoProps = $('btnMultiGoProps');
const btnMultiClear = $('btnMultiClear');

let isLayerMultiSelectMode = false;
let lastClickedLayerObj = null;
let isSyncingLayerSelection = false;

const expandedGroups = new WeakSet();

function getExpandedGroupPaths() {
    const paths = [];
    const walk = (list, prefix) => {
        list.forEach((obj, idx) => {
            if (!obj || obj.type !== 'group') return;
            const path = [...prefix, idx];
            if (expandedGroups.has(obj)) paths.push(path);
            walk(obj.getObjects(), path);
        });
    };
    walk(canvas.getObjects().filter(o => o.name !== 'CropOverlay'), []);
    return paths;
}

function restoreExpandedGroupPaths(paths) {
    if (!Array.isArray(paths) || paths.length === 0) return;
    const rootObjs = canvas.getObjects().filter(o => o.name !== 'CropOverlay');
    for (const path of paths) {
        let list = rootObjs;
        let target = null;
        for (let i = 0; i < path.length; i++) {
            const candidate = list && list[path[i]];
            if (!candidate || candidate.type !== 'group') { target = null; break; }
            target = candidate;
            list = candidate.getObjects();
        }
        if (target) expandedGroups.add(target);
    }
}

function getSelectedLayerObjects() {
    const active = canvas.getActiveObject();
    if (!active || active.name === 'CropOverlay') return [];
    if (active.type === 'activeSelection') {
        return active.getObjects().filter(o => o && o.name !== 'CropOverlay');
    }
    return [active];
}

function setLayerSelection(objects) {
    if (canvas.isDrawingMode || isPanMode || isCropMode || isWandMode || isBucketMode) {
        resetToSelectTool();
    }

    const unique = [];
    const seen = new Set();
    for (const o of objects) {
        if (!o || o.name === 'CropOverlay' || seen.has(o)) continue;
        if (objects.length > 1 && o.locked) continue;
        seen.add(o);
        unique.push(o);
    }

    isSyncingLayerSelection = true;
    try {
        canvas.discardActiveObject();
        if (unique.length === 1) {
            canvas.setActiveObject(unique[0]);
        } else if (unique.length >= 2) {
            const sel = new fabric.ActiveSelection(unique, { canvas });
            canvas.setActiveObject(sel);
            sel.setCoords();
        }
        canvas.requestRenderAll();
    } finally {
        isSyncingLayerSelection = false;
    }

    updateLayersPanel();
    updateInfoBar();
    syncSelectQuickButtons();
    syncPropertiesPanel();
    syncSlidersFromActiveObject();
    syncTextControlsFromActive();
}

function toggleLayerInSelection(obj) {
    if (obj.locked) {
        return showToast('Desbloquea la capa para incluirla en una selección múltiple.', 'error', 2000);
    }
    const current = getSelectedLayerObjects().filter(o => !o.locked);
    const idx = current.indexOf(obj);
    if (idx > -1) current.splice(idx, 1);
    else current.push(obj);
    lastClickedLayerObj = obj;
    setLayerSelection(current);
}

function selectLayerRange(targetObj, additive = false) {
    const visualObjects = canvas.getObjects().filter(o => o.name !== 'CropOverlay').reverse();
    const anchor = (lastClickedLayerObj && visualObjects.includes(lastClickedLayerObj))
        ? lastClickedLayerObj
        : getSelectedLayerObjects()[0];

    if (!anchor || !visualObjects.includes(anchor)) {
        lastClickedLayerObj = targetObj;
        setLayerSelection([targetObj]);
        return;
    }

    const idxA = visualObjects.indexOf(anchor);
    const idxB = visualObjects.indexOf(targetObj);
    const slice = visualObjects.slice(Math.min(idxA, idxB), Math.max(idxA, idxB) + 1).filter(o => !o.locked);

    if (slice.length === 0) {
        return showToast('Todas las capas del rango están bloqueadas.', 'error', 2000);
    }

    const combined = additive
        ? [...getSelectedLayerObjects().filter(o => !o.locked), ...slice]
        : slice;
    setLayerSelection(combined);
}

function deleteSelectedLayers() {
    const active = canvas.getActiveObject();
    if (!active || active.name === 'CropOverlay') return;

    if (active.type === 'activeSelection') {
        const members = active.getObjects().filter(o => o && o.name !== 'CropOverlay' && !o.locked);
        if (members.length === 0) return showToast('Las capas seleccionadas están bloqueadas.', 'error');

        isHistoryProcessing = true;
        canvas.discardActiveObject();
        members.forEach(o => {
            canvas.remove(o);
            disposeFabricObjectResources(o);
        });
        isHistoryProcessing = false;

        canvas.renderAll();
        updateLayersPanel();
        updateInfoBar();
        syncSelectQuickButtons();
        syncPropertiesPanel();
        saveHistory(true, `Eliminar ${members.length} capas`, 'del');
        return;
    }

    if (!guardUnlocked(active)) return;
    canvas.remove(active);
    canvas.discardActiveObject();
    canvas.renderAll();
}

function groupSelectedLayers() {
    const active = canvas.getActiveObject();
    if (!active || active.type !== 'activeSelection') {
        return showToast('Selecciona al menos 2 capas para agrupar (Ctrl+G).', 'info', 2000);
    }

    const members = active.getObjects().filter(o => o && o.name !== 'CropOverlay' && !o.locked);
    if (members.length < 2) {
        return showToast('Se necesitan al menos 2 capas desbloqueadas para agrupar.', 'error', 2200);
    }

    const allObjs = canvas.getObjects();
    const memberSet = new Set(members);
    const maxIdx = Math.max(...members.map(o => allObjs.indexOf(o)));
    const targetZ = allObjs.slice(0, maxIdx).filter(o => !memberSet.has(o)).length;

    isHistoryProcessing = true;
    isSyncingLayerSelection = true;
    let group = null;
    try {
        if (members.length !== active.size()) {
            canvas.discardActiveObject();
            const cleanSel = new fabric.ActiveSelection(members, { canvas });
            canvas.setActiveObject(cleanSel);
            group = cleanSel.toGroup();
        } else {
            group = active.toGroup();
        }

        const existingGroups = canvas.getObjects().filter(o => o.type === 'group').length;
        group.set({
            name: existingGroups > 1 ? `Grupo ${existingGroups}` : 'Grupo',
            subTargetCheck: false
        });
        canvas.moveTo(group, targetZ);
        if (cropRect) cropRect.bringToFront();
        group.setCoords();
        canvas.setActiveObject(group);
        canvas.requestRenderAll();
    } finally {
        isSyncingLayerSelection = false;
        isHistoryProcessing = false;
    }

    lastClickedLayerObj = group;
    updateLayersPanel();
    updateInfoBar();
    syncSelectQuickButtons();
    syncPropertiesPanel();
    saveHistory(true, `Agrupar (${members.length} capas)`, 'layers');
    showToast(`Grupo creado con ${members.length} capas.`, 'info', 1600);
}

function ungroupActiveLayer() {
    const active = canvas.getActiveObject();
    if (!active || active.type !== 'group') {
        return showToast('Selecciona un grupo para desagrupar (Ctrl+Shift+G).', 'info', 2000);
    }
    if (!guardUnlocked(active)) return;

    const groupName = active.name || 'Grupo';
    const groupIdx = canvas.getObjects().indexOf(active);
    const groupOpacity = active.opacity ?? 1;
    const groupBlend = active.globalCompositeOperation || 'source-over';
    const children = active.getObjects().slice();

    isHistoryProcessing = true;
    isSyncingLayerSelection = true;
    try {
        if (groupOpacity < 1 || groupBlend !== 'source-over') {
            children.forEach(child => {
                if (groupOpacity < 1) child.set('opacity', Number(((child.opacity ?? 1) * groupOpacity).toFixed(3)));
                if (groupBlend !== 'source-over' && (!child.globalCompositeOperation || child.globalCompositeOperation === 'source-over')) {
                    child.set('globalCompositeOperation', groupBlend);
                }
            });
        }

        // Liberar solo el caché propio del contenedor Group (no sus hijos)
        if (active._cacheCanvas) {
            releaseCanvas(active._cacheCanvas);
            active._cacheCanvas = null;
            active._cacheContext = null;
        }

        const sel = active.toActiveSelection();
        const ungrouped = sel ? sel.getObjects().slice() : children;

        canvas.discardActiveObject();
        ungrouped.forEach((child, idx) => {
            child.set({ selectable: !child.locked, evented: !child.locked });
            canvas.moveTo(child, Math.max(0, groupIdx + idx));
            child.setCoords();
        });
        if (cropRect) cropRect.bringToFront();

        const selectableChildren = ungrouped.filter(c => !c.locked);
        if (selectableChildren.length >= 2) {
            const restoredSel = new fabric.ActiveSelection(selectableChildren, { canvas });
            canvas.setActiveObject(restoredSel);
            restoredSel.setCoords();
        } else if (selectableChildren.length === 1) {
            canvas.setActiveObject(selectableChildren[0]);
        }
        canvas.requestRenderAll();
    } finally {
        isSyncingLayerSelection = false;
        isHistoryProcessing = false;
    }

    lastClickedLayerObj = children[children.length - 1] || null;
    updateLayersPanel();
    updateInfoBar();
    syncSelectQuickButtons();
    syncPropertiesPanel();
    saveHistory(true, `Desagrupar: ${groupName}`, 'layers');
    showToast(`Grupo desagrupado (${children.length} capas).`, 'info', 1600);
}

btnToggleMultiSelect.addEventListener('click', () => {
    isLayerMultiSelectMode = !isLayerMultiSelectMode;
    btnToggleMultiSelect.classList.toggle('active', isLayerMultiSelectMode);
    layersList.classList.toggle('is-multi-mode', isLayerMultiSelectMode);
    syncLayerHeaderControls();
    if (isLayerMultiSelectMode) {
        showToast('Toca varias capas para seleccionarlas y luego pulsa Alinear.', 'info', 2200);
    }
});
btnMultiSelectAll.addEventListener('click', () => {
    const unlocked = canvas.getObjects().filter(o => o.name !== 'CropOverlay' && !o.locked);
    if (unlocked.length === 0) return showToast('No hay capas desbloqueadas para seleccionar.', 'info', 1600);
    setLayerSelection(unlocked);
});
btnMultiGroup.addEventListener('click', groupSelectedLayers);
btnMultiUngroup.addEventListener('click', ungroupActiveLayer);
btnMultiGoProps.addEventListener('click', () => switchDockTab('props'));
btnMultiClear.addEventListener('click', () => {
    isLayerMultiSelectMode = false;
    btnToggleMultiSelect.classList.remove('active');
    layersList.classList.remove('is-multi-mode');
    setLayerSelection([]);
});

function setLayerLocked(obj, locked) {
    if (!obj) return;
    obj.set({
        locked: !!locked, selectable: !locked, evented: !locked, hasControls: !locked,
        lockMovementX: !!locked, lockMovementY: !!locked, lockScalingX: !!locked, lockScalingY: !!locked, lockRotation: !!locked
    });
    if (locked && canvas.getActiveObject() === obj) obj.setCoords();
    canvas.renderAll(); updateLayersPanel(); syncSelectQuickButtons(); syncPropertiesPanel(); saveHistory();
}

function renderLayerThumbnail(obj, thumbCanvas) {
    const ctx = thumbCanvas.getContext('2d'), size = thumbCanvas.width;
    ctx.clearRect(0, 0, size, size);
    const prevOp = obj.opacity, prevVis = obj.visible;
    let el = null;
    try {
        const w = obj.group ? Math.abs((obj.width || 1) * (obj.scaleX || 1)) : obj.getScaledWidth();
        const h = obj.group ? Math.abs((obj.height || 1) * (obj.scaleY || 1)) : obj.getScaledHeight();
        const mult = Math.min(1, size / Math.max(w, h, 1));
        obj.opacity = 1; obj.visible = true;
        el = obj.toCanvasElement({ multiplier: mult });
        if (!el || !el.width || !el.height) return false;
        const avail = size - 8, scale = Math.min(avail / el.width, avail / el.height);
        ctx.drawImage(el, (size - el.width * scale) / 2, (size - el.height * scale) / 2, el.width * scale, el.height * scale);
        return true;
    } catch {
        return false;
    } finally {
        obj.opacity = prevOp; obj.visible = prevVis;
        releaseCanvas(el);
    }
}

function syncLayerHeaderControls() {
    const activeObj = canvas.getActiveObject();
    const selected = getSelectedLayerObjects();
    const isSingle = isEditableSingleLayer(activeObj);
    const isMulti = !!activeObj && activeObj.type === 'activeSelection';
    const isSingleGroup = isSingle && activeObj.type === 'group';
    const unlockedSelected = selected.filter(o => !o.locked);
    const objects = canvas.getObjects().filter(o => o.name !== 'CropOverlay');
    const activeIdx = isSingle ? objects.indexOf(activeObj) : -1;
    const isLocked = isSingle && !!activeObj.locked;

    layerBlendSelect.disabled = !isSingle || isLocked;
    layerOpacitySlider.disabled = !isSingle || isLocked;
    if (isSingle) {
        layerBlendSelect.value = activeObj.globalCompositeOperation || 'source-over';
        const opPct = Math.round((activeObj.opacity ?? 1) * 100);
        layerOpacitySlider.value = opPct; layerOpacityVal.textContent = `${opPct}%`;
    } else {
        layerBlendSelect.value = 'source-over'; layerOpacitySlider.value = 100; layerOpacityVal.textContent = '100%';
    }

    btnRenameLayer.disabled = !isSingle;
    btnDuplicateLayer.disabled = !isSingle;
    btnMergeLayerDown.disabled = !isSingle || isLocked || activeIdx <= 0 || !!(objects[activeIdx - 1] && objects[activeIdx - 1].locked);
    btnDeleteLayer.disabled = isMulti ? unlockedSelected.length === 0 : (!isSingle || isLocked);

    const canGroup = isMulti && unlockedSelected.length >= 2;
    const canUngroup = isSingleGroup && !isLocked;
    const showMultiBar = isLayerMultiSelectMode || selected.length >= 2 || isSingleGroup;

    layersMultiBar.classList.toggle('visible', showMultiBar);
    layersList.classList.toggle('is-multi-mode', isLayerMultiSelectMode);

    if (showMultiBar) {
        if (isSingleGroup && !isLayerMultiSelectMode) {
            const count = typeof activeObj.size === 'function' ? activeObj.size() : (activeObj._objects?.length || 0);
            layersMultiCount.textContent = `Grupo · ${count} elem.`;
        } else {
            layersMultiCount.textContent = selected.length === 0
                ? 'Toca capas…'
                : (selected.length === 1 ? '1 capa sel.' : `${selected.length} capas sel.`);
        }

        btnMultiSelectAll.style.display = (isSingleGroup && !isLayerMultiSelectMode) ? 'none' : 'inline-flex';
        btnMultiGroup.style.display = canGroup ? 'inline-flex' : 'none';
        btnMultiUngroup.style.display = canUngroup ? 'inline-flex' : 'none';
        btnMultiGoProps.style.display = (isSingleGroup && !isLayerMultiSelectMode) ? 'none' : 'inline-flex';
        btnMultiGoProps.disabled = selected.length < 2;
        btnMultiGoProps.textContent = selected.length >= 3 ? 'Distribuir' : 'Alinear';
    }
}

layerBlendSelect.addEventListener('change', () => {
    const obj = canvas.getActiveObject();
    if (!isEditableSingleLayer(obj) || !guardUnlocked(obj)) return;
    obj.set('globalCompositeOperation', layerBlendSelect.value);
    canvas.renderAll(); updateLayersPanel(); saveHistory();
});
layerOpacitySlider.addEventListener('input', () => {
    const obj = canvas.getActiveObject();
    if (!isEditableSingleLayer(obj) || obj.locked) return;
    const val = parseInt(layerOpacitySlider.value, 10);
    layerOpacityVal.textContent = `${val}%`;
    obj.set('opacity', val / 100);
    if (obj.type === 'image') {
        const fOp = $('filter-opacity'), fOpVal = $('filter-opacity-val');
        if (fOp) fOp.value = (val / 100).toFixed(2);
        if (fOpVal) fOpVal.textContent = `${val}%`;
    }
    canvas.renderAll();
});
layerOpacitySlider.addEventListener('change', () => {
    const obj = canvas.getActiveObject();
    if (isEditableSingleLayer(obj) && !obj.locked) { updateLayersPanel(); saveHistory(); }
});

function startRenameLayer(obj, nameSpan, ancestors = []) {
    const lockedAncestor = ancestors.find(a => a && a.locked);
    if (lockedAncestor) {
        return showToast('Desbloquea el grupo padre antes de renombrar sus capas.', 'error', 2200);
    }
    const currentName = nameSpan.textContent, input = document.createElement('input');
    input.type = 'text'; input.value = currentName; input.className = 'layer-rename-input';
    let finished = false;
    const commit = () => {
        if (finished) return; finished = true;
        const newName = input.value.trim();
        if (newName && newName !== currentName) {
            obj.set('name', newName);
            saveHistory(true, ancestors.length ? `Renombrar: ${newName}` : null, 'edit');
        }
        updateLayersPanel();
    };
    const cancel = () => { if (finished) return; finished = true; updateLayersPanel(); };
    input.addEventListener('click', e => e.stopPropagation());
    input.addEventListener('dblclick', e => e.stopPropagation());
    input.addEventListener('keydown', e => {
        if (e.key === 'Enter') { e.preventDefault(); commit(); }
        else if (e.key === 'Escape') { e.preventDefault(); cancel(); }
    });
    input.addEventListener('blur', commit);
    nameSpan.replaceWith(input); input.focus(); input.select();
}

function duplicateActiveLayer() {
    const activeObj = canvas.getActiveObject();
    if (!isEditableSingleLayer(activeObj)) return;
    activeObj.clone((cloned) => {
        const baseName = activeObj.name || activeObj.type;
        cloned.set({
            left: activeObj.left + 20, top: activeObj.top + 20,
            name: baseName.includes('(copia)') ? baseName : `${baseName} (copia)`,
            locked: false, selectable: true, evented: true, hasControls: true,
            lockMovementX: false, lockMovementY: false, lockScalingX: false, lockScalingY: false, lockRotation: false
        });
        canvas.insertAt(cloned, canvas.getObjects().indexOf(activeObj) + 1, false);
        canvas.setActiveObject(cloned);
        canvas.renderAll();
    }, SERIALIZED_PROPS);
}

btnRenameLayer.addEventListener('click', () => {
    const obj = canvas.getActiveObject();
    if (!isEditableSingleLayer(obj)) return;
    const nameSpan = layersList.querySelector('.layer-item.is-top-level.active .layer-name');
    if (nameSpan) startRenameLayer(obj, nameSpan);
});
btnDuplicateLayer.addEventListener('click', duplicateActiveLayer);
btnMergeLayerDown.addEventListener('click', () => { const obj = canvas.getActiveObject(); if (isEditableSingleLayer(obj)) mergeLayerDown(obj); });
btnDeleteLayer.addEventListener('click', deleteSelectedLayers);

function attachLayerDragReorder(handle, li) {
    handle.addEventListener('pointerdown', (e) => {
        e.preventDefault(); e.stopPropagation();
        handle.setPointerCapture(e.pointerId);
        const startY = e.clientY;
        let moved = false, dropTargetLi = null, dropPosition = null;
        li.classList.add('is-dragging');
        const clearInd = () => layersList.querySelectorAll('.layer-item.is-top-level').forEach(el => el.classList.remove('drag-over-top', 'drag-over-bottom'));

        const onMove = (ev) => {
            if (Math.abs(ev.clientY - startY) > 4) moved = true;
            if (!moved) return;
            clearInd(); dropTargetLi = null; dropPosition = null;
            for (const item of layersList.querySelectorAll('.layer-item.is-top-level')) {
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
            li.classList.remove('is-dragging'); clearInd();
            if (!moved || !dropTargetLi || !dropPosition) return;
            const items = Array.from(layersList.querySelectorAll('.layer-item.is-top-level')).filter(el => el !== li);
            const targetIdx = items.indexOf(dropTargetLi);
            if (targetIdx === -1) return;
            items.splice(dropPosition === 'top' ? targetIdx : targetIdx + 1, 0, li);
            items.slice().reverse().map(el => el._fabricObj).filter(Boolean).forEach((obj, idx) => canvas.moveTo(obj, idx));
            if (cropRect) cropRect.bringToFront();
            canvas.renderAll(); updateLayersPanel(); saveHistory();
        };
        handle.addEventListener('pointermove', onMove);
        handle.addEventListener('pointerup', onEnd);
        handle.addEventListener('pointercancel', onEnd);
    });
}

function toggleChildLayerVisibility(child, ancestors, childLabel) {
    const lockedAncestor = ancestors.find(a => a && a.locked);
    if (lockedAncestor) {
        return showToast('Desbloquea el grupo padre para cambiar la visibilidad de sus capas.', 'error', 2200);
    }
    if (child.locked) {
        return showToast('La capa hija está bloqueada.', 'error', 1800);
    }

    child.set('visible', !child.visible);
    child.set('dirty', true);
    ancestors.forEach(group => group.set('dirty', true));

    canvas.requestRenderAll();
    updateLayersPanel();
    saveHistory(true, `${child.visible ? 'Mostrar' : 'Ocultar'}: ${childLabel}`, 'layers');

    if (child.visible && ancestors.some(a => !a.visible)) {
        showToast('Grupo padre oculto: muestra el grupo para ver esta capa.', 'info', 2200);
    }
}

function moveChildLayerInGroup(parentGroup, ancestors, child, targetIndex, actionLabel) {
    if (ancestors.some(a => a && a.locked)) {
        return showToast('Desbloquea el grupo padre antes de reordenar sus capas.', 'error', 2200);
    }
    if (child.locked) {
        return showToast('La capa hija está bloqueada.', 'error', 1800);
    }

    const list = parentGroup && parentGroup._objects;
    if (!Array.isArray(list) || list.length < 2) return;

    const fromIdx = list.indexOf(child);
    if (fromIdx === -1) return;

    const toIdx = Math.max(0, Math.min(list.length - 1, targetIndex));
    if (fromIdx === toIdx) return;

    list.splice(fromIdx, 1);
    list.splice(toIdx, 0, child);

    child.set('dirty', true);
    ancestors.forEach(group => {
        group.set('dirty', true);
        group.setCoords();
    });

    canvas.requestRenderAll();
    updateLayersPanel();
    saveHistory(true, actionLabel, 'layers');
}

function attachChildLayerDragReorder(handle, li, parentGroup, ancestors, child, childLabel) {
    const isBlocked = () =>
        ancestors.some(a => a && a.locked) ||
        !!child.locked ||
        !Array.isArray(parentGroup._objects) ||
        parentGroup._objects.length < 2;

    handle.addEventListener('pointerdown', (e) => {
        if (e.button === 2 || isBlocked()) return;
        e.preventDefault();
        e.stopPropagation();
        try { handle.setPointerCapture(e.pointerId); } catch {}

        const startY = e.clientY;
        let moved = false;
        let dropTargetLi = null;
        let dropPosition = null;
        li.classList.add('is-dragging');

        const getSiblings = () => Array.from(layersList.querySelectorAll('.layer-item.is-child'))
            .filter(el => el._parentGroup === parentGroup);
        const clearInd = () => getSiblings().forEach(el => el.classList.remove('drag-over-top', 'drag-over-bottom'));

        const onMove = (ev) => {
            if (Math.abs(ev.clientY - startY) > 4) moved = true;
            if (!moved) return;
            clearInd();
            dropTargetLi = null;
            dropPosition = null;

            for (const item of getSiblings()) {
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
            clearInd();
            if (!moved || !dropTargetLi || !dropPosition) return;

            const items = getSiblings().filter(el => el !== li);
            const targetIdx = items.indexOf(dropTargetLi);
            if (targetIdx === -1) return;

            items.splice(dropPosition === 'top' ? targetIdx : targetIdx + 1, 0, li);
            const nextOrder = items.slice().reverse().map(el => el._fabricObj).filter(Boolean);
            const list = parentGroup._objects;
            if (!Array.isArray(list) || nextOrder.length !== list.length) return;
            if (!nextOrder.some((obj, idx) => obj !== list[idx])) return;

            list.splice(0, list.length, ...nextOrder);
            child.set('dirty', true);
            ancestors.forEach(group => {
                group.set('dirty', true);
                group.setCoords();
            });

            canvas.requestRenderAll();
            updateLayersPanel();
            saveHistory(true, `Reordenar en grupo: ${childLabel}`, 'layers');
        };

        handle.addEventListener('pointermove', onMove);
        handle.addEventListener('pointerup', onEnd);
        handle.addEventListener('pointercancel', onEnd);
    });
}

function applyMatrixToObject(obj, matrix) {
    const opt = fabric.util.qrDecompose(matrix);
    obj.set({
        scaleX: Math.abs(opt.scaleX),
        scaleY: Math.abs(opt.scaleY),
        flipX: opt.scaleX < 0,
        flipY: opt.scaleY < 0,
        skewX: opt.skewX,
        skewY: opt.skewY,
        angle: opt.angle
    });
    obj.setPositionByOrigin(new fabric.Point(opt.translateX, opt.translateY), 'center', 'center');
    obj.setCoords();
}

function refitGroupBoundsPreservingChildren(group) {
    const children = group._objects;
    if (!Array.isArray(children) || children.length === 0) return;

    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const s of children) {
        const dim = s._getNonTransformedDimensions();
        const hw = dim.x / 2, hh = dim.y / 2;
        const m = s.calcOwnMatrix();
        const corners = [
            fabric.util.transformPoint(new fabric.Point(-hw, -hh), m),
            fabric.util.transformPoint(new fabric.Point(hw, -hh), m),
            fabric.util.transformPoint(new fabric.Point(hw, hh), m),
            fabric.util.transformPoint(new fabric.Point(-hw, hh), m)
        ];
        for (const pt of corners) {
            if (pt.x < minX) minX = pt.x;
            if (pt.x > maxX) maxX = pt.x;
            if (pt.y < minY) minY = pt.y;
            if (pt.y > maxY) maxY = pt.y;
        }
    }

    const newW = Math.max(1, maxX - minX);
    const newH = Math.max(1, maxY - minY);
    const dx = (minX + maxX) / 2;
    const dy = (minY + maxY) / 2;

    const oldGroupMatrix = group.calcOwnMatrix();
    const newCenterOuter = fabric.util.transformPoint(new fabric.Point(dx, dy), oldGroupMatrix);

    for (const s of children) {
        s.left -= dx;
        s.top -= dy;
        s.set('dirty', true);
        s.setCoords();
    }

    group.set({ width: newW, height: newH, dirty: true });
    group.setPositionByOrigin(newCenterOuter, 'center', 'center');
    group.setCoords();
}

function extractChildLayerFromGroup(parentGroup, ancestors, child, childLabel) {
    if (ancestors.some(a => a && a.locked)) {
        return showToast('Desbloquea el grupo padre antes de extraer sus capas.', 'error', 2200);
    }
    if (child.locked) {
        return showToast('La capa hija está bloqueada.', 'error', 1800);
    }
    if (!parentGroup || !Array.isArray(parentGroup._objects)) return;

    const childIdx = parentGroup._objects.indexOf(child);
    if (childIdx === -1) return;

    const rootGroup = ancestors[0];
    const rootIdx = canvas.getObjects().indexOf(rootGroup);

    // Calcular matriz mundial exacta y propiedades visuales heredadas antes de tocar los grupos
    let worldMatrix = child.calcOwnMatrix();
    let effOpacity = child.opacity ?? 1;
    let effBlend = child.globalCompositeOperation || 'source-over';
    let effVisible = child.visible !== false;

    for (let i = ancestors.length - 1; i >= 0; i--) {
        const g = ancestors[i];
        worldMatrix = fabric.util.multiplyTransformMatrices(g.calcOwnMatrix(), worldMatrix);
        effOpacity *= (g.opacity ?? 1);
        if (effBlend === 'source-over' && g.globalCompositeOperation && g.globalCompositeOperation !== 'source-over') {
            effBlend = g.globalCompositeOperation;
        }
        if (g.visible === false) effVisible = false;
    }

    let rootGroupRemoved = false;

    isHistoryProcessing = true;
    isSyncingLayerSelection = true;
    try {
        canvas.discardActiveObject();

        // Extraer la hija del contenedor padre directo
        parentGroup._objects.splice(childIdx, 1);
        delete child.group;

        // Reajustar caja de padre y ancestros (o eliminar si alguno queda vacío)
        for (let i = ancestors.length - 1; i >= 0; i--) {
            const grp = ancestors[i];
            if (!Array.isArray(grp._objects) || grp._objects.length === 0) {
                if (i > 0) {
                    const outer = ancestors[i - 1];
                    const gIdx = outer._objects.indexOf(grp);
                    if (gIdx > -1) outer._objects.splice(gIdx, 1);
                } else {
                    canvas.remove(grp);
                    rootGroupRemoved = true;
                }
                if (grp._cacheCanvas) {
                    releaseCanvas(grp._cacheCanvas);
                    grp._cacheCanvas = null;
                    grp._cacheContext = null;
                }
                expandedGroups.delete(grp);
            } else {
                refitGroupBoundsPreservingChildren(grp);
            }
        }

        // Restaurar controles y aplicar transformación mundial en el nivel principal
        const isLocked = !!child.locked;
        if (Object.prototype.hasOwnProperty.call(child, '__origHasControls')) {
            child.hasControls = isLocked ? false : child.__origHasControls;
            delete child.__origHasControls;
        } else {
            child.hasControls = !isLocked;
        }

        child.set({
            opacity: Number(effOpacity.toFixed(3)),
            globalCompositeOperation: effBlend,
            visible: effVisible,
            selectable: !isLocked,
            evented: !isLocked,
            dirty: true
        });
        applyMatrixToObject(child, worldMatrix);

        const targetZ = rootIdx >= 0
            ? (rootGroupRemoved ? rootIdx : rootIdx + 1)
            : canvas.getObjects().length;

        canvas.insertAt(child, Math.min(Math.max(0, targetZ), canvas.getObjects().length), false);
        if (cropRect) cropRect.bringToFront();

        if (!isLocked) canvas.setActiveObject(child);
        canvas.requestRenderAll();
    } finally {
        isSyncingLayerSelection = false;
        isHistoryProcessing = false;
    }

    lastClickedLayerObj = child;
    updateLayersPanel();
    updateInfoBar();
    syncSelectQuickButtons();
    syncPropertiesPanel();
    syncSlidersFromActiveObject();
    syncTextControlsFromActive();
    saveHistory(true, `Extraer de grupo: ${childLabel}`, 'layers');
    showToast(`"${childLabel}" extraída al nivel principal.`, 'info', 1800);
}

function appendGroupChildRows(groupObj, ancestors, depth, parentHidden) {
    const children = Array.isArray(groupObj._objects) ? groupObj._objects : [];
    const rootGroup = ancestors[0];
    const ancestorLocked = ancestors.some(a => a && a.locked);
    const canReorderGroup = !ancestorLocked && children.length > 1;

    for (let i = children.length - 1; i >= 0; i--) {
        const child = children[i];
        const li = document.createElement('li');
        const isGroup = child.type === 'group';
        const childName = child.name || `${child.type.charAt(0).toUpperCase() + child.type.slice(1)} ${i + 1}`;
        const childLocked = ancestorLocked || !!child.locked;

        li.className = 'layer-item is-child';
        li._fabricObj = child;
        li._parentGroup = groupObj;
        li.style.setProperty('--depth', String(Math.min(depth, 4)));
        if (!child.visible) li.classList.add('is-hidden');
        if (parentHidden) li.classList.add('is-parent-hidden');

        li.addEventListener('click', (e) => {
            if (e.target.closest('button') || e.target.closest('.layer-drag-handle') || e.target.tagName === 'INPUT') return;
            if (canvas.getActiveObject() !== rootGroup) {
                lastClickedLayerObj = rootGroup;
                setLayerSelection([rootGroup]);
            }
        });

        const dragHandle = document.createElement('span');
        const dragEnabled = canReorderGroup && !child.locked;
        dragHandle.className = `layer-drag-handle${dragEnabled ? '' : ' is-disabled'}`;
        dragHandle.title = dragEnabled ? 'Arrastrar para reordenar dentro del grupo' : 'No reordenable';
        dragHandle.innerHTML = ICONS.grip;
        attachChildLayerDragReorder(dragHandle, li, groupObj, ancestors, child, childName);

        const expandControl = isGroup
            ? createLayerExpandButton(child)
            : Object.assign(document.createElement('span'), { className: 'layer-expand-spacer' });

        const thumbWrap = createLayerThumbElement(child);

        const metaDiv = document.createElement('div');
        metaDiv.className = 'layer-meta';
        const nameSpan = document.createElement('span');
        nameSpan.className = 'layer-name';
        nameSpan.title = 'Doble clic o pulsa el lápiz para renombrar';
        nameSpan.textContent = childName;
        nameSpan.addEventListener('dblclick', (e) => {
            e.stopPropagation();
            startRenameLayer(child, nameSpan, ancestors);
        });

        const subMeta = document.createElement('span');
        subMeta.className = 'layer-submeta';
        const blendText = `${BLEND_MODE_LABELS[child.globalCompositeOperation || 'source-over'] || 'Normal'} · ${Math.round((child.opacity ?? 1) * 100)}%`;
        if (isGroup) {
            const count = typeof child.size === 'function' ? child.size() : (child._objects?.length || 0);
            subMeta.innerHTML = `<span class="layer-group-badge">Grupo · ${count}</span>${blendText}`;
        } else {
            subMeta.textContent = blendText;
        }
        metaDiv.append(nameSpan, subMeta);

        const actionsDiv = document.createElement('div');
        actionsDiv.className = 'layer-actions';

        const orderStack = document.createElement('div');
        orderStack.className = 'layer-order-stack';

        const btnUp = document.createElement('button');
        btnUp.type = 'button';
        btnUp.innerHTML = ICONS.chevronUp;
        btnUp.title = 'Subir capa dentro del grupo (traer adelante)';
        btnUp.disabled = childLocked || i >= children.length - 1;
        btnUp.onclick = (e) => {
            e.stopPropagation();
            moveChildLayerInGroup(groupObj, ancestors, child, i + 1, `Subir en grupo: ${childName}`);
        };

        const btnDown = document.createElement('button');
        btnDown.type = 'button';
        btnDown.innerHTML = ICONS.chevronDown;
        btnDown.title = 'Bajar capa dentro del grupo (enviar atrás)';
        btnDown.disabled = childLocked || i <= 0;
        btnDown.onclick = (e) => {
            e.stopPropagation();
            moveChildLayerInGroup(groupObj, ancestors, child, i - 1, `Bajar en grupo: ${childName}`);
        };

        orderStack.append(btnUp, btnDown);
		
		const btnExtract = document.createElement('button');
        btnExtract.type = 'button';
        btnExtract.className = 'btn-extract-child';
        btnExtract.innerHTML = ICONS.extract;
        btnExtract.title = 'Extraer capa al nivel principal (sin desagrupar el resto)';
        btnExtract.disabled = childLocked;
        btnExtract.onclick = (e) => {
            e.stopPropagation();
            extractChildLayerFromGroup(groupObj, ancestors, child, childName);
        };
		
        const btnEdit = document.createElement('button');
        btnEdit.type = 'button';
        btnEdit.innerHTML = ICONS.edit;
        btnEdit.title = 'Renombrar capa hija';
        btnEdit.disabled = ancestorLocked;
        btnEdit.onclick = (e) => {
            e.stopPropagation();
            startRenameLayer(child, nameSpan, ancestors);
        };

        const btnVis = document.createElement('button');
        btnVis.type = 'button';
        btnVis.innerHTML = child.visible ? ICONS.eye : ICONS.eyeOff;
        btnVis.title = child.visible ? 'Ocultar capa hija' : 'Mostrar capa hija';
        btnVis.disabled = childLocked;
        btnVis.onclick = (e) => {
            e.stopPropagation();
            toggleChildLayerVisibility(child, ancestors, childName);
        };

        actionsDiv.append(orderStack, btnExtract, btnEdit, btnVis);
        li.append(dragHandle, expandControl, thumbWrap, metaDiv, actionsDiv);
        layersList.appendChild(li);

        if (isGroup && expandedGroups.has(child)) {
            appendGroupChildRows(child, [...ancestors, child], depth + 1, parentHidden || !child.visible);
        }
    }
}

function createLayerExpandButton(groupObj) {
    const btn = document.createElement('button');
    const isExpanded = expandedGroups.has(groupObj);
    btn.type = 'button';
    btn.className = `layer-expand-btn${isExpanded ? ' is-expanded' : ''}`;
    btn.setAttribute('aria-expanded', String(isExpanded));
    btn.title = isExpanded ? 'Contraer grupo' : 'Expandir grupo';
    btn.innerHTML = ICONS.chevronRight;
    btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (expandedGroups.has(groupObj)) expandedGroups.delete(groupObj);
        else expandedGroups.add(groupObj);
        updateLayersPanel();
    });
    return btn;
}

function createLayerThumbElement(obj) {
    const thumbWrap = document.createElement('div');
    thumbWrap.className = 'layer-thumb-wrap';
    const thumbCanvas = document.createElement('canvas');
    thumbCanvas.className = 'layer-thumb';
    thumbCanvas.width = 64;
    thumbCanvas.height = 64;
    if (renderLayerThumbnail(obj, thumbCanvas)) thumbWrap.appendChild(thumbCanvas);
    else {
        releaseCanvas(thumbCanvas);
        thumbWrap.innerHTML = obj.type === 'group'
            ? ICONS.group
            : (obj.type === 'image' ? ICONS.image : (obj.type === 'i-text' ? ICONS.text : ICONS.shape));
    }
    return thumbWrap;
}

function updateLayersPanel() {
    layersList.querySelectorAll('canvas.layer-thumb').forEach(releaseCanvas);
    layersList.innerHTML = '';
    const objects = canvas.getObjects().filter(o => o.name !== 'CropOverlay');
    const selectedSet = new Set(getSelectedLayerObjects());
    if (layersCountBadge) layersCountBadge.textContent = objects.length;
    syncLayerHeaderControls();
    if (objects.length === 0) { layersList.innerHTML = '<li class="layer-empty">Sin capas en el lienzo</li>'; return; }

    for (let i = objects.length - 1; i >= 0; i--) {
        const obj = objects[i], li = document.createElement('li');
        const isGroup = obj.type === 'group';
        li.className = 'layer-item is-top-level';
        li._fabricObj = obj;
        if (selectedSet.has(obj)) li.classList.add('active');
        if (!obj.visible) li.classList.add('is-hidden');
        if (obj.locked) li.classList.add('is-locked-row');

        li.addEventListener('click', (e) => {
            if (e.target.closest('button') || e.target.closest('.layer-drag-handle') || e.target.tagName === 'INPUT') return;
            if (e.shiftKey) {
                selectLayerRange(obj, e.ctrlKey || e.metaKey);
            } else if (isLayerMultiSelectMode || e.ctrlKey || e.metaKey) {
                toggleLayerInSelection(obj);
            } else {
                lastClickedLayerObj = obj;
                setLayerSelection([obj]);
            }
        });

        const dragHandle = document.createElement('span');
        dragHandle.className = 'layer-drag-handle'; dragHandle.title = 'Arrastrar para reordenar'; dragHandle.innerHTML = ICONS.grip;
        attachLayerDragReorder(dragHandle, li);

        const checkBox = document.createElement('span');
        checkBox.className = 'layer-check';
        checkBox.setAttribute('aria-hidden', 'true');

        const expandControl = isGroup ? createLayerExpandButton(obj) : null;
        const thumbWrap = createLayerThumbElement(obj);

        const metaDiv = document.createElement('div'); metaDiv.className = 'layer-meta';
        const nameSpan = document.createElement('span'); nameSpan.className = 'layer-name'; nameSpan.title = 'Doble clic para renombrar';
        nameSpan.textContent = obj.name || `${obj.type.charAt(0).toUpperCase() + obj.type.slice(1)} ${i + 1}`;
        nameSpan.addEventListener('dblclick', e => { e.stopPropagation(); startRenameLayer(obj, nameSpan); });

        const subMeta = document.createElement('span'); subMeta.className = 'layer-submeta';
        const blendLabel = `${BLEND_MODE_LABELS[obj.globalCompositeOperation || 'source-over'] || 'Normal'} · ${Math.round((obj.opacity ?? 1) * 100)}%${obj.locked ? ' · Bloq.' : ''}`;
        if (isGroup) {
            const count = typeof obj.size === 'function' ? obj.size() : (obj._objects?.length || 0);
            subMeta.innerHTML = `<span class="layer-group-badge">Grupo · ${count}</span>${blendLabel}`;
        } else {
            subMeta.textContent = blendLabel;
        }
        metaDiv.append(nameSpan, subMeta);

        const actionsDiv = document.createElement('div'); actionsDiv.className = 'layer-actions';
        const btnLock = document.createElement('button');
        btnLock.className = obj.locked ? 'is-locked' : ''; btnLock.innerHTML = obj.locked ? ICONS.lock : ICONS.unlock;
        btnLock.title = obj.locked ? 'Desbloquear capa' : 'Bloquear capa';
        btnLock.onclick = e => { e.stopPropagation(); setLayerLocked(obj, !obj.locked); };

        const btnVis = document.createElement('button');
        btnVis.innerHTML = obj.visible ? ICONS.eye : ICONS.eyeOff;
        btnVis.title = obj.visible ? 'Ocultar capa' : 'Mostrar capa';
        btnVis.onclick = e => { e.stopPropagation(); obj.set('visible', !obj.visible); canvas.renderAll(); updateLayersPanel(); saveHistory(); };

        actionsDiv.append(btnLock, btnVis);
        if (expandControl) li.append(dragHandle, checkBox, expandControl, thumbWrap, metaDiv, actionsDiv);
        else li.append(dragHandle, checkBox, thumbWrap, metaDiv, actionsDiv);
        layersList.appendChild(li);

        if (isGroup && expandedGroups.has(obj)) {
            appendGroupChildRows(obj, [obj], 1, !obj.visible);
        }
    }
}

function mergeLayerDown(topObj) {
    const objects = canvas.getObjects().filter(o => o.name !== 'CropOverlay');
    const topIdx = objects.indexOf(topObj);
    if (topIdx <= 0) return;
    const bottomObj = objects[topIdx - 1];
    if (topObj.locked || bottomObj.locked) return showToast('Desbloquea ambas capas antes de fusionarlas.', 'error');
    if (!topObj.visible && !bottomObj.visible) return showToast('Ambas capas están ocultas.', 'error');

    const tb = topObj.getBoundingRect(true, true), bb = bottomObj.getBoundingRect(true, true);
    const minX = Math.min(tb.left, bb.left), minY = Math.min(tb.top, bb.top);
    const finalW = Math.max(1, Math.max(tb.left + tb.width, bb.left + bb.width) - minX);
    const finalH = Math.max(1, Math.max(tb.top + tb.height, bb.top + bb.height) - minY);
    const mult = (!isIOS || (finalW * 2 <= MAX_IOS_CANVAS_DIM && finalH * 2 <= MAX_IOS_CANVAS_DIM)) ? 2 : 1;

    const visMap = new Map();
    canvas.getObjects().forEach(o => { visMap.set(o, o.visible); o.visible = (o === topObj || o === bottomObj) && visMap.get(o); });
    const originalVpt = canvas.viewportTransform.slice(), originalBg = canvas.backgroundColor;
    canvas.backgroundColor = 'transparent';
    canvas.setViewportTransform([1, 0, 0, 1, 0, 0]);

    let mergedCanvas = null;
    try { mergedCanvas = canvas.toCanvasElement(mult, { left: minX, top: minY, width: finalW, height: finalH }); }
    finally { canvas.backgroundColor = originalBg; canvas.setViewportTransform(originalVpt); canvas.getObjects().forEach(o => o.visible = visMap.get(o)); }
    if (!mergedCanvas) return showToast('No se pudieron fusionar las capas.', 'error');

    isHistoryProcessing = true;
    canvasToFabricImage(mergedCanvas, {
        left: minX + finalW / 2, top: minY + finalH / 2, originX: 'center', originY: 'center',
        scaleX: 1 / mult, scaleY: 1 / mult, name: 'Capa Fusionada'
    }, (mergedImg) => {
        const realIdx = canvas.getObjects().indexOf(bottomObj);
        canvas.remove(topObj); canvas.remove(bottomObj);
        disposeFabricObjectResources(topObj); disposeFabricObjectResources(bottomObj);
        canvas.insertAt(mergedImg, Math.max(0, realIdx), false);
        canvas.setActiveObject(mergedImg);
        isHistoryProcessing = false;
        saveHistory(); updateLayersPanel(); updateInfoBar(); syncPropertiesPanel(); canvas.renderAll();
    }, () => { isHistoryProcessing = false; showToast('Memoria insuficiente al fusionar capas.', 'error'); });
}

// Propiedades numéricas, alineación y distribución
const propsEmpty = $('props-empty'), propsContent = $('props-content'), propsLockBanner = $('props-lock-banner'), propsLayerMeta = $('props-layer-meta');
const propX = $('prop-x'), propY = $('prop-y'), propW = $('prop-w'), propH = $('prop-h'), btnPropLockRatio = $('btn-prop-lock-ratio');
const propAngle = $('prop-angle'), propAngleSlider = $('prop-angle-slider'), propAlignBtns = document.querySelectorAll('.prop-align-btn');
const btnPropFitCanvas = $('btn-prop-fit-canvas'), btnPropResetTransform = $('btn-prop-reset-transform');
const propsAlignTitle = $('props-align-title'), propsDistHint = $('props-dist-hint'), btnDistH = $('btn-dist-h'), btnDistV = $('btn-dist-v');

function syncPropertiesPanel() {
    const obj = canvas.getActiveObject();
    const isSingle = isEditableSingleLayer(obj);
    const isMulti = !!obj && obj.type === 'activeSelection';
    const valid = isSingle || isMulti;

    propsEmpty.style.display = valid ? 'none' : 'block';
    propsContent.style.display = valid ? 'flex' : 'none';
    if (!valid) return;

    const members = isMulti ? obj.getObjects().filter(o => o && !o.locked) : [];
    const locked = isSingle && !!obj.locked;

    propsLockBanner.classList.toggle('visible', locked);
    propsLayerMeta.textContent = isMulti
        ? `${members.length} capas`
        : (obj.type === 'group'
            ? `Grupo (${typeof obj.size === 'function' ? obj.size() : (obj._objects?.length || 0)})`
            : (obj.type === 'image' ? 'Imagen' : (obj.type === 'i-text' ? 'Texto' : 'Vector')));

    const br = obj.getBoundingRect(true, true);
    const angle = Math.round(((obj.angle || 0) + 180) % 360 - 180);

    if (document.activeElement !== propX) propX.value = Math.round(br.left);
    if (document.activeElement !== propY) propY.value = Math.round(br.top);
    if (document.activeElement !== propW) propW.value = Math.round(isMulti ? br.width : obj.getScaledWidth());
    if (document.activeElement !== propH) propH.value = Math.round(isMulti ? br.height : obj.getScaledHeight());
    if (document.activeElement !== propAngle) propAngle.value = Math.round(obj.angle || 0);
    if (document.activeElement !== propAngleSlider) propAngleSlider.value = Math.max(-180, Math.min(180, angle));

    [propX, propY, propW, propH, propAngle, propAngleSlider, btnPropFitCanvas, btnPropResetTransform].forEach(el => {
        el.disabled = locked || isMulti;
    });

    if (propsAlignTitle) propsAlignTitle.textContent = isMulti ? 'Alinear selección' : 'Alinear al lienzo';
    propAlignBtns.forEach(btn => {
        btn.disabled = isMulti ? members.length < 2 : locked;
    });

    const canDistribute = isMulti && members.length >= 3;
    btnDistH.disabled = !canDistribute;
    btnDistV.disabled = !canDistribute;
    if (propsDistHint) propsDistHint.textContent = canDistribute ? 'Listo' : '3+ capas';
}

$('btn-props-unlock').addEventListener('click', () => { const o = canvas.getActiveObject(); if (isEditableSingleLayer(o)) setLayerLocked(o, false); });
btnPropLockRatio.addEventListener('click', () => btnPropLockRatio.classList.toggle('active'));

function applyNumericPosition(axis, val, save = false) {
    const obj = canvas.getActiveObject();
    if (!isEditableSingleLayer(obj) || obj.locked || Number.isNaN(val)) return;
    const br = obj.getBoundingRect(true, true);
    if (axis === 'x') obj.set('left', obj.left + (val - br.left)); else obj.set('top', obj.top + (val - br.top));
    obj.setCoords(); canvas.renderAll(); updateInfoBar();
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
    const baseW = Math.max(obj.width || 1, 1), baseH = Math.max(obj.height || 1, 1);
    if (dim === 'w') {
        const prev = obj.scaleX || 1, next = Math.max(0.01, val / baseW);
        if (lockRatio) { obj.set({ scaleX: next, scaleY: Math.max(0.01, (obj.scaleY || 1) * (next / prev)) }); propH.value = Math.round(obj.getScaledHeight()); }
        else obj.set('scaleX', next);
    } else {
        const prev = obj.scaleY || 1, next = Math.max(0.01, val / baseH);
        if (lockRatio) { obj.set({ scaleY: next, scaleX: Math.max(0.01, (obj.scaleX || 1) * (next / prev)) }); propW.value = Math.round(obj.getScaledWidth()); }
        else obj.set('scaleY', next);
    }
    obj.setCoords(); canvas.renderAll(); updateInfoBar();
    if (save) { updateLayersPanel(); saveHistory(); }
}
propW.addEventListener('input', () => applyNumericSize('w', parseFloat(propW.value), false));
propW.addEventListener('change', () => applyNumericSize('w', parseFloat(propW.value), true));
propH.addEventListener('input', () => applyNumericSize('h', parseFloat(propH.value), false));
propH.addEventListener('change', () => applyNumericSize('h', parseFloat(propH.value), true));

function applyNumericAngle(deg, save = false) {
    const obj = canvas.getActiveObject();
    if (!isEditableSingleLayer(obj) || obj.locked || Number.isNaN(deg)) return;
    obj.rotate(deg); obj.setCoords();
    propAngle.value = Math.round(deg); propAngleSlider.value = Math.max(-180, Math.min(180, Math.round(deg)));
    canvas.renderAll();
    if (save) { syncPropertiesPanel(); saveHistory(); }
}
propAngleSlider.addEventListener('input', () => applyNumericAngle(parseFloat(propAngleSlider.value), false));
propAngleSlider.addEventListener('change', () => applyNumericAngle(parseFloat(propAngleSlider.value), true));
propAngle.addEventListener('input', () => applyNumericAngle(parseFloat(propAngle.value), false));
propAngle.addEventListener('change', () => applyNumericAngle(parseFloat(propAngle.value), true));

propAlignBtns.forEach(btn => btn.addEventListener('click', () => {
    const obj = canvas.getActiveObject();
    const mode = btn.dataset.align;

    if (isEditableSingleLayer(obj)) {
        if (!guardUnlocked(obj)) return;
        const br = obj.getBoundingRect(true, true);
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
        return;
    }

    if (obj && obj.type === 'activeSelection') {
        const members = obj.getObjects().filter(o => o && !o.locked);
        if (members.length < 2) return;

        isSyncingLayerSelection = true;
        try {
            canvas.discardActiveObject();
            const items = members.map(o => { o.setCoords(); return { obj: o, br: o.getBoundingRect(true, true) }; });
            const minL = Math.min(...items.map(i => i.br.left));
            const maxR = Math.max(...items.map(i => i.br.left + i.br.width));
            const midX = (minL + maxR) / 2;
            const minT = Math.min(...items.map(i => i.br.top));
            const maxB = Math.max(...items.map(i => i.br.top + i.br.height));
            const midY = (minT + maxB) / 2;

            for (const { obj: o, br } of items) {
                if (mode === 'left') o.set('left', o.left + (minL - br.left));
                else if (mode === 'center-h') o.set('left', o.left + (midX - (br.left + br.width / 2)));
                else if (mode === 'right') o.set('left', o.left + (maxR - (br.left + br.width)));
                else if (mode === 'top') o.set('top', o.top + (minT - br.top));
                else if (mode === 'center-v') o.set('top', o.top + (midY - (br.top + br.height / 2)));
                else if (mode === 'bottom') o.set('top', o.top + (maxB - (br.top + br.height)));
                o.setCoords();
            }

            const sel = new fabric.ActiveSelection(members, { canvas });
            canvas.setActiveObject(sel);
            sel.setCoords();
            canvas.renderAll();
        } finally {
            isSyncingLayerSelection = false;
        }
        updateInfoBar();
        syncPropertiesPanel();
        saveHistory(true, 'Alinear selección', 'layers');
    }
}));

function distributeActiveSelection(axis) {
    const active = canvas.getActiveObject();
    if (!active || active.type !== 'activeSelection') {
        return showToast('Selecciona al menos 3 capas para distribuir.', 'info', 1800);
    }

    const members = active.getObjects().filter(o => o && !o.locked);
    if (members.length < 3) {
        return showToast('Se necesitan al menos 3 capas desbloqueadas para distribuir.', 'error', 2000);
    }

    let gap = 0;
    isSyncingLayerSelection = true;
    try {
        canvas.discardActiveObject();
        const items = members.map(o => {
            o.setCoords();
            const br = o.getBoundingRect(true, true);
            return {
                obj: o,
                start: axis === 'h' ? br.left : br.top,
                size: axis === 'h' ? br.width : br.height,
                end: axis === 'h' ? (br.left + br.width) : (br.top + br.height),
                center: axis === 'h' ? (br.left + br.width / 2) : (br.top + br.height / 2)
            };
        });
        items.sort((a, b) => (a.center - b.center) || (a.start - b.start));

        const first = items[0], last = items[items.length - 1];
        const middleSizes = items.slice(1, -1).reduce((acc, it) => acc + it.size, 0);
        gap = (last.start - first.end - middleSizes) / (items.length - 1);

        let cursor = first.end + gap;
        for (let i = 1; i < items.length - 1; i++) {
            const it = items[i], delta = cursor - it.start;
            if (axis === 'h') it.obj.set('left', it.obj.left + delta);
            else it.obj.set('top', it.obj.top + delta);
            it.obj.setCoords();
            cursor += it.size + gap;
        }

        const sel = new fabric.ActiveSelection(members, { canvas });
        canvas.setActiveObject(sel);
        sel.setCoords();
        canvas.renderAll();
    } finally {
        isSyncingLayerSelection = false;
    }

    updateInfoBar();
    syncPropertiesPanel();
    const label = axis === 'h' ? 'Distribuir horizontalmente' : 'Distribuir verticalmente';
    saveHistory(true, label, 'layers');
    showToast(`${label} (${Math.round(gap)} px entre capas).`, 'info', 1800);
}

btnDistH.addEventListener('click', () => distributeActiveSelection('h'));
btnDistV.addEventListener('click', () => distributeActiveSelection('v'));

btnPropFitCanvas.addEventListener('click', () => {
    const obj = canvas.getActiveObject();
    if (!isEditableSingleLayer(obj) || !guardUnlocked(obj)) return;
    const scale = Math.min(canvas.width / Math.max(obj.width, 1), canvas.height / Math.max(obj.height, 1));
    obj.set({ scaleX: scale, scaleY: scale, angle: 0 }); obj.setCoords();
    const br = obj.getBoundingRect(true, true);
    obj.set({ left: obj.left + (canvas.width - br.width) / 2 - br.left, top: obj.top + (canvas.height - br.height) / 2 - br.top });
    obj.setCoords(); canvas.renderAll(); updateInfoBar(); updateLayersPanel(); syncPropertiesPanel(); saveHistory();
});

btnPropResetTransform.addEventListener('click', () => {
    const obj = canvas.getActiveObject();
    if (!isEditableSingleLayer(obj) || !guardUnlocked(obj)) return;
    obj.set({ scaleX: 1, scaleY: 1, angle: 0, flipX: false, flipY: false });
    obj.setCoords(); canvas.renderAll(); updateInfoBar(); updateLayersPanel(); syncPropertiesPanel(); saveHistory();
});

// ==========================================
// 5. IMPORTAR, EXPORTAR RÁPIDO Y ATAJOS DE TECLADO
// ==========================================
function addImageToCanvas(file) {
    if (!file || !file.type.match('image.*')) return showToast('El archivo seleccionado no es una imagen válida.', 'error');
    const fileKey = (file.name && file.lastModified) ? `file:${file.name}:${file.size}:${file.lastModified}` : null;
    const asset = registerAssetFromBlob(file, fileKey);
    retainAsset(asset.id);
    const imgObj = new Image();
    imgObj.onload = function () {
        const fabricImg = new fabric.Image(imgObj);
        fabricImg.scale(Math.min((canvas.width * 0.9) / fabricImg.width, (canvas.height * 0.9) / fabricImg.height, 1));
        const cleanName = file.name ? file.name.replace(/\.[^/.]+$/, '') : 'Foto';
        fabricImg.set({ left: canvas.width / 2, top: canvas.height / 2, originX: 'center', originY: 'center', name: cleanName });
        if (canvas.getObjects().length === 0 && currentProjectName === 'Sin título') setProjectName(cleanName);
        isBootstrapped = true;
        canvas.add(fabricImg); canvas.setActiveObject(fabricImg); releaseAsset(asset.id);
        canvas.renderAll(); fitCanvasToScreen();
    };
    imgObj.onerror = () => { releaseAsset(asset.id); gcHistoryAssets(); showToast('No se pudo cargar la imagen.', 'error'); };
    imgObj.src = asset.url;
}

$('btnUpload').addEventListener('click', () => { closeAllDropdowns(); $('fileInput').click(); });
btnUndo.addEventListener('click', undo);
btnRedo.addEventListener('click', redo);
$('fileInput').addEventListener('change', function (e) { if (e.target.files[0]) { addImageToCanvas(e.target.files[0]); this.value = ''; } });

async function exportCanvasQuick(format) {
    closeAllDropdowns();
    const mime = format === 'jpeg' ? 'image/jpeg' : 'image/png', ext = format === 'jpeg' ? 'jpg' : 'png';
    const mult = (!isIOS || (canvas.width * 2 <= MAX_IOS_CANVAS_DIM && canvas.height * 2 <= MAX_IOS_CANVAS_DIM)) ? 2 : 1;
    const { blob } = await renderExportBlob(mime, 0.95, mult, '#ffffff');
    if (!blob) return showToast('Memoria insuficiente para exportar.', 'error');
    const dlUrl = URL.createObjectURL(blob), link = document.createElement('a');
    link.download = `${sanitizeFilename(currentProjectName)}.${ext}`; link.href = dlUrl;
    document.body.appendChild(link); link.click(); document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(dlUrl), 10000);
    showToast(`Exportado ${ext.toUpperCase()} (${mult}× · ${formatBytes(blob.size)}).`, 'info');
}
$('btnExportPNG').addEventListener('click', () => exportCanvasQuick('png'));
$('btnExportJPG').addEventListener('click', () => exportCanvasQuick('jpeg'));

['dragenter', 'dragover', 'dragleave', 'drop'].forEach(ev => container.addEventListener(ev, e => { e.preventDefault(); e.stopPropagation(); }));
['dragenter', 'dragover'].forEach(ev => container.addEventListener(ev, () => workspace.style.boxShadow = '0 0 0 2px #2680eb, 0 12px 40px rgba(0,0,0,0.75)'));
['dragleave', 'drop'].forEach(ev => container.addEventListener(ev, () => workspace.style.boxShadow = '0 12px 40px rgba(0,0,0,0.75)'));
container.addEventListener('drop', (e) => {
    const file = e.dataTransfer.files && e.dataTransfer.files[0];
    if (!file) return;
    if (file.name.toLowerCase().endsWith('.prophoto') || file.type === 'application/json') openProPhotoFile(file);
    else addImageToCanvas(file);
});

let isSpacePanning = false, arrowNudgeDirty = false;
const TOOL_SHORTCUTS = {
    v: 'tool-select', h: 'tool-pan', c: 'tool-crop', l: 'tool-lasso', w: 'tool-wand', b: 'tool-brush',
    g: 'tool-bucket', s: 'tool-clone', e: 'tool-eraser', r: 'tool-blur-brush', t: 'tool-text', u: 'tool-shapes', i: 'tool-color', a: 'tool-filters'
};

function stepActiveBrushSize(delta) {
    const slider = isBrushMode ? $('brush-size') : (isEraserMode ? $('eraser-size') : (isCloneMode ? $('clone-size') : (isBlurBrushMode ? $('blur-brush-size') : null)));
    if (!slider) return false;
    slider.value = Math.min(parseInt(slider.max, 10) || 150, Math.max(parseInt(slider.min, 10) || 1, parseInt(slider.value, 10) + delta));
    slider.dispatchEvent(new Event('input')); slider.dispatchEvent(new Event('change'));
    refreshBrushCursorSize();
    return true;
}

window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && isAnyModalOpen()) { closeNewDocModal(); closeExportModal(); e.preventDefault(); return; }
    if (isAnyModalOpen()) return;
    const activeObj = canvas.getActiveObject();
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName) || (activeObj && activeObj.type === 'i-text' && activeObj.isEditing)) return;

    const key = e.key.toLowerCase();
    if (e.ctrlKey || e.metaKey) {
        if (key === 'z') { e.shiftKey ? redo() : undo(); e.preventDefault(); }
        else if (key === 'y') { redo(); e.preventDefault(); }
        else if (key === 'd') { duplicateActiveLayer(); e.preventDefault(); }
        else if (key === 's') { saveProPhotoProject(); e.preventDefault(); }
        else if (key === 'g') { e.shiftKey ? ungroupActiveLayer() : groupSelectedLayers(); e.preventDefault(); }
        else if (key === 'e' && e.shiftKey) { openExportModal(); e.preventDefault(); }
        else if (key === '0') { fitCanvasToScreen(); e.preventDefault(); }
        else if (key === '1') { setZoom(1); e.preventDefault(); }
        else if (e.key === "'" || e.code === 'Quote') { toggleGrid(); e.preventDefault(); }
        else if (e.key === ';') { toggleGuides(); e.preventDefault(); }
        else if (e.key === '+' || e.key === '=') { zoomBy(1.15); e.preventDefault(); }
        else if (e.key === '-') { zoomBy(1 / 1.15); e.preventDefault(); }
        return;
    }
    if (e.key === '[' && stepActiveBrushSize(-5)) { e.preventDefault(); return; }
    if (e.key === ']' && stepActiveBrushSize(5)) { e.preventDefault(); return; }
    if (e.shiftKey && !e.altKey && key === 'r') { toggleRulers(); e.preventDefault(); return; }
    if (!e.altKey && TOOL_SHORTCUTS[key]) { const el = $(TOOL_SHORTCUTS[key]); if (el) el.click(); e.preventDefault(); return; }

    if (e.code === 'Space' && !isSpacePanning) {
        isSpacePanning = true; canvas.defaultCursor = 'grab'; canvas.selection = false; hideBrushCursor(); syncGuidesInteractivity(); e.preventDefault();
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (activeObj && activeObj.name !== 'CropOverlay') {
            deleteSelectedLayers();
            e.preventDefault();
        }
    } else if (e.key === 'Escape') {
        resetToSelectTool(); canvas.discardActiveObject(); canvas.renderAll();
    } else if (activeObj && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
        if (activeObj.locked) return e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        if (e.key === 'ArrowUp') activeObj.top -= step;
        if (e.key === 'ArrowDown') activeObj.top += step;
        if (e.key === 'ArrowLeft') activeObj.left -= step;
        if (e.key === 'ArrowRight') activeObj.left += step;
        activeObj.setCoords(); canvas.renderAll(); syncPropertiesPanel(); arrowNudgeDirty = true; e.preventDefault();
    }
});

window.addEventListener('keyup', (e) => {
    if (e.code === 'Space' && isSpacePanning) {
        isSpacePanning = false; isDraggingCamera = false;
        canvas.defaultCursor = isPanMode ? 'grab' : 'default'; canvas.selection = !isPanMode; syncGuidesInteractivity();
    }
    if (arrowNudgeDirty && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
        arrowNudgeDirty = false; saveHistory(); updateInfoBar();
    }
});

const btnFlipX = $('btn-flip-x'), btnFlipY = $('btn-flip-y'), btnRotate90 = $('btn-rotate-90');
const btnQuickGroup = $('btn-quick-group'), btnQuickUngroup = $('btn-quick-ungroup');
const btnQuickDuplicate = $('btn-quick-duplicate'), btnQuickDelete = $('btn-quick-delete');

function syncSelectQuickButtons() {
    const obj = canvas.getActiveObject();
    const hasValid = !!obj && obj.name !== 'CropOverlay';
    const isMulti = hasValid && obj.type === 'activeSelection';
    const isSingleGroup = hasValid && obj.type === 'group';
    const isLocked = hasValid && !!obj.locked;
    const unlockedCount = isMulti ? obj.getObjects().filter(o => o && !o.locked).length : 0;

    btnFlipX.disabled = !hasValid || isLocked;
    btnFlipY.disabled = !hasValid || isLocked;
    btnRotate90.disabled = !hasValid || isLocked;
    btnQuickGroup.disabled = !(isMulti && unlockedCount >= 2);
    btnQuickUngroup.disabled = !(isSingleGroup && !isLocked);
    btnQuickDuplicate.disabled = !hasValid || isMulti;
    btnQuickDelete.disabled = isMulti ? unlockedCount === 0 : (!hasValid || isLocked);

    contextBar.classList.toggle('has-selection', hasValid);
}

btnFlipX.addEventListener('click', () => { const o = canvas.getActiveObject(); if (o && guardUnlocked(o)) { o.set('flipX', !o.flipX); canvas.renderAll(); updateLayersPanel(); saveHistory(); } });
btnFlipY.addEventListener('click', () => { const o = canvas.getActiveObject(); if (o && guardUnlocked(o)) { o.set('flipY', !o.flipY); canvas.renderAll(); updateLayersPanel(); saveHistory(); } });
btnRotate90.addEventListener('click', () => { const o = canvas.getActiveObject(); if (o && guardUnlocked(o)) { o.rotate((o.angle || 0) + 90); canvas.renderAll(); syncPropertiesPanel(); updateLayersPanel(); saveHistory(); } });
btnQuickGroup.addEventListener('click', groupSelectedLayers);
btnQuickUngroup.addEventListener('click', ungroupActiveLayer);
btnQuickDuplicate.addEventListener('click', duplicateActiveLayer);
btnQuickDelete.addEventListener('click', deleteSelectedLayers);

const isTemporaryDrawingPath = (obj) => obj && obj.type === 'path' && (isBrushMode || isCloneMode || isLassoMode || isEraserMode || isBlurBrushMode);

canvas.on('object:added', (e) => {
    if (isHistoryProcessing || (e.target && e.target.name === 'CropOverlay') || isTemporaryDrawingPath(e.target)) return;
    updateLayersPanel(); updateInfoBar(); syncSelectQuickButtons(); syncPropertiesPanel(); saveHistory();
});
canvas.on('object:removed', (e) => {
    if (isHistoryProcessing || (e.target && e.target.name === 'CropOverlay') || isTemporaryDrawingPath(e.target)) return;
    if (e.target) disposeFabricObjectResources(e.target);
    updateLayersPanel(); updateInfoBar(); syncSelectQuickButtons(); syncPropertiesPanel(); saveHistory();
});
canvas.on('object:modified', (e) => {
    if (isHistoryProcessing || (e.target && e.target.name === 'CropOverlay')) return;
    updateLayersPanel(); updateInfoBar(); syncPropertiesPanel(); saveHistory();
});
canvas.on('object:moving', syncPropertiesPanel);
canvas.on('object:scaling', syncPropertiesPanel);
canvas.on('object:rotating', syncPropertiesPanel);
['selection:created', 'selection:updated', 'selection:cleared'].forEach(ev => canvas.on(ev, () => {
    if (isSyncingLayerSelection) return;
    updateLayersPanel();
    syncSelectQuickButtons();
    syncPropertiesPanel();
}));

// ==========================================
// 6. CONTROLADORES DE UI, HERRAMIENTAS Y CURSOR EN VIVO
// ==========================================
let isPanMode = false, isBrushMode = false, isBucketMode = false, isCloneMode = false, isCropMode = false;
let isLassoMode = false, isWandMode = false, isEyedropperMode = false, isEraserMode = false, isBlurBrushMode = false;
let cloneSource = { x: 0, y: 0 }, cloneImageSnapshot = null, cloneDeltaX = 0, cloneDeltaY = 0;
let isCloneDeltaSet = false, isSettingCloneSource = false, myCloneBrush = null;
let cropRect = null, cropOrigX = 0, cropOrigY = 0, isDrawingCrop = false;
let lassoTarget = null, wandTarget = null, bucketTarget = null, eraserTarget = null, blurBrushTarget = null;
let showBrushPreview = false, showEraserPreview = false, showClonePreview = false, showBlurPreview = false, isCloningActive = false;
let currentMouseX = 0, currentMouseY = 0;

const toolBars = Array.from(document.querySelectorAll('#context-bar .ctx-panel'));
const setActiveUI = (id) => { document.querySelectorAll('.tool-item').forEach(el => el.classList.remove('active')); if (id && $(id)) $(id).classList.add('active'); };

function showContextBar(barId) {
    toolBars.forEach(b => b.classList.remove('active-bar'));
    const bar = barId ? $(barId) : null;
    if (bar) {
        bar.classList.add('active-bar');
        contextBar.classList.add('has-active-bar');
        contextBar.classList.toggle('is-select-default', barId === 'tool-select-bar');
    } else {
        contextBar.classList.remove('has-active-bar', 'is-select-default');
    }
    canvas.calcOffset();
    syncGuidesInteractivity();
}

function releaseCloneSnapshot() { if (cloneImageSnapshot) { releaseCanvas(cloneImageSnapshot); cloneImageSnapshot = null; } }

function closeAllTools() {
    isPanMode = isBrushMode = isBucketMode = isCloneMode = isCropMode = isLassoMode = isWandMode = isEyedropperMode = isEraserMode = isBlurBrushMode = false;
    showBrushPreview = showEraserPreview = showClonePreview = showBlurPreview = isCloningActive = false;
    wandTarget = null; bucketTarget = null;
    releaseCloneSnapshot();
    canvas.isDrawingMode = false; canvas.freeDrawingCursor = 'crosshair'; canvas.selection = true; canvas.defaultCursor = 'default';
    hideBrushCursor();
    if (cropRect) { canvas.remove(cropRect); cropRect = null; }
    canvas.getObjects().forEach(o => { const l = !!o.locked; o.selectable = !l; o.evented = !l; });
    canvas.renderAll();
    syncGuidesInteractivity();
}

function resetToSelectTool() { closeAllTools(); setActiveUI('tool-select'); showContextBar('tool-select-bar'); syncSelectQuickButtons(); }

$('tool-select').addEventListener('click', resetToSelectTool);
$('tool-pan').addEventListener('click', () => {
    closeAllTools(); isPanMode = true; canvas.selection = false; canvas.defaultCursor = 'grab';
    canvas.getObjects().forEach(o => { o.selectable = false; o.evented = false; });
    canvas.discardActiveObject(); canvas.requestRenderAll(); setActiveUI('tool-pan'); showContextBar('tool-pan-bar');
});
document.querySelectorAll('.bar-close-btn').forEach(btn => btn.addEventListener('click', resetToSelectTool));

// Cursor circular en vivo
const brushCursorEl = $('brush-cursor'), brushCursorInner = brushCursorEl.querySelector('.brush-cursor-inner');
let lastCursorClientX = null, lastCursorClientY = null, isBrushCursorVisible = false;

function getActiveLiveBrushSpec() {
    if (isSpacePanning || isDraggingCamera || isPinching) return null;
    if (isBrushMode) return { mode: 'brush', size: parseInt($('brush-size').value, 10), hardness: parseInt($('brush-hardness').value, 10) };
    if (isEraserMode) return { mode: 'eraser', size: parseInt($('eraser-size').value, 10), hardness: parseInt($('eraser-hardness').value, 10) };
    if (isBlurBrushMode) return { mode: 'blur', size: parseInt($('blur-brush-size').value, 10), hardness: 100 };
    if (isCloneMode && !isSettingCloneSource) return { mode: 'clone', size: parseInt($('clone-size').value, 10), hardness: parseInt($('clone-hardness').value, 10) };
    return null;
}

function hideBrushCursor() { isBrushCursorVisible = false; brushCursorEl.style.display = 'none'; }

function updateLiveBrushCursor(clientX, clientY) {
    const spec = getActiveLiveBrushSpec();
    if (!spec) { hideBrushCursor(); return; }
    lastCursorClientX = clientX; lastCursorClientY = clientY;
    const rect = container.getBoundingClientRect(), diameter = Math.max(4, spec.size * currentZoom);
    brushCursorEl.className = `mode-${spec.mode}`;
    brushCursorEl.style.display = 'block';
    brushCursorEl.style.width = `${diameter}px`; brushCursorEl.style.height = `${diameter}px`;
    brushCursorEl.style.transform = `translate3d(${clientX - rect.left - diameter / 2}px, ${clientY - rect.top - diameter / 2}px, 0)`;
    if (spec.hardness < 100) {
        const inner = Math.max(2, diameter * (spec.hardness / 100));
        brushCursorInner.style.display = 'block'; brushCursorInner.style.width = `${inner}px`; brushCursorInner.style.height = `${inner}px`;
    } else brushCursorInner.style.display = 'none';
    isBrushCursorVisible = true;
    canvas.freeDrawingCursor = 'none';
}

function refreshBrushCursorSize() {
    if (isBrushCursorVisible && lastCursorClientX !== null && lastCursorClientY !== null) updateLiveBrushCursor(lastCursorClientX, lastCursorClientY);
}

container.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'touch') updateRulerCursor(e.clientX, e.clientY);
    if (e.pointerType === 'touch') { hideBrushCursor(); return; }
    if (getActiveLiveBrushSpec()) updateLiveBrushCursor(e.clientX, e.clientY); else hideBrushCursor();
});
container.addEventListener('pointerleave', () => { hideBrushCursor(); clearRulerCursor(); });

// ==========================================
// 7. HERRAMIENTAS: PINCEL, BOTE, CLONAR, CROP, LAZO, VARITA, BORRADOR, SUAVIZAR
// ==========================================
const brushColorInput = $('brush-color'), brushSizeInput = $('brush-size'), brushSizeVal = $('brush-size-val');
const brushOpacityInput = $('brush-opacity'), brushOpacityVal = $('brush-opacity-val');
const brushHardnessInput = $('brush-hardness'), brushHardnessVal = $('brush-hardness-val');

const bucketColorInput = $('bucket-color');
const bucketFillType = $('bucket-fill-type');
const bucketGradControls = $('bucket-gradient-controls');
const bucketColor2Input = $('bucket-color-2');
const bucketGradPreview = $('bucket-grad-preview');
const bucketAngleInput = $('bucket-angle');
const bucketAngleVal = $('bucket-angle-val');

function syncFreehandBrush() {
    if (!isBrushMode) return;
    if (!(canvas.freeDrawingBrush instanceof fabric.PencilBrush)) canvas.freeDrawingBrush = new fabric.PencilBrush(canvas);
    canvas.freeDrawingBrush.width = parseInt(brushSizeInput.value, 10);
    canvas.freeDrawingBrush.color = hexToRgba(brushColorInput.value, parseInt(brushOpacityInput.value, 10) / 100);
    canvas.freeDrawingBrush.strokeLineCap = 'round';
    canvas.freeDrawingBrush.strokeLineJoin = 'round';
}

function updateBucketGradientUI() {
    const isGrad = bucketFillType.value === 'gradient';
    bucketGradControls.style.display = isGrad ? 'inline-flex' : 'none';
    const angle = parseInt(bucketAngleInput.value, 10) || 0;
    bucketAngleVal.textContent = `${angle}°`;
    bucketGradPreview.style.background = `linear-gradient(${angle}deg, ${bucketColorInput.value}, ${bucketColor2Input.value})`;
}

$('tool-brush').addEventListener('click', () => {
    closeAllTools(); setActiveUI('tool-brush'); canvas.discardActiveObject(); isBrushMode = true;
    brushColorInput.value = toHexColor(globalColorPicker.value, '#2680eb');
    canvas.isDrawingMode = true; canvas.freeDrawingBrush = new fabric.PencilBrush(canvas);
    syncFreehandBrush(); showContextBar('tool-brush-bar');
});
brushColorInput.addEventListener('input', () => {
    globalColorPicker.value = brushColorInput.value;
    bucketColorInput.value = brushColorInput.value;
    updateBucketGradientUI();
    syncFreehandBrush();
});
brushSizeInput.addEventListener('input', () => {
    brushSizeVal.textContent = `${brushSizeInput.value}px`;
    syncFreehandBrush();
    if (isBrushMode) { showBrushPreview = true; canvas.requestRenderAll(); refreshBrushCursorSize(); }
});
brushSizeInput.addEventListener('change', () => { showBrushPreview = false; canvas.requestRenderAll(); });
brushOpacityInput.addEventListener('input', () => { brushOpacityVal.textContent = `${brushOpacityInput.value}%`; syncFreehandBrush(); });
brushHardnessInput.addEventListener('input', () => {
    brushHardnessVal.textContent = `${brushHardnessInput.value}%`;
    if (isBrushMode) { showBrushPreview = true; canvas.requestRenderAll(); refreshBrushCursorSize(); }
});
brushHardnessInput.addEventListener('change', () => { showBrushPreview = false; canvas.requestRenderAll(); });

// --- BOTE DE PINTURA (SÓLIDO Y DEGRADADO LINEAL) ---
bucketFillType.addEventListener('change', updateBucketGradientUI);
bucketColorInput.addEventListener('input', () => {
    globalColorPicker.value = bucketColorInput.value;
    brushColorInput.value = bucketColorInput.value;
    updateBucketGradientUI();
});
bucketColor2Input.addEventListener('input', updateBucketGradientUI);
bucketAngleInput.addEventListener('input', updateBucketGradientUI);

$('btn-bucket-swap-colors').addEventListener('click', () => {
    const tmp = bucketColorInput.value;
    bucketColorInput.value = bucketColor2Input.value;
    bucketColor2Input.value = tmp;
    globalColorPicker.value = bucketColorInput.value;
    brushColorInput.value = bucketColorInput.value;
    updateBucketGradientUI();
});

$('bucket-tolerance').addEventListener('input', e => { $('bucket-tolerance-val').textContent = e.target.value; });
$('bucket-opacity').addEventListener('input', e => { $('bucket-opacity-val').textContent = `${e.target.value}%`; });
$('bucket-feather').addEventListener('input', e => { $('bucket-feather-val').textContent = `${e.target.value}px`; });

$('tool-bucket').addEventListener('click', () => {
    const active = canvas.getActiveObject();
    let target = null;
    if (isEditableSingleLayer(active)) {
        if (!guardUnlocked(active)) return;
        target = active;
    }
    closeAllTools(); bucketTarget = target; isBucketMode = true;
    bucketColorInput.value = toHexColor(globalColorPicker.value, '#2680eb');
    updateBucketGradientUI();
    canvas.selection = false; canvas.defaultCursor = 'crosshair';
    canvas.getObjects().forEach(o => { o.selectable = false; o.evented = false; });
    canvas.discardActiveObject(); canvas.requestRenderAll();
    setActiveUI('tool-bucket'); showContextBar('tool-bucket-bar');
    showToast(target ? 'Toca el área que quieres rellenar.' : 'Sin capa activa: toca el lienzo para crear una capa de relleno.', 'info', 2200);
});

// --- CLONAR ---
$('tool-clone').addEventListener('click', () => {
    closeAllTools(); setActiveUI('tool-clone'); canvas.discardActiveObject();
    isCloneMode = true; isSettingCloneSource = true; isCloneDeltaSet = false;
    showContextBar('tool-options-bar'); $('clone-status').textContent = 'Clonar · Fija el origen'; canvas.defaultCursor = 'crosshair';
});
$('btn-reset-clone').addEventListener('click', () => {
    isSettingCloneSource = true; isCloneDeltaSet = false; canvas.isDrawingMode = false;
    releaseCloneSnapshot(); hideBrushCursor(); canvas.defaultCursor = 'crosshair'; $('clone-status').textContent = 'Clonar · Fija el origen';
});
$('clone-size').addEventListener('input', e => {
    if (myCloneBrush) myCloneBrush.width = parseInt(e.target.value, 10);
    if (isCloneMode) { showClonePreview = true; canvas.requestRenderAll(); refreshBrushCursorSize(); }
});
$('clone-size').addEventListener('change', () => { showClonePreview = false; canvas.requestRenderAll(); });
$('clone-hardness').addEventListener('input', () => {
    if (isCloneMode) { showClonePreview = true; canvas.requestRenderAll(); refreshBrushCursorSize(); }
});
$('clone-hardness').addEventListener('change', () => { showClonePreview = false; canvas.requestRenderAll(); });

// --- RECORTAR LIENZO ---
$('tool-crop').addEventListener('click', () => {
    closeAllTools(); setActiveUI('tool-crop'); canvas.discardActiveObject();
    isCropMode = true; canvas.selection = false; canvas.defaultCursor = 'crosshair';
    canvas.getObjects().forEach(o => { o.selectable = false; o.evented = false; });
    $('crop-width').value = Math.round(canvas.width); $('crop-height').value = Math.round(canvas.height);
    showContextBar('tool-crop-bar');
});
$('btn-apply-crop').addEventListener('click', () => {
    if (!cropRect) {
        const w = parseInt($('crop-width').value, 10) || canvas.width, h = parseInt($('crop-height').value, 10) || canvas.height;
        cropRect = new fabric.Rect({ left: (canvas.width - w) / 2, top: (canvas.height - h) / 2, width: w, height: h });
    }
    const bound = cropRect.getBoundingRect(true, true);
    canvas.remove(cropRect);
    canvas.getObjects().forEach(obj => { obj.set({ left: obj.left - bound.left, top: obj.top - bound.top }); obj.setCoords(); });
    userGuides.forEach(g => { g.pos = Math.round(g.pos - (g.axis === 'v' ? bound.left : bound.top)); });
    canvas.setWidth(Math.max(10, Math.round(bound.width)));
    canvas.setHeight(Math.max(10, Math.round(bound.height)));
    cropRect = null;
    resetToSelectTool(); updateLayersPanel(); updateInfoBar(); syncPropertiesPanel(); fitCanvasToScreen(); renderWorkspaceOverlays(); saveHistory();
});

// --- LAZO ---
$('tool-lasso').addEventListener('click', () => {
    lassoTarget = canvas.getActiveObject();
    if (!isEditableSingleLayer(lassoTarget)) return showToast('Selecciona primero la capa que quieres recortar.', 'error');
    if (!guardUnlocked(lassoTarget)) return;
    closeAllTools(); setActiveUI('tool-lasso'); isLassoMode = true;
    canvas.isDrawingMode = true; canvas.freeDrawingBrush = new fabric.PencilBrush(canvas);
    canvas.freeDrawingBrush.color = 'rgba(38, 128, 235, 0.7)'; canvas.freeDrawingBrush.width = 4;
    showContextBar('tool-lasso-bar');
});

// --- VARITA MÁGICA ---
$('wand-tolerance').addEventListener('input', e => { $('wand-tolerance-val').textContent = e.target.value; });
$('wand-feather').addEventListener('input', e => { $('wand-feather-val').textContent = `${e.target.value}px`; });
$('tool-wand').addEventListener('click', () => {
    const target = canvas.getActiveObject();
    if (!isEditableSingleLayer(target)) return showToast('Selecciona primero la capa sobre la que usar la Varita Mágica.', 'error');
    if (!guardUnlocked(target)) return;
    closeAllTools(); wandTarget = target; isWandMode = true;
    canvas.selection = false; canvas.defaultCursor = 'crosshair';
    canvas.getObjects().forEach(o => { o.selectable = false; o.evented = false; });
    canvas.discardActiveObject(); canvas.requestRenderAll();
    setActiveUI('tool-wand'); showContextBar('tool-wand-bar');
    showToast('Toca el color que quieres eliminar o mantener.', 'info', 2000);
});

// --- BORRADOR ---
$('tool-eraser').addEventListener('click', () => {
    eraserTarget = canvas.getActiveObject();
    if (!isEditableSingleLayer(eraserTarget)) return showToast('Selecciona primero la capa que quieres borrar.', 'error');
    if (!guardUnlocked(eraserTarget)) return;
    closeAllTools(); setActiveUI('tool-eraser'); isEraserMode = true;
    canvas.isDrawingMode = true; canvas.freeDrawingBrush = new fabric.PencilBrush(canvas);
    canvas.freeDrawingBrush.color = 'rgba(215, 55, 63, 0.45)'; canvas.freeDrawingBrush.width = parseInt($('eraser-size').value, 10);
    showContextBar('tool-eraser-bar');
});
$('eraser-size').addEventListener('input', e => {
    if (isEraserMode) { canvas.freeDrawingBrush.width = parseInt(e.target.value, 10); showEraserPreview = true; canvas.requestRenderAll(); refreshBrushCursorSize(); }
});
$('eraser-size').addEventListener('change', () => { showEraserPreview = false; canvas.requestRenderAll(); });
$('eraser-hardness').addEventListener('input', () => {
    if (isEraserMode) { showEraserPreview = true; canvas.requestRenderAll(); refreshBrushCursorSize(); }
});
$('eraser-hardness').addEventListener('change', () => { showEraserPreview = false; canvas.requestRenderAll(); });

// --- PINCEL SUAVIZAR ---
$('tool-blur-brush').addEventListener('click', () => {
    blurBrushTarget = canvas.getActiveObject();
    if (!isEditableSingleLayer(blurBrushTarget)) return showToast('Selecciona primero la capa que quieres suavizar.', 'error');
    if (!guardUnlocked(blurBrushTarget)) return;
    closeAllTools(); setActiveUI('tool-blur-brush'); isBlurBrushMode = true;
    canvas.isDrawingMode = true; canvas.freeDrawingBrush = new fabric.PencilBrush(canvas);
    canvas.freeDrawingBrush.color = 'rgba(38, 128, 235, 0.25)'; canvas.freeDrawingBrush.width = parseInt($('blur-brush-size').value, 10);
    showContextBar('tool-blur-brush-bar');
});
$('blur-brush-size').addEventListener('input', e => {
    if (isBlurBrushMode) { canvas.freeDrawingBrush.width = parseInt(e.target.value, 10); showBlurPreview = true; canvas.requestRenderAll(); refreshBrushCursorSize(); }
});
$('blur-brush-size').addEventListener('change', () => { showBlurPreview = false; canvas.requestRenderAll(); });

// ==========================================
// 8. COLOR, PIPETA, FORMAS Y TEXTO VECTORIAL
// ==========================================
const globalColorPicker = $('global-color-picker'), colorTargetType = $('color-apply-target');

$('tool-color').addEventListener('click', () => {
    closeAllTools(); setActiveUI('tool-color');
    const obj = canvas.getActiveObject();
    if (obj && (obj.type === 'i-text' || ['rect', 'circle', 'triangle', 'ellipse', 'path', 'polygon'].includes(obj.type))) {
        const col = colorTargetType.value === 'fill' ? obj.fill : obj.stroke;
        if (col && col !== 'transparent') globalColorPicker.value = toHexColor(col);
    }
    showContextBar('tool-color-bar');
});

function applyGlobalColor(hexColor) {
    if (hexColor !== 'transparent') {
        const cleanHex = toHexColor(hexColor);
        globalColorPicker.value = cleanHex;
        if (brushColorInput) brushColorInput.value = cleanHex;
        if (bucketColorInput) {
            bucketColorInput.value = cleanHex;
            updateBucketGradientUI();
        }
        if (isBrushMode) syncFreehandBrush();
    }
    const obj = canvas.getActiveObject();
    if (obj && (obj.type === 'i-text' || ['rect', 'circle', 'triangle', 'ellipse', 'path', 'polygon'].includes(obj.type))) {
        if (!guardUnlocked(obj)) return;
        if (colorTargetType.value === 'fill') obj.set('fill', hexColor);
        else { obj.set('stroke', hexColor); if (hexColor !== 'transparent' && obj.strokeWidth === 0) obj.set('strokeWidth', 3); }
        canvas.renderAll(); updateLayersPanel(); saveHistory();
    }
}

globalColorPicker.addEventListener('input', e => applyGlobalColor(e.target.value));
colorTargetType.addEventListener('change', () => {
    const obj = canvas.getActiveObject();
    if (obj) { const col = colorTargetType.value === 'fill' ? obj.fill : obj.stroke; if (col && col !== 'transparent') globalColorPicker.value = toHexColor(col); }
});
document.querySelectorAll('.color-swatch').forEach(s => s.addEventListener('click', e => applyGlobalColor(e.currentTarget.dataset.color)));
$('btn-eyedropper').addEventListener('click', async () => {
    if (window.EyeDropper) {
        try { applyGlobalColor((await new EyeDropper().open()).sRGBHex); } catch {}
    } else {
        isEyedropperMode = true; canvas.defaultCursor = 'crosshair'; syncGuidesInteractivity();
        $('color-status').textContent = 'Pipeta · Toca un píxel'; $('color-status').style.color = '#ff8a8f';
    }
});

$('tool-shapes').addEventListener('click', () => { closeAllTools(); setActiveUI('tool-shapes'); showContextBar('tool-shapes-bar'); });
$('shape-fill-type').addEventListener('change', e => { $('shape-stroke-container').style.display = e.target.value === 'outline' ? 'inline-flex' : 'none'; });
$('btn-add-shape').addEventListener('click', () => {
    const type = $('shape-type').value, isOut = $('shape-fill-type').value === 'outline', sw = parseInt($('shape-stroke-width').value, 10), col = globalColorPicker.value;
    const opts = { left: canvas.width / 2, top: canvas.height / 2, originX: 'center', originY: 'center', fill: isOut ? 'transparent' : col, stroke: isOut ? col : null, strokeWidth: isOut ? sw : 0 };
    const map = {
        square: () => new fabric.Rect({ ...opts, width: 100, height: 100 }),
        rectangle: () => new fabric.Rect({ ...opts, width: 150, height: 100 }),
        circle: () => new fabric.Circle({ ...opts, radius: 50 }),
        triangle: () => new fabric.Triangle({ ...opts, width: 100, height: 100 }),
        star: () => new fabric.Polygon([{ x: 50, y: 0 }, { x: 61, y: 35 }, { x: 98, y: 35 }, { x: 68, y: 57 }, { x: 79, y: 91 }, { x: 50, y: 70 }, { x: 21, y: 91 }, { x: 32, y: 57 }, { x: 2, y: 35 }, { x: 39, y: 35 }], opts)
    };
    const shape = map[type]();
    shape.name = 'Forma Vectorial';
    canvas.add(shape); canvas.setActiveObject(shape); canvas.renderAll();
});

const textFontFamily = $('text-font-family'), textFontSize = $('text-font-size'), textSizeVal = $('text-size-val');
const btnTextBold = $('btn-text-bold'), btnTextItalic = $('btn-text-italic'), btnTextShadow = $('btn-text-shadow');
const textAlignBtns = document.querySelectorAll('.text-align-btn');
const textCharSpacing = $('text-char-spacing'), textCharSpacingVal = $('text-char-spacing-val');
const textLineHeight = $('text-line-height'), textLineHeightVal = $('text-line-height-val');
const textShadowControls = $('text-shadow-controls'), textShadowColor = $('text-shadow-color'), textShadowBlur = $('text-shadow-blur'), textShadowOffset = $('text-shadow-offset');
const textFillType = $('text-fill-type'), textStrokeWidth = $('text-stroke-width'), textStrokeContainer = $('text-stroke-container');

const getActiveTextAlign = () => (document.querySelector('.text-align-btn.active')?.dataset.align || 'center');
const setActiveTextAlignUI = (a) => textAlignBtns.forEach(b => b.classList.toggle('active', b.dataset.align === a));
const buildTextShadow = () => btnTextShadow.classList.contains('active')
    ? new fabric.Shadow({ color: textShadowColor.value, blur: parseInt(textShadowBlur.value, 10), offsetX: parseInt(textShadowOffset.value, 10), offsetY: parseInt(textShadowOffset.value, 10) })
    : null;

function applyTextStyleToActive(save = false) {
    const obj = canvas.getActiveObject();
    if (!obj || obj.type !== 'i-text' || !guardUnlocked(obj)) return;
    const isOut = textFillType.value === 'outline', sw = parseInt(textStrokeWidth.value, 10);
    const col = (obj.fill && obj.fill !== 'transparent') ? obj.fill : (obj.stroke || globalColorPicker.value);
    obj.set({
        fontFamily: textFontFamily.value, fontSize: parseInt(textFontSize.value, 10),
        fontWeight: btnTextBold.classList.contains('active') ? 'bold' : 'normal',
        fontStyle: btnTextItalic.classList.contains('active') ? 'italic' : 'normal',
        textAlign: getActiveTextAlign(), charSpacing: parseInt(textCharSpacing.value, 10),
        lineHeight: parseFloat(textLineHeight.value), shadow: buildTextShadow(),
        fill: isOut ? 'transparent' : col, stroke: isOut ? col : null, strokeWidth: isOut ? sw : 0
    });
    obj.setCoords(); canvas.renderAll();
    if (save) { updateLayersPanel(); saveHistory(); }
}

function syncTextControlsFromActive() {
    const obj = canvas.getActiveObject();
    if (!obj || obj.type !== 'i-text') return;
    textFontFamily.value = obj.fontFamily || 'sans-serif';
    const size = Math.round(obj.fontSize || 60); textFontSize.value = size; textSizeVal.textContent = `${size}px`;
    btnTextBold.classList.toggle('active', obj.fontWeight === 'bold');
    btnTextItalic.classList.toggle('active', obj.fontStyle === 'italic');
    setActiveTextAlignUI(obj.textAlign || 'left');
    const sp = Math.round(obj.charSpacing || 0); textCharSpacing.value = sp; textCharSpacingVal.textContent = sp;
    const lh = Number((obj.lineHeight || 1.16).toFixed(2)); textLineHeight.value = lh; textLineHeightVal.textContent = lh;
    const hasSh = !!obj.shadow; btnTextShadow.classList.toggle('active', hasSh); textShadowControls.style.display = hasSh ? 'inline-flex' : 'none';
    if (hasSh) { textShadowColor.value = toHexColor(obj.shadow.color, '#000000'); textShadowBlur.value = obj.shadow.blur ?? 8; textShadowOffset.value = obj.shadow.offsetX ?? 4; }
    const isOut = obj.fill === 'transparent' && !!obj.stroke;
    textFillType.value = isOut ? 'outline' : 'fill'; textStrokeContainer.style.display = isOut ? 'inline-flex' : 'none';
    if (isOut && obj.strokeWidth) textStrokeWidth.value = obj.strokeWidth;
}

$('tool-text').addEventListener('click', () => { closeAllTools(); setActiveUI('tool-text'); showContextBar('tool-text-bar'); syncTextControlsFromActive(); });
textFontFamily.addEventListener('change', () => applyTextStyleToActive(true));
textFontSize.addEventListener('input', () => { textSizeVal.textContent = `${textFontSize.value}px`; applyTextStyleToActive(false); });
textFontSize.addEventListener('change', () => applyTextStyleToActive(true));
btnTextBold.addEventListener('click', () => { btnTextBold.classList.toggle('active'); applyTextStyleToActive(true); });
btnTextItalic.addEventListener('click', () => { btnTextItalic.classList.toggle('active'); applyTextStyleToActive(true); });
textAlignBtns.forEach(btn => btn.addEventListener('click', () => { setActiveTextAlignUI(btn.dataset.align); applyTextStyleToActive(true); }));
textCharSpacing.addEventListener('input', () => { textCharSpacingVal.textContent = textCharSpacing.value; applyTextStyleToActive(false); });
textCharSpacing.addEventListener('change', () => applyTextStyleToActive(true));
textLineHeight.addEventListener('input', () => { textLineHeightVal.textContent = parseFloat(textLineHeight.value).toFixed(2); applyTextStyleToActive(false); });
textLineHeight.addEventListener('change', () => applyTextStyleToActive(true));
btnTextShadow.addEventListener('click', () => { const a = btnTextShadow.classList.toggle('active'); textShadowControls.style.display = a ? 'inline-flex' : 'none'; applyTextStyleToActive(true); });
[textShadowColor, textShadowBlur, textShadowOffset].forEach(el => { el.addEventListener('input', () => applyTextStyleToActive(false)); el.addEventListener('change', () => applyTextStyleToActive(true)); });
textFillType.addEventListener('change', e => { textStrokeContainer.style.display = e.target.value === 'outline' ? 'inline-flex' : 'none'; applyTextStyleToActive(true); });
textStrokeWidth.addEventListener('input', () => applyTextStyleToActive(false));
textStrokeWidth.addEventListener('change', () => applyTextStyleToActive(true));

$('btn-add-text').addEventListener('click', () => {
    const isOut = textFillType.value === 'outline', sw = parseInt(textStrokeWidth.value, 10), col = globalColorPicker.value;
    const text = new fabric.IText('Doble clic', {
        left: canvas.width / 2, top: canvas.height / 2, originX: 'center', originY: 'center',
        fontFamily: textFontFamily.value, fontSize: parseInt(textFontSize.value, 10),
        fontWeight: btnTextBold.classList.contains('active') ? 'bold' : 'normal',
        fontStyle: btnTextItalic.classList.contains('active') ? 'italic' : 'normal',
        textAlign: getActiveTextAlign(), charSpacing: parseInt(textCharSpacing.value, 10),
        lineHeight: parseFloat(textLineHeight.value), shadow: buildTextShadow(),
        fill: isOut ? 'transparent' : col, stroke: isOut ? col : null, strokeWidth: isOut ? sw : 0, name: 'Texto'
    });
    canvas.add(text); canvas.setActiveObject(text); canvas.renderAll();
});
canvas.on('selection:created', syncTextControlsFromActive);
canvas.on('selection:updated', syncTextControlsFromActive);

// ==========================================
// 9. MOTOR DE CÁMARA PRO (ZOOM AL PUNTERO + GESTOS 2/3 DEDOS)
// ==========================================
let currentZoom = 1, currentPanX = 0, currentPanY = 0;
const infoZoom = $('info-zoom'), mobileZoom = $('mobile-zoom'), panZoomVal = $('pan-zoom-val'), infoCoords = $('info-coords');

function updateCamera() {
    currentZoom = Math.min(Math.max(currentZoom, 0.1), 10);
    workspace.style.transform = `translate(${currentPanX}px, ${currentPanY}px) scale(${currentZoom})`;
    const pct = `${Math.round(currentZoom * 100)}%`;
    if (infoZoom) infoZoom.textContent = pct;
    if (mobileZoom) mobileZoom.textContent = pct;
    if (panZoomVal) panZoomVal.textContent = pct;
    canvas.calcOffset();
    refreshBrushCursorSize();
    renderWorkspaceOverlays();
}

function zoomAtClientPoint(newZoom, clientX, clientY) {
    const clamped = Math.min(Math.max(newZoom, 0.1), 10), rect = container.getBoundingClientRect();
    const mx = clientX - (rect.left + rect.width / 2), my = clientY - (rect.top + rect.height / 2), ratio = clamped / currentZoom;
    currentPanX = mx - (mx - currentPanX) * ratio;
    currentPanY = my - (my - currentPanY) * ratio;
    currentZoom = clamped;
    updateCamera();
}

const zoomBy = (f) => { const r = container.getBoundingClientRect(); zoomAtClientPoint(currentZoom * f, r.left + r.width / 2, r.top + r.height / 2); };
const setZoom = (lvl) => { const r = container.getBoundingClientRect(); zoomAtClientPoint(lvl, r.left + r.width / 2, r.top + r.height / 2); };

function fitCanvasToScreen() {
    const pad = isDesktopViewport() ? 60 : 24;
    const fitScale = Math.min((container.clientWidth - pad) / canvas.width, (container.clientHeight - pad) / canvas.height, 1);
    currentZoom = fitScale > 0 ? fitScale : 1; currentPanX = 0; currentPanY = 0;
    canvas.setViewportTransform([1, 0, 0, 1, 0, 0]);
    updateCamera(); canvas.renderAll();
}

['btnResetView', 'btn-zoom-fit', 'btn-status-zoom-fit'].forEach(id => $(id).addEventListener('click', fitCanvasToScreen));
$('btn-zoom-100').addEventListener('click', () => setZoom(1));
['btn-zoom-in', 'btn-status-zoom-in'].forEach(id => $(id).addEventListener('click', () => zoomBy(1.2)));
['btn-zoom-out', 'btn-status-zoom-out'].forEach(id => $(id).addEventListener('click', () => zoomBy(1 / 1.2)));

window.addEventListener('resize', () => {
    canvas.calcOffset();
    if (isDesktopViewport()) {
        panelLayers.classList.remove('open'); mobileBackdrop.classList.remove('visible');
        btnToggleLayers.classList.toggle('active', !panelLayers.classList.contains('collapsed'));
    } else {
        panelLayers.classList.remove('collapsed');
        btnToggleLayers.classList.toggle('active', panelLayers.classList.contains('open'));
    }
    resizeWorkspaceOverlays();
});

container.addEventListener('wheel', (e) => { e.preventDefault(); zoomAtClientPoint(currentZoom * (0.9985 ** e.deltaY), e.clientX, e.clientY); }, { passive: false });

// Gestos táctiles: Pinch-to-Zoom + Paneo + Tap 2/3 dedos (Undo/Redo)
let isPinching = false, isMultiTouchActive = false, pinchLastDist = 0, pinchLastMid = { x: 0, y: 0 };
let activeTouchMax = 0, tapStartTime = 0, tapInvalidated = false;
const tapStartPositions = new Map();
const getTouchDist = (t1, t2) => Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
const getTouchMid = (t1, t2) => ({ x: (t1.clientX + t2.clientX) / 2, y: (t1.clientY + t2.clientY) / 2 });

function abortInProgressStroke() {
    if (canvas.freeDrawingBrush && Array.isArray(canvas.freeDrawingBrush._points)) canvas.freeDrawingBrush._points = [];
    if (canvas.contextTop) canvas.clearContext(canvas.contextTop);
}

container.addEventListener('touchstart', (e) => {
    hideBrushCursor();
    for (const t of Array.from(e.changedTouches)) tapStartPositions.set(t.identifier, { x: t.clientX, y: t.clientY });
    if (e.touches.length >= 2) {
        if (!isMultiTouchActive) {
            isMultiTouchActive = true; tapStartTime = Date.now(); tapInvalidated = false;
            abortInProgressStroke(); canvas.isDrawingMode = false;
        }
        activeTouchMax = Math.max(activeTouchMax, e.touches.length);
        if (activeTouchMax > 3) tapInvalidated = true;
        if (e.touches.length === 2) { isPinching = true; pinchLastDist = getTouchDist(e.touches[0], e.touches[1]); pinchLastMid = getTouchMid(e.touches[0], e.touches[1]); }
        else isPinching = false;
        e.preventDefault();
    }
}, { passive: false });

container.addEventListener('touchmove', (e) => {
    if (!isMultiTouchActive) return;
    for (const t of Array.from(e.touches)) {
        const s = tapStartPositions.get(t.identifier);
        if (s && Math.hypot(t.clientX - s.x, t.clientY - s.y) > 14) { tapInvalidated = true; break; }
    }
    if (isPinching && e.touches.length === 2) {
        const dist = getTouchDist(e.touches[0], e.touches[1]), mid = getTouchMid(e.touches[0], e.touches[1]);
        if (pinchLastDist > 0) {
            currentPanX += (mid.x - pinchLastMid.x); currentPanY += (mid.y - pinchLastMid.y);
            const scaleFactor = dist / pinchLastDist;
            if (Math.abs(scaleFactor - 1) > 0.03) tapInvalidated = true;
            zoomAtClientPoint(currentZoom * scaleFactor, mid.x, mid.y);
        }
        pinchLastDist = dist; pinchLastMid = mid;
        e.preventDefault();
    }
}, { passive: false });

function handleMultiTouchEnd(e) {
    if (e.touches.length < 2) isPinching = false;
    if (e.touches.length === 0) {
        if (isMultiTouchActive) {
            if (!tapInvalidated && (Date.now() - tapStartTime) < 320 && e.type === 'touchend') {
                if (activeTouchMax === 2 && undo()) showToast('Deshacer (2 dedos)', 'info', 1300);
                else if (activeTouchMax === 3 && redo()) showToast('Rehacer (3 dedos)', 'info', 1300);
            }
            if (isBrushMode || isLassoMode || isEraserMode || isBlurBrushMode || (isCloneMode && !isSettingCloneSource)) canvas.isDrawingMode = true;
        }
        isMultiTouchActive = false; isPinching = false; activeTouchMax = 0; tapStartTime = 0; tapInvalidated = false; tapStartPositions.clear();
    }
}
container.addEventListener('touchend', handleMultiTouchEnd);
container.addEventListener('touchcancel', handleMultiTouchEnd);

let isDraggingCamera = false, lastPosX = 0, lastPosY = 0;

canvas.on('mouse:down', (opt) => {
    if (isPinching || isMultiTouchActive) return;
    const pointer = canvas.getPointer(opt.e);
    currentMouseX = pointer.x; currentMouseY = pointer.y;

    if (opt.e.altKey === true || isPanMode || isSpacePanning) {
        isDraggingCamera = true; canvas.selection = false; canvas.discardActiveObject();
        lastPosX = opt.e.clientX ?? (opt.e.touches && opt.e.touches[0].clientX);
        lastPosY = opt.e.clientY ?? (opt.e.touches && opt.e.touches[0].clientY);
        canvas.defaultCursor = 'grabbing';
        return;
    }

    if (isEyedropperMode) {
        const e = opt.e, rect = canvas.lowerCanvasEl.getBoundingClientRect();
        const cx = e.clientX ?? (e.touches && e.touches[0].clientX), cy = e.clientY ?? (e.touches && e.touches[0].clientY);
        const x = (cx - rect.left) * (canvas.lowerCanvasEl.width / rect.width);
        const y = (cy - rect.top) * (canvas.lowerCanvasEl.height / rect.height);
        const p = canvas.lowerCanvasEl.getContext('2d', { willReadFrequently: true }).getImageData(x, y, 1, 1).data;
        applyGlobalColor(p[3] === 0 ? 'transparent' : '#' + ('000000' + ((p[0] << 16) | (p[1] << 8) | p[2]).toString(16)).slice(-6));
        isEyedropperMode = false; canvas.defaultCursor = 'default'; syncGuidesInteractivity();
        $('color-status').textContent = 'Color'; $('color-status').style.color = '';
        return;
    }

    if (isWandMode) {
        if (!isMaskProcessing) applyMagicWandAtPoint(pointer.x, pointer.y);
        return;
    }

    if (isBucketMode) {
        if (!isMaskProcessing) applyPaintBucketAtPoint(pointer.x, pointer.y);
        return;
    }

    if (isCloneMode) {
        if (isSettingCloneSource) {
            cloneSource = { x: pointer.x, y: pointer.y }; isSettingCloneSource = false; releaseCloneSnapshot();
            const originalVpt = canvas.viewportTransform.slice();
            canvas.setViewportTransform([1, 0, 0, 1, 0, 0]);
            cloneImageSnapshot = canvas.toCanvasElement(1);
            canvas.setViewportTransform(originalVpt);
            $('clone-status').textContent = 'Clonar · Pintando'; canvas.defaultCursor = 'default';
            myCloneBrush = new fabric.PatternBrush(canvas);
            const origDown = myCloneBrush.onMouseDown.bind(myCloneBrush);
            myCloneBrush.onMouseDown = function (ptr, options) {
                if (isCloneMode && cloneImageSnapshot && !isCloneDeltaSet) {
                    cloneDeltaX = ptr.x - cloneSource.x; cloneDeltaY = ptr.y - cloneSource.y; isCloneDeltaSet = true;
                    const tempC = document.createElement('canvas'); tempC.width = canvas.width; tempC.height = canvas.height;
                    tempC.getContext('2d').drawImage(cloneImageSnapshot, cloneDeltaX, cloneDeltaY, tempC.width, tempC.height);
                    this.source = tempC;
                }
                origDown(ptr, options);
            };
            myCloneBrush.width = parseInt($('clone-size').value, 10);
            canvas.freeDrawingBrush = myCloneBrush; canvas.isDrawingMode = true;
        } else isCloningActive = true;
    }

    if (isCropMode && !cropRect) {
        isDrawingCrop = true; cropOrigX = pointer.x; cropOrigY = pointer.y;
        cropRect = new fabric.Rect({
            left: cropOrigX, top: cropOrigY, width: 0, height: 0, fill: 'rgba(38, 128, 235, 0.18)',
            stroke: '#2680eb', strokeWidth: 2, strokeDashArray: [5, 5], hasRotatingPoint: false, name: 'CropOverlay'
        });
        canvas.add(cropRect); canvas.setActiveObject(cropRect);
    }
});

canvas.on('mouse:move', (opt) => {
    if (isPinching || isMultiTouchActive) return;
    const pointer = canvas.getPointer(opt.e);
    currentMouseX = pointer.x; currentMouseY = pointer.y;
    if (infoCoords) infoCoords.textContent = `${Math.round(pointer.x)}, ${Math.round(pointer.y)}`;

    if (isDraggingCamera) {
        const e = opt.e, cx = e.clientX ?? (e.touches && e.touches[0].clientX), cy = e.clientY ?? (e.touches && e.touches[0].clientY);
        currentPanX += (cx - lastPosX); currentPanY += (cy - lastPosY);
        updateCamera(); lastPosX = cx; lastPosY = cy;
        return;
    }
    if (isCloneMode && isCloningActive) canvas.requestRenderAll();
    if (!isCropMode || !isDrawingCrop || !cropRect) return;
    const w = pointer.x - cropOrigX, h = pointer.y - cropOrigY;
    cropRect.set({ left: w < 0 ? pointer.x : cropOrigX, top: h < 0 ? pointer.y : cropOrigY, width: Math.abs(w), height: Math.abs(h) });
    $('crop-width').value = Math.round(Math.abs(w)); $('crop-height').value = Math.round(Math.abs(h));
    canvas.renderAll();
});

canvas.on('mouse:up', () => {
    if (isDraggingCamera) {
        isDraggingCamera = false; canvas.selection = !isPanMode && !isSpacePanning;
        canvas.defaultCursor = (isPanMode || isSpacePanning) ? 'grab' : 'default';
        return;
    }
    if (isCropMode && isDrawingCrop) { isDrawingCrop = false; cropRect.setCoords(); canvas.defaultCursor = 'default'; }
    if (isCloneMode) { isCloningActive = false; canvas.requestRenderAll(); }
    clearSmartGuides();
    canvas.requestRenderAll();
});

// ==========================================
// 10. MOTOR DE MÁSCARAS POR BOUNDING BOX, VARITA MÁGICA Y BOTE DE PINTURA
// ==========================================
function getObjectSceneBox(obj, extraPad = 0) {
    obj.setCoords();
    const br = obj.getBoundingRect(true, true);
    let shadowPad = 0;
    if (obj.shadow) {
        const s = obj.shadow, maxScale = Math.max(Math.abs(obj.scaleX || 1), Math.abs(obj.scaleY || 1));
        shadowPad = Math.ceil((Math.max(Math.abs(s.offsetX || 0), Math.abs(s.offsetY || 0)) + (s.blur || 0) * 2) * maxScale);
    }
    const pad = Math.ceil(extraPad) + shadowPad;
    const left = Math.floor(br.left - pad), top = Math.floor(br.top - pad);
    return { left, top, width: Math.max(1, Math.ceil(br.left + br.width + pad) - left), height: Math.max(1, Math.ceil(br.top + br.height + pad) - top) };
}

function intersectBoxes(a, b) {
    const left = Math.max(a.left, b.left), top = Math.max(a.top, b.top);
    const right = Math.min(a.left + a.width, b.left + b.width), bottom = Math.min(a.top + a.height, b.top + b.height);
    return (right <= left || bottom <= top) ? null : { left, top, width: right - left, height: bottom - top };
}

function computeRasterDimensions(obj, box) {
    const maxDim = isIOS ? 2048 : 3072;
    let desired = isIOS ? 1.5 : 2;
    if (obj && obj.type === 'image') {
        const minScale = Math.min(Math.abs(obj.scaleX || 1), Math.abs(obj.scaleY || 1));
        desired = minScale < 1 ? Math.min(isIOS ? 1.5 : 2, 1 / Math.max(minScale, 0.25)) : 1;
    }
    const mult = Math.min(desired, maxDim / Math.max(box.width, box.height, 1));
    return { pixelW: Math.max(1, Math.round(box.width * mult)), pixelH: Math.max(1, Math.round(box.height * mult)) };
}

function renderObjectToBox(obj, box, pixelW, pixelH, options = {}) {
    const c = document.createElement('canvas'); c.width = pixelW; c.height = pixelH;
    const ctx = c.getContext('2d');
    if (!ctx) { releaseCanvas(c); return null; }
    const sx = pixelW / box.width, sy = pixelH / box.height;
    const prev = { v: obj.visible, o: obj.opacity, b: obj.globalCompositeOperation, c: obj.objectCaching };
    try {
        obj.visible = true;
        if (options.forceOpaque) obj.opacity = 1;
        if (options.forceSourceOver) obj.globalCompositeOperation = 'source-over';
        if (options.disableCaching) obj.objectCaching = false;
        ctx.save();
        if (options.filter) ctx.filter = options.filter;
        ctx.setTransform(sx, 0, 0, sy, -box.left * sx, -box.top * sy);
        obj.render(ctx);
        ctx.restore();
    } finally {
        obj.visible = prev.v; obj.opacity = prev.o; obj.globalCompositeOperation = prev.b; obj.objectCaching = prev.c;
    }
    return c;
}

function computeAlignedDirtySlice(layerBox, dirtyBox, pixelW, pixelH) {
    const sx = pixelW / layerBox.width, sy = pixelH / layerBox.height;
    const dx = Math.max(0, Math.floor((dirtyBox.left - layerBox.left) * sx)), dy = Math.max(0, Math.floor((dirtyBox.top - layerBox.top) * sy));
    const dw = Math.min(pixelW, Math.ceil((dirtyBox.left + dirtyBox.width - layerBox.left) * sx)) - dx;
    const dh = Math.min(pixelH, Math.ceil((dirtyBox.top + dirtyBox.height - layerBox.top) * sy)) - dy;
    if (dw <= 0 || dh <= 0) return null;
    return { dx, dy, dw, dh, sx, sy, alignedBox: { left: layerBox.left + dx / sx, top: layerBox.top + dy / sy, width: dw / sx, height: dh / sy } };
}

function trimTransparentCanvas(srcCanvas, box) {
    const w = srcCanvas.width, h = srcCanvas.height, ctx = srcCanvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return { canvas: srcCanvas, box, empty: false };
    const data = ctx.getImageData(0, 0, w, h).data;
    let minX = w, minY = h, maxX = -1, maxY = -1;
    for (let y = 0; y < h; y++) {
        const row = y * w * 4;
        for (let x = 0; x < w; x++) {
            if (data[row + x * 4 + 3] > 0) {
                if (x < minX) minX = x; if (x > maxX) maxX = x;
                if (y < minY) minY = y; if (y > maxY) maxY = y;
            }
        }
    }
    if (maxX < minX || maxY < minY) { releaseCanvas(srcCanvas); return { canvas: null, box, empty: true }; }
    minX = Math.max(0, minX - 1); minY = Math.max(0, minY - 1);
    maxX = Math.min(w - 1, maxX + 1); maxY = Math.min(h - 1, maxY + 1);
    const trimW = maxX - minX + 1, trimH = maxY - minY + 1;
    if (trimW >= w - 4 && trimH >= h - 4) return { canvas: srcCanvas, box, empty: false };

    const trimmedC = document.createElement('canvas'); trimmedC.width = trimW; trimmedC.height = trimH;
    const tCtx = trimmedC.getContext('2d');
    if (!tCtx) { releaseCanvas(trimmedC); return { canvas: srcCanvas, box, empty: false }; }
    tCtx.drawImage(srcCanvas, minX, minY, trimW, trimH, 0, 0, trimW, trimH);
    releaseCanvas(srcCanvas);
    return {
        canvas: trimmedC, empty: false,
        box: { left: box.left + minX * (box.width / w), top: box.top + minY * (box.height / h), width: trimW * (box.width / w), height: trimH * (box.height / h) }
    };
}

function replaceLayerWithRaster(targetLayer, outCanvas, outBox, onAfterInsert) {
    canvasToFabricImage(outCanvas, {
        left: outBox.left + outBox.width / 2, top: outBox.top + outBox.height / 2,
        originX: 'center', originY: 'center', scaleX: outBox.width / outCanvas.width, scaleY: outBox.height / outCanvas.height,
        angle: 0, flipX: false, flipY: false, name: targetLayer.name,
        opacity: targetLayer.opacity, globalCompositeOperation: targetLayer.globalCompositeOperation
    }, (finalImg) => {
        const zIndex = canvas.getObjects().indexOf(targetLayer);
        canvas.remove(targetLayer);
        disposeFabricObjectResources(targetLayer);
        canvas.insertAt(finalImg, Math.max(0, zIndex), false);
        canvas.setActiveObject(finalImg);
        if (onAfterInsert) onAfterInsert(finalImg);
        isMaskProcessing = false;
        saveHistory(); updateLayersPanel(); updateInfoBar(); syncPropertiesPanel(); canvas.renderAll();
    }, () => {
        isMaskProcessing = false;
        if (isEraserMode || isLassoMode || isBlurBrushMode) canvas.isDrawingMode = true;
        showToast('No se pudo aplicar la operación (memoria insuficiente).', 'error');
    });
}

// Flood fill iterativo compartido entre Varita Mágica y Bote de Pintura
function computeMagicWandMask(data, w, h, startX, startY, tolerance, contiguous, allowTransparentSeed = false) {
    const total = w * h, mask = new Uint8Array(total), sOff = (startY * w + startX) * 4;
    const sr = data[sOff], sg = data[sOff + 1], sb = data[sOff + 2], sa = data[sOff + 3];
    const seedIsTransparent = sa < 10;
    if (seedIsTransparent && !allowTransparentSeed) return { mask, count: 0, transparentSeed: true };

    const rgbThreshSq = ((tolerance / 100) * 442) ** 2;
    const alphaThresh = Math.max(24, Math.round((tolerance / 100) * 255));
    const matches = seedIsTransparent
        ? (idx) => data[idx * 4 + 3] <= alphaThresh
        : (idx) => {
            const o = idx * 4, a = data[o + 3];
            if (a < 10 || Math.abs(a - sa) > alphaThresh) return false;
            const dr = data[o] - sr, dg = data[o + 1] - sg, db = data[o + 2] - sb;
            return (dr * dr + dg * dg + db * db) <= rgbThreshSq;
        };

    let count = 0;
    if (!contiguous) {
        for (let i = 0; i < total; i++) if (matches(i)) { mask[i] = 1; count++; }
        return { mask, count, transparentSeed: false };
    }

    const stack = [startX, startY];
    while (stack.length > 0) {
        const y = stack.pop(); let x = stack.pop();
        const row = y * w;
        if (mask[row + x] || !matches(row + x)) continue;
        while (x > 0 && !mask[row + x - 1] && matches(row + x - 1)) x--;
        let spanUp = false, spanDown = false;
        while (x < w) {
            const idx = row + x;
            if (mask[idx] || !matches(idx)) break;
            mask[idx] = 1; count++;
            if (y > 0) {
                const up = !mask[idx - w] && matches(idx - w);
                if (!spanUp && up) { stack.push(x, y - 1); spanUp = true; } else if (spanUp && !up) spanUp = false;
            }
            if (y < h - 1) {
                const dn = !mask[idx + w] && matches(idx + w);
                if (!spanDown && dn) { stack.push(x, y + 1); spanDown = true; } else if (spanDown && !dn) spanDown = false;
            }
            x++;
        }
    }
    return { mask, count, transparentSeed: false };
}

function applyFeatheredWandMask(targetCanvas, mask, featherPx, mode) {
    const w = targetCanvas.width, h = targetCanvas.height, pad = Math.ceil(featherPx * 2 + 2), mw = w + pad * 2, mh = h + pad * 2;
    const maskC = document.createElement('canvas'); maskC.width = mw; maskC.height = mh;
    const mCtx = maskC.getContext('2d');
    if (!mCtx) { releaseCanvas(maskC); return false; }

    const imgData = mCtx.createImageData(mw, mh), md = imgData.data;
    for (let my = 0; my < mh; my++) {
        const srcRow = Math.min(h - 1, Math.max(0, my - pad)) * w, dstRow = my * mw;
        for (let mx = 0; mx < mw; mx++) {
            if (mask[srcRow + Math.min(w - 1, Math.max(0, mx - pad))]) md[(dstRow + mx) * 4 + 3] = 255;
        }
    }
    mCtx.putImageData(imgData, 0, 0);

    const blurC = document.createElement('canvas'); blurC.width = w; blurC.height = h;
    const bCtx = blurC.getContext('2d');
    if (!bCtx) { releaseCanvas(maskC); releaseCanvas(blurC); return false; }
    bCtx.filter = `blur(${featherPx.toFixed(2)}px)`; bCtx.drawImage(maskC, -pad, -pad); bCtx.filter = 'none';
    releaseCanvas(maskC);

    const ctx = targetCanvas.getContext('2d');
    ctx.globalCompositeOperation = (mode === 'erase') ? 'destination-out' : 'destination-in';
    ctx.drawImage(blurC, 0, 0); ctx.globalCompositeOperation = 'source-over';
    releaseCanvas(blurC);
    return true;
}

function applyMagicWandAtPoint(sceneX, sceneY) {
    const targetLayer = wandTarget;
    if (!targetLayer || !canvas.getObjects().includes(targetLayer)) { resetToSelectTool(); return showToast('La capa objetivo ya no existe.', 'error'); }
    const layerBox = getObjectSceneBox(targetLayer);
    if (sceneX < layerBox.left || sceneX >= layerBox.left + layerBox.width || sceneY < layerBox.top || sceneY >= layerBox.top + layerBox.height) {
        return showToast('Toca dentro de la capa seleccionada.', 'info', 1400);
    }

    isMaskProcessing = true;
    const { pixelW, pixelH } = computeRasterDimensions(targetLayer, layerBox);
    const tempC = renderObjectToBox(targetLayer, layerBox, pixelW, pixelH, { forceOpaque: true, forceSourceOver: true, disableCaching: true });
    if (!tempC) { isMaskProcessing = false; return showToast('Memoria insuficiente para la Varita Mágica.', 'error'); }

    const seedX = Math.min(pixelW - 1, Math.max(0, Math.floor(((sceneX - layerBox.left) / layerBox.width) * pixelW)));
    const seedY = Math.min(pixelH - 1, Math.max(0, Math.floor(((sceneY - layerBox.top) / layerBox.height) * pixelH)));
    const ctx = tempC.getContext('2d', { willReadFrequently: true }), imgData = ctx.getImageData(0, 0, pixelW, pixelH);
    const tol = parseInt($('wand-tolerance').value, 10) || 0, feather = parseFloat($('wand-feather').value) || 0;
    const contiguous = $('wand-contiguous').checked, mode = $('wand-mode').value;

    const { mask, count, transparentSeed } = computeMagicWandMask(imgData.data, pixelW, pixelH, seedX, seedY, tol, contiguous, false);
    if (transparentSeed) { releaseCanvas(tempC); isMaskProcessing = false; return showToast('Has tocado una zona transparente.', 'info', 1400); }
    if (count === 0) { releaseCanvas(tempC); isMaskProcessing = false; return; }

    const featherPx = feather * (pixelW / layerBox.width);
    if (featherPx > 0.1) {
        if (!applyFeatheredWandMask(tempC, mask, featherPx, mode)) {
            releaseCanvas(tempC); isMaskProcessing = false; return showToast('Memoria insuficiente para suavizar el borde.', 'error');
        }
    } else {
        const d = imgData.data, total = pixelW * pixelH;
        for (let i = 0; i < total; i++) if ((mode === 'erase' && mask[i]) || (mode === 'keep' && !mask[i])) d[i * 4 + 3] = 0;
        ctx.putImageData(imgData, 0, 0);
    }

    const trimmed = trimTransparentCanvas(tempC, layerBox);
    if (trimmed.empty) {
        canvas.remove(targetLayer); canvas.discardActiveObject(); resetToSelectTool();
        isMaskProcessing = false; saveHistory(); updateLayersPanel(); updateInfoBar(); syncPropertiesPanel(); canvas.renderAll();
        return showToast('La capa quedó vacía y fue eliminada.', 'info');
    }

    replaceLayerWithRaster(targetLayer, trimmed.canvas, trimmed.box, (finalImg) => {
        if (mode === 'keep') {
            resetToSelectTool(); canvas.setActiveObject(finalImg); showToast('Área conservada con la Varita Mágica.', 'info', 1600);
        } else {
            finalImg.set({ selectable: false, evented: false }); canvas.discardActiveObject();
            wandTarget = finalImg; canvas.defaultCursor = 'crosshair';
        }
    });
}

// --- MOTOR DE DEGRADADO LINEAL Y BOTE DE PINTURA ---
function computeLinearGradientCoords(x0, y0, width, height, angleDeg) {
    const rad = ((angleDeg || 0) * Math.PI) / 180;
    const vx = Math.sin(rad);
    const vy = -Math.cos(rad);
    const halfLen = (Math.abs(width * vx) + Math.abs(height * vy)) / 2;
    const cx = x0 + width / 2;
    const cy = y0 + height / 2;
    return {
        x1: cx - vx * halfLen,
        y1: cy - vy * halfLen,
        x2: cx + vx * halfLen,
        y2: cy + vy * halfLen
    };
}

function getMaskPixelBounds(mask, w, h) {
    let minX = w, minY = h, maxX = -1, maxY = -1;
    for (let y = 0; y < h; y++) {
        const row = y * w;
        for (let x = 0; x < w; x++) {
            if (mask[row + x]) {
                if (x < minX) minX = x;
                if (x > maxX) maxX = x;
                if (y < minY) minY = y;
                if (y > maxY) maxY = y;
            }
        }
    }
    if (maxX < minX || maxY < minY) return { x: 0, y: 0, width: w, height: h };
    return { x: minX, y: minY, width: Math.max(1, maxX - minX + 1), height: Math.max(1, maxY - minY + 1) };
}

function createCanvasFillStyle(ctx, fillConfig, bounds) {
    if (fillConfig.type === 'gradient') {
        const { x1, y1, x2, y2 } = computeLinearGradientCoords(bounds.x, bounds.y, bounds.width, bounds.height, fillConfig.angle);
        const grad = ctx.createLinearGradient(x1, y1, x2, y2);
        grad.addColorStop(0, fillConfig.color1);
        grad.addColorStop(1, fillConfig.color2);
        return grad;
    }
    return fillConfig.color1;
}

function buildColoredBucketMaskCanvas(w, h, mask, featherPx, fillConfig) {
    const outC = document.createElement('canvas');
    outC.width = w;
    outC.height = h;
    const oCtx = outC.getContext('2d');
    if (!oCtx) { releaseCanvas(outC); return null; }

    if (featherPx > 0.1) {
        const pad = Math.ceil(featherPx * 2 + 2), mw = w + pad * 2, mh = h + pad * 2;
        const rawC = document.createElement('canvas'); rawC.width = mw; rawC.height = mh;
        const rCtx = rawC.getContext('2d');
        if (!rCtx) { releaseCanvas(rawC); releaseCanvas(outC); return null; }

        const imgData = rCtx.createImageData(mw, mh), md = imgData.data;
        for (let my = 0; my < mh; my++) {
            const srcRow = Math.min(h - 1, Math.max(0, my - pad)) * w, dstRow = my * mw;
            for (let mx = 0; mx < mw; mx++) {
                if (mask[srcRow + Math.min(w - 1, Math.max(0, mx - pad))]) md[(dstRow + mx) * 4 + 3] = 255;
            }
        }
        rCtx.putImageData(imgData, 0, 0);

        oCtx.filter = `blur(${featherPx.toFixed(2)}px)`;
        oCtx.drawImage(rawC, -pad, -pad);
        oCtx.filter = 'none';
        releaseCanvas(rawC);
    } else {
        const imgData = oCtx.createImageData(w, h), d = imgData.data, total = w * h;
        for (let i = 0; i < total; i++) {
            if (mask[i]) d[i * 4 + 3] = 255;
        }
        oCtx.putImageData(imgData, 0, 0);
    }

    const bounds = fillConfig.type === 'gradient' ? getMaskPixelBounds(mask, w, h) : { x: 0, y: 0, width: w, height: h };
    oCtx.globalCompositeOperation = 'source-in';
    oCtx.fillStyle = createCanvasFillStyle(oCtx, fillConfig, bounds);
    oCtx.fillRect(0, 0, w, h);
    oCtx.globalCompositeOperation = 'source-over';
    return outC;
}

function applyPaintBucketAtPoint(sceneX, sceneY) {
    const fillConfig = {
        type: bucketFillType.value === 'gradient' ? 'gradient' : 'solid',
        color1: toHexColor(bucketColorInput.value, '#2680eb'),
        color2: toHexColor(bucketColor2Input.value, '#b046d4'),
        angle: parseInt(bucketAngleInput.value, 10) || 0
    };
    const fillOpacity = Math.max(0.05, Math.min(1, (parseInt($('bucket-opacity').value, 10) || 100) / 100));

    if (!bucketTarget || !canvas.getObjects().includes(bucketTarget)) {
        const fillValue = fillConfig.type === 'gradient'
            ? new fabric.Gradient({
                type: 'linear',
                gradientUnits: 'pixels',
                coords: computeLinearGradientCoords(0, 0, canvas.width, canvas.height, fillConfig.angle),
                colorStops: [
                    { offset: 0, color: fillConfig.color1 },
                    { offset: 1, color: fillConfig.color2 }
                ]
            })
            : fillConfig.color1;

        const fillRect = new fabric.Rect({
            left: 0,
            top: 0,
            width: canvas.width,
            height: canvas.height,
            fill: fillValue,
            opacity: fillOpacity,
            selectable: false,
            evented: false,
            name: fillConfig.type === 'gradient' ? 'Relleno Degradado' : 'Relleno'
        });
        canvas.add(fillRect);
        canvas.discardActiveObject();
        bucketTarget = fillRect;
        canvas.renderAll();
        showToast(fillConfig.type === 'gradient' ? 'Capa de degradado creada.' : 'Capa de relleno creada.', 'info', 1500);
        return;
    }

    const targetLayer = bucketTarget;
    const layerBox = getObjectSceneBox(targetLayer);
    if (sceneX < layerBox.left || sceneX >= layerBox.left + layerBox.width || sceneY < layerBox.top || sceneY >= layerBox.top + layerBox.height) {
        return showToast('Toca dentro de la capa seleccionada.', 'info', 1400);
    }

    isMaskProcessing = true;
    const { pixelW, pixelH } = computeRasterDimensions(targetLayer, layerBox);
    const tempC = renderObjectToBox(targetLayer, layerBox, pixelW, pixelH, { forceOpaque: true, forceSourceOver: true, disableCaching: true });
    if (!tempC) { isMaskProcessing = false; return showToast('Memoria insuficiente para el Bote de Pintura.', 'error'); }

    const seedX = Math.min(pixelW - 1, Math.max(0, Math.floor(((sceneX - layerBox.left) / layerBox.width) * pixelW)));
    const seedY = Math.min(pixelH - 1, Math.max(0, Math.floor(((sceneY - layerBox.top) / layerBox.height) * pixelH)));
    const ctx = tempC.getContext('2d', { willReadFrequently: true }), imgData = ctx.getImageData(0, 0, pixelW, pixelH);
    const tol = parseInt($('bucket-tolerance').value, 10) || 0, feather = parseFloat($('bucket-feather').value) || 0;
    const contiguous = $('bucket-contiguous').checked;

    const { mask, count } = computeMagicWandMask(imgData.data, pixelW, pixelH, seedX, seedY, tol, contiguous, true);
    if (count === 0) { releaseCanvas(tempC); isMaskProcessing = false; return; }

    const fillMaskC = buildColoredBucketMaskCanvas(pixelW, pixelH, mask, feather * (pixelW / layerBox.width), fillConfig);
    if (!fillMaskC) { releaseCanvas(tempC); isMaskProcessing = false; return showToast('Memoria insuficiente al generar el relleno.', 'error'); }

    ctx.save();
    ctx.globalAlpha = fillOpacity;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(fillMaskC, 0, 0);
    ctx.restore();
    releaseCanvas(fillMaskC);

    replaceLayerWithRaster(targetLayer, tempC, layerBox, (finalImg) => {
        finalImg.set({ selectable: false, evented: false });
        canvas.discardActiveObject();
        bucketTarget = finalImg;
        canvas.defaultCursor = 'crosshair';
    });
}

// --- PROCESADO DE TRAZOS (PINCEL, CLONAR, BORRADOR, LAZO, SUAVIZAR) ---
canvas.on('path:created', (opt) => {
    const path = opt.path;

    if (isBrushMode) {
        const size = parseInt(brushSizeInput.value, 10), opacity = parseInt(brushOpacityInput.value, 10) / 100;
        const hardness = parseInt(brushHardnessInput.value, 10), color = brushColorInput.value;
        if (hardness >= 99) {
            path.set({ stroke: color, opacity, name: 'Pincel' });
            canvas.discardActiveObject(); canvas.renderAll(); updateLayersPanel(); updateInfoBar(); saveHistory();
        } else {
            isMaskProcessing = true;
            const br = path.getBoundingRect(true, true);
            path.set({ stroke: color, opacity: 1 });
            const rawEl = path.toCanvasElement({ multiplier: 1 });
            canvas.remove(path);
            const blurPx = Math.max(0.5, ((100 - hardness) / 100) * Math.max(4, size * 0.45)), pad = Math.ceil(blurPx * 3 + 4);
            const softC = document.createElement('canvas'); softC.width = rawEl.width + pad * 2; softC.height = rawEl.height + pad * 2;
            const sCtx = softC.getContext('2d'); sCtx.filter = `blur(${blurPx.toFixed(1)}px)`; sCtx.drawImage(rawEl, pad, pad);
            releaseCanvas(rawEl);
            canvasToFabricImage(softC, { left: br.left + br.width / 2, top: br.top + br.height / 2, originX: 'center', originY: 'center', opacity, name: 'Pincel Suave' },
                (finalImg) => { canvas.add(finalImg); canvas.discardActiveObject(); canvas.isDrawingMode = true; isMaskProcessing = false; saveHistory(); updateLayersPanel(); updateInfoBar(); canvas.renderAll(); },
                () => { isMaskProcessing = false; canvas.isDrawingMode = true; showToast('Memoria insuficiente para el pincel suave.', 'error'); }
            );
        }
    } else if (isCloneMode) {
        const hardness = parseInt($('clone-hardness').value, 10) || 100;
        if (hardness >= 99) { path.name = 'Clonación'; updateLayersPanel(); saveHistory(); return; }
        if (!cloneImageSnapshot) { canvas.remove(path); return; }
        const blurPx = Math.max(0, (100 - hardness) / 4);
        const cloneBox = intersectBoxes({ left: 0, top: 0, width: canvas.width, height: canvas.height }, getObjectSceneBox(path, Math.ceil((path.strokeWidth || 0) * 0.25) + Math.ceil(blurPx * 3 + 4)));
        isMaskProcessing = true; canvas.remove(path);
        if (!cloneBox) { isMaskProcessing = false; canvas.isDrawingMode = true; return; }

        path.set({ stroke: 'black', opacity: 1, fill: 'transparent' });
        const tempC = document.createElement('canvas'); tempC.width = cloneBox.width; tempC.height = cloneBox.height;
        const ctx = tempC.getContext('2d');
        const maskC = ctx ? renderObjectToBox(path, cloneBox, tempC.width, tempC.height, { disableCaching: true, filter: blurPx > 0 ? `blur(${blurPx.toFixed(2)}px)` : null }) : null;
        if (!ctx || !maskC) { releaseCanvas(tempC); releaseCanvas(maskC); isMaskProcessing = false; canvas.isDrawingMode = true; return showToast('Memoria insuficiente para clonar.', 'error'); }

        ctx.drawImage(cloneImageSnapshot, cloneDeltaX - cloneBox.left, cloneDeltaY - cloneBox.top, canvas.width, canvas.height);
        ctx.globalCompositeOperation = 'destination-in'; ctx.drawImage(maskC, 0, 0); releaseCanvas(maskC);

        canvasToFabricImage(tempC, { left: cloneBox.left + cloneBox.width / 2, top: cloneBox.top + cloneBox.height / 2, originX: 'center', originY: 'center', name: 'Clonación Suave' },
            (finalImg) => { canvas.add(finalImg); canvas.setActiveObject(finalImg); canvas.isDrawingMode = true; isMaskProcessing = false; saveHistory(); updateLayersPanel(); updateInfoBar(); syncPropertiesPanel(); canvas.renderAll(); },
            () => { isMaskProcessing = false; canvas.isDrawingMode = true; showToast('Memoria insuficiente para clonar.', 'error'); }
        );
    } else if (isEraserMode) {
        const targetLayer = eraserTarget;
        if (!targetLayer) { canvas.remove(path); return; }
        const hardness = parseInt($('eraser-hardness').value, 10) || 100, blurPx = Math.max(0, (100 - hardness) / 4);
        const layerBox = getObjectSceneBox(targetLayer);
        const dirtyBox = intersectBoxes(layerBox, getObjectSceneBox(path, Math.ceil((path.strokeWidth || 0) * 0.25) + (blurPx > 0 ? Math.ceil(blurPx * 3 + 4) : 2)));
        isMaskProcessing = true; canvas.remove(path);
        if (!dirtyBox) { isMaskProcessing = false; canvas.isDrawingMode = true; return; }

        path.set({ stroke: 'black', opacity: 1, fill: 'transparent' });
        const { pixelW, pixelH } = computeRasterDimensions(targetLayer, layerBox);
        const tempC = renderObjectToBox(targetLayer, layerBox, pixelW, pixelH, { forceOpaque: true, forceSourceOver: true, disableCaching: true });
        const slice = tempC ? computeAlignedDirtySlice(layerBox, dirtyBox, pixelW, pixelH) : null;
        const maskC = slice ? renderObjectToBox(path, slice.alignedBox, slice.dw, slice.dh, { disableCaching: true, filter: blurPx > 0 ? `blur(${(blurPx * slice.sx).toFixed(2)}px)` : null }) : null;
        if (!tempC || !slice || !maskC) { releaseCanvas(tempC); releaseCanvas(maskC); isMaskProcessing = false; canvas.isDrawingMode = true; return showToast('Memoria insuficiente para borrar.', 'error'); }

        const ctx = tempC.getContext('2d');
        ctx.globalCompositeOperation = 'destination-out'; ctx.drawImage(maskC, slice.dx, slice.dy); releaseCanvas(maskC);

        const trimmed = trimTransparentCanvas(tempC, layerBox);
        if (trimmed.empty) {
            canvas.remove(targetLayer); canvas.discardActiveObject(); resetToSelectTool();
            isMaskProcessing = false; saveHistory(); updateLayersPanel(); updateInfoBar(); syncPropertiesPanel(); canvas.renderAll();
            return showToast('La capa quedó vacía y fue eliminada.', 'info');
        }
        replaceLayerWithRaster(targetLayer, trimmed.canvas, trimmed.box, (finalImg) => { eraserTarget = finalImg; canvas.isDrawingMode = true; });
    } else if (isLassoMode) {
        const targetLayer = lassoTarget;
        if (!targetLayer) { canvas.remove(path); return; }
        const mode = $('lasso-mode').value;
        isMaskProcessing = true; canvas.remove(path); path.set({ fill: 'black', stroke: 'transparent', strokeWidth: 0 });
        const layerBox = getObjectSceneBox(targetLayer), intersectBox = intersectBoxes(layerBox, getObjectSceneBox(path, 2));
        if (!intersectBox) { isMaskProcessing = false; canvas.isDrawingMode = true; return showToast('La selección del lazo no toca la capa activa.', 'error'); }

        const workBox = (mode === 'keep') ? intersectBox : layerBox;
        const { pixelW, pixelH } = computeRasterDimensions(targetLayer, workBox);
        const tempC = renderObjectToBox(targetLayer, workBox, pixelW, pixelH, { forceOpaque: true, forceSourceOver: true, disableCaching: true });
        if (!tempC) { isMaskProcessing = false; canvas.isDrawingMode = true; return showToast('Memoria insuficiente para recortar.', 'error'); }
        const ctx = tempC.getContext('2d');

        if (mode === 'keep') {
            const maskC = renderObjectToBox(path, workBox, pixelW, pixelH, { disableCaching: true });
            if (!maskC) { releaseCanvas(tempC); isMaskProcessing = false; canvas.isDrawingMode = true; return showToast('Memoria insuficiente.', 'error'); }
            ctx.globalCompositeOperation = 'destination-in'; ctx.drawImage(maskC, 0, 0); releaseCanvas(maskC);
        } else {
            const slice = computeAlignedDirtySlice(layerBox, intersectBox, pixelW, pixelH);
            const maskC = slice ? renderObjectToBox(path, slice.alignedBox, slice.dw, slice.dh, { disableCaching: true }) : null;
            if (slice && !maskC) { releaseCanvas(tempC); isMaskProcessing = false; canvas.isDrawingMode = true; return showToast('Memoria insuficiente.', 'error'); }
            if (slice && maskC) { ctx.globalCompositeOperation = 'destination-out'; ctx.drawImage(maskC, slice.dx, slice.dy); releaseCanvas(maskC); }
        }

        const trimmed = trimTransparentCanvas(tempC, workBox);
        if (trimmed.empty) {
            if (mode === 'keep') { isMaskProcessing = false; canvas.isDrawingMode = true; return showToast('El área seleccionada está vacía.', 'error'); }
            canvas.remove(targetLayer); canvas.discardActiveObject(); resetToSelectTool();
            isMaskProcessing = false; saveHistory(); updateLayersPanel(); updateInfoBar(); syncPropertiesPanel(); canvas.renderAll();
            return showToast('La capa quedó vacía tras eliminar la selección.', 'info');
        }
        replaceLayerWithRaster(targetLayer, trimmed.canvas, trimmed.box, () => resetToSelectTool());
    } else if (isBlurBrushMode) {
        const targetLayer = blurBrushTarget;
        if (!targetLayer) { canvas.remove(path); return; }
        const intensity = parseInt($('blur-brush-intensity').value, 10) || 5;
        const layerBox = getObjectSceneBox(targetLayer);
        const dirtyBox = intersectBoxes(layerBox, getObjectSceneBox(path, Math.ceil((path.strokeWidth || 0) * 0.25) + Math.ceil(intensity * 3 + 4)));
        isMaskProcessing = true; canvas.remove(path);
        if (!dirtyBox) { isMaskProcessing = false; canvas.isDrawingMode = true; return; }

        path.set({ stroke: 'black', opacity: 1, fill: 'transparent' });
        const { pixelW, pixelH } = computeRasterDimensions(targetLayer, layerBox);
        const tempC = renderObjectToBox(targetLayer, layerBox, pixelW, pixelH, { forceOpaque: true, forceSourceOver: true, disableCaching: true });
        const slice = tempC ? computeAlignedDirtySlice(layerBox, dirtyBox, pixelW, pixelH) : null;
        if (!tempC || !slice) { releaseCanvas(tempC); isMaskProcessing = false; canvas.isDrawingMode = true; return showToast('Memoria insuficiente para suavizar.', 'error'); }

        const blurC = document.createElement('canvas'); blurC.width = slice.dw; blurC.height = slice.dh;
        const blurCtx = blurC.getContext('2d');
        const maskC = blurCtx ? renderObjectToBox(path, slice.alignedBox, slice.dw, slice.dh, { disableCaching: true }) : null;
        if (!blurCtx || !maskC) { releaseCanvas(tempC); releaseCanvas(blurC); releaseCanvas(maskC); isMaskProcessing = false; canvas.isDrawingMode = true; return showToast('Memoria insuficiente.', 'error'); }

        blurCtx.filter = `blur(${(intensity * slice.sx).toFixed(2)}px)`;
        blurCtx.drawImage(tempC, slice.dx, slice.dy, slice.dw, slice.dh, 0, 0, slice.dw, slice.dh);
        blurCtx.filter = 'none'; blurCtx.globalCompositeOperation = 'destination-in'; blurCtx.drawImage(maskC, 0, 0);
        releaseCanvas(maskC);

        const ctx = tempC.getContext('2d');
        ctx.globalCompositeOperation = 'source-over'; ctx.drawImage(blurC, slice.dx, slice.dy); releaseCanvas(blurC);
        replaceLayerWithRaster(targetLayer, tempC, layerBox, (finalImg) => { blurBrushTarget = finalImg; canvas.isDrawingMode = true; });
    }
});

// ==========================================
// 11. REGLAS, CUADRÍCULA, GUÍAS ARRASTRABLES E IMÁN INTELIGENTE
// ==========================================
const RULER_SIZE = 20;
const gridOverlayCanvas = $('grid-overlay'), guidesLayerEl = $('guides-layer'), guideDragBadge = $('guide-drag-badge');
const rulerTopCanvas = $('ruler-top'), rulerLeftCanvas = $('ruler-left'), rulerCornerBtn = $('ruler-corner');
const btnToggleRulers = $('btnToggleRulers'), btnToggleGrid = $('btnToggleGrid'), btnToggleGuides = $('btnToggleGuides');
const btnToggleSnap = $('btnToggleSnap'), btnToggleLockGuides = $('btnToggleLockGuides'), gridSizeSelect = $('grid-size-select');

let showRulers = isDesktopViewport(), showGrid = false, showGuides = true, snapEnabled = true, lockGuides = false, gridSize = 50;
let userGuides = [], nextGuideSeq = 0, rulerCursorClientX = null, rulerCursorClientY = null;
let activeSmartGuides = [], activeSpacingGuides = [], snapPeerCache = null;

function getWorkspaceTransformMetrics() {
    const cRect = container.getBoundingClientRect(), wRect = workspace.getBoundingClientRect();
    if (!cRect.width || !cRect.height || !wRect.width || !canvas.width) return null;
    return { cRect, wRect, scale: wRect.width / canvas.width, originX: wRect.left - cRect.left, originY: wRect.top - cRect.top };
}

function syncGuidesInteractivity() {
    if (!guidesLayerEl) return;
    const block = lockGuides || isPanMode || isSpacePanning || isCropMode || isBrushMode ||
        isBucketMode || isEraserMode || isCloneMode || isBlurBrushMode || isLassoMode || isWandMode || isEyedropperMode;
    guidesLayerEl.classList.toggle('guides-passthrough', block);
}

function syncViewMenuUI() {
    container.classList.toggle('has-rulers', showRulers);
    container.classList.toggle('has-grid', showGrid);
    container.classList.toggle('has-guides', showGuides);
    btnToggleRulers.classList.toggle('is-on', showRulers);
    btnToggleGrid.classList.toggle('is-on', showGrid);
    btnToggleGuides.classList.toggle('is-on', showGuides);
    btnToggleSnap.classList.toggle('is-on', snapEnabled);
    btnToggleLockGuides.classList.toggle('is-on', lockGuides);
    syncGuidesInteractivity();
}

function chooseRulerStep(scale) {
    for (const s of [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000]) if (s * scale >= 68) return s;
    return 5000;
}

function resizeOverlayCanvasHiDPI(el, cssW, cssH) {
    if (!el || cssW <= 0 || cssH <= 0) return null;
    const dpr = Math.min(window.devicePixelRatio || 1, 2), tw = Math.round(cssW * dpr), th = Math.round(cssH * dpr);
    if (el.width !== tw || el.height !== th) { el.width = tw; el.height = th; }
    const ctx = el.getContext('2d');
    if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return ctx;
}

function drawRulers(m) {
    if (!showRulers || !m) return;
    const { cRect, scale, originX, originY } = m;
    const major = chooseRulerStep(scale), minor = major / (major % 5 === 0 ? 5 : 4);

    const topW = Math.max(1, cRect.width - RULER_SIZE), topCtx = resizeOverlayCanvasHiDPI(rulerTopCanvas, topW, RULER_SIZE);
    if (topCtx) {
        topCtx.fillStyle = '#252525'; topCtx.fillRect(0, 0, topW, RULER_SIZE);
        topCtx.fillStyle = '#303030'; topCtx.fillRect(originX - RULER_SIZE, 0, canvas.width * scale, RULER_SIZE);
        topCtx.strokeStyle = '#6e6e6e'; topCtx.fillStyle = '#a8a8a8';
        topCtx.font = '9px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'; topCtx.textBaseline = 'top'; topCtx.lineWidth = 1;
        const minC = Math.floor((RULER_SIZE - originX) / scale / minor) * minor, maxC = Math.ceil((cRect.width - originX) / scale / minor) * minor;
        for (let v = minC; v <= maxC; v += minor) {
            const rv = Math.round(v * 1000) / 1000, x = Math.round(originX + rv * scale - RULER_SIZE) + 0.5;
            if (x < -1 || x > topW + 1) continue;
            const isMaj = Math.abs(rv % major) < 0.001 || Math.abs(Math.abs(rv % major) - major) < 0.001;
            const isHalf = !isMaj && Math.abs((rv * 2) % major) < 0.001;
            topCtx.beginPath(); topCtx.moveTo(x, RULER_SIZE); topCtx.lineTo(x, RULER_SIZE - (isMaj ? 18 : (isHalf ? 9 : 5))); topCtx.stroke();
            if (isMaj) topCtx.fillText(String(Math.round(rv)), x + 3, 2);
        }
        if (rulerCursorClientX !== null) {
            const cx = Math.round(rulerCursorClientX - cRect.left - RULER_SIZE) + 0.5;
            if (cx >= 0 && cx <= topW) { topCtx.strokeStyle = '#2680eb'; topCtx.beginPath(); topCtx.moveTo(cx, 0); topCtx.lineTo(cx, RULER_SIZE); topCtx.stroke(); }
        }
    }

    const leftH = Math.max(1, cRect.height - RULER_SIZE), leftCtx = resizeOverlayCanvasHiDPI(rulerLeftCanvas, RULER_SIZE, leftH);
    if (leftCtx) {
        leftCtx.fillStyle = '#252525'; leftCtx.fillRect(0, 0, RULER_SIZE, leftH);
        leftCtx.fillStyle = '#303030'; leftCtx.fillRect(0, originY - RULER_SIZE, RULER_SIZE, canvas.height * scale);
        leftCtx.strokeStyle = '#6e6e6e'; leftCtx.fillStyle = '#a8a8a8';
        leftCtx.font = '9px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'; leftCtx.textBaseline = 'top'; leftCtx.lineWidth = 1;
        const minC = Math.floor((RULER_SIZE - originY) / scale / minor) * minor, maxC = Math.ceil((cRect.height - originY) / scale / minor) * minor;
        for (let v = minC; v <= maxC; v += minor) {
            const rv = Math.round(v * 1000) / 1000, y = Math.round(originY + rv * scale - RULER_SIZE) + 0.5;
            if (y < -1 || y > leftH + 1) continue;
            const isMaj = Math.abs(rv % major) < 0.001 || Math.abs(Math.abs(rv % major) - major) < 0.001;
            const isHalf = !isMaj && Math.abs((rv * 2) % major) < 0.001;
            leftCtx.beginPath(); leftCtx.moveTo(RULER_SIZE, y); leftCtx.lineTo(RULER_SIZE - (isMaj ? 18 : (isHalf ? 9 : 5)), y); leftCtx.stroke();
            if (isMaj) { leftCtx.save(); leftCtx.translate(2, y + 3); leftCtx.rotate(-Math.PI / 2); leftCtx.textAlign = 'right'; leftCtx.fillText(String(Math.round(rv)), 0, 0); leftCtx.restore(); }
        }
        if (rulerCursorClientY !== null) {
            const cy = Math.round(rulerCursorClientY - cRect.top - RULER_SIZE) + 0.5;
            if (cy >= 0 && cy <= leftH) { leftCtx.strokeStyle = '#2680eb'; leftCtx.beginPath(); leftCtx.moveTo(0, cy); leftCtx.lineTo(RULER_SIZE, cy); leftCtx.stroke(); }
        }
    }
}

function drawGridOverlay(m) {
    if (!showGrid || !m) return;
    const { cRect, wRect, scale, originX, originY } = m;
    const ctx = resizeOverlayCanvasHiDPI(gridOverlayCanvas, cRect.width, cRect.height);
    if (!ctx) return;
    ctx.clearRect(0, 0, cRect.width, cRect.height);
    const cl = Math.max(0, originX), ct = Math.max(0, originY), cr = Math.min(cRect.width, originX + wRect.width), cb = Math.min(cRect.height, originY + wRect.height);
    if (cr <= cl || cb <= ct) return;

    let step = gridSize;
    while (step * scale < 10) step *= 2;
    const minor = step / (step % 5 === 0 ? 5 : 4);
    ctx.save(); ctx.beginPath(); ctx.rect(cl, ct, cr - cl, cb - ct); ctx.clip(); ctx.lineWidth = 1;

    if (minor * scale >= 9) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)'; ctx.beginPath();
        for (let x = minor; x < canvas.width; x += minor) { if (Math.abs(x % step) < 0.001) continue; const sx = Math.round(originX + x * scale) + 0.5; if (sx >= cl && sx <= cr) { ctx.moveTo(sx, ct); ctx.lineTo(sx, cb); } }
        for (let y = minor; y < canvas.height; y += minor) { if (Math.abs(y % step) < 0.001) continue; const sy = Math.round(originY + y * scale) + 0.5; if (sy >= ct && sy <= cb) { ctx.moveTo(cl, sy); ctx.lineTo(cr, sy); } }
        ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(0, 191, 255, 0.24)'; ctx.beginPath();
    for (let x = step; x < canvas.width; x += step) { const sx = Math.round(originX + x * scale) + 0.5; if (sx >= cl && sx <= cr) { ctx.moveTo(sx, ct); ctx.lineTo(sx, cb); } }
    for (let y = step; y < canvas.height; y += step) { const sy = Math.round(originY + y * scale) + 0.5; if (sy >= ct && sy <= cb) { ctx.moveTo(cl, sy); ctx.lineTo(cr, sy); } }
    ctx.stroke(); ctx.restore();
}

function positionSingleGuide(guide, m) {
    if (!guide.el || !m) return;
    if (guide.axis === 'h') { guide.el.style.top = `${Math.round(m.originY + guide.pos * m.scale)}px`; guide.el.style.left = ''; }
    else { guide.el.style.left = `${Math.round(m.originX + guide.pos * m.scale)}px`; guide.el.style.top = ''; }
}

function renderWorkspaceOverlays() {
    const m = getWorkspaceTransformMetrics();
    if (!m) return;
    drawRulers(m); drawGridOverlay(m);
    for (const g of userGuides) positionSingleGuide(g, m);
}
const resizeWorkspaceOverlays = renderWorkspaceOverlays;
function updateRulerCursor(cx, cy) { rulerCursorClientX = cx; rulerCursorClientY = cy; if (showRulers) drawRulers(getWorkspaceTransformMetrics()); }
function clearRulerCursor() { rulerCursorClientX = null; rulerCursorClientY = null; if (showRulers) drawRulers(getWorkspaceTransformMetrics()); }
function removeGuide(g) { const i = userGuides.indexOf(g); if (i > -1) userGuides.splice(i, 1); if (g.el && g.el.parentNode) g.el.parentNode.removeChild(g.el); }

function startDraggingGuide(guide, pe, captureTarget, isNew = false) {
    try { captureTarget.setPointerCapture(pe.pointerId); } catch {}
    guide.el.classList.add('is-dragging');
    let willDelete = false;

    const updateFromClient = (cx, cy, shiftKey) => {
        const m = getWorkspaceTransformMetrics(); if (!m) return;
        const lx = cx - m.cRect.left, ly = cy - m.cRect.top, delLim = showRulers ? RULER_SIZE : 4;
        willDelete = guide.axis === 'h' ? (ly <= delLim || ly >= m.cRect.height - 2) : (lx <= delLim || lx >= m.cRect.width - 2);
        let raw = guide.axis === 'h' ? (ly - m.originY) / m.scale : (lx - m.originX) / m.scale;
        guide.pos = (shiftKey && showGrid) ? Math.round(raw / gridSize) * gridSize : Math.round(raw);
        guide.el.classList.toggle('will-delete', willDelete);
        positionSingleGuide(guide, m);

        guideDragBadge.textContent = willDelete ? (isNew ? 'Soltar para cancelar' : 'Soltar para eliminar') : `${guide.axis === 'h' ? 'Y' : 'X'}: ${guide.pos} px`;
        guideDragBadge.classList.toggle('will-delete', willDelete);
        guideDragBadge.style.display = 'block';
        guideDragBadge.style.transform = `translate3d(${Math.round(Math.min(m.cRect.width - 110, Math.max(26, lx + 14)))}px, ${Math.round(Math.min(m.cRect.height - 28, Math.max(26, ly + 14)))}px, 0)`;
        updateRulerCursor(cx, cy);
    };

    updateFromClient(pe.clientX, pe.clientY, pe.shiftKey);
    const onMove = ev => { ev.preventDefault(); updateFromClient(ev.clientX, ev.clientY, ev.shiftKey); };
    const onEnd = () => {
        captureTarget.removeEventListener('pointermove', onMove);
        captureTarget.removeEventListener('pointerup', onEnd);
        captureTarget.removeEventListener('pointercancel', onEnd);
        guide.el.classList.remove('is-dragging', 'will-delete');
        guideDragBadge.style.display = 'none';
        if (willDelete) { removeGuide(guide); if (!isNew) showToast('Guía eliminada.', 'info', 1400); }
        scheduleAutosave();
    };
    captureTarget.addEventListener('pointermove', onMove);
    captureTarget.addEventListener('pointerup', onEnd);
    captureTarget.addEventListener('pointercancel', onEnd);
}

function createGuide(axis, pos) {
    const el = document.createElement('div');
    el.className = `user-guide axis-${axis}`;
    el.title = 'Arrastra para mover · Clic derecho o arrastra a la regla para eliminar';
    const guide = { id: `g${++nextGuideSeq}`, axis, pos: Math.round(pos), el };
    el.addEventListener('pointerdown', e => { if (lockGuides || e.button === 2) return; e.preventDefault(); e.stopPropagation(); startDraggingGuide(guide, e, el, false); });
    el.addEventListener('contextmenu', e => { e.preventDefault(); e.stopPropagation(); if (lockGuides) return showToast('Las guías están bloqueadas.', 'error'); removeGuide(guide); showToast('Guía eliminada.', 'info', 1400); scheduleAutosave(); });
    guidesLayerEl.appendChild(el); userGuides.push(guide);
    positionSingleGuide(guide, getWorkspaceTransformMetrics());
    return guide;
}

function clearAllGuides(silent = false) { userGuides.slice().forEach(removeGuide); if (!silent) { showToast('Todas las guías eliminadas.', 'info', 1600); scheduleAutosave(); } }
function restoreSavedGuides(list) { clearAllGuides(true); if (Array.isArray(list)) list.forEach(i => { if ((i.axis === 'h' || i.axis === 'v') && Number.isFinite(i.pos)) createGuide(i.axis, i.pos); }); renderWorkspaceOverlays(); }

rulerTopCanvas.addEventListener('pointerdown', e => { if (e.button === 2) return; e.preventDefault(); e.stopPropagation(); if (!showGuides) { showGuides = true; syncViewMenuUI(); } startDraggingGuide(createGuide('h', 0), e, rulerTopCanvas, true); });
rulerLeftCanvas.addEventListener('pointerdown', e => { if (e.button === 2) return; e.preventDefault(); e.stopPropagation(); if (!showGuides) { showGuides = true; syncViewMenuUI(); } startDraggingGuide(createGuide('v', 0), e, rulerLeftCanvas, true); });

function toggleRulers() { showRulers = !showRulers; syncViewMenuUI(); renderWorkspaceOverlays(); showToast(showRulers ? 'Reglas activadas.' : 'Reglas ocultas.', 'info', 1400); }
function toggleGrid() { showGrid = !showGrid; syncViewMenuUI(); renderWorkspaceOverlays(); showToast(showGrid ? `Cuadrícula visible (${gridSize} px).` : 'Cuadrícula oculta.', 'info', 1400); }
function toggleGuides() { showGuides = !showGuides; syncViewMenuUI(); renderWorkspaceOverlays(); showToast(showGuides ? 'Guías visibles.' : 'Guías ocultas.', 'info', 1400); }

rulerCornerBtn.addEventListener('click', toggleGuides);
btnToggleRulers.addEventListener('click', () => { closeAllDropdowns(); toggleRulers(); });
btnToggleGrid.addEventListener('click', () => { closeAllDropdowns(); toggleGrid(); });
btnToggleGuides.addEventListener('click', () => { closeAllDropdowns(); toggleGuides(); });
btnToggleSnap.addEventListener('click', () => { closeAllDropdowns(); snapEnabled = !snapEnabled; syncViewMenuUI(); showToast(snapEnabled ? 'Ajuste magnético activado.' : 'Ajuste magnético desactivado.', 'info', 1400); });
btnToggleLockGuides.addEventListener('click', () => { closeAllDropdowns(); lockGuides = !lockGuides; syncViewMenuUI(); showToast(lockGuides ? 'Guías bloqueadas.' : 'Guías desbloqueadas.', 'info', 1400); });
gridSizeSelect.addEventListener('click', e => e.stopPropagation());
gridSizeSelect.addEventListener('change', () => { gridSize = parseInt(gridSizeSelect.value, 10) || 50; showGrid = true; syncViewMenuUI(); renderWorkspaceOverlays(); });
$('btnAddGuideH').addEventListener('click', () => { closeAllDropdowns(); if (!showGuides) { showGuides = true; syncViewMenuUI(); } createGuide('h', Math.round(canvas.height / 2)); scheduleAutosave(); });
$('btnAddGuideV').addEventListener('click', () => { closeAllDropdowns(); if (!showGuides) { showGuides = true; syncViewMenuUI(); } createGuide('v', Math.round(canvas.width / 2)); scheduleAutosave(); });
$('btnClearGuides').addEventListener('click', () => { closeAllDropdowns(); clearAllGuides(false); });

// --- IMÁN INTELIGENTE ENTRE CAPAS Y ESPACIADO EQUIDISTANTE ---
function clearSnappedGuideHighlights() {
    for (const g of userGuides) if (g.el) g.el.classList.remove('is-snapped');
}

function clearSmartGuides() {
    activeSmartGuides = [];
    activeSpacingGuides = [];
    snapPeerCache = null;
    clearSnappedGuideHighlights();
}

function getObjectAlignedBox(obj) {
    obj.setCoords();
    const br = obj.getBoundingRect(true, true);
    return {
        left: br.left,
        right: br.left + br.width,
        centerX: br.left + br.width / 2,
        top: br.top,
        bottom: br.top + br.height,
        centerY: br.top + br.height / 2
    };
}

function getSnapPeerBoxes(movingObj) {
    if (snapPeerCache && snapPeerCache.target === movingObj) return snapPeerCache.boxes;
    const boxes = [];
    for (const o of canvas.getObjects()) {
        if (!o || !o.visible || o === movingObj || o.name === 'CropOverlay') continue;
        if (typeof movingObj.contains === 'function' && movingObj.contains(o)) continue;
        const box = getObjectAlignedBox(o);
        if ((box.right - box.left) <= 0 || (box.bottom - box.top) <= 0) continue;
        boxes.push(box);
    }
    snapPeerCache = { target: movingObj, boxes };
    return boxes;
}

function pushMergedSmartGuide(list, guide) {
    const pos = Math.round(guide.pos * 2) / 2;
    const existing = list.find(g => g.axis === guide.axis && g.kind === guide.kind && Math.abs(g.pos - pos) <= 0.6);
    if (existing) {
        existing.start = Math.min(existing.start, guide.start);
        existing.end = Math.max(existing.end, guide.end);
    } else {
        list.push({ ...guide, pos });
    }
}

function getAxisBounds(box, axis) {
    return axis === 'h'
        ? { start: box.left, end: box.right, center: box.centerX, size: box.right - box.left, cStart: box.top, cEnd: box.bottom }
        : { start: box.top, end: box.bottom, center: box.centerY, size: box.bottom - box.top, cStart: box.left, cEnd: box.right };
}

function getCrossOverlap(a, b, axis) {
    const ab = getAxisBounds(a, axis), bb = getAxisBounds(b, axis);
    const lo = Math.max(ab.cStart, bb.cStart), hi = Math.min(ab.cEnd, bb.cEnd);
    return hi > lo ? { lo, hi, mid: (lo + hi) / 2 } : null;
}

function findNearestPeerInDir(refBox, peers, dir, axis, allowOverlap = 0) {
    const ref = getAxisBounds(refBox, axis);
    let best = null, bestDist = Infinity;
    for (const p of peers) {
        if (p === refBox || !getCrossOverlap(refBox, p, axis)) continue;
        const pb = getAxisBounds(p, axis);
        if (dir < 0) {
            if (pb.center < ref.center && pb.end <= ref.start + allowOverlap) {
                const d = ref.start - pb.end;
                if (d < bestDist) { bestDist = d; best = p; }
            }
        } else if (pb.center > ref.center && pb.start >= ref.end - allowOverlap) {
            const d = pb.start - ref.end;
            if (d < bestDist) { bestDist = d; best = p; }
        }
    }
    return best;
}

function findSpacingSnapCandidate(box, peers, thresh, axis) {
    if (peers.length < 2) return null;
    const mb = getAxisBounds(box, axis);
    const left1 = findNearestPeerInDir(box, peers, -1, axis, thresh);
    const right1 = findNearestPeerInDir(box, peers, 1, axis, thresh);
    let best = null;
    const consider = (targetStart) => {
        const delta = targetStart - mb.start, dist = Math.abs(delta);
        if (dist < thresh && (!best || dist < best.dist)) best = { dist, delta, priority: 0.25 };
    };

    if (left1 && right1) {
        const l1 = getAxisBounds(left1, axis), r1 = getAxisBounds(right1, axis);
        const space = r1.start - l1.end;
        if (space > mb.size + 1) consider(l1.end + (space - mb.size) / 2);
    }
    if (left1) {
        const left2 = findNearestPeerInDir(left1, peers, -1, axis, 0);
        if (left2) {
            const l1 = getAxisBounds(left1, axis), l2 = getAxisBounds(left2, axis);
            const gap = l1.start - l2.end;
            if (gap >= 1) consider(l1.end + gap);
        }
    }
    if (right1) {
        const right2 = findNearestPeerInDir(right1, peers, 1, axis, 0);
        if (right2) {
            const r1 = getAxisBounds(right1, axis), r2 = getAxisBounds(right2, axis);
            const gap = r2.start - r1.end;
            if (gap >= 1) consider(r1.start - gap - mb.size);
        }
    }
    return best;
}

function buildNeighborChain(startBox, peers, dir, axis) {
    const chain = [startBox], visited = new Set([startBox]);
    let curr = startBox;
    while (true) {
        const next = findNearestPeerInDir(curr, peers, dir, axis, 0.5);
        if (!next || visited.has(next)) break;
        const cb = getAxisBounds(curr, axis), nb = getAxisBounds(next, axis);
        if ((dir < 0 ? (cb.start - nb.end) : (nb.start - cb.end)) < 0.8) break;
        chain.push(next); visited.add(next); curr = next;
    }
    return chain;
}

function collectEquidistantGuides(box, peers, axis) {
    if (peers.length < 2) return [];
    const leftChain = buildNeighborChain(box, peers, -1, axis);
    const rightChain = buildNeighborChain(box, peers, 1, axis);
    const eps = 1.0, out = [];

    const getGap = (first, second) => getAxisBounds(second, axis).start - getAxisBounds(first, axis).end;
    const pushSeg = (first, second) => {
        const a = getAxisBounds(first, axis), b = getAxisBounds(second, axis);
        const ov = getCrossOverlap(first, second, axis);
        if (ov && b.start - a.end >= 0.8) {
            out.push({ axis, start: a.end, end: b.start, dist: b.start - a.end, cLo: ov.lo, cHi: ov.hi, crossPos: ov.mid });
        }
    };

    const gapL = leftChain.length > 1 ? getGap(leftChain[1], leftChain[0]) : null;
    const gapR = rightChain.length > 1 ? getGap(rightChain[0], rightChain[1]) : null;

    if (gapL !== null && gapR !== null && Math.abs(gapL - gapR) <= eps) {
        const refGap = (gapL + gapR) / 2;
        pushSeg(leftChain[1], leftChain[0]);
        pushSeg(rightChain[0], rightChain[1]);
        for (let k = 1; k + 1 < leftChain.length; k++) {
            if (Math.abs(getGap(leftChain[k + 1], leftChain[k]) - refGap) <= eps) pushSeg(leftChain[k + 1], leftChain[k]);
            else break;
        }
        for (let k = 1; k + 1 < rightChain.length; k++) {
            if (Math.abs(getGap(rightChain[k], rightChain[k + 1]) - refGap) <= eps) pushSeg(rightChain[k], rightChain[k + 1]);
            else break;
        }
    } else {
        if (gapL !== null && leftChain.length > 2 && Math.abs(getGap(leftChain[2], leftChain[1]) - gapL) <= eps) {
            pushSeg(leftChain[1], leftChain[0]);
            pushSeg(leftChain[2], leftChain[1]);
            for (let k = 2; k + 1 < leftChain.length; k++) {
                if (Math.abs(getGap(leftChain[k + 1], leftChain[k]) - gapL) <= eps) pushSeg(leftChain[k + 1], leftChain[k]);
                else break;
            }
        }
        if (gapR !== null && rightChain.length > 2 && Math.abs(getGap(rightChain[1], rightChain[2]) - gapR) <= eps) {
            pushSeg(rightChain[0], rightChain[1]);
            pushSeg(rightChain[1], rightChain[2]);
            for (let k = 2; k + 1 < rightChain.length; k++) {
                if (Math.abs(getGap(rightChain[k], rightChain[k + 1]) - gapR) <= eps) pushSeg(rightChain[k], rightChain[k + 1]);
                else break;
            }
        }
    }
    return out;
}

function drawRoundedRectPath(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
}

function drawSpacingGuides(ctx, guides) {
    if (!guides.length) return;
    const zoom = Math.max(currentZoom, 0.2), px = 1 / zoom, tick = 5 * px;
    ctx.save();
    for (const g of guides) {
        ctx.fillStyle = 'rgba(255, 46, 178, 0.08)';
        if (g.axis === 'h') ctx.fillRect(g.start, g.cLo, g.end - g.start, g.cHi - g.cLo);
        else ctx.fillRect(g.cLo, g.start, g.cHi - g.cLo, g.end - g.start);

        ctx.strokeStyle = '#ff2eb2'; ctx.lineWidth = 1.2 * px; ctx.setLineDash([]);
        ctx.beginPath();
        if (g.axis === 'h') {
            ctx.moveTo(g.start, g.crossPos); ctx.lineTo(g.end, g.crossPos);
            ctx.moveTo(g.start, g.crossPos - tick); ctx.lineTo(g.start, g.crossPos + tick);
            ctx.moveTo(g.end, g.crossPos - tick); ctx.lineTo(g.end, g.crossPos + tick);
        } else {
            ctx.moveTo(g.crossPos, g.start); ctx.lineTo(g.crossPos, g.end);
            ctx.moveTo(g.crossPos - tick, g.start); ctx.lineTo(g.crossPos + tick, g.start);
            ctx.moveTo(g.crossPos - tick, g.end); ctx.lineTo(g.crossPos + tick, g.end);
        }
        ctx.stroke();

        const label = `${Math.round(g.dist)} px`;
        const midMain = (g.start + g.end) / 2;
        const midX = g.axis === 'h' ? midMain : g.crossPos;
        const midY = g.axis === 'h' ? g.crossPos : midMain;
        const gapScreenPx = (g.end - g.start) * zoom;

        ctx.save();
        ctx.translate(midX, midY);
        ctx.scale(px, px);
        ctx.font = '600 10px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
        const pillW = Math.ceil(ctx.measureText(label).width) + 10, pillH = 16;

        let ox = 0, oy = 0;
        if (g.axis === 'h' && gapScreenPx < pillW + 8) oy = -14;
        else if (g.axis === 'v' && gapScreenPx < pillH + 8) ox = pillW / 2 + 8;

        drawRoundedRectPath(ctx, ox - pillW / 2, oy - pillH / 2, pillW, pillH, 4);
        ctx.fillStyle = '#d91b8f'; ctx.fill();
        ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(label, ox, oy + 0.5);
        ctx.restore();
    }
    ctx.restore();
}

canvas.on('object:moving', (opt) => {
    const obj = opt.target;
    activeSmartGuides = [];
    activeSpacingGuides = [];
    clearSnappedGuideHighlights();
    if (!snapEnabled || (opt.e && (opt.e.ctrlKey || opt.e.metaKey))) return;

    const thresh = Math.min(20, Math.max(4, 9 / Math.max(currentZoom, 0.25)));
    const box = getObjectAlignedBox(obj);
    const peerBoxes = getSnapPeerBoxes(obj);
    const xPts = [box.left, box.centerX, box.right], yPts = [box.top, box.centerY, box.bottom];
    const canvasXs = [0, canvas.width / 2, canvas.width], canvasYs = [0, canvas.height / 2, canvas.height];

    const xTargets = canvasXs.map(pos => ({ pos, priority: 0 }));
    const yTargets = canvasYs.map(pos => ({ pos, priority: 0 }));
    if (showGuides) for (const g of userGuides) (g.axis === 'v' ? xTargets : yTargets).push({ pos: g.pos, priority: 0 });
    for (const p of peerBoxes) {
        xTargets.push({ pos: p.left, priority: 0 }, { pos: p.centerX, priority: 0 }, { pos: p.right, priority: 0 });
        yTargets.push({ pos: p.top, priority: 0 }, { pos: p.centerY, priority: 0 }, { pos: p.bottom, priority: 0 });
    }
    if (showGrid) {
        [box.left, box.right].forEach(v => xTargets.push({ pos: Math.round(v / gridSize) * gridSize, priority: 1 }));
        [box.top, box.bottom].forEach(v => yTargets.push({ pos: Math.round(v / gridSize) * gridSize, priority: 1 }));
    }

    const pickBetter = (a, b) => (!a ? b : (!b ? a : (b.dist < a.dist - 0.75 ? b : (Math.abs(b.dist - a.dist) <= 0.75 && b.priority < a.priority ? b : a))));
    const pickBest = (points, targets, spacingCand) => {
        let best = spacingCand || null;
        for (const pt of points) for (const t of targets) {
            const dist = Math.abs(pt - t.pos);
            if (dist < thresh) best = pickBetter(best, { dist, delta: t.pos - pt, priority: t.priority });
        }
        return best;
    };

    const bestX = pickBest(xPts, xTargets, findSpacingSnapCandidate(box, peerBoxes, thresh, 'h'));
    const bestY = pickBest(yPts, yTargets, findSpacingSnapCandidate(box, peerBoxes, thresh, 'v'));

    if (bestX) { obj.set({ left: obj.left + bestX.delta }); box.left += bestX.delta; box.centerX += bestX.delta; box.right += bestX.delta; }
    if (bestY) { obj.set({ top: obj.top + bestY.delta }); box.top += bestY.delta; box.centerY += bestY.delta; box.bottom += bestY.delta; }
    if (bestX || bestY) { obj.setCoords(); syncPropertiesPanel(); }

    const eps = 0.6;
    const snappedXs = [box.left, box.centerX, box.right], snappedYs = [box.top, box.centerY, box.bottom];

    for (const cx of canvasXs) if (snappedXs.some(v => Math.abs(v - cx) <= eps)) pushMergedSmartGuide(activeSmartGuides, { axis: 'v', pos: cx, start: 0, end: canvas.height, kind: 'canvas' });
    for (const cy of canvasYs) if (snappedYs.some(v => Math.abs(v - cy) <= eps)) pushMergedSmartGuide(activeSmartGuides, { axis: 'h', pos: cy, start: 0, end: canvas.width, kind: 'canvas' });
    if (showGuides) for (const g of userGuides) if (g.el && (g.axis === 'v' ? snappedXs : snappedYs).some(v => Math.abs(v - g.pos) <= eps)) g.el.classList.add('is-snapped');

    for (const p of peerBoxes) {
        for (const px of [p.left, p.centerX, p.right]) {
            if (snappedXs.some(v => Math.abs(v - px) <= eps)) {
                pushMergedSmartGuide(activeSmartGuides, { axis: 'v', pos: px, start: Math.min(box.top, p.top), end: Math.max(box.bottom, p.bottom), kind: 'object' });
            }
        }
        for (const py of [p.top, p.centerY, p.bottom]) {
            if (snappedYs.some(v => Math.abs(v - py) <= eps)) {
                pushMergedSmartGuide(activeSmartGuides, { axis: 'h', pos: py, start: Math.min(box.left, p.left), end: Math.max(box.right, p.right), kind: 'object' });
            }
        }
    }

    activeSpacingGuides = [
        ...collectEquidistantGuides(box, peerBoxes, 'h'),
        ...collectEquidistantGuides(box, peerBoxes, 'v')
    ];
});

canvas.on('object:modified', () => { clearSmartGuides(); canvas.requestRenderAll(); });
canvas.on('selection:cleared', clearSmartGuides);

canvas.on('after:render', (opt) => {
    const ctx = opt.ctx;
    if (!ctx) return;

    if (activeSmartGuides.length > 0) {
        const px = 1 / Math.max(currentZoom, 0.2), tick = 3.5 * px;
        ctx.save(); ctx.strokeStyle = '#ff2eb2'; ctx.lineWidth = px;
        const ordered = [...activeSmartGuides.filter(g => g.kind === 'canvas'), ...activeSmartGuides.filter(g => g.kind === 'object')];
        for (const g of ordered) {
            ctx.beginPath();
            ctx.setLineDash(g.kind === 'canvas' ? [4 * px, 4 * px] : []);
            if (g.axis === 'v') {
                ctx.moveTo(g.pos, g.start); ctx.lineTo(g.pos, g.end);
                if (g.kind === 'object') { ctx.moveTo(g.pos - tick, g.start); ctx.lineTo(g.pos + tick, g.start); ctx.moveTo(g.pos - tick, g.end); ctx.lineTo(g.pos + tick, g.end); }
            } else {
                ctx.moveTo(g.start, g.pos); ctx.lineTo(g.end, g.pos);
                if (g.kind === 'object') { ctx.moveTo(g.start, g.pos - tick); ctx.lineTo(g.start, g.pos + tick); ctx.moveTo(g.end, g.pos - tick); ctx.lineTo(g.end, g.pos + tick); }
            }
            ctx.stroke();
        }
        ctx.restore();
    }

    if (activeSpacingGuides.length > 0) drawSpacingGuides(ctx, activeSpacingGuides);

    ctx.save();
    const vpt = canvas.viewportTransform;
    if (showBrushPreview || showEraserPreview || showClonePreview || showBlurPreview) {
        const cx = (canvas.width / 2 - vpt[4]) / vpt[0], cy = (canvas.height / 2 - vpt[5]) / vpt[3];
        const rId = showBrushPreview ? 'brush-size' : (showEraserPreview ? 'eraser-size' : (showBlurPreview ? 'blur-brush-size' : 'clone-size'));
        const col = showBrushPreview ? brushColorInput.value : (showEraserPreview ? '#e34850' : '#2680eb');
        const radius = parseInt($(rId).value, 10) / 2;
        ctx.beginPath(); ctx.arc(cx, cy, radius, 0, Math.PI * 2); ctx.strokeStyle = col; ctx.lineWidth = 2 / vpt[0]; ctx.setLineDash([3, 3]); ctx.stroke();
        if (!showBlurPreview) {
            const h = parseInt($(showBrushPreview ? 'brush-hardness' : (showEraserPreview ? 'eraser-hardness' : 'clone-hardness')).value, 10);
            if (h < 100 && radius * (h / 100) > 0) {
                ctx.beginPath(); ctx.arc(cx, cy, radius * (h / 100), 0, Math.PI * 2); ctx.lineWidth = 1 / vpt[0]; ctx.setLineDash([1, 4]); ctx.stroke();
            }
        }
    }
    if (isCloneMode && isCloningActive && isCloneDeltaSet) {
        const sx = currentMouseX - cloneDeltaX, sy = currentMouseY - cloneDeltaY, r = parseInt($('clone-size').value, 10) / 2;
        ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.strokeStyle = 'rgba(38, 128, 235, 0.85)'; ctx.lineWidth = 2 / vpt[0]; ctx.setLineDash([4, 4]); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(sx - 5 / vpt[0], sy); ctx.lineTo(sx + 5 / vpt[0], sy); ctx.moveTo(sx, sy - 5 / vpt[0]); ctx.lineTo(sx, sy + 5 / vpt[0]); ctx.setLineDash([]); ctx.stroke();
    }
    ctx.restore();
});

// ==========================================
// 12. AUTO-MEJORA, UPSCALE X2, INFO BAR Y CROP NUMÉRICO
// ==========================================
$('tool-enhance').addEventListener('click', () => {
    const obj = canvas.getActiveObject();
    if (!obj || obj.type !== 'image') return showToast('Selecciona primero una capa de imagen.', 'error');
    if (!guardUnlocked(obj)) return;
    const tc = obj.toCanvasElement({ multiplier: 100 / Math.max(obj.width, obj.height) });
    const d = tc.getContext('2d').getImageData(0, 0, tc.width, tc.height).data;
    releaseCanvas(tc);
    let totalL = 0, minL = 255, maxL = 0;
    for (let i = 0; i < d.length; i += 4) {
        const l = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
        totalL += l; if (l < minL) minL = l; if (l > maxL) maxL = l;
    }
    const avg = totalL / (d.length / 4), range = maxL - minL;
    const bAdj = avg < 100 ? ((100 - avg) / 255) * 0.35 : (avg > 160 ? ((160 - avg) / 255) * 0.2 : 0);
    const cAdj = 0.08 + (range < 180 ? ((180 - range) / 255) * 0.3 : 0);
    obj.filters = (obj.filters || []).filter(f => !['Brightness', 'Contrast', 'Saturation'].includes(f.type));
    if (bAdj !== 0) obj.filters.push(new fabric.Image.filters.Brightness({ brightness: bAdj }));
    obj.filters.push(new fabric.Image.filters.Contrast({ contrast: cAdj }), new fabric.Image.filters.Saturation({ saturation: 0.12 }));
    obj.applyFilters(); canvas.renderAll(); syncSlidersFromActiveObject(); updateLayersPanel(); saveHistory();
    showToast('Auto-mejora aplicada.', 'info');
});

$('tool-upscale').addEventListener('click', () => {
    const obj = canvas.getActiveObject();
    if (!obj || obj.type !== 'image') return showToast('Selecciona primero una capa de imagen.', 'error');
    if (!guardUnlocked(obj)) return;
    const orig = obj._element, tw = orig.width * 2, th = orig.height * 2;
    if (isIOS && (tw > MAX_IOS_CANVAS_DIM || th > MAX_IOS_CANVAS_DIM)) return showToast(`Supera el límite seguro en iOS (${MAX_IOS_CANVAS_DIM} px).`, 'error', 4000);
    const off = document.createElement('canvas'); off.width = tw; off.height = th;
    const ctx = off.getContext('2d');
    if (!ctx) { releaseCanvas(off); return showToast('Memoria gráfica insuficiente.', 'error'); }
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(orig, 0, 0, tw, th);

    const zIdx = canvas.getObjects().indexOf(obj), baseName = obj.name || 'Foto', prevFilters = obj.filters ? [...obj.filters] : [];
    isHistoryProcessing = true;
    canvasToFabricImage(off, {
        left: obj.left, top: obj.top, angle: obj.angle, originX: obj.originX, originY: obj.originY,
        opacity: obj.opacity, globalCompositeOperation: obj.globalCompositeOperation,
        name: baseName.includes('(x2 Res)') ? baseName : `${baseName} (x2 Res)`, scaleX: obj.scaleX / 2, scaleY: obj.scaleY / 2
    }, (newImg) => {
        if (prevFilters.length) { newImg.filters = prevFilters; newImg.applyFilters(); }
        canvas.remove(obj); disposeFabricObjectResources(obj);
        canvas.insertAt(newImg, Math.max(0, zIdx), false); canvas.setActiveObject(newImg);
        isHistoryProcessing = false; saveHistory(); updateLayersPanel(); updateInfoBar(); syncPropertiesPanel(); canvas.renderAll();
        showToast(`Resolución duplicada a ${tw} × ${th} px.`, 'info');
    }, () => { isHistoryProcessing = false; showToast('Memoria insuficiente para duplicar resolución.', 'error'); });
});

const infoCanvasSize = $('info-canvas-size'), infoLayerSize = $('info-layer-size'), mobileCanvasSize = $('mobile-canvas-size');
function updateInfoBar() {
    if (infoCanvasSize) infoCanvasSize.textContent = `${Math.round(canvas.width)} × ${Math.round(canvas.height)} px`;
    if (mobileCanvasSize) mobileCanvasSize.textContent = `${Math.round(canvas.width)}×${Math.round(canvas.height)}`;
    const a = canvas.getActiveObject();
    if (infoLayerSize) {
        if (a && a.name !== 'CropOverlay') {
            const br = a.type === 'activeSelection' ? a.getBoundingRect(true, true) : null;
            const w = br ? br.width : a.getScaledWidth();
            const h = br ? br.height : a.getScaledHeight();
            infoLayerSize.textContent = `${Math.round(w)} × ${Math.round(h)} px`;
        } else {
            infoLayerSize.textContent = '-';
        }
    }
}
['selection:created', 'selection:updated', 'selection:cleared', 'object:scaling', 'object:modified'].forEach(ev => canvas.on(ev, updateInfoBar));

function updateCropRectFromInputs() {
    if (!isCropMode) return;
    const w = parseInt($('crop-width').value, 10) || 0, h = parseInt($('crop-height').value, 10) || 0;
    if (w <= 0 || h <= 0) return;
    if (!cropRect) {
        cropRect = new fabric.Rect({ fill: 'rgba(38, 128, 235, 0.18)', stroke: '#2680eb', strokeWidth: 2, strokeDashArray: [5, 5], hasRotatingPoint: false, name: 'CropOverlay' });
        canvas.add(cropRect);
    }
    cropRect.set({ left: (canvas.width - w) / 2, top: (canvas.height - h) / 2, width: w, height: h });
    cropRect.setCoords(); canvas.setActiveObject(cropRect); canvas.renderAll();
}
$('crop-width').addEventListener('input', updateCropRectFromInputs);
$('crop-height').addEventListener('input', updateCropRectFromInputs);
canvas.on('object:scaling', opt => {
    if (isCropMode && opt.target && opt.target.name === 'CropOverlay') {
        $('crop-width').value = Math.round(opt.target.getScaledWidth()); $('crop-height').value = Math.round(opt.target.getScaledHeight());
    }
});

// ==========================================
// 13. FILTROS AVANZADOS, ANTES/DESPUÉS E IA LOCAL
// ==========================================
const MANAGED_FILTER_TYPES = ['Brightness', 'Contrast', 'Gamma', 'Saturation', 'Vibrance', 'HueRotation', 'Blur'];
const isSharpenFilter = (f) => f && f.type === 'Convolute' && Array.isArray(f.matrix) && f.matrix.length === 9 && f.matrix[1] < 0;

function updateFilterReadouts() {
    $('filter-brightness-val').textContent = Math.round(parseFloat($('filter-brightness').value) * 100);
    $('filter-contrast-val').textContent = Math.round(parseFloat($('filter-contrast').value) * 100);
    $('filter-gamma-val').textContent = parseFloat($('filter-gamma').value).toFixed(2);
    $('filter-saturation-val').textContent = Math.round(parseFloat($('filter-saturation').value) * 100);
    $('filter-vibrance-val').textContent = Math.round(parseFloat($('filter-vibrance').value) * 100);
    $('filter-hue-val').textContent = `${Math.round(parseFloat($('filter-hue').value) * 180)}°`;
    $('filter-sharpen-val').textContent = `${Math.round(parseFloat($('filter-sharpen').value) * 100)}%`;
    $('filter-blur-val').textContent = `${Math.round(parseFloat($('filter-blur').value) * 100)}%`;
    $('filter-opacity-val').textContent = `${Math.round(parseFloat($('filter-opacity').value) * 100)}%`;
}

function applyFiltersToActiveObject() {
    const obj = canvas.getActiveObject();
    if (!obj || obj.type !== 'image' || obj.locked) return;
    const b = parseFloat($('filter-brightness').value), c = parseFloat($('filter-contrast').value), g = parseFloat($('filter-gamma').value);
    const s = parseFloat($('filter-saturation').value), v = parseFloat($('filter-vibrance').value), h = parseFloat($('filter-hue').value);
    const sh = parseFloat($('filter-sharpen').value), bl = parseFloat($('filter-blur').value), op = parseFloat($('filter-opacity').value);
    updateFilterReadouts();

    obj.filters = (obj.filters || []).filter(f => !MANAGED_FILTER_TYPES.includes(f.type) && !isSharpenFilter(f));
    if (b !== 0) obj.filters.push(new fabric.Image.filters.Brightness({ brightness: b }));
    if (c !== 0) obj.filters.push(new fabric.Image.filters.Contrast({ contrast: c }));
    if (Math.abs(g - 1) > 0.005) obj.filters.push(new fabric.Image.filters.Gamma({ gamma: [g, g, g] }));
    if (s !== 0) obj.filters.push(new fabric.Image.filters.Saturation({ saturation: s }));
    if (v !== 0) obj.filters.push(new fabric.Image.filters.Vibrance({ vibrance: v }));
    if (h !== 0) obj.filters.push(new fabric.Image.filters.HueRotation({ rotation: h }));
    if (sh > 0) obj.filters.push(new fabric.Image.filters.Convolute({ matrix: [0, -sh, 0, -sh, 1 + 4 * sh, -sh, 0, -sh, 0] }));
    if (bl > 0) obj.filters.push(new fabric.Image.filters.Blur({ blur: bl }));
    obj.set('opacity', op); obj.applyFilters(); syncLayerHeaderControls(); canvas.renderAll();
}

const filterSliders = ['filter-brightness', 'filter-contrast', 'filter-gamma', 'filter-saturation', 'filter-vibrance', 'filter-hue', 'filter-sharpen', 'filter-blur', 'filter-opacity'];
filterSliders.forEach(id => { $(id).addEventListener('input', applyFiltersToActiveObject); $(id).addEventListener('change', () => { updateLayersPanel(); saveHistory(); }); });

function syncSlidersFromActiveObject() {
    const obj = canvas.getActiveObject();
    if (!obj || obj.type !== 'image') return;
    let b = 0, c = 0, g = 1, s = 0, v = 0, h = 0, sh = 0, bl = 0;
    (obj.filters || []).forEach(f => {
        if (f.type === 'Brightness') b = f.brightness; else if (f.type === 'Contrast') c = f.contrast;
        else if (f.type === 'Gamma' && Array.isArray(f.gamma)) g = f.gamma[0] ?? 1;
        else if (f.type === 'Saturation') s = f.saturation; else if (f.type === 'Vibrance') v = f.vibrance;
        else if (f.type === 'HueRotation') h = f.rotation; else if (isSharpenFilter(f)) sh = Math.abs(f.matrix[1]);
        else if (f.type === 'Blur') bl = f.blur;
    });
    $('filter-brightness').value = b; $('filter-contrast').value = c; $('filter-gamma').value = g;
    $('filter-saturation').value = s; $('filter-vibrance').value = v; $('filter-hue').value = h;
    $('filter-sharpen').value = sh; $('filter-blur').value = bl; $('filter-opacity').value = obj.opacity ?? 1;
    updateFilterReadouts();
}
canvas.on('selection:created', syncSlidersFromActiveObject);
canvas.on('selection:updated', syncSlidersFromActiveObject);

const btnFilterCompare = $('btn-filter-compare');
let compareBackup = null;
function endBeforeAfterPreview() {
    if (!compareBackup) return;
    const { obj, filters, opacity } = compareBackup; compareBackup = null;
    obj.filters = filters; obj.set('opacity', opacity); obj.applyFilters(); canvas.renderAll();
    btnFilterCompare.classList.remove('comparing'); btnFilterCompare.querySelector('span').textContent = 'Original';
}
btnFilterCompare.addEventListener('pointerdown', (e) => {
    const obj = canvas.getActiveObject();
    if (!obj || obj.type !== 'image' || compareBackup) return;
    e.preventDefault(); try { btnFilterCompare.setPointerCapture(e.pointerId); } catch {}
    compareBackup = { obj, filters: [...(obj.filters || [])], opacity: obj.opacity };
    obj.filters = []; obj.set('opacity', 1); obj.applyFilters(); canvas.renderAll();
    btnFilterCompare.classList.add('comparing'); btnFilterCompare.querySelector('span').textContent = 'Viendo original';
});
['pointerup', 'pointercancel', 'lostpointercapture'].forEach(ev => btnFilterCompare.addEventListener(ev, endBeforeAfterPreview));

$('btn-reset-filters').addEventListener('click', () => {
    const obj = canvas.getActiveObject();
    if (!obj || obj.type !== 'image' || !guardUnlocked(obj)) return;
    filterSliders.forEach(id => $(id).value = (id === 'filter-gamma' || id === 'filter-opacity') ? 1 : 0);
    updateFilterReadouts(); obj.filters = []; obj.set('opacity', 1); obj.applyFilters(); canvas.renderAll(); updateLayersPanel(); saveHistory();
});
$('tool-filters').addEventListener('click', () => {
    const obj = canvas.getActiveObject();
    if (!obj || obj.type !== 'image') return showToast('Selecciona primero una capa de imagen.', 'error');
    if (!guardUnlocked(obj)) return;
    closeAllTools(); setActiveUI('tool-filters'); showContextBar('tool-filters-bar'); syncSlidersFromActiveObject();
});

function applyQuickFilter(cls) {
    const obj = canvas.getActiveObject();
    if (!obj || obj.type !== 'image' || !guardUnlocked(obj)) return;
    obj.filters = obj.filters || [];
    const idx = obj.filters.findIndex(f => f instanceof cls);
    if (idx > -1) obj.filters.splice(idx, 1); else obj.filters.push(new cls());
    obj.applyFilters(); canvas.renderAll(); updateLayersPanel(); saveHistory();
}
$('btn-filter-gray').addEventListener('click', () => applyQuickFilter(fabric.Image.filters.Grayscale));
$('btn-filter-sepia').addEventListener('click', () => applyQuickFilter(fabric.Image.filters.Sepia));
$('btn-filter-invert').addEventListener('click', () => applyQuickFilter(fabric.Image.filters.Invert));

// IA Local: Eliminar Fondo (MODNet bajo demanda)
let aiSegmenter = null;
$('tool-ai').addEventListener('click', async () => {
    const obj = canvas.getActiveObject();
    if (!obj || obj.type !== 'image') return showToast('Selecciona primero una capa de imagen para quitar el fondo.', 'error');
    if (!guardUnlocked(obj)) return;
    const btnAi = $('tool-ai');
    let tempC = null, resizeMaskC = null;
    try {
        btnAi.classList.add('is-loading'); document.body.style.cursor = 'wait';
        showToast('Cargando motor de IA...', 'info', 0);
        if (!window.transformers) {
            const mod = await import('https://cdn.jsdelivr.net/npm/@xenova/transformers@2.16.0');
            mod.env.allowLocalModels = false; window.transformers = mod;
        }
        if (!aiSegmenter) {
            showToast('Descargando modelo MODNet (solo la primera vez)...', 'info', 0);
            aiSegmenter = await window.transformers.pipeline('image-segmentation', 'Xenova/modnet');
        }
        showToast('Recortando fondo...', 'info', 0);
        const orig = obj._element;
        tempC = document.createElement('canvas'); tempC.width = orig.width; tempC.height = orig.height;
        const ctx = tempC.getContext('2d'); ctx.drawImage(orig, 0, 0);
        const result = await aiSegmenter(tempC.toDataURL('image/png'));
        const maskCanvas = (Array.isArray(result) ? result[0].mask : (result.mask || result)).toCanvas();

        const imgData = ctx.getImageData(0, 0, tempC.width, tempC.height);
        resizeMaskC = document.createElement('canvas'); resizeMaskC.width = tempC.width; resizeMaskC.height = tempC.height;
        const mCtx = resizeMaskC.getContext('2d'); mCtx.drawImage(maskCanvas, 0, 0, tempC.width, tempC.height);
        const maskPx = mCtx.getImageData(0, 0, tempC.width, tempC.height).data;
        releaseCanvas(resizeMaskC); resizeMaskC = null;
        if (maskCanvas instanceof HTMLCanvasElement) releaseCanvas(maskCanvas);

        for (let i = 0; i < imgData.data.length; i += 4) imgData.data[i + 3] = maskPx[i];
        ctx.putImageData(imgData, 0, 0);

        const zIdx = canvas.getObjects().indexOf(obj), baseName = obj.name || 'Foto', prevFilters = obj.filters ? [...obj.filters] : [];
        const outCanvas = tempC; tempC = null; isHistoryProcessing = true;
        canvasToFabricImage(outCanvas, {
            left: obj.left, top: obj.top, scaleX: obj.scaleX, scaleY: obj.scaleY, angle: obj.angle,
            originX: obj.originX, originY: obj.originY, opacity: obj.opacity, globalCompositeOperation: obj.globalCompositeOperation,
            name: baseName.includes('(Sin Fondo)') ? baseName : `${baseName} (Sin Fondo)`
        }, (newImg) => {
            if (prevFilters.length) { newImg.filters = prevFilters; newImg.applyFilters(); }
            canvas.remove(obj); disposeFabricObjectResources(obj);
            canvas.insertAt(newImg, Math.max(0, zIdx), false); canvas.setActiveObject(newImg);
            isHistoryProcessing = false; saveHistory(); updateLayersPanel(); updateInfoBar(); syncPropertiesPanel(); canvas.renderAll();
            showToast('Fondo eliminado correctamente.', 'info');
        }, () => { isHistoryProcessing = false; showToast('Memoria insuficiente al cargar recorte IA.', 'error'); });
    } catch (err) {
        console.error('Error en IA:', err); hideToast(); showToast('Error al procesar con IA: ' + err.message, 'error', 4500);
    } finally {
        releaseCanvas(tempC); releaseCanvas(resizeMaskC);
        btnAi.classList.remove('is-loading'); document.body.style.cursor = 'default';
    }
});

// ==========================================
// 14. PANTALLA DE BIENVENIDA E INICIALIZACIÓN
// ==========================================
const welcomeRestoreWrap = $('welcome-restore-wrap'), welcomeRestoreMeta = $('welcome-restore-meta');
let cachedAutosaveRecord = null;

$('welcome-import').addEventListener('click', () => { welcomeOverlay.style.display = 'none'; isBootstrapped = true; $('fileInput').click(); });
$('welcome-empty').addEventListener('click', openNewDocModal);
$('welcome-open-project').addEventListener('click', () => $('projectFileInput').click());
$('welcome-restore').addEventListener('click', () => { if (cachedAutosaveRecord) loadProjectPayload(cachedAutosaveRecord, 'Sesión autoguardada restaurada.'); });
$('welcome-discard-autosave').addEventListener('click', async () => {
    await clearAutosaveRecord(); cachedAutosaveRecord = null; welcomeRestoreWrap.classList.remove('visible'); showToast('Sesión autoguardada eliminada.', 'info');
});

(async function initApp() {
    saveHistory(false);
    updateLayersPanel();
    updateInfoBar();
    syncSelectQuickButtons();
    syncPropertiesPanel();
    updateFilterReadouts();
    updateBucketGradientUI();
    renderHistoryPanel();
    syncViewMenuUI();
    renderWorkspaceOverlays();

    const saved = await readAutosaveRecord();
    if (saved && saved.json) {
        cachedAutosaveRecord = saved;
        const layersTxt = saved.layerCount === 1 ? '1 capa' : `${saved.layerCount || 0} capas`;
        welcomeRestoreMeta.textContent = `${saved.projectName || 'Sin título'} · ${saved.width}×${saved.height} px · ${layersTxt} · ${formatRelativeTime(saved.updatedAt)}`;
        welcomeRestoreWrap.classList.add('visible');
    }
})();