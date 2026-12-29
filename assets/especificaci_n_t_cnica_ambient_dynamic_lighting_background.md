# Especificación Técnica: Ambient Dynamic Lighting Background (Adaptive Glow)

## 1. Definición del Efecto y Concepto Visual
El **Ambient Light Effect** (también denominado *Adaptive Color Glow*, *Blurred Image Backdrop* o *Ambient Mode*) es una técnica de diseño de interfaz en la que los colores dominantes de un elemento multimedia central (como una imagen generada por IA, carátula de álbum o reproductor de video) se proyectan suavemente hacia el fondo del contenedor o de la pantalla completa.

### Anatomía Visual (Estilo App Gemini / Material You)
1. **Capa Base (Fondo Oscuro/Neutro):** Un lienzo base generalmente oscuro (ej. `#0A0A0C` o `#121316`) que garantiza el contraste y la legibilidad del texto (WCAG AA/AAA).
2. **Capa Ambiental (El Resplandor):** Una copia escalada y altamente desenfocada de la imagen original, o una malla de gradientes radiales generados a partir de los colores extraídos de la imagen.
3. **Capa de Difusión y Ruido (Opcional/Recomendado):** Un filtro de ruido sutil (*film grain*) o una máscara de gradiente (*vignette*) para evitar el *color banding* (bandas de color) y fundir los bordes hacia el color base.
4. **Capa de Contenido (Foreground):** La imagen nítida con bordes redondeados, sombras suaves y controles de interfaz flotantes con *glassmorphism* sutil.

---

## 2. Arquitectura de Implementación para Aplicaciones Web

Existen **dos enfoques principales** para lograr este efecto en la web, dependiendo de los requisitos de rendimiento y control:

### Enfoque A: Clonación Desenfocada por GPU (CSS `filter: blur()`)
* **Cómo funciona:** Se renderiza la misma imagen dos veces. La capa inferior se escala (`scale(1.2)` a `scale(1.5)`), se desenfoca agresivamente (`blur(60px)` - `blur(120px)`), se ajusta su saturación y se reduce su opacidad.
* **Pros:** Implementación ultrarrápida, fidelidad exacta a la distribución espacial de los colores de la imagen, acelerado por hardware (GPU).
* **Contras:** Desenfoques de radio muy alto (`>80px`) pueden consumir memoria VRAM en dispositivos móviles de gama baja si no se optimiza el tamaño de la imagen de fondo.

### Enfoque B: Extracción de Paleta + Mesh Gradient Dinámico (Canvas API / WebGL)
* **Cómo funciona:** Se dibuja la imagen en un `<canvas>` oculto de baja resolución (ej. `10x10` píxeles), se extraen los colores de las esquinas/centro y se inyectan como variables CSS (`--color-1`, `--color-2`, etc.) que alimentan gradientes radiales animados.
* **Pros:** Rendimiento extremo (60fps garantizados), permite animar el movimiento de las luces independientemente de la imagen, ideal para transiciones suaves entre imágenes.
* **Contras:** Requiere manejo de políticas CORS (`crossOrigin="anonymous"`) si las imágenes provienen de dominios externos.

---

## 3. Implementación Base: Efecto Exacto Estilo Gemini (HTML + CSS + JS)

Esta implementación utiliza el **Enfoque A optimizado** con transiciones cruzadas (*crossfade*) suaves cuando cambia la imagen generada.

```html
<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Gemini Ambient Lighting Effect</title>
  <style>
    :root {
      --bg-base: #0b0d11;
      --ambient-blur: 90px;
      --ambient-opacity: 0.55;
      --ambient-saturation: 1.6;
      --transition-speed: 0.8s;
    }

    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }

    body {
      background-color: var(--bg-base);
      color: #ffffff;
      font-family: system-ui, -apple-system, sans-serif;
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
      position: relative;
    }

    /* Contenedor del efecto ambiental */
    .ambient-stage {
      position: fixed;
      inset: 0;
      z-index: 0;
      pointer-events: none;
      overflow: hidden;
      /* Máscara radial para fundir los bordes con el fondo oscuro */
      mask-image: radial-gradient(circle at 50% 45%, black 20%, transparent 80%);
      -webkit-mask-image: radial-gradient(circle at 50% 45%, black 20%, transparent 80%);
    }

    /* Capa de luz dinámica */
    .ambient-glow {
      position: absolute;
      inset: -15%; /* Desbordamiento para evitar bordes blancos por el blur */
      width: 130%;
      height: 130%;
      object-fit: cover;
      filter: blur(var(--ambient-blur)) saturate(var(--ambient-saturation)) brightness(0.9);
      opacity: var(--ambient-opacity);
      transform: translateZ(0) scale(1.1); /* Fuerza aceleración por GPU */
      transition: opacity var(--transition-speed) cubic-bezier(0.22, 1, 0.36, 1),
                  transform 1.2s cubic-bezier(0.22, 1, 0.36, 1);
    }

    /* Contenedor principal de la UI */
    .content-wrapper {
      position: relative;
      z-index: 1;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 24px;
      padding: 24px;
      max-width: 520px;
      width: 100%;
    }

    /* Tarjeta de imagen principal */
    .image-card {
      width: 100%;
      aspect-ratio: 1 / 1;
      border-radius: 24px;
      overflow: hidden;
      box-shadow: 0 24px 48px -12px rgba(0, 0, 0, 0.6),
                  0 0 0 1px rgba(255, 255, 255, 0.1);
      background: #16181d;
    }

    .image-card img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
      transition: opacity 0.5s ease;
    }

    /* Controles de demostración */
    .controls {
      display: flex;
      gap: 12px;
      background: rgba(255, 255, 255, 0.06);
      backdrop-filter: blur(16px);
      -webkit-backdrop-filter: blur(16px);
      padding: 8px;
      border-radius: 999px;
      border: 1px solid rgba(255, 255, 255, 0.1);
    }

    button {
      background: transparent;
      border: none;
      color: #e2e8f0;
      padding: 10px 18px;
      border-radius: 999px;
      cursor: pointer;
      font-size: 14px;
      font-weight: 500;
      transition: background 0.2s, color 0.2s;
    }

    button:hover {
      background: rgba(255, 255, 255, 0.12);
      color: #ffffff;
    }
  </style>
</head>
<body>

  <!-- Fondo Ambiental -->
  <div class="ambient-stage">
    <img id="ambient-bg" class="ambient-glow" src="" alt="" aria-hidden="true">
  </div>

  <!-- Primer Plano -->
  <main class="content-wrapper">
    <div class="image-card">
      <img id="main-image" src="" alt="Imagen generada">
    </div>

    <div class="controls">
      <button onclick="changeScene(0)">Neón Cyberpunk</button>
      <button onclick="changeScene(1)">Atardecer Cálido</button>
      <button onclick="changeScene(2)">Bosque Etéreo</button>
    </div>
  </main>

  <script>
    const scenes = [
      "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=800&q=80",
      "https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=800&q=80",
      "https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=800&q=80"
    ];

    const mainImg = document.getElementById('main-image');
    const ambientBg = document.getElementById('ambient-bg');

    function changeScene(index) {
      const url = scenes[index];
      
      // Desvanecer suavemente antes de cambiar fuente
      ambientBg.style.opacity = '0';
      
      const loader = new Image();
      loader.src = url;
      loader.onload = () => {
        mainImg.src = url;
        ambientBg.src = url;
        // Restaurar opacidad ambiental
        requestAnimationFrame(() => {
          ambientBg.style.opacity = 'var(--ambient-opacity)';
        });
      };
    }

    // Inicializar primera escena
    changeScene(0);
  </script>
</body>
</html>
```

---

## 4. Variaciones del Efecto para Diferentes Casos de Uso

Los agentes pueden seleccionar e implementar cualquiera de las siguientes variaciones según la estética de la aplicación web:

### Variación 1: Breathing Ambient Light (Luz Ambiental Orgánica / Respiración)
Ideal para pantallas de carga o generación de contenido con IA (mientras el usuario espera el resultado, el fondo pulsa suavemente con los colores de la vista previa o del estado).

```css
@keyframes ambient-breathe {
  0%, 100% {
    transform: scale(1.1) rotate(0deg);
    opacity: 0.45;
    filter: blur(85px) saturate(1.4);
  }
  50% {
    transform: scale(1.25) rotate(3deg);
    opacity: 0.65;
    filter: blur(110px) saturate(1.8);
  }
}

.ambient-glow--breathing {
  animation: ambient-breathe 8s ease-in-out infinite;
}
```

### Variación 2: Extracción Dinámica con Canvas + Mesh Gradient (Cero Lag en Móviles)
Extrae 4 colores clave de la imagen mediante un `<canvas>` miniatura (`4x4` px) y construye un fondo de malla CSS puro. Evita el costo computacional de desenfocar imágenes grandes en tiempo real.

```javascript
/**
 * Extrae 4 colores representativos (esquinas) de un elemento <img>
 * Requiere que la imagen tenga crossOrigin="anonymous" si es externa.
 */
function extractCornerColors(imgElement) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  // Reducir a 2x2 píxeles: el navegador promedia los colores automáticamente
  canvas.width = 2;
  canvas.height = 2;

  ctx.drawImage(imgElement, 0, 0, 2, 2);
  const data = ctx.getImageData(0, 0, 2, 2).data;

  const getRgb = (offset) => `rgb(${data[offset]}, ${data[offset + 1]}, ${data[offset + 2]})`;

  return {
    topLeft: getRgb(0),
    topRight: getRgb(4),
    bottomLeft: getRgb(8),
    bottomRight: getRgb(12)
  };
}

// Aplicación a variables CSS del fondo
function applyDynamicMesh(colors, targetElement) {
  targetElement.style.background = `
    radial-gradient(circle at 15% 20%, ${colors.topLeft}, transparent 55%),
    radial-gradient(circle at 85% 20%, ${colors.topRight}, transparent 55%),
    radial-gradient(circle at 20% 80%, ${colors.bottomLeft}, transparent 55%),
    radial-gradient(circle at 80% 80%, ${colors.bottomRight}, transparent 55%),
    #0b0d11
  `;
}
```

### Variación 3: Card-Local Halo (Resplandor Localizado en Tarjeta)
En lugar de iluminar toda la pantalla, el resplandor emana exclusivamente detrás de la tarjeta de la imagen (usando el pseudoelemento `::before` o un contenedor hermano), ideal para galerías o feeds con múltiples imágenes simultáneas.

```css
.card-halo-container {
  position: relative;
  display: inline-block;
}

.card-halo-backdrop {
  position: absolute;
  inset: 8px; /* Ligeramente más pequeño que la tarjeta */
  transform: translateY(16px) scale(0.96);
  filter: blur(36px) saturate(1.7);
  opacity: 0.65;
  z-index: -1;
  border-radius: inherit;
  transition: transform 0.4s ease, opacity 0.4s ease;
}

.card-halo-container:hover .card-halo-backdrop {
  transform: translateY(20px) scale(1.02);
  opacity: 0.85;
}
```

### Variación 4: Light Mode Adaptive Tint (Adaptación para Temas Claros)
Cuando la aplicación web utiliza un tema claro (`#F8FAFC`), los colores oscuros de una imagen pueden hacer que el fondo luzca "sucio". En modo claro se debe elevar el brillo y usar `mix-blend-mode`.

```css
.theme-light .ambient-glow {
  filter: blur(100px) saturate(1.8) brightness(1.25);
  opacity: 0.35;
  mix-blend-mode: multiply;
}
```

---

## 5. Componente Reutilizable para React / Next.js (Tailwind CSS)

Bloque listo para copiar e integrar en arquitecturas modernas basadas en componentes:

```tsx
import React, { useState, useEffect } from 'react';

interface AmbientBackdropProps {
  imageUrl: string;
  intensity?: 'low' | 'medium' | 'high';
  children: React.ReactNode;
}

export const AmbientBackdrop: React.FC<AmbientBackdropProps> = ({
  imageUrl,
  intensity = 'medium',
  children,
}) => {
  const [activeSrc, setActiveSrc] = useState(imageUrl);
  const [isTransitioning, setIsTransitioning] = useState(false);

  const opacityMap = {
    low: 'opacity-30',
    medium: 'opacity-55',
    high: 'opacity-75',
  };

  useEffect(() => {
    if (imageUrl === activeSrc) return;
    setIsTransitioning(true);
    const img = new Image();
    img.src = imageUrl;
    img.onload = () => {
      setActiveSrc(imageUrl);
      setIsTransitioning(false);
    };
  }, [imageUrl, activeSrc]);

  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-[#0a0b0e] text-white">
      {/* Capa Ambiental */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
        style={{
          maskImage: 'radial-gradient(circle at 50% 40%, black 15%, transparent 75%)',
          WebkitMaskImage: 'radial-gradient(circle at 50% 40%, black 15%, transparent 75%)',
        }}
      >
        <img
          src={activeSrc}
          alt=""
          className={`h-[130%] w-[130%] -translate-x-[15%] -translate-y-[15%] object-cover blur-[90px] saturate-150 transition-opacity duration-700 ease-out will-change-transform ${
            isTransitioning ? 'opacity-0' : opacityMap[intensity]
          }`}
        />
      </div>

      {/* Capa de Contenido */}
      <div className="relative z-10">{children}</div>
    </div>
  );
};
```

---

## 6. Reglas de Optimización y Mejores Prácticas para Agentes

Al generar código que implemente este patrón, el agente debe cumplir las siguientes directrices técnicas:

1. **Prevenir *Color Banding* (Bandas de Degradado):** Los desenfoques extensos en pantallas de 8 bits generan anillos visibles. Añadir una textura SVG de ruido (*noise*) con `opacity: 0.03` sobre el fondo ambiental suaviza las transiciones cromáticas.
2. **Aislamiento de Capas (`will-change` / `translateZ(0)`):** El filtro `blur()` es costoso si se repinta en cada frame. Mantener el elemento ambiental en su propia capa de composición GPU y animar **únicamente** `opacity` y `transform` (nunca animar el valor de `blur()` directamente).
3. **Downsampling de la Imagen Ambiental:** Si la aplicación maneja imágenes en 4K, pasar una versión en miniatura (`thumbnail` de `100px` a `200px` de ancho) a la capa `.ambient-glow`. Como la imagen estará desenfocada a `90px`, el ojo humano no percibe la baja resolución, pero el consumo de memoria GPU se reduce en un **95%**.
4. **Accesibilidad y Contraste:** Garantizar que cualquier texto sobre el fondo ambiental tenga un contraste mínimo de `4.5:1` utilizando contenedores con fondo semitransparente (`rgba(15, 17, 21, 0.65)`) y `backdrop-filter: blur(12px)`.
5. **Preferencia de Movimiento Reducido:** Respetar `@media (prefers-reduced-motion: reduce)` desactivando las animaciones de respiración o rotación ambiental.