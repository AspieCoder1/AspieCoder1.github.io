/** Formatting helpers for pages: Markdown, British dates and author lists. */
import { marked } from 'marked';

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

const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Comma-separated authors as HTML, with `owner` (the site owner) in bold. */
export const authorList = (authors: string[], owner: string) =>
  authors
    .map((a) => (a === owner ? `<strong class="font-semibold text-gray-900 dark:text-white">${escape(a)}</strong>` : escape(a)))
    .join(', ');
