/**
 * Content collections: Astro loads each file in src/data/, checks it against
 * its schema (src/lib/schema.ts) and reloads it when it changes in dev.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineCollection } from 'astro:content';
import { file, type Loader } from 'astro/loaders';
import YAML from 'yaml';
import { papersFromBibtex } from './lib/papers';
import * as schema from './lib/schema';

/** profile.yaml is a single object: store it as one entry with id "profile". */
const profile = defineCollection({
  loader: file('src/data/profile.yaml', { parser: (text) => ({ profile: YAML.parse(text) }) }),
  schema: schema.profile,
});

/** talks.yaml is a list: key each talk by its start time. */
const talks = defineCollection({
  loader: file('src/data/talks.yaml', {
    parser: (text) => Object.fromEntries((YAML.parse(text) ?? []).map((t: { start: string }) => [String(t.start), t])),
  }),
  schema: ({ image }) => schema.talk(image),
});

/** Papers come from publications.bib, with display settings from papers.yaml. */
function papersLoader(): Loader {
  const bibFile = 'src/data/publications.bib';
  const settingsFile = 'src/data/papers.yaml';
  return {
    name: 'bibtex-papers',
    async load({ store, parseData, generateDigest, watcher, config }) {
      const root = fileURLToPath(config.root);
      const read = (f: string) => fs.readFileSync(path.join(root, f), 'utf8');
      const sync = async () => {
        // An empty papers.yaml parses as null: treat it as no settings.
        const settings = schema.validate(schema.paperSettings.nullable(), YAML.parse(read(settingsFile)), 'papers.yaml') ?? {};
        const papers = papersFromBibtex(read(bibFile), settings);
        // As Astro's file() loader does: the absolute path lets image() resolve paths
        // relative to papers.yaml, and the stored path ties the entry to that file.
        const entries = await Promise.all(papers.map(async (paper) => {
          const data = await parseData({ id: paper.key, data: { ...paper }, filePath: path.join(root, settingsFile) });
          return { id: paper.key, data, digest: generateDigest(data), filePath: settingsFile };
        }));
        // Replace the papers only once all are valid, so a mistake in dev leaves the last good ones.
        store.clear();
        for (const entry of entries) store.set(entry);
      };
      await sync();
      const watched = [bibFile, settingsFile].map((f) => path.join(root, f));
      watcher?.add(watched);
      watcher?.on('change', (changed) => {
        if (watched.includes(changed)) sync().catch((error) => console.error(error));
      });
    },
  };
}

const papers = defineCollection({
  loader: papersLoader(),
  schema: ({ image }) => schema.paper(image),
});

export const collections = { profile, talks, papers };
