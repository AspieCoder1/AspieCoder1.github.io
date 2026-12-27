import fs from 'node:fs';
import path from 'node:path';
import { marked } from 'marked';
import YAML from 'yaml';
import { latexToText, parseAuthors, parseBibtex, parseDate, toCitation } from './bibtex';

// Astro runs from the project root (this folder), so data paths are relative to it.
const dataFile = (name: string) => path.join(process.cwd(), 'src', 'data', name);
const readYaml = <T>(name: string): T => YAML.parse(fs.readFileSync(dataFile(name), 'utf8'));

export interface Link { label: string; url: string }

export interface Profile {
  name: string;
  role: string;
  organisation: Link & { name: string };
  location?: string;
  description: string;
  bio: string;
  links: Link[];
  interests: string[];
  experience: { role: string; organisation: string; start: string; end?: string; summary?: string }[];
  education: { degree: string; institution: string; start: string; end?: string; summary?: string; link?: Link }[];
}

export interface Talk {
  title: string;
  event: string;
  location?: string;
  start: string;
  end?: string;
  image?: string;
  summary?: string;
  abstract?: string;
  links?: Link[];
}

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

export const profile = readYaml<Profile>('profile.yaml');
export const talks = readYaml<Talk[]>('talks.yaml');

const paperSettings = readYaml<Record<string, { featured?: boolean; image?: string; code?: string }>>('papers.yaml') ?? {};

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
