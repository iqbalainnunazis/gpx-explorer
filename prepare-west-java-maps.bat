@echo off
setlocal
echo GPX Explorer - West Java map pack builder
echo Requires pmtiles CLI: https://github.com/protomaps/go-pmtiles/releases
echo.
set /p BUILD=Enter Protomaps daily build date (YYYYMMDD):
if "%BUILD%"=="" (
  echo Build date is required.
  exit /b 1
)
echo.
echo Extracting West Java vector basemap (max zoom 14)...
pmtiles extract https://build.protomaps.com/%BUILD%.pmtiles west-java-basemap.pmtiles --bbox=105.0,-8.8,109.0,-5.8 --maxzoom=14
if errorlevel 1 (
  echo Basemap extraction failed. Check date, internet, CLI, and disk space.
  exit /b 1
)
echo.
echo Extracting West Java terrain DEM...
pmtiles extract --bbox=105.0,-8.8,109.0,-5.8 https://download.mapterhorn.com/planet.pmtiles west-java-terrain.pmtiles
if errorlevel 1 (
  echo Terrain extraction failed. Basemap is still available.
  echo Check Mapterhorn coverage/source availability.
  exit /b 1
)
echo.
echo Done. Import these files into GPX Explorer:
echo   west-java-basemap.pmtiles
echo   west-java-terrain.pmtiles
endlocal
