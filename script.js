let allItems = [];
let filteredItems = [];
let index = 0;
const batchSize = 20;

const grid = document.getElementById("grid");
const searchInput = document.getElementById("search");
const themeBtn = document.getElementById("toggleTheme");
const repoFilter = document.getElementById("repoFilter");
const viewBtn = document.getElementById("toggleView");

const badgeMap = {
    readme: ["badge-readme", "README"],
    module: ["badge-module", "MODULE"],
    docs:   ["badge-docs",   "DOCS"],
    api:    ["badge-api",    "API"],
    guide:  ["badge-guide",  "GUIDE"],
    text:   ["badge-text",   "MD"],
};

// Sortierung: Datum absteigend als Standard, in der Listenansicht per Spaltenkopf änderbar
let sortKey = "date";
let sortDir = -1;
const sortColumns = [
    ["type",  "Typ"],
    ["repo",  "Repo"],
    ["title", "Titel / Beschreibung"],
    ["date",  "Push"],
];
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
// VIEW HANDLING (Karten / Liste)
// -------------------------------
function isListView() {
    return localStorage.getItem("view") === "list";
}

function applyView() {
    const list = isListView();
    grid.classList.toggle("view-list", list);
    viewBtn.textContent = list ? "▦ Karten" : "☰ Liste";
    viewBtn.setAttribute("aria-pressed", String(list));
}

viewBtn.addEventListener("click", () => {
    localStorage.setItem("view", isListView() ? "grid" : "list");
    applyView();
    if (allItems.length) resetGrid();
});

applyView();

// -------------------------------
// LOAD JSON
// -------------------------------
async function loadData() {
    let repos;
    try {
        const response = await fetch("readme-data.json");
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        repos = await response.json();
    } catch (err) {
        grid.innerHTML = `<div class="error-msg">Daten konnten nicht geladen werden: ${err.message}</div>`;
        return;
    }

    // Flatten: jede README wird eine eigene Kachel
    allItems = repos.flatMap(repo =>
        repo.readmes.map(r => ({
            repo: repo.name,
            title: r.title,
            description: r.description,
            path: r.path,
            type: r.type,
            url: repo.url,
            branch: repo.default_branch || "main",
            fullText: `# ${r.title}\n\n${r.description}`,
            pushed_at: repo.pushed_at
        }))
    );

    // Repo-Liste für Dropdown
    const repoNames = [...new Set(allItems.map(i => i.repo))].sort();
    repoNames.forEach(name => {
        const opt = document.createElement("option");
        opt.value = name;
        opt.textContent = name;
        repoFilter.appendChild(opt);
    });

    filteredItems = [...allItems];
    sortItems();

    setupLazyLoading();
    loadMore();
}

// -------------------------------
// SORTING
// -------------------------------
function sortValue(item, key) {
    switch (key) {
        case "type":  return badgeMap[item.type]?.[1] ?? "MD";
        case "repo":  return item.repo.toLowerCase();
        case "title": return item.title.toLowerCase();
        default:      return Date.parse(item.pushed_at) || 0;
    }
}

function sortItems() {
    filteredItems.sort((a, b) => {
        const va = sortValue(a, sortKey);
        const vb = sortValue(b, sortKey);
        const cmp = typeof va === "number" ? va - vb : va.localeCompare(vb, "de");
        // Bei Gleichstand nach Datum (neueste zuerst)
        return cmp * sortDir || sortValue(b, "date") - sortValue(a, "date");
    });
}

function setSort(key) {
    if (key === sortKey) {
        sortDir = -sortDir;
    } else {
        sortKey = key;
        sortDir = key === "date" ? -1 : 1;
    }
    sortItems();
    resetGrid();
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

function renderListHead() {
    const head = document.createElement("div");
    head.className = "list-head";
    sortColumns.forEach(([key, label]) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "list-sort" + (key === sortKey ? " active" : "");
        btn.dataset.col = key;
        btn.textContent = label + (key === sortKey ? (sortDir === 1 ? " ▲" : " ▼") : "");
        btn.addEventListener("click", () => setSort(key));
        head.appendChild(btn);
    });
    grid.appendChild(head);
}

function renderCard(item, badgeClass, badgeLabel) {
    const card = document.createElement("div");
    card.className = "card";
    card.dataset.type = item.type;
    card.innerHTML = `
      <div class="badge ${badgeClass}">${badgeLabel}</div>
      <div class="repo-name">${escapeHtml(item.repo)}</div>
      <div class="card-title">${escapeHtml(item.title)}</div>
      <div class="card-desc">${escapeHtml(item.description)}</div>
    `;
    return card;
}

function renderRow(item, badgeClass, badgeLabel) {
    const row = document.createElement("div");
    row.className = "row";
    row.dataset.type = item.type;
    const time = Date.parse(item.pushed_at);
    const dateText = Number.isNaN(time) ? "" : dateFmt.format(time);
    row.innerHTML = `
      <span class="badge ${badgeClass}">${badgeLabel}</span>
      <span class="row-repo">${escapeHtml(item.repo)}</span>
      <span class="row-main">
        <span class="row-title">${escapeHtml(item.title)}</span>
        <span class="row-desc">${escapeHtml(item.description)}</span>
      </span>
      <time class="row-date" datetime="${escapeHtml(item.pushed_at)}">${dateText}</time>
    `;
    return row;
}

function loadMore() {
    const list = isListView();
    if (list && index === 0 && filteredItems.length) renderListHead();

    const slice = filteredItems.slice(index, index + batchSize);
    index += batchSize;

    slice.forEach(item => {
        const [badgeClass, badgeLabel] = badgeMap[item.type] ?? ["badge-text", "MD"];
        const el = list
            ? renderRow(item, badgeClass, badgeLabel)
            : renderCard(item, badgeClass, badgeLabel);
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
// SEARCH FILTER
// -------------------------------
searchInput.addEventListener("input", applyFilters);

// -------------------------------
// REPO FILTER
// -------------------------------
repoFilter.addEventListener("change", applyFilters);

// -------------------------------
// FILTER LOGIC
// -------------------------------
function applyFilters() {
    const q = searchInput.value.toLowerCase();
    const repo = repoFilter.value;

    filteredItems = allItems.filter(item =>
        (repo === "" || item.repo === repo) &&
        (item.title.toLowerCase().includes(q) ||
            item.description.toLowerCase().includes(q) ||
            item.repo.toLowerCase().includes(q) ||
            item.path.toLowerCase().includes(q))
    );

    sortItems();
    resetGrid();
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
loadData();
