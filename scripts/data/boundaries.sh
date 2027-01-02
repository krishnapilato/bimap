#!/usr/bin/env sh
# Rebuilds frontend/public/boundaries from ISTAT's generalised boundaries of Italy.
# Usage: scripts/data/boundaries.sh path/to/Limiti01012026_g
# The folder is ISTAT's archive, unpacked:
# https://www.istat.it/storage/cartografia/confini_amministrativi/generalizzati/2026/Limiti01012026_g.zip
# Provinces and regions are dissolved from the same simplified municipalities, so their
# borders line up exactly. What changed after the archive's day is read from ISTAT's register.
set -eu

source="$1"
out="$(dirname "$0")/../../frontend/public/boundaries"
municipalities="$source/Com01012026_g/Com01012026_g_WGS84.shp"
today="$(mktemp -d)/today.csv"
mkdir -p "$out/municipalities"
node "$(dirname "$0")/municipalities-today.mjs" 2026-01-01 "$today"

npx -y mapshaper@0.6 "$municipalities" \
  -proj wgs84 -simplify 6% keep-shapes \
  -join "$source/ProvCM01012026_g/ProvCM01012026_g_WGS84.shp" keys=COD_UTS,COD_UTS fields=DEN_UTS \
  -join "$source/Reg01012026_g/Reg01012026_g_WGS84.shp" keys=COD_REG,COD_REG fields=DEN_REG \
  -rename-layers municipalities \
  -dissolve COD_UTS copy-fields=DEN_UTS + name=provinces \
  -dissolve COD_REG copy-fields=DEN_REG target=municipalities + name=regions \
  -each 'name=DEN_UTS' target=provinces -filter-fields name target=provinces \
  -each 'name=DEN_REG, code=COD_REG' target=regions -filter-fields name,code target=regions \
  -o "$out/" format=geojson precision=0.00001 extension=geojson target=provinces,regions

# One file of municipalities per region, named by the region's ISTAT code.
npx -y mapshaper@0.6 "$municipalities" \
  -proj wgs84 -simplify 6% keep-shapes \
  -join "$today" keys=PRO_COM_T,OLD string-fields=OLD,CODE fields=CODE,NAME \
  -dissolve CODE copy-fields=NAME,COD_REG \
  -each 'name=NAME, region=COD_REG' -filter-fields name,region \
  -split region \
  -o "$out/municipalities/" format=geojson precision=0.00001 extension=geojson

node "$(dirname "$0")/layer-counts.mjs"
