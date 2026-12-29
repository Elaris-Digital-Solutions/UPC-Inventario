#!/usr/bin/env bash
# Extrae el paquete en una carpeta vacia, lo arranca y comprueba lo que se rompe
# al empaquetar: que falte un archivo, un estatico o el binario de `sharp`.
#
# Arranca actual/server.js y no app.js: app.js depende de que LiteSpeed le ponga
# el socket, y aqui no hay LiteSpeed.
set -euo pipefail
cd "$(dirname "$0")/../.."

destino=$(mktemp -d)
tar -C "$destino" -xzf paquete/upc-inventario.tar.gz
PORT=3177 HOSTNAME=127.0.0.1 NODE_ENV=production \
  node "$destino/actual/server.js" > "$destino/log" 2>&1 &
servidor=$!
trap 'kill $servidor 2>/dev/null || true; rm -rf "$destino"' EXIT

base=http://127.0.0.1:3177
curl -s -o /dev/null --retry 30 --retry-connrefused --retry-delay 1 "$base/login" || true

fallos=0
espera() { # ruta, "codigo tipo" esperado
  local real
  real=$(curl -s -o /dev/null -m 20 -H 'Accept: image/webp,*/*' -w '%{http_code} %{content_type}' "$base$1" || true)
  case "$real" in
    "$2"*) echo "bien  $1 -> $real" ;;
    *) echo "FALLO $1 -> $real (se esperaba $2)"; fallos=1 ;;
  esac
}

css=$(curl -s "$base/login" | grep -oE '/_next/static/[^"]+\.css' | head -1 || true)
espera /login '200 text/html'
espera "${css:-/sin-css}" '200 text/css'
espera /logo-cc.png '200 image/png'
espera '/_next/image?url=%2Flogo-cc.png&w=256&q=75' '200 image/webp'
# Controles negativos: sin sesion no se entra, y la cuenta demo esta cerrada.
espera /catalogo '307'
espera '/_next/image?url=https%3A%2F%2Fres.cloudinary.com%2Fdemo%2Fimage%2Fupload%2Fsample.jpg&w=640&q=75' '400'

[ "$fallos" = 0 ] || { cat "$destino/log"; exit 1; }
