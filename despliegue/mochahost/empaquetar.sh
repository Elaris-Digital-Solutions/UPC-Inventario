#!/usr/bin/env bash
# Construye el paquete que se sube a cPanel: paquete/upc-inventario.tar.gz
#
# SOLO EN LINUX: `sharp`, que optimiza las fotos, trae un binario por sistema
# operativo, y el que se construye en Windows no arranca en el servidor.
#
# .tar.gz y no .zip: el paquete lleva dos enlaces simbolicos que un zip pierde.
set -euo pipefail
cd "$(dirname "$0")/../.."

[ "$(uname -s)" = Linux ] || { echo 'Hay que construirlo en Linux.' >&2; exit 1; }

# Estas cuatro se INCRUSTAN al construir. Una vacia no rompe el build: rompe el
# login en produccion, sin ningun error aqui.
for v in NEXT_PUBLIC_SUPABASE_URL NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY \
  NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME NEXT_PUBLIC_TURNSTILE_SITE_KEY; do
  [ -n "${!v:-}" ] || { echo "Falta la variable $v" >&2; exit 1; }
done

rm -rf .next paquete
EMPAQUETAR=1 npm run build

mkdir -p paquete
cp -r .next/standalone paquete/actual
cp -r public paquete/actual/
cp -r .next/static paquete/actual/.next/
cp despliegue/mochahost/app.js paquete/

# Next copia los .env que encuentre a la salida standalone, y alguno lleva el
# secreto de Cloudinary. En el servidor van en el panel, nunca en el paquete.
find paquete/actual -maxdepth 1 -name '.env*' -delete

tar -C paquete -czf paquete/upc-inventario.tar.gz app.js actual
ls -lh paquete/upc-inventario.tar.gz
