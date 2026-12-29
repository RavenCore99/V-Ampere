# Ambient Light for YouTube en Brave

Se observó [Big Buck Bunny, Blender Foundation](https://www.youtube.com/watch?v=aqz-KE-bpKQ&t=35s) en la pestaña de YouTube que ya estaba abierta en Brave. El reloj avanzó de 40,48 a 60,54 s. En la escena de la madriguera, la franja inferior pasó de sombra azul oscura a naranja en distintas posiciones horizontales. El color sigue zonas concretas del fotograma. Se restauró el menú de la extensión y se volvió a la página inicial. No se guardaron capturas de la sesión personal en el repositorio.

## Configuración observada

Se leyeron los controles de Ambient Light for YouTube 2.39.3, identificador `paponcgjfojgemddooebbgniglhkajkj`. El perfil activo difiere de los valores de fábrica.

| Control | Valor activo |
| --- | --- |
| Renderizado y calidad | WebGL, resolución 4, sincronización con el vídeo, límite de 30 FPS, ahorro de energía desactivado |
| Proyección | Edge size 2, Spread 174,8, Blur 2,5 |
| Máscara | Inicio 15, curva 35, reducción de bandas 0 |
| Temporal | Fade in duration 53 ms (control 1,26), mezcla de fotogramas y reducción de parpadeo desactivadas |
| Filtros | Brillo, contraste, color y saturación al 100 % |

## Medición de intensidad

Las [12 muestras](samples.csv) proceden de recortes JPEG de 8 × 168 px en x = 960, desde 12 px por encima del borde inferior. Cada valor es la media Y aproximada de un bloque 8 × 8, obtenida del coeficiente DC de luminancia descuantizado y redondeada al entero más cercano. Las columnas indican el centro del bloque respecto al borde. El reloj se leyó inmediatamente antes de la captura. La primera muestra coincide con un cambio de tamaño del reproductor.

| Desplazamiento en px | −8 | +8 | +32 | +64 | +96 | +136 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Y media sobre 255 | 126,75 | 109,83 | 94,75 | 92,92 | 97,92 | 112,08 |

A 8 px del vídeo, la luminancia media exterior alcanzó el 86,7 % de la interior en esa columna. A 64 px fue del 73,3 %. Estos cocientes describen la escena compuesta, con posible contribución de la página y sus controles. No representan opacidad del shader. El muestreo de 0,21–0,28 s no permite resolver un fundido de 53 ms.

## Geometría y transición

La fuente instalada `scripts/content-isolated.js` tiene SHA-256 `4eb26086dda00ec4955164ae60b59958837f1c13082e08dba069f3c734e16473`. Para recalcular los resultados ejecuta `node scripts/lighting.mjs` desde la raíz.

- **Muestreo.** El shader remapea coordenadas UV por niveles de escala (líneas 5499–5508 y 9454–9493). No existe un radio circular único. En el fotograma de 45,84 s, el vídeo medía 1353 × 761 px CSS. El paso radial nominal era 1353 × 0,02 / 2 = 13,53 px por lado. Los 87 pasos exteriores dan 1177,11 px de extensión teórica antes del recorte de la ventana. Es distinto del ancho visible y del desenfoque.
- **Desenfoque.** El lienzo observado medía 629 × 529 píxeles internos y 3736,89 × 3149,35 px CSS. Un búfer SDR inferido de 456 × 256 reproduce esas dimensiones internas. Aplicando las líneas 5827–5841, la desviación del filtro es 1,59375 / 2 = 0,796875 px internos, unos 4,74 px CSS verticales. El margen de cálculo es de 5 px antes de reducir el lienzo a la mitad.
- **Caída espacial.** La máscara comienza al 15 % del margen. Para el tramo restante normalizado u, el oscurecimiento sigue aproximadamente u elevado a 16 / (35 × 0,64) = 5/7, discretizado en 256 pasos (líneas 4680–4702 y 4784–4791). Se combinan los ejes horizontal y vertical.
- **Tiempo.** La interfaz muestra 53 ms. El código redondea 1,26² a dos intervalos y usa tres texturas en régimen estable. Las diferencias sucesivas de la curva cuadrática t² producen pesos 1/9, 3/9 y 5/9 de más antiguo a más reciente (líneas 5046–5067, 5440–5445 y 5891–5895). El límite de 30 FPS es una configuración. Los tiempos reales de presentación dependen del vídeo y de la carga.

Para la fase 3 conviene actualizar con cada fotograma presentado hasta el límite elegido, recalcular los pasos al redimensionar y separar la máscara espacial de la mezcla temporal. Validar el resultado con cortes de escena y con vídeo a diferentes frecuencias.

## Primera implementación en V-Ampere

En la segunda comprobación en Brave, entre 0:37 y 0:39 del mismo corto, la franja bajo el vídeo conservaba el verde de la hierba, una sombra central y el naranja del suelo en posiciones distintas. El título seguía visible por encima de la proyección.

`src/ambient.ts` toma ocho muestras por segmento en 64 segmentos por lado, dentro del 2 % exterior de cada fotograma RGBA de libmpv. Mezcla tres muestras temporales con pesos 1:3:5 hasta 30 veces por segundo. Proyecta los colores desde el centro del vídeo sobre un lienzo de 96 × 60 y recalcula la geometría al redimensionar. Cuando se oculta el vídeo, usa un área virtual centrada. La máscara conserva parte de la luz en los extremos para cubrir la ventana. El desenfoque CSS y el contraste del fondo son adaptaciones propias.

`npm test` verifica la variación espacial con un MKV a 24 fps, la visibilidad en modo compacto, el apagado al detener y la proyección de rojo con un MKV de dos horas a 1 fps. La prueba salta al segundo 7000 al abrir el archivo. No reproduce dos horas completas ni mide la latencia audiovisual.

## Verificación de la fase 3

En audio, Electron reduce la portada a 32 × 32 píxeles. El motor agrupa los colores por proximidad, promedia los canales originales y genera tonos RGB de 24 bits. Sin portada utiliza la paleta azul de la guía visual. El tema controla las superficies de texto. El contraste se mantiene mediante fondos translúcidos con límites de opacidad.

El reproductor nativo comunica la posición y el índice de audio de mpv. FFmpeg decodifica esa pista en mono a 24 kHz para análisis, con el mismo filtro paramétrico. Se envían paquetes de 100 ms con antelación limitada. Web Audio los programa contra la posición de reproducción y analiza bloques de 1024 muestras. La salida del analizador tiene ganancia cero. Solo mpv reproduce sonido. Al pausar, silenciar, cambiar de archivo o buscar otra posición se descartan los datos pendientes. Este segundo decodificador requiere trabajo adicional de CPU y lectura local.

En vídeo se omiten las franjas negras simétricas detectadas en los bordes. Una búsqueda reinicia el historial de color. Si pasan más de 100 ms entre muestras se usa el color nuevo directamente para evitar arrastrar la escena anterior.

La ejecución de `npm test` en CachyOS cubre estas comprobaciones.

- [Colores](../../scripts/palette.mjs). Conversión hexadecimal, tonos claros y oscuros, agrupación, ausencia de portada, blanco, negro, orientación vertical y franjas de cine.
- [Reproducción](../../scripts/smoke.cjs). FLAC con portada, MKV a 24 fps, MKV de dos horas a 1 fps y MP4 a 60 fps con dos pistas de audio. Un salto al tramo blanco y silencioso y otro al negro con sonido verifican que la luz y el medidor responden juntos. Incluye reproducción tras el final y saltos consecutivos. Comprueba contraste mínimo 4,5:1 para texto principal y secundario sobre las superficies medidas con fondos extremos, paneles a 360 × 396 y reproductor a 360 × 132.
- [Ecualización](../../scripts/audio.cjs). Medición de PCM de mpv con tonos en las diez frecuencias centrales, corte de 9 dB con tolerancia de 0,8 dB, bypass y preamplificación. El ensayo de Electron también modifica ganancia y frecuencia durante la reproducción.
- [Conversión](../../scripts/export.cjs). FFprobe verifica los códecs de siete formatos y la altura escalada. Se prueban lotes mixtos, nombres repetidos, conservación del original, cancelación y limpieza. El host usó H.264 NVENC para MP4. La interfaz se prueba con selectores de archivos simulados y una conversión WAV real.

Estas pruebas verifican archivos y puntos de búsqueda concretos. No certifican latencia nula, reproducción continua de dos horas, todos los códecs posibles ni la salida física de los altavoces.
