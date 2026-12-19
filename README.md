# Norsk

Norsk compara ofertas de empleo y alquileres en Noruega dentro de un mismo mapa. La interfaz usa Vue 3, TypeScript, Vite, Leaflet y datos JSON locales pre-modelados.

## Desarrollo

```bash
npm install
npm run dev
```

## Verificación

```bash
npm run build
```

## Producción

La app es completamente estática: no usa backend, base de datos ni servidor propio. GitHub Actions compila `dist/` y publica producción en GitHub Pages en cada push a `main`:

- Producción: <https://christiankarldelhey.github.io/norsk/>
- Workflow: `.github/workflows/deploy.yml`

La key frontend del mapa se configura como GitHub Actions secret `VITE_CARTO_API_KEY`. `GEMINI_API_KEY` solo se usa localmente para actualizar/traducir datos y no debe subirse como secreto del frontend.

## Datos

Los datos reales importados están en:

- `src/data/job-postings.json`: empleos de EURES y FINN.no en su idioma original.
- `src/data/rental-listings.json`: alquileres de FINN.no en su idioma original.
- `src/data/listing-translations.json`: presentación en español, categorías de empleo y hash del texto original.

La interfaz muestra español por defecto cuando existe traducción y permite volver al texto original desde el detalle.

## Actualización de datos

```bash
# Importa el filtro principal de EURES y el filtro de alquileres de FINN.no
npm run scrape:norsk

# Importa/actualiza el filtro de empleos de FINN.no y quita empleos FINN que ya no están vigentes
npm run import:finn-jobs

# Quita empleos/alquileres cuya fecha límite ya pasó y poda traducciones de ids eliminados
npm run clean:expired-listings

# Traduce solo textos nuevos o modificados; requiere GEMINI_API_KEY en el entorno o en .env
# Ejemplo de .env: GEMINI_API_KEY=tu_clave
npm run translate:listings

# Valida ids, campos obligatorios, hashes y cobertura de traducciones/categorías
npm run validate:listings

# O ejecuta la actualización completa en el orden correcto:
# EURES + alquileres FINN → empleos FINN → expirados → traducción → validación
# → commit y push de los JSON de datos
npm run update:listings
```

`npm run update:listings` es el comando manual recomendado. Se detiene si una etapa falla para no dejar datos inconsistentes. Si la validación termina correctamente, commitea y pushea únicamente estos archivos de datos: `src/data/job-postings.json`, `src/data/rental-listings.json` y `src/data/listing-translations.json`. Nunca incluye otros archivos staged o modificados; si hay cambios staged ajenos a esos JSON, se detiene con un aviso. Para actualizar sin commitear usa `npm run update:listings -- --no-commit`; para commitear sin pushear usa `npm run update:listings -- --no-push`.

Durante la actualización, las ofertas de EURES que solo apuntan a FINN.no se re-enriquecen con el detalle fresco de FINN y conservan `euresId` como vínculo de procedencia; así el sincronizador de FINN no las borra por error cuando no aparecen en el filtro independiente de empleos. Los alquileres se reescriben desde el filtro vigente de FINN, por lo que los anuncios que desaparecen o devuelven 404 quedan fuera.

Los scripts guardan caché e informes en `.cache/norsk-scraper`, que no se commitea. La traducción reutiliza entradas existentes cuando el hash del texto original no cambió y escribe `src/data/listing-translations.json` parcialmente cada 5 lotes, además de la escritura final. También retraduce entradas incompletas: empleos sin categoría/ocupación traducida, descripciones largas que quedaron sin traducir o descripciones que conservan secciones en noruego/inglés.

La API gratuita de Gemini tiene límites estrictos por proyecto (en Flash-Lite, aproximadamente 15 requests/minuto, 250k tokens de entrada/minuto y 500 requests/día por modelo). Por eso el script usa lotes grandes, ritmo de requests controlado y reanudación por caché. Una traducción completa desde cero puede demorar bastante, pero las actualizaciones incrementales solo retraducen textos nuevos o modificados. El modelo por defecto es `gemini-3.5-flash-lite` y puede cambiarse con `GEMINI_MODEL`; si se agota la cuota diaria de un modelo, se puede reanudar desde caché con otro compatible, por ejemplo `GEMINI_MODEL=gemini-3.1-flash-lite npm run translate:listings`.

El vocabulario del dominio está documentado en `CONTEXT.md`. El estado actual y el handoff del proyecto están en `PROJECT_STATUS.md`.
