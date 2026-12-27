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

La app se publica como frontend estático en GitHub Pages, sin servidor propio. La única dependencia runtime externa es Supabase, con tablas mínimas para sincronizar favoritos y Listing Application Statuses. GitHub Actions compila `dist/` y publica producción en cada push a `main`:

- Producción: <https://christiankarldelhey.github.io/norsk/>
- Workflow: `.github/workflows/deploy.yml`

La key frontend del mapa se configura como GitHub Actions secret `VITE_CARTO_API_KEY`. Para favoritos y estados de aplicación se usan `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY`; la publishable key queda expuesta en el frontend por diseño y las políticas de `supabase/favorites.sql` y `supabase/listing_application_statuses.sql` la limitan a operar sobre esas tablas compartidas. `GEMINI_API_KEY` solo se usa para actualizar/traducir datos y no debe subirse como secreto del frontend.

Las tablas compartidas se crean ejecutando `supabase/favorites.sql` y `supabase/listing_application_statuses.sql` en el SQL Editor de Supabase. Los estados usan las claves `applied`, `in_progress` y `rejected`; la ausencia de fila representa el estado inicial sin seguimiento. Para desarrollo local, copiar `.env.example` a `.env` y completar las dos variables de Supabase.

## URLs compartibles

La exploración activa se sincroniza en query params para poder compartirla. Se usa query string en lugar de rutas SPA porque GitHub Pages no reescribe rutas como `/empleo/id` hacia `index.html`.

Parámetros soportados:

| Parámetro | Estado |
| --- | --- |
| `q` | texto de Listing Search |
| `view` | vista activa: `employment` o `rental` |
| `categories` | categorías visibles; omitido significa ambas, `none` significa ninguna |
| `favorites` | `1` activa “Solo favoritos” |
| `application` | filtra Listing Application Status: `active` para aplicados/en progreso o `rejected` para rechazados; omitido muestra todos |
| `published` | edad máxima de publicación en días calendario (`0` hoy, `2` últimos 3 días, `6` últimos 7 días) |
| `zones` | IDs de Listing Zone separados por coma |
| `sources` | fuentes separadas por coma (`eures`, `finn`, `marcos_perren`) |
| `jobs` | Job Categories separadas por coma |
| `rent` | Estimated Monthly Rent máximo en NOK |
| `listing` | ID del Listing abierto en detalle |

Ejemplo:

```text
https://christiankarldelhey.github.io/norsk/?q=cocinero&view=employment&jobs=cocina_cafeteria&zones=oslo_area&listing=finn-483078851
```

La URL no incluye zoom ni viewport del mapa para evitar que cambie constantemente al navegar el mapa. Abrir un detalle crea una entrada de historial, por lo que atrás/adelante del navegador permite cerrarlo y reabrirlo; los cambios de búsqueda y filtros reemplazan la entrada actual para no generar ruido de historial.

## Datos

Los datos reales importados están en:

- `src/data/job-postings.json`: empleos de EURES y FINN.no en su idioma original, más los Employer Leads de la fuente Marcos Perren (contactos de prospección, no ofertas publicadas; ocultos salvo que se active explícitamente esa fuente en el filtro).
- `src/data/rental-listings.json`: alquileres de FINN.no en su idioma original.
- `src/data/listing-translations.json`: presentación en español, categorías de empleo y hash del texto original.
- `src/data/favorite-listings-archive.json`: snapshots de Favorite Listings preservados aunque el anuncio original desaparezca.

La interfaz muestra español por defecto cuando existe traducción y permite volver al texto original desde el detalle.

## Actualización de datos

```bash
# Importa el filtro principal de EURES y el filtro de alquileres de FINN.no
npm run scrape:norsk

# Importa/actualiza el filtro de empleos de FINN.no y quita empleos FINN que ya no están vigentes
npm run import:finn-jobs

# Sincroniza IDs favoritos de Supabase y preserva snapshots antes de actualizar fuentes
npm run archive:favorite-listings

# Quita empleos/alquileres cuya fecha límite ya pasó y poda traducciones de ids eliminados
npm run clean:expired-listings

# Traduce solo textos nuevos o modificados; requiere GEMINI_API_KEY en el entorno o en .env
# Ejemplo de .env: GEMINI_API_KEY=tu_clave
npm run translate:listings

# Valida ids, campos obligatorios, hashes y cobertura de traducciones/categorías
npm run validate:listings

# O ejecuta la actualización completa en el orden correcto:
# archivo de favoritos → EURES + alquileres FINN → empleos FINN → expirados → traducción → validación
# → commit y push de los JSON de datos
npm run update:listings
```

`npm run update:listings` es el comando manual recomendado. Se detiene si una etapa falla para no dejar datos inconsistentes. Si la validación termina correctamente, commitea y pushea únicamente estos archivos de datos: `src/data/job-postings.json`, `src/data/rental-listings.json`, `src/data/listing-translations.json` y `src/data/favorite-listings-archive.json`. Nunca incluye otros archivos staged o modificados; si hay cambios staged ajenos a esos JSON, se detiene con un aviso. Para actualizar sin commitear usa `npm run update:listings -- --no-commit`; para commitear sin pushear usa `npm run update:listings -- --no-push`.

Durante la actualización, las ofertas de EURES que solo apuntan a FINN.no se re-enriquecen con el detalle fresco de FINN y conservan `euresId` como vínculo de procedencia; así el sincronizador de FINN no las borra por error cuando no aparecen en el filtro independiente de empleos. Los alquileres se reescriben desde el filtro vigente de FINN, por lo que los anuncios que desaparecen o devuelven 404 quedan fuera.

Antes de esa reescritura, `archive:favorite-listings` lee los IDs favoritos de Supabase y guarda en `favorite-listings-archive.json` el último snapshot conocido de cada Favorite Listing. La interfaz deduplica esos snapshots contra los Listings activos: si el anuncio desaparece, el favorito se muestra como Archived Favorite Listing/no disponible y el enlace original queda deshabilitado. Las traducciones de esos IDs se conservan durante la limpieza.

Los scripts guardan caché e informes en `.cache/norsk-scraper`, que no se commitea. La traducción reutiliza entradas existentes cuando el hash del texto original no cambió y escribe `src/data/listing-translations.json` parcialmente cada 5 lotes, además de la escritura final. También retraduce entradas incompletas: empleos sin categoría/ocupación traducida, descripciones largas que quedaron sin traducir o descripciones que conservan secciones en noruego/inglés.

La API gratuita de Gemini tiene límites estrictos por proyecto (en Flash-Lite, aproximadamente 15 requests/minuto, 250k tokens de entrada/minuto y 500 requests/día por modelo). Por eso el script usa lotes grandes, ritmo de requests controlado y reanudación por caché. Una traducción completa desde cero puede demorar bastante, pero las actualizaciones incrementales solo retraducen textos nuevos o modificados. El modelo por defecto es `gemini-3.5-flash-lite` y puede cambiarse con `GEMINI_MODEL`; si se agota la cuota diaria de un modelo, se puede reanudar desde caché con otro compatible, por ejemplo `GEMINI_MODEL=gemini-3.1-flash-lite npm run translate:listings`.

El vocabulario del dominio está documentado en `CONTEXT.md`. El estado actual y el handoff del proyecto están en `PROJECT_STATUS.md`.
