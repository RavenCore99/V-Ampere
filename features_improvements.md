# Plan de mejora del reproductor de V-Ampere

**Estado** · Cuatro entregas implementadas en `V1`. [Resultados, capturas y límites de la validación en CachyOS](docs/playback/README.md).

**Configuración validada** · KDE Wayland, 1920 × 1080 a 60 Hz. Se activa HD en vídeo local de cadencia cinematográfica y se conserva 720p a 60 fps. Quedan pendientes la presentación en un monitor 4K, X11 nativo y el transporte acelerado de texturas.

**Objetivo** · Mejorar la experiencia completa de reproducción de audio y vídeo, desde volver a un archivo hasta verlo a pantalla completa o escuchar un álbum con una visualización legible. Dynamic Lighting seguirá acompañando a toda la interfaz.

**Arquitectura** · Electron conserva la biblioteca y el historial local. React presenta la portada y los controles. libmpv reproduce el contenido. La imagen de vídeo y las muestras del halo tendrán presupuestos independientes de resolución y cadencia. El audio seguirá usando el monitor PCM existente para alimentar el analizador.

**Alcance** · Inicio por tipo de medio, controles, visualizador de audio, calidad del vídeo, Dynamic Lighting y un sexto tema animado. La exportación de clips desde la línea de tiempo queda fuera de este plan.

## 0. Establecer la referencia en CachyOS

- [x] Ejecutar `npm test` y registrar la revisión y los resultados base. Revisar `scripts/smoke.cjs`, `scripts/palette.mjs`, `scripts/lighting.mjs` y `docs/lighting/README.md` para reutilizar sus casos y distinguir las mediciones de las comprobaciones visuales.
- [x] Capturar biblioteca, reproductor de audio, cine, ventana compacta y pantalla completa en claro y oscuro. Usar un FLAC con portada, un MKV con varias pistas, patrones de luz y vídeos 1080p y 4K con movimiento y detalle fino.
- [x] Medir resolución real de presentación, cuadros perdidos, uso de CPU de Electron y del auxiliar, y tiempo de respuesta del halo. Registrar GPU, compositor, frecuencia de pantalla, clip, tamaño de ventana y duración de la prueba. Repetir en esas mismas condiciones antes de activar la nueva ruta.

**Aceptación** · Hay resultados previos reproducibles. Los objetivos de rendimiento se fijan con esa referencia. Se distinguen el coste de decodificar, el de transportar fotogramas y el de dibujar la interfaz.

## 1. Inicio con «Continuar viendo» y «Volver a escuchar»

**Archivos** · `electron/main.cjs`, `electron/player.cjs`, `electron/preload.cjs`, `src/desktop.ts`, `src/main.tsx`, `src/pages.tsx`.

- [x] Guardar un historial local en el perfil de la app usando los estados confirmados del reproductor. Registrar vídeos abiertos desde biblioteca, diálogo o arrastre. Persistir posición a intervalos y también al pausar, cambiar de archivo o cerrar. Guardar la selección efectiva de audio y subtítulos, incluido «Desactivados». Resolver preferencias contra las pistas que estén disponibles al abrir.
- [x] Diseñar una portada paginada. **Continuar viendo** muestra solo vídeos pendientes, con miniatura, progreso y acceso al punto guardado. Ofrecer «Empezar de nuevo» y retirar la tarjeta tras llegar al final. Si el archivo ya no existe, ofrecer quitar el elemento del historial.
- [x] **Volver a escuchar** recupera pistas y álbumes recientes y los reproduce desde el comienzo, con la cola del álbum cuando corresponda. Mostrar portada y artista. Ofrecer borrar el historial desde Ajustes. El primer alcance cubre archivos locales y las secciones aparecen cuando tienen contenido.

**Aceptación** · Abrir un MKV mediante arrastre, elegir japonés y subtítulos en español, llegar a 23:00, cerrar y retomar desde Inicio con un margen de dos segundos y las mismas pistas. Al volver a escuchar una pista se reproduce desde 0:00. Un álbum recupera su orden y un vídeo terminado desaparece de «Continuar viendo». Validar archivos ausentes, subtítulos desactivados y persistencia en un perfil de prueba.

## 2. Reproductores de vídeo y audio

**Archivos** · `src/main.tsx`, `src/Tracks.tsx`, `src/shortcuts.ts`, `src/desktop.ts`, `src/style.css`, `src/appearance.css`, `electron/player.cjs`, `native/player.cpp`.

- [x] Revisar la barra común de reproducción, volumen, progreso y cola. Definir su jerarquía en biblioteca, cine, pantalla completa y modo compacto. Mantener el color ambiental sobre la barra y dar a texto, iconos, foco y progreso una superficie con contraste estable.
- [x] En vídeo, colocar **Audio** y **CC** en la barra de Cine, con el idioma activo visible y selección por teclado. Permitir preferencias de idioma para archivos nuevos y dar prioridad a la elección guardada cuando se retoma un vídeo. Reutilizar el control de sincronización existente.
- [x] Exponer capítulos de libmpv si el archivo los trae. Mostrar el tiempo y el nombre del capítulo al apuntar a la línea de tiempo. Añadir miniaturas de previsualización local después de verificar el coste, con caché acotada y fuera de la ruta de reproducción. Si el archivo carece de capítulos, mantener la navegación por tiempo.
- [x] En audio, dar protagonismo a portada, pista y artista. Mantener la cola y los controles principales a mano. Situar la visualización en un área coherente con la portada y plegarla en el modo compacto si falta espacio.

**Aceptación** · Se puede cambiar de idioma, activar subtítulos y saltar a un capítulo con ratón y teclado. Los controles se pueden usar en ventana y pantalla completa, el compacto conserva lo esencial y las vistas respetan la paginación del proyecto.

## 3. Audio con una sola onda y tres bandas distinguibles

**Archivos** · `src/waveform.ts`, `src/AudioLight.tsx`, `electron/audio.cjs`, `scripts/audio.cjs`, `scripts/smoke.cjs`.

- [x] Sustituir los tres trazos superpuestos por **una sola onda** basada en la señal PCM. Usar un trazo de alto contraste que se adapte a portadas claras y oscuras, con un respaldo suave si el fondo lo requiere.
- [x] Reutilizar el FFT para medir **graves, medios y agudos**. Partir de los límites actuales de 250 Hz y 2 kHz y ajustar el suavizado y la escala con tonos de prueba. Mostrar tres indicadores discretos y etiquetados para que la lectura también funcione sin depender del color. La iluminación de la portada puede reaccionar suavemente a esas energías.
- [x] Reiniciar el análisis al buscar o cambiar de pista. Dejar que la onda se asiente al pausar y respetar la preferencia de movimiento reducido. Comprobar que no se crea una segunda salida audible.

**Aceptación** · Tonos sintéticos de 80 Hz, 800 Hz y 5 kHz destacan su banda correspondiente. La onda se ve completa sobre portadas claras y oscuras, permanece quieta con silencio sostenido y se sincroniza al cambiar de pista o posición.

## 4. Vídeo más nítido y Dynamic Lighting sensible a la luz

**Archivos** · `native/player.cpp`, `electron/player.cjs`, `src/desktop.ts`, `src/main.tsx`, `src/ambient.ts`, `src/colors.ts`, `scripts/palette.mjs`, `scripts/smoke.cjs`.

- [x] Medir la ruta actual de fotogramas, limitada a 1280 × 720, y prototipar una ruta que adapte la resolución al tamaño real de presentación. Probar 1080p primero y 4K donde el equipo lo sostenga. Evaluar la vía acelerada y conservar la ruta compatible como respaldo. Evitar aumentar el límite de fotogramas RGBA por IPC sin medir su coste.
- [x] Mantener el análisis del halo en una muestra pequeña y sincronizada con el fotograma visible, tanto con la ruta nueva como con el respaldo. Usar los bordes para localizar el color y medir la luminancia de escena y los brillos locales para modular su intensidad. Los brillos neutros deben conservar su carácter y las sombras bajar la intensidad del halo.
- [x] Ajustar el suavizado temporal para que un corte reaccione rápido, una escena estable no parpadee y una búsqueda no arrastre luz de la escena anterior. Revisar franjas negras, subtítulos brillantes y destellos aislados para que no dominen el entorno. Extender el resultado a la barra y al resto de la app con contraste legible.

**Aceptación** · Comparar con la referencia del paso 0 a igual escala. La ruta nueva muestra detalle real por encima de 720p en el equipo validado y mejora la nitidez sin regresiones de cuadros perdidos ni de respuesta de la iluminación a igual medio y tamaño. Con contenido sintético, el halo se atenúa con un negro, se intensifica con un blanco, distingue dos fuentes luminosas en lados opuestos y conserva su respuesta en 24 y 60 fps. Registrar explícitamente 4K, Wayland y X11 según lo que se pueda verificar. 4K es un objetivo condicionado al resultado del prototipo.

## 5. Sexto tema con la chica y animación fotograma a fotograma

**Archivos** · [Guía visual y referencias](assets/referencias_visuales/estetica.md), carpeta `assets/referencias_visuales/`, `assets/themes/`, `src/appearance.ts`, `src/themes.css`, `src/Wallpaper.tsx`, `src/ThemeMotion.tsx`.

- [x] Crear con **ImageGen** una imagen maestra y fotogramas clave de la misma chica, respetando el estilo de las referencias locales. Dirección propuesta: rincón nocturno acogedor con auriculares, monitor CRT y una lámpara cálida. Manga retro, trama halftone y grano fino, con azul eléctrico, índigo y lavanda. Reservar espacio oscuro para los controles y fijar encuadre, proporciones y silueta antes de animar.
- [x] Preparar un bucle piloto de 8 a 12 segundos. Generar y alinear claves para parpadeo, respiración, pelo o ropa, reflejo del CRT y transición de la lámpara. Componer los fotogramas y revisar su secuencia para eliminar saltos de encuadre o textura. Empaquetar el fondo estático en WebP y las zonas animadas en atlas WebP con un manifiesto de secuencias, posiciones y tiempos, todos incluidos en la instalación.
- [x] Integrar el tema en el selector existente y construir su transición al activar o detener la reproducción. Durante audio, dejar que Dynamic Lighting de la portada module el ambiente y que la chica mantenga movimiento sutil si el rendimiento lo permite. En Cine, dejar que la luz del vídeo gobierne el entorno. Usar la imagen estática con movimiento reducido y detener el dibujo con la ventana oculta. Ajustar la paleta en claro y oscuro.

**Aceptación** · El tema funciona desde la app instalada sin conexión y recuerda la selección. El primer y último fotograma enlazan sin salto perceptible, la chica mantiene su identidad durante el ciclo y las transiciones de reproducción conservan la legibilidad. Medir tamaño instalado y coste de animación antes de cerrar el tema.

### Ampliación de Nocturno CRT

- [x] Integrar lluvia sobre los cristales, resplandor de la lámpara, barrido y luz del CRT, parpadeo y las expresiones relajada, sonriente y sonrojada en un solo ciclo de 288 fotogramas.
- [x] Resolver la última revisión publicada de `V1` antes de descargarla y conservar la instalación anterior si la actualización falla.

## Validaciones pendientes fuera del equipo de prueba

- [ ] Repetir la comparación en una sesión X11 nativa y en un monitor 4K antes de habilitar HD en más configuraciones.
- [ ] Probar una ruta acelerada de extremo a extremo y separar el coste de transporte del de decodificación mediante instrumentación de ambos procesos.
- [ ] Ampliar la prueba de destellos a secuencias reales y medir el tiempo de presentación en pantalla.

## Orden de entrega y verificación

1. **Base e Inicio** · Guardar la referencia y entregar «Continuar viendo» y «Volver a escuchar» con persistencia verificada.
2. **Controles y audio** · Entregar el modo Cine, la barra renovada y la onda única. Preparar en paralelo, si se dispone de tiempo, el arte maestro del tema mientras se mide la ruta de vídeo.
3. **Imagen e iluminación** · Aprobar primero el prototipo de mayor resolución y la comparación del halo. Activar solo las configuraciones verificadas.
4. **Tema y revisión final** · Integrar los fotogramas empaquetados y repetir las comprobaciones de Inicio, reproductor y luz con el sexto tema.

En cada entrega, ejecutar las pruebas afectadas. Para el cierre, ejecutar `npm test` y comprobar en CachyOS una instalación de la revisión resultante. Verificar claro, oscuro, movimiento reducido, ratón, teclado, ventana compacta y pantalla completa. Registrar resultados y configuraciones pendientes de medir.
