let allItems = [];
let filteredItems = [];
let index = 0;
let loadFailed = false;
const batchSize = 20;

const grid = document.getElementById("grid");
const searchInput = document.getElementById("search");
const themeBtn = document.getElementById("toggleTheme");

const badgeMap = {
    readme: ["badge-readme", "README"],
    module: ["badge-module", "MODULE"],
    docs:   ["badge-docs",   "DOCS"],
    api:    ["badge-api",    "API"],
    guide:  ["badge-guide",  "GUIDE"],
    text:   ["badge-text",   "MD"],
};

const dateFmt = new Intl.DateTimeFormat("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });

const modal = document.getElementById("modal");
const modalClose = document.getElementById("modalClose");
const modalTitle = document.getElementById("modalTitle");
const modalRepo = document.getElementById("modalRepo");
const modalText = document.getElementById("modalText");
const modalLink = document.getElementById("modalLink");

let observer;

// -------------------------------
// HTML ESCAPING
// -------------------------------
function escapeHtml(str) {
    const div = document.createElement("div");
    div.textContent = str ?? "";
    return div.innerHTML;
}

// -------------------------------
// THEME HANDLING
// -------------------------------
function applyTheme() {
    const theme = localStorage.getItem("theme") || "dark";
    document.body.classList.toggle("light", theme === "light");
}

themeBtn.addEventListener("click", () => {
    const current = localStorage.getItem("theme") || "dark";
    const next = current === "dark" ? "light" : "dark";
    localStorage.setItem("theme", next);
    applyTheme();
});

applyTheme();

// -------------------------------
// LOAD JSON
// -------------------------------
// Favoriten aus fav.json stehen in dieser Reihenfolge oben und tragen einen Stern.
// Fehlt die Datei oder ist sie kaputt, bleibt es bei der Sortierung nach Datum.
async function loadFavorites() {
    try {
        const response = await fetch("fav.json");
        if (!response.ok) return new Map();
        const names = await response.json();
        if (!Array.isArray(names)) return new Map();
        return new Map(names.map((name, rank) => [String(name).toLowerCase(), rank]));
    } catch {
        return new Map();
    }
}

async function loadData() {
    let repos;
    let favorites;
    try {
        const [response, favs] = await Promise.all([fetch("readme-data.json"), loadFavorites()]);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        repos = await response.json();
        favorites = favs;
    } catch (err) {
        loadFailed = true;
        grid.innerHTML = `<div class="error-msg">Daten konnten nicht geladen werden: ${err.message}</div>`;
        return;
    }

    // Flatten: jede README wird eine eigene Kachel
    allItems = repos.flatMap(repo => {
        const favRank = favorites.get(repo.name.toLowerCase());
        return repo.readmes.map((r, order) => ({
            order,
            favRank,
            repo: repo.name,
            title: r.title,
            description: r.description,
            path: r.path,
            type: r.type,
            url: repo.url,
            branch: repo.default_branch || "main",
            fullText: `# ${r.title}\n\n${r.description}`,
            pushed_at: repo.pushed_at
        }));
    });

    document.getElementById("repo-desc").textContent =
        `${repos.length} Repositories mit ${allItems.length} READMEs, Modulen und Docs, Favoriten oben, sonst neueste zuerst.`;

    setupLazyLoading();
    applyFilters();
}

// -------------------------------
// SORTING
// -------------------------------
// Favoriten zuerst (Reihenfolge aus fav.json), danach neueste Repos zuerst.
// Kacheln eines Repos bleiben zusammen und in JSON-Reihenfolge.
function sortItems() {
    const rank = item => item.favRank ?? Number.MAX_SAFE_INTEGER;
    filteredItems.sort((a, b) =>
        rank(a) - rank(b) ||
        (Date.parse(b.pushed_at) || 0) - (Date.parse(a.pushed_at) || 0) ||
        a.repo.localeCompare(b.repo, "de") ||
        a.order - b.order);
}

// -------------------------------
// LAZY LOADING
// -------------------------------
function setupLazyLoading() {
    observer = new IntersectionObserver(entries => {
        if (entries.some(e => e.isIntersecting)) {
            loadMore();
        }
    });
}

function formatDate(iso) {
    const time = Date.parse(iso);
    return Number.isNaN(time) ? "" : dateFmt.format(time);
}

function favStar(item) {
    return item.favRank === undefined ? "" : '<span class="fav-star" title="Favorit" aria-label="Favorit">★</span>';
}

function renderRepoHead(item) {
    const count = filteredItems.filter(i => i.repo === item.repo).length;
    const head = document.createElement("div");
    head.className = "repo-head";
    head.innerHTML = `
      <a class="repo-head-name" href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer">${favStar(item)}${escapeHtml(item.repo)}</a>
      <span class="repo-head-meta">${count} ${count === 1 ? "Datei" : "Dateien"} · ${formatDate(item.pushed_at)}</span>
    `;
    return head;
}

function renderCard(item, badgeClass, badgeLabel) {
    const card = document.createElement("div");
    card.className = "card";
    card.dataset.type = item.type;
    card.innerHTML = `
      <div class="badge ${badgeClass}">${badgeLabel}</div>
      <div class="repo-name">${favStar(item)}${escapeHtml(item.repo)}</div>
      <div class="card-title">${escapeHtml(item.title)}</div>
      <div class="card-desc">${escapeHtml(item.description)}</div>
    `;
    return card;
}

function loadMore() {
    const start = index;
    const slice = filteredItems.slice(index, index + batchSize);
    index += batchSize;

    slice.forEach((item, i) => {
        // Jedes Repo beginnt in einer neuen Zeile
        const prev = filteredItems[start + i - 1];
        if (prev?.repo !== item.repo) grid.appendChild(renderRepoHead(item));

        const [badgeClass, badgeLabel] = badgeMap[item.type] ?? ["badge-text", "MD"];
        const el = renderCard(item, badgeClass, badgeLabel);
        el.addEventListener("click", () => openModal(item));
        grid.appendChild(el);
    });

    if (index < filteredItems.length) {
        const sentinel = document.createElement("div");
        sentinel.style.height = "1px";
        grid.appendChild(sentinel);
        observer.observe(sentinel);
    }
}

// -------------------------------
// MODAL
// -------------------------------
function openModal(item) {
    modalTitle.textContent = item.title;
    modalRepo.textContent = item.repo + " / " + item.path;
    modalText.textContent = item.fullText;
    modalLink.href = `${item.url}/blob/${item.branch}/${item.path}`;
    modal.classList.remove("hidden");
}

function closeModal() {
    modal.classList.add("hidden");
}

modalClose.addEventListener("click", closeModal);

// Backdrop-Klick schließt Modal
modal.addEventListener("click", (e) => {
    if (e.target === modal) closeModal();
});

// ESC schließt Modal
document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeModal();
});

// -------------------------------
// RUBRIKEN (Wissen, Tools, Repositories) – immer nur eine aktiv
// -------------------------------
const rubrics = ["wissen", "tools", "repos"].map(key => ({
    key,
    tab: document.getElementById(`tab-${key}`),
    panel: document.getElementById(`panel-${key}`),
}));
const linkCards = [...document.querySelectorAll("[data-search]")];
const noResults = document.getElementById("no-results");

// Vom Nutzer gewählte Rubrik; bei einer Suche ohne Treffer darin springt die Anzeige auf die erste Rubrik mit Treffern
// Auswahl in sessionStorage, damit sie ein Neuladen der Seite übersteht
// Direktlinks: #wissen, #tools und #repos wählen die Rubrik und gehen der gespeicherten Auswahl vor
const RUBRIC_KEY = "rubric";
const isRubric = key => rubrics.some(r => r.key === key);
const hashRubric = () => location.hash.slice(1).toLowerCase();
let chosen = [hashRubric(), sessionStorage.getItem(RUBRIC_KEY)].find(isRubric) ?? null;
let hitCounts = { wissen: 0, tools: 0, repos: 0 };

function showRubric() {
    const searching = searchInput.value.trim().length > 0;
    let active = chosen;
    if (searching && (!active || hitCounts[active] === 0)) {
        active = rubrics.find(r => hitCounts[r.key] > 0)?.key ?? null;
    }
    rubrics.forEach(r => {
        const on = r.key === active;
        r.tab.classList.toggle("active", on);
        r.tab.setAttribute("aria-selected", on);
        r.tab.classList.toggle("empty", searching && hitCounts[r.key] === 0);
        r.tab.querySelector(".hit-count").textContent = searching ? ` ${hitCounts[r.key]}` : "";
        r.panel.classList.toggle("hidden", !on);
    });
}

function setChosen(key) {
    chosen = key;
    if (key) sessionStorage.setItem(RUBRIC_KEY, key);
    else sessionStorage.removeItem(RUBRIC_KEY);
    // Adresse mitführen, ohne für jeden Klick einen Eintrag im Verlauf anzulegen
    history.replaceState(null, "", key ? `#${key}` : location.pathname + location.search);
    showRubric();
}

window.addEventListener("hashchange", () => {
    if (isRubric(hashRubric())) setChosen(hashRubric());
});

rubrics.forEach(r => r.tab.addEventListener("click", () => {
    setChosen(r.tab.classList.contains("active") ? null : r.key);
}));

document.addEventListener("keydown", e => {
    if (e.key === "Escape" && modal.classList.contains("hidden") && !searchInput.value.trim()) {
        setChosen(null);
    }
});

// -------------------------------
// ZENTRALE SUCHE (Link-Karten und README-Kacheln)
// -------------------------------
searchInput.addEventListener("input", applyFilters);

function filterLinks(q) {
    const terms = q.split(/\s+/).filter(Boolean);
    linkCards.forEach(card =>
        card.classList.toggle("hidden", !terms.every(t => card.dataset.search.includes(t))));
    document.querySelectorAll(".link-group").forEach(g =>
        g.classList.toggle("hidden", !g.querySelector(".link-card:not(.hidden)")));
    hitCounts.wissen = rubrics[0].panel.querySelectorAll(".link-card:not(.hidden)").length;
    hitCounts.tools = rubrics[1].panel.querySelectorAll(".link-card:not(.hidden)").length;
}

function applyFilters() {
    const q = searchInput.value.toLowerCase().trim();
    filterLinks(q);

    filteredItems = allItems.filter(item =>
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.repo.toLowerCase().includes(q) ||
        item.path.toLowerCase().includes(q));
    hitCounts.repos = filteredItems.length;

    if (!loadFailed) {
        sortItems();
        resetGrid();
    }
    showRubric();
    noResults.classList.toggle("hidden", !q || Object.values(hitCounts).some(n => n > 0));
}

// -------------------------------
// RESET GRID
// -------------------------------
function resetGrid() {
    grid.innerHTML = "";
    index = 0;
    loadMore();
}

// -------------------------------
setChosen(chosen);
loadData();
