import type { APIRoute } from 'astro';

import { getPublishedPosts } from '../lib/content';
import { postUrl } from '../lib/locale';
import { getPostLocale, getPostSlug } from '../lib/posts';
import { absoluteUrl, siteConfig } from '../site.config';

const profileLinks = siteConfig.social
  .filter(({ icon }) => icon !== 'home')
  .map(({ label, href }) => `- [${label}](${href})`);

function renderLlmsText(totalPosts: number, recentPosts: string) {
  return [
    '# David Blog',
    '',
    '> A personal blog by David Weng (@thedavidweng), exploring design, code, tools, finance, animation, and bilingual writing.',
    '',
    '## About',
    '',
    'Developer and analyst based in Vancouver, Canada.',
    'The blog covers three areas: thinking behind projects and works, observations on design / media / AI / internet, and notes on workflows / tools / explorations.',
    '',
    '## Links',
    '',
    `- [Posts](${absoluteUrl('/posts/')})`,
    `- [Tags](${absoluteUrl('/tags/')})`,
    `- [About](${absoluteUrl('/about/')})`,
    ...profileLinks,
    '',
    '## Projects',
    '',
    '**OpenLoop** — AI music generation tool (React + Rust/Tauri).',
    '**OpenKara** — Desktop karaoke with AI lyrics and pitch tracking.',
    '**Deck-Work** — Productivity tool for work sessions.',
    '',
    `## Recent Posts (${totalPosts} total)`,
    '',
    recentPosts || 'No published posts yet.',
    '',
    '## Machine-Readable Endpoints',
    '',
    `- ${absoluteUrl('/sitemap-index.xml')} — All pages`,
    `- ${absoluteUrl('/rss.xml')} — RSS feed (English)`,
    `- ${absoluteUrl('/zh/rss.xml')} — RSS feed (Chinese)`,
    '',
  ].join('\n');
}

// Generated from the content collection so stats and links never go stale; see ADR-0006.
export const GET: APIRoute = async () => {
  const published = await getPublishedPosts();

  const recentPosts = published
    .slice(0, 8)
    .map((post) => {
      const locale = getPostLocale(post);
      const url = absoluteUrl(postUrl(locale, getPostSlug(post)));
      const desc = post.data.description
        ? ` — ${post.data.description.slice(0, 120)}${post.data.description.length > 120 ? '...' : ''}`
        : '';
      return `- **[${post.data.title}](${url})** (${locale})${desc}`;
    })
    .join('\n');

  return new Response(renderLlmsText(published.length, recentPosts), {
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
    },
  });
};
