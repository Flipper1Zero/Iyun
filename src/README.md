# Frontend sources

- `pages/`: HTML pages.
- `styles/`: CSS stylesheets.
- `js/`: browser JavaScript modules.

The site builder and local development server preserve flat public URLs. The shared path map in `scripts/lib/client-paths.cjs` is an explicit list of source files, not an unrestricted file server. Offline packs, metadata generation and service worker fingerprints use the same public keys. Update the map and precache list when adding a new browser file. The service worker itself remains at the root.
