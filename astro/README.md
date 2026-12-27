# Astro prototype

A prototype of the site built with [Astro](https://astro.build) and Tailwind CSS v4, to compare with the Hugo/HugoBlox site in the repository root. The Hugo site is still what deploys.

## Running it

Requires Node.js 22.23 or newer.

```sh
cd astro
npm install
npm run dev       # http://localhost:4321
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
| `public/uploads`, `public/slides` | Symlinks to `../static/uploads` and `../static/slides` (PDFs) |

`bio` and experience/education `summary` fields are Markdown.

## How papers work

`src/lib/bibtex.ts` is a small BibTeX parser. For each entry it produces:

- **Authors**: "Last, First and …" turned into "First Last", with your name in bold
- **Venue**: `booktitle`/`journal`, or "arXiv preprint arXiv:…" for arXiv entries
- **Date**: biblatex `date`, or `year` + `month`, used to sort newest first
- **Links**: `pdf`, arXiv `eprint`, `doi` and `url`
- **Abstract**
- **Cite**: a cleaned BibTeX entry without `file`, `abstract`, `urldate` and `keywords`, so local Zotero paths are never published

LaTeX accents (`Li{\`o}`), `--` dashes and simple maths like `$\times$` become plain Unicode.

To add a paper, add its BibTeX entry to `publications.bib`. To feature it or give it a figure, add its citation key to `papers.yaml`.

## Structure

```
src/
  pages/index.astro         homepage: about, featured paper, publications, talks
  pages/experience.astro    experience and education timeline
  layouts/Base.astro        <head>, header, footer, dark mode
  components/               Header (with mobile menu), PaperItem, TalkItem, LinkPills, Section
  lib/data.ts               loads the data files, date formatting
  lib/bibtex.ts             BibTeX parser
  styles/global.css         Tailwind setup
```
