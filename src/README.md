# Frontend sources

HTML pages live in `pages/`, and stylesheets in `styles/`. The site builder and local development server preserve the flat public URLs. Offline pack and service worker fingerprints use those same URL keys. Update `scripts/client-paths.cjs` and the precache list when adding a page or stylesheet. JavaScript modules remain at the root until their module and loader references can move together.
