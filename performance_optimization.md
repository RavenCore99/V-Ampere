# V-Ampere · Plan de optimización y aceleración automática

**Estado** · Mejoras de la ruta estable implementadas. Validación física de energía, presentación y estabilidad de la Legion pendiente. Ver [protocolo y resultados de escritorio](docs/performance/README.md). Referencia inicial de `V1` en `7774fc0`. Complementa [features_improvements.md](features_improvements.md).

**Objetivo** · Reducir el trabajo de CPU y GPU y el consumo energético manteniendo el detalle de la imagen, la fluidez, las animaciones, la estética y las funciones de reproducción. Una misma instalación debe adaptarse al equipo sin exigir al usuario que elija una GPU.

**Decisión principal** · El modo **Automático** elegirá la ruta de reproducción que entregue la misma calidad con menor coste comprobado. Si ninguna alternativa supera la referencia, conservará la ruta estable y explicará el motivo en el diagnóstico.

### Entrega consolidada

- **Vídeo** · La instalación normal usa RGBA con memoria compartida en Linux y vuelve a la tubería si falta espacio o soporte. Mantiene la resolución de destino, la opacidad y el muestreo completo del halo. [Resultados y método](docs/performance/README.md).
- **Audio** · El indicador de volumen de vídeo local toma el nivel después del ecualizador en libmpv. La música mantiene el PCM para el visualizador. Compatibilidad conserva la ruta anterior.
- **Interfaz** · Galerías, cola, fondos y visualizador reutilizan el trabajo mientras solo avanza el reloj. La pausa reduce los avisos repetidos y al minimizar se suspende el dibujo.
- **Legion** · Tres informes con corriente confirmaron `nvdec-copy` y la recuperación por RGBA. La revisión `d3339cc` falló en las dos inicializaciones EGL. Se cierra esa línea de pruebas en la Legion hasta que cambie el entorno o haya evidencia nueva. No se requiere activar el laboratorio para recibir las mejoras.
- **Criterio de cierre** · El estado de cada prueba distingue los resultados del escritorio de la validación de destino. Un aumento de dibujos por segundo con la misma CPU no cuenta como un ahorro del 20 %.

## 1. Punto de partida

Equipo prioritario de prueba · Lenovo Legion Y520-15IKBN con CachyOS, Intel Core i5 de séptima generación, GTX 1050 de 4 GB y 16 GB de RAM. Durante vídeo se reportaron 70–100 % de CPU, unos 75 °C en CPU, 45 % de GPU y más de 50 °C en GPU. Los informes identifican un i5-7300HQ, Intel i915 y NVIDIA 580.196.11 en Wayland, H.264 1080p60 y un área visible de 1254 × 699. En la tercera prueba los procesos principal y de interfaz sumaron 1,081 de los 1,646 segundos de CPU por segundo real.

| Hallazgo inicial | Qué conviene medir |
| --- | --- |
| [Motor nativo](native/player.cpp) solicita `hwdec=auto-safe`, usa la salida de software de libmpv y recorre los píxeles para fijar el alfa. | Decodificador efectivo, conversión, escalado, escritura del alfa y tiempo de envío por separado. |
| [Proceso principal](electron/player.cjs) recibe fotogramas completos y [React](src/main.tsx) los presenta con `putImageData`. Existe confirmación por fotograma. | Bytes por segundo, copias, memoria temporal, esperas y tiempo hasta la presentación. |
| [Monitor de audio](electron/audio.cjs) inicia FFmpeg para el análisis PCM de archivos con audio, incluidos vídeos. | Coste del segundo decodificador y consumidores reales de cada señal, incluido el indicador de volumen. |
| [Halo](src/ambient.ts) ya usa muestras dispersas, reutiliza búferes y limita el cálculo normal a 30 Hz. [Nocturno CRT](src/nocturne.ts) tiene un ciclo propio. | Separar el coste de muestreo del desenfoque, la composición y el trabajo de capas ocultas. |

Las [mediciones históricas](docs/playback/README.md) corresponden a otro equipo y otra revisión. Repetirlas en ambos equipos. La resolución del archivo, la del lienzo y la de la pantalla se registrarán por separado. La ruta actual puede presentar una fuente 1080p60 a 720p. Esa ejecución sirve como referencia de compatibilidad, nunca como prueba de calidad 1080p.

## 2. Contrato visual y funcional

- Conservar resolución útil, relación de aspecto, nitidez, rango de color, sincronía audiovisual y cadencia del contenido. No introducir topes automáticos de resolución o FPS para mejorar una gráfica de consumo.
- Mantener el halo en los cuatro bordes y en la barra, la detección de cortes y bandas negras, la iluminación de portada sin wallpaper en el visualizador y las seis apariencias.
- Conservar el ciclo de Nocturno CRT de 288 fotogramas en 12 s, la lluvia, las expresiones y las luces. Mantener la respuesta de la esfera y las ondas a las tres bandas, la desaceleración de 2,4 s y el retorno de 1,2 s.
- Mantener los fundidos de 280 ms, el crossfade de audio de 0 a 12 s, el ecualizador, los subtítulos, capítulos, selección de pistas, avance por fotograma, capturas, búsqueda, historial y reproducción de red.
- Proteger las transiciones de vídeo e imágenes, el editor, los paneles laterales, la barra que se oculta tras 3 s, el modo compacto, la pantalla completa y la preferencia de movimiento reducido.
- Batería, temperatura y carga pueden influir en la elección entre rutas equivalentes. No autorizan a desactivar efectos, forzar otra GPU del sistema o cambiar la configuración de energía del usuario.

## 3. Cómo decidirá el modo Automático

| Momento | Decisión | Si faltan datos o algo falla |
| --- | --- | --- |
| Inicio | Detectar CPU, GPU visibles, controladores, sesión Wayland/X11, escala, pantalla, adaptador de composición de Electron y estado de aceleración. Consultas locales ligeras y asíncronas. | Mostrar «desconocido» para cada dato ausente. Arrancar sin bloquear la interfaz. |
| Apertura | Identificar códec, perfil, profundidad de bits, resolución, FPS y destino de presentación. Construir candidatos compatibles con ese archivo. | Probar la ruta estable si no hay un candidato verificado. |
| Primeros segundos | Confirmar en libmpv el decodificador activo. Comprobar dónde se renderiza y si hay descargas a RAM o transferencias entre GPU. | Si solo se conoce la aceleración solicitada, marcarla como pendiente de confirmar. |
| Reproducción | Vigilar tiempos de cuadro, descartes, sincronía y coste. Conservar la ruta mientras cumpla el contrato. | Recuperar la ruta estable ante error. Para variaciones de carga, exigir varias ventanas consecutivas y evitar alternancias. |
| Cambio de entorno | Invalidar resultados afectados por cambios de controlador, versión del motor, GPU, monitor, escala o sesión. | Volver a evaluar al siguiente inicio de pista o en un punto seguro. |

**Selección en equipos híbridos**

1. Evaluar VA-API en Intel o AMD y NVDEC en NVIDIA cuando estén disponibles y sean compatibles con el contenido. Incluir decodificación por CPU y presentación de software como referencias. Registrar por separado decodificación, renderizado y composición.
2. Priorizar primero calidad y estabilidad. Después comparar energía por minuto y tiempo de CPU por segundo reproducido. Si el consumo energético no está disponible, registrar esa limitación y usar CPU y tiempos de cuadro como indicadores parciales.
3. En la Legion, comprobar si la integrada puede reproducir y presentar el vídeo sin despertar la dedicada. Comparar con NVIDIA incluyendo el coste de mover imágenes entre adaptadores. Evitar pruebas que activen ambas GPU en cada inicio.
4. Guardar localmente la última ruta válida por entorno y familia de contenido. Incluir versión del algoritmo y caducidad. No persistir rutas de archivos, títulos ni identificadores personales en la caché de rendimiento.
5. Ante un fallo de inicialización, pantalla negra confirmada o pérdida de dispositivo, abandonar el candidato, evitar reintentos en bucle y recuperar posición, volumen, pausa, pistas, subtítulos, velocidad y cola. Para una fuente no buscable, evitar reinicios especulativos durante la reproducción.

**Interfaz prevista** · En Ajustes → Rendimiento, ofrecer **Automático** y **Compatibilidad**, un botón para restablecer la detección y un diagnóstico desplegable con ruta activa, motivo de selección, resolución real y métricas disponibles. Mantener el diagnóstico fuera de la vista de reproducción. Respetar las opciones de laboratorio existentes de `V_AMPERE_VIDEO`.

## 4. Entregas

### Entrega 1 · Medir antes de cambiar el motor

**Archivos** · [scripts/benchmark.cjs](scripts/benchmark.cjs), [native/player.cpp](native/player.cpp), [electron/player.cjs](electron/player.cjs), [electron/main.cjs](electron/main.cjs). Crear `docs/performance/README.md` y resultados por equipo.

- [x] Capturar referencias cortas de RGBA en la [Legion](docs/performance/textures.md) y el [escritorio](docs/performance/README.md). El diagnóstico ya registra el perfil energético cuando el sistema lo expone.
- [ ] Completar las series sostenidas, incluida la referencia de la Legion con batería.
- [x] Medir Electron por proceso, auxiliar nativo y FFmpeg. Normalizar CPU en segundos de CPU por segundo real y documentar la diferencia respecto al porcentaje total del sistema. No sumar porcentajes con bases distintas.
- [ ] Registrar tiempos de decodificación, escalado, transferencia, composición y presentación cuando puedan medirse. Diferenciar fotogramas decodificados, enviados, dibujados, presentados y descartados.
- [ ] Registrar RAM, VRAM, actividad de decodificación y composición, potencia y temperatura cuando haya contadores disponibles. Comparar con mpv independiente usando el mismo archivo, salida y tamaño.
- [ ] Medir el coste del propio diagnóstico. Desactivar trazas detalladas fuera de las pruebas.

**Aceptación** · Tabla reproducible por equipo con el coste dominante identificado o marcado como pendiente. El dibujo en Canvas por sí solo no demuestra presentación física.

### Entrega 2 · Eliminar trabajo que no llega al usuario

**Archivos** · [electron/audio.cjs](electron/audio.cjs), [electron/player.cjs](electron/player.cjs), [src/AudioLight.tsx](src/AudioLight.tsx), [src/Wallpaper.tsx](src/Wallpaper.tsx), [src/main.tsx](src/main.tsx), [native/player.cpp](native/player.cpp).

- [x] Inventariar cada consumidor del PCM. Detener el análisis de señales sin consumidores. Cuando solo se necesite el nivel del altavoz, evaluar una medición ligera del audio ya decodificado.
- [x] Sustituir el análisis PCM durante vídeo local por el nivel RMS de libmpv cuando esté disponible. Validar el nivel antes y después de aplicar −6 dB.
- [ ] Probar una toma de muestras del flujo de reproducción para la esfera y las ondas. Validar temporización, volumen, ecualización, cambio de pista y crossfade antes de sustituir FFmpeg. Mantener la alternativa actual si no hay equivalencia.
- [ ] Suspender dibujos y cálculos ocultos al minimizar, cambiar de vista o dejar de mostrar una capa. Conservar el audio, el historial, la cola y cualquier salida visible. Reanudar desde el reloj multimedia sin ráfagas de trabajo acumulado.
- [x] Medir y sustituir el sondeo nativo cada 5 ms por avisos de eventos y temporizadores según necesidad. Respetar las rampas de volumen y la respuesta a comandos.
- [x] Aislar actualizaciones de tiempo y estadísticas para evitar renderizados de listas, portada y paneles que no cambiaron.

**Aceptación** · Menos trabajo en pausa, segundo plano y vídeo. Al restaurar la ventana, imagen, halo, controles y audio permanecen sincronizados. Ningún proceso auxiliar huérfano tras detener o cambiar de pista.

### Entrega 3 · Detectar y verificar la aceleración

**Archivos** · Crear `electron/performance.cjs`, `src/PerformanceSettings.tsx` y `scripts/performance.cjs`. Integrar en [electron/preload.cjs](electron/preload.cjs), [src/desktop.ts](src/desktop.ts), [src/main.tsx](src/main.tsx), [native/player.cpp](native/player.cpp) y [electron/player.cjs](electron/player.cjs).

- [ ] Implementar la tabla de decisiones del apartado 3 con pruebas de GPU única, híbrida, controlador ausente, códec incompatible y aceleración que falla al abrir.
- [x] Comparar la capacidad anunciada con la ruta efectiva. Si el sistema no permite identificar el dispositivo exacto, conservar la incertidumbre en el diagnóstico.
- [x] Añadir caché invalidable, registro local de fallos por candidato y recuperación manual a Compatibilidad. Evitar permisos elevados y cambios globales en controladores.
- [ ] Probar cambios de pantalla, suspensión y reanudación, alimentación y pérdida de dispositivo. Evitar reconstruir el reproductor durante una transición de audio.

**Aceptación** · La aplicación explica la ruta elegida y recupera la reproducción cuando una alternativa falla. Un modelo de GPU detectado nunca basta para declarar que el vídeo está acelerado.

### Entrega 4 · Reducir el transporte de fotogramas completos

**Prototipo de laboratorio** · [EGL y DMA-BUF en Linux](docs/performance/textures.md). En tres pares de 120 s a 1080p60 en el escritorio, la CPU bajó un 73,55 % con cero descartes de la candidata. El selector automático sigue con la ruta estable. La activación exige verificar los umbrales del apartado 5 para cada equipo.

**Archivos** · [native/player.cpp](native/player.cpp), [scripts/native.sh](scripts/native.sh), [electron/player.cjs](electron/player.cjs), [electron/preload.cjs](electron/preload.cjs), [src/main.tsx](src/main.tsx), [src/ambient.ts](src/ambient.ts).

- [x] Eliminar el envío por tubería del cuadro completo en la ruta estable y transferir el ArrayBuffer al mundo de la aplicación. Verificar igualdad byte a byte con la referencia a 1920 × 1080.
- [ ] Comparar por separado el coste de conversión de color, recorrido del canal alfa, copias entre procesos y subida al lienzo. Conservar el límite de fotogramas en vuelo.
- [x] Optimizar la ruta actual con reutilización segura de memoria. Eliminar recorridos de píxeles solo después de verificar opacidad, capturas y colores.
- [x] Prototipar en aislamiento una superficie acelerada de libmpv y transferencia de texturas compatible con la versión de Electron y Linux. Verificar formatos, sincronización, propiedad de búferes, escalado y liberación de recursos. No asumir que compartir texturas sin copias será viable en todos los controladores.
- [x] Obtener el halo de una muestra reducida de bordes y luminancia, evitando leer el fotograma completo desde la GPU en cada cuadro. Mantener capturas de resolución completa bajo demanda y la misma composición de subtítulos.
- [x] Comparar ambas rutas a igual resolución y FPS. Si el prototipo requiere lecturas completas continuas, rompe la composición o empeora la fluidez, dejarlo experimental y publicar únicamente las mejoras ya validadas.

**Aceptación** · La ruta candidata supera los criterios del apartado 5 y conserva los controles superpuestos, la iluminación, el avance por fotograma y las capturas. La ruta anterior sigue disponible.

### Entrega 5 · Validación visual, instalación y recuperación

**Prueba en destino** · La [instalación experimental](docs/install.md#test-the-experimental-linux-texture-backend) incluye una comparación reproducible con perfil aislado y registro de memoria al inicio, después del calentamiento y al final. La [primera prueba de la Legion con corriente](docs/performance/textures.md#legion-con-corriente--revisión-a159585) midió 19,6 dibujos/s y 319 descartes en 8 s con RGBA. DMA-BUF volvió a RGBA. Falta medir una pareja válida antes de evaluar la meta del 20 %.

- [x] Añadir importación GBM cuando no se pueda exportar la textura por EGL y verificar en escritorio que la recuperación quede fuera de la comparación.
- [x] Localizar el fallo de la segunda prueba en la Legion (NVIDIA 580.196.11, `eglInitialize`, `0x3001`). Añadir inicialización alternativa por EGLDevice en la misma GPU y probarla en escritorio.
- [x] Verificar EGLDevice en la Legion. Resultado negativo antes del intercambio de imágenes. Conservar DMA-BUF como opción experimental.
- [ ] Validar la nueva ruta estable en la Legion con corriente y batería en una sesión consolidada.

**Archivos** · [scripts/smoke.cjs](scripts/smoke.cjs), [scripts/home.cjs](scripts/home.cjs), [scripts/images.cjs](scripts/images.cjs), [scripts/nocturne.cjs](scripts/nocturne.cjs), [scripts/crossfade.cjs](scripts/crossfade.cjs), [install.sh](install.sh) y [docs/install.md](docs/install.md).

- [ ] Comparar capturas y secuencias temporales con la referencia, en claro y oscuro, ventana, pantalla completa y modo compacto. Probar escalado fraccionario y cambio de monitor.
- [ ] Ejecutar pruebas prolongadas de vídeo, música y cambios rápidos entre ambos. Registrar memoria al inicio, tras calentamiento y al terminar.
- [x] Verificar el flujo del instalador con dependencias simuladas, actualización de experimental a estándar, arranque sin EGL y retorno al enlace anterior.
- [ ] Confirmar la ruta activa de la nueva versión en la Legion.
- [x] Documentar resultados por ruta, límites conocidos y cualquier hardware aún sin validar. Activar automáticamente solo las combinaciones verificadas.

**Aceptación** · Resultados trazables a una revisión, instalación reproducible y recuperación probada. La validación de la Legion debe hacerse físicamente en esa laptop.

## 5. Protocolo de pruebas y criterio de decisión

**Matriz mínima**

| Escenario | Qué verificar |
| --- | --- |
| H.264 1080p24 y 1080p60, 4K24 | Detalle fino, movimiento, resolución real, cadencia, CPU y descartes. |
| HEVC de 8 y 10 bits, VP9 y AV1 según disponibilidad | Elección por perfil, color y recuperación cuando el dispositivo no admite el formato. |
| MKV con subtítulos, audio múltiple y capítulos, vídeo en red | Sincronía, selección de pistas, búsquedas y continuidad. Separar esperas de red de descartes del motor. |
| Música local, tonos de 80 Hz, 800 Hz y 5 kHz | Esfera, ondas, fundidos, cambio de portada, pausa y crossfade de 0 y 12 s. |
| Nocturno CRT, galería y transiciones | Ciclo completo, expresiones, lluvia, luz, geometría y retorno a la miniatura. |
| Reposo, pausa, minimización y restauración | Actividad residual, memoria, procesos auxiliares y tiempo hasta el primer cuadro correcto. |

**Método** · Usar el mismo archivo, segmento, brillo, tamaño, escala y perfil energético. Alternar estable y candidata. Hacer tres repeticiones por caso tras 30 s de calentamiento y medir al menos 120 s por repetición. Añadir 15 minutos de reproducción sostenida en la Legion, con corriente y batería por separado. Ampliar el benchmark actual para estas duraciones. Las pruebas sintéticas cortas seguirán sirviendo como comprobación rápida.

**Umbrales iniciales propuestos** · Validarlos con la variación observada en la primera entrega antes de comparar candidatas. Son metas de aceptación, no resultados obtenidos.

| Métrica | Criterio para activar una optimización |
| --- | --- |
| Calidad visual | Igual o mejor resolución efectiva y detalle a igual destino. Sin cambios perceptibles de color, encuadre, subtítulos o animaciones. Comparar fotogramas alineados y revisar escenas en movimiento. |
| Fluidez | Sin aumento reproducible de descartes ni deterioro de los tiempos de cuadro p95 y p99. Objetivo inferior al 0,1 % de descartes en contenido compatible, excluyendo apertura y búsqueda. |
| Sincronía | Sin deriva acumulada. Respuesta del halo ante cortes y sincronía audiovisual dentro de un fotograma adicional como máximo frente a la referencia. |
| Eficiencia | Objetivo de reducir al menos un 20 % el tiempo de CPU agregado o un 15 % la energía por minuto en el escenario prioritario, sin empeorar de forma sostenida el otro indicador. Declarar qué métricas faltan. |
| Estabilidad | Sin bloqueos, pantallas negras persistentes, crecimiento continuo de memoria ni cambios repetidos de ruta. Una mejora de CPU que traslade el coste a la GPU sin beneficio global requiere revisión. |

**Comandos de referencia** · Desde la raíz del repositorio, con las dependencias preparadas.

```bash
npm test
node_modules/.bin/electron scripts/benchmark.cjs
V_AMPERE_VIDEO=720 node_modules/.bin/electron scripts/benchmark.cjs
V_AMPERE_VIDEO=1080 node_modules/.bin/electron scripts/benchmark.cjs
```

Los modos forzados se usarán para comparar rutas equivalentes. Registrar cada valor junto a la resolución obtenida. Si una mejora solo funciona reduciendo calidad, se descarta para Automático.

## 6. Validación restante

El informe predeterminado compara la tubería y la memoria compartida sin depender de EGL. `quick texture` queda disponible para el laboratorio. Quedan abiertos los escenarios de hardware, consumo, series prolongadas y sincronía que requieren mediciones adicionales. A 1080p24 el escritorio superó el objetivo de CPU. A 1080p60 mejoró la cadencia y quedan pendientes los objetivos de CPU y descartes.

## 7. Instalación

La [actualización estándar](docs/install.md) instala en la misma ruta y cambia el enlace activo solo después de verificar la versión. Conserva la anterior para volver atrás. Cerrar V-Ampere y ejecutar con la misma cuenta, sin definir `V_AMPERE_TEXTURE`.

```bash
curl -fsSL --proto '=https' --connect-timeout 15 --retry 3 "https://raw.githubusercontent.com/RavenCore99/V-Ampere/V1/install.sh?v=$(date +%s)" | bash
```
