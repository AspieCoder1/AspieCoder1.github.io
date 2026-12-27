import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import * as schema from '../../src/lib/schema';
import { imagePath, papers as builtPapers, readYaml } from '../content';

const talksSchema = z.array(schema.talk(imagePath));
const paperSchema = schema.paper(imagePath);
const profile = readYaml('profile.yaml');
const talks = readYaml('talks.yaml');
const papers = readYaml('papers.yaml');

/** The error message from validating `value`, or undefined if it is valid. */
function errorFor(s: Parameters<typeof schema.validate>[0], value: unknown, file = 'test.yaml') {
  try {
    schema.validate(s, value, file);
    return undefined;
  } catch (e) {
    return (e as Error).message;
  }
}

describe('the real content files', () => {
  it.each([
    ['profile.yaml', schema.profile, profile],
    ['talks.yaml', talksSchema, talks],
    ['papers.yaml', schema.paperSettings, papers],
  ] as const)('%s is valid', (file, s, value) => {
    expect(errorFor(s, value, file)).toBeUndefined();
  });
});

describe('papers built from publications.bib', () => {
  it.each(builtPapers.map((p) => [p.key, p]))('%s is valid', (key, p) => {
    expect(errorFor(paperSchema, p, key)).toBeUndefined();
  });

  it('rejects a paper with leftover LaTeX, no authors or a non-https link', () => {
    const p = builtPapers[0];
    expect(errorFor(paperSchema, { ...p, title: 'A {Braced} Title' })).toMatch(/still contains LaTeX/);
    expect(errorFor(paperSchema, { ...p, authors: [] })).toMatch(/needs at least one author/);
    expect(errorFor(paperSchema, { ...p, links: [{ label: 'PDF', url: 'http://x.org' }] })).toMatch(/must be https/);
  });
});

describe('profile schema', () => {
  const withJob = (changes: object) => ({ ...profile, experience: [{ ...profile.experience[0], ...changes }, ...profile.experience.slice(1)] });

  it('rejects misspelled field names', () => {
    expect(errorFor(schema.profile, withJob({ sumary: 'typo' }))).toMatch(/Unrecognized key: "sumary"[\s\S]*experience\[0\]/);
  });

  it('rejects missing required fields', () => {
    const { role, ...noRole } = profile;
    expect(errorFor(schema.profile, noRole)).toMatch(/→ at role/);
  });

  it('rejects badly written dates', () => {
    expect(errorFor(schema.profile, withJob({ start: '01/07/2026' }))).toMatch(/must be a date written YYYY-MM-DD[\s\S]*experience\[0\]\.start/);
    expect(errorFor(schema.profile, withJob({ start: '2026-13-01' }))).toMatch(/YYYY-MM-DD/);
  });

  it('rejects an end date before the start', () => {
    expect(errorFor(schema.profile, withJob({ start: '2026-07-01', end: '2026-01-01' }))).toMatch(/end must not be before start[\s\S]*experience\[0\]\.end/);
  });

  it('rejects two current roles', () => {
    const current = { role: 'Another job', organisation: 'Org', start: '2026-01-01' };
    expect(errorFor(schema.profile, { ...profile, experience: [current, ...profile.experience.map(({ end, ...j }: { end?: string }) => j)] })).toMatch(/only one role can be current/);
  });

  it('rejects links that are not https, mailto or a site path', () => {
    const links = [{ label: 'Insecure', url: 'http://example.org' }];
    expect(errorFor(schema.profile, { ...profile, links })).toMatch(/must start with https:\/\/, mailto: or \/[\s\S]*links\[0\]\.url/);
  });

  it('rejects empty text', () => {
    expect(errorFor(schema.profile, { ...profile, name: '  ' })).toMatch(/must not be empty[\s\S]*→ at name/);
  });

  it('rejects experience out of order', () => {
    expect(errorFor(schema.profile, { ...profile, experience: [...profile.experience].reverse() })).toMatch(/list newest first[\s\S]*→ at experience/);
  });

  it('rejects a description too long for search results', () => {
    expect(errorFor(schema.profile, { ...profile, description: 'x'.repeat(161) })).toMatch(/at most 160 characters/);
  });
});

describe('talks schema', () => {
  const withTalk = (changes: object) => [{ ...talks[0], ...changes }];

  it('rejects a time without the T separator', () => {
    expect(errorFor(talksSchema, withTalk({ start: '2024-09-27 17:00' }))).toMatch(/YYYY-MM-DDTHH:MM[\s\S]*\[0\]\.start/);
  });

  it('rejects a talk that ends before it starts', () => {
    expect(errorFor(talksSchema, withTalk({ end: '2024-09-27T16:00' }))).toMatch(/end must be after start/);
  });
});

describe('papers schema', () => {
  it('rejects unknown settings', () => {
    expect(errorFor(schema.paperSettings, { key: { feature: true } })).toMatch(/Unrecognized key: "feature"/);
  });

  it('rejects more than one featured paper', () => {
    expect(errorFor(schema.paperSettings, { a: { featured: true }, b: { featured: true } })).toMatch(/only one paper can be featured/);
  });

  it('rejects a non-boolean featured flag', () => {
    expect(errorFor(schema.paperSettings, { a: { featured: 'yes' } })).toMatch(/expected boolean/);
  });
});

describe('error messages', () => {
  it('name the file', () => {
    expect(errorFor(talksSchema, [{}], 'talks.yaml')).toMatch(/^Invalid src\/data\/talks\.yaml:/);
  });
});
