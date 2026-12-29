# VLC como referencia funcional para V-Ampere

La instalación local ejecuta **VLC 3.0.24 Vetinari** (revisión `6de05adcba`). Los paquetes `vlc` y `vlc-gui-qt` están en la versión `3.0.24-8.1`. Las etiquetas y asociaciones de menú de esta guía proceden del plugin Qt instalado. Los módulos, opciones y teclas base proceden de la ayuda de VLC y de las entradas predeterminadas de `vlcrc`. La columna de V-Ampere describe la integración propuesta para el [blueprint](../../AGENT.md).

## Paneles

| Entrada en VLC | Controles comprobados en el equipo | Integración en V-Ampere |
| --- | --- | --- |
| **Medio → Convertir / Guardar** · `Ctrl+R` | Selección de medios, diálogo *Convert*, destino, perfil editable, previsualización de salida, volcado de entrada y botón de inicio. El editor de perfil expone encapsulado, códec de vídeo y audio, conservación de pista original, bitrate, escala, dimensiones, FPS, canales y frecuencia de muestreo. | Abrir **Convertir y exportar** desde el acceso de la barra de título. Construir una cola de trabajos con archivo de destino individual, progreso, cancelación y error por trabajo. Presets de vídeo MP4, MKV y WebM, y de audio MP3, FLAC, Opus y WAV. Ofrecer ajuste de bitrate, escala y encoder cuando sean compatibles con el preset. |
| **Herramientas → Efectos y filtros** · `Ctrl+E` | Audio con ecualizador de 10 bandas, compresor, espacializador y ensanchador estéreo. Vídeo con brillo, contraste, saturación, gamma, nitidez, recorte por borde, vinculación de bordes opuestos, transformación y rotación. El módulo de ajuste de imagen también admite tono. | Abrir **Efectos** desde el acceso de ecualización. Separar audio y vídeo en pestañas. Incluir ecualizador paramétrico de 10 bandas según el blueprint, con frecuencia, ganancia y Q por banda, preamplificación, presets y activación. Exponer compresor, espacializador y ajustes de color y recorte. Aplicar cambios sobre la reproducción desde el backend. |
| **Herramientas → Sincronización de pista** | Ajustes de desfase de audio y subtítulos, velocidad y factor de duración de subtítulos. La acción abre el panel extendido mediante el manejador `synchroDialog()`. | Incorporar los desfases de audio y subtítulos al panel de Efectos con controles de signo, unidades y restablecimiento. Vincular los valores a la sesión de reproducción del medio activo. |
| **Herramientas → Información del medio** · `Ctrl+I` y **Información del códec** · `Ctrl+J` | El diálogo identifica metadatos, multiplexor, streams de audio y vídeo, códecs y subtítulos. Estadísticas con tamaños de entrada y demultiplexado, bitrate de entrada y contenido, datos corruptos y descartados, y contadores de decodificación, presentación y pérdidas. | Abrir **Información del medio** en Metadatos con `Ctrl+I` y en Códecs con `Ctrl+J`. Usar `ffprobe` para contenedor y pistas, y la telemetría de reproducción para bitrate dinámico y fotogramas perdidos. Incluir tasa de muestreo y canales de audio. Mostrar la indisponibilidad de cada métrica cuando el backend no la exponga. |
| **Ver → Lista de reproducción** · `Ctrl+L` | Alternancia de lista visible y modo acoplado. La interfaz contiene búsqueda, opciones de vista y acciones de cola. Los controles incluyen reproducción aleatoria y repetición normal, de lista o individual. | Usar el cajón de cola de V-Ampere con búsqueda, pista activa, selección, reordenación y los modos de repetición Apagado, Una y Todas. Mantener Shuffle como control independiente. |
| **Ver → Acciones de interfaz** | Menú con modo mínimo `Ctrl+H`, interfaz a pantalla completa, controles avanzados, mantener encima y barra de estado. Preferencias `Ctrl+P` abre su propio diálogo desde Herramientas. | Usar los modos normales y compactos del blueprint, con controles de reproducción accesibles al reducir la ventana. Mantener la acción de fijar la ventana en la barra de título y ofrecer preferencias desde un acceso propio. |

La ecualización tiene dos precedentes distintos en VLC. `equalizer` es un módulo de diez bandas discretas con preamplificador, presets y segunda pasada. `param_eq` ofrece estantes de graves y agudos y tres filtros con frecuencia, ganancia y Q. El panel paramétrico de diez bandas es una decisión de V-Ampere.

El compresor instalado ofrece RMS/pico, ataque, liberación, umbral, razón, rodilla y ganancia de salida. El espacializador ofrece tamaño de sala, anchura, mezcla procesada y original, y amortiguación. Los rangos de imagen referenciales de `adjust` son brillo y contraste 0–2, saturación 0–3, tono −180° a 180° y gamma 0,01–10.

## Atajos de referencia

| Acción | VLC local | V-Ampere |
| --- | --- | --- |
| Reproducir/pausar, detener | `Espacio`, `S` | Mantener los mismos atajos. |
| Siguiente/anterior | `N` / `P` | Moverse en la cola activa. |
| Pantalla completa, salir | `F`, `Esc` | Mantener las teclas. Agregar doble clic izquierdo sobre el vídeo según el blueprint. |
| Silenciar y ajustar volumen | `M`, `Ctrl+↑` / `Ctrl+↓` | Mantener las teclas e incluir `↑` / `↓` en la superficie del reproductor. |
| Retroceder/avanzar | `Shift+←/→` 3 s, `Alt+←/→` 10 s, `Ctrl+←/→` 60 s, `Ctrl+Alt+←/→` 300 s | Usar `←` / `→` para un salto corto configurable, con 10 s iniciales. Conservar las combinaciones por modificador cuando el compositor las entregue a la aplicación. |
| Reproducción aleatoria, repetición | `R`, `L` | Mantener las teclas. `L` recorre Apagado, Todas y Una. |
| Cambiar pista de audio/subtítulos | `B` / `V` | Recorrer las pistas disponibles del medio. |
| Retrasar/adelantar audio y subtítulos | `J` / `K` reducen/aumentan desfase de audio. `G` / `H` reducen/aumentan desfase de subtítulos. | Reflejar el ajuste en el panel de sincronización. |
| Fotograma siguiente, captura | `E`, `Shift+S` | Acciones del reproductor en vídeo. Usar el directorio de capturas elegido por el usuario. |
| Abrir, abrir varios y abrir red | `Ctrl+O`, `Ctrl+Shift+O`, `Ctrl+N` | Abrir el selector pertinente desde la ventana principal. |
| Convertir, efectos, información, códec, cola, preferencias | `Ctrl+R`, `Ctrl+E`, `Ctrl+I`, `Ctrl+J`, `Ctrl+L`, `Ctrl+P` | Accesos directos a cada panel. Mantener visibles los atajos en su acción de menú. |

Las teclas de reproducción se aplican cuando el foco está en el reproductor. En un campo de texto, lista, deslizador o diálogo modal, respetar las teclas propias del control. El vínculo de `←` / `→` y `↑` / `↓` sin modificadores procede del blueprint de V-Ampere.

## Comprobación local

```bash
LC_ALL=C vlc --version
pacman -Q vlc vlc-gui-qt
LC_ALL=C vlc --list
LC_ALL=C vlc --longhelp --advanced
LC_ALL=C vlc -p adjust --advanced
LC_ALL=C vlc -p param_eq --advanced
LC_ALL=C vlc -p stream_out_transcode --advanced
strings -a /usr/lib/vlc/plugins/gui/libqt_plugin.so
rg '^#key-|^#(extrashort|short|medium|long)-jump-size=' ~/.config/vlc/vlcrc
ffmpeg -hide_banner -encoders
```

El plugin Qt contiene las cadenas de menú junto a sus atajos y manejadores. En `vlcrc`, las entradas de las teclas de reproducción indicadas están comentadas como valores de referencia. FFmpeg anuncia `libx264`, `libvpx-vp9`, `libmp3lame`, `flac`, `libopus` y `pcm_s16le`, además de H.264 y HEVC para VAAPI y NVENC. La enumeración verifica la presencia de encoders en el binario. La apertura del dispositivo y la codificación efectiva por hardware requieren una prueba de ejecución. Esta guía se apoya en inspección estática y ayuda local. Las comprobaciones visuales e interactivas se registran por separado.
