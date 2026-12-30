import { type CSSProperties, useEffect, useState } from 'react';
import { palette } from './colors';
import { desktop, type MediaItem } from './desktop';

export const skins = {
  cyber: 'CachyOS Cyber-Prism',
  retro: 'Retro-Winamp 2099',
  anime: 'Midnight Anime Lo-Fi',
  solaris: 'Solaris Minimalist',
  nocturne: 'Nocturno CRT',
  abyss: 'Abyssal Synthwave',
};
export type Skin = keyof typeof skins;
export type ColorMode = 'system' | 'dark' | 'light';
export type PlayerLayout = 'classic' | 'music';

const wallpapers = import.meta.glob<string>('../assets/themes/*.webp', { eager: true, query: '?url', import: 'default' });
export function skinWallpaper(skin: Skin) {
  const image = wallpapers[`../assets/themes/${skin}.webp`];
  return image ? `url("${image}")` : undefined;
}

export function useAppearance() {
  const [skin, setSkin] = useState<Skin>(() => {
    const saved = localStorage.getItem('amp-skin');
    return saved && Object.hasOwn(skins, saved) ? saved as Skin : 'cyber';
  });
  const [mode, setMode] = useState<ColorMode>(() => {
    const saved = localStorage.getItem('amp-theme');
    return saved === 'dark' || saved === 'light' ? saved : 'system';
  });
  const [systemLight, setSystemLight] = useState(() => matchMedia('(prefers-color-scheme: light)').matches);
  const [layout, setLayout] = useState<PlayerLayout>(() => localStorage.getItem('amp-player-layout') === 'classic' ? 'classic' : 'music');
  const [hideTitle, setHideTitle] = useState(() => localStorage.getItem('amp-hide-title') !== 'false');

  useEffect(() => {
    const preference = matchMedia('(prefers-color-scheme: light)');
    const update = () => setSystemLight(preference.matches);
    preference.addEventListener('change', update);
    update();
    return () => preference.removeEventListener('change', update);
  }, []);
  useEffect(() => { localStorage.setItem('amp-skin', skin); }, [skin]);
  useEffect(() => { localStorage.setItem('amp-theme', mode); }, [mode]);
  useEffect(() => { localStorage.setItem('amp-player-layout', layout); }, [layout]);
  useEffect(() => { localStorage.setItem('amp-hide-title', String(hideTitle)); }, [hideTitle]);

  const lightMode = mode === 'light' || (mode === 'system' && systemLight);
  return { skin, setSkin, mode, setMode, layout, setLayout, hideTitle, setHideTitle, lightMode };
}

// Prefer saturated accents when the dominant cover cluster is a neutral border.
export function coverPalette(pixels: Uint8Array) {
  const rich = new Uint8Array(pixels.length);
  let used = 0;
  for (let offset = 0; offset + 3 < pixels.length; offset += 4) {
    const b = pixels[offset], g = pixels[offset + 1], r = pixels[offset + 2];
    if (pixels[offset + 3] < 128 || Math.max(r, g, b) - Math.min(r, g, b) < 28) continue;
    rich.set(pixels.subarray(offset, offset + 4), used);
    used += 4;
  }
  return palette(used >= pixels.length * .08 ? rich.subarray(0, used) : pixels);
}

export function useAlbumColors(portrait?: MediaItem): CSSProperties | undefined {
  const [sample, setSample] = useState<{ art: string; colors: string[] }>();
  const { art, path } = portrait ?? {};
  useEffect(() => {
    if (!art || !path || !desktop) return;
    let current = true;
    desktop.artColors(path).then(pixels => {
      if (current && pixels?.length) setSample({ art, colors: coverPalette(pixels) });
    }).catch(() => { /* Keep the skin colors if the cover is unavailable. */ });
    return () => { current = false; };
  }, [art, path]);

  return sample && sample.art === art ? {
    '--album-main': sample.colors[0],
    '--album-accent': sample.colors[1],
  } as CSSProperties : undefined;
}
