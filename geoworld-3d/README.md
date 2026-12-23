# GeoWorld España 3D — Menú Inicial de Destinos y Opciones + Mundo Abierto Infinito + Clima/Audio Real (100% HTML / CSS / JS)

Aplicación web 3D de mundo abierto continuo sin límites de área separada en módulos independientes por fuente de datos. Funciona haciendo **doble clic en `index.html`**, sin Python ni servidores.

## Novedades en v26 — Menú Inicial de Bienvenida (Selección de Destino y Opciones al Arrancar)

- **Arranque limpio con Menú de Inicio (`#startMenuOverlay`):** Al abrir `index.html`, lo primero que aparece (sobre el cielo atmosférico en vivo sincronizado con tu hora del sistema, sin consumir red ni cargar sectores todavía) es un menú donde eliges a dónde ir y cómo quieres explorar.
- **Selección de destino global:**
  - **Buscador de cualquier lugar del mundo** (Nominatim OSM + respaldo Photon OSM + coordenadas directas) y botón **📍 Mi ubicación** (GPS del navegador).
  - **Tarjetas de destinos destacados** filtrables por categoría (*Todos*, *España*, *Costa y Agua*, *Mundo*, *Recientes* guardados en `localStorage`) con doble clic para entrar directo, además de campos manuales de *Latitud / Longitud*.
- **Opciones configurables antes de entrar:**
  - **Modo de inicio:** *🛰️ Órbita*, *🚶 1ª Persona* (apareciendo en la calle más cercana) o *🚗 Conducir* (directo al volante sobre la calzada OSM).
  - **Hora solar y clima:** Hora real del sistema o manual (`00:00–23:55`), y tiempo en vivo (Open-Meteo) o clima manual (*Despejado*, *Nublado*, *Niebla*, *Lluvia*, *Tormenta*, *Nieve*) con vista previa inmediata del cielo de fondo.
  - **Gráficos, streaming y audio:** Calidad *Alta (2K PBR)* / *Media (1K)*, *Mundo infinito*, *LOD1*, densidad de tráfico/peatones y activación/volumen de **Audio procedural Web Audio API** (desbloqueado automáticamente al pulsar *Explorar Mundo 3D*).
- **Acceso permanente:** Desde la barra superior puedes volver a abrir el menú en cualquier momento con **`☰ Menú`** (con opción *Volver al mapa* si ya hay una zona cargada).
