/**
 * Checks on the content in src/data/ that span files or need the file system:
 * linked files exist, settings match the BibTeX, lists are in order.
 * Field types and formats are checked by the Zod schemas (schema.test.ts).
 */
import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import { describe, expect, it } from 'vitest';
import { authorList, dateRange, fullDate, monthYear, papers, profile, talks, time } from '../../src/lib/data';
import { parseBibtex } from '../../src/lib/bibtex';

const root = process.cwd();
const read = (file: string) => fs.readFileSync(path.join(root, file), 'utf8');

/** Site-path links must point to a file that exists in public/. */
function expectValidLink(url: string) {
  if (url.startsWith('/')) expect(fs.existsSync(path.join(root, 'public', decodeURI(url))), `missing file public${url}`).toBe(true);
}

describe('profile.yaml', () => {
  it('links only to files that exist', () => {
    for (const link of [...profile.links, profile.organisation]) expectValidLink(link.url);
    for (const e of profile.education) if (e.link) expectValidLink(e.link.url);
  });

  it.each([
    ['experience', profile.experience],
    ['education', profile.education],
  ] as const)('lists %s newest first', (_, items) => {
    const starts = items.map((i) => i.start);
    expect(starts).toEqual([...starts].sort().reverse());
  });
});

describe('talks.yaml', () => {
  it('lists talks newest first, linking only to files that exist', () => {
    expect(talks.length).toBeGreaterThan(0);
    for (const talk of talks) {
      for (const link of talk.links ?? []) expectValidLink(link.url);
      if (talk.image) expect(fs.existsSync(path.join(root, 'src/assets/talks', talk.image)), `missing image ${talk.image}`).toBe(true);
    }
    const starts = talks.map((t) => t.start);
    expect(starts).toEqual([...starts].sort().reverse());
  });
});

describe('publications.bib and papers.yaml', () => {
  const entries = parseBibtex(read('src/data/publications.bib'));
  const settings: Record<string, { image?: string; featured?: boolean; code?: string }> = YAML.parse(read('src/data/papers.yaml')) ?? {};

  it('has unique citation keys', () => {
    const keys = entries.map((e) => e.key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('gives every paper a title, authors, venue and date', () => {
    expect(papers.length).toBe(entries.length);
    for (const p of papers) {
      expect(p.title, p.key).toBeTruthy();
      expect(p.authors.length, `${p.key} has no authors`).toBeGreaterThan(0);
      expect(p.venue, `${p.key} has no venue`).toBeTruthy();
      expect(p.date, `${p.key} has no date`).toBeInstanceOf(Date);
      expect(Number.isNaN(p.date!.getTime()), `${p.key} has an invalid date`).toBe(false);
    }
  });

  it('lists the site owner, spelled as in profile.yaml, on every paper', () => {
    for (const p of papers) expect(p.authors, p.key).toContain(profile.name);
  });

  it('leaves no LaTeX in titles, authors or venues', () => {
    for (const p of papers) {
      for (const text of [p.title, p.venue, ...p.authors]) expect(text, p.key).not.toMatch(/[{}\\$]/);
    }
  });

  it('only configures papers that exist, with images that exist', () => {
    for (const [key, s] of Object.entries(settings)) {
      expect(entries.map((e) => e.key), `papers.yaml key "${key}"`).toContain(key);
      if (s.image) expect(fs.existsSync(path.join(root, 'src/assets/papers', s.image)), `missing image ${s.image}`).toBe(true);
      if (s.code) expectValidLink(s.code);
    }
  });

  it('gives every paper a link, and only https links', () => {
    for (const p of papers) {
      expect(p.links.length, `${p.key} has no links`).toBeGreaterThan(0);
      for (const link of p.links) expect(link.url, p.key).toMatch(/^https:\/\//);
    }
  });

  it('sorts papers newest first', () => {
    const times = papers.map((p) => p.date!.getTime());
    expect(times).toEqual([...times].sort((a, b) => b - a));
  });
});

describe('formatting', () => {
  it('writes British dates in full', () => {
    expect(monthYear('2026-07-01')).toBe('July 2026');
    expect(fullDate('2024-09-27T17:00')).toBe('27 September 2024');
    expect(time('2024-09-27T17:00')).toBe('17:00');
    expect(dateRange('2024-09-16', '2026-03-01')).toBe('September 2024 – March 2026');
    expect(dateRange('2026-07-01')).toBe('July 2026 – Present');
  });

  it('formats every month (Hugo once dropped all but September)', () => {
    const months = Array.from({ length: 12 }, (_, m) => monthYear(`2026-${String(m + 1).padStart(2, '0')}-15`));
    expect(months).toEqual([
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December',
    ].map((m) => `${m} 2026`));
  });

  it('bolds only the site owner in author lists', () => {
    const html = authorList(['Jane Doe', profile.name]);
    expect(html).toMatch(new RegExp(`^Jane Doe, <strong[^>]*>${profile.name}</strong>$`));
  });
});

describe('md', () => {
  it('renders Markdown and opens external links in a new tab', async () => {
    const { md } = await import('../../src/lib/data');
    expect(md('See [PolyAI](https://poly.ai/) and [thesis](/uploads/x.pdf).')).toBe(
      '<p>See <a href="https://poly.ai/" target="_blank" rel="noopener">PolyAI</a> and <a href="/uploads/x.pdf">thesis</a>.</p>\n',
    );
    expect(md(undefined)).toBe('');
  });
});
