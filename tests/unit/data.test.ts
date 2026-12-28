/**
 * Checks on the content in src/data/ that need the file system or span files:
 * linked files exist and papers match the profile. Field formats are checked
 * by the schemas (schema.test.ts); the BibTeX itself by papers.test.ts.
 */
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { authorList, dateRange, fullDate, md, monthYear, time } from '../../src/lib/format';
import { papers, profile, read, root, talks } from '../content';

/** Site-path links must point to a file that exists in public/. */
function expectFileForLink(url: string) {
  if (url.startsWith('/')) expect(fs.existsSync(path.join(root, 'public', decodeURI(url))), `missing file public${url}`).toBe(true);
}
/** Image paths are relative to the data file, in src/data/. */
const expectImage = (image: string | undefined) => {
  if (image) expect(fs.existsSync(path.join(root, 'src/data', image)), `missing image ${image}`).toBe(true);
};

describe('profile.yaml', () => {
  it('links only to files that exist', () => {
    for (const link of [...profile.links, profile.organisation]) expectFileForLink(link.url);
    for (const e of profile.education) if (e.link) expectFileForLink(e.link.url);
  });
});

describe('talks.yaml', () => {
  it('links only to files and images that exist', () => {
    expect(talks.length).toBeGreaterThan(0);
    for (const talk of talks) {
      for (const link of talk.links ?? []) expectFileForLink(link.url);
      expectImage(talk.image);
    }
  });

  it('gives every talk a unique start time (used as its id)', () => {
    const starts = talks.map((t) => t.start);
    expect(new Set(starts).size).toBe(starts.length);
  });
});

describe('publications.bib and papers.yaml', () => {
  it('has papers, each with a title, authors, venue and link', () => {
    expect(papers.length).toBeGreaterThan(0);
    for (const p of papers) {
      expect(p.authors.length, p.key).toBeGreaterThan(0);
      expect(p.venue, p.key).toBeTruthy();
      expect(p.links.length, p.key).toBeGreaterThan(0);
    }
  });

  it('has unique citation keys', () => {
    const keys = papers.map((p) => p.key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('lists the site owner, spelled as in profile.yaml, on every paper', () => {
    for (const p of papers) expect(p.authors, p.key).toContain(profile.name);
  });

  it('only uses images that exist', () => {
    for (const p of papers) expectImage(p.image);
  });

  it('publishes no local file paths', () => {
    for (const p of papers) expect(p.citation, p.key).not.toMatch(/\/Users\/|Zotero/);
  });

  it('keeps Zotero file paths out of publications.bib, which is public on GitHub', () => {
    expect(read('src/data/publications.bib')).not.toMatch(/^\s*file\s*=|\/Users\//im);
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

  it('bolds only the site owner in author lists, escaping names', () => {
    expect(authorList(['Jane Doe', 'Luke Braithwaite', 'A <B>'], 'Luke Braithwaite')).toBe(
      'Jane Doe, <strong class="font-semibold text-gray-900 dark:text-white">Luke Braithwaite</strong>, A &lt;B&gt;',
    );
  });

  it('renders Markdown and opens external links in a new tab', () => {
    expect(md('See [PolyAI](https://poly.ai/) and [thesis](/uploads/x.pdf).')).toBe(
      '<p>See <a href="https://poly.ai/" target="_blank" rel="noopener">PolyAI</a> and <a href="/uploads/x.pdf">thesis</a>.</p>\n',
    );
    expect(md(undefined)).toBe('');
  });
});
