# wlanboy.github.io

Private homepage hosted by GitHub Pages — a portfolio explorer that automatically aggregates all public GitHub repositories and presents them in an interactive interface.

## Link

- https://wlanboy.github.io

## Structure

Pages are grouped by topic: `ki/`, `kubernetes/`, `netzwerk/`, `messaging/`, `daten/`, `linux/`, `astronomie/`,
`hardware/`, `freizeit/`, `fraktale/`, `uhren/` and `xrepo/`. Each folder has an `index.html` as its entry page.
A new page goes into one of these folders and gets a card on the start page and on the folder's overview.

## Data generation

This repository only contains what gets served. `readme-data.json` is generated outside this repository and
updated once a day.

- **Favorites**: `fav.json` lists repository names (case-insensitive) that are pinned to the top of the repository list in the given order and marked with a star. All other repositories follow, newest first.
- **Frontend**: Vanilla HTML/CSS/JavaScript, no framework dependencies.
- **Deployment**: GitHub Pages (static files only).

## Run locally

```bash
python3 -m http.server 8000
```
