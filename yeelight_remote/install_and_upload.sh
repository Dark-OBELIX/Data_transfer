#!/usr/bin/env bash
# Installe arduino-cli + le coeur AVR, compile le sketch et (option) le televerse
# sur l'Arduino Uno.
#   ./install_and_upload.sh            -> installe + compile
#   ./install_and_upload.sh upload     -> installe + compile + televerse
#   PORT=/dev/ttyUSB0 ./install_and_upload.sh upload  -> port force
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
BIN="$HERE/.arduino/bin"
FQBN="arduino:avr:uno"
SKETCH_DIR="$HERE"   # le dossier doit porter le nom du .ino : yeelight_remote
export ARDUINO_DIRECTORIES_DATA="$HERE/.arduino/data"
export ARDUINO_DIRECTORIES_DOWNLOADS="$HERE/.arduino/staging"
export ARDUINO_DIRECTORIES_USER="$HERE/.arduino/user"
export PATH="$BIN:$PATH"

if ! command -v arduino-cli >/dev/null; then
  echo ">> Installation de arduino-cli dans $BIN"
  mkdir -p "$BIN"
  curl -fsSL https://raw.githubusercontent.com/arduino/arduino-cli/master/install.sh \
    | BINDIR="$BIN" sh
fi
arduino-cli version

echo ">> Installation du coeur arduino:avr"
arduino-cli core update-index
arduino-cli core install arduino:avr

echo ">> Compilation"
arduino-cli compile --fqbn "$FQBN" "$SKETCH_DIR"

[ "${1:-}" = "upload" ] || { echo ">> OK. Branche l'Uno puis : $0 upload"; exit 0; }

PORT="${PORT:-$(arduino-cli board list | awk '/arduino:avr:uno/{print $1; exit}')}"
PORT="${PORT:-$(ls /dev/ttyACM* /dev/ttyUSB* 2>/dev/null | head -1)}"
[ -n "$PORT" ] || { echo "!! Aucun Arduino detecte."; exit 1; }
if [ ! -w "$PORT" ]; then
  echo "!! Pas les droits sur $PORT. Lance : sudo usermod -aG dialout $USER"
  echo "   puis deconnecte/reconnecte ta session (ou : sudo chmod a+rw $PORT)."
  exit 1
fi

echo ">> Televersement sur $PORT"
arduino-cli upload -p "$PORT" --fqbn "$FQBN" "$SKETCH_DIR"
echo ">> Fait. Moniteur serie : arduino-cli monitor -p $PORT -c baudrate=115200"
echo "   (Ctrl+C pour quitter)"
