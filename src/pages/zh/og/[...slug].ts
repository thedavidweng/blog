import { OGImageRoute } from 'astro-og-canvas';

import { ogImageOptions } from '../../../lib/og';
import { getOgPages } from '../../../lib/static-paths';

const pages = await getOgPages('zh');

export const { getStaticPaths, GET } = await OGImageRoute({
  pages,
  getImageOptions: (_path, page) => ogImageOptions(page, 'zh'),
});
