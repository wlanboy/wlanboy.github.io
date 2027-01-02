#!/bin/bash
# Umgezogen nach freizeit/minecraft/. Lädt das Skript von dort und führt es aus.
set -e
script=$(curl -fsSL ./freizeit/minecraft/minecraft.sh)
exec bash -c "$script" minecraft.sh "$@"
