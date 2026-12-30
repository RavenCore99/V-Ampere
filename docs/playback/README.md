# Verificación del reproductor

[Inicio, Cine y Nocturno CRT](home.jpg) · [Onda PCM e indicadores de frecuencia](audio.jpg)

## Método

Referencia de la rama `V1` en `4ad98fac45ff977f5d71b71fdd8fa7ebb3d292bd`. La suite original pasó en CachyOS. La prueba de interfaz registró 53 muestras de un segundo, CPU media de Electron de 5,13 % y un máximo de 1266 MiB al sumar los conjuntos residentes. Estos datos abarcan acciones de interfaz, transcodificación y reproducción.

En KDE Plasma sobre Wayland, KScreen indicó 1920 × 1080 a 60 Hz y escala 1. El equipo enumera una GeForce GTX 1660 SUPER y una Radeon Renoir. Electron informó `disabled_software` para la composición GPU. El registro de Wayland contiene advertencias de Vulkan y gestión del color. La presencia de dos GPU y la opción `hwdec=auto-safe` no identifican el decodificador utilizado.

Desde la raíz, con dependencias instaladas, ejecutar cada prueba por separado y dejar libre la pantalla. Para repetir la referencia, copiar el script de medición a un checkout de esa revisión y compilar allí.

```bash
npm test
node_modules/.bin/electron scripts/benchmark.cjs
V_AMPERE_VIDEO=1080 node_modules/.bin/electron scripts/benchmark.cjs
```

El [script](../../scripts/benchmark.cjs) genera un FLAC con portada y tres MKV de diez segundos con dos pistas de audio, movimiento, detalle y una franja superior que alterna blanco y negro. Crea un perfil temporal e imprime su ruta. Captura biblioteca, audio, cine, compacto y pantalla completa en claro y oscuro. Mide seis segundos de reproducción después del arranque, en pantalla completa. [Capturas originales](baseline.jpg) y [capturas durante la comparación](adaptive.jpg).

## Resultados

| Ruta | Fuente | Lienzo | Escrituras | Descartes mpv | CPU Electron | CPU auxiliar | Dibujo total | Respuesta máxima del halo |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Base | 1080p24 | 720p | 144 | 0 | 5,71 % | 34,98 % | 45,6 ms | 0,6 ms |
| Base | 1080p60 | 720p | 362 | 0 | 12,91 % | 88,79 % | 114,8 ms | 24,4 ms |
| Base | 2160p24 | 720p | 144 | 0 | 5,76 % | 78,97 % | 43,3 ms | 0,5 ms |
| 1080p forzado | 1080p60 | 1080p | 218 | 142 | 13,26 % | 64,79 % | 133,8 ms | 0,8 ms |
| Automática | 1080p24 | 1080p | 144 | 0 | 8,44 % | 37,15 % | 88,3 ms | 0,8 ms |
| Automática | 1080p60 | 720p | 361 | 0 | 12,11 % | 85,30 % | 110,6 ms | 17,6 ms |
| Automática | 2160p24 | 1080p | 145 | 0 | 9,23 % | 87,11 % | 92,6 ms | 0,8 ms |

[Datos de las nueve corridas](results.json). Cada escritura es una llamada al lienzo. Puede incluir repintados. Los descartes son el incremento de `frame-drop-count` durante el intervalo. El valor inicial figura en `start`. No se midieron los cuadros físicos del monitor. Electron suma `percentCPUUsage` de sus procesos. El auxiliar se mide en tiempo de CPU de un núcleo mediante `/proc`, incluyendo decodificación, escalado y envío. Los porcentajes utilizan denominadores distintos y no deben sumarse.

El dibujo mide tiempo de llamada a `putImageData`. La respuesta mide desde que comienza la escritura de vídeo hasta que el halo supera el umbral de rojo en el centro superior en cuatro transiciones. A 24 fps el máximo aumentó entre 0,2 y 0,3 ms y permaneció dentro del mismo fotograma. A 60 fps el máximo bajó 6,8 ms. La muestra es corta y no mide la latencia física ni aísla por completo el coste del transporte. El caudal de píxeles se calcula como ancho × alto × 4 × fps. A 24 fps pasa de 84,4 a 189,8 MiB/s. A 1080p60 serían 474,6 MiB/s antes de las copias entre procesos.

## Decisiones y límites

- En una sesión Wayland, vídeo local a 23,97–24 fps puede alcanzar 1080p según la superficie y la escala. Se vuelve a 720p si el contador aumenta en cuatro descartes tras activar HD. Se midió directamente 24 fps. Las demás cadencias, la red y las sesiones X11 conservan 720p. `V_AMPERE_VIDEO=720` fuerza la compatibilidad. `1080` y `2160` son opciones de laboratorio que omiten el control automático.
- Se probó la generación de píxeles 3840 × 2160 en el auxiliar y el redimensionamiento en pausa. El monitor solo permite comprobar la presentación hasta 1080p. Queda pendiente una sesión X11 nativa. Transportar una textura OpenGL sin copia requeriría compartir descriptores y sincronizar búferes con Electron. La implementación conserva la salida de software de libmpv.
- El halo mide 16 × 9 puntos de luminancia y 64 segmentos por borde. Conserva la mezcla temporal para cambios suaves y olvida las muestras anteriores al buscar, redimensionar o detectar un corte. La [referencia de Brave](../lighting/README.md) y los [patrones de prueba](../../scripts/palette.mjs) cubren aspectos distintos. Los destellos de pantalla completa aún pueden provocar una respuesta brusca.
- Una extracción de miniatura a tres segundos del MKV 4K tardó 845 ms con FFmpeg a un hilo. La interfaz espera 250 ms, agrupa por intervalos de dos segundos y limita la caché a 32 JPEG del vídeo local. El tiempo y el capítulo se muestran aunque la extracción falle.
- [Historial](../../scripts/history.cjs) verifica una instancia nueva del reproductor y del almacén. [Inicio](../../scripts/home.cjs) arrastra un MKV por Chromium, selecciona capítulos e idiomas, recarga la interfaz con el mismo perfil, reanuda la película y reproduce un álbum. El historial conserva hasta 100 entradas locales, en `history.json` bajo el perfil de Electron.
- **Nocturno CRT** combina el fondo y un único atlas WebP de ImageGen. Juntos ocupan 851 980 bytes. El [manifiesto](../../src/nocturne.ts) organiza 288 fotogramas a 24 fps en un ciclo de 12 s. Incluye reposo, parpadeo, ojos entornados y tres expresiones. La lluvia sigue recorridos precalculados sobre los cuatro cristales. La lámpara, el barrido del CRT y sus reflejos comparten el reloj con la animación del hombro. Con movimiento reducido o la ventana oculta se detiene el dibujo.
- [La prueba de animación](../../scripts/nocturne.cjs) compara la vuelta al primer fotograma y muestrea el rostro, la lluvia y ambas luces. Para renderizar todos los fotogramas y exportar el ciclo a un MP4 temporal, ejecutar `V_AMPERE_PREVIEW=1 node_modules/.bin/electron scripts/nocturne.cjs`. La ruta de salida aparece al arrancar. [Expresiones del pack](expressions.jpg).

## Cierre de la revisión local

`npm test` terminó con código 0. La prueba general de Electron obtuvo 53 muestras, 1232 MiB de pico sumado y 4,77 % de CPU media. Pasaron las seis apariencias, el ecualizador, la exportación, imágenes, controles, cola, capítulos, subtítulos, movimiento reducido y los tonos de 80, 800 y 5000 Hz. La prueba de Inicio comprueba la posición respecto de la pausa confirmada y después espera la confirmación de las pistas.

Se ejecutó `bash install.sh --local` con rutas XDG temporales. La instalación ocupó 325 MiB y el archivo de escritorio pasó `desktop-file-validate`. Se ejecutó la prueba de Inicio contra el Electron, interfaz, código principal y auxiliar instalados. Pasó en Wayland y también mediante `--ozone-platform=x11` bajo XWayland con `V_AMPERE_VIDEO=720`. En XWayland Mesa informó de un error de permisos al abrir `dri_gbm.so`. Esta prueba confirma funcionalidad y no acredita aceleración. Esta primera prueba usó solo rutas temporales.

Tras integrar el pack de lluvia se repitió la instalación local. Se comprobó la igualdad del auxiliar nativo, los archivos de Electron y la compilación de la interfaz con la copia instalada. El lanzador de escritorio pasó la validación y la prueba de Inicio se ejecutó desde el paquete instalado con perfil aislado. El tema registró 300 llamadas a `drawImage` en 1,5 s y 1,1 ms acumulados en esas llamadas. Esta cifra excluye el cálculo de la lluvia, la composición y la presentación en pantalla.
