# Estado del proyecto Norsk

Última actualización de este documento: 27 de diciembre de 2026.

Este documento es una guía de handoff para retomar el proyecto con contexto. Para el vocabulario del dominio ver `CONTEXT.md`; para comandos y operación diaria ver `README.md`.

## Dónde vive el proyecto

- Repositorio canónico: <https://github.com/christiankarldelhey/norsk>
- Producción: <https://christiankarldelhey.github.io/norsk/>
- Branch principal: `main`
- El proyecto viejo `youtubeproject` queda como legacy. No seguir trabajando ni pushear allí.
- Las historias git de `youtubeproject` y `norsk` no comparten base. No intentar reconciliarlas con force-push ni cambiar el remote del repo viejo.

## Estado operativo actual

Al 27 de diciembre de 2026:

- Antes de incorporar Listing Application Statuses, la copia local estaba limpia en `2767e4c` — `Add Marcos Perren employer leads as opt-in prospecting source`.
- Durante la integración de este cambio se incorporaron actualizaciones remotas de datos hasta `918021f` — `Update listing data`.
- La aplicación se publica como frontend estático sin servidor propio; favoritos y Listing Application Statuses usan tablas externas mínimas de Supabase.
- GitHub Actions compila `dist/` y publica en GitHub Pages en cada push a `main`.
- `VITE_CARTO_API_KEY` está configurado como secret de GitHub Actions para el mapa.
- `GEMINI_API_KEY` se usa en el workflow de actualización y puede existir localmente para traducir/categorizar datos. No debe exponerse en frontend ni subirse al repositorio.
- Supabase requiere las variables `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY`; las tablas compartidas se definen en `supabase/favorites.sql` y `supabase/listing_application_statuses.sql`.

## Qué hace hoy la aplicación

Norsk compara oportunidades de empleo y alquileres en Noruega dentro de una misma vista geográfica.

Funcionalidades principales ya implementadas:

- Mapa de Noruega con empleos y alquileres en la misma vista.
- Markers diferenciados por Listing Category:
  - empleo: azul
  - alquiler: verde
- Clusters coloreados según la proporción de empleos y alquileres que contienen.
- Sidebar desktop y menú mobile para explorar Listings.
- Toggles para mostrar u ocultar empleos/alquileres en el mapa.
- Detalle de cada Listing con texto en español cuando existe traducción y posibilidad de volver al texto original.
- Filtros:
  - empleos por Job Category
  - alquileres por Estimated Monthly Rent máximo
- Favorite Listings sincronizados por ID en Supabase, con corazón en tarjetas y filtro "Solo favoritos".
- Listing Application Statuses sincronizados en Supabase con cuatro estados de seguimiento: sin estado, aplicado, en progreso y rechazado. Se editan desde el detalle, se muestran como badge en tarjetas y cabecera del detalle, priorizan en progreso/aplicado al inicio de listas y resultados, tienen filtro compartido (todos/activos/rechazados) y se reflejan como aureola blanca, amarilla, verde o gris en los markers del mapa; los rechazados además se atenúan/grisean.
- Archived Favorite Listings conservados como snapshots cuando la fuente original desaparece; se muestran como no disponibles y sin acción externa activa.
- URLs compartibles que representan búsqueda, filtros, categorías activas y Listing abierto en detalle mediante query params compatibles con GitHub Pages.
- Listing Search basado en texto sobre título, empleador/ocupación, ubicación, categorías y descripción.
- La búsqueda reemplazó la búsqueda anterior de lugares: ahora busca Listings existentes, no ubicaciones geográficas externas.
- Cuando hay búsqueda activa:
  - se abre el panel de resultados
  - el mapa encuadra los Search Results
  - los resultados respetan los toggles de Listing Category visibles
- Cuando no hay búsqueda activa, el sidebar muestra solo los Listings dentro del viewport actual del mapa.

- Employer Leads de la fuente Marcos Perren (importados el 20 de diciembre de 2026):
  - 1.112 contactos de prospección en 6 regiones (Oslo, Bergen, Tromsø, Lofoten, Fiordos del Oeste y Norte Ártico), relevados por rubro (cocina, mozo, barista, pastelería, housekeeping, recepción, turismo y warehouse).
  - No son ofertas publicadas: son empleadores potenciales para enviar CV en frío, con email clicable (`mailto:`) y sitio web en la descripción.
  - Ocultos por defecto; solo aparecen al activar explícitamente la fuente Marcos Perren en el filtro de fuentes, y la búsqueda de texto también respeta esa visibilidad.
  - Marcador celeste (azul de empleo más claro) en el mapa.
  - Cuando un contacto coincide con un Job Posting activo del mismo empleador (matching por nombre normalizado dentro de 30 km), la oferta manda: el contacto se muestra atenuado y su detalle enlaza a la oferta activa; al expirar la oferta, el contacto queda como respaldo permanente.
  - No expiran ni dependen de traducción externa (su idioma original ya es español) y el filtro de fecha de publicación no los oculta.
  - La importación fue puntual desde planillas CSV externas; no hay pipeline automático de actualización para esta fuente.

## Datos actuales

Snapshot al 18 de diciembre de 2026:

| Dataset | Cantidad | Fuentes |
| --- | ---: | --- |
| Job Postings | 3.404 | 1.710 EURES, 1.694 FINN.no |
| Rental Listings | 4.114 | 4.114 FINN.no |
| Listing Translations | 7.518 | generadas/localmente cacheadas con Gemini |

Precisión de ubicación:

- Job Postings con Exact Location: 1.200 de 3.404
- Rental Listings con Exact Location: 3.815 de 4.114

Frescura de datos:

- Los datos fueron actualizados por última vez alrededor del 14 de diciembre de 2026.
- Las fechas de publicación llegan hasta el 13 de diciembre de 2026.
- Al 18 de diciembre de 2026 hay 555 Job Postings con `expiresAt` ya vencido: 326 de FINN.no y 229 de EURES.
- Por eso, la primera tarea operativa al retomar debería ser correr una actualización de datos.

## Pipeline de datos

El pipeline manual recomendado es:

```bash
npm run update:listings
```

Ejecuta en orden:

1. archivo de snapshots de Favorite Listings desde IDs de Supabase
2. EURES + alquileres FINN.no
3. empleos FINN.no
4. limpieza de Listings expirados, conservando traducciones de favoritos archivados
5. traducción/categorización incremental con Gemini
6. validación de integridad
7. commit y push de los JSON de datos si todo salió bien

Importante:

- El comando puede commitear y pushear automáticamente. Para probar sin escribir git usar `--no-commit` o `--no-push`.
- Solo commitea estos archivos:
  - `src/data/job-postings.json`
  - `src/data/rental-listings.json`
  - `src/data/listing-translations.json`
  - `src/data/favorite-listings-archive.json`
- Si hay archivos staged ajenos a esos JSON, se detiene para no mezclar trabajo manual con datos generados.
- `.cache/norsk-scraper` contiene caché e informes locales y no se commitea.
- La traducción es incremental gracias al hash del Original Listing Text.
- Gemini tiene límites estrictos de requests/tokens/día. El script usa lotes, ritmo controlado y caché para reanudar.

## Arquitectura principal

| Archivo/carpeta | Responsabilidad |
| --- | --- |
| `src/views/Main.vue` | Composición principal: mapa, sidebar, mobile menu, búsqueda y coordinación de viewport |
| `src/components/WorldMap.vue` | Leaflet, markers, clusters, popups, viewport bounds y navegación `flyTo` |
| `src/components/NorskSidebar.vue` | Sidebar desktop: tabs, visibilidad de categorías, resultados, listas y detalle |
| `src/components/MobileMenu.vue` | Experiencia mobile del listado |
| `src/components/ListingDetail.vue` | Detalle desktop de un Listing |
| `src/components/MobileListingDetail.vue` | Detalle mobile de un Listing |
| `src/components/SearchBar.vue` | Entrada de texto para Listing Search |
| `src/components/SearchResultsList.vue` | Lista de Search Results |
| `src/components/ListingList.vue` | Lista scroleable de Listings por categoría |
| `src/components/ListingFilters.vue` | Filtros por Job Category y Estimated Monthly Rent |
| `src/composables/useListings.ts` | Carga, normalización, traducción, favoritos archivados y filtros de datos |
| `src/composables/useFavorites.ts` | Cache local y sincronización remota compartida de Favorite Listings |
| `src/composables/useApplicationStatuses.ts` | Cache local y sincronización remota compartida de Listing Application Statuses |
| `src/composables/useListingSearch.ts` | Índice MiniSearch, debounce, ranking y estado de resultados |
| `src/composables/useShareableUrlState.ts` | Sincronización bidireccional de búsqueda, filtros, categorías y detalle con query params |
| `src/composables/useListingListState.ts` | Estado de scroll/expanders de listas |
| `src/store/mapStore.ts` | Estado global de mapa, selección, sidebar, categorías visibles y viewport |
| `src/types/norsk.ts` | Tipos del dominio |
| `src/utils/listings.ts` | Normalización y helpers de Listings |
| `src/data/*.json` | Datos estáticos publicados con la app |
| `scripts/*.mjs` | Importación, limpieza, traducción, validación y publicación de datos |
| `.github/workflows/deploy.yml` | Build y deploy a GitHub Pages |

## Decisiones y restricciones importantes

- La app se publica estática a propósito. La frescura de Listings depende de correr el pipeline y publicar nuevos JSON; solo los IDs de Favorite Listings y los Listing Application Statuses se sincronizan en runtime contra Supabase.
- `CONTEXT.md` es solamente glosario de dominio. No usarlo como spec, notas de implementación ni lista de pendientes.
- Las EURES-Linked FINN Job Postings conservan `euresId` como provenance. No tratarlas como duplicados independientes de FINN.
- No hay framework de tests unitarios configurado actualmente. Verificación principal:
  - `npm run build`
  - `npm run validate:listings`
- El mapa renderiza miles de markers. Leaflet marker clustering y carga por chunks ya mitigan performance, pero cualquier cambio en markers/listas debería probarse con datasets reales completos.
- Muchas Job Postings tienen Approximate Location. No asumir precisión exacta al calcular distancias o rankings geográficos.
- La interfaz usa español como idioma principal; también existe inglés en `src/locales/en.ts`.

## Dónde quedamos

Los últimos hitos fueron:

1. Se creó una versión productiva estática de Norsk.
2. Se configuró deploy automático a GitHub Pages.
3. Se incorporaron datos reales de EURES/FINN.no y traducciones/categorías con Gemini.
4. Se reemplazó la búsqueda de lugares por Listing Search sobre los datos reales.
5. Se ajustó la experiencia de resultados: sidebar, encuadre del mapa y respeto de categorías visibles.
6. Se filtraron las listas del sidebar según el viewport visible del mapa.
7. Se pusheó `main` y el deploy de producción quedó en verde.

## Próximos pasos sugeridos

Orden recomendado al retomar:

1. Ejecutar `npm install` si el entorno es nuevo.
2. Verificar compilación con `npm run build`.
3. Actualizar datos con `npm run update:listings`.
   - Requiere `GEMINI_API_KEY` disponible localmente si hay textos nuevos que traducir.
4. Revisar el commit automático de datos y confirmar que GitHub Pages vuelva a desplegar en verde.
5. Recién después continuar con producto/UX.

Posibles líneas de producto abiertas, aún no decididas:

- Mejorar la comparación geográfica entre empleo y costo de alquiler, por ejemplo con agregados por ciudad/municipio/región.
- Automatizar la actualización de datos con un workflow programado, evaluando límites de Gemini y confiabilidad de scraping.
- Agregar infraestructura de tests, especialmente para normalización, búsqueda, filtros y pipeline de datos.
- Seguir refinando relevancia de Listing Search y performance con miles de markers.
- Mejorar visualización de salarios, Estimated Monthly Rent y trade-offs por zona.

## Comandos rápidos para retomar

```bash
git status
npm install
npm run build
npm run dev
```

Para actualizar datos:

```bash
npm run update:listings
```
