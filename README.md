# wlanboy.github.io

Private homepage hosted by GitHub Pages — a portfolio explorer that automatically aggregates all public GitHub repositories and presents them in an interactive interface.

## Link

- https://wlanboy.github.io

## Structure

Pages are grouped by topic: `ki/`, `kubernetes/`, `netzwerk/`, `messaging/`, `daten/`, `linux/`, `astronomie/`,
`hardware/` and `freizeit/`. Each folder has an `index.html` that lists its pages. A new page goes into one of these
folders and gets a card on the start page and on the folder's overview.

The HTML files left at the old addresses only redirect to the new location.

## Data generation

This repository only contains what gets served. `readme-data.json` is generated outside this repository and
updated once a day.

- **Favorites**: `fav.json` lists repository names (case-insensitive) that are pinned to the top of the repository list in the given order and marked with a star. All other repositories follow, newest first.
- **Frontend**: Vanilla HTML/CSS/JavaScript, no framework dependencies.
- **Deployment**: GitHub Pages (static files only) or Kubernetes via the included Helm chart.

## Run locally

```bash
python3 -m http.server 8000
```

## Kubernetes deployment

A Helm chart is provided in [website-chart/](website-chart/) for self-hosted deployment.

Features:

- Init container pulls this repository at startup
- TLS support via cert-manager (`values.yaml`)
- Istio Gateway + VirtualService integration
- Simplified no-SSL variant (`values-simple.yaml`)
