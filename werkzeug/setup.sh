#!/bin/sh
# Einmal pro Sitzung: Werkzeuge für das Umschreiben bereitstellen.
set -e
pip install --quiet --break-system-packages opencv-python-headless numpy librosa playwright pymupdf >/dev/null 2>&1 || true
python3 -c "import cv2, numpy, librosa, fitz" || { echo "Python-Pakete fehlen"; exit 1; }
python3 -m playwright install chromium >/dev/null 2>&1 || true
mkdir -p /tmp/gbtools
[ -f /tmp/gbtools/node_modules/@tensorflow/tfjs/dist/tf.min.js ] || npm install --silent --prefix /tmp/gbtools @tensorflow/tfjs@3.21.0 >/dev/null 2>&1
ls /tmp/gbtools/node_modules/@tensorflow/tfjs/dist/tf.min.js >/dev/null && echo "Werkzeuge bereit"
