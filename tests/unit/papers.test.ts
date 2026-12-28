import { describe, expect, it } from 'vitest';
import { nameOf, papersFromBibtex, parseDate, plain } from '../../src/lib/papers';

/** Parse one BibTeX entry and return the paper built from it. */
const paper = (bib: string, settings = {}) => papersFromBibtex(bib, settings)[0];
const misc = (fields: string) => paper(`@misc{key, year = 2026, url = {https://example.org}, ${fields}}`);

describe('titles and text', () => {
  it('converts LaTeX accents, symbols and maths to Unicode', () => {
    expect(misc(String.raw`title = {Li{\`o} and M{\"u}ller: 10$\times$ fewer, $O(n^2)$ \& 1--10}`).title).toBe('Liò and Müller: 10× fewer, O(n²) & 1–10');
  });

  it('keeps titles in the case they are written', () => {
    expect(misc('title = {Heterogeneous Sheaf Neural Networks}').title).toBe('Heterogeneous Sheaf Neural Networks');
    expect(misc('title = {Topotein: {{Topological Deep Learning}} for {Protein}}').title).toBe('Topotein: Topological Deep Learning for Protein');
  });

  it('drops formatting commands, keeping their text', () => {
    expect(misc(String.raw`title = {An \emph{Emphasised} and \textbf{Bold} {DNA} Word}`).title).toBe('An Emphasised and Bold DNA Word');
  });

  it('keeps characters that look like HTML as text', () => {
    expect(misc(String.raw`title = {When $a < b$ and x>y}`).title).toBe('When a<b and x>y');
  });

  it('strips only markup tags the parser adds', () => {
    expect(plain('A <i>b</i> <span class="nocase">C</span> <sup>2</sup> a<b')).toBe('A b C 2 a<b');
  });
});

describe('authors', () => {
  it('writes names "First Last", including particles, suffixes and organisations', () => {
    expect(misc(String.raw`author = {Li{\`o}, Pietro and van der Waals, Johannes and King, Jr., Martin and {Google DeepMind} and Ada Lovelace}`).authors).toEqual([
      'Pietro Liò', 'Johannes van der Waals', 'Martin King Jr.', 'Google DeepMind', 'Ada Lovelace',
    ]);
  });

  it('does not split names that contain "and"', () => {
    expect(misc('author = {Anderson, Sandra}').authors).toEqual(['Sandra Anderson']);
  });

  it('formats a parsed name', () => {
    expect(nameOf({ firstName: 'Johannes', prefix: 'van der', lastName: 'Waals' })).toBe('Johannes van der Waals');
    expect(nameOf({ name: 'PolyAI' })).toBe('PolyAI');
  });
});

describe('dates', () => {
  const iso = (d?: Date) => d?.toISOString().slice(0, 10);

  it.each([
    [{ date: '2025-09-04' }, '2025-09-04'],
    [{ date: '2025-09' }, '2025-09-01'],
    [{ date: '2024-06-01/2024-06-05' }, '2024-06-01'],
    [{ year: '2026', month: 'dec' }, '2026-12-01'],
    [{ year: '2026', month: '12' }, '2026-12-01'],
    [{ year: '2026', month: '11 Dec' }, '2026-12-11'],
    [{ year: '2026', month: '12', day: '11' }, '2026-12-11'],
    [{ year: '2026', month: '06--11 Aug' }, '2026-08-06'],
    [{ year: '2026', month: '28 Nov--09 Dec' }, '2026-11-28'],
    [{ year: '2023' }, '2023-01-01'],
  ])('%j -> %s', (fields, expected) => {
    expect(iso(parseDate(fields))).toBe(expected);
  });

  it('reads month macros and PMLR day-and-month fields from BibTeX', () => {
    expect(iso(misc('month = dec').date)).toBe('2026-12-01');
    expect(iso(misc('month = {11 Dec}').date)).toBe('2026-12-11');
  });

  it.each(['13', '0', 'Dcember', 'Spring'])('rejects the month "%s"', (month) => {
    expect(() => misc(`month = {${month}}`)).toThrow(/publications\.bib: key month ".*" is not a month/);
  });

  it.each([
    'date = {2025-13-45}',
    'date = {2025-02-30}',
    'year = 2026, month = feb, day = 31',
  ])('rejects a date that does not exist: %s', (fields) => {
    expect(() => paper(`@misc{key, ${fields}}`)).toThrow(/publications\.bib: key has a date that does not exist/);
  });

  it('rejects an unreadable date, even when there is a year', () => {
    expect(() => paper('@misc{key, date = {Sept 2025}, year = 2024}')).toThrow(/key date "Sept 2025" must be written YYYY/);
  });

  it('requires a date', () => {
    expect(() => paper('@misc{undated, title = {T}, url = {https://x.org}}')).toThrow(/undated needs a date or year/);
  });

  it('sorts papers newest first', () => {
    const papers = papersFromBibtex('@misc{old, year = 2020}\n@misc{new, date = {2025-01-02}}\n@misc{mid, year = 2023}');
    expect(papers.map((p) => p.key)).toEqual(['new', 'mid', 'old']);
  });
});

describe('venue and links', () => {
  it('uses the booktitle or journal', () => {
    expect(misc('booktitle = {Proceedings of {NeurIPS}}').venue).toBe('Proceedings of NeurIPS');
    expect(misc('journal = {Nature}').venue).toBe('Nature');
  });

  it('describes arXiv preprints', () => {
    const p = paper('@misc{k, date = {2025-09-04}, eprint = {2509.03885}, eprinttype = {arXiv}, url = {http://arxiv.org/abs/2509.03885}}');
    expect(p.venue).toBe('arXiv preprint arXiv:2509.03885');
    expect(p.links).toEqual([{ label: 'arXiv', url: 'https://arxiv.org/abs/2509.03885' }]); // the same url once, as https
  });

  it('lists PDF, arXiv, DOI, paper and code links in that order', () => {
    const p = paper('@article{k, year = 2026, url = {https://example.org/paper}, doi = {10.1000/x}, pdf = {https://example.org/p.pdf}}', { k: { code: 'https://github.com/x/y' } });
    expect(p.links.map((l) => l.label)).toEqual(['PDF', 'DOI', 'Paper', 'Code']);
    expect(p.links.find((l) => l.label === 'DOI')!.url).toBe('https://doi.org/10.1000/x');
  });

  it.each(['10.1000/x', 'https://doi.org/10.1000/x', 'http://dx.doi.org/10.1000/x', 'doi:10.1000/x'])('links the DOI written as %s', (doi) => {
    expect(paper(`@misc{k, year = 2026, doi = {${doi}}}`).links).toEqual([{ label: 'DOI', url: 'https://doi.org/10.1000/x' }]);
  });

  it('applies papers.yaml settings', () => {
    const p = paper('@misc{k, year = 2026}', { k: { featured: true, image: '../assets/papers/k.png' } });
    expect(p).toMatchObject({ featured: true, image: '../assets/papers/k.png' });
    expect(misc('title = {T}').featured).toBe(false);
  });
});

describe('citation', () => {
  const p = paper(String.raw`@misc{key,
    title = {A {Title} with Li{\`o}},
    author = {Doe, Jane},
    abstract = {Long abstract},
    file = {/Users/someone/Zotero/storage/paper.pdf},
    urldate = {2024-01-01},
    keywords = {ML},
    year = 2026,
    url = {https://example.org}
  }`);

  it('keeps the original BibTeX of bibliographic fields, in the usual order, aligned', () => {
    expect(p.citation).toBe(
      ['@misc{key,', '  title  = {A {Title} with Li{\\`o}},', '  author = {Doe, Jane},', '  year   = {2026},', '  url    = {https://example.org}', '}'].join('\n'),
    );
  });

  it('never includes local file paths or bulky fields', () => {
    expect(p.citation).not.toMatch(/Zotero|abstract|urldate|keywords/);
  });
});

describe('errors', () => {
  it('reports malformed BibTeX with its position', () => {
    expect(() => papersFromBibtex('@misc{a, year = 2026}\n\n@misc{b,\n  title = {never closed\n')).toThrow(/publications\.bib: Unterminated .* at line \d+/);
  });

  it('rejects a bare % that would cut the rest of the line off', () => {
    expect(() => misc('abstract = {Up to 94.93% accuracy}')).toThrow(/key abstract has a bare "%".*\\%/);
    expect(misc(String.raw`abstract = {Up to 94.93\% accuracy}`).abstract).toBe('Up to 94.93% accuracy');
  });

  it('allows % in URLs', () => {
    expect(paper('@misc{k, year = 2026, url = {https://example.org/a%20b}}').links[0].url).toBe('https://example.org/a%20b');
  });

  it('rejects a citation key used twice', () => {
    expect(() => papersFromBibtex('@misc{same, year = 2025}\n@misc{same, year = 2026}')).toThrow(/same is used as the citation key of more than one entry/);
  });

  it('rejects papers.yaml keys that are not in the BibTeX', () => {
    expect(() => papersFromBibtex('@misc{real, year = 2026}', { typo: { featured: true } })).toThrow(/"typo" is not a citation key/);
  });
});
