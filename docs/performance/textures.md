# Texturas compartidas en Linux

La opción de laboratorio mantiene el vídeo en una superficie OpenGL compartida mediante EGL. El proceso nativo de libmpv envía el descriptor DMA-BUF mediante SCM_RIGHTS a un socket privado que crea el proceso principal. Electron importa el plano y entrega un VideoFrame al preload aislado. El renderer dibuja mediante ImageBitmap sobre el Canvas existente. La API [sharedTexture de Electron](https://www.electronjs.org/docs/latest/api/shared-texture) es experimental.

La ruta está desactivada por defecto. Se limita a vídeos locales. Compatibilidad, audio y red conservan su ruta anterior. Si faltan los módulos opcionales, falla la importación o vence la espera de liberación, se conserva o recupera la ruta RGBA. El panel de rendimiento identifica el transporte activo. El prototipo no cambia la configuración global del sistema.

## Ejecución en un equipo de pruebas

Se requieren las dependencias del proyecto y las cabeceras de Node, libepoxy y GBM. Identificar primero el nodo del adaptador de composición. El número asignado por Linux puede cambiar entre equipos y reinicios. Comparar el identificador PCI con Ajustes → Rendimiento → Diagnóstico.

```bash
for d in /sys/class/drm/renderD*; do
  echo "/dev/dri/${d##*/}"
  grep -E '^(DRIVER|PCI_ID)=' "$d/device/uevent"
done
```

En el escritorio de prueba el nodo NVIDIA era `/dev/dri/renderD129`. Sustituir ese valor cuando corresponda. Los comandos siguientes se ejecutan desde el repositorio preparado.

```bash
export AMP_RENDER_NODE=/dev/dri/renderD129
V_AMPERE_TEXTURE=1 npm run build
node_modules/.bin/electron scripts/texture.cjs
V_AMPERE_TEXTURE=1 npm start
```

Al cerrar y volver a iniciar con `npm start` se usa el transporte habitual. El modo de laboratorio no aumenta el límite de resolución de la política estable. Para reproducir el ensayo a 1080p60 se fuerza la misma salida en los dos casos.

```bash
AMP_COMPARE=1 AMP_FAST=1 AMP_CLIP=1080-60 V_AMPERE_VIDEO=1080 \
  AMP_WARMUP=30 AMP_SECONDS=120 AMP_REPEATS=3 \
  node_modules/.bin/electron scripts/benchmark.cjs
```

El benchmark alterna RGBA y DMA-BUF sobre un único archivo, sin recodificar entre pasadas. AMP_FAST omite las capturas iniciales de biblioteca y música. El proceso comprueba el transporte y toma 20 capturas de composición al terminar cada ventana. Se rechaza una captura si menos de cuatro de las seis barras conservan el color esperado. Los objetos móviles del patrón pueden tapar dos barras. Las capturas se hacen fuera del intervalo medido. Las muestras demuestran que se dibuja vídeo en esos instantes. No garantizan la presentación de cada imagen física.

## Límites y propiedad de los recursos

- El auxiliar intenta exportar una textura mediante EGL_MESA_image_dma_buf_export. Si falta la extensión o falla la asignación, puede reservar un plano ARGB8888 en GBM e importarlo en OpenGL con EGL_EXT_image_dma_buf_import_modifiers y GL_OES_EGL_image. Ambas rutas requieren un plano ARGB8888 o ABGR8888. Transmite paso de línea, desplazamiento y modificador de 64 bits sin convertirlo a un número JS de precisión limitada. Se rechazan otros formatos. La salida es SDR de 8 bits.
- El adaptador nativo recibe el descriptor con cierre automático al ejecutar otro proceso. El proceso principal cierra su copia tras enviarla a Electron. El preload cierra el bitmap y el VideoFrame y libera la referencia importada. La siguiente escritura depende de la liberación de referencias de Electron. Se mantiene un solo envío pendiente.
- Las cuatro superficies se rotan porque reutilizar inmediatamente una única superficie produjo imágenes negras en el compositor incluso con muestras del halo válidas. Cada superficie se reasigna al cambiar de tamaño. Cuatro texturas RGBA8 de 1920 × 1080 representan unos 31,6 MiB antes de alineación y búferes internos. El proceso nativo y el compositor pueden consumir memoria adicional.
- El halo recibe una muestra de 192 × 108 con filtrado lineal. Son 82 944 bytes frente a 8 294 400 de un cuadro RGBA a 1080p. El valor de bytes del benchmark mide los píxeles transferidos a JS, sin descriptores ni tráfico interno de la GPU. La muestra mantiene el análisis de bordes, bandas negras, títulos y luminancia con menor precisión espacial. La captura PNG lee el Canvas a resolución completa solo bajo demanda.
- La selección de decodificador sigue en manos de libmpv. Hay que registrar tanto el transporte como el decodificador. Un cambio de nvdec-copy a nvdec también contribuye al coste total. La comparación mide la ruta completa y no permite aislar el porcentaje debido exclusivamente al transporte.

## Validación en el escritorio

CachyOS Wayland, Ryzen 5 4600G, GeForce GTX 1660 SUPER, controlador 620.85.02, Electron 43.10.1. Se utilizó el nodo renderD129 de NVIDIA. El ensayo no establece compatibilidad con la GTX 1050 de la Legion.

Para evitar que un cambio de pantalla completa altere el tamaño de la prueba, la variante `AMP_WINDOWED=1` mantiene la ventana normal y solicita un destino de 1920 × 1080 al reproductor cuando se usa `V_AMPERE_VIDEO=1080`. El lienzo tiene esa resolución en las dos rutas. La caja CSS de presentación mide 1254 × 699. No se midió la presentación física a pantalla completa.

### Resultado sostenido a 1080p60

[Seis mediciones completas](texture-sustained.jsonl) de H.264 SDR con audio sintético silencioso y salida de audio nula. Cada par alternó RGBA y DMA-BUF con 30 s de calentamiento y 120 s medidos por ruta. Tras reinicios del entorno se regeneró el patrón con los mismos parámetros y se repitieron los pares interrumpidos. Solo se incluyeron pares completos. Cada par utilizó el mismo archivo para los dos transportes.

| Par | CPU RGBA → DMA-BUF (s/s) | Reducción | Dibujos/s | Descartes | p99 (ms) |
| --- | --- | ---: | --- | --- | --- |
| 1 | 2,300 → 0,612 | 73,38 % | 38,30 → 60,00 | 2604 → 0 | 35,4 → 17,6 |
| 2 | 2,315 → 0,638 | 72,42 % | 38,90 → 60,00 | 2531 → 0 | 35,3 → 17,4 |
| 3 | 2,302 → 0,579 | 74,87 % | 38,75 → 60,00 | 2552 → 0 | 35,3 → 17,8 |

**La CPU agregada bajó un 73,55 %** al pasar de 2,306 a 0,610 s/s. Se registraron 21 600 dibujos de la candidata y cero descartes. En las 120 capturas de composición se reconocieron al menos cinco barras. El RSS final del auxiliar subió de unos 369 a 493–495 MiB. Los máximos de respuesta del halo de la candidata fueron de 17,6 a 18,3 ms. Estas mediciones no prueban sincronía audiovisual física ni menor consumo energético.

Se supera el objetivo de CPU en el escritorio. Se mantiene la activación explícita hasta verificar otros equipos, fidelidad en contenido real, energía y sincronía. Para repetir la serie añadir `AMP_WINDOWED=1` al comando de comparación anterior. Se puede continuar desde un índice con `AMP_FIRST_RUN` y ajustar `AMP_REPEATS` al número de pares restantes.

### Comprobaciones rápidas

[Serie de tres pares](texture-1080.jsonl) con calentamiento de 3 s y muestras de 8 s. La CPU suma segundos de procesador por segundo transcurrido de todos los procesos observados.

| Métrica | RGBA con nvdec-copy | DMA-BUF con nvdec |
| --- | ---: | ---: |
| CPU media (s/s) | 2,324 | 0,636 |
| Dibujos/s | 38,94–39,11 | 59,97–60,10 |
| Descartes acumulados | 503 | 0 |
| Intervalo p99 (ms) | 34,5–35,5 | 17,6–18,4 |
| RSS del auxiliar al final (MiB) | 365–367 | 495–496 |

Reducción de CPU del 72,63 % en esta serie. Las 120 capturas de composición conservaron al menos cinco de seis barras reconocibles. El coste de memoria del auxiliar aumenta unos 130 MiB. El halo sintético respondió en aproximadamente 17 ms en varios cortes de la candidata. Las medidas de energía, sincronía física y VRAM de NVIDIA quedan pendientes.

En [dos pares adicionales](texture-window.jsonl), a 1243 × 699 de lienzo, ambas rutas alcanzaron unos 60 dibujos/s sin descartes y la CPU bajó un 70,82 %. Se excluyó el primer par porque el tamaño cambió entre pasadas. El informe rechaza comparaciones con dimensiones distintas.

La prueba de imagen estática a 1280 × 720 obtuvo una diferencia media absoluta de 0,381 niveles por canal RGB sobre 255 entre PNG de barras SMPTE. Diez valores de canal difirieron en más de 30 niveles. Se verificaron opacidad, presencia de subtítulos en el PNG, búsqueda, pausa, avance de un cuadro, halo, modo compacto, recuperación con nodo inexistente y Compatibilidad. Esta prueba no cubre HDR, perfiles de 10 bits ni todos los algoritmos de escalado.

Los informes se recalculan desde los datos guardados con estos comandos.

```bash
node scripts/texture-report.cjs docs/performance/texture-sustained.jsonl
node scripts/texture-report.cjs docs/performance/texture-1080.jsonl
node scripts/texture-report.cjs docs/performance/texture-window.jsonl
```

### Prueba en otra instalación de CachyOS

El [instalador experimental](../install.md#test-the-experimental-linux-texture-backend) habilita la ruta de prueba para la versión instalada. Al abrir un vídeo local se busca el nodo DRM del adaptador que usa Electron. La ruta RGBA queda disponible si hay ambigüedad. El diagnóstico muestra el nodo de renderizado de la textura, que puede diferir del dispositivo del decodificador.

Cuando falla DMA-BUF y la ruta RGBA consigue reproducir, se evita el reintento de texturas durante 24 horas para la misma familia de contenido y entorno. Las reproducciones posteriores por RGBA no prolongan ese plazo. Restablecer detección vacía la caché. La preferencia Compatibilidad sigue disponible.

Para obtener la serie local, usar [la prueba integrada](../install.md#compare-both-routes-on-the-laptop). El resultado incluye la revisión de la instalación remota y tres muestras de memoria RSS por proceso. Los informes se conservan localmente al cerrar el perfil temporal.


### Legion con corriente · revisión `a159585`

CachyOS en Wayland, escala 1, i5-7300HQ, Intel i915 y NVIDIA 580.196.11. Electron usó el adaptador NVIDIA. La primera ventana estable de 8,01 s con H.264 1080p60, lienzo 1920 × 1080 y área visible 1254 × 699 registró 157 dibujos (19,6/s), 319 descartes, p95 de 81,3 ms y p99 de 101,5 ms. RGBA con nvdec-copy consumió 1,496 s de CPU por segundo y transfirió unos 162,6 MB/s a JS.

La segunda pasada recuperó RGBA. El registro anterior no permite determinar la etapa que falló. Falta una pareja válida para calcular el ahorro. En la siguiente prueba, revisar `DMA-BUF node`, `Texture device` y `EGL export` o `GBM import` en benchmark.log. Una recuperación durante el calentamiento detiene la comparación y guarda el diagnóstico en fallback.json. El resumen conserva el error sin computar un ahorro. Para investigar otro adaptador en una prueba aparte se puede definir `AMP_RENDER_NODE` con el nodo verificado previamente.

### Segunda prueba de la Legion con corriente · revisión `8ee46e1`

Con la misma configuración, RGBA con nvdec-copy dibujó 195 cuadros en 8,01 s (24,34/s), con 284 descartes, 1,630 s de CPU por segundo, p95 de 50,3 ms y p99 de 54,1 ms. El intento de DMA-BUF abrió el nodo NVIDIA y falló en `eglInitialize` con `0x3001` antes de seleccionar exportación o importación. El reproductor recuperó RGBA. Los dos informes contienen solo muestras estables. La diferencia de cadencia entre ellas no mide el efecto de GBM.

El auxiliar ahora intenta inicializar EGL mediante EGLDevice si la plataforma GBM falla. Verifica el nodo DRM o la correspondencia en sysfs antes de aceptar una tarjeta. Si no encuentra la GPU solicitada, se mantiene la recuperación por RGBA. El registro `DMA-BUF EGLDevice` indica el intento y `Texture device` confirma el contexto. El diagnóstico de CachyOS guarda las versiones de paquetes gráficos en graphics.txt. La ausencia de una variante del controlador es normal si está instalada la otra.

En escritorio con NVIDIA 620.85.02 y `AMP_TEST_EGL_DEVICE=1`, un par de 8 s tras 3 s de calentamiento registró 2,297 → 0,626 s de CPU por segundo (−72,74 %), 38,60 → 59,995 dibujos/s y 172 → 0 descartes con exportación EGL. La combinación de EGLDevice e importación GBM pasó además la prueba visual. Falta verificar ambas vías en la Legion.

### Comprobación corta de importación GBM en escritorio

Con `AMP_TEST_GBM_IMPORT=1`, una pareja de 5 s tras 2 s de calentamiento a 1080p60 pasó de 2,337 a 0,624 s de CPU por segundo (−73,30 %), de 39,14 a 59,99 dibujos/s y de 106 a cero descartes. Una segunda pareja con el diagnóstico actualizado alcanzó 59,98 dibujos/s, cero descartes y un ahorro del 73,78 %. La prueba visual comprobó colores, opacidad, captura, subtítulos, halo y recuperación. Quedan pendientes las series largas de GBM y la verificación física en la Legion.

### Tercera prueba de la Legion con corriente · revisión `d3339cc`

El auxiliar seleccionó la GPU NVIDIA con controlador 580.196.11. Tanto GBM como EGLDevice devolvieron `0x3001` en eglInitialize. El registro de Mesa indica que no pudo crear la pantalla DRI2. No basta para atribuir la causa a un paquete. La recuperación siguió funcionando. En los 8,005 s de referencia, RGBA dibujó 187 cuadros (23,36/s), descartó 295 y consumió 1,646 s de CPU por segundo. No se obtuvo una pareja acelerada.

La siguiente entrega prioriza la [ruta estable con memoria compartida](README.md). Su comparación integrada es la predeterminada. Para reproducir las pruebas de esta página en una instalación experimental hay que añadir `quick texture` o `full texture` al comando del informe.
