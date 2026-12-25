import { getCollection } from 'astro:content';

import type { Locale } from './locale';
import {
  collectTags,
  indexPostsByTag,
  pairPostsBySlug,
  type PostEntry,
  publishedPosts,
  translatedPairs,
  type TranslatedPostPair,
} from './posts';

const publishedCache = new Map<Locale | undefined, Promise<PostEntry[]>>();

let entriesCache: ReturnType<typeof getCollection<'posts'>> | undefined;

function getAllEntries() {
  entriesCache ??= getCollection('posts');
  return entriesCache;
}

export function getPublishedPosts(locale?: Locale): Promise<PostEntry[]> {
  const cached = publishedCache.get(locale);
  if (cached) {
    return cached;
  }
  const promise = getAllEntries().then((entries) => publishedPosts(entries, locale));
  publishedCache.set(locale, promise);
  return promise;
}

let translatedPairsCache: Promise<TranslatedPostPair[]> | undefined;

export function assertTranslatedPostPairs(): Promise<TranslatedPostPair[]> {
  translatedPairsCache ??= getPublishedPosts().then((posts) =>
    translatedPairs(pairPostsBySlug(posts)),
  );
  return translatedPairsCache;
}

const tagsCache = new Map<Locale, Promise<string[]>>();

export function getTags(locale: Locale): Promise<string[]> {
  const cached = tagsCache.get(locale);
  if (cached) {
    return cached;
  }
  const promise = getPublishedPosts(locale).then((posts) => collectTags(posts));
  tagsCache.set(locale, promise);
  return promise;
}

const postsByTagCache = new Map<Locale, Promise<Map<string, PostEntry[]>>>();

function getTagIndex(locale: Locale): Promise<Map<string, PostEntry[]>> {
  const cached = postsByTagCache.get(locale);
  if (cached) {
    return cached;
  }
  const promise = getPublishedPosts(locale).then((posts) => indexPostsByTag(posts));
  postsByTagCache.set(locale, promise);
  return promise;
}

export async function getPostsByTag(locale: Locale, tag: string): Promise<PostEntry[]> {
  return (await getTagIndex(locale)).get(tag) ?? [];
}
