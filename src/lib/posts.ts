import type { CollectionEntry } from 'astro:content';

import { isLocale, type Locale, locales } from './locale';

export type PostEntry = CollectionEntry<'posts'>;

export type PostPair = { slug: string; posts: Partial<Record<Locale, PostEntry>> };
export type TranslatedPostPair = { slug: string; posts: Record<Locale, PostEntry> };

export function parsePostId(id: string) {
  let bare = id;
  if (bare.endsWith('.mdx')) {
    bare = bare.slice(0, -4);
  } else if (bare.endsWith('.md')) {
    bare = bare.slice(0, -3);
  }
  const slash = bare.indexOf('/');
  const locale = slash === -1 ? bare : bare.slice(0, slash);
  const filenameSlug = slash === -1 ? '' : bare.slice(slash + 1);
  if (!isLocale(locale) || filenameSlug.length === 0 || filenameSlug.includes('/')) {
    throw new Error(`Invalid post id "${id}". Expected <locale>/<filename>.md or .mdx`);
  }
  return { locale, filenameSlug };
}

export function getPostLocale(post: PostEntry): Locale {
  return post.data.locale ?? parsePostId(post.id).locale;
}

export function getPostSlug(post: PostEntry): string {
  return post.data.slug ?? parsePostId(post.id).filenameSlug;
}

export function publishedPosts(entries: PostEntry[], locale?: Locale) {
  const filtered = entries.filter(
    (entry) => !entry.data.draft && (!locale || getPostLocale(entry) === locale),
  );
  return filtered.toSorted(
    (a, b) => b.data.publishedDate.valueOf() - a.data.publishedDate.valueOf(),
  );
}

export function pairPostsBySlug(posts: PostEntry[]): PostPair[] {
  const bySlug = new Map<string, Partial<Record<Locale, PostEntry>>>();

  for (const post of posts) {
    const slug = getPostSlug(post);
    const pair = bySlug.get(slug) ?? {};
    pair[getPostLocale(post)] = post;
    bySlug.set(slug, pair);
  }

  return [...bySlug.entries()].map(([slug, postsByLocale]) => ({ slug, posts: postsByLocale }));
}

const isComplete = (posts: PostPair['posts']) => locales.every((locale) => posts[locale]);

export function translatedPairs(pairs: PostPair[]): TranslatedPostPair[] {
  const missing: PostPair[] = [];
  const complete: TranslatedPostPair[] = [];
  for (const pair of pairs) {
    if (isComplete(pair.posts)) {
      complete.push(pair as TranslatedPostPair);
    } else {
      missing.push(pair);
    }
  }
  if (missing.length > 0) {
    console.warn(
      `Skipping incomplete translations: ${missing
        .map(({ slug, posts }) => `${slug}: missing ${locales.filter((l) => !posts[l]).join(', ')}`)
        .join(', ')}`,
    );
  }
  return complete;
}

export function collectTags(posts: PostEntry[]) {
  const tags = new Set<string>();
  for (const post of posts) {
    for (const tag of post.data.tags) {
      tags.add(tag);
    }
  }
  return [...tags].toSorted((a, b) => a.localeCompare(b));
}

export function indexPostsByTag(posts: PostEntry[]): Map<string, PostEntry[]> {
  const index = new Map<string, PostEntry[]>();
  for (const post of posts) {
    for (const tag of new Set(post.data.tags)) {
      const list = index.get(tag);
      if (list) {
        list.push(post);
      } else {
        index.set(tag, [post]);
      }
    }
  }
  return index;
}
