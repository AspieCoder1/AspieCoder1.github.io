/** The site's content, from the collections in src/content.config.ts. */
import { getCollection, getEntry, type CollectionEntry } from 'astro:content';

export type Profile = CollectionEntry<'profile'>['data'];
export type Talk = CollectionEntry<'talks'>['data'];
export type Paper = CollectionEntry<'papers'>['data'];
export type { Link } from './schema';

export const profile: Profile = (await getEntry('profile', 'profile'))!.data;

/** Newest first. */
export const talks: Talk[] = (await getCollection('talks')).map((t) => t.data).sort((a, b) => b.start.localeCompare(a.start));

/** Newest first. */
export const papers: Paper[] = (await getCollection('papers')).map((p) => p.data).sort((a, b) => b.date.getTime() - a.date.getTime());
