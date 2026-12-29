# Guía Técnica de Animaciones, Micro-interacciones e Iluminación Dinámica para Agentes UI/UX

> **Propósito del Documento:** Este archivo sirve como base de conocimiento y vocabulario técnico estandarizado para agentes de inteligencia artificial encargados de diseñar, prototipar y programar interfaces modernas (Web, iOS, Android, Spatial UI).

---

## 1. Estados de Carga y Esqueletos (Loading & Skeletons)

### 1.1. Shimmer Effect (Efecto Destello / Barrido)
* **Definición:** Un gradiente lineal de luz que se desplaza de forma continua sobre un contenedor base (generalmente gris o translúcido) para simular que el contenido está cargando.
* **Uso ideal:** *Skeleton screens* (tarjetas, listas, perfiles) antes de que lleguen los datos de la API. Reduce la percepción del tiempo de espera frente a los spinners tradicionales.
* **Parámetros clave para el Agente:**
  * **Ángulo del gradiente:** `90deg` (horizontal) o `110deg` (diagonal sutil).
  * **Colores:** Base `#E2E8F0` (o `rgba(255,255,255,0.05)` en Dark Mode), destello `#F8FAFC` (o `rgba(255,255,255,0.15)`).
  * **Curva de tiempo:** `linear` o `ease-in-out`, duración entre `1.2s` y `1.8s` en bucle infinito (`infinite`).
* **Ejemplo CSS:**
  ```css
  .shimmer {
    background: linear-gradient(90deg, #1e293b 25%, #334155 50%, #1e293b 75%);
    background-size: 200% 100%;
    animation: shimmer-move 1.5s infinite linear;
  }
  @keyframes shimmer-move {
    0% { background-position: 200% 0; }
    100% { background-position: -200% 0; }
  }
  ```

### 1.2. Skeleton Pulse (Respiración de Esqueleto)
* **Definición:** Variación suave de la opacidad del contenedor sin desplazamiento de gradiente.
* **Uso ideal:** Interfaces minimalistas o dispositivos de bajo rendimiento donde el movimiento constante puede distraer o consumir mucha GPU.
* **Parámetros clave:** Opacidad alternando entre `0.4` y `1.0`, duración `2s`, curva `cubic-bezier(0.4, 0, 0.6, 1)`.

---

## 2. Spinners e Indicadores de Progreso

### 2.1. Ring / Arc Spinner (Anillo Clásico)
* **Definición:** Un círculo con un borde parcial visible que rota sobre su eje central.
* **Variante Moderna (Material / iOS):** El arco no solo gira, sino que su longitud se estira y encoge dinámicamente (`stroke-dasharray` y `stroke-dashoffset`).
* **Uso ideal:** Botones en estado `loading`, cargas rápidas (< 3 segundos).

### 2.2. Orbit & Dual-Ring Spinners
* **Definición:** Dos o más anillos concéntricos girando en direcciones opuestas o a diferentes velocidades, o puntos orbitando un centro.
* **Uso ideal:** Procesos complejos (ej. sincronización de datos, renderizado).

### 2.3. Dots Bounce / Wave (Puntos en Onda)
* **Definición:** Tres o más puntos alineados horizontalmente que escalan o se trasladan en el eje Y con un desfase temporal (*stagger delay* de `0.15s` entre cada punto).
* **Uso ideal:** Indicadores de escritura en chats (*"IA escribiendo..."*), procesos conversacionales.

### 2.4. Morphing Shape Spinner
* **Definición:** Una figura geométrica que cambia suavemente su `border-radius` (de cuadrado a círculo, a rombo) mientras rota.
* **Uso ideal:** Marcas creativas, dashboards modernos o pantallas de bienvenida (*Splash screens*).

---

## 3. Iluminación Dinámica y Color (Dynamic Lighting & Shaders)

Este grupo de técnicas busca dar profundidad física, reactividad al entorno y estética de próxima generación (Glassmorphism 2.0, Spatial Design, Bento Grids).

### 3.1. Dynamic Border Glow / Spotlight Hover (Iluminación por Cursor)
* **Definición:** Un halo de luz radial que sigue las coordenadas `(X, Y)` del puntero del ratón o el toque del usuario, iluminando los bordes o el fondo de una tarjeta.
* **Uso ideal:** *Bento Grids*, tarjetas de precios, paneles de control oscuros (*Dark Mode*).
* **Implementación lógica para el Agente:** Capturar `mousemove` en el contenedor, actualizar variables CSS `--mouse-x` y `--mouse-y`, y aplicar un `radial-gradient` en un pseudo-elemento `::before`.
* **Ejemplo CSS:**
  ```css
  .spotlight-card {
    background: radial-gradient(
      600px circle at var(--mouse-x) var(--mouse-y),
      rgba(255, 255, 255, 0.12),
      transparent 40%
    );
  }
  ```

### 3.2. Aurora / Mesh Gradients (Gradientes Orgánicos en Movimiento)
* **Definición:** Múltiples manchas de color difuminadas (`filter: blur(80px)`) que se mueven, rotan y escalan lentamente en segundo plano, mezclándose entre sí (`mix-blend-mode`).
* **Uso ideal:** Fondos de *Hero Sections*, pantallas de estado activo de asistentes de IA (como Siri o Gemini), fondos ambientales.
* **Paletas recomendadas:** Cian eléctrico (`#00F5D4`), Violeta profundo (`#7B2CBF`), Magenta (`#F72585`) sobre fondo `#09090B`.

### 3.3. Animated Conic Border (Borde de Luz Giratorio / Rayo)
* **Definición:** Un haz de luz que recorre el perímetro exacto de un botón o tarjeta mediante un `conic-gradient` rotando detrás de una máscara interior.
* **Uso ideal:** Botones de llamada a la acción principal (CTA), tarjetas destacadas ("Plan Pro"), indicadores de procesamiento de IA activo.
* **Estructura:** Contenedor padre con `overflow: hidden` + capa rotatoria con `conic-gradient(from 0deg, transparent 70%, #38bdf8 100%)` + capa interna con el color de fondo sólido dejando `1px` o `2px` de margen visible.

### 3.4. Ambient Backlight / Color Extraction (Retroiluminación Dinámica)
* **Definición:** Extraer los colores dominantes de una imagen, portada de álbum o video y proyectarlos como una sombra difusa (`box-shadow` o elemento duplicado con `blur` y alta saturación) detrás del elemento.
* **Uso ideal:** Reproductores multimedia, galerías de imágenes, previsualizaciones de video.

### 3.5. Iridescent / Holographic Foil (Reflejo Holográfico)
* **Definición:** Superposición de gradientes arcoíris con `mix-blend-mode: color-dodge` o `overlay` que cambian de ángulo e intensidad según la inclinación del dispositivo (giroscopio) o posición del cursor.
* **Uso ideal:** Insignias de logros, tarjetas coleccionables, elementos gamificados.

---

## 4. Micro-interacciones y Física (Motion Physics)

Para que las animaciones no se sientan robóticas, los agentes deben priorizar físicas basadas en resortes (*Springs*) sobre curvas de tiempo lineales.

### 4.1. Spring Physics (Física de Resorte)
* **Definición:** Animaciones gobernadas por masa, tensión (*stiffness*) y fricción (*damping*) en lugar de una duración fija en milisegundos.
* **Configuraciones estándar para Agentes (Framer Motion / SwiftUI):**
  * **Ágil / UI Táctil:** `stiffness: 400, damping: 30, mass: 1` (Ideal para botones, toggles, modales).
  * **Suave / Fluido:** `stiffness: 120, damping: 20, mass: 1` (Ideal para transiciones de página o paneles laterales).
  * **Elástico / Juguetón:** `stiffness: 300, damping: 15, mass: 0.8` (Ideal para notificaciones, badges, reacciones).

### 4.2. Magnetic Pull (Atracción Magnética)
* **Definición:** Cuando el cursor se acerca a un botón o ícono, este se desplaza ligeramente hacia el cursor (ej. 20-30% de la distancia) y vuelve a su origen con efecto resorte al alejarse.
* **Uso ideal:** Botones de navegación, íconos de redes sociales, botones flotantes (FAB).

### 4.3. Layout Transitions / Shared Element (Morphing de Contenedores)
* **Definición:** Transición fluida de posición y tamaño cuando un elemento cambia de estado (ej. una tarjeta pequeña que se expande para ocupar toda la pantalla, o una píldora indicadora que se desliza entre pestañas activas).
* **Palabras clave para frameworks:** `layoutId` (Framer Motion), `View Transitions API` (Nativo Web), `matchedGeometryEffect` (SwiftUI).

### 4.4. Staggered Entrance (Entrada Escalonada)
* **Definición:** Al cargar una lista o cuadrícula, los elementos aparecen secuencialmente (opacidad `0 -> 1` y traslación `translateY(12px) -> 0`) con un retraso incremental de `40ms` a `80ms` por elemento.
* **Regla de oro:** El tiempo total de toda la cascada no debe superar los `600ms` para no bloquear la percepción de rapidez.

---

## 5. Diccionario de Prompts para Agentes de Diseño/Código

Utiliza estas palabras clave exactas al instruir a un agente para obtener resultados precisos:

| Objetivo Visual | Palabras Clave (Prompting) |
| :--- | :--- |
| **Carga elegante de tarjetas** | *"Skeleton screen with diagonal subtle shimmer effect, 1.5s linear infinite"* |
| **Botón con borde luminoso** | *"Button with rotating conic-gradient border beam, 1px inner mask, dark surface"* |
| **Tarjetas estilo Apple / Linear** | *"Bento grid with mouse-tracking radial spotlight border glow and subtle glassmorphism"* |
| **Fondo vivo para IA** | *"Ambient mesh aurora gradient background with slow organic morphing and heavy blur"* |
| **Interacción táctil rápida** | *"Tactile button with scale-down 0.96 on press and high-stiffness spring recovery"* |
| **Lista que aparece suave** | *"Staggered fade-up entrance animation with 50ms delay per child and ease-out-expo"* |

---

## 6. Reglas de Accesibilidad y Rendimiento (Guardrails para Agentes)

1. **Propiedades Aceleradas por GPU:** Animar únicamente `transform` (translate, scale, rotate) y `opacity`. Evitar animar `width`, `height`, `top`, `left` o `margin` siempre que sea posible.
2. **Soporte `prefers-reduced-motion`:** Todo agente debe incluir una media query que desactive los desplazamientos bruscos o luces parpadeantes si el usuario tiene activada la reducción de movimiento en su sistema operativo, reemplazándolos por fundidos simples (`opacity`).
3. **Contraste:** Los efectos de brillo (*glow*) e iluminación dinámica no deben comprometer la legibilidad del texto (mantener ratio mínimo WCAG AA de `4.5:1`).