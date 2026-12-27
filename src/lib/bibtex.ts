/**
 * A small BibTeX parser: enough for publications.bib (BibTeX and biblatex
 * fields as exported by Zotero, PMLR, arXiv, ACL Anthology etc.).
 *
 * Supports braced, quoted and bare values, `#` concatenation, month macros,
 * nested braces, and the common LaTeX accents and escapes.
 */

export interface BibEntry {
  type: string;
  key: string;
  /** Field values as written, without the outer delimiters. */
  fields: Record<string, string>;
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

export function parseBibtex(src: string): BibEntry[] {
  const entries: BibEntry[] = [];
  let i = 0;

  const skipSpace = () => {
    while (i < src.length && /\s/.test(src[i])) i++;
  };
  const fail = (msg: string): never => {
    const line = src.slice(0, i).split('\n').length;
    throw new Error(`publications.bib line ${line}: ${msg}`);
  };

  // Read a {...} group starting at src[i] === '{'; returns its inner text.
  const readBraced = (): string => {
    let depth = 0;
    const start = i + 1;
    for (; i < src.length; i++) {
      if (src[i] === '\\') { i++; continue; }
      if (src[i] === '{') depth++;
      else if (src[i] === '}' && --depth === 0) return src.slice(start, i++);
    }
    return fail('unbalanced braces');
  };

  const readQuoted = (): string => {
    let depth = 0;
    const start = ++i;
    for (; i < src.length; i++) {
      if (src[i] === '\\') { i++; continue; }
      if (src[i] === '{') depth++;
      else if (src[i] === '}') depth--;
      else if (src[i] === '"' && depth === 0) return src.slice(start, i++);
    }
    return fail('unterminated quoted value');
  };

  const readValue = (): string => {
    const parts: string[] = [];
    for (;;) {
      skipSpace();
      if (src[i] === '{') parts.push(readBraced());
      else if (src[i] === '"') parts.push(readQuoted());
      else {
        const m = /^[^\s,#}]+/.exec(src.slice(i)) ?? fail('expected a value');
        i += m[0].length;
        const word = m[0].toLowerCase();
        parts.push(MONTHS.includes(word.slice(0, 3)) && word.length <= 4 ? word.slice(0, 3) : m[0]);
      }
      skipSpace();
      if (src[i] !== '#') return parts.join('');
      i++;
    }
  };

  while ((i = src.indexOf('@', i)) !== -1) {
    i++;
    const type = (/^\w+/.exec(src.slice(i)) ?? fail('expected an entry type'))[0].toLowerCase();
    i += type.length;
    skipSpace();
    if (src[i] !== '{' && src[i] !== '(') fail(`expected "{" after @${type}`);
    if (type === 'comment' || type === 'preamble' || type === 'string') {
      readBraced();
      continue;
    }
    i++;
    skipSpace();
    const key = (/^[^\s,]+/.exec(src.slice(i)) ?? fail('expected a citation key'))[0];
    i += key.length;
    const fields: Record<string, string> = {};
    for (;;) {
      skipSpace();
      if (src[i] === ',') { i++; skipSpace(); }
      if (src[i] === '}' || src[i] === ')') { i++; break; }
      const name = (/^[\w-]+/.exec(src.slice(i)) ?? fail(`expected a field name in ${key}`))[0].toLowerCase();
      i += name.length;
      skipSpace();
      if (src[i] !== '=') fail(`expected "=" after ${name} in ${key}`);
      i++;
      fields[name] = readValue().trim();
    }
    entries.push({ type, key, fields });
  }
  return entries;
}

const ACCENTS: Record<string, string> = {
  '`': '\u0300', "'": '\u0301', '^': '\u0302', '~': '\u0303', '=': '\u0304',
  '.': '\u0307', '"': '\u0308', 'H': '\u030B', 'v': '\u030C', 'c': '\u0327',
};
const SYMBOLS: Record<string, string> = {
  ss: 'ß', o: 'ø', O: 'Ø', ae: 'æ', AE: 'Æ', aa: 'å', AA: 'Å', l: 'ł', L: 'Ł', i: 'ı',
  times: '×', alpha: 'α', beta: 'β', gamma: 'γ', lambda: 'λ', mu: 'μ', pi: 'π', sigma: 'σ',
  textendash: '–', textemdash: '—', ldots: '…', dots: '…',
};

/** Turn a BibTeX value into plain Unicode text. */
export function latexToText(value: string): string {
  let s = value;
  // Accents: \'e  \'{e}  {\'e}  \c{c}  \c c
  s = s.replace(/\{?\\([`'^~=."Hvc])\s*\{?([A-Za-z])\}?\}?/g, (_, a, ch) => (ch + ACCENTS[a]).normalize('NFC'));
  // Named symbols: \times  {\ss}  \o
  s = s.replace(/\{?\\([A-Za-z]+)\}?(?![A-Za-z])/g, (m, name) => SYMBOLS[name] ?? m);
  s = s.replace(/\\([&%$#_{}])/g, '$1');
  s = s.replace(/---/g, '—').replace(/--/g, '–').replace(/~/g, '\u00A0');
  s = s.replace(/\$([^$]*)\$/g, '$1');
  s = s.replace(/[{}]/g, '');
  // Collapse ordinary whitespace only: `\s` would also eat the non-breaking spaces from `~`.
  return s.replace(/[ \t\r\n]+/g, ' ').trim();
}

/** "Last, First and First Last" -> ["First Last", "First Last"] */
export function parseAuthors(value: string): string[] {
  return value
    .split(/\s+and\s+/i)
    .map((name) => {
      const clean = latexToText(name);
      const [last, first] = clean.split(/,\s*/);
      return first ? `${first} ${last}` : clean;
    })
    .filter(Boolean);
}

/** Publication date from biblatex `date`, or BibTeX `year` + `month` (+ `day`). */
export function parseDate(fields: Record<string, string>): Date | undefined {
  if (fields.date) {
    const [y, m = '1', d = '1'] = fields.date.split('/')[0].split('-');
    return new Date(Date.UTC(+y, +m - 1, +d));
  }
  if (!fields.year) return undefined;
  const monthText = (fields.month ?? '').toLowerCase();
  const monthName = MONTHS.findIndex((m) => monthText.includes(m));
  const monthNum = /^\d{1,2}$/.test(monthText) ? +monthText - 1 : monthName;
  const day = +(fields.day ?? /\b(\d{1,2})\b/.exec(monthName >= 0 ? monthText : '')?.[1] ?? 1);
  return new Date(Date.UTC(+fields.year, Math.max(monthNum, 0), day));
}

/** BibTeX to show behind the "Cite" button: drops local and bulky fields. */
export function toCitation(entry: BibEntry): string {
  const omit = new Set(['abstract', 'file', 'urldate', 'keywords', 'annote', 'note', 'pubstate']);
  const fields = Object.entries(entry.fields).filter(([k]) => !omit.has(k));
  const width = Math.max(...fields.map(([k]) => k.length));
  const body = fields.map(([k, v]) => `  ${k.padEnd(width)} = {${v}}`).join(',\n');
  return `@${entry.type}{${entry.key},\n${body}\n}`;
}
