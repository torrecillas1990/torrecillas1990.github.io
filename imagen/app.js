// ==========================================
// 1. CONFIGURACIÓN BASE Y UTILIDADES UI
// ==========================================
if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(e => console.error(e)));
}

const isTouchDevice = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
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

// Iconos SVG reutilizables para elementos dinámicos (capas)
const ICONS = {
    image: '<svg class="ico ico-sm" viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>',
    text: '<svg class="ico ico-sm" viewBox="0 0 24 24"><polyline points="4 7 4 4 20 4 20 7"/><line x1="9" y1="20" x2="15" y2="20"/><line x1="12" y1="4" x2="12" y2="20"/></svg>',
    shape: '<svg class="ico ico-sm" viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="2"/></svg>',
    path: '<svg class="ico ico-sm" viewBox="0 0 24 24"><path d="M12 19l7-7 3 3-7 7-3-3z"/><path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z"/></svg>',
    rename: '<svg class="ico ico-sm" viewBox="0 0 24 24"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>',
    merge: '<svg class="ico ico-sm" viewBox="0 0 24 24"><path d="M12 3v12"/><polyline points="7 10 12 15 17 10"/><line x1="4" y1="20" x2="20" y2="20"/></svg>',
    eye: '<svg class="ico ico-sm" viewBox="0 0 24 24"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>',
    eyeOff: '<svg class="ico ico-sm" viewBox="0 0 24 24"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/></svg>',
    up: '<svg class="ico ico-sm" viewBox="0 0 24 24"><polyline points="18 15 12 9 6 15"/></svg>',
    down: '<svg class="ico ico-sm" viewBox="0 0 24 24"><polyline points="6 9 12 15 18 9"/></svg>',
    trash: '<svg class="ico ico-sm" viewBox="0 0 24 24"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>'
};

const panelLayers = document.getElementById('panel-layers');
const mobileBackdrop = document.getElementById('mobile-sheet-backdrop');
const btnToggleLayers = document.getElementById('btnToggleLayers');
const btnUndo = document.getElementById('btnUndo');
const btnRedo = document.getElementById('btnRedo');
const contextBar = document.getElementById('context-bar');
const statusToast = document.getElementById('status-toast');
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

// Panel de capas adaptativo (Dock en escritorio / Bottom Sheet en móvil)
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

// Menú desplegable de Exportación
btnExportMenu.addEventListener('click', (e) => {
    e.stopPropagation();
    exportDropdown.classList.toggle('open');
});
document.addEventListener('click', () => exportDropdown.classList.remove('open'));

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
// 3. SISTEMA DE HISTORIAL (ATÓMICO Y ACOTADO)
// ==========================================
const MAX_HISTORY = 30;
let canvasHistory = [];
let historyStep = -1;
let isHistoryProcessing = false;
let isMaskProcessing = false;

function updateHistoryButtons() {
    btnUndo.disabled = historyStep <= 0;
    btnRedo.disabled = historyStep >= canvasHistory.length - 1;
}

function saveHistory() {
    if (isHistoryProcessing || isMaskProcessing) return;
    if (historyStep < canvasHistory.length - 1) {
        canvasHistory = canvasHistory.slice(0, historyStep + 1);
    }
    canvasHistory.push(JSON.stringify({
        width: canvas.width,
        height: canvas.height,
        json: canvas.toJSON(['name'])
    }));
    if (canvasHistory.length > MAX_HISTORY) {
        canvasHistory.shift();
    } else {
        historyStep++;
    }
    updateHistoryButtons();
}

function loadHistoryState(step) {
    isHistoryProcessing = true;
    const state = JSON.parse(canvasHistory[step]);
    canvas.setWidth(state.width);
    canvas.setHeight(state.height);
    canvas.loadFromJSON(state.json, function () {
        canvas.renderAll();
        updateLayersPanel();
        updateInfoBar();
        syncSelectQuickButtons();
        isHistoryProcessing = false;
        updateHistoryButtons();
    });
}

function undo() {
    if (historyStep > 0) {
        historyStep--;
        loadHistoryState(historyStep);
    }
}

function redo() {
    if (historyStep < canvasHistory.length - 1) {
        historyStep++;
        loadHistoryState(historyStep);
    }
}

saveHistory();

// ==========================================
// 4. SISTEMA DE CAPAS
// ==========================================
const layersList = document.getElementById('layers-list');
const btnDuplicateLayer = document.getElementById('btnDuplicateLayer');
const layersCountBadge = document.getElementById('layers-count-badge');

function getLayerTypeIcon(obj) {
    if (obj.type === 'image') return ICONS.image;
    if (obj.type === 'i-text' || obj.type === 'text') return ICONS.text;
    if (obj.type === 'path') return ICONS.path;
    return ICONS.shape;
}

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
    if (!activeObj || activeObj.name === 'CropOverlay' || activeObj.type === 'activeSelection') return;

    activeObj.clone((cloned) => {
        const baseName = activeObj.name || activeObj.type;
        cloned.set({
            left: activeObj.left + 20,
            top: activeObj.top + 20,
            name: baseName.includes('(copia)') ? baseName : `${baseName} (copia)`
        });

        const zIndex = canvas.getObjects().indexOf(activeObj);
        canvas.insertAt(cloned, zIndex + 1, false);
        canvas.setActiveObject(cloned);
        canvas.renderAll();
    }, ['name']);
}

btnDuplicateLayer.addEventListener('click', duplicateActiveLayer);

function updateLayersPanel() {
    layersList.innerHTML = '';
    const objects = canvas.getObjects().filter(o => o.name !== 'CropOverlay');
    const activeObject = canvas.getActiveObject();
    const canDuplicate = !!activeObject && activeObject.name !== 'CropOverlay' && activeObject.type !== 'activeSelection';

    btnDuplicateLayer.disabled = !canDuplicate;
    if (layersCountBadge) layersCountBadge.textContent = objects.length;

    if (objects.length === 0) {
        layersList.innerHTML = '<li class="layer-empty">Sin capas en el lienzo</li>';
        return;
    }

    for (let i = objects.length - 1; i >= 0; i--) {
        const obj = objects[i];
        const li = document.createElement('li');
        li.className = 'layer-item';
        if (obj === activeObject) li.classList.add('active');
        if (!obj.visible) li.classList.add('is-hidden');

        li.addEventListener('click', (e) => {
            if (!e.target.closest('button') && e.target.tagName !== 'INPUT') {
                canvas.setActiveObject(obj);
                canvas.renderAll();
                if (!isDesktopViewport()) setLayersPanelState(false);
            }
        });

        const typeIcon = document.createElement('span');
        typeIcon.className = 'layer-type-dot';
        typeIcon.innerHTML = getLayerTypeIcon(obj);

        const nameSpan = document.createElement('span');
        nameSpan.className = 'layer-name';
        nameSpan.title = 'Doble clic para renombrar';
        nameSpan.textContent = obj.name || `${obj.type.charAt(0).toUpperCase() + obj.type.slice(1)} ${i + 1}`;
        nameSpan.addEventListener('dblclick', (e) => {
            e.stopPropagation();
            startRenameLayer(obj, nameSpan);
        });

        const actionsDiv = document.createElement('div');
        actionsDiv.className = 'layer-actions';

        const btnRename = document.createElement('button');
        btnRename.innerHTML = ICONS.rename;
        btnRename.title = 'Renombrar capa';
        btnRename.onclick = (e) => {
            e.stopPropagation();
            startRenameLayer(obj, nameSpan);
        };

        if (i > 0) {
            const btnMerge = document.createElement('button');
            btnMerge.innerHTML = ICONS.merge;
            btnMerge.title = 'Fusionar con la capa inferior';
            btnMerge.onclick = (e) => { e.stopPropagation(); mergeLayerDown(obj); };
            actionsDiv.appendChild(btnMerge);
        }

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

        const btnUp = document.createElement('button');
        btnUp.innerHTML = ICONS.up;
        btnUp.title = 'Subir capa';
        btnUp.onclick = (e) => {
            e.stopPropagation();
            canvas.bringForward(obj);
            canvas.renderAll();
            updateLayersPanel();
            saveHistory();
        };

        const btnDown = document.createElement('button');
        btnDown.innerHTML = ICONS.down;
        btnDown.title = 'Bajar capa';
        btnDown.onclick = (e) => {
            e.stopPropagation();
            canvas.sendBackwards(obj);
            canvas.renderAll();
            updateLayersPanel();
            saveHistory();
        };

        const btnDelete = document.createElement('button');
        btnDelete.className = 'btn-del';
        btnDelete.innerHTML = ICONS.trash;
        btnDelete.title = 'Eliminar capa';
        btnDelete.onclick = (e) => {
            e.stopPropagation();
            canvas.remove(obj);
            canvas.discardActiveObject();
            canvas.renderAll();
        };

        actionsDiv.append(btnRename, btnVisibility, btnUp, btnDown, btnDelete);
        li.append(typeIcon, nameSpan, actionsDiv);
        layersList.appendChild(li);
    }
}

function mergeLayerDown(topObj) {
    const objects = canvas.getObjects();
    const topIdx = objects.indexOf(topObj);
    if (topIdx <= 0) return;

    const bottomObj = objects[topIdx - 1];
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

    const visibilityMap = new Map();
    canvas.getObjects().forEach(obj => {
        visibilityMap.set(obj, obj.visible);
        obj.visible = (obj === topObj || obj === bottomObj) && visibilityMap.get(obj);
    });

    const originalVpt = canvas.viewportTransform.slice();
    canvas.setViewportTransform([1, 0, 0, 1, 0, 0]);

    const dataUrl = canvas.toDataURL({
        format: 'png',
        left: minX,
        top: minY,
        width: finalWidth,
        height: finalHeight,
        multiplier: 2
    });

    canvas.setViewportTransform(originalVpt);
    canvas.getObjects().forEach(obj => obj.visible = visibilityMap.get(obj));

    isHistoryProcessing = true;
    fabric.Image.fromURL(dataUrl, function (mergedImg) {
        mergedImg.set({
            left: minX + (finalWidth / 2),
            top: minY + (finalHeight / 2),
            originX: 'center',
            originY: 'center',
            name: 'Capa Fusionada'
        });
        mergedImg.scale(0.5);

        canvas.remove(topObj);
        canvas.remove(bottomObj);
        canvas.insertAt(mergedImg, topIdx - 1, false);
        canvas.setActiveObject(mergedImg);

        isHistoryProcessing = false;
        saveHistory();
        updateLayersPanel();
        updateInfoBar();
        canvas.renderAll();
    });
}

// ==========================================
// 5. IMPORTAR, EXPORTAR Y EVENTOS GLOBALES
// ==========================================
function addImageToCanvas(file) {
    if (!file || !file.type.match('image.*')) return showToast('El archivo seleccionado no es una imagen válida.', 'error');
    const reader = new FileReader();
    reader.onload = function (event) {
        const imgObj = new Image();
        imgObj.src = event.target.result;
        imgObj.onload = function () {
            const fabricImg = new fabric.Image(imgObj);
            const scale = Math.min((canvas.width * 0.9) / fabricImg.width, (canvas.height * 0.9) / fabricImg.height, 1);
            fabricImg.scale(scale);
            fabricImg.set({
                left: canvas.width / 2,
                top: canvas.height / 2,
                originX: 'center',
                originY: 'center',
                name: file.name ? file.name.replace(/\.[^/.]+$/, '') : 'Foto'
            });
            canvas.add(fabricImg);
            canvas.setActiveObject(fabricImg);
            canvas.renderAll();
            fitCanvasToScreen();
        };
    };
    reader.readAsDataURL(file);
}

document.getElementById('btnUpload').addEventListener('click', () => document.getElementById('fileInput').click());
btnUndo.addEventListener('click', undo);
btnRedo.addEventListener('click', redo);
document.getElementById('fileInput').addEventListener('change', function (e) {
    if (e.target.files[0]) {
        addImageToCanvas(e.target.files[0]);
        this.value = '';
    }
});

function exportCanvas(format) {
    exportDropdown.classList.remove('open');
    const originalVpt = canvas.viewportTransform.slice();
    const originalBg = canvas.backgroundColor;

    canvas.discardActiveObject();
    canvas.setViewportTransform([1, 0, 0, 1, 0, 0]);

    const doDownload = () => {
        const link = document.createElement('a');
        link.download = `prophoto-${Date.now()}.${format === 'jpeg' ? 'jpg' : 'png'}`;
        link.href = canvas.toDataURL({ format, quality: 0.95, multiplier: 2 });
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);

        canvas.setBackgroundColor(originalBg, () => {
            canvas.setViewportTransform(originalVpt);
            canvas.renderAll();
        });
        showToast(`Imagen exportada en ${format === 'jpeg' ? 'JPG' : 'PNG'}.`, 'info');
    };

    if (format === 'jpeg') {
        canvas.setBackgroundColor('#ffffff', () => {
            canvas.renderAll();
            doDownload();
        });
    } else {
        doDownload();
    }
}

document.getElementById('btnExportPNG').addEventListener('click', () => exportCanvas('png'));
document.getElementById('btnExportJPG').addEventListener('click', () => exportCanvas('jpeg'));

// Drag & Drop en toda el área de trabajo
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
    if (e.dataTransfer.files.length > 0) addImageToCanvas(e.dataTransfer.files[0]);
});

// Atajos de teclado estilo Photoshop
let isSpacePanning = false;
let arrowNudgeDirty = false;

const TOOL_SHORTCUTS = {
    v: 'tool-select',
    h: 'tool-pan',
    c: 'tool-crop',
    l: 'tool-lasso',
    s: 'tool-clone',
    e: 'tool-eraser',
    r: 'tool-blur-brush',
    t: 'tool-text',
    u: 'tool-shapes',
    i: 'tool-color',
    a: 'tool-filters'
};

window.addEventListener('keydown', function (e) {
    const activeObj = canvas.getActiveObject();
    const isEditingText = activeObj && activeObj.type === 'i-text' && activeObj.isEditing;
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT' || isEditingText) return;

    const key = e.key.toLowerCase();

    if (e.ctrlKey || e.metaKey) {
        if (key === 'z') { e.shiftKey ? redo() : undo(); e.preventDefault(); }
        else if (key === 'y') { redo(); e.preventDefault(); }
        else if (key === 'd') { duplicateActiveLayer(); e.preventDefault(); }
        else if (key === '0') { fitCanvasToScreen(); e.preventDefault(); }
        else if (key === '1') { setZoom(1); e.preventDefault(); }
        else if (e.key === '+' || e.key === '=') { zoomBy(1.15); e.preventDefault(); }
        else if (e.key === '-') { zoomBy(1 / 1.15); e.preventDefault(); }
        return;
    }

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
        e.preventDefault();
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (activeObj && activeObj.name !== 'CropOverlay') {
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
        const step = e.shiftKey ? 10 : 1;
        if (e.key === 'ArrowUp') activeObj.top -= step;
        if (e.key === 'ArrowDown') activeObj.top += step;
        if (e.key === 'ArrowLeft') activeObj.left -= step;
        if (e.key === 'ArrowRight') activeObj.left += step;
        activeObj.setCoords();
        canvas.renderAll();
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

// Botones rápidos de selección (barra contextual de Seleccionar)
const btnFlipX = document.getElementById('btn-flip-x');
const btnFlipY = document.getElementById('btn-flip-y');
const btnRotate90 = document.getElementById('btn-rotate-90');
const btnQuickDuplicate = document.getElementById('btn-quick-duplicate');
const btnQuickDelete = document.getElementById('btn-quick-delete');

function syncSelectQuickButtons() {
    const obj = canvas.getActiveObject();
    const hasValid = !!obj && obj.name !== 'CropOverlay';
    const canDup = hasValid && obj.type !== 'activeSelection';

    btnFlipX.disabled = !hasValid;
    btnFlipY.disabled = !hasValid;
    btnRotate90.disabled = !hasValid;
    btnQuickDuplicate.disabled = !canDup;
    btnQuickDelete.disabled = !hasValid;

    contextBar.classList.toggle('has-selection', hasValid);
}

btnFlipX.addEventListener('click', () => {
    const obj = canvas.getActiveObject();
    if (obj) { obj.set('flipX', !obj.flipX); canvas.renderAll(); saveHistory(); }
});
btnFlipY.addEventListener('click', () => {
    const obj = canvas.getActiveObject();
    if (obj) { obj.set('flipY', !obj.flipY); canvas.renderAll(); saveHistory(); }
});
btnRotate90.addEventListener('click', () => {
    const obj = canvas.getActiveObject();
    if (obj) { obj.rotate((obj.angle || 0) + 90); canvas.renderAll(); saveHistory(); }
});
btnQuickDuplicate.addEventListener('click', duplicateActiveLayer);
btnQuickDelete.addEventListener('click', () => {
    const obj = canvas.getActiveObject();
    if (obj && obj.name !== 'CropOverlay') {
        canvas.remove(obj);
        canvas.discardActiveObject();
        canvas.renderAll();
    }
});

canvas.on('object:added', (e) => { if (e.target && e.target.name === 'CropOverlay') return; updateLayersPanel(); updateInfoBar(); syncSelectQuickButtons(); saveHistory(); });
canvas.on('object:removed', (e) => { if (e.target && e.target.name === 'CropOverlay') return; updateLayersPanel(); updateInfoBar(); syncSelectQuickButtons(); saveHistory(); });
canvas.on('object:modified', (e) => { if (e.target && e.target.name === 'CropOverlay') return; updateLayersPanel(); updateInfoBar(); syncSelectQuickButtons(); saveHistory(); });
canvas.on('selection:created', () => { updateLayersPanel(); syncSelectQuickButtons(); });
canvas.on('selection:updated', () => { updateLayersPanel(); syncSelectQuickButtons(); });
canvas.on('selection:cleared', () => { updateLayersPanel(); syncSelectQuickButtons(); });

// ==========================================
// 6. CONTROLADORES DE UI Y HERRAMIENTAS ACTIVAS
// ==========================================
let isPanMode = false, isCloneMode = false, isCropMode = false, isLassoMode = false, isEyedropperMode = false, isEraserMode = false;
let cloneSource = { x: 0, y: 0 }, cloneImageSnapshot = null, cloneDeltaX = 0, cloneDeltaY = 0, isCloneDeltaSet = false, isSettingCloneSource = false, myCloneBrush = null;
let cropRect = null, cropOrigX = 0, cropOrigY = 0, isDrawingCrop = false, lassoTarget = null, eraserTarget = null;
let showEraserPreview = false, showClonePreview = false, isCloningActive = false;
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

function closeAllTools() {
    isPanMode = isCloneMode = isCropMode = isLassoMode = isEyedropperMode = isEraserMode = false;
    showEraserPreview = showClonePreview = isCloningActive = false;
    isBlurBrushMode = false; showBlurPreview = false;
    canvas.isDrawingMode = false;
    canvas.selection = true;
    canvas.defaultCursor = 'default';
    if (cropRect) { canvas.remove(cropRect); cropRect = null; }
    canvas.getObjects().forEach(o => { o.selectable = true; o.evented = true; });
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
// 7. HERRAMIENTAS: CLONAR, CROP, LAZO, BORRADOR, SUAVIZAR
// ==========================================
document.getElementById('tool-clone').addEventListener('click', () => {
    closeAllTools(); setActiveUI('tool-clone'); canvas.discardActiveObject();
    isCloneMode = true; isSettingCloneSource = true; isCloneDeltaSet = false;
    showContextBar('tool-options-bar');
    document.getElementById('clone-status').textContent = 'Clonar · Fija el origen';
    canvas.defaultCursor = 'crosshair';
});
document.getElementById('btn-reset-clone').addEventListener('click', () => {
    isSettingCloneSource = true; isCloneDeltaSet = false; canvas.isDrawingMode = false;
    canvas.defaultCursor = 'crosshair';
    document.getElementById('clone-status').textContent = 'Clonar · Fija el origen';
});
document.getElementById('clone-size').addEventListener('input', e => {
    if (myCloneBrush) myCloneBrush.width = parseInt(e.target.value, 10);
    if (isCloneMode) { showClonePreview = true; canvas.requestRenderAll(); }
});
document.getElementById('clone-size').addEventListener('change', () => { showClonePreview = false; canvas.requestRenderAll(); });
document.getElementById('clone-hardness').addEventListener('input', () => { if (isCloneMode) { showClonePreview = true; canvas.requestRenderAll(); } });
document.getElementById('clone-hardness').addEventListener('change', () => { showClonePreview = false; canvas.requestRenderAll(); });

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
    fitCanvasToScreen();
    saveHistory();
});

document.getElementById('tool-lasso').addEventListener('click', () => {
    lassoTarget = canvas.getActiveObject();
    if (!lassoTarget || lassoTarget.type === 'activeSelection') return showToast('Selecciona primero la capa que quieres recortar.', 'error');
    closeAllTools(); setActiveUI('tool-lasso'); isLassoMode = true;
    canvas.isDrawingMode = true;
    canvas.freeDrawingBrush = new fabric.PencilBrush(canvas);
    canvas.freeDrawingBrush.color = 'rgba(38, 128, 235, 0.7)';
    canvas.freeDrawingBrush.width = 4;
    showContextBar('tool-lasso-bar');
});

document.getElementById('tool-eraser').addEventListener('click', () => {
    eraserTarget = canvas.getActiveObject();
    if (!eraserTarget || eraserTarget.type === 'activeSelection') return showToast('Selecciona primero la capa que quieres borrar.', 'error');
    closeAllTools(); setActiveUI('tool-eraser'); isEraserMode = true;
    canvas.isDrawingMode = true;
    canvas.freeDrawingBrush = new fabric.PencilBrush(canvas);
    canvas.freeDrawingBrush.color = 'rgba(215, 55, 63, 0.45)';
    canvas.freeDrawingBrush.width = parseInt(document.getElementById('eraser-size').value, 10);
    showContextBar('tool-eraser-bar');
});
document.getElementById('eraser-size').addEventListener('input', e => {
    if (isEraserMode) { canvas.freeDrawingBrush.width = parseInt(e.target.value, 10); showEraserPreview = true; canvas.requestRenderAll(); }
});
document.getElementById('eraser-size').addEventListener('change', () => { showEraserPreview = false; canvas.requestRenderAll(); });
document.getElementById('eraser-hardness').addEventListener('input', () => { if (isEraserMode) { showEraserPreview = true; canvas.requestRenderAll(); } });
document.getElementById('eraser-hardness').addEventListener('change', () => { showEraserPreview = false; canvas.requestRenderAll(); });

document.getElementById('tool-blur-brush').addEventListener('click', () => {
    blurBrushTarget = canvas.getActiveObject();
    if (!blurBrushTarget || blurBrushTarget.type === 'activeSelection') return showToast('Selecciona primero la capa que quieres suavizar.', 'error');
    closeAllTools(); setActiveUI('tool-blur-brush'); isBlurBrushMode = true;
    canvas.isDrawingMode = true;
    canvas.freeDrawingBrush = new fabric.PencilBrush(canvas);
    canvas.freeDrawingBrush.color = 'rgba(38, 128, 235, 0.25)';
    canvas.freeDrawingBrush.width = parseInt(document.getElementById('blur-brush-size').value, 10);
    showContextBar('tool-blur-brush-bar');
});
document.getElementById('blur-brush-size').addEventListener('input', e => {
    if (isBlurBrushMode) { canvas.freeDrawingBrush.width = parseInt(e.target.value, 10); showBlurPreview = true; canvas.requestRenderAll(); }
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
    if (hexColor !== 'transparent') globalColorPicker.value = toHexColor(hexColor);
    const obj = canvas.getActiveObject();
    if (obj && (obj.type === 'i-text' || ['rect', 'circle', 'triangle', 'ellipse', 'path', 'polygon'].includes(obj.type))) {
        if (colorTargetType.value === 'fill') obj.set('fill', hexColor);
        else {
            obj.set('stroke', hexColor);
            if (hexColor !== 'transparent' && obj.strokeWidth === 0) obj.set('strokeWidth', 3);
        }
        canvas.renderAll();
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
    if (!obj || obj.type !== 'i-text') return;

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
    if (save) saveHistory();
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
// 10. MOTOR DE CÁMARA (ESCRITORIO + PINCH-TO-ZOOM MÓVIL)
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
}

function zoomBy(factor) {
    currentZoom *= factor;
    updateCamera();
}

function setZoom(level) {
    currentZoom = level;
    updateCamera();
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
    currentZoom *= 0.999 ** e.deltaY;
    updateCamera();
}, { passive: false });

// Gestos táctiles con 2 dedos: Pinch-to-Zoom + Paneo
let isPinching = false;
let pinchStartDist = 0;
let pinchStartZoom = 1;
let pinchLastMid = { x: 0, y: 0 };

function getTouchDist(t1, t2) {
    return Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
}
function getTouchMid(t1, t2) {
    return { x: (t1.clientX + t2.clientX) / 2, y: (t1.clientY + t2.clientY) / 2 };
}

container.addEventListener('touchstart', function (e) {
    if (e.touches.length === 2) {
        isPinching = true;
        canvas.isDrawingMode = false;
        pinchStartDist = getTouchDist(e.touches[0], e.touches[1]);
        pinchStartZoom = currentZoom;
        pinchLastMid = getTouchMid(e.touches[0], e.touches[1]);
        e.preventDefault();
    }
}, { passive: false });

container.addEventListener('touchmove', function (e) {
    if (isPinching && e.touches.length === 2) {
        const dist = getTouchDist(e.touches[0], e.touches[1]);
        const mid = getTouchMid(e.touches[0], e.touches[1]);
        currentZoom = pinchStartZoom * (dist / pinchStartDist);
        currentPanX += (mid.x - pinchLastMid.x);
        currentPanY += (mid.y - pinchLastMid.y);
        pinchLastMid = mid;
        updateCamera();
        e.preventDefault();
    }
}, { passive: false });

container.addEventListener('touchend', function (e) {
    if (isPinching && e.touches.length < 2) {
        isPinching = false;
        if (isLassoMode || isEraserMode || isBlurBrushMode || (isCloneMode && !isSettingCloneSource)) {
            canvas.isDrawingMode = true;
        }
    }
});

let isDraggingCamera = false, lastPosX = 0, lastPosY = 0;

canvas.on('mouse:down', function (opt) {
    if (isPinching) return;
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
            const originalVpt = canvas.viewportTransform.slice();
            canvas.setViewportTransform([1, 0, 0, 1, 0, 0]);
            const img = new Image();
            img.src = canvas.toDataURL({ format: 'png' });
            canvas.setViewportTransform(originalVpt);
            img.onload = () => {
                cloneImageSnapshot = img;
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
                        tempC.width = canvas.width; tempC.height = canvas.height;
                        tempC.getContext('2d').drawImage(cloneImageSnapshot, cloneDeltaX, cloneDeltaY);
                        this.source = tempC;
                    }
                    originalDown(ptr, options);
                };
                myCloneBrush.width = parseInt(document.getElementById('clone-size').value, 10);
                canvas.freeDrawingBrush = myCloneBrush;
                canvas.isDrawingMode = true;
            };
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
    if (isPinching) return;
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
// 11. MOTOR DE MÁSCARAS (CLONADOR, LAZO, BORRADOR, SUAVIZAR)
// ==========================================
canvas.on('path:created', function (opt) {
    const path = opt.path;

    if (isCloneMode) {
        const hEl = document.getElementById('clone-hardness');
        const hardness = hEl ? parseInt(hEl.value, 10) : 100;
        if (hardness >= 99) {
            path.name = 'Clonación';
            updateLayersPanel();
            saveHistory();
        } else {
            isMaskProcessing = true;
            canvas.remove(path);
            const originalVpt = canvas.viewportTransform.slice();
            canvas.setViewportTransform([1, 0, 0, 1, 0, 0]);
            const visibilityMap = new Map();
            canvas.getObjects().forEach(obj => { visibilityMap.set(obj, obj.visible); obj.visible = false; });

            path.set({ stroke: 'black', opacity: 1, fill: 'transparent' });
            path.visible = true; canvas.add(path); canvas.renderAll();
            const pathDataUrl = canvas.toDataURL({ format: 'png' });
            canvas.remove(path);
            canvas.getObjects().forEach(obj => obj.visible = visibilityMap.get(obj));
            canvas.setViewportTransform(originalVpt);
            canvas.renderAll();

            const pathImg = new Image();
            pathImg.src = pathDataUrl;
            pathImg.onload = () => {
                const tempC = document.createElement('canvas');
                tempC.width = canvas.width; tempC.height = canvas.height;
                const ctx = tempC.getContext('2d');
                ctx.drawImage(cloneImageSnapshot, cloneDeltaX, cloneDeltaY);

                const blurPx = Math.max(0, (100 - hardness) / 4);
                const maskC = document.createElement('canvas');
                maskC.width = canvas.width; maskC.height = canvas.height;
                const mCtx = maskC.getContext('2d');
                if (blurPx > 0) mCtx.filter = `blur(${blurPx}px)`;
                mCtx.drawImage(pathImg, 0, 0);

                ctx.globalCompositeOperation = 'destination-in';
                ctx.drawImage(maskC, 0, 0);

                fabric.Image.fromURL(tempC.toDataURL('image/png'), function (finalImg) {
                    finalImg.set({ left: 0, top: 0, name: 'Clonación Suave' });
                    canvas.add(finalImg);
                    canvas.setActiveObject(finalImg);
                    canvas.isDrawingMode = true;
                    isMaskProcessing = false;
                    saveHistory();
                    updateLayersPanel();
                });
            };
        }
    } else if (isLassoMode || isEraserMode) {
        isMaskProcessing = true;
        canvas.remove(path);
        if (isLassoMode) path.set({ fill: 'black', stroke: 'transparent' });
        if (isEraserMode) path.set({ stroke: 'black', opacity: 1, fill: 'transparent' });

        const targetLayer = isLassoMode ? lassoTarget : eraserTarget;
        const originalVpt = canvas.viewportTransform.slice();
        canvas.setViewportTransform([1, 0, 0, 1, 0, 0]);
        const visibilityMap = new Map();
        canvas.getObjects().forEach(obj => { visibilityMap.set(obj, obj.visible); obj.visible = false; });

        targetLayer.visible = true; canvas.renderAll();
        const imgDataUrl = canvas.toDataURL({ format: 'png' });
        targetLayer.visible = false; path.visible = true; canvas.add(path); canvas.renderAll();
        const pathDataUrl = canvas.toDataURL({ format: 'png' });
        canvas.remove(path);
        canvas.getObjects().forEach(obj => obj.visible = visibilityMap.get(obj));
        canvas.setViewportTransform(originalVpt);
        canvas.renderAll();

        const imgObj = new Image(); imgObj.src = imgDataUrl;
        imgObj.onload = () => {
            const pathObj = new Image(); pathObj.src = pathDataUrl;
            pathObj.onload = () => {
                const tempC = document.createElement('canvas');
                tempC.width = canvas.width; tempC.height = canvas.height;
                const ctx = tempC.getContext('2d');
                ctx.drawImage(imgObj, 0, 0);

                const hardnessEl = document.getElementById(isEraserMode ? 'eraser-hardness' : 'clone-hardness');
                const hardness = hardnessEl ? parseInt(hardnessEl.value, 10) : 100;
                const blurPx = isEraserMode ? Math.max(0, (100 - hardness) / 4) : 0;

                const maskC = document.createElement('canvas');
                maskC.width = canvas.width; maskC.height = canvas.height;
                const mCtx = maskC.getContext('2d');
                if (blurPx > 0) mCtx.filter = `blur(${blurPx}px)`;
                mCtx.drawImage(pathObj, 0, 0);

                if (isEraserMode) ctx.globalCompositeOperation = 'destination-out';
                else {
                    const mode = document.getElementById('lasso-mode').value;
                    ctx.globalCompositeOperation = (mode === 'invert') ? 'destination-out' : 'destination-in';
                }
                ctx.drawImage(maskC, 0, 0);

                fabric.Image.fromURL(tempC.toDataURL('image/png'), function (finalImg) {
                    finalImg.set({ left: 0, top: 0, name: targetLayer.name });
                    const zIndex = canvas.getObjects().indexOf(targetLayer);
                    canvas.remove(targetLayer);
                    canvas.insertAt(finalImg, zIndex, false);
                    canvas.setActiveObject(finalImg);
                    if (isLassoMode) { resetToSelectTool(); }
                    else if (isEraserMode) { eraserTarget = finalImg; canvas.isDrawingMode = true; }
                    isMaskProcessing = false;
                    saveHistory();
                    updateLayersPanel();
                });
            };
        };
    } else if (isBlurBrushMode) {
        isMaskProcessing = true;
        canvas.remove(path);
        path.set({ stroke: 'black', opacity: 1, fill: 'transparent' });

        const targetLayer = blurBrushTarget;
        const originalVpt = canvas.viewportTransform.slice();
        canvas.setViewportTransform([1, 0, 0, 1, 0, 0]);
        const visibilityMap = new Map();
        canvas.getObjects().forEach(obj => { visibilityMap.set(obj, obj.visible); obj.visible = false; });

        targetLayer.visible = true; canvas.renderAll();
        const imgDataUrl = canvas.toDataURL({ format: 'png' });
        targetLayer.visible = false; path.visible = true; canvas.add(path); canvas.renderAll();
        const pathDataUrl = canvas.toDataURL({ format: 'png' });
        canvas.remove(path);
        canvas.getObjects().forEach(obj => obj.visible = visibilityMap.get(obj));
        canvas.setViewportTransform(originalVpt);
        canvas.renderAll();

        const imgObj = new Image(); imgObj.src = imgDataUrl;
        imgObj.onload = () => {
            const pathObj = new Image(); pathObj.src = pathDataUrl;
            pathObj.onload = () => {
                const tempC = document.createElement('canvas');
                tempC.width = canvas.width; tempC.height = canvas.height;
                const ctx = tempC.getContext('2d');
                ctx.drawImage(imgObj, 0, 0);

                const blurC = document.createElement('canvas');
                blurC.width = canvas.width; blurC.height = canvas.height;
                const blurCtx = blurC.getContext('2d');
                const intensity = parseInt(document.getElementById('blur-brush-intensity').value, 10);
                blurCtx.filter = `blur(${intensity}px)`;
                blurCtx.drawImage(imgObj, 0, 0);
                blurCtx.filter = 'none';
                blurCtx.globalCompositeOperation = 'destination-in';
                blurCtx.drawImage(pathObj, 0, 0);

                ctx.globalCompositeOperation = 'source-over';
                ctx.drawImage(blurC, 0, 0);

                fabric.Image.fromURL(tempC.toDataURL('image/png'), function (finalImg) {
                    finalImg.set({ left: 0, top: 0, name: targetLayer.name });
                    const zIndex = canvas.getObjects().indexOf(targetLayer);
                    canvas.remove(targetLayer);
                    canvas.insertAt(finalImg, zIndex, false);
                    canvas.setActiveObject(finalImg);
                    blurBrushTarget = finalImg;
                    canvas.isDrawingMode = true;
                    isMaskProcessing = false;
                    saveHistory();
                    updateLayersPanel();
                });
            };
        };
    }
});

// ==========================================
// 12. GUÍAS MAGNÉTICAS Y VISTA PREVIA DE PINCELES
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

    if (showEraserPreview || showClonePreview || showBlurPreview) {
        const centerX = (canvas.width / 2 - vpt[4]) / vpt[0];
        const centerY = (canvas.height / 2 - vpt[5]) / vpt[3];

        const radiusId = showEraserPreview ? 'eraser-size' : (showBlurPreview ? 'blur-brush-size' : 'clone-size');
        const radiusColor = showEraserPreview ? '#e34850' : '#2680eb';
        const radius = parseInt(document.getElementById(radiusId).value, 10) / 2;

        ctx.beginPath();
        ctx.arc(centerX, centerY, radius, 0, 2 * Math.PI);
        ctx.strokeStyle = radiusColor;
        ctx.lineWidth = 2 / vpt[0];
        ctx.setLineDash([3, 3]);
        ctx.stroke();

        if (!showBlurPreview) {
            const hardnessId = showEraserPreview ? 'eraser-hardness' : 'clone-hardness';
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

    const sampleSize = 100;
    const tempCanvas = obj.toCanvasElement({ multiplier: sampleSize / Math.max(obj.width, obj.height) });
    const imgData = tempCanvas.getContext('2d').getImageData(0, 0, tempCanvas.width, tempCanvas.height).data;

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
    saveHistory();
    showToast('Auto-mejora aplicada.', 'info');
});

// ==========================================
// 14. DUPLICAR RESOLUCIÓN (UPSCALING X2)
// ==========================================
document.getElementById('tool-upscale').addEventListener('click', () => {
    const obj = canvas.getActiveObject();
    if (!obj || obj.type !== 'image') return showToast('Selecciona primero una capa de imagen.', 'error');

    const originalEl = obj._element;
    const targetWidth = originalEl.width * 2;
    const targetHeight = originalEl.height * 2;

    const offscreenCanvas = document.createElement('canvas');
    offscreenCanvas.width = targetWidth;
    offscreenCanvas.height = targetHeight;
    const ctx = offscreenCanvas.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(originalEl, 0, 0, targetWidth, targetHeight);

    const zIndex = canvas.getObjects().indexOf(obj);
    const baseName = obj.name || 'Foto';
    isHistoryProcessing = true;

    fabric.Image.fromURL(offscreenCanvas.toDataURL('image/png'), function (newImg) {
        newImg.set({
            left: obj.left, top: obj.top, angle: obj.angle,
            originX: obj.originX, originY: obj.originY,
            name: baseName.includes('(x2 Res)') ? baseName : `${baseName} (x2 Res)`,
            scaleX: obj.scaleX / 2, scaleY: obj.scaleY / 2
        });
        if (obj.filters && obj.filters.length > 0) {
            newImg.filters = [...obj.filters];
            newImg.applyFilters();
        }
        canvas.remove(obj);
        canvas.insertAt(newImg, zIndex, false);
        canvas.setActiveObject(newImg);
        isHistoryProcessing = false;
        saveHistory();
        updateLayersPanel();
        updateInfoBar();
        canvas.renderAll();
        showToast(`Resolución duplicada a ${targetWidth} × ${targetHeight} px.`, 'info');
    });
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
// 17. FILTROS Y AJUSTES EN TIEMPO REAL
// ==========================================
function applyFiltersToActiveObject() {
    const obj = canvas.getActiveObject();
    if (!obj || obj.type !== 'image') return;

    const brightnessVal = parseFloat(document.getElementById('filter-brightness').value);
    const contrastVal = parseFloat(document.getElementById('filter-contrast').value);
    const saturationVal = parseFloat(document.getElementById('filter-saturation').value);
    const opacityVal = parseFloat(document.getElementById('filter-opacity').value);
    const blurVal = parseFloat(document.getElementById('filter-blur').value);

    obj.filters = obj.filters.filter(f => !['Brightness', 'Contrast', 'Saturation', 'Blur'].includes(f.type));
    if (brightnessVal !== 0) obj.filters.push(new fabric.Image.filters.Brightness({ brightness: brightnessVal }));
    if (contrastVal !== 0) obj.filters.push(new fabric.Image.filters.Contrast({ contrast: contrastVal }));
    if (saturationVal !== 0) obj.filters.push(new fabric.Image.filters.Saturation({ saturation: saturationVal }));
    if (blurVal > 0) obj.filters.push(new fabric.Image.filters.Blur({ blur: blurVal }));

    obj.set('opacity', opacityVal);
    obj.applyFilters();
    canvas.renderAll();
}

const filterSliders = ['filter-brightness', 'filter-contrast', 'filter-saturation', 'filter-opacity', 'filter-blur'];
filterSliders.forEach(id => {
    document.getElementById(id).addEventListener('input', applyFiltersToActiveObject);
    document.getElementById(id).addEventListener('change', saveHistory);
});

function syncSlidersFromActiveObject() {
    const obj = canvas.getActiveObject();
    if (!obj || obj.type !== 'image') return;
    let b = 0, c = 0, s = 0, bl = 0;
    obj.filters.forEach(f => {
        if (f.type === 'Brightness') b = f.brightness;
        if (f.type === 'Contrast') c = f.contrast;
        if (f.type === 'Saturation') s = f.saturation;
        if (f.type === 'Blur') bl = f.blur;
    });
    document.getElementById('filter-brightness').value = b;
    document.getElementById('filter-contrast').value = c;
    document.getElementById('filter-saturation').value = s;
    document.getElementById('filter-opacity').value = obj.opacity ?? 1;
    document.getElementById('filter-blur').value = bl;
}

canvas.on('selection:created', syncSlidersFromActiveObject);
canvas.on('selection:updated', syncSlidersFromActiveObject);

document.getElementById('btn-reset-filters').addEventListener('click', () => {
    const obj = canvas.getActiveObject();
    if (!obj || obj.type !== 'image') return;
    filterSliders.forEach(id => document.getElementById(id).value = id === 'filter-opacity' ? 1 : 0);
    obj.filters = obj.filters.filter(f => !['Brightness', 'Contrast', 'Saturation', 'Blur'].includes(f.type));
    obj.set('opacity', 1);
    obj.applyFilters();
    canvas.renderAll();
    saveHistory();
});

document.getElementById('tool-filters').addEventListener('click', () => {
    const obj = canvas.getActiveObject();
    if (!obj || obj.type !== 'image') return showToast('Selecciona primero una capa de imagen.', 'error');
    closeAllTools();
    setActiveUI('tool-filters');
    showContextBar('tool-filters-bar');
    syncSlidersFromActiveObject();
});

function applyQuickFilter(filterClass) {
    const obj = canvas.getActiveObject();
    if (!obj || obj.type !== 'image') return;
    const idx = obj.filters.findIndex(f => f instanceof filterClass);
    if (idx > -1) obj.filters.splice(idx, 1);
    else obj.filters.push(new filterClass());
    obj.applyFilters();
    canvas.renderAll();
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

    const btnAi = document.getElementById('tool-ai');

    try {
        btnAi.classList.add('is-loading');
        document.body.style.cursor = 'wait';
        showToast('Cargando motor de IA...', 'info', 0);

        if (!window.transformers) {
            const module = await import('[https://cdn.jsdelivr.net/npm/@xenova/transformers@2.16.0](https://cdn.jsdelivr.net/npm/@xenova/transformers@2.16.0)');
            module.env.allowLocalModels = false;
            window.transformers = module;
        }
        if (!aiSegmenter) {
            showToast('Descargando modelo MODNet (solo la primera vez)...', 'info', 0);
            aiSegmenter = await window.transformers.pipeline('image-segmentation', 'Xenova/modnet');
        }

        showToast('Recortando fondo...', 'info', 0);
        const originalEl = obj._element;
        const tempC = document.createElement('canvas');
        tempC.width = originalEl.width;
        tempC.height = originalEl.height;
        const ctx = tempC.getContext('2d');
        ctx.drawImage(originalEl, 0, 0);

        const result = await aiSegmenter(tempC.toDataURL('image/png'));
        const maskImage = Array.isArray(result) ? result[0].mask : (result.mask || result);
        const maskCanvas = maskImage.toCanvas();

        const imgData = ctx.getImageData(0, 0, tempC.width, tempC.height);
        const resizeMaskC = document.createElement('canvas');
        resizeMaskC.width = tempC.width; resizeMaskC.height = tempC.height;
        const maskCtx = resizeMaskC.getContext('2d');
        maskCtx.drawImage(maskCanvas, 0, 0, tempC.width, tempC.height);
        const maskPixels = maskCtx.getImageData(0, 0, tempC.width, tempC.height);

        for (let i = 0; i < imgData.data.length; i += 4) {
            imgData.data[i + 3] = maskPixels.data[i];
        }
        ctx.putImageData(imgData, 0, 0);

        const zIndex = canvas.getObjects().indexOf(obj);
        const baseName = obj.name || 'Foto';
        isHistoryProcessing = true;

        fabric.Image.fromURL(tempC.toDataURL('image/png'), function (newImg) {
            newImg.set({
                left: obj.left, top: obj.top,
                scaleX: obj.scaleX, scaleY: obj.scaleY,
                angle: obj.angle,
                originX: obj.originX, originY: obj.originY,
                name: baseName.includes('(Sin Fondo)') ? baseName : `${baseName} (Sin Fondo)`
            });
            if (obj.filters && obj.filters.length > 0) {
                newImg.filters = [...obj.filters];
                newImg.applyFilters();
            }
            canvas.remove(obj);
            canvas.insertAt(newImg, zIndex, false);
            canvas.setActiveObject(newImg);
            isHistoryProcessing = false;
            saveHistory();
            updateLayersPanel();
            updateInfoBar();
            canvas.renderAll();
            showToast('Fondo eliminado correctamente.', 'info');
        });
    } catch (error) {
        console.error('Error en IA:', error);
        hideToast();
        showToast('Error al procesar con IA: ' + error.message, 'error', 4500);
    } finally {
        btnAi.classList.remove('is-loading');
        document.body.style.cursor = 'default';
    }
});

// ==========================================
// 19. PANTALLA DE BIENVENIDA
// ==========================================
const welcomeOverlay = document.getElementById('welcome-overlay');

document.getElementById('welcome-import').addEventListener('click', () => {
    welcomeOverlay.style.display = 'none';
    document.getElementById('fileInput').click();
});

document.getElementById('welcome-empty').addEventListener('click', () => {
    welcomeOverlay.style.display = 'none';
    const rectBase = new fabric.Rect({
        name: 'Capa Base',
        left: canvas.width / 2 - 100,
        top: canvas.height / 2 - 100,
        fill: '#2680eb',
        width: 200,
        height: 200
    });
    canvas.add(rectBase);
    canvas.setActiveObject(rectBase);
    fitCanvasToScreen();
});

updateLayersPanel();
syncSelectQuickButtons();