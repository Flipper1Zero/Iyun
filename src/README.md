# Frontend sources

Stylesheets live in `styles/`. The site builder and local development server preserve their existing flat public URLs; offline pack and service worker fingerprints use those same URL keys. Do not add a stylesheet without updating `scripts/client-paths.cjs` and the service worker precache list. The HTML pages and JavaScript modules remain at the root until their references and build paths can move together.
