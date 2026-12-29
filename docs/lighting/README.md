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
