# VLC en CachyOS

[Paneles y atajos para V-Ampere](panels.md) · [Evidencia de REA](rea.json) · [Mockups de Stitch](../../mockups/stitch/)

## Entorno comprobado

| Fuente | Resultado |
| --- | --- |
| Entrada de escritorio y `vlc --version` | `/usr/share/applications/vlc.desktop` ejecuta `/usr/bin/vlc --started-from-file %U`. VLC 3.0.24 Vetinari, x86-64. |
| REA MCP · `inspect_elf_dependencies` | El ejecutable requiere `libvlc.so.5`. El módulo `/usr/lib/vlc/plugins/gui/libqt_plugin.so` requiere `libvlccore.so.9`, Qt 6 Widgets, GUI, SVG, Core y X11. El JSON conserva los identificadores, hashes, dependencias, cobertura y límites de ambos análisis. |
| `pacman -Q` y bibliotecas locales | FFmpeg 2:9.1-4.1, mpv 1:0.42.0-4.1, `/usr/lib/libmpv.so.2`, WirePlumber 0.5.21-1.1. |
| `pw-cli info 0`, `pactl info` y `vlc --list` | Servidor activo `pipewire-0` 1.6.12 con compatibilidad PulseAudio. VLC enumera salida `pulse`, FFmpeg y decodificación VA-API. |
| `xdg-user-dir MUSIC` y `xdg-user-dir VIDEOS` | Ambos directorios existen en `~/Música` y `~/Vídeos`. Resolver con XDG antes de usar rutas alternativas. |

## Galería de la interfaz instalada

Se inició la interfaz Qt de libVLC con perfil temporal, configuración predeterminada, salida de audio simulada y plataforma Qt fuera de pantalla. Las capturas muestran los widgets reales con estilo Fusion en inglés. La apariencia del escritorio del usuario puede variar.

| Acción ejercitada | Capturas |
| --- | --- |
| Inicio y Ctrl+L | [Reproductor](screens/main.png) · [Lista](screens/queue.png) |
| Ctrl+R | [Archivos](screens/convert.png) · [Red](screens/network.png) · [Captura](screens/capture-device.png) · [Destino](screens/output.png) · [Perfil](screens/profile.png) |
| Ctrl+E | [Ecualizador](screens/equalizer.png) · [Compresor](screens/compressor.png) · [Espacializador](screens/spatializer.png) |
| Otras pestañas de efectos | [Vídeo](screens/video-effects.png) · [Recorte](screens/crop.png) · [Sincronización](screens/synchronization.png) |
| Ctrl+I y Ctrl+J | [Datos generales](screens/media.png) · [Códec](screens/codec.png) · [Estadísticas](screens/statistics.png) |
| Ctrl+P | [Preferencias](screens/preferences.png) |

Sin medios cargados, Convertir permanece desactivado y las estadísticas están vacías. Para abrir el destino y el editor de perfiles se seleccionó un tono WAV temporal de un segundo. Quedan sin probar la conversión, la reproducción, la aceleración por hardware y la ruta de audio efectiva.
