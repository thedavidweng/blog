import { defineHastPlugin } from 'satteri';

interface HastText {
  type: 'text';
  value: string;
}

interface HastElement {
  type: 'element';
  tagName: string;
  properties?: Record<string, unknown> | undefined;
  children: HastNode[];
}

type HastNode = HastText | HastElement | { type: string };

const VISIBLE_CHAR_RE = /[^\s\u200B-\u200D\uFEFF]/;

// Copy only property values Sätteri's op-stream can encode
// (string / number / boolean / array-of-string). Non-encodable values
// (e.g. objects, null) would throw "cannot encode replacement content".
function sanitizeEncodableProps(properties: Record<string, unknown>): Record<string, unknown> {
  const sanitized: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(properties)) {
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
      sanitized[key] = value;
    } else if (Array.isArray(value) && value.every((v) => typeof v === 'string')) {
      sanitized[key] = value;
    }
  }
  return sanitized;
}

/**
 * Paragraphs that contain only image(s) (optional soft breaks / whitespace between)
 * become one figure per image; non-empty alt → figcaption (bottom-right in CSS).
 */
export const figureCaptionsPlugin = defineHastPlugin({
  name: 'figure-captions',
  element: {
    filter: ['p'],
    visit(node, ctx) {
      const children = (node as unknown as HastElement).children;
      const substantive = children.filter((c) => !isSkippableBetweenImages(c));
      if (substantive.length === 0) return;
      if (!substantive.every((c) => c.type === 'element' && (c as HastElement).tagName === 'img'))
        return;

      const figures = substantive.map((child) => buildFigure(child as HastElement));

      // replaceNode on HAST accepts a single node, not an array — replace the
      // paragraph with the first figure and insert the rest after it.
      ctx.replaceNode(node, figures[0] as never);
      let after = node;
      for (let i = 1; i < figures.length; i++) {
        ctx.insertAfter(after, figures[i] as never);
        after = figures[i] as never;
      }
    },
  },
});

function buildFigure(img: HastElement): HastElement {
  const alt = typeof img.properties?.alt === 'string' ? img.properties.alt.trim() : '';

  const imgProps = sanitizeEncodableProps(img.properties ?? {});

  const figureChildren: HastNode[] = [
    {
      type: 'element',
      tagName: 'img',
      properties: imgProps,
      children: [],
    },
  ];
  if (alt) {
    figureChildren.push({
      type: 'element',
      tagName: 'figcaption',
      properties: { className: ['post-figure-caption'] },
      children: [{ type: 'text', value: alt }],
    });
  }

  return {
    type: 'element',
    tagName: 'figure',
    properties: { className: ['post-figure'] },
    children: figureChildren,
  };
}

/** Soft breaks, line ends, and invisible unicode often appear between stacked Markdown images. */
function isSkippableBetweenImages(node: HastNode): boolean {
  if (node.type === 'text') {
    return !VISIBLE_CHAR_RE.test((node as HastText).value);
  }
  if (node.type === 'element') {
    const t = (node as HastElement).tagName;
    return t === 'br' || t === 'wbr';
  }
  return false;
}
