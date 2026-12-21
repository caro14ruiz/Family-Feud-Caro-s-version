#!/bin/bash
cd "$(dirname "$0")"
export PATH="$PATH:/usr/local/bin:/opt/homebrew/bin"
if ! command -v node >/dev/null; then echo "Falta instalar Node.js. Descárgalo en https://nodejs.org y vuelve a abrir este archivo."; read -r; exit 1; fi
node servidor.js
