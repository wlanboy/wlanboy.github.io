const searchInput = document.getElementById("search");
const themeBtn = document.getElementById("toggleTheme");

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
// RUBRIKEN (Wissen, Tools) – immer nur eine aktiv
// -------------------------------
const rubrics = ["wissen", "tools"].map(key => ({
    key,
    tab: document.getElementById(`tab-${key}`),
    panel: document.getElementById(`panel-${key}`),
}));
const linkCards = [...document.querySelectorAll("[data-search]")];
const noResults = document.getElementById("no-results");

// Vom Nutzer gewählte Rubrik; bei einer Suche ohne Treffer darin springt die Anzeige auf die erste Rubrik mit Treffern
// Auswahl in sessionStorage, damit sie ein Neuladen der Seite übersteht
// Direktlinks: #wissen und #tools wählen die Rubrik und gehen der gespeicherten Auswahl vor
const RUBRIC_KEY = "rubric";
const isRubric = key => rubrics.some(r => r.key === key);
const hashRubric = () => location.hash.slice(1).toLowerCase();
let chosen = [hashRubric(), sessionStorage.getItem(RUBRIC_KEY)].find(isRubric) ?? null;
let hitCounts = { wissen: 0, tools: 0 };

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
    if (e.key === "Escape" && !searchInput.value.trim()) {
        setChosen(null);
    }
});

// -------------------------------
// ZENTRALE SUCHE (Link-Karten)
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

    showRubric();
    noResults.classList.toggle("hidden", !q || Object.values(hitCounts).some(n => n > 0));
}

// -------------------------------
setChosen(chosen);
applyFilters();
