/**
 * Checks on the built site in dist/. Run `pnpm build` first
 * (`pnpm test:site` does both).
 */
import fs from 'node:fs';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { papers, profile, talks } from '../content';

const dist = path.join(process.cwd(), 'dist');
const pages = { '/': 'index.html', '/experience/': 'experience/index.html' } as const;
const html: Record<string, string> = {};

/** Visible text of a page, with tags, scripts and styles removed and entities decoded. */
const text = (page: string) =>
  page
    .replace(/<(script|style)[\s\S]*?<\/\1>/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&').replace(/&#39;|&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&nbsp;/g, '\u00A0')
    .replace(/\s+/g, ' ');

const attr = (page: string, name: string) =>
  [...page.matchAll(new RegExp(`\\s${name}="([^"]*)"`, 'g'))].map((m) => m[1]);

beforeAll(() => {
  if (!fs.existsSync(path.join(dist, 'index.html'))) throw new Error('dist/ not found: run `pnpm build` first');
  for (const [url, file] of Object.entries(pages)) html[url] = fs.readFileSync(path.join(dist, file), 'utf8');
});

describe.each(Object.keys(pages))('%s', (url) => {
  it('has a language, title, description and canonical URL', () => {
    const page = html[url];
    expect(page).toContain('<html lang="en-GB"');
    expect(page).toMatch(new RegExp(`<title>[^<]*${profile.name}[^<]*</title>`));
    expect(page).toMatch(/<meta name="description" content="[^"]{20,}"/);
    expect(page).toContain(`<link rel="canonical" href="https://aspiecoder1.github.io${url}"`);
  });

  it('has a link preview with an image that exists', () => {
    const page = html[url];
    expect(page).toContain(`<meta property="og:url" content="https://aspiecoder1.github.io${url}"`);
    const image = page.match(/<meta property="og:image" content="https:\/\/aspiecoder1\.github\.io([^"]+)"/)?.[1];
    expect(image && fs.existsSync(path.join(dist, image)), `missing share image ${image}`).toBe(true);
  });

  it('starts with a link that skips to the content', () => {
    const page = html[url];
    expect(page.match(/<a\b[^>]*>/)?.[0]).toContain('href="#main"');
    expect(page).toContain('<main id="main"');
  });

  it('marks only the current page in the menus', () => {
    const current = [...html[url].matchAll(/<a\b[^>]*aria-current="page"[^>]*>/g)].map((m) => m[0]);
    expect(current).toHaveLength(url === '/' ? 0 : 2); // the wide and small-screen menus
    for (const a of current) expect(a).toContain(`href="${url}"`);
  });

  it('has exactly one main heading', () => {
    expect(html[url].match(/<h1\b/g)).toHaveLength(1);
  });

  it('has no broken local links or images', () => {
    const page = html[url];
    for (const ref of [...attr(page, 'href'), ...attr(page, 'src'), ...attr(page, 'srcset').flatMap((s) => s.split(',').map((c) => c.trim().split(' ')[0]))]) {
      if (!ref.startsWith('/') || ref.startsWith('//')) continue;
      const [file, anchor] = decodeURI(ref).split('#');
      const target = file.endsWith('/') ? path.join(dist, file, 'index.html') : path.join(dist, file);
      expect(fs.existsSync(target), `${url} links to missing ${ref}`).toBe(true);
      if (anchor) {
        const targetPage = file === url ? page : fs.readFileSync(target, 'utf8');
        expect(targetPage, `${url} links to missing anchor ${ref}`).toContain(`id="${anchor}"`);
      }
    }
  });

  it('gives every image an alt attribute (empty for decorative images)', () => {
    for (const img of html[url].match(/<img\b[^>]*>/g) ?? []) expect(img, img).toMatch(/\salt(="|[\s>])/);
  });

  it('opens external links in a new tab safely', () => {
    for (const a of html[url].match(/<a\b[^>]*href="https?:[^"]*"[^>]*>/g) ?? []) {
      expect(a, a).toContain('target="_blank"');
      expect(a, a).toMatch(/rel="[^"]*noopener/);
    }
  });

  it('shows no placeholder or broken values', () => {
    expect(text(html[url])).not.toMatch(/\b(undefined|NaN|null|Invalid Date)\b|\[object Object\]/);
  });

  it('publishes no local file paths', () => {
    expect(html[url]).not.toMatch(/\/Users\/|Zotero|file = \{/);
  });
});

describe('site files', () => {
  it('has a sitemap of every page, linked from robots.txt', () => {
    expect(fs.readFileSync(path.join(dist, 'robots.txt'), 'utf8')).toContain('https://aspiecoder1.github.io/sitemap-index.xml');
    const sitemap = fs.readFileSync(path.join(dist, 'sitemap-0.xml'), 'utf8');
    const urls = [...sitemap.matchAll(/<loc>([^<]*)<\/loc>/g)].map((m) => m[1]);
    expect(urls.sort()).toEqual(Object.keys(pages).map((url) => `https://aspiecoder1.github.io${url}`).sort());
  });

  it('has a 404 page that links home and stays out of search results', () => {
    const page = fs.readFileSync(path.join(dist, '404.html'), 'utf8');
    expect(page).toContain('<meta name="robots" content="noindex"');
    expect(text(page)).toContain('Page not found');
    expect(page).toContain('<a href="/"');
  });
});

describe('homepage content', () => {
  it('shows the profile', () => {
    const page = text(html['/']);
    expect(html['/']).toMatch(new RegExp(`<h1[^>]*>${profile.name}</h1>`));
    expect(page).toContain(`${profile.role} at ${profile.organisation.name}`);
    for (const link of profile.links) expect(html['/']).toContain(`href="${link.url.replace(/&/g, '&amp;')}"`);
    for (const interest of profile.interests) expect(page).toContain(interest);
  });

  it('lists every paper and talk', () => {
    const page = text(html['/']);
    for (const p of papers) expect(page, p.key).toContain(p.title);
    for (const t of talks) expect(page, t.title).toContain(t.title);
  });

  it('shows the featured paper above the publication list', () => {
    const featured = papers.find((p) => p.featured);
    if (!featured) return;
    const page = html['/'];
    expect(page.indexOf('id="featured"')).toBeGreaterThan(-1);
    expect(page.indexOf('id="featured"')).toBeLessThan(page.indexOf('id="papers"'));
  });

  it('has the anchors the navigation links to', () => {
    for (const id of ['about', 'papers', 'talks']) expect(html['/']).toContain(`id="${id}"`);
  });
});

describe('experience page content', () => {
  it('lists every role and degree', () => {
    const page = text(html['/experience/']);
    for (const job of profile.experience) expect(page).toContain(job.role);
    for (const e of profile.education) expect(page).toContain(e.degree);
  });

  it('shows the current role as Present', () => {
    expect(text(html['/experience/'])).toMatch(/– Present/);
  });
});
