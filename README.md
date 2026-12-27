# Luke Braithwaite: academic CV website

My personal academic website, built with [Hugo](https://gohugo.io) and the [HugoBlox Kit](https://github.com/HugoBlox/kit) Academic CV template, and deployed to GitHub Pages.

## Project layout

| Path | What lives there |
|---|---|
| `data/authors/me.yaml` | My profile: bio, role, education, experience, skills and social links |
| `content/_index.md` | Homepage sections (biography, publications, talks) |
| `content/publications/` | Publications (generated from `publications.bib`, see below) |
| `content/events/` | Talks |
| `content/experience.md` | Experience page |
| `static/uploads/` | CV, thesis and dissertation PDFs |
| `static/slides/` | Talk slides |
| `config/_default/` | Site, theme (`params.yaml`), menu and module configuration |

## Local development

Requirements: [Hugo extended](https://gohugo.io/installation/) **0.161.1** (the version pinned in `hugoblox.yaml`), Go, and Node.js 20 or newer.

```sh
npm install        # Tailwind CSS v4 CLI and Pagefind
npm run dev        # live-reloading server at http://localhost:1313
npm run build      # production build into public/ plus the search index
```

> [!WARNING]
> Hugo 0.162.0 fails to build the current HugoBlox Kit theme (`build_links.html`: "assignment to entry in nil map"). Stay on 0.161.1 until the theme is fixed upstream.

## Adding publications

Add the BibTeX entry to `publications.bib` and push to `main`. The **Import Publications From Bibtex** workflow converts it with the [academic](https://github.com/GetRD/academic-file-converter) CLI and opens a pull request that adds the new page under `content/publications/`.

## Deployment

Every push to `main` runs `.github/workflows/publish.yaml`, which builds the site with Hugo, generates the Pagefind search index and deploys to GitHub Pages.

## Upgrading the theme

The theme is a Hugo module, `github.com/HugoBlox/kit/modules/blox`, pinned in `go.mod`. To upgrade it:

```sh
HBX_TELEMETRY_DISABLED=1 npx hugoblox@latest upgrade
```

Then check the site builds locally before pushing. If the upgrade needs a newer Hugo, update the version in `hugoblox.yaml` and in `WC_HUGO_VERSION` in `.github/workflows/publish.yaml`.

## Licence

The site's code is based on the HugoBlox template (MIT, see `LICENSE.md`). Site content is licensed as stated in the site footer.
