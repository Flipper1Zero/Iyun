/* service worker: makes the site installable and readable offline, the shell (pages, scripts, styles, key fonts, icons) is precached and refreshed in the background, texts are cached as you open them up to a limit so books you have read still open offline, a tractate saved with offline-packs.js lives in its own cache and is never trimmed, /api/ is never cached, page loads fall back to the cached page and then to an offline notice, bump VERSION whenever a precached file changes otherwise returning visitors keep the old copy */
var VERSION = 'v548-bars-in-the-middle';
var SHELL = 'shell-' + VERSION,
  TEXTS = 'texts-' + VERSION,
  TEXT_LIMIT = 60,
  // word lists of the search index for all tractates, own cache so a few searches dont push the books you read out of the text cache
  SEARCH = 'search-' + VERSION,
  SEARCH_LIMIT = 300,
    // tractates saved for offline (offline-packs.js) have no version in the name and no limit, so a download survives site updates and only goes when the reader removes it
  PACKS = 'iyun-packs';
var PRECACHE = [
  './',
  'index.html',
  'address.js',
  'book.html',
  'gemara.html',
  'markup.html',
  'notes.html',
  'jewish-calendar.js',
  'learning-cycles.js',
  'chavruta.html',
  'sheet.html',
  'write.html',
  'write.js',
  'write.css',
  'about.html',
  'reference.html',
  'changelog.html',
  'account.html',
  'contact.html',
  'account.js',
  'letters.js',
  'limud-yomi.html',
  'limud-yomi.js',
  'letters.html',
  'glossary.html',
  'verbs.html',
  'sets.html',
  'chazarah.html',
  'wordlab.html',
  'wordlab-page.js',
  'refcheck.html',
  'refcheck.js',
  'golem-evidence.js',
  'refcheck-page.js',
  'present.html',
  'present-page.js',
  'lesson.html',
  'lesson.js',
  'lesson-page.js',
  'worksheet.html',
  'worksheet.js',
  'worksheet-page.js',
  'selftest.html',
  'selftest.js',
  'selftest-page.js',
  'chiddush.html',
  'chiddush.js',
  'chiddush-page.js',
  'board.html',
  'board.js',
  'board-page.js',
  'bechina.html',
  'bechina.js',
  'bechina-page.js',
  'tools.html',
  'tools.css',
  'flowchart.html',
  'flowchart.js',
  'flowchart-page.js',
  'flowchart.css',
  'tehillim.html',
  'tehillim.js',
  'tehillim-page.js',
  'journal.html',
  'journal.js',
  'journal-page.js',
  'plans.html',
  'plans.js',
  'plans-page.js',
  'chazarah.js',
  'study-sets.js',
  'study-sets-page.js',
  'chazarah-page.js',
  'vendor/ts-fsrs.umd.js',
  'verb-drill.js',
  'verb-page.js',
  'glossary.js',
  'oshb-morph.js',
  'oshb-align.js',
  'oshb-card.js',
  'glossary-page.js',
  'glossary-quiz.js',
  'review.html',
  'compare.html',
  'privacy.html',
  'terms.html',
  'iyun.css',
  'home.css',
  'reader-iy.css',
  'shell.js',
  'home.js',
  'tour.js',
  'tour.css',
  'personal-flow.js',
  'audio-sync.js',
  'shiur-match.js',
  'shiur-sync.js',
  'media-manager.js',
  'chipus-log.js',
  'comment-compare.js',
  'reader-workspace.js',
  'cosmos.css',
  'common.css',
  'review.css',
  'compare.css',
  'lexicon.css',
  'shiur-pointer.css',
  'shiur-room.css',
  'phrase-notes.css',
  'reader-panes.css',
  'reader-bar.css',
  'reader-look.css',
  'reader-settings.css',
  'review-chip.css',
  'embed.css',
  'book.css',
  'gemara.css',
  'styles.css',
  'reader-library.css',
  'book-layout.css',
  'catalog.js',
  'catalog-directories.js',
  'library.js',
  'i18n.js',
  'cloud.js',
  'notes-conflicts.js',
  'notes-items.js',
  'item-merge.js',
  'notes-sync.js',
  'site.js',
  'daf-jump.js',
  'book-cite.js',
  'ref-resolver.js',
  'related.js',
  'related-panel.js',
  'en-typography.js',
  'sheet-draft.js',
  'pwa.js',
  'share-daf.js',
  'daf-print.js',
  'privacy-delete.js',
  'contact-form.js',
  'review.js',
  'compare.js',
  'lexicon-roots.js',
  'words.js',
  'notes-words.js',
  'backup.js',
  'backup-page.js',
  'collections.js',
  'notes-collections.js',
  'notes-aside.js',
  'lexicon.js',
  'shiur-pointer.js',
  'shiur.js',
  'shiur-room.js',
  'phrase-notes.js',
  'reader-panes.js',
  'reader-controls.js',
  'reader-more-menu.js',
  'reader-motion.js',
  'reader-select.js',
  'reader-settings.js',
  'reader-tips.js',
  'reader-update.js',
  'reader-tools-grid.js',
  'review-chip.js',
  'embed.js',
  'book.js',
  'reader-extras.js',
  'book-quote.js',
  'reader-keep-place.js',
  'reader-more-commentaries.js',
  'reader-library.js',
  'pages.css',
  'data.js',
  'app.js',
  'notes.js',
  'chavruta.js',
  'sheet.js',
  'book-layout.js',
  'gemara.js',
  'text-layers.js',
  'daf-loader.js',
  'search-text.js',
  'study-tools.js',
  'progress.js',
  'reading-progress.js',
  'search-list.js',
  'daf-search.js',
  'offline-packs.js',
  'chapters.js',
  'open-export.js',
  'daf-live.js',
  'fonts/fonts.css',
  'fonts/open-sans-latin-400-normal.woff2',
  'fonts/open-sans-latin-600-normal.woff2',
  'fonts/frank-ruhl-libre-hebrew-400-normal.woff2',
  'fonts/frank-ruhl-libre-hebrew-700-normal.woff2',
  'vendor/minisearch.js',
  'icons/favicon.svg',
  'icons/icon-192.png',
  'icons/mishnah.png',
  'icons/torah.png',
  'icons/gemara.png',
  'icons/week.png',
  'icons/amud.png',
  'icons/jerusalem.png',
  'icons/luchos.png',
  'icons/nach.png',
  'icons/harp.png',
  'icons/perek1.png',
  'icons/perek3.png',
  'icons/scale.png',
  'icons/table.png',
  'icons/candle.png',
  'manifest.webmanifest',
  // the files the reader loads from daf-loader.js after the page itself, without them a reader opened for the first time offline fails on a script that was never saved
  'daf-palette.js',
  'annotation-data.js',
  'argument-cues.js',
  'daf-ein-mishpat.js',
  'daf-gilyon.js',
  'daf-data.js',
  'annotations/published.json',
  'annotations/unreviewed/published.json',
  'annotations/review-state.json',
  'texts/names.json',
];
// only exist after a build or are large, a failed fetch of these must not stop the shell from installing
var OPTIONAL = ['texts/names.json', 'daf-data.js', 'annotations/published.json', 'annotations/unreviewed/published.json', 'annotations/review-state.json'];
var OFFLINE =
  '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Offline</title><body style="font:16px system-ui;background:#050a31;color:#e8ecff;display:grid;place-items:center;min-height:100vh;margin:0;text-align:center;padding:24px"><main><h1 style="font-weight:400">You are offline</h1><p>This page has not been opened on this device yet. Texts you have already read are still available.</p><p><a style="color:#8fc4ff" href="/">Back to the library</a></p></main>';

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches
      .open(SHELL)
      .then(function (c) {
        // keep the previous shell when a required asset cannot be installed
        return Promise.all(
          PRECACHE.map(function (u) {
            var added = c.add(u);
            return OPTIONAL.indexOf(u) >= 0 ? added.catch(function () {}) : added;
          })
        );
      })
      .then(function () {
        return self.skipWaiting();
      })
  );
});
self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches
      .keys()
      .then(function (keys) {
        return Promise.all(
          keys
            .filter(function (k) {
              return /^(shell|texts|search)-v\d/.test(k) && k !== SHELL && k !== TEXTS && k !== SEARCH && k !== PACKS;
            })
            .map(function (k) {
              return caches.delete(k);
            })
        );
      })
      .then(function () {
        return self.clients.claim();
      })
  );
});
// drop the oldest entries until the cache is back under `limit`
function trimOldest(cache, limit) {
  return cache.keys().then(function (keys) {
    if (keys.length <= limit) return;
    return cache.delete(keys[0]).then(function () {
      return trimOldest(cache, limit);
    });
  });
}
// trimming reads every key in the cache so after a burst of writes it runs once, a bit later
var trimTimers = {};
function trimSoon(cacheName, limit) {
  clearTimeout(trimTimers[cacheName]);
  trimTimers[cacheName] = setTimeout(function () {
    caches.open(cacheName).then(function (cache) {
      return trimOldest(cache, limit);
    });
  }, 5000);
}
// search word lists sit in a folder named after their contents so a cached copy never goes stale
function cacheFirst(req, cacheName, limit) {
  return caches.open(cacheName).then(function (cache) {
    return cache.match(req).then(function (hit) {
      if (hit) return hit;
      return fetch(req).then(function (res) {
        if (res && res.ok) {
          cache.put(req, res.clone());
          trimSoon(cacheName, limit);
        }
        return res;
      });
    });
  });
}
// the copy saved in an offline pack, if theres one
function packBackupKey(url) {
  var clean = new URL(url);
  clean.search = '';
  clean.hash = '';
  return new URL('pack-rollback/bytes/' + encodeURIComponent(clean.href), self.registration.scope).href;
}
function fromPack(req) {
  return caches.open(PACKS).then(async function (cache) {
    var clean = new URL(req.url);
    clean.search = '';
    clean.hash = '';
    var pending = await cache.match(new URL('pack-rollback/manifest.json', self.registration.scope).href);
    if (pending) {
      var journal;
      try { journal = await pending.json(); } catch (e) { return null; }
      if (!journal || journal.version !== 1 || !Array.isArray(journal.entries)) return null;
      var entry = journal.entries.find(function (e) { return e && e.url === clean.href; });
      if (entry) return entry.existed ? cache.match(packBackupKey(clean.href)) : null;
    }
    return cache.match(req, { ignoreSearch: true });
  });
}
// A connected reader must respect a withdrawal or update.
function networkFirst(req, cacheName, limit, packFallback) {
  return fetch(req, { cache: 'no-store' }).then(function (res) {
    if (res && res.ok) {
      return caches.open(cacheName).then(function (c) {
        return c.put(req, res.clone());
      }).then(function () {
        if (limit) trimSoon(cacheName, limit);
      }).catch(function () {}).then(function () { return res; });
    }
    if (res && (res.status === 404 || res.status === 410)) {
      var names = packFallback ? [cacheName, PACKS] : [cacheName];
      return Promise.all(names.map(function (name) {
        return caches.open(name).then(function (c) {
          return c.delete(req, { ignoreSearch: true }).then(function () {
            if (name === PACKS) return c.delete(packBackupKey(req.url));
          });
        }).catch(function () {});
      })).then(function () { return res; });
    }
    return res;
  }, function () {
    return caches.open(cacheName).then(function (c) {
      return c.match(req);
    }).catch(function () { return null; }).then(function (hit) {
      if (hit) return hit;
      return packFallback ? fromPack(req) : null;
    }).then(function (hit) { return hit || Response.error(); }, function () { return Response.error(); });
  });
}
// answer from the cache right away if we have it and refresh the copy from the network in the background, no cached copy = use the network answer, `limit` is how many entries the cache may keep (0 = no limit)
function staleWhileRevalidate(req, cacheName, limit) {
  return caches.open(cacheName).then(function (cache) {
    return cache.match(req).then(function (hit) {
      var net = fetch(req)
        .then(function (res) {
          if (res && res.ok) {
            cache.put(req, res.clone()).then(function () {
              if (limit) trimSoon(cacheName, limit);
            });
          }
          return res;
        })
        .catch(function () {
          // offline w/ nothing cached: a saved pack may still have it, and when it has not respondWith must still get a response (a null one is a TypeError that WebKit reports as a page error), so the miss is a plain network error
          return hit || fromPack(req).then(function (p) { return p || Response.error(); }, function () { return Response.error(); });
        });
      return hit || net;
    });
  });
}
// right after a release the page comes from the network while its scripts would still come from this worker's older shell, a page and scripts of two releases do not fit together (the daf box could not be typed in), so a page that is newer than the shell gets its scripts and styles from the network too
var newer = {};
function newerThanShell(res, pageFile) {
  return caches.match(pageFile, { ignoreSearch: true, cacheName: SHELL }).then(function (own) {
    if (!own) return false;
    var a = own.headers.get('etag'), b = res.headers.get('etag');
    if (a && b) return a.replace(/^W\//, '') !== b.replace(/^W\//, '');
    return Promise.all([own.text(), res.clone().text()]).then(function (t) { return t[0] !== t[1]; });
  }).catch(function () { return false; });
}
self.addEventListener('fetch', function (e) {
  var req = e.request,
    url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  // the api and the dev-server internals must always hit the network
  if (url.pathname.indexOf('/api/') === 0 || url.pathname.indexOf('/__') === 0) return;
  if (req.mode === 'navigate') {
    // pages are shown without .html, an old link goes straight to the short address
    var named = /^\/([a-z][a-z-]*)\.html$/.exec(url.pathname);
    if (named) {
      e.respondWith(Response.redirect(url.origin + '/' + (named[1] === 'index' ? '' : named[1]) + url.search, 302));
      return;
    }
    // the file the page is saved under
    var pageFile = /^\/[a-z][a-z-]*$/.test(url.pathname) ? url.pathname + '.html' : req;
    e.respondWith(
      fetch(req)
        .then(function (res) {
          if (!res || !res.ok) return res;
          return newerThanShell(res, pageFile).then(function (is) {
            if (is) {
              // not saved either, offline the older page still fits the older scripts until the new worker has its own set
              if (e.resultingClientId) newer[e.resultingClientId] = true;
              return res;
            }
            var copy = res.clone();
            caches.open(SHELL).then(function (c) {
              c.put(req, copy);
            });
            return res;
          });
        })
        .catch(function () {
          // this release's own page first, a saved book or tractate may hold the page of an older one
          return caches.match(req, { ignoreSearch: true, cacheName: SHELL }).then(function (hit) {
            return hit || caches.match(pageFile, { ignoreSearch: true, cacheName: SHELL });
          }).then(function (hit) {
            return hit || caches.match(req, { ignoreSearch: true });
          }).then(function (hit) {
            return hit || caches.match(pageFile, { ignoreSearch: true });
          }).then(function (hit) {
            return (
              hit ||
              new Response(OFFLINE, {
                status: 503,
                headers: { 'content-type': 'text/html; charset=utf-8' },
              })
            );
          });
        })
    );
    return;
  }
  // offline-packs.js fetches w/ this flag + stores the answer itself so it isnt saved twice
  if (url.searchParams.has('offline-pack')) return;
  if (/^\/texts\/search(?:-en|-books)?\//.test(url.pathname)) {
    // a search can read hundreds of text files once each, they go straight to the network so they dont crowd the cache or wait on it
    if (/\/t\/\d\//.test(url.pathname)) return;
    if (/^\/texts\/search(?:-en|-books)?\/manifest\.json$/.test(url.pathname)) e.respondWith(networkFirst(req, SEARCH));
    else e.respondWith(cacheFirst(req, SEARCH, SEARCH_LIMIT));
    return;
  }
  // Content-addressed daf records can be reused; their mutable index must be refreshed.
  if (url.pathname.indexOf('/texts/daf-shards/') === 0) {
    if (/\/index\.json$/.test(url.pathname)) e.respondWith(networkFirst(req,TEXTS));
    else e.respondWith(cacheFirst(req,TEXTS,TEXT_LIMIT));
    return;
  }
  // only book and daf texts are capped, the small index files belong with the shell so they are never evicted, a book or daf text in a saved pack gets read from the pack (also saves downloading a big tractate again), and the small index files still come from the network first so they stay current
  if (url.pathname.indexOf('/texts/') === 0) {
    var bigText =
      url.pathname.indexOf('/texts/b/') === 0 || url.pathname.indexOf('/texts/daf/') === 0 ||
      url.pathname.indexOf('/texts/chapters/') === 0;
    e.respondWith(networkFirst(
      req,
      url.pathname === '/texts/names.json' || url.pathname === '/texts/calendar.json' ? SHELL : TEXTS,
      bigText ? TEXT_LIMIT : 0,
      true
    ));
    return;
  }
  if (newer[e.clientId]) {
    e.respondWith(fetch(req).catch(function () {
      return caches.match(req, { ignoreSearch: true }).then(function (hit) { return hit || Response.error(); });
    }));
    return;
  }
  e.respondWith(staleWhileRevalidate(req, SHELL, 0));
});
