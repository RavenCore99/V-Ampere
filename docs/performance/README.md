# Rendimiento de V-Ampere

En **Ajustes → Rendimiento** el cambio de modo se aplica a la siguiente apertura. Automático conserva `auto-safe` de libmpv. Compatibilidad solicita decodificación por CPU. El diagnóstico distingue la solicitud, el valor de `hwdec-current`, el renderizado por software, el tamaño real de Canvas y la composición de Electron. Una ruta con sufijo `-copy` devuelve los datos a memoria del sistema. La lista de GPU por sí sola no identifica el dispositivo decodificador.

Si falla la apertura de un vídeo local o se interrumpe el auxiliar con aceleración confirmada, se permite un reintento por CPU. No se reabre automáticamente una URL. La caché local conserva hasta 64 resultados durante 24 horas bajo una clave derivada del entorno, versión y formato, sin títulos ni ubicaciones de medios. Solo una recuperación que produce vídeo evita el siguiente intento automático. **Restablecer detección** vacía la caché y vuelve a consultar el equipo. No se fuerza un adaptador ni se altera el perfil de energía.

## Ruta estable en Linux

El reproductor reserva una superficie anónima en `/dev/shm` con acceso privado. El auxiliar escribe el cuadro RGBA directamente en esa superficie y notifica el tamaño por la tubería. El proceso principal lee el cuadro completo en un búfer reutilizable y lo envía a Electron. El preload transfiere la propiedad del ArrayBuffer a la página aislada. La confirmación llega después del dibujo y del muestreo del halo. Quedan una lectura y la serialización de Electron. No se modifica el límite de resolución, la cadencia, el alfa ni el algoritmo de iluminación.

Si falla la reserva, el flujo vuelve a la tubería. Para comparar manualmente con el transporte y el monitor de audio anteriores, usar `V_AMPERE_RGBA=pipe`. Ajustes → Rendimiento identifica la ruta. El instalador normal activa la mejora sin requerir EGL ni una GPU concreta.

```bash
bash scripts/check-performance.sh
bash scripts/check-performance.sh full
```

La prueba alterna ambas rutas con el mismo archivo y exige que coincidan el decodificador, el entorno y el tamaño. Para medir cine a 24 FPS desde el repositorio, usar el siguiente comando y pasar el archivo results.jsonl de la carpeta impresa a `node scripts/texture-report.cjs`.

```bash
AMP_COMPARE=rgba AMP_WINDOWED=1 AMP_CLIP=1080-24 AMP_WARMUP=3 AMP_SECONDS=8 AMP_REPEATS=3 V_AMPERE_VIDEO=1080 node_modules/.bin/electron scripts/benchmark.cjs
```

### Comparación en escritorio con el mismo decodificador

Ryzen 5 4600G, NVIDIA 620.85.02, Wayland, `nvdec-copy`, gobernador de CPU observado `powersave`. Tres pares de 8 s por caso tras 3 s de calentamiento, H.264 sintético, audio silencioso, ventana con área de vídeo de 1254 × 699. Ambas variantes incluyen las mejoras comunes de React. La referencia usa la tubería y el monitor PCM de la revisión anterior. La candidata usa memoria compartida y el nivel de libmpv. La tabla resume medias salvo los descartes, que se suman. El RSS suma procesos y puede contar páginas compartidas más de una vez.

| Fuente y lienzo | CPU (s/s) | Ahorro | Dibujos/s | Descartes | p99 (ms) | RSS al final (MiB) |
| --- | --- | --- | --- | --- | --- | --- |
| [1080p24 a 1080p](rgba-24.jsonl) | 1,447 → 1,009 | 30,29 % | 23,99 → 24,00 | 0 → 0 | 54,97 → 44,23 | 1683 → 1578 |
| [1080p60 a 1080p](rgba-60.jsonl) | 2,301 → 2,269 | 1,39 % | 37,97 → 58,38 | 528 → 39 | 35,67 → 20,00 | 1695 → 1628 |

En la serie de 60 FPS a resolución completa, la CPU por dibujo bajó de 60,59 a 38,86 ms. El total apenas cambió al dibujar más cuadros. La candidata aún descartó un 2,71 % frente al límite de 0,1 %. En la serie de 24 FPS se superó la meta de CPU y se mantuvo la cadencia. Son muestras breves del escritorio. No se midieron presentación física ni energía por minuto.

El ensayo `node scripts/rgba.cjs` compara los bytes de una carta estática codificada sin pérdida a 1080p, verifica el nivel RMS con y sin ecualización, pausa, redimensionado, minimización y restauración. Los fotogramas sintéticos en movimiento se comprueban mediante capturas del compositor. Recalcular las tablas con `node scripts/texture-report.cjs docs/performance/rgba-24.jsonl` y el archivo de cada serie.

## Reproducir una medición

Con las dependencias instaladas, desde la raíz y en una sesión gráfica sin otras pruebas en ejecución, mantener la ventana visible hasta que cierre. La primera línea indica el perfil temporal con capturas, medios sintéticos y `results.jsonl`. Elegir un TMPDIR con espacio para los clips, especialmente para 4K y sesiones largas.

```bash
npm run build
node_modules/.bin/electron scripts/benchmark.cjs
AMP_CLIP=1080-60 AMP_WARMUP=30 AMP_SECONDS=120 AMP_REPEATS=3 V_AMPERE_TRACE=1 node_modules/.bin/electron scripts/benchmark.cjs
```

También se admiten `1080-24` y `2160-24`. Para alternar revisiones ejecutar una repetición por invocación con idéntico entorno y repetir tres veces. Usar `AMP_SECONDS=900` para la prueba sostenida. Comparar con y sin `V_AMPERE_TRACE=1` dejando la variable sin definir en el control. Anotar revisión, perfil energético y alimentación. Conservar el mismo valor de `V_AMPERE_VIDEO` en ambas versiones. Comparar únicamente salidas del mismo tamaño y cadencia.

- `rows` contiene segundos de CPU por segundo real para cada proceso según /proc. Un valor de 1 equivale a un núcleo ocupado. Para obtener el porcentaje de la capacidad lógica total, multiplicar por 100 y dividir entre procesadores lógicos. Si cambia el conjunto de procesos, el total queda en null. RSS en KiB puede incluir páginas compartidas.
- `native` mide microsegundos acumulados en renderizado de libmpv (incluye espera y escalado), alfa y notificación o escritura en tubería, además de envíos y descartes del decodificador. El estado llega aproximadamente cada 120 ms, por lo que sus límites temporales difieren de Canvas.
- `frames`, `bytes`, `draw`, `p95` y `p99` miden dibujos, volumen RGBA, milisegundos acumulados en putImageData e intervalos entre dibujos en ms. `lag` mide la respuesta del halo sintético y `drops` el cambio de frame-drop-count. La presentación física, el tiempo puro de decodificación y la sincronía audiovisual requieren verificación adicional.
- Los sensores de sysfs reflejan el equipo completo en los extremos de la muestra. Un contador ausente se deja sin valor. Dos lecturas de potencia no permiten calcular energía por minuto.

## Trabajo que se conserva

La esfera, las ondas y el color de portada en música conservan el PCM mono de 24 kHz, el analizador de tres bandas y sus transiciones. El único consumidor visible durante vídeo es el altavoz. Para vídeo local en Automático se consulta el RMS de libmpv después del ecualizador. El icono interpola el nivel y deja de solicitar animaciones al estabilizarse. Es una envolvente de nivel, no una réplica muestra a muestra del indicador anterior. Cuando faltan metadatos se conserva el monitor de FFmpeg. Pausa, silencio y minimización suspenden el monitor externo.

La ventana minimizada consume los avisos de libmpv sin formar ni enviar imágenes. Al restaurar se solicita un cuadro actual. Las capturas congelan una copia antes de abrir el diálogo y el transporte alterna dos búferes con una confirmación por cuadro.

La [ruta experimental de texturas compartidas](textures.md) se prueba por separado. Quedan pendientes el muestreo directo para el visualizador musical, la comparación independiente con mpv, la selección por coste medido entre adaptadores, las pruebas de pérdida real de dispositivo y la matriz prolongada en la Legion con batería y corriente. No hay una ruta experimental habilitada por defecto.

## Escritorio · primera serie corta

Ryzen 5 4600G, AMD 1002:1636 con amdgpu y NVIDIA 10DE:21C4 con controlador 620.85.02. CachyOS, Wayland, pantalla 1920 × 1080 a escala 1, Electron 43.10.1, libmpv.so.2.6.0. Frecuencia de pantalla y perfil energético sin confirmar. Fuente sintética H.264 de 8 bits con dos pistas AAC silenciosas. Salida de audio nula y ventana completa. Calentamiento de 1,3 s y medición de 6 s por clip. Revisión de partida `7774fc0`. Candidata local con los cambios de esta primera iteración.

La [serie con trazas](desktop-trace.jsonl) confirmó `nvdec-copy` en los tres clips. Para 1080p60 se dibujaron 360 cuadros a 1280 × 720 en 6 s, con un tráfico RGBA de 221 MB/s. El auxiliar consumió 0,84 s CPU/s, el renderer 0,65, el proceso principal 0,50 y FFmpeg 0,005. La pista silenciosa limita lo que se puede concluir sobre el audio. La ruta de vídeo merece prioridad.

### Visibilidad del auxiliar

Con el clip generado por el benchmark se puede aislar la ruta nativa sin iniciar Electron. El receptor Node confirma de inmediato cada cuadro. Sustituir el directorio temporal en el comando.

```bash
node scripts/visibility.cjs /tmp/amp-bench-XXXXXX/video/1080-60.mkv
```

En la [prueba de tres ventanas](visibility.jsonl) se observaron 180, 0 y 180 cuadros enviados en tres segundos por ventana. El auxiliar pasó de 0,93 s CPU/s a 0,057 al ocultar y 0,92 al restaurar. El reloj avanzó en los tres periodos. Esto demuestra el efecto de la orden de ocultación sobre el auxiliar. No cuantifica el consumo de la aplicación completa minimizada.

### Comparación visible sin trazas

[Referencia 7774fc0](desktop-stable.jsonl) y [candidata local](desktop.jsonl). En cada par se muestra primero la referencia. La CPU agregada incluye Electron, el auxiliar y FFmpeg. Los intervalos son de dibujo en Canvas.

| Fuente | Canvas | CPU (s/s) | Variación | p95 (ms) | p99 (ms) |
| --- | --- | --- | --- | --- | --- |
| 1080p24 | 1920 × 1080 | 1,388 → 1,339 | −3,5 % | 48,1 → 49,3 | 49,6 → 51,7 |
| 1080p60 | 1280 × 720 | 2,412 → 2,296 | −4,8 % | 20,5 → 18,3 | 23,4 → 25,5 |
| 2160p24 | 1920 × 1080 | 1,898 → 1,791 | −5,7 % | 47,6 → 47,2 | 48,5 → 51,0 |

Cero descartes de salida registrados durante las seis ventanas. El p99 subió en los tres casos y la reducción de CPU quedó por debajo del objetivo del 20 %. Una repetición corta no permite establecer si el cambio es reproducible. Con trazas, la CPU varió entre −3,9 % y +9,8 % respecto de la candidata sin trazas según el clip. La variación impide aislar el coste del diagnóstico. No se autoriza una ruta gráfica nueva con estos datos.
