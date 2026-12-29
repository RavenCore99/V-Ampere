# Pistas y sincronización

En Ajustes (Ctrl+P), durante la reproducción, elige la pista por número, idioma, códec y título. B recorre los audios. V recorre los subtítulos e incluye Desactivados. J/K reducen o aumentan el retardo de audio y G/H el de subtítulos en pasos de 50 ms. Un valor positivo retrasa la pista. Los ajustes se reinician al abrir un archivo.

## Referencia de VLC y adaptación

REA MCP inspeccionó los símbolos públicos de `/usr/lib/libvlc.so.5.6.1` con `inspect_native_exports` (SHA-256 `3a1dc45a6735cb39de82ae1ae499e183bb247d6e09ea390c5584baac614b8737`). Las funciones `libvlc_audio_get_track_description` y `libvlc_video_get_spu_description` enumeran las opciones. La selección usa `libvlc_audio_set_track` y `libvlc_video_set_spu`. Los desfases son independientes. La cabecera instalada `/usr/include/vlc/libvlc_media_player.h` documenta microsegundos para `libvlc_audio_set_delay` y `libvlc_video_set_spu_delay`. Sus respectivos getters permiten confirmar el estado. Se inspeccionó la API local sin ejecutar la interfaz de VLC.

V-Ampere conserva una instancia de libmpv durante el cambio. Obtiene los identificadores de `track-list`, modifica `aid` o `sid` y lee la selección efectiva desde `current-tracks`. La visualización de sonido usa el índice de flujo de FFmpeg, que puede diferir del identificador de mpv. La interfaz convierte los milisegundos a segundos para `audio-delay` y `sub-delay`. El ajuste manual se aplica a la reproducción. No se ha calibrado el visualizador FFT con los desfases manuales.

## Prueba del episodio

Tras compilar con `npm run build`, ejecutar `node scripts/tracks.cjs "$HOME"/Vídeos/pruebas/*.mkv` con un único episodio en esa carpeta. El ensayo usa salida de audio nula y no exporta fotogramas. FFprobe indicó un capítulo con final anterior al inicio. La reproducción y los saltos funcionaron.

| Flujo FFmpeg | ID de mpv | Datos observados |
| --- | --- | --- |
| 1, 2, 3 | Audio 1, 2, 3 | Español FLAC, español AC-3, japonés FLAC |
| 4 | Sub 1 | Español forzado por defecto, sin paquetes detectados |
| 5 | Sub 2 | Español ASS Backbeard, 290 paquetes, primero a 97,15 s |
| 6 | Sub 3 | Español ASS Selecta Visión, 255 paquetes, primero a 91,98 s |

Se omitió la apertura para las comparaciones. A partir del segundo 100, el reloj avanzó durante la secuencia de audio 1 → 2 → 3 → 1. Al activar Sub 2 en 97,5 s cambiaron 1211 píxeles y al activar Sub 3 en 94 s cambiaron 9976, tomando diferencias superiores a 25 en rojo. Al desactivarlas se recuperó la imagen de referencia en ambos casos con el mismo umbral. Se leyó simultáneamente +50 ms de audio y −100 ms de subtítulos. La prueba verifica selección y composición, sin medir sincronía labial ni la salida física de los altavoces.

## Integración en Electron

![Avisos de audio y CC sobre un vídeo de prueba](track-notices.jpg)

Los avisos muestran la selección confirmada durante 1,9 segundos, con iconos vectoriales de Lucide. El vídeo sintético carece de etiquetas de idioma. Los eventos de ratón pasan al reproductor. Se respeta la preferencia de movimiento reducido.

La [prueba de Electron](../scripts/smoke.cjs) comprueba información, códecs, pistas en Ajustes, cambios de audio y subtítulos con teclado, captura PNG de 480 × 270, avance de fotograma, reproducción HTTP en localhost y rechazo de una dirección file. También comprueba la animación al entrar y salir de Ajustes, los colores del deslizador en cinco temas, los saltos de reproducción, la iluminación durante el vídeo y el diseño compacto. La lectura de bitrate depende de los datos disponibles en libmpv. La prueba de red utiliza un recurso directo, sin autenticación ni páginas de servicios de vídeo.
