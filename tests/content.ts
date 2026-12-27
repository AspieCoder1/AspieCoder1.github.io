/**
 * The site's content, loaded the way src/content.config.ts loads it, for tests
 * that run outside Astro (where `astro:content` is not available).
 */
import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import { z } from 'zod';
import { papersFromBibtex } from '../src/lib/papers';
import * as schema from '../src/lib/schema';

export const root = process.cwd();
export const read = (file: string) => fs.readFileSync(path.join(root, file), 'utf8');
export const readYaml = (name: string) => YAML.parse(read(`src/data/${name}`));

/** Stands in for Astro's image(): keeps the path, which tests check exists. */
export const imagePath = () => z.string();

export const profile = schema.validate(schema.profile, readYaml('profile.yaml'), 'profile.yaml');
export const talks = schema.validate(z.array(schema.talk(imagePath)), readYaml('talks.yaml'), 'talks.yaml');
export const paperSettings = schema.validate(schema.paperSettings.nullable(), readYaml('papers.yaml'), 'papers.yaml') ?? {};
export const papers = papersFromBibtex(read('src/data/publications.bib'), paperSettings);
