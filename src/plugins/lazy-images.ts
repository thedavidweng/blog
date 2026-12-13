import { defineHastPlugin } from 'satteri';

import sharp from 'sharp';
import path from 'node:path';

export type ImageDimensions = { width?: number; height?: number };
export type ImageProbe = (src: string) => Promise<ImageDimensions | undefined>;

const probeCache = new Map<string, Promise<ImageDimensions | undefined>>();

export function clearImageProbeCache(): void {
  probeCache.clear();
}

const probePublicImage: ImageProbe = (src) => {
  const imagePath = path.join(process.cwd(), 'public', src);
  let cached = probeCache.get(imagePath);
  if (!cached) {
    cached = (async () => {
      try {
        const { width, height } = await sharp(imagePath).metadata();
        return { width, height };
      } catch {
        /* missing or unreadable image */
        return undefined;
      }
    })();
    probeCache.set(imagePath, cached);
  }
  return cached;
};

type HastElementLike = {
  properties?: Record<string, unknown> | undefined;
};

type PropertySetter = {
  setProperty(node: unknown, key: string, value: unknown): void;
};

// Probe local image dimensions to prevent CLS.
async function applyProbedDimensions(
  node: HastElementLike,
  ctx: PropertySetter,
  probe: ImageProbe,
  src: string,
) {
  try {
    const m = await probe(src);
    const props = node.properties ?? {};
    if (m?.width != null && props.width == null) ctx.setProperty(node, 'width', m.width);
    if (m?.height != null && props.height == null) ctx.setProperty(node, 'height', m.height);
  } catch {
    /* unreadable image: ship without dimensions */
  }
}

export const lazyImagesPlugin = (options?: { probe?: ImageProbe }) => {
  const probe = options?.probe ?? probePublicImage;
  return defineHastPlugin({
    name: 'lazy-images',
    element: {
      filter: ['img'],
      async visit(node, ctx) {
        const props = node.properties ?? {};

        if (props.loading == null) ctx.setProperty(node, 'loading', 'lazy');
        if (props.decoding == null) ctx.setProperty(node, 'decoding', 'async');

        const src = typeof props.src === 'string' ? props.src : '';
        // Add no-referrer to bypass hotlink protection for external images (e.g. Bilibili link cards)
        if (src.startsWith('http')) ctx.setProperty(node, 'referrerPolicy', 'no-referrer');
        if (src.startsWith('/')) await applyProbedDimensions(node, ctx, probe, src);
      },
    },
  });
};
