/**
 * Turns publications.bib into paper data, using @retorquere/bibtex-parser
 * (the parser behind Zotero's Better BibTeX) for LaTeX, names and errors.
 */
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { initSync, parse, parseVerbatim, type Entry, type Name, type VerbatimEntry } from '@retorquere/bibtex-parser';
import type { Link, PaperSettings } from './schema';

// The parser is WebAssembly: load it once, synchronously, from node_modules.
const require = createRequire(path.join(process.cwd(), 'package.json'));
initSync({ module: fs.readFileSync(require.resolve('@retorquere/bibtex-parser/bibtex_parser_bg.wasm')) });

export interface PaperData {
  key: string;
  title: string;
  authors: string[];
  venue: string;
  date: Date;
  abstract?: string;
  links: Link[];
  citation: string;
  featured: boolean;
  /** Path relative to papers.yaml; content collections turn it into an image. */
  image?: string;
}

/**
 * The parser returns light HTML markup (<i>, <b>, <sup>, <span class="nocase">)
 * without escaping other characters, so strip the markup and keep plain text.
 */
export const plain = (text: string) =>
  text
    .replace(/<\/?(?:i|b|em|strong|sup|sub|sc|span|a)>|<(?:span|a) (?:class|href)="[^"]*">/g, '')
    .normalize('NFC') // the parser writes accents as combining characters
    .replace(/\s+/g, ' ')
    .trim();

/** "First von Last, Jr." from a parsed name; organisations come through whole. */
export const nameOf = (n: Name) =>
  plain(n.name ?? [n.firstName, n.prefix, n.lastName].filter(Boolean).join(' ') + (n.suffix ? ` ${n.suffix}` : ''));

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** A UTC date, or an error for one that does not exist, such as 31 February. */
function realDate(year: number, month: number, day: number): Date {
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    throw new Error(`has a date that does not exist (year ${year}, month ${month}, day ${day})`);
  }
  return date;
}

/** Month number from a number or an English name; a missing month counts as January. */
function monthNumber(text: string): number {
  if (!text) return 1;
  const month = /^\d+$/.test(text) ? Number(text) : MONTHS.indexOf(text.slice(0, 3)) + 1;
  if (month < 1 || month > 12) throw new Error(`month "${text}" is not a month`);
  return month;
}

/**
 * biblatex `date` (the start, if a range), else `year` + `month` + `day`. The month can be a
 * number, a name, or PMLR's "11 Dec" or "06--11 Aug". Throws on anything it cannot read.
 */
export function parseDate(f: Record<string, unknown>): Date {
  if (f.date) {
    const start = String(f.date).split('/')[0];
    if (!/^\d{4}(-\d{2}){0,2}$/.test(start)) throw new Error(`date "${f.date}" must be written YYYY, YYYY-MM or YYYY-MM-DD`);
    const [year, month = 1, day = 1] = start.split('-').map(Number);
    return realDate(year, month, day);
  }
  const year = Number(f.year);
  if (!year) throw new Error('needs a date or year');
  const monthField = String(f.month ?? '').trim().toLowerCase();
  const [, dayInMonth, monthName] = monthField.match(/^(\d{1,2})(?:\s*[-–]+\s*\d{1,2})?\s+([a-z]+)/) ?? [];
  return realDate(year, monthNumber(monthName ?? monthField), Number(f.day) || Number(dayInMonth) || 1);
}

const isArxiv = (f: Entry['fields']) => (f.eprinttype ?? f.archiveprefix ?? '').toLowerCase() === 'arxiv';

function venueOf(f: Entry['fields']): string {
  const venue = f.booktitle ?? f.journal ?? f.journaltitle ?? f.howpublished;
  if (venue) return plain(venue);
  if (isArxiv(f) && f.eprint) return `arXiv preprint arXiv:${f.eprint}`;
  return plain((f.publisher ?? f.institution ?? f.school ?? []).join(', '));
}

function linksOf(f: Entry['fields'], code?: string): Link[] {
  const https = (url: string) => url.replace(/^http:\/\//, 'https://');
  const links: Link[] = [];
  if (f.pdf) links.push({ label: 'PDF', url: https(f.pdf) });
  if (isArxiv(f) && f.eprint) links.push({ label: 'arXiv', url: `https://arxiv.org/abs/${f.eprint}` });
  // Some exports give the DOI as a full link.
  if (f.doi) links.push({ label: 'DOI', url: `https://doi.org/${f.doi.replace(/^(https?:\/\/(dx\.)?doi\.org\/|doi:\s*)/i, '')}` });
  if (f.url && !links.some((l) => l.url === https(f.url))) links.push({ label: 'Paper', url: https(f.url) });
  if (code) links.push({ label: 'Code', url: code });
  return links;
}

/** Fields left out of the Cite box: long, personal (Zotero file paths) or not bibliographic. */
const PRIVATE_FIELDS = new Set(['abstract', 'file', 'urldate', 'keywords', 'annote', 'note', 'pubstate']);

/** Conventional field order for the Cite box; any others follow alphabetically. */
const FIELD_ORDER = [
  'title', 'shorttitle', 'author', 'editor', 'booktitle', 'journal', 'journaltitle', 'series', 'volume', 'number',
  'pages', 'date', 'year', 'month', 'publisher', 'address', 'doi', 'eprint', 'eprinttype', 'eprintclass', 'url', 'pdf',
];
const rank = (name: string) => (FIELD_ORDER.includes(name) ? FIELD_ORDER.indexOf(name) : FIELD_ORDER.length);

/** A tidy BibTeX entry for the Cite box, from the entry's original (verbatim) field text. */
export function toCitation(entry: VerbatimEntry): string {
  const fields = Object.entries(entry.fields)
    .filter(([name]) => !PRIVATE_FIELDS.has(name))
    .sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b));
  const width = Math.max(...fields.map(([name]) => name.length));
  const lines = fields.map(([name, value]) => `  ${name.padEnd(width)} = {${value}}`);
  return `@${entry.type}{${entry.key},\n${lines.join(',\n')}\n}`;
}

/** One paper, from its parsed and verbatim entries. Errors are completed with the file and key by the caller. */
function toPaper(entry: Entry, raw: VerbatimEntry, settings: PaperSettings[string] = {}): PaperData {
  // In BibTeX a bare % starts a comment, so "94.93% accuracy" silently loses the rest of
  // the line. PMLR exports contain these: make it an error rather than a cut-off abstract.
  for (const [field, value] of Object.entries(raw.fields)) {
    if (entry.mode[field] !== 'verbatim' && /(^|[^\\])%/.test(value)) {
      throw new Error(`${field} has a bare "%", which BibTeX reads as a comment. Write it as \\%.`);
    }
  }
  const f = entry.fields;
  return {
    key: entry.key,
    title: plain(f.title ?? entry.key),
    authors: (f.author ?? []).map(nameOf),
    venue: venueOf(f),
    date: parseDate(f),
    abstract: f.abstract ? plain(f.abstract) : undefined,
    links: linksOf(f, settings.code),
    citation: toCitation(raw),
    featured: settings.featured ?? false,
    image: settings.image,
  };
}

/** Parse BibTeX source and combine it with papers.yaml settings. Throws on any problem. */
export function papersFromBibtex(source: string, settings: PaperSettings = {}): PaperData[] {
  // `english: []` keeps titles in the case they are written, instead of sentence-casing them.
  const library = parse(source, { english: [] });
  if (library.errors.length) {
    throw new Error(`publications.bib: ${library.errors.map((e) => e.error).join('; ')}`);
  }
  const verbatim = new Map(parseVerbatim(source).entries.map((e) => [e.key, e]));

  for (const key of Object.keys(settings)) {
    if (!verbatim.has(key)) throw new Error(`papers.yaml: "${key}" is not a citation key in publications.bib`);
  }

  const seen = new Set<string>();
  return library.entries
    .map((entry) => {
      try {
        if (seen.has(entry.key)) throw new Error('is used as the citation key of more than one entry');
        seen.add(entry.key);
        return toPaper(entry, verbatim.get(entry.key)!, settings[entry.key]);
      } catch (cause) {
        throw new Error(`publications.bib: ${entry.key} ${(cause as Error).message}`, { cause });
      }
    })
    .sort((a, b) => b.date.getTime() - a.date.getTime());
}
