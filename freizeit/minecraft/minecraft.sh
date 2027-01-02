#!/bin/bash
# Installiert bzw. aktualisiert Minecraft Launcher und Modrinth App in ~/Applications
# und legt Desktop-Einträge samt Icons an.
#
# Eigenständig: keine weiteren Dateien nötig. Die neueste Version wird bei jedem Lauf
# online ermittelt. Ist sie schon installiert, wird nichts heruntergeladen.
#
#   curl -fsSL ./freizeit/minecraft/minecraft.sh -o minecraft.sh
#   bash minecraft.sh
set -e

APPS_DIR="$HOME/Applications"
ICON_DIR="$HOME/.local/share/icons"
DESKTOP_DIR="$HOME/.local/share/applications"

MINECRAFT_URL="https://launcher.mojang.com/download/Minecraft.tar.gz"
MINECRAFT_ICON_URL="https://raw.githubusercontent.com/flathub/com.mojang.Minecraft/HEAD/com.mojang.Minecraft.png"
MODRINTH_UPDATES_URL="https://launcher-files.modrinth.com/updates.json"
MODRINTH_ICON_URL="https://raw.githubusercontent.com/modrinth/code/main/apps/app/icons/128x128.png"

# --- Hilfsfunktionen ---

is_apt_installed() {
  dpkg -s "$1" &>/dev/null
}

# libfuse2t64 ab Debian 13 / Ubuntu 24.04, sonst libfuse2 (z. B. Debian 12 / ChromeOS Crostini)
fuse2_pkg() {
  if apt-cache show libfuse2t64 &>/dev/null; then
    echo libfuse2t64
  else
    echo libfuse2
  fi
}

# Liefert 0, wenn die Datei fehlt oder leer ist (also installiert werden muss)
need_file() {
  local path="$1" name="$2"
  if [ -s "$path" ]; then
    echo "  $name ist bereits vorhanden -> übersprungen"
    return 1
  fi
  rm -f "$path"
  echo "  $name ist nicht vorhanden -> wird installiert"
  return 0
}

# Löscht ältere Versionen neben $1, deren Name auf das Glob-Muster $2 passt.
# Nur nach erfolgreichem Download aufrufen, damit bei einem Fehler die alte Version bleibt.
remove_old_versions() {
  local keep="$1" glob="$2" dir old
  dir="$(dirname "$keep")"
  for old in "$dir"/$glob; do
    [ -e "$old" ] || continue
    [ "$old" = "$keep" ] && continue
    echo "  Alte Version wird gelöscht: $old"
    rm -rf -- "$old"
  done
}

# write_desktop_file <datei> <name> <exec> <icon>
write_desktop_file() {
  local file="$1" name="$2" exec="$3" icon="$4"
  if [ -f "$file" ] && grep -qF "Exec=$exec" "$file"; then
    echo "  $name Desktop-Eintrag ist bereits aktuell -> übersprungen"
    return
  fi
  echo "  $name Desktop-Eintrag wird erstellt/aktualisiert"
  cat > "$file" <<EOF
[Desktop Entry]
Name=$name
Exec=$exec
Icon=$icon
Type=Application
Categories=Game;
Terminal=false
EOF
  chmod +x "$file"
  gio set "$file" metadata::trusted true 2>/dev/null || true
}

# Mojang liefert nur eine unversionierte URL. Als Version dient das Last-Modified-Datum (JJJJ-MM-TT).
latest_minecraft_version() {
  local lm
  lm=$(curl -fsSIL "$MINECRAFT_URL" | tr -d '\r' | grep -i '^last-modified:' | tail -n1 | cut -d' ' -f2-) || return 1
  [ -n "$lm" ] || return 1
  date -u -d "$lm" +%F
}

# Neueste Modrinth-Version aus updates.json (erstes "version"-Feld auf oberster Ebene)
latest_modrinth_version() {
  curl -fsSL "$MODRINTH_UPDATES_URL" | grep -o '"version":"[^"]*"' | head -n1 | cut -d'"' -f4
}

# --- Architektur ---

case "$(uname -m)" in
  x86_64)        ARCH=amd64 ;;
  aarch64|arm64) ARCH=aarch64 ;;
  *) echo "Nicht unterstützte Architektur: $(uname -m)"; exit 1 ;;
esac

# --- apt-Pakete ---

APT_PACKAGES=(curl wget "$(fuse2_pkg)")
MISSING_PKGS=()
for pkg in "${APT_PACKAGES[@]}"; do
  is_apt_installed "$pkg" || MISSING_PKGS+=("$pkg")
done
if [ ${#MISSING_PKGS[@]} -gt 0 ]; then
  echo "  apt-Pakete werden installiert: ${MISSING_PKGS[*]}"
  sudo apt-get update
  sudo apt-get install -y "${MISSING_PKGS[@]}"
else
  echo "  Alle apt-Pakete sind bereits installiert -> übersprungen"
fi

mkdir -p "$APPS_DIR" "$ICON_DIR" "$DESKTOP_DIR"

# --- Minecraft Launcher (nur x86_64) ---

if [ "$ARCH" != amd64 ]; then
  echo "  Minecraft Launcher gibt es nur für x86_64 -> übersprungen"
elif ! MINECRAFT_VERSION=$(latest_minecraft_version); then
  echo "  Minecraft Launcher: neueste Version nicht ermittelbar -> übersprungen"
else
  echo "  Minecraft Launcher: neueste Version $MINECRAFT_VERSION"
  MINECRAFT_DIR="$APPS_DIR/minecraft-launcher-${MINECRAFT_VERSION}"
  MINECRAFT_BIN="$MINECRAFT_DIR/minecraft-launcher"
  if need_file "$MINECRAFT_BIN" "Minecraft Launcher $MINECRAFT_VERSION"; then
    TMP_TAR="$(mktemp --suffix=.tar.gz)"
    # Erst nach .part entpacken: Ein Abbruch gilt sonst beim nächsten Lauf als installiert
    PART_DIR="$MINECRAFT_DIR.part"
    rm -rf "$PART_DIR"
    mkdir -p "$PART_DIR"
    if wget -q --show-progress "$MINECRAFT_URL" -O "$TMP_TAR" \
       && tar -xzf "$TMP_TAR" -C "$PART_DIR" --strip-components=1 \
       && chmod +x "$PART_DIR/minecraft-launcher"; then
      rm -rf "$MINECRAFT_DIR"
      mv "$PART_DIR" "$MINECRAFT_DIR"
      remove_old_versions "$MINECRAFT_DIR" "minecraft-launcher-*"
    else
      rm -rf "$PART_DIR"
      echo "  Minecraft Launcher Download fehlgeschlagen"
    fi
    rm -f "$TMP_TAR"
  fi

  if [ -x "$MINECRAFT_BIN" ]; then
    write_desktop_file "$DESKTOP_DIR/minecraft-launcher.desktop" "Minecraft Launcher" "$MINECRAFT_BIN" minecraft
    if need_file "$ICON_DIR/minecraft.png" "Minecraft Icon"; then
      wget -q --show-progress "$MINECRAFT_ICON_URL" -O "$ICON_DIR/minecraft.png.part" \
        && mv "$ICON_DIR/minecraft.png.part" "$ICON_DIR/minecraft.png" \
        || rm -f "$ICON_DIR/minecraft.png.part"
    fi
  fi
fi

# --- Modrinth App ---

if ! MODRINTH_VERSION=$(latest_modrinth_version) || [ -z "$MODRINTH_VERSION" ]; then
  echo "  Modrinth App: neueste Version nicht ermittelbar -> übersprungen"
else
  echo "  Modrinth App: neueste Version $MODRINTH_VERSION"
  MODRINTH_APPIMAGE="$APPS_DIR/Modrinth-App-${MODRINTH_VERSION}-${ARCH}.AppImage"
  MODRINTH_URL="https://launcher-files.modrinth.com/versions/${MODRINTH_VERSION}/linux/Modrinth%20App_${MODRINTH_VERSION}_${ARCH}.AppImage"
  if need_file "$MODRINTH_APPIMAGE" "Modrinth App $MODRINTH_VERSION"; then
    if wget -q --show-progress "$MODRINTH_URL" -O "$MODRINTH_APPIMAGE.part" && [ -s "$MODRINTH_APPIMAGE.part" ]; then
      chmod +x "$MODRINTH_APPIMAGE.part"
      mv "$MODRINTH_APPIMAGE.part" "$MODRINTH_APPIMAGE"
      remove_old_versions "$MODRINTH_APPIMAGE" "Modrinth-App-*-${ARCH}.AppImage"
    else
      rm -f "$MODRINTH_APPIMAGE.part"
      echo "  Modrinth App Download fehlgeschlagen"
    fi
  fi

  if [ -x "$MODRINTH_APPIMAGE" ]; then
    write_desktop_file "$DESKTOP_DIR/modrinth.desktop" "Modrinth App" "$MODRINTH_APPIMAGE" modrinth
    if need_file "$ICON_DIR/modrinth.png" "Modrinth Icon"; then
      wget -q --show-progress "$MODRINTH_ICON_URL" -O "$ICON_DIR/modrinth.png.part" \
        && mv "$ICON_DIR/modrinth.png.part" "$ICON_DIR/modrinth.png" \
        || rm -f "$ICON_DIR/modrinth.png.part"
    fi
  fi
fi

update-desktop-database "$DESKTOP_DIR" 2>/dev/null || true
echo "  Fertig."
