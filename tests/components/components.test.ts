/**
 * Renders components on their own, to check the cases the real content may not
 * use, such as a talk without an image. The built pages are checked in tests/site.
 */
import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import avatar from '../../src/assets/avatar.webp';
import Disclosure from '../../src/components/Disclosure.astro';
import LinkPills from '../../src/components/LinkPills.astro';
import PaperItem from '../../src/components/PaperItem.astro';
import TalkItem from '../../src/components/TalkItem.astro';
import TimelineItem from '../../src/components/TimelineItem.astro';
import { profile } from '../content';

// Read the content files directly: Astro's content store is missing until the site is built, and can be stale.
vi.mock('../../src/lib/content', () => import('../content'));

let container: AstroContainer;
beforeAll(async () => {
  container = await AstroContainer.create();
});

type Component = Parameters<AstroContainer['renderToString']>[0];
const render = (component: Component, props: Record<string, unknown>, slot?: string) =>
  container.renderToString(component, { props, slots: slot ? { default: slot } : {} });
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

describe('LinkPills', () => {
  it('opens external links in a new tab, but not site paths or email', async () => {
    const html = await render(LinkPills, {
      links: [
        { label: 'Site', url: 'https://example.org' },
        { label: 'Slides', url: '/slides/x.pdf' },
        { label: 'Email', url: 'mailto:a@example.org' },
      ],
    });
    const [external, path, email] = html.match(/<a\b[^>]*>/g)!;
    expect(external).toContain('target="_blank"');
    expect(external).toContain('rel="noopener"');
    expect(path).not.toContain('target=');
    expect(email).not.toContain('target=');
  });
});

describe('Disclosure', () => {
  it('starts closed, with its label and content', async () => {
    const html = await render(Disclosure, { label: 'Abstract' }, '<p>Hidden text</p>');
    expect(html).toMatch(/<summary[^>]*>Abstract<\/summary>/);
    expect(html).toContain('<p>Hidden text</p>');
    expect(html).not.toMatch(/<details[^>]*\sopen[\s=>]/);
  });
});

describe('TimelineItem', () => {
  const job = { title: 'Engineer', organisation: 'Org', start: '2024-01-01' };

  it('shows a role without an end date as Present', async () => {
    expect(text(await render(TimelineItem, job))).toContain('January 2024 – Present');
    expect(text(await render(TimelineItem, { ...job, end: '2025-02-01' }))).toContain('January 2024 – February 2025');
  });

  it('renders the summary as Markdown, and leaves it out when there is none', async () => {
    expect(await render(TimelineItem, { ...job, summary: '**Grade:** First' })).toContain('<strong>Grade:</strong> First');
    expect(await render(TimelineItem, job)).not.toContain('prose');
  });

  it('shows extra content, such as a thesis link', async () => {
    expect(await render(TimelineItem, job, '<a href="/thesis.pdf">Thesis</a>')).toContain('<a href="/thesis.pdf">Thesis</a>');
  });
});

describe('PaperItem', () => {
  const paper = {
    key: 'k',
    title: 'When a<b & c',
    authors: ['Jane Doe', profile.name],
    venue: 'Nature',
    date: new Date('2026-01-01T00:00:00Z'),
    links: [{ label: 'PDF', url: 'https://example.org/p.pdf' }],
    citation: '@misc{k,\n  title = {A <b> title}\n}',
    featured: false,
  };

  it('shows the venue, year and authors, with the site owner in bold', async () => {
    const html = await render(PaperItem, { paper });
    expect(text(html)).toMatch(/Nature\s*, 2026/);
    expect(html).toMatch(new RegExp(`Jane Doe, <strong[^>]*>${profile.name}</strong>`));
  });

  it('escapes titles and citations', async () => {
    const html = await render(PaperItem, { paper });
    expect(html).toContain('When a&lt;b &amp; c');
    expect(html).toContain('A &lt;b&gt; title');
  });

  it('offers an abstract only when there is one', async () => {
    expect(await render(PaperItem, { paper })).not.toContain('Abstract');
    expect(await render(PaperItem, { paper: { ...paper, abstract: 'We show.' } })).toMatch(/Abstract<\/summary>[\s\S]*We show\./);
  });
});

describe('TalkItem', () => {
  const talk = { title: 'My talk', event: 'Seminar', start: '2026-01-15T14:00' };

  it('needs only a title, event and start', async () => {
    const html = await render(TalkItem, { talk });
    expect(text(html)).toContain('15 January 2026, 14:00');
    expect(html).not.toMatch(/<img|<details|<ul|undefined/);
    expect(html).not.toContain('·'); // separates the event from the location
  });

  it('shows every optional field', async () => {
    const html = await render(TalkItem, {
      talk: {
        ...talk, location: 'Cambridge', end: '2026-01-15T15:00', image: avatar,
        summary: 'In brief.', abstract: 'In full.', links: [{ label: 'Slides', url: '/slides/x.pdf' }],
      },
    });
    expect(text(html)).toMatch(/Seminar\s*·\s*Cambridge/);
    expect(text(html)).toMatch(/14:00\s*–\s*15:00/);
    expect(text(html)).toContain('In brief.');
    expect(text(html)).toContain('In full.');
    expect(html).toMatch(/<img[^>]*\salt(=""|[\s>])/);
    expect(html).toContain('href="/slides/x.pdf"');
  });
});
