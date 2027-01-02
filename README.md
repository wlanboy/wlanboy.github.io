# wlanboy.github.io

Private homepage hosted by GitHub Pages: a searchable start page for guides, tools and visualizations, grouped by topic.

## Link

- https://wlanboy.github.io

## Structure

Pages are grouped by topic: `ki/`, `kubernetes/`, `netzwerk/`, `messaging/`, `daten/`, `linux/`, `astronomie/`,
`hardware/`, `freizeit/`, `fraktale/`, `uhren/` and `xrepo/`. Each folder has an `index.html` as its entry page.
A new page goes into one of these folders and gets a card on the start page and on the folder's overview.

## Technology

- **Frontend**: Vanilla HTML/CSS/JavaScript, no framework dependencies.
- **Deployment**: GitHub Pages (static files only).

## Run locally

```bash
python3 -m http.server 8000
```
