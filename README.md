# Luke Braithwaite: academic CV website

My personal academic website, built with [Astro](https://astro.build) and [Tailwind CSS](https://tailwindcss.com) and deployed to GitHub Pages at <https://aspiecoder1.github.io/>.

## Local development

Requires Node.js 22.23 or newer. [Volta](https://volta.sh) picks the pinned version from `package.json` automatically.

```sh
npm install
npm run dev       # http://localhost:4321, reloads as you edit
npm run build     # static site in dist/
npm run preview   # serve dist/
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

## Adding a paper

Add its BibTeX entry to `src/data/publications.bib`. To feature it on the homepage or give it a figure, add its citation key to `src/data/papers.yaml` and put the image in `src/assets/papers/`.

The BibTeX is read by [`@retorquere/bibtex-parser`](https://github.com/retorquere/bibtex-parser), the parser behind Zotero's Better BibTeX. It converts LaTeX (`Li{\`o}`, `$\times$`, `\emph{…}`) to plain text and understands names like "van der Waals, Johannes" and `{Google DeepMind}`. Titles keep the case they are written in. `src/lib/papers.ts` turns each entry into:

- **Authors**: "First Last", with my name in bold
- **Venue**: `booktitle`/`journal`, or "arXiv preprint arXiv:…" for arXiv entries
- **Date**: biblatex `date`, or `year` + `month`, used to sort newest first
- **Links**: `pdf`, arXiv `eprint`, `doi` and `url`
- **Abstract**
- **Cite**: the entry's original BibTeX in the usual field order, without `file`, `abstract`, `urldate` and `keywords`, so local Zotero paths are never published

A bare `%` in BibTeX starts a comment and silently cuts off the rest of the line. PMLR's exports contain these, so the build stops and asks for `\%` instead.

## Tests

```sh
npm test            # parser, formatting and content checks (fast, no build needed)
npm run test:site   # builds the site, then checks the pages in dist/
npm run test:watch  # re-runs unit tests as you edit
```

- `tests/unit/papers.test.ts`: BibTeX to papers: LaTeX clean-up, author names, dates, venues, links, Cite output and errors.
- `tests/unit/schema.test.ts`: the real content files pass the Zod schemas, and the schemas reject misspelled fields, bad dates and links, and end dates before starts.
- `tests/unit/data.test.ts`: checks across files in `src/data/`:
  - newest-first order
  - `papers.yaml` keys that exist in the BibTeX
  - images and linked PDFs that exist
  - my name spelled the same on every paper
  - no LaTeX left in titles
- `tests/site/site.test.ts`: the built pages, including:
  - title, description and canonical URL
  - no broken local links or anchors
  - alt attributes on images
  - external links that open safely in a new tab
  - every paper, talk, role and degree present
  - no `undefined` or `Invalid Date` shown
  - no local Zotero paths published

CI runs both suites on every pull request and before every deploy.

## Structure

```
src/
  pages/index.astro         homepage: about, featured paper, publications, talks
  pages/experience.astro    experience and education timeline
  layouts/Base.astro        <head>, header, footer, dark mode
  components/               Header (with mobile menu), PaperItem, TalkItem, LinkPills, Section
  content.config.ts         content collections: profile, talks, papers
  lib/content.ts            the collections' data, for pages
  lib/schema.ts             Zod schemas for the data files
  lib/papers.ts             BibTeX entries to papers
  lib/format.ts             Markdown, dates, author lists
  styles/global.css         Tailwind setup
tests/
  content.ts                loads the content as the collections do, for tests
  unit/                     parser, formatting and content tests
  site/                     checks on the built site
```

## Licence

The code is MIT-licensed. The content (my profile, papers, talks, images and PDFs) is not: see [LICENSE.md](LICENSE.md).

## Deployment

Every push to `main` runs `.github/workflows/publish.yaml`, which builds the site and deploys `dist/` to GitHub Pages. Pull requests run the same build without deploying.
