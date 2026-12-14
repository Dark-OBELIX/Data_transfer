#!/usr/bin/env bash
# Installe arduino-cli + le coeur AVR, compile le sketch et (option) le televerse
# sur l'Arduino Uno.
#   ./install_and_upload.sh            -> installe + compile
#   ./install_and_upload.sh upload     -> installe + compile + televerse
#   ./install_and_upload.sh monitor    -> moniteur serie seul (Ctrl+C pour quitter)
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

find_port() {
  local p="${PORT:-}"
  [ -n "$p" ] || p=$(ls /dev/ttyACM* /dev/ttyUSB* 2>/dev/null | head -1)
  echo "$p"
}

if [ "${1:-}" = "monitor" ]; then
  P=$(find_port); [ -n "$P" ] || { echo "!! Aucun Arduino detecte."; exit 1; }
  echo ">> Moniteur sur $P (Ctrl+C pour quitter)"
  exec arduino-cli monitor -p "$P" -c baudrate=115200
fi

if ! command -v arduino-cli >/dev/null; then
  echo ">> Installation de arduino-cli (depuis GitHub) dans $BIN"
  mkdir -p "$BIN"
  TAG="${ARDUINO_CLI_VERSION:-1.6.0}"
  curl -fSL "https://github.com/arduino/arduino-cli/releases/download/v${TAG}/arduino-cli_${TAG}_Linux_64bit.tar.gz" \
    | tar -xz -C "$BIN" arduino-cli
fi
arduino-cli version

if arduino-cli core list 2>/dev/null | grep -q '^arduino:avr '; then
  echo ">> Coeur arduino:avr deja installe"
else
  echo ">> Installation du coeur arduino:avr"
  if ! getent hosts downloads.arduino.cc >/dev/null; then
    echo "!! downloads.arduino.cc ne se resout pas (DNS). Le coeur AVR vient de la."
    echo "   Si Tailscale est actif : sudo tailscale set --accept-dns=false (puis =true apres)"
    exit 1
  fi
  arduino-cli core update-index
  arduino-cli core install arduino:avr
fi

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
echo ">> Fait. Moniteur serie : $0 monitor"
