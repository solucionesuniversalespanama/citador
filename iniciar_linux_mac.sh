#!/usr/bin/env bash
cd "$(dirname "$0")"
echo "Iniciando el Citador en http://localhost:8000"
echo "Para detener el servidor, presiona Ctrl+C."
python3 -m http.server 8000
