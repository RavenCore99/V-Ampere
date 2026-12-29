import { create } from 'zustand';
import { studies } from './studies';

type GalleryState = {
  selected: number;
  actualSize: boolean;
  select: (index: number) => void;
  move: (step: number) => void;
  toggleSize: () => void;
};

export const useGallery = create<GalleryState>((set) => ({
  selected: 0,
  actualSize: false,
  select: (selected) => set({ selected }),
  move: (step) =>
    set(({ selected }) => ({
      selected: (selected + step + studies.length) % studies.length,
    })),
  toggleSize: () => set(({ actualSize }) => ({ actualSize: !actualSize })),
}));
