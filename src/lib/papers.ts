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

/**
 * biblatex `date`, else `year` + `month` (a number, a name, or PMLR's "11 Dec" or "06--11 Aug")
 * + `day`. Throws if the month is not one, rather than guessing January.
 */
export function parseDate(f: Record<string, unknown>): Date | undefined {
  const date = typeof f.date === 'string' ? f.date.split('/')[0] : undefined;
  if (date && /^\d{4}(-\d{2}){0,2}$/.test(date)) {
    const [y, m = 1, d = 1] = date.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d));
  }
  const year = Number(f.year);
  if (!year) return undefined;
  const monthField = String(f.month ?? '').trim().toLowerCase();
  const dayInMonth = monthField.match(/^(\d{1,2})(?:\s*[-–]+\s*\d{1,2})?\s+([a-z]+)/);
  const monthText = dayInMonth ? dayInMonth[2] : monthField;
  const month = /^\d+$/.test(monthText) ? Number(monthText) - 1 : monthText ? MONTHS.indexOf(monthText.slice(0, 3)) : 0;
  if (month < 0 || month > 11) throw new Error(`month "${f.month}" is not a month`);
  const day = Number(f.day) || Number(dayInMonth?.[1]) || 1;
  return new Date(Date.UTC(year, month, day));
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
  if (f.doi) links.push({ label: 'DOI', url: `https://doi.org/${f.doi}` });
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

  return library.entries
    .map((entry): PaperData => {
      const f = entry.fields;
      const raw = verbatim.get(entry.key)!;
      // In BibTeX a bare % starts a comment, so "94.93% accuracy" silently loses the rest of
      // the line. PMLR exports contain these: make it an error rather than a cut-off abstract.
      for (const [field, value] of Object.entries(raw.fields)) {
        if (entry.mode[field] !== 'verbatim' && /(^|[^\\])%/.test(value)) {
          throw new Error(`publications.bib: ${entry.key} ${field} has a bare "%", which BibTeX reads as a comment. Write it as \\%.`);
        }
      }
      let date: Date | undefined;
      try {
        date = parseDate(f);
      } catch (e) {
        throw new Error(`publications.bib: ${entry.key} ${(e as Error).message}`);
      }
      if (!date) throw new Error(`publications.bib: ${entry.key} needs a date or year`);
      const s = settings[entry.key] ?? {};
      return {
        key: entry.key,
        title: plain(f.title ?? entry.key),
        authors: (f.author ?? []).map(nameOf),
        venue: venueOf(f),
        date,
        abstract: f.abstract ? plain(f.abstract) : undefined,
        links: linksOf(f, s.code),
        citation: toCitation(raw),
        featured: s.featured ?? false,
        image: s.image,
      };
    })
    .sort((a, b) => b.date.getTime() - a.date.getTime());
}
