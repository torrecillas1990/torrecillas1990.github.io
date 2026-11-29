// ==========================================
// 1. CONFIGURACIÓN BASE Y PANELES COLAPSABLES
// ==========================================
if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(e => console.error(e)));
}

const isTouchDevice = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);

// Controles más cómodos en pantallas táctiles
fabric.Object.prototype.set({
    transparentCorners: false,
    cornerColor: '#ffffff',
    cornerStrokeColor: '#000000',
    borderColor: '#00bfff',
    cornerSize: isTouchDevice ? 20 : 11,
    touchCornerSize: 36,
    padding: isTouchDevice ? 8 : 4
});

const panelTools = document.getElementById('panel-tools');
const panelLayers = document.getElementById('panel-layers');
const btnUndo = document.getElementById('btnUndo');
const btnRedo = document.getElementById('btnRedo');

document.getElementById('btnToggleTools').addEventListener('click', () => {
    panelTools.classList.toggle('open');
    panelLayers.classList.remove('open');
});
document.getElementById('btnCloseTools').addEventListener('click', () => panelTools.classList.remove('open'));
document.getElementById('btnToggleLayers').addEventListener('click', () => {
    panelLayers.classList.toggle('open');
    panelTools.classList.remove('open');
});
document.getElementById('btnCloseLayers').addEventListener('click', () => panelLayers.classList.remove('open'));

// ==========================================
// 2. INICIALIZACIÓN DEL LIENZO
// ==========================================
const container = document.getElementById('workspace-container');
const workspace = document.getElementById('workspace');

const canvas = new fabric.Canvas('mainCanvas', {
    width: window.innerWidth < 800 ? Math.round(window.innerWidth * 0.92) : 800,
    height: window.innerHeight < 600 ? Math.round(window.innerHeight * 0.65) : 600,
    backgroundColor: 'transparent',
    preserveObjectStacking: true
});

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

// Estado inicial vacío
saveHistory();

// ==========================================
// 4. SISTEMA DE CAPAS
// ==========================================
const layersList = document.getElementById('layers-list');

const layersList = document.getElementById('layers-list');
const btnDuplicateLayer = document.getElementById('btnDuplicateLayer');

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
    if (!activeObj || activeObj.name === 'CropOverlay') return;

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
    const objects = canvas.getObjects();
    const activeObject = canvas.getActiveObject();

    // Habilita o deshabilita el botón según haya una capa válida seleccionada
    btnDuplicateLayer.disabled = !activeObject || activeObject.name === 'CropOverlay';

    for (let i = objects.length - 1; i >= 0; i--) {
        const obj = objects[i];
        if (obj.name === 'CropOverlay') continue;

        const li = document.createElement('li');
        li.className = 'layer-item';
        if (obj === activeObject) li.classList.add('active');

        li.addEventListener('click', (e) => {
            if (e.target.tagName !== 'BUTTON' && e.target.tagName !== 'INPUT') {
                canvas.setActiveObject(obj);
                canvas.renderAll();
                if (window.innerWidth < 640) panelLayers.classList.remove('open');
            }
        });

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

        if (i > 0) {
            const btnMerge = document.createElement('button');
            btnMerge.innerHTML = '🔗';
            btnMerge.title = 'Fusionar con la de abajo';
            btnMerge.onclick = () => mergeLayerDown(obj);
            actionsDiv.appendChild(btnMerge);
        }

        const btnVisibility = document.createElement('button');
        btnVisibility.textContent = obj.visible ? '👁️' : '🙈';
        btnVisibility.title = 'Mostrar / Ocultar';
        btnVisibility.onclick = () => {
            obj.set('visible', !obj.visible);
            canvas.renderAll();
            updateLayersPanel();
            saveHistory();
        };

        const btnUp = document.createElement('button');
        btnUp.innerHTML = '↑';
        btnUp.title = 'Subir capa';
        btnUp.onclick = () => {
            canvas.bringForward(obj);
            canvas.renderAll();
            updateLayersPanel();
            saveHistory();
        };

        const btnDown = document.createElement('button');
        btnDown.innerHTML = '↓';
        btnDown.title = 'Bajar capa';
        btnDown.onclick = () => {
            canvas.sendBackwards(obj);
            canvas.renderAll();
            updateLayersPanel();
            saveHistory();
        };

        const btnDelete = document.createElement('button');
        btnDelete.innerHTML = '🗑️';
        btnDelete.title = 'Eliminar capa';
        btnDelete.onclick = () => {
            canvas.remove(obj);
            canvas.discardActiveObject();
            canvas.renderAll();
        };

        actionsDiv.append(btnVisibility, btnUp, btnDown, btnDelete);
        li.append(nameSpan, actionsDiv);
        layersList.appendChild(li);
    }
}

function mergeLayerDown(topObj) {
    const objects = canvas.getObjects();
    const topIdx = objects.indexOf(topObj);
    if (topIdx <= 0) return;

    const bottomObj = objects[topIdx - 1];
    const topBound = topObj.getBoundingRect(true, true);
    const bottomBound = bottomObj.getBoundingRect(true, true);

    const minX = Math.min(topBound.left, bottomBound.left);
    const minY = Math.min(topBound.top, bottomBound.top);
    const maxX = Math.max(topBound.left + topBound.width, bottomBound.left + bottomBound.width);
    const maxY = Math.max(topBound.top + topBound.height, bottomBound.top + bottomBound.height);
    const finalWidth = maxX - minX;
    const finalHeight = maxY - minY;

    const visibilityMap = new Map();
    canvas.getObjects().forEach(obj => {
        visibilityMap.set(obj, obj.visible);
        obj.visible = (obj === topObj || obj === bottomObj);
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
        canvas.renderAll();
    });
}

// ==========================================
// 5. IMPORTAR, EXPORTAR Y EVENTOS GLOBALES
// ==========================================
function addImageToCanvas(file) {
    if (!file.type.match('image.*')) return alert('Imagen no válida.');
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
                name: 'Foto'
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
    const originalVpt = canvas.viewportTransform.slice();
    const originalBg = canvas.backgroundColor;

    canvas.discardActiveObject();
    canvas.setViewportTransform([1, 0, 0, 1, 0, 0]);
    // Fondo blanco para JPG (evita que la transparencia salga negra)
    if (format === 'jpeg') {
        canvas.setBackgroundColor('#ffffff', canvas.renderAll.bind(canvas));
    }

    const link = document.createElement('a');
    link.download = `proyecto-foto-${Date.now()}.${format === 'jpeg' ? 'jpg' : 'png'}`;
    link.href = canvas.toDataURL({ format: format, quality: 0.95, multiplier: 2 });
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    canvas.setBackgroundColor(originalBg, () => {
        canvas.setViewportTransform(originalVpt);
        canvas.renderAll();
    });
}

document.getElementById('btnExportPNG').addEventListener('click', () => exportCanvas('png'));
document.getElementById('btnExportJPG').addEventListener('click', () => exportCanvas('jpeg'));

// Drag & Drop en toda el área de trabajo
['dragenter', 'dragover', 'dragleave', 'drop'].forEach(ev =>
    container.addEventListener(ev, e => { e.preventDefault(); e.stopPropagation(); })
);
['dragenter', 'dragover'].forEach(ev =>
    container.addEventListener(ev, () => workspace.style.boxShadow = '0 0 25px #00bfff')
);
['dragleave', 'drop'].forEach(ev =>
    container.addEventListener(ev, () => workspace.style.boxShadow = '0 0 25px rgba(0,0,0,0.85)')
);
container.addEventListener('drop', function (e) {
    if (e.dataTransfer.files.length > 0) addImageToCanvas(e.dataTransfer.files[0]);
});

// Atajos de teclado para escritorio
let isSpacePanning = false;
window.addEventListener('keydown', function (e) {
    const activeObj = canvas.getActiveObject();
    const isEditingText = activeObj && activeObj.type === 'i-text' && activeObj.isEditing;
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT' || isEditingText) return;

    if (e.ctrlKey || e.metaKey) {
        if (e.key === 'z' || e.key === 'Z') { e.shiftKey ? redo() : undo(); e.preventDefault(); }
        else if (e.key === 'y' || e.key === 'Y') { redo(); e.preventDefault(); }
        else if (e.key === '0') { fitCanvasToScreen(); e.preventDefault(); }
        return;
    } else if (e.key === 'd' || e.key === 'D') { duplicateActiveLayer(); e.preventDefault(); }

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
        closeAllTools();
        setActiveUI('tool-select');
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
});

canvas.on('object:added', (e) => { if (e.target && e.target.name === 'CropOverlay') return; updateLayersPanel(); saveHistory(); });
canvas.on('object:removed', (e) => { if (e.target && e.target.name === 'CropOverlay') return; updateLayersPanel(); saveHistory(); });
canvas.on('object:modified', (e) => { if (e.target && e.target.name === 'CropOverlay') return; updateLayersPanel(); saveHistory(); });
canvas.on('selection:created', updateLayersPanel);
canvas.on('selection:updated', updateLayersPanel);
canvas.on('selection:cleared', updateLayersPanel);

// ==========================================
// 6. CONTROLADORES DE UI Y HERRAMIENTAS ACTIVAS
// ==========================================
let isPanMode = false, isCloneMode = false, isCropMode = false, isLassoMode = false, isEyedropperMode = false, isEraserMode = false;
let cloneSource = { x: 0, y: 0 }, cloneImageSnapshot = null, cloneDeltaX = 0, cloneDeltaY = 0, isCloneDeltaSet = false, isSettingCloneSource = false, myCloneBrush = null;
let cropRect = null, cropOrigX = 0, cropOrigY = 0, isDrawingCrop = false, lassoTarget = null, eraserTarget = null;
let showEraserPreview = false, showClonePreview = false, isCloningActive = false;
let currentMouseX = 0, currentMouseY = 0;
let isBlurBrushMode = false, blurBrushTarget = null, showBlurPreview = false;

const toolBars = [
    document.getElementById('tool-options-bar'), document.getElementById('tool-crop-bar'),
    document.getElementById('tool-lasso-bar'), document.getElementById('tool-filters-bar'),
    document.getElementById('tool-shapes-bar'), document.getElementById('tool-text-bar'),
    document.getElementById('tool-color-bar'), document.getElementById('tool-eraser-bar'),
    document.getElementById('tool-blur-brush-bar')
];

function setActiveUI(id) {
    document.querySelectorAll('.tool-item').forEach(el => el.classList.remove('active'));
    if (id) document.getElementById(id).classList.add('active');
}

function closeAllTools() {
    isPanMode = isCloneMode = isCropMode = isLassoMode = isEyedropperMode = isEraserMode = false;
    showEraserPreview = showClonePreview = isCloningActive = false;
    isBlurBrushMode = false; showBlurPreview = false;
    canvas.isDrawingMode = false;
    canvas.selection = true;
    canvas.defaultCursor = 'default';
    toolBars.forEach(b => { if (b) b.style.display = 'none'; });
    if (cropRect) { canvas.remove(cropRect); cropRect = null; }
    canvas.getObjects().forEach(o => { o.selectable = true; o.evented = true; });
    panelTools.classList.remove('open');
    canvas.renderAll();
}

document.getElementById('tool-select').addEventListener('click', () => { closeAllTools(); setActiveUI('tool-select'); });
document.getElementById('tool-pan').addEventListener('click', () => {
    closeAllTools();
    isPanMode = true;
    canvas.selection = false;
    canvas.defaultCursor = 'grab';
    canvas.getObjects().forEach(o => { o.selectable = false; o.evented = false; });
    canvas.discardActiveObject();
    canvas.requestRenderAll();
    setActiveUI('tool-pan');
});

document.querySelectorAll('.close-btn').forEach(btn => btn.addEventListener('click', () => {
    if (btn.id !== 'btnCloseTools' && btn.id !== 'btnCloseLayers') {
        closeAllTools();
        setActiveUI('tool-select');
    }
}));

// ==========================================
// 7. HERRAMIENTAS: CLONAR, CROP, LAZO, BORRADOR, SUAVIZAR
// ==========================================
document.getElementById('tool-clone').addEventListener('click', () => {
    closeAllTools(); setActiveUI('tool-clone'); canvas.discardActiveObject();
    isCloneMode = true; isSettingCloneSource = true; isCloneDeltaSet = false;
    document.getElementById('tool-options-bar').style.display = 'flex';
    document.getElementById('clone-status').innerText = '🎯 Fija el Origen';
    canvas.defaultCursor = 'crosshair';
});
document.getElementById('btn-reset-clone').addEventListener('click', () => {
    isSettingCloneSource = true; isCloneDeltaSet = false; canvas.isDrawingMode = false;
    canvas.defaultCursor = 'crosshair';
    document.getElementById('clone-status').innerText = '🎯 Fija el Origen';
});
document.getElementById('btn-close-tool').addEventListener('click', () => { closeAllTools(); setActiveUI('tool-select'); });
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
    document.getElementById('tool-crop-bar').style.display = 'flex';
});
document.getElementById('btn-cancel-crop').addEventListener('click', () => { closeAllTools(); setActiveUI('tool-select'); });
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
    closeAllTools();
    setActiveUI('tool-select');
    updateLayersPanel();
    fitCanvasToScreen();
    saveHistory();
});

document.getElementById('tool-lasso').addEventListener('click', () => {
    lassoTarget = canvas.getActiveObject();
    if (!lassoTarget) return alert('Selecciona primero la capa a recortar.');
    closeAllTools(); setActiveUI('tool-lasso'); isLassoMode = true;
    canvas.isDrawingMode = true;
    canvas.freeDrawingBrush = new fabric.PencilBrush(canvas);
    canvas.freeDrawingBrush.color = 'rgba(0,191,255,0.7)';
    canvas.freeDrawingBrush.width = 4;
    document.getElementById('tool-lasso-bar').style.display = 'flex';
});
document.getElementById('btn-cancel-lasso').addEventListener('click', () => { closeAllTools(); setActiveUI('tool-select'); });

document.getElementById('tool-eraser').addEventListener('click', () => {
    eraserTarget = canvas.getActiveObject();
    if (!eraserTarget) return alert('Por favor, selecciona primero la capa que quieres borrar.');
    closeAllTools(); setActiveUI('tool-eraser'); isEraserMode = true;
    canvas.isDrawingMode = true;
    canvas.freeDrawingBrush = new fabric.PencilBrush(canvas);
    canvas.freeDrawingBrush.color = 'rgba(255, 0, 0, 0.4)';
    canvas.freeDrawingBrush.width = parseInt(document.getElementById('eraser-size').value, 10);
    document.getElementById('tool-eraser-bar').style.display = 'flex';
});
document.getElementById('btn-cancel-eraser').addEventListener('click', () => { closeAllTools(); setActiveUI('tool-select'); });
document.getElementById('eraser-size').addEventListener('input', e => {
    if (isEraserMode) { canvas.freeDrawingBrush.width = parseInt(e.target.value, 10); showEraserPreview = true; canvas.requestRenderAll(); }
});
document.getElementById('eraser-size').addEventListener('change', () => { showEraserPreview = false; canvas.requestRenderAll(); });
document.getElementById('eraser-hardness').addEventListener('input', () => { if (isEraserMode) { showEraserPreview = true; canvas.requestRenderAll(); } });
document.getElementById('eraser-hardness').addEventListener('change', () => { showEraserPreview = false; canvas.requestRenderAll(); });

document.getElementById('tool-blur-brush').addEventListener('click', () => {
    blurBrushTarget = canvas.getActiveObject();
    if (!blurBrushTarget) return alert('Por favor, selecciona primero la capa que quieres suavizar.');
    closeAllTools(); setActiveUI('tool-blur-brush'); isBlurBrushMode = true;
    canvas.isDrawingMode = true;
    canvas.freeDrawingBrush = new fabric.PencilBrush(canvas);
    canvas.freeDrawingBrush.color = 'rgba(0, 191, 255, 0.25)';
    canvas.freeDrawingBrush.width = parseInt(document.getElementById('blur-brush-size').value, 10);
    document.getElementById('tool-blur-brush-bar').style.display = 'flex';
});
document.getElementById('btn-cancel-blur-brush').addEventListener('click', () => { closeAllTools(); setActiveUI('tool-select'); });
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
        if (currentColor && currentColor !== 'transparent') globalColorPicker.value = currentColor;
    }
    document.getElementById('tool-color-bar').style.display = 'flex';
});

function applyGlobalColor(hexColor) {
    if (hexColor !== 'transparent') globalColorPicker.value = hexColor;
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
        if (col && col !== 'transparent') globalColorPicker.value = col;
    }
});
document.querySelectorAll('.color-swatch').forEach(swatch => {
    swatch.addEventListener('click', (e) => applyGlobalColor(e.target.dataset.color));
});
document.getElementById('btn-eyedropper').addEventListener('click', async () => {
    if (window.EyeDropper) {
        try {
            const dropper = new EyeDropper();
            const result = await dropper.open();
            applyGlobalColor(result.sRGBHex);
        } catch (e) {}
    } else {
        isEyedropperMode = true;
        canvas.defaultCursor = 'crosshair';
        document.getElementById('color-status').innerText = '🎯 Toca un punto para capturar';
        document.getElementById('color-status').style.color = '#ff4444';
    }
});

// ==========================================
// 9. FORMAS Y TEXTO (VECTORIAL)
// ==========================================
document.getElementById('tool-shapes').addEventListener('click', () => {
    closeAllTools(); setActiveUI('tool-shapes');
    document.getElementById('tool-shapes-bar').style.display = 'flex';
});
document.getElementById('shape-fill-type').addEventListener('change', (e) => {
    document.getElementById('shape-stroke-container').style.display = e.target.value === 'outline' ? 'flex' : 'none';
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
    textShadowControls.style.display = hasShadow ? 'flex' : 'none';
    if (hasShadow) {
        textShadowColor.value = obj.shadow.color || '#000000';
        textShadowBlur.value = obj.shadow.blur ?? 8;
        textShadowOffset.value = obj.shadow.offsetX ?? 4;
    }

    const isOutline = obj.fill === 'transparent' && !!obj.stroke;
    textFillType.value = isOutline ? 'outline' : 'fill';
    textStrokeContainer.style.display = isOutline ? 'flex' : 'none';
    if (isOutline && obj.strokeWidth) textStrokeWidth.value = obj.strokeWidth;
}

document.getElementById('tool-text').addEventListener('click', () => {
    closeAllTools();
    setActiveUI('tool-text');
    document.getElementById('tool-text-bar').style.display = 'flex';
    syncTextControlsFromActive();
});

textFontFamily.addEventListener('change', () => applyTextStyleToActive(true));
textFontSize.addEventListener('input', () => {
    textSizeVal.textContent = `${textFontSize.value}px`;
    applyTextStyleToActive(false);
});
textFontSize.addEventListener('change', () => applyTextStyleToActive(true));

btnTextBold.addEventListener('click', () => {
    btnTextBold.classList.toggle('active');
    applyTextStyleToActive(true);
});
btnTextItalic.addEventListener('click', () => {
    btnTextItalic.classList.toggle('active');
    applyTextStyleToActive(true);
});

textAlignBtns.forEach(btn => {
    btn.addEventListener('click', () => {
        setActiveTextAlignUI(btn.dataset.align);
        applyTextStyleToActive(true);
    });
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
    textShadowControls.style.display = active ? 'flex' : 'none';
    applyTextStyleToActive(true);
});

[textShadowColor, textShadowBlur, textShadowOffset].forEach(el => {
    el.addEventListener('input', () => applyTextStyleToActive(false));
    el.addEventListener('change', () => applyTextStyleToActive(true));
});

textFillType.addEventListener('change', (e) => {
    textStrokeContainer.style.display = e.target.value === 'outline' ? 'flex' : 'none';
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

function updateCamera() {
    currentZoom = Math.min(Math.max(currentZoom, 0.1), 10);
    workspace.style.transform = `translate(${currentPanX}px, ${currentPanY}px) scale(${currentZoom})`;
    if (infoZoom) infoZoom.textContent = `${Math.round(currentZoom * 100)}%`;
    canvas.calcOffset();
}

function fitCanvasToScreen() {
    const padding = window.innerWidth < 640 ? 24 : 60;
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
window.addEventListener('resize', () => canvas.calcOffset());

// Rueda de ratón en todo el contenedor (funciona incluso con zoom muy alejado)
container.addEventListener('wheel', function (e) {
    e.preventDefault();
    currentZoom *= 0.999 ** e.deltaY;
    updateCamera();
}, { passive: false });

// Gestos táctiles con 2 dedos: Pinch-to-Zoom + Paneo en cualquier modo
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
        else applyGlobalColor("#" + ("000000" + ((p[0] << 16) | (p[1] << 8) | p[2]).toString(16)).slice(-6));
        isEyedropperMode = false;
        canvas.defaultCursor = 'default';
        document.getElementById('color-status').innerText = '🎨 Panel de Color';
        document.getElementById('color-status').style.color = '#00bfff';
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
                document.getElementById('clone-status').innerText = '🖌️ Pintando...';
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
            fill: 'rgba(0,191,255,0.2)', stroke: '#00bfff', strokeWidth: 2,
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
                    if (isLassoMode) { closeAllTools(); setActiveUI('tool-select'); }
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
// 12. GUÍAS MAGNÉTICAS Y VISTA PREVIA DE PINCELES (FIX CRASH)
// ==========================================
const snapZone = 12;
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
        ctx.strokeStyle = '#00bfff';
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
        const radiusColor = showEraserPreview ? '#ff4444' : '#00bfff';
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
        ctx.strokeStyle = 'rgba(0, 191, 255, 0.8)';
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
    if (!obj || obj.type !== 'image') return alert('Selecciona primero una capa de imagen (Foto).');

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
});

// ==========================================
// 14. DUPLICAR RESOLUCIÓN (UPSCALING X2)
// ==========================================
document.getElementById('tool-upscale').addEventListener('click', () => {
    const obj = canvas.getActiveObject();
    if (!obj || obj.type !== 'image') return alert('Selecciona una capa de imagen (Foto).');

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
    isHistoryProcessing = true;

    fabric.Image.fromURL(offscreenCanvas.toDataURL('image/png'), function (newImg) {
        newImg.set({
            left: obj.left, top: obj.top, angle: obj.angle,
            originX: obj.originX, originY: obj.originY,
            name: obj.name.includes('(x2 Res)') ? obj.name : obj.name + ' (x2 Res)',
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
        canvas.renderAll();
    });
});

// ==========================================
// 15. BARRA DE INFORMACIÓN (TAMAÑOS)
// ==========================================
const infoCanvasSize = document.getElementById('info-canvas-size');
const infoLayerSize = document.getElementById('info-layer-size');

function updateInfoBar() {
    infoCanvasSize.textContent = `${Math.round(canvas.width)} x ${Math.round(canvas.height)} px`;
    const activeObj = canvas.getActiveObject();
    if (activeObj && activeObj.name !== 'CropOverlay') {
        infoLayerSize.textContent = `${Math.round(activeObj.width * activeObj.scaleX)} x ${Math.round(activeObj.height * activeObj.scaleY)} px`;
    } else {
        infoLayerSize.textContent = '-';
    }
}

['selection:created', 'selection:updated', 'selection:cleared', 'object:scaling', 'object:modified', 'after:render']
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
            fill: 'rgba(0,191,255,0.2)', stroke: '#00bfff', strokeWidth: 2,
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
// 17 y 18. FILTROS Y AJUSTES EN TIEMPO REAL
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
    if (!obj || obj.type !== 'image') return alert('Selecciona primero una capa de imagen (Foto).');
    closeAllTools();
    setActiveUI('tool-filters');
    document.getElementById('tool-filters-bar').style.display = 'flex';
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

document.getElementById('btn-flip-x').addEventListener('click', () => {
    const obj = canvas.getActiveObject();
    if (obj) { obj.set('flipX', !obj.flipX); canvas.renderAll(); saveHistory(); }
});
document.getElementById('btn-flip-y').addEventListener('click', () => {
    const obj = canvas.getActiveObject();
    if (obj) { obj.set('flipY', !obj.flipY); canvas.renderAll(); saveHistory(); }
});
document.getElementById('btn-rotate-90').addEventListener('click', () => {
    const obj = canvas.getActiveObject();
    if (obj) { obj.rotate((obj.angle || 0) + 90); canvas.renderAll(); saveHistory(); }
});

// ==========================================
// 19. IA: ELIMINAR FONDO
// ==========================================
let aiSegmenter = null;

document.getElementById('tool-ai').addEventListener('click', async () => {
    const obj = canvas.getActiveObject();
    if (!obj || obj.type !== 'image') return alert('Selecciona una capa de imagen (Foto) para quitarle el fondo.');

    const btnAi = document.getElementById('tool-ai');
    const originalHtml = btnAi.innerHTML;

    try {
        btnAi.innerHTML = '<span class="icon">⏳</span> Cargando Motor...';
        btnAi.style.pointerEvents = 'none';
        document.body.style.cursor = 'wait';

        if (!window.transformers) {
            const module = await import('https://cdn.jsdelivr.net/npm/@xenova/transformers@2.16.0');
            module.env.allowLocalModels = false;
            window.transformers = module;
        }
        if (!aiSegmenter) {
            btnAi.innerHTML = '<span class="icon">📦</span> Bajando Modelo...';
            aiSegmenter = await window.transformers.pipeline('image-segmentation', 'Xenova/modnet');
        }

        btnAi.innerHTML = '<span class="icon">🧠</span> Recortando...';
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
        isHistoryProcessing = true;

        fabric.Image.fromURL(tempC.toDataURL('image/png'), function (newImg) {
            newImg.set({
                left: obj.left, top: obj.top,
                scaleX: obj.scaleX, scaleY: obj.scaleY,
                angle: obj.angle,
                originX: obj.originX, originY: obj.originY,
                name: obj.name.includes('(Sin Fondo)') ? obj.name : obj.name + ' (Sin Fondo)'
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
            canvas.renderAll();
        });
    } catch (error) {
        console.error('Error en IA:', error);
        alert('Error al procesar con IA:\n\n' + error.message);
    } finally {
        btnAi.innerHTML = originalHtml;
        btnAi.style.pointerEvents = 'auto';
        document.body.style.cursor = 'default';
    }
});

// ==========================================
// 20. WELCOME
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
        fill: '#a8d8ea',
        width: 200,
        height: 200
    });
    canvas.add(rectBase);
    canvas.setActiveObject(rectBase);
    fitCanvasToScreen();
});