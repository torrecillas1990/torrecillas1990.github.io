# GeoWorld España 3D — Clima Físico Dinámico sobre Terreno y Calzadas (v38) (100% HTML / CSS / JS)

Aplicación web 3D de mundo abierto continuo sin límites de área separada en módulos independientes por fuente de datos. Funciona haciendo **doble clic en `index.html`**, sin Python ni servidores.

## Novedades en v38 — Charcos, Hidroplaneo, Nieve por Altura y Superficies Resbaladizas

- **Nuevo módulo compartido `js/world/surfaceWeather.js`:** Paridad matemática entre los *shaders* GLSL (GPU) y la física JS (CPU) usando ruido determinista, concavidad del terreno (`localLow`), pendiente, orientación norte y cota absoluta (`elevMin/elevMax` + gradiente térmico `-0.0065 °C/m`).
- **Lluvia y charcos reflectantes (`terrainBuilder.js`, `streetBuilder.js`):** Los charcos se acumulan en zonas llanas, hondonadas y cotas bajas con reflejo Fresnel del cielo y ondas concéntricas de gotas animadas.
- **Nieve con formas variadas y hielo negro (`terrainBuilder.js`, `streetBuilder.js`):** Ventisqueros alineados al viento con elevación 3D suave fuera de calzadas, mayor espesor en cotas altas y laderas norte, espolvoreado en rocas 3D, bancos de nieve en bordillos y rodadas de aguanieve/hielo negro en las calles.
- **Física de coche y peatón reactiva (`vehicleController.js`, `fpsController.js`, `audioEngine.js`):**
  - En **coche**: hidroplaneo progresivo en charcos a alta velocidad (> ~27 km/h), tirón asimétrico entre rueda delantera izq./der., mayor derrape y frenada larga en nieve/hielo, resistencia en nieve profunda y salpicaduras de agua/estela blanca de nieve.
  - **A pie**: menor fricción e inercia larga sobre hielo y nieve, velocidad reducida en nieve profunda, deslizamiento cuesta abajo en laderas heladas y sonidos de pisada diferenciados (`snow`, `ice`, `water`).
- **Indicador `#fpsSurfacePill` en HUD (`fpsHud.js`, `index.html`, `css/styles.css`):** Muestra el estado de adherencia bajo tus pies o neumáticos (*Mojado*, *Charco*, *Charco · Hidroplaneo*, *Nieve*, *Nieve profunda*, *Hielo resbaladizo*).
