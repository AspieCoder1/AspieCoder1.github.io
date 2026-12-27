/**
 * Zod schemas for the content in src/data/, used by the content collections in
 * src/content.config.ts. Objects are strict, so a misspelled field name
 * (e.g. `sumary`) is an error rather than silently ignored.
 *
 * Schemas with images take Astro's `image()` helper, which checks the file
 * exists and turns the path into an optimisable image.
 */
import { z } from 'zod';


const text = z.string().trim().min(1, 'must not be empty');

/** https://…, mailto:…, or a site path such as /uploads/thesis.pdf */
export const url = z
  .string()
  .regex(/^(https:\/\/\S+|mailto:\S+@\S+|\/\S*)$/, 'must start with https://, mailto: or /');

/** YYYY-MM-DD */
export const date = z.iso.date({ error: 'must be a date written YYYY-MM-DD' });

/** YYYY-MM-DDTHH:MM, local time */
export const dateTime = z.iso.datetime({ local: true, precision: -1, error: 'must be a local date and time written YYYY-MM-DDTHH:MM' });

export const link = z.strictObject({ label: text, url });

const endsAfterStart = <T extends { start: string; end?: string }>(item: T) => !item.end || item.end >= item.start;
const endMessage = { message: 'end must not be before start', path: ['end'] };

export const experience = z
  .strictObject({ role: text, organisation: text, start: date, end: date.optional(), summary: text.optional() })
  .refine(endsAfterStart, endMessage);

export const education = z
  .strictObject({ degree: text, institution: text, start: date, end: date.optional(), summary: text.optional(), link: link.optional() })
  .refine(endsAfterStart, endMessage);

const newestFirst = <T extends { start: string }>(items: T[]) => items.every((item, i) => i === 0 || items[i - 1].start >= item.start);

export const profile = z.strictObject({
  name: text,
  role: text,
  organisation: z.strictObject({ name: text, url }),
  location: text.optional(),
  description: text.max(160, 'should be at most 160 characters so search engines show it in full'),
  bio: text,
  links: z.array(link).min(1),
  interests: z.array(text),
  experience: z
    .array(experience)
    .refine((jobs) => jobs.filter((j) => !j.end).length <= 1, 'only one role can be current (no end date)')
    .refine(newestFirst, 'list newest first'),
  education: z.array(education).refine(newestFirst, 'list newest first'),
});

export const talk = <I extends z.ZodType>(image: () => I) =>
  z
    .strictObject({
      title: text,
      event: text,
      location: text.optional(),
      start: dateTime,
      end: dateTime.optional(),
      /** Path relative to talks.yaml, e.g. ../assets/talks/slide.png */
      image: image().optional(),
      summary: text.optional(),
      abstract: text.optional(),
      links: z.array(link).optional(),
    })
    .refine((t) => !t.end || t.end > t.start, { message: 'end must be after start', path: ['end'] });

/** papers.yaml: optional settings for each BibTeX entry, keyed by citation key. */
export const paperSettings = z
  .record(
    z.string().regex(/^[^\s,{}]+$/, 'must be a BibTeX citation key'),
    z.strictObject({
      featured: z.boolean().optional(),
      /** Path relative to papers.yaml, e.g. ../assets/papers/figure.png */
      image: z.string().optional(),
      code: url.optional(),
    }),
  )
  .refine((all) => Object.values(all).filter((p) => p.featured).length <= 1, 'only one paper can be featured');

/** A paper as built from publications.bib, checked before the site uses it. */
export const paper = <I extends z.ZodType>(image: () => I) =>
  z.strictObject({
    key: text,
    title: text.refine((t) => !/[{}\\$]/.test(t), 'still contains LaTeX'),
    authors: z.array(text).min(1, 'needs at least one author'),
    venue: text,
    date: z.date(),
    abstract: text.optional(),
    links: z.array(z.strictObject({ label: text, url: z.string().regex(/^https:\/\//, 'must be https') })).min(1, 'needs a pdf, url, doi or eprint'),
    citation: text,
    featured: z.boolean(),
    image: image().optional(),
  });

export type Link = z.infer<typeof link>;
export type Profile = z.infer<typeof profile>;
export type PaperSettings = z.infer<typeof paperSettings>;

/** Parse `value` with `schema`, or throw an error that names the file and each bad field. */
export function validate<S extends z.ZodType>(schema: S, value: unknown, file: string): z.infer<S> {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  throw new Error(`Invalid src/data/${file}:\n${z.prettifyError(result.error)}`);
}
