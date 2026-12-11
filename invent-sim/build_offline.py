from pathlib import Path
import re

ROOT = Path(__file__).parent
OUTPUT = ROOT / "inventlab-offline.html"

# Orden de carga respetando dependencias (de módulos base a main.js)
JS_FILES = [
    "src/core/Materials.js",
    "src/core/World.js",
    "src/core/PrefabManager.js",
    "src/solvers/PhysicsEngine.js",
    "src/solvers/CircuitMNA.js",
    "src/solvers/Magnetism.js",
    "src/solvers/FluidPBF.js",
    "src/render/Camera.js",
    "src/render/Renderer2D.js",
    "src/render/Oscilloscope.js",
    "src/tools/Blueprints.js",
    "src/tools/ToolManager.js",
    "src/main.js",
]

IMPORT_RE = re.compile(
    r"^\s*import\s+(?:[\w*\s{},]+)\s+from\s+['\"][^'\"]+['\"];?\s*$",
    re.MULTILINE,
)
EXPORT_RE = re.compile(
    r"^\s*export\s+(?:default\s+)?(?=(?:const|let|var|function|async\s+function|class)\b)",
    re.MULTILINE,
)


def strip_esm(code: str) -> str:
    code = IMPORT_RE.sub("", code)
    code = EXPORT_RE.sub("", code)
    # Evitar avisos del Service Worker al abrir por file://
    code = code.replace(
        "'serviceWorker' in navigator",
        "location.protocol !== 'file:' && 'serviceWorker' in navigator",
    )
    return code.strip()


def build() -> None:
    html = (ROOT / "index.html").read_text(encoding="utf-8")
    css = (ROOT / "css/styles.css").read_text(encoding="utf-8")

    chunks = []
    included = []
    for rel_path in JS_FILES:
        file_path = ROOT / rel_path
        if not file_path.exists():
            continue
        raw = file_path.read_text(encoding="utf-8")
        cleaned = strip_esm(raw)
        chunks.append(f"// ===== {rel_path} =====\n{cleaned}")
        included.append(rel_path)

    # Envolver todo en un bloque aislado y proteger cierres </script>
    bundle_js = "(() => {\n" + "\n\n".join(chunks) + "\n})();"
    bundle_js = bundle_js.replace("</script>", "<\\/script>")

    # 1. Quitar manifest (en file:// genera error CORS en consola)
    html = re.sub(r"<link\s+[^>]*rel=['\"]manifest['\"][^>]*/?>\s*", "", html)

    # 2. Incrustar CSS en línea
    html = re.sub(
        r"<link\s+[^>]*href=['\"]\./css/styles\.css['\"][^>]*/?>",
        lambda _: f"<style>\n{css}\n</style>",
        html,
    )

    # 3. Reemplazar el script modular por el bundle clásico
    html = re.sub(
        r"<script\s+type=['\"]module['\"]\s+src=['\"]\./src/main\.js['\"]\s*>\s*</script>",
        lambda _: f"<script>\n{bundle_js}\n</script>",
        html,
    )

    OUTPUT.write_text(html, encoding="utf-8")
    print(f"Generado: {OUTPUT.name} ({OUTPUT.stat().st_size / 1024:.1f} KB)")
    print(f"Módulos incluidos ({len(included)}): {', '.join(included)}")


if __name__ == "__main__":
    build()