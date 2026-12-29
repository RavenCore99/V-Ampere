# Fase 4: exploración visual

Stitch generó una propuesta de detalle de álbum y reproductor integrado: proyecto privado `2668817373414722640`, pantalla `2c191f89440c48acbba54b4f81efbfbe`. Incluye portada, lista, fondo ambiental violeta/cian y barra inferior translúcida en una sola vista. Es un concepto estático, no evidencia de iluminación dinámica ni de contraste adaptativo funcionando. La guía local `assets/referencias_visuales/estetica.md` pide además azul eléctrico, alto contraste y composición editorial; la propuesta inicial requiere iteración para reflejarla y probar modo claro.

La inspección de Brave quedó pendiente: el inventario de superficies de CUA devolvió `apps: []` y `browsers: []`; no se abrió ninguna pestaña. Por tanto no se observaron videos distintos ni se midió la extensión en esta sesión. No se ha realizado una nueva medición REA.

## Iteración posterior

Stitch completó una segunda generación en el mismo proyecto: modo claro con azul eléctrico `#0000F2`, tinta `#0D0D24`, blanco `#F2F2F2`, tipografía editorial y trama discreta. Su sistema de diseño describe un lienzo desplazable, contrario a la restricción de desplazamiento solo en ajustes; debe corregirse antes de usarlo. La herramienta `list_screens` devolvió `{}`, así que no se pudo recuperar el identificador de esta segunda pantalla. Es una propuesta estática sin comprobación visual independiente.

REA `list_browser_targets` consultó `http://127.0.0.1:9222` y devolvió `provider_unavailable: endpoint_unreachable`. Esto solo descarta acceso a ese endpoint, no la existencia de Brave. El entorno informa KDE/Wayland, pero CUA no ofrece superficies de escritorio o navegador y el espacio de procesos aislado no mostró un proceso Brave identificable. No se abrieron pestañas ni se observó la extensión.

## Implementación y pruebas en CachyOS

La implementación conserva la paginación de la biblioteca y reserva el desplazamiento de la interfaz de apariencia para Ajustes. La vista de álbum toma los grupos de color saturados de la portada y aplica un fondo con dos focos. Los cinco fondos WebP proceden de ImageGen. La barra flotante se adapta también a ventanas de poca altura.

La proyección interpola entre muestras adyacentes y continúa por las esquinas. Tres búferes reutilizables conservan el historial. Los índices de biblioteca se recalculan cuando cambian los datos o la búsqueda, evitando reconstruirlos en cada actualización de la posición.

En una ejecución de `npm test`, 24 muestras a intervalos de un segundo mediante `app.getAppMetrics()` dieron 4,34 % de CPU media y 1228 MiB de pico al sumar los conjuntos residentes de los procesos de Electron. Estas cifras incluyen la automatización y capturas, pueden contar memoria compartida varias veces y excluyen los auxiliares externos. No constituyen una medición en reposo ni demuestran una mejora porcentual.

Se comprobaron cambios de modo del sistema, las cinco imágenes, fondos de álbum en claro y oscuro, ambos controles, FLAC, MKV, MP4, desplazamiento temporal de dos horas, conversión y ecualizador. Se validó la entrada de escritorio y se observó el proceso de renderizado al iniciar desde GTK. Wayland emitió advertencias de Vulkan y gestión de color durante la prueba. No se comprobó HDR ni se evaluó de oído el volumen de los clics.

## Barra inferior en Electron

Capturas de la prueba con una portada azul sintética y una pista FLAC de 12 segundos.

![Barra sin reproducción](phase4/player-album.png)

![Barra en reproducción](phase4/player-playing.png)

La barra flotante es ahora el diseño predeterminado para toda la aplicación. El ajuste Clásico sigue disponible. Al reproducir audio, la barra mezcla cuatro tonos de la portada y desplaza el degradado con la energía de la señal. En video se proyectan 64 muestras del borde inferior con aportes de los laterales en las esquinas. La composición utiliza multiplicación en oscuro y trama en claro. Se verificó que los píxeles de la barra cambian al avanzar el video.

![Barra con video de prueba](phase4/player-video.png)

![Audio en modo claro](phase4/player-light.png)

![Ventana compacta](phase4/player-compact.png)

Se ejecutó el comando de GitHub del README en CachyOS y se verificó la revisión instalada `58cbe7f`, la validez de la entrada de escritorio y el arranque del renderer de esa instalación mediante `gtk-launch v-ampere`. La prueba se hizo en el equipo de desarrollo con las dependencias disponibles. Para otro PC se necesitan los requisitos descritos en [instalación](install.md).

## Pulido de V1

Se repitió la observación en Brave con [Big Buck Bunny](https://www.youtube.com/watch?v=aqz-KE-bpKQ&t=35s). En dos capturas del borde inferior se distinguían el césped verde, una sombra móvil y el suelo naranja bajo los controles. La comparación fue visual. Se redujo el desenfoque, se eliminó la saturación adicional del halo y se ajustó la proyección sobre la barra según su ancho y posición. La referencia temporal sigue siendo la [medición anterior](lighting/README.md).

ImageGen produjo tres claves por tema. Para conservar las imágenes originales se empaquetaron las variaciones de luz como dos mapas WebP por fondo. Retro utiliza recortes del medidor alineados al equipo. CSS interpola la intensidad de los mapas sobre la base y pausa el ciclo durante la reproducción. El fondo propio usa una copia local estática y una paleta adaptada a ambos modos de color.

## Movimiento y colección

Los lienzos de los temas comparten las coordenadas del fondo de 1672 × 941. Las ondas de Cyber-Prism y los pliegues de Solaris recorren ciclos de 12 segundos. El medidor de Retro se dibuja sobre el visor en un ciclo de 6 segundos. En Abyssal se reutiliza la textura del humo del propio fondo en partículas que se desvanecen antes de reiniciarse cada 7 segundos. Las brasas tienen tres ciclos por vuelta. Anime alterna los ojos y la boca con una segunda ilustración de ImageGen en periodos de 12 segundos. La reproducción, las ventanas ocultas y la preferencia de movimiento reducido detienen el dibujo del tema.

El osciloscopio representa 768 muestras a partir de un cruce ascendente por cero de la señal de 24 kHz. Dos trazos secundarios y 72 barras de frecuencia acompañan la señal. La biblioteca calcula el tamaño de las portadas y la paginación de álbumes independientemente de los vídeos. Se muestran miniaturas junto a las pistas y se conserva la relación de aspecto original.
