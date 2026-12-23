# GeoWorld España 3D — Audio Procedural Web Audio API + Clima y Hora Real + Mundo Abierto Infinito (100% HTML / CSS / JS)

Aplicación web 3D de mundo abierto continuo sin límites de área separada en módulos independientes por fuente de datos. Funciona haciendo **doble clic en `index.html`**, sin Python ni servidores.

## Novedades en v25 — Motor de Audio Procedural 100% Web Audio API (`js/world/audioEngine.js`)

- **Cero archivos MP3/WAV externos:** Todo el sonido se sintetiza en vivo en el navegador usando osciladores, ruido blanco/rosa/marrón, filtros dinámicos y un compresor limitador maestro (compatible directo con doble clic `file://`).
- **Clima en vivo sincronizado con Open-Meteo:**
  - **Viento dinámico:** Ruido rosa filtrado con ráfagas orgánicas que escala con la velocidad real del viento y la altitud de la cámara.
  - **Lluvia bicapa:** Lavado ambiental + chisporroteo agudo de gotas según intensidad de lluvia real (se amortigua de forma realista al entrar en la cabina del coche).
  - **Truenos físicos:** Se disparan con retardo realista (`0.3–1.7 s`) tras cada relámpago de tormenta eléctrica con retumbo sub-grave y eco rodante.
- **Olas en la costa y ríos (`sectorStreamer.queryWaterProximity`):**
  - **Oleaje costero rítmico:** Ciclo natural de ola/resaca (~7.5 s) que aumenta al acercarte al mar o la playa y se atenúa al alejarte o ganar altura.
  - **Murmullo de ríos y lagos:** Sonido continuo suave al caminar junto al cauce.
- **Vehículo y 1ª Persona:**
  - **Motor multi-oscilador por RPM:** Fundamental + sub-armónico grave + armónico agudo con filtro dinámico, cambio de marcha, silbido de **turbo (`Shift`)**, chirrido de **derrape (`Espacio`)**, **claxon bitono europeo (`H`)** y golpes de **colisión** contra muros, árboles/rocas u otros coches.
  - **Pasos y aterrizaje:** Sincronizados con la zancada en 1ª persona con timbre distinto para **asfalto**, **arena de playa**, **agua** y **arbustos**.
- **Controles instantáneos:** Botón `🔊 Audio` / `🔇 Silencio` en barra superior y HUD 1ªP, atajo de teclado **`M`** y deslizador de **Volumen** en el panel *Entorno*.
