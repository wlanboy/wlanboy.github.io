import base64
import json
import os
import re
import sys
import time

import requests

GITHUB_USER = "wlanboy"
TOKEN = os.getenv("GITHUB_TOKEN")
HEADERS = {"Accept": "application/vnd.github+json"}
if TOKEN:
    HEADERS["Authorization"] = f"token {TOKEN}"

EXCLUDED_FILENAMES = {
    "changelog", "contributing", "license", "code_of_conduct",
    "security", "authors", "maintainers", "codeowners",
    "pull_request_template", "issue_template", "funding",
    "plan", "soul",
}
# Markdown unter diesen Verzeichnissen ist Testmaterial, keine Doku
EXCLUDED_DIRS = {"test", "tests", "fixtures"}

API_KEYWORDS = {"api", "api-reference", "openapi", "swagger"}
GUIDE_KEYWORDS = {"guide", "tutorial", "howto", "how-to", "getting-started"}

MAX_DESCRIPTION_LENGTH = 300
MAX_TITLE_LENGTH = 150
MAX_RETRIES = 2
RETRY_BACKOFF_SECONDS = 2
MAX_RATE_LIMIT_WAIT_SECONDS = 300
OUTPUT_FILE = "readme-data.json"
# Abbruch, wenn mehr als dieser Anteil der Tree- und Dateiabrufe scheitert.
MAX_FETCH_FAILURE_RATIO = 0.10
# Abbruch, wenn weniger Repos als dieser Anteil der bisherigen Datei übrig bleiben.
# Mit ALLOW_SHRINK=1 lässt sich ein gewollter Rückgang trotzdem schreiben.
MIN_REPO_RATIO = 2 / 3

fetch_stats = {"total": 0, "failed": 0}


def log(msg):
    print(f"[INFO] {msg}")


def fail(msg):
    print(f"[ERROR] {msg}", file=sys.stderr)
    sys.exit(1)


def record_fetch(ok):
    fetch_stats["total"] += 1
    if not ok:
        fetch_stats["failed"] += 1


def safe_get(url):
    for attempt in range(MAX_RETRIES + 1):
        try:
            response = requests.get(url, headers=HEADERS, timeout=10)
        except requests.exceptions.RequestException as e:
            log(f"❌ Netzwerkfehler bei {url}: {e}")
            if attempt < MAX_RETRIES:
                time.sleep(RETRY_BACKOFF_SECONDS * (attempt + 1))
                continue
            return None

        if response.status_code == 403 and response.headers.get("X-RateLimit-Remaining") == "0":
            reset = response.headers.get("X-RateLimit-Reset")
            wait = int(reset) - int(time.time()) if reset else 60
            wait = min(max(wait, 1), MAX_RATE_LIMIT_WAIT_SECONDS)
            log(f"⏳ Rate-Limit erreicht, warte {wait}s: {url}")
            time.sleep(wait)
            continue

        if response.status_code >= 500 and attempt < MAX_RETRIES:
            log(f"⚠️  Serverfehler {response.status_code} bei {url}, retry...")
            time.sleep(RETRY_BACKOFF_SECONDS * (attempt + 1))
            continue

        return response

    return None


def get_repos(user):
    """Liefert (repos, complete). complete ist False, wenn eine Seite nicht geladen werden konnte."""
    repos = []
    page = 1

    while True:
        url = f"https://api.github.com/users/{user}/repos?per_page=100&type=public&page={page}"
        response = safe_get(url)
        if response is None:
            log(f"❌ Repo-Liste Seite {page} nicht ladbar")
            return repos, False

        log(f"GitHub API Status (Seite {page}): {response.status_code}")

        try:
            data = response.json()
        except requests.exceptions.JSONDecodeError:
            log("❌ API‑Antwort ist kein gültiges JSON")
            return repos, False

        if isinstance(data, dict) and "message" in data:
            log(f"❌ GitHub API Fehler: {data['message']}")
            return repos, False

        if not isinstance(data, list):
            log("❌ Unerwartetes API‑Format (keine Liste)")
            return repos, False

        if not data:
            break

        repos.extend(data)

        if len(data) < 100:
            break

        page += 1

    return repos, True


def get_repo_tree(user, repo_name, branch):
    url = f"https://api.github.com/repos/{user}/{repo_name}/git/trees/{branch}?recursive=1"
    response = safe_get(url)

    if response is None:
        log(f"❌ Tree für {repo_name} nicht ladbar")
        record_fetch(False)
        return []

    # 409: leeres Repository ohne Commits, kein Fehler.
    if response.status_code == 409:
        record_fetch(True)
        return []

    if response.status_code != 200:
        log(f"⚠️  Konnte Tree für {repo_name} nicht laden (Status {response.status_code})")
        record_fetch(False)
        return []

    try:
        data = response.json()
    except requests.exceptions.JSONDecodeError:
        log(f"❌ Tree‑Antwort für {repo_name} ist kein gültiges JSON")
        record_fetch(False)
        return []

    record_fetch(True)

    if data.get("truncated"):
        log(f"⚠️  Tree für {repo_name} wurde von GitHub abgeschnitten (truncated) – evtl. fehlen Dateien")

    return data.get("tree", [])


def get_file_content(user, repo_name, path):
    url = f"https://api.github.com/repos/{user}/{repo_name}/contents/{path}"
    response = safe_get(url)

    if response is None:
        log(f"❌ Datei {path} nicht ladbar")
        record_fetch(False)
        return ""

    if response.status_code != 200:
        log(f"⚠️  Konnte Datei {path} nicht laden (Status {response.status_code})")
        record_fetch(False)
        return ""

    try:
        data = response.json()
    except requests.exceptions.JSONDecodeError:
        log(f"❌ Datei‑Antwort für {path} ist kein gültiges JSON")
        record_fetch(False)
        return ""

    record_fetch(True)
    if "content" in data:
        return base64.b64decode(data["content"]).decode("utf-8", errors="ignore")

    return ""


HEADING_RE = re.compile(r"^#{1,6}(\s|$)")
TABLE_OR_RULE_RE = re.compile(r"^[|\-:\s]+$")
LIST_MARKER_RE = re.compile(r"^([-*+]|\d+\.)\s+")
HTML_TAGS = (
    "a|abbr|b|br|center|code|dd|del|details|div|dl|dt|em|font|h[1-6]|hr|i|img|kbd|li|ol|p|"
    "picture|pre|s|small|source|span|strong|sub|summary|sup|table|tbody|td|th|thead|tr|u|ul|video"
)
HTML_TAG_RE = re.compile(rf"<!--.*?-->|</?(?:{HTML_TAGS})(?:\s[^>]*)?/?>", re.IGNORECASE)


def _strip_markdown(text: str) -> str:
    text = re.sub(r"!\[[^\]]*]\([^)]*\)", "", text)  # Bilder/Badges entfernen
    text = re.sub(r"\[([^\]]*)]\([^)]*\)", r"\1", text)  # Links -> Linktext
    text = re.sub(r"<(https?://[^<>\s]+)>", r"\1", text)  # Autolinks -> URL
    text = HTML_TAG_RE.sub("", text)  # rohes HTML entfernen, Platzhalter wie <namespace> bleiben
    text = re.sub(r"`([^`]*)`", r"\1", text)  # Inline-Code
    text = re.sub(r"\*\*([^*]+)\*\*", r"\1", text)  # Fett
    text = re.sub(r"__([^_]+)__", r"\1", text)
    text = re.sub(r"\*([^*]+)\*", r"\1", text)  # Kursiv
    text = re.sub(r"\s+", " ", text).strip()
    return text


def _truncate(text: str, max_length: int) -> str:
    if len(text) <= max_length:
        return text
    truncated = text[:max_length].rsplit(" ", 1)[0]
    return truncated.rstrip(".,;:- ") + "…"


def _is_skippable_line(stripped: str) -> bool:
    # Badge/Bild-Zeilen, Tabellenzeilen und horizontale Linien enthalten
    # keinen Fließtext und sollen keinen Absatz beginnen/fortsetzen.
    if TABLE_OR_RULE_RE.match(stripped):
        return True
    if stripped.startswith("|") and stripped.endswith("|"):
        return True
    only_images = re.fullmatch(r"(\[!\[[^\]]*]\([^)]*\)]\([^)]*\)|!\[[^\]]*]\([^)]*\)|\s)+", stripped)
    if only_images:
        return True
    # Reine HTML-Zeilen (z. B. zentriertes Logo) bleiben nach dem Entfernen
    # des Markups leer und würden sonst einen leeren Absatz beginnen.
    return not _strip_markdown(stripped)


def _first_paragraph(lines):
    in_code_block = False
    current = []
    # Endet der Absatz mit ":", folgt meist eine Aufzählung, die zur
    # Beschreibung gehört und mit übernommen wird.
    in_list = False
    list_items = []
    headings_seen = 0

    for line in lines:
        stripped = line.strip()

        if stripped.startswith("```"):
            in_code_block = not in_code_block
            continue
        if in_code_block:
            continue
        if HEADING_RE.match(stripped):
            headings_seen += 1
            if current or headings_seen > 1:
                break
            continue  # Kein Text vor der ersten Unterüberschrift: dort weitersuchen
        if not stripped:
            if in_list:
                continue  # Leerzeilen zwischen Listenpunkten erlauben
            if current:
                if current[-1].endswith(":"):
                    in_list = True
                    continue
                break  # Ende des ersten Absatzes
            continue  # führende Leerzeilen überspringen
        if _is_skippable_line(stripped):
            if current:
                break
            continue

        stripped = re.sub(r"^>\s?", "", stripped)  # Blockquote-Marker

        if current and not in_list and current[-1].endswith(":") and LIST_MARKER_RE.match(stripped):
            in_list = True
        if in_list:
            if LIST_MARKER_RE.match(stripped):
                list_items.append(LIST_MARKER_RE.sub("", stripped))
            elif list_items and line[:1].isspace():
                list_items[-1] += " " + stripped  # eingerückte Fortsetzungszeile
            else:
                break  # Liste zu Ende
            continue

        stripped = LIST_MARKER_RE.sub("", stripped)  # Listen-Marker
        current.append(stripped)

    if not current:
        return None

    if list_items:
        items = [_strip_markdown(item).rstrip(".,;") for item in list_items]
        current.append("; ".join(item for item in items if item) + ".")
    elif current[-1].endswith(":"):
        current[-1] = current[-1].rstrip(":") + "."

    text = _strip_markdown(" ".join(current))
    text = _truncate(text, MAX_DESCRIPTION_LENGTH)
    return text or None


def extract_title_and_paragraph(content: str):
    lines = content.splitlines()

    title = None
    title_idx = None

    for idx, line in enumerate(lines):
        stripped = line.strip()
        if stripped.startswith("#"):
            candidate = _strip_markdown(stripped.lstrip("#").strip())
            if candidate:
                title = _truncate(candidate, MAX_TITLE_LENGTH)
                title_idx = idx
                break

    if title is None or title_idx is None:
        return None, None

    description = _first_paragraph(lines[title_idx + 1:])

    return title, description


def is_excluded(path: str) -> bool:
    parts = path.lower().split("/")
    basename = parts[-1].removesuffix(".md")
    return basename in EXCLUDED_FILENAMES or any(part in EXCLUDED_DIRS for part in parts[:-1])


def _matches_keyword(basename: str, keywords: set) -> bool:
    # Ganze Namensteile vergleichen, damit z. B. "oneapi" nicht als API-Doku gilt
    words = set(re.split(r"[-_.\s]+", basename))
    return basename in keywords or bool(words & keywords)


def classify(path: str) -> str:
    parts = path.split("/")
    basename = parts[-1].lower().removesuffix(".md")
    in_subdir = len(parts) > 1

    if basename == "readme":
        return "module" if in_subdir else "readme"
    if parts[0].lower() in {"docs", "doc", "documentation"}:
        return "docs"
    if _matches_keyword(basename, API_KEYWORDS):
        return "api"
    if _matches_keyword(basename, GUIDE_KEYWORDS):
        return "guide"
    return "text"


def previous_repo_count():
    try:
        with open(OUTPUT_FILE, encoding="utf-8") as f:
            data = json.load(f)
    except (OSError, json.JSONDecodeError):
        return None
    return len(data) if isinstance(data, list) else None


def check_result(result):
    total, failed = fetch_stats["total"], fetch_stats["failed"]
    log(f"Abrufe (Trees und Dateien): {total}, davon fehlgeschlagen: {failed}")
    if total and failed / total > MAX_FETCH_FAILURE_RATIO:
        fail(f"{failed} von {total} Abrufen fehlgeschlagen (> {MAX_FETCH_FAILURE_RATIO:.0%}), "
             f"{OUTPUT_FILE} bleibt unverändert")

    previous = previous_repo_count()
    if previous and len(result) < previous * MIN_REPO_RATIO:
        if os.getenv("ALLOW_SHRINK") == "1":
            log(f"⚠️  Repo-Zahl sinkt von {previous} auf {len(result)}, ALLOW_SHRINK=1 gesetzt")
        else:
            fail(f"Repo-Zahl sinkt von {previous} auf {len(result)}, {OUTPUT_FILE} bleibt unverändert "
                 "(gewollt? Mit ALLOW_SHRINK=1 erneut ausführen)")


def main():

    repos, complete = get_repos(GITHUB_USER)

    log(f"Gefundene Repos: {len(repos)}")

    if not complete:
        fail(f"Repo-Liste unvollständig ({len(repos)} geladen), {OUTPUT_FILE} bleibt unverändert")

    result = []

    for repo in repos:
        if not isinstance(repo, dict):
            log(f"❌ Unerwarteter Repo‑Eintrag (kein Objekt): {repo}")
            continue

        repo_name = repo.get("name")
        if not repo_name:
            log("❌ Repo ohne Namen übersprungen")
            continue

        if repo.get("fork"):
            log(f"⏭️  Repo übersprungen (Fork): {repo_name}")
            continue

        if repo.get("archived"):
            log(f"⏭️  Repo übersprungen (archiviert): {repo_name}")
            continue

        log(f"🔍 Analysiere Repo: {repo_name}")

        branch = repo.get("default_branch", "main")
        tree = get_repo_tree(GITHUB_USER, repo_name, branch)

        readme_entries = []
        for item in tree:
            if item.get("type") == "blob" and item.get("path", "").lower().endswith(".md"):
                path = item["path"]
                if is_excluded(path):
                    log(f"⏭️  Übersprungen (Meta- oder Testdatei): {path}")
                    continue

                log(f"📄 Datei gefunden: {path}")

                content = get_file_content(GITHUB_USER, repo_name, path)
                title, description = extract_title_and_paragraph(content)

                if title:
                    log(f"   ➜ Titel: {title}")
                else:
                    log("   ➜ Kein Titel gefunden")

                if description:
                    log(f"   ➜ Beschreibung: {description[:80]}...")
                else:
                    log("   ➜ Keine Beschreibung (Paragraph) gefunden")

                readme_entries.append({
                    "path": path,
                    "title": title or path.split("/")[-1].removesuffix(".md"),
                    "description": description or "",
                    "type": classify(path)
                })

        readme_entries.sort(key=lambda entry: entry["path"].lower())

        result.append({
            "name": repo_name,
            "description": repo.get("description"),
            "url": repo.get("html_url"),
            "pushed_at": repo.get("pushed_at"),
            "default_branch": branch,
            "readmes": readme_entries
        })

    result.sort(key=lambda repo: repo["name"].lower())

    check_result(result)

    with open(OUTPUT_FILE, "w", encoding="utf-8") as f:
        json.dump(result, f, indent=2, ensure_ascii=False)

    log(f"🎉 Fertig! Datei {OUTPUT_FILE} wurde erstellt.")


if __name__ == "__main__":
    main()
