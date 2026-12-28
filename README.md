# Luke Braithwaite: academic CV website

My personal academic website, built with [Astro](https://astro.build) and [Tailwind CSS](https://tailwindcss.com) and deployed to GitHub Pages at <https://aspiecoder1.github.io/>.

## Local development

Requires Node.js and [pnpm](https://pnpm.io/installation) 10 or newer. The versions used here and in CI are pinned:

- **Node.js** in `.node-version`. With [fnm](https://github.com/Schniz/fnm) set up in your shell (`fnm env --use-on-cd`), run `fnm install` once and it switches to that version whenever you enter the project.
- **pnpm** in `packageManager` in `package.json`. pnpm downloads and uses that version automatically.

```sh
pnpm install
pnpm dev       # http://localhost:4321, reloads as you edit
pnpm build     # static site in dist/
pnpm preview   # serve dist/
```

## Where things live

| File | What it holds |
|---|---|
| `src/data/profile.yaml` | Name, role, bio, links, interests, experience, education |
| `src/data/publications.bib` | Papers, as BibTeX (paste entries from Zotero, arXiv, PMLR…) |
| `src/data/papers.yaml` | Per-paper extras keyed by citation key: `featured`, `image`, `code` |
| `src/data/talks.yaml` | Talks |
| `src/assets/` | Avatar, paper figures and talk images (resized and converted to WebP at build) |
| `public/uploads/`, `public/slides/` | PDFs (thesis, dissertation, slides), served as-is |

`bio` and experience/education `summary` fields are Markdown. Image paths (`image:`) are relative to the YAML file, e.g. `../assets/talks/slide.png`.

The files are loaded as Astro [content collections](https://docs.astro.build/en/guides/content-collections/) (`src/content.config.ts`) and checked against the [Zod](https://zod.dev) schemas in `src/lib/schema.ts`. In dev, saving a file reloads it. These problems stop the build with a message naming the file and field:

- a misspelled field
- a date not written `YYYY-MM-DD` (or `YYYY-MM-DDTHH:MM` for talks)
- an end date before its start
- experience or education not listed newest first
- a link that isn't `https://`, `mailto:` or a site path
- an image file that doesn't exist
- a BibTeX date that can't be read or doesn't exist, such as 31 February
- a citation key used twice

## Adding a paper

Add its BibTeX entry to `src/data/publications.bib`. To feature it on the homepage or give it a figure, add its citation key to `src/data/papers.yaml` and put the image in `src/assets/papers/`.

The BibTeX is read by [`@retorquere/bibtex-parser`](https://github.com/retorquere/bibtex-parser), the parser behind Zotero's Better BibTeX. It converts LaTeX (`Li{\`o}`, `$\times$`, `\emph{…}`) to plain text and understands names like "van der Waals, Johannes" and `{Google DeepMind}`. Titles keep the case they are written in. `src/lib/papers.ts` turns each entry into:

- **Authors**: "First Last", with my name in bold
- **Venue**: `booktitle`/`journal`, or "arXiv preprint arXiv:…" for arXiv entries
- **Date**: biblatex `date`, or `year` + `month`, used to sort newest first
- **Links**: `pdf`, arXiv `eprint`, `doi` and `url`
- **Abstract**
- **Cite**: the entry's original BibTeX in the usual field order, without `file`, `abstract`, `urldate`, `keywords`, `note`, `annote` and `pubstate`, so local Zotero paths never reach the site

Delete the `file` field from Zotero exports before committing: this repository is public, and a test rejects it.

A bare `%` in BibTeX starts a comment and silently cuts off the rest of the line. PMLR's exports contain these, so the build stops and asks for `\%` instead.

## Adding a talk

Add an entry at the top of `src/data/talks.yaml`. Only `title`, `event` and `start` are required:

```yaml
- title: My talk
  event: Some Seminar Series
  location: Cambridge, UK
  start: 2026-01-15T14:00            # local time
  end: 2026-01-15T15:00
  image: ../assets/talks/my-talk.jpeg
  summary: One line about the talk.
  abstract: >-
    The full abstract, shown when expanded.
  links:
    - label: Slides
      url: /slides/my_talk.pdf
```

Put the image in `src/assets/talks/` and the slides in `public/slides/`. Give each talk a different `start`, as it is used as the talk's id.

## Updating my role

In `src/data/profile.yaml`:

1. Add an `end` date to the current job under `experience`. Only one job can be without one.
2. Add the new job above it, without an `end`.
3. Update `role` and `organisation` at the top of the file, and `description` and `bio` if they mention the old job.

To change the picture, replace `src/assets/avatar.webp` (square, at least 320×320) and `public/apple-touch-icon.png` (180×180, no transparency), which phones use for home screen shortcuts.

The browser tab icon is the "LB" monogram in `public/favicon.svg`. `public/favicon.png` (64×64) is the same icon for browsers without SVG icon support, so update both together.

`public/share.png` (1200×630) is the preview shown when the site is shared on LinkedIn, Slack and similar. It has my name and picture on it.

## Tests

```sh
pnpm check        # type-checks the .astro and .ts files
pnpm test         # parser, formatting, content and component checks (fast, no build needed)
pnpm test:site    # builds the site, then checks the pages in dist/
pnpm test:watch   # re-runs the same tests as you edit
```

- `tests/unit/papers.test.ts`: BibTeX to papers: LaTeX clean-up, author names, dates, venues, links, Cite output and errors.
- `tests/unit/schema.test.ts`: the real content files pass the Zod schemas, and the schemas reject misspelled fields, bad dates and links, end dates before starts, entries not listed newest first, and LaTeX left in paper titles.
- `tests/unit/data.test.ts`: checks across files in `src/data/`:
  - `papers.yaml` keys that exist in the BibTeX
  - images and linked PDFs that exist
  - my name spelled the same on every paper
  - no local file paths in the BibTeX
  - a unique start time for each talk
  - date, author-list and Markdown formatting
- `tests/components/components.test.ts`: components rendered on their own with Astro's [container API](https://docs.astro.build/en/reference/container-reference/), for cases the real content may not use, such as a talk with no image or a paper with no abstract.
- `tests/site/site.test.ts`: the built pages, including:
  - title, description, canonical URL and a single main heading
  - a link preview image, sitemap, `robots.txt` and 404 page
  - no broken local links or anchors
  - alt attributes on images
  - external links that open safely in a new tab
  - every paper, talk, role and degree present
  - no `undefined` or `Invalid Date` shown
  - no local Zotero paths published

CI runs the type check and all the tests on every pull request and before every deploy.

## Structure

```
src/
  pages/index.astro         homepage: about, featured paper, publications, talks
  pages/experience.astro    experience and education timeline
  pages/404.astro           shown for missing pages
  layouts/Base.astro        <head>, link previews, header, footer, dark mode
  components/               Header (with mobile menu), PaperItem, TalkItem, LinkPills, Section, ItemHeading,
                            Timeline, TimelineItem, Disclosure (expandable abstract/cite)
  content.config.ts         content collections: profile, talks, papers
  lib/content.ts            the collections' data, for pages
  lib/schema.ts             Zod schemas for the data files
  lib/papers.ts             BibTeX entries to papers
  lib/format.ts             Markdown, dates, author lists
  styles/global.css         Tailwind setup
tests/
  content.ts                loads the content as the collections do, for tests
  unit/                     parser, formatting and content tests
  components/               components rendered on their own
  site/                     checks on the built site
```

## Reusing this site

Replace the content in `src/data/`, `src/assets/` and `public/`, then change the site URL, which is written in `astro.config.mjs` (`site`), `public/robots.txt` and `tests/site/site.test.ts`.

## Licence

The code is MIT-licensed. The content (my profile, papers, talks, images and PDFs) is not: see [LICENSE.md](LICENSE.md).

## Deployment

Every push to `main` runs `.github/workflows/publish.yaml`, which builds the site and deploys `dist/` to GitHub Pages. Pull requests run the same build without deploying.

[Dependabot](https://docs.github.com/en/code-security/dependabot) opens pull requests for dependency updates monthly (`.github/dependabot.yml`).
