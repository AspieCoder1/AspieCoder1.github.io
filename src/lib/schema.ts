/**
 * Zod schemas for the content files in src/data/. Objects are strict, so a
 * misspelled field name (e.g. `sumary`) is an error rather than silently ignored.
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

/** File name in src/assets/<folder>/ */
const imageFile = z.string().regex(/^[\w.-]+\.(png|jpe?g|webp|avif)$/i, 'must be an image file name such as figure.png');

export const link = z.strictObject({ label: text, url });

const endsAfterStart = <T extends { start: string; end?: string }>(item: T) => !item.end || item.end >= item.start;
const endMessage = { message: 'end must not be before start', path: ['end'] };

export const experience = z
  .strictObject({ role: text, organisation: text, start: date, end: date.optional(), summary: text.optional() })
  .refine(endsAfterStart, endMessage);

export const education = z
  .strictObject({ degree: text, institution: text, start: date, end: date.optional(), summary: text.optional(), link: link.optional() })
  .refine(endsAfterStart, endMessage);

export const profile = z.strictObject({
  name: text,
  role: text,
  organisation: z.strictObject({ name: text, url }),
  location: text.optional(),
  description: text.max(160, 'should be at most 160 characters so search engines show it in full'),
  bio: text,
  links: z.array(link).min(1),
  interests: z.array(text),
  experience: z.array(experience).refine((jobs) => jobs.filter((j) => !j.end).length <= 1, 'only one role can be current (no end date)'),
  education: z.array(education),
});

export const talk = z
  .strictObject({
    title: text,
    event: text,
    location: text.optional(),
    start: dateTime,
    end: dateTime.optional(),
    image: imageFile.optional(),
    summary: text.optional(),
    abstract: text.optional(),
    links: z.array(link).optional(),
  })
  .refine((t) => !t.end || t.end > t.start, { message: 'end must be after start', path: ['end'] });

export const talks = z.array(talk);

export const paperSettings = z
  .record(
    z.string().regex(/^[^\s,{}]+$/, 'must be a BibTeX citation key'),
    z.strictObject({ featured: z.boolean().optional(), image: imageFile.optional(), code: url.optional() }),
  )
  .refine((all) => Object.values(all).filter((p) => p.featured).length <= 1, 'only one paper can be featured');

export type Link = z.infer<typeof link>;
export type Profile = z.infer<typeof profile>;
export type Talk = z.infer<typeof talk>;
export type PaperSettings = z.infer<typeof paperSettings>;

/** Parse `value` with `schema`, or throw an error that names the file and each bad field. */
export function validate<S extends z.ZodType>(schema: S, value: unknown, file: string): z.infer<S> {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  throw new Error(`Invalid src/data/${file}:\n${z.prettifyError(result.error)}`);
}
