// `@astrojs/markdown-satteri` augments the `satteri` copy it depends on, which is
// not the copy this file imports, so register the same `astro` data key here.
declare module 'satteri' {
  interface DataMap {
    astro: { frontmatter: Record<string, unknown> };
  }
}

import getReadingTime from 'reading-time';
import { defineMdastPlugin, type MdastNode, type MdastVisitorContext } from 'satteri';

export const readingTimePlugin = () => {
  let done = false;
  const compute = (node: Readonly<MdastNode>, ctx: MdastVisitorContext) => {
    if (done) return;
    done = true;
    let root = ctx.parent(node);
    if (!root) return;
    while (ctx.parent(root) !== undefined) root = ctx.parent(root)!;
    ctx.data.astro!.frontmatter.readingTime = getReadingTime(ctx.textContent(root));
  };
  return defineMdastPlugin({
    name: 'reading-time',
    // Fire on any block-level node — the `done` flag ensures we compute once.
    // Covers posts that contain only headings, code blocks, lists, etc.
    paragraph: compute,
    heading: compute,
    code: compute,
    list: compute,
    blockquote: compute,
    table: compute,
    html: compute,
  });
};
