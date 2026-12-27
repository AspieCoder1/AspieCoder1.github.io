import type { ImageMetadata } from 'astro';

// All images under src/assets/, so data files can refer to them by file name.
const files = import.meta.glob<{ default: ImageMetadata }>('../assets/**/*.{png,jpg,jpeg,webp,avif}', { eager: true });

export function image(folder: 'papers' | 'talks', name?: string): ImageMetadata | undefined {
  if (!name) return undefined;
  const found = files[`../assets/${folder}/${name}`];
  if (!found) throw new Error(`Image not found: src/assets/${folder}/${name}`);
  return found.default;
}
