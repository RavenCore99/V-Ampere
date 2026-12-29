# Iluminación de 360° en Brave y V-Ampere

Se utilizó la pestaña de YouTube existente y se restauró la página de inicio. En ambos vídeos el elemento de vídeo medía 1259 × 708 píxeles CSS y el lienzo `ambientlight__projector` de la extensión medía 629 × 529 píxeles internos.

- En [Big Buck Bunny](https://www.youtube.com/watch?v=aqz-KE-bpKQ&t=35s), a los 41,9 y 45,2 segundos, el verde y el amarillo de la hierba se prolongaban por las esquinas. La zona oscura de la madriguera se ensanchó hacia la derecha bajo el vídeo y desplazó el naranja del suelo.
- En [Minami](https://www.youtube.com/watch?v=766qmHTc2ro), entre 0,3 y 4,4 segundos, las bandas negras mantenían oscuros los márgenes superior e inferior. El azul y el blanco se proyectaban por los lados con diagonales visibles en las esquinas. A los 8,2 segundos los recortes observados se oscurecieron.

La comparación fue visual. Se conserva el [perfil medido](lighting/README.md) para la caída y la transición. V-Ampere excluye las bandas negras simétricas para que el color de la imagen útil llegue también arriba y abajo. El detector exige dos posiciones iluminadas por línea de muestreo para evitar que un punto aislado en una banda oculte el borde real.

La [prueba local](../scripts/palette.mjs) comprueba los cuatro lados con colores independientes, las cuatro esquinas de una proyección por cuadrantes, la correspondencia de la barra inferior y el reinicio tras un salto. También reproduce el fallo de la marca brillante en una banda negra. Las pruebas no miden la latencia física de la pantalla.
