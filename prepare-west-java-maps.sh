#!/usr/bin/env bash
set -euo pipefail
echo "GPX Explorer - West Java map pack builder"
echo "Requires pmtiles CLI: https://github.com/protomaps/go-pmtiles/releases"
read -r -p "Enter Protomaps daily build date (YYYYMMDD): " BUILD
if [[ ! "$BUILD" =~ ^[0-9]{8}$ ]]; then echo "Invalid date."; exit 1; fi
pmtiles extract "https://build.protomaps.com/${BUILD}.pmtiles" west-java-basemap.pmtiles --bbox=105.0,-8.8,109.0,-5.8 --maxzoom=14
pmtiles extract --bbox=105.0,-8.8,109.0,-5.8 https://download.mapterhorn.com/planet.pmtiles west-java-terrain.pmtiles
echo "Done. Import both PMTiles files into GPX Explorer."
