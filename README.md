# wlanboy.github.io

Private homepage hosted by GitHub Pages — a portfolio explorer that automatically aggregates all public GitHub repositories and presents them in an interactive interface.

## Link

- https://wlanboy.github.io

## Structure

Pages are grouped by topic: `ki/`, `kubernetes/`, `netzwerk/`, `messaging/`, `daten/`, `linux/`, `astronomie/`,
`hardware/` and `freizeit/`. Each folder has an `index.html` that lists its pages. A new page goes into one of these
folders and gets a card on the start page and on the folder's overview.

The HTML files left at the old addresses only redirect to the new location.

## Generator flow

This is a static site with automated data generation — no Jekyll or Hugo involved.

```txt
GitHub API
    │
    ▼
generate.py  (Python, runs via GitHub Actions daily)
    │
    ▼
readme-data.json  (committed to repo)
    │
    ▼
index.html + script.js  (served via GitHub Pages)
```

- **Data generation**: `generate.py` fetches all public repositories (skipping forks and archived repos), extracts README titles and descriptions, and writes `readme-data.json`.
- **Automation**: `.github/workflows/generate-md-data.yml` runs the generator daily at 12:00 UTC and commits any changes automatically.
- **Link check**: `.github/workflows/check-links.yml` runs [lychee](https://github.com/lycheeverse/lychee) over all HTML pages every Monday at 06:00 UTC. Broken links show up in the job summary; the run does not fail.
- **Favorites**: `fav.json` lists repository names (case-insensitive) that are pinned to the top of the repository list in the given order and marked with a star. All other repositories follow, newest first.
- **Frontend**: Vanilla HTML/CSS/JavaScript — no framework dependencies.
- **Deployment**: GitHub Pages (static files only) or Kubernetes via the included Helm chart.

## Run locally

```bash
python3 -m http.server 8000
```

## Generate data for webpage

```bash
uv lock --upgrade
uv sync
uv run pyright
uv run ruff check
uv run generate.py

# with gh
GITHUB_TOKEN=$(gh auth token) uv run generate.py
```

For higher GitHub API rate limits, set a `GITHUB_TOKEN` environment variable before running.

## Kubernetes deployment

A Helm chart is provided in [website-chart/](website-chart/) for self-hosted deployment.

Features:

- Init container pulls this repository at startup
- TLS support via cert-manager (`values.yaml`)
- Istio Gateway + VirtualService integration
- Simplified no-SSL variant (`values-simple.yaml`)
