import fs from 'node:fs';
import path from 'node:path';
import { marked } from 'marked';
import YAML from 'yaml';
import type { z } from 'zod';
import { latexToText, parseAuthors, parseBibtex, parseDate, toCitation } from './bibtex';
import * as schema from './schema';
import { validate, type Link, type Profile, type Talk } from './schema';

// Astro runs from the project root, so data paths are relative to it.
const dataFile = (name: string) => path.join(process.cwd(), 'src', 'data', name);

/** Read a YAML file from src/data/ and check it against its schema. */
function load<S extends z.ZodType>(schema: S, name: string): z.infer<S> {
  let value: unknown;
  try {
    value = YAML.parse(fs.readFileSync(dataFile(name), 'utf8'));
  } catch (error) {
    throw new Error(`Could not read src/data/${name}: ${(error as Error).message}`);
  }
  return validate(schema, value, name);
}

export type { Link, Profile, Talk };

export interface Paper {
  key: string;
  title: string;
  authors: string[];
  venue: string;
  date?: Date;
  abstract?: string;
  links: Link[];
  citation: string;
  featured: boolean;
  image?: string;
}

export const profile: Profile = load(schema.profile, 'profile.yaml');
export const talks: Talk[] = load(schema.talks, 'talks.yaml');

// An empty papers.yaml parses as null: treat it as no settings.
const paperSettings = load(schema.paperSettings.nullable(), 'papers.yaml') ?? {};

function venueOf(f: Record<string, string>): string {
  const venue = f.booktitle ?? f.journal ?? f.journaltitle ?? f.howpublished;
  if (venue) return latexToText(venue);
  if ((f.eprinttype ?? f.archiveprefix ?? '').toLowerCase() === 'arxiv' && f.eprint) return `arXiv preprint arXiv:${f.eprint}`;
  return latexToText(f.publisher ?? f.institution ?? f.school ?? '');
}

function linksOf(f: Record<string, string>, code?: string): Link[] {
  const links: Link[] = [];
  if (f.pdf) links.push({ label: 'PDF', url: f.pdf });
  const isArxiv = (f.eprinttype ?? f.archiveprefix ?? '').toLowerCase() === 'arxiv';
  if (isArxiv && f.eprint) links.push({ label: 'arXiv', url: `https://arxiv.org/abs/${f.eprint}` });
  if (f.doi) links.push({ label: 'DOI', url: `https://doi.org/${f.doi}` });
  if (f.url && !links.some((l) => l.url.replace(/^http:/, 'https:') === f.url.replace(/^http:/, 'https:'))) {
    links.push({ label: 'Paper', url: f.url.replace(/^http:\/\/arxiv/, 'https://arxiv') });
  }
  if (code) links.push({ label: 'Code', url: code });
  return links;
}

export const papers: Paper[] = parseBibtex(fs.readFileSync(dataFile('publications.bib'), 'utf8'))
  .map((entry) => {
    const f = entry.fields;
    const settings = paperSettings[entry.key] ?? {};
    return {
      key: entry.key,
      title: latexToText(f.title ?? entry.key),
      authors: parseAuthors(f.author ?? ''),
      venue: venueOf(f),
      date: parseDate(f),
      abstract: f.abstract ? latexToText(f.abstract) : undefined,
      links: linksOf(f, settings.code),
      citation: toCitation(entry),
      featured: settings.featured ?? false,
      image: settings.image,
    };
  })
  .sort((a, b) => (b.date?.getTime() ?? 0) - (a.date?.getTime() ?? 0));

for (const key of Object.keys(paperSettings)) {
  if (!papers.some((p) => p.key === key)) throw new Error(`papers.yaml: "${key}" is not a citation key in publications.bib`);
}

// Formatting helpers

/** Render Markdown, opening external links in a new tab like the rest of the site. */
export const md = (text?: string) =>
  text
    ? (marked.parse(text, { async: false }) as string).replace(/<a href="(https?:[^"]*)"/g, '<a href="$1" target="_blank" rel="noopener"')
    : '';

const ukDate = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...opts });
const toDate = (v: string | Date) => (v instanceof Date ? v : new Date(`${v}`.length <= 10 ? `${v}T00:00:00Z` : `${v}Z`));

export const monthYear = (v: string | Date) => ukDate({ month: 'long', year: 'numeric' }).format(toDate(v));
export const fullDate = (v: string | Date) => ukDate({ day: 'numeric', month: 'long', year: 'numeric' }).format(toDate(v));
export const time = (v: string | Date) => ukDate({ hour: '2-digit', minute: '2-digit', hour12: false }).format(toDate(v));
export const dateRange = (start: string, end?: string) => `${monthYear(start)} – ${end ? monthYear(end) : 'Present'}`;

/** Bold the site owner's name in an author list. */
export const authorList = (authors: string[]) =>
  authors.map((a) => (a === profile.name ? `<strong class="font-semibold text-gray-900 dark:text-white">${a}</strong>` : a)).join(', ');
