const previews = import.meta.glob<string>('/mockups/stitch/*.png', {
  eager: true,
  import: 'default',
  query: '?url',
});

const brand = import.meta.glob<string>('/assets/brand/{logo,cover}.png', {
  eager: true,
  import: 'default',
  query: '?url',
});

export const logo = brand['/assets/brand/logo.png'];
export const cover = brand['/assets/brand/cover.png'];

const catalog = [
  {
    id: 'theater',
    title: 'Teatro',
    description: 'Iluminación ambiental, pistas y controles de reproducción en una sola vista.',
  },
  {
    id: 'library',
    title: 'Biblioteca',
    description: 'Colecciones de audio y video con accesos a álbumes, pistas y vistas previas.',
  },
  {
    id: 'inspector',
    title: 'Información multimedia',
    description: 'Inspección de contenedor, códecs, pistas y estadísticas de reproducción.',
  },
  {
    id: 'effects',
    title: 'Ecualizador',
    description: 'Diez bandas, ajustes de ganancia y controles de frecuencia y ancho de banda.',
  },
  {
    id: 'studio',
    title: 'Masterización',
    description: 'Curva de respuesta, preamplificación y edición de la banda seleccionada.',
  },
  {
    id: 'convert',
    title: 'Conversión',
    description: 'Selección de origen, destino y perfiles de exportación para conversiones por lotes.',
  },
  {
    id: 'jobs',
    title: 'Cola de exportación',
    description: 'Progreso de cada archivo y parámetros del perfil de salida.',
  },
];

export const studies = catalog.flatMap((study) => {
  const src = previews[`/mockups/stitch/${study.id}.png`];
  return src ? [{ ...study, src }] : [];
});
