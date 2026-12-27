import { describe, expect, it } from 'vitest';
import { latexToText, parseAuthors, parseBibtex, parseDate, toCitation } from '../../src/lib/bibtex';

describe('parseBibtex', () => {
  it('reads braced, quoted and bare values', () => {
    const [entry] = parseBibtex(`
      @Article{key2024,
        title  = {A {Nested} Title},
        author = "Doe, Jane",
        year   = 2024,
        month  = dec,
      }`);
    expect(entry).toEqual({
      type: 'article',
      key: 'key2024',
      fields: { title: 'A {Nested} Title', author: 'Doe, Jane', year: '2024', month: 'dec' },
    });
  });

  it('lowercases field names and accepts entries without a trailing comma', () => {
    const [entry] = parseBibtex('@misc{k, Title = {T}, YEAR = {2020}}');
    expect(entry.fields).toEqual({ title: 'T', year: '2020' });
  });

  it('joins values concatenated with #', () => {
    const [entry] = parseBibtex('@misc{k, note = {Part one, } # "part two"}');
    expect(entry.fields.note).toBe('Part one, part two');
  });

  it('normalises month macros such as sept to three letters', () => {
    const [entry] = parseBibtex('@misc{k, month = sept}');
    expect(entry.fields.month).toBe('sep');
  });

  it('keeps escaped braces inside values', () => {
    const [entry] = parseBibtex('@misc{k, title = {Set \\{x\\} here}}');
    expect(entry.fields.title).toBe('Set \\{x\\} here');
  });

  it('parses several entries and skips @comment, @string and @preamble', () => {
    const entries = parseBibtex(`
      @comment{ignored {entirely}}
      @string{foo = "bar"}
      @misc{a, title = {A}}
      @preamble{"\\newcommand"}
      @inproceedings{b, title = {B}}`);
    expect(entries.map((e) => e.key)).toEqual(['a', 'b']);
    expect(entries.map((e) => e.type)).toEqual(['misc', 'inproceedings']);
  });

  it('reports the line number of malformed input', () => {
    expect(() => parseBibtex('@misc{a, title = {ok}}\n\n@misc{b,\n  title = {never closed\n')).toThrow(/line \d+: unbalanced braces/);
    expect(() => parseBibtex('@misc{a, title {missing equals}}')).toThrow(/expected "=" after title in a/);
  });
});

describe('latexToText', () => {
  it.each([
    ['Li{\\`o}', 'Liò'],
    ["\\'{e}cole", 'école'],
    ['M{\\"u}ller', 'Müller'],
    ['\\"uber', 'über'],
    ['Fran\\c{c}ois', 'François'],
    ['{\\ss}', 'ß'],
    ['Heterogeneous {{Sheaf Neural Networks}}', 'Heterogeneous Sheaf Neural Networks'],
    ['pages 1--10', 'pages 1–10'],
    ['a---b', 'a—b'],
    ['up to 10$\\times$ fewer', 'up to 10× fewer'],
    ['R\\&D at 50\\%', 'R&D at 50%'],
    ['  extra\n   spaces ', 'extra spaces'],
  ])('%s -> %s', (input, expected) => {
    expect(latexToText(input)).toBe(expected);
  });

  it('turns ~ into a non-breaking space', () => {
    expect(latexToText('Fig.~1')).toBe('Fig.\u00A01');
  });
});

describe('parseAuthors', () => {
  it('turns "Last, First" into "First Last"', () => {
    expect(parseAuthors('Braithwaite, Luke and Li{\\`o}, Pietro')).toEqual(['Luke Braithwaite', 'Pietro Liò']);
  });

  it('keeps names already written "First Last"', () => {
    expect(parseAuthors('Luke Braithwaite and Pietro Liò')).toEqual(['Luke Braithwaite', 'Pietro Liò']);
  });

  it('splits on "and" regardless of case and spacing', () => {
    expect(parseAuthors('Doe, Jane AND\n  Roe, Richard')).toEqual(['Jane Doe', 'Richard Roe']);
  });

  it('does not split names that contain "and"', () => {
    expect(parseAuthors('Anderson, Sandra')).toEqual(['Sandra Anderson']);
  });
});

describe('parseDate', () => {
  const iso = (d?: Date) => d?.toISOString().slice(0, 10);

  it('uses the biblatex date field', () => {
    expect(iso(parseDate({ date: '2025-09-04' }))).toBe('2025-09-04');
    expect(iso(parseDate({ date: '2025-09' }))).toBe('2025-09-01');
    expect(iso(parseDate({ date: '2025' }))).toBe('2025-01-01');
  });

  it('uses the start of a date range', () => {
    expect(iso(parseDate({ date: '2024-06-01/2024-06-05' }))).toBe('2024-06-01');
  });

  it('combines year and month', () => {
    expect(iso(parseDate({ year: '2026', month: 'dec' }))).toBe('2026-12-01');
    expect(iso(parseDate({ year: '2026', month: '3' }))).toBe('2026-03-01');
  });

  it('reads a day written inside the month field, as PMLR does', () => {
    expect(iso(parseDate({ year: '2026', month: '11 Dec' }))).toBe('2026-12-11');
  });

  it('uses the day field when present', () => {
    expect(iso(parseDate({ year: '2026', month: 'dec', day: '11' }))).toBe('2026-12-11');
  });

  it('falls back to 1 January for a year alone', () => {
    expect(iso(parseDate({ year: '2023' }))).toBe('2023-01-01');
  });

  it('returns undefined without a date or year', () => {
    expect(parseDate({ title: 'Undated' })).toBeUndefined();
  });
});

describe('toCitation', () => {
  const [entry] = parseBibtex(`@misc{key,
    title = {Title},
    author = {Doe, Jane},
    abstract = {Long abstract},
    file = {/Users/someone/Zotero/storage/paper.pdf},
    urldate = {2024-01-01},
    keywords = {ML},
    url = {https://example.org}
  }`);
  const citation = toCitation(entry);

  it('keeps bibliographic fields, aligned', () => {
    expect(citation).toBe(
      ['@misc{key,', '  title  = {Title},', '  author = {Doe, Jane},', '  url    = {https://example.org}', '}'].join('\n'),
    );
  });

  it('never includes local file paths or bulky fields', () => {
    expect(citation).not.toMatch(/Zotero|abstract|urldate|keywords/);
  });
});
