// offline tractates: a reader can save a whole tractate in the 'iyun-packs' cache and sw.js reads it from there when there is no connection, texts/packs.json lists the files, the readers own files are shared by every saved tractate exposed as window.IYUN_PACKS, and in node for the tests
(function (root) {
  'use strict';
  var CACHE = 'iyun-packs';
  var INFO = 'pack-info/';
  var ROLLBACK = 'pack-rollback/';
  var JOURNAL = ROLLBACK + 'manifest.json';

  function formatBytes(n) {
    if (n >= 1e6) return (n / 1e6).toFixed(1) + ' MB';
    return Math.max(1, Math.round(n / 1e3)) + ' KB';
  }
  function infoKey(title) {
    return INFO + encodeURIComponent(title) + '.json';
  }
  // what saving a tractate involves: its own files and the shared files that arent saved yet
  function planPack(list, title) {
    function own(o) { return o && Object.prototype.hasOwnProperty.call(o, title) ? o[title] : null; }
    var t = list && own(list.tractates), shared = list && list.shared;
    if (!t) {
      t = list && own(list.books);
      shared = (list && list.bookShared) || [];
    }
    if (!t) return null;
    return {
      title: title,
      own: t.files.slice(),
      shared: shared.slice(),
      annotations: t.annotations || null,
      bytes: t.bytes,
      sharedBytes: shared.reduce(function (n, f) { return n + (f.bytes || 0); }, 0),
    };
  }

  // env: { caches, fetch, base, locks } so the tests can pass their own, `base` is the site root
  function makePacks(env) {
    var base = env.base;
    var listPromise = null,
      queue = Promise.resolve();
    // saving and removing run one at a time, across tabs too when the browser has web locks, so that a removal or a failed download never deletes shared files another save is counting on
    function exclusive(fn) {
      function runRecovered() { return recover().then(fn); }
      if (env.locks && env.locks.request)
        return env.locks.request('iyun-packs', runRecovered);
      var run = queue.then(runRecovered, runRecovered);
      queue = run.catch(function () {});
      return run;
    }
    function abs(url) {
      return new URL(url, base).href;
    }
    function open() {
      return env.caches.open(CACHE);
    }
    function backupKey(url) {
      return abs(ROLLBACK + 'bytes/' + encodeURIComponent(url));
    }
    function readJournal(cache) {
      return cache.match(abs(JOURNAL)).then(function (hit) {
        if (!hit) return null;
        return hit.json().then(function (journal) {
          if (!journal || journal.version !== 1 || !Array.isArray(journal.entries) ||
              journal.entries.some(function (entry) {
                return !entry || typeof entry.url !== 'string' || typeof entry.existed !== 'boolean' ||
                  !entry.url.startsWith(base) || entry.url.startsWith(abs(ROLLBACK));
              })) throw Error('The offline recovery record is damaged.');
          return journal;
        });
      });
    }
    function writeJournal(cache, journal) {
      return cache.put(abs(JOURNAL), new Response(JSON.stringify(journal), {
        headers: { 'content-type': 'application/json' }
      }));
    }
    function cleanupBackups(cache) {
      return cache.keys().then(function (keys) {
        return Promise.all(keys.filter(function (key) {
          return key.url.indexOf(abs(ROLLBACK + 'bytes/')) === 0;
        }).map(function (key) { return cache.delete(key); }));
      });
    }
    // Keep backups until the entire rollback is durable. If an online withdrawal
    // removed a backup, do not recreate the withdrawn file from the new bytes.
    async function recover() {
      var cache = await open(), journal = await readJournal(cache);
      if (journal) {
        for (var i = journal.entries.length - 1; i >= 0; i--) {
          var entry = journal.entries[i];
          var old = entry.existed ? await cache.match(backupKey(entry.url)) : null;
          if (old) await cache.put(entry.url, old);
          else await cache.delete(entry.url);
        }
        await cache.delete(abs(JOURNAL));
      }
      await cleanupBackups(cache);
    }
    function list() {
      if (!listPromise)
        listPromise = env
          .fetch(abs('texts/packs.json'))
          .then(function (r) {
            if (!r.ok) throw new Error('No pack list');
            return r.json();
          })
          .catch(function (e) {
            listPromise = null;
            throw e;
          });
      return listPromise;
    }
    // the list, or null when it can not be had, as with no connection
    function listOrNone() {
      return list().catch(function () { return null; });
    }
    function readInfo(cache, title) {
      return cache.match(abs(infoKey(title))).then(function (hit) {
        return hit ? hit.json() : null;
      });
    }
    function status(title) {
      return exclusive(function () {
        return open().then(function (cache) { return readInfo(cache, title); });
      });
    }
    // lists the saved tractates from their info entries in the cache, b/c the cache is the only record of what is saved
    function saved() { return exclusive(readSaved); }
    function readSaved() {
      return open().then(function (cache) {
        return cache.keys().then(function (keys) {
          var infos = keys.filter(function (k) {
            return k.url.indexOf(abs(INFO)) === 0;
          });
          return Promise.all(
            infos.map(function (k) {
              return cache.match(k).then(function (r) {
                return r.json();
              });
            })
          );
        });
      });
    }
    // reads a response body piece by piece so the caller can show progress, then gives back a plain response to store
    function readWithProgress(res, onBytes) {
      var type = res.headers.get('content-type') || 'application/octet-stream';
      if (!res.body || !res.body.getReader)
        return res.arrayBuffer().then(function (buf) {
          onBytes(buf.byteLength);
          return new Response(buf, { headers: { 'content-type': type } });
        });
      var reader = res.body.getReader(),
        parts = [];
      function next() {
        return reader.read().then(function (step) {
          if (step.done)
            return new Response(new Blob(parts, { type: type }), {
              headers: { 'content-type': type },
            });
          parts.push(step.value);
          onBytes(step.value.byteLength);
          return next();
        });
      }
      return next();
    }
    // the shared files this device doesnt have yet
    function missingShared(cache, plan) {
      return Promise.all(
        plan.shared.map(function (f) {
          return cache.match(abs(f.url)).then(function (hit) {
            return hit ? verifyStored(f, hit).then(function () { return null; }, function () { return f; }) : f;
          });
        })
      ).then(function (missing) {
        return missing.filter(function (f) {
          return f;
        });
      });
    }
    // what saving a tractate would download right now: its own files, plus the shared reader files the first time
    function size(title) { return exclusive(function () { return readSize(title); }); }
    function readSize(title) {
      return Promise.all([list(), open()]).then(function (both) {
        var plan = planPack(both[0], title);
        if (!plan) return null;
        return missingShared(both[1], plan).then(function (missing) {
          var shared = missing.reduce(function (n, f) {
            return n + f.bytes;
          }, 0);
          return { own: plan.bytes, shared: shared, total: plan.bytes + shared };
        });
      });
    }
    // pages fetch with this flag so the service worker passes the request through and doesnt keep a 2nd copy in its own caches
    function packUrl(url) {
      return url + (url.indexOf('?') < 0 ? '?' : '&') + 'offline-pack=1';
    }
    // med-06: a downloaded file must be the file the pack list describes, when the list carries a sha256 (pack list version 2) the bytes are hashed and compared, the size is always compared, and a mismatch (truncated download, a proxy rewriting the file, an old list against new files) rejects instead of being saved, lists without sha256 (version 1) are checked by size only
    function verifyStored(entry, stored) {
      return stored
        .clone()
        .arrayBuffer()
        .then(function (buf) {
          if (entry.bytes != null && buf.byteLength !== entry.bytes)
            throw new Error(entry.url + ' is ' + buf.byteLength + ' bytes, the pack list says ' + entry.bytes + '.');
          var subtle = env.crypto && env.crypto.subtle;
          if (!entry.sha256 || !subtle) return stored;
          return subtle.digest('SHA-256', buf).then(function (d) {
            var hex = Array.prototype.map
              .call(new Uint8Array(d), function (b) {
                return ('0' + b.toString(16)).slice(-2);
              })
              .join('');
            if (hex !== entry.sha256) throw new Error(entry.url + ' did not match its checksum.');
            return stored;
          });
        });
    }
    // a tractate file the reader opened before may also sit in the normal text cache, once it is in the pack that copy just takes space (sw reads the pack first)
    function dropOtherCopies(urls) {
      if (!env.caches.keys) return Promise.resolve();
      return env.caches.keys().then(function (names) {
        return Promise.all(
          names
            .filter(function (n) {
              return /^texts-v\d/.test(n);
            })
            .map(function (n) {
              return env.caches.open(n).then(function (c) {
                return Promise.all(
                  urls.map(function (u) {
                    return c.delete(u);
                  })
                );
              });
            })
        );
      });
    }
    // deletes the shared files no other saved title needs, a tractate and a book open in different readers but share some files, without a connection there is no list, so they only go with the last saved title
    function dropSharedIfUnused(cache, packList, except) {
      return readSaved().then(function (left) {
        var others = left.filter(function (info) {
          return info.title !== except;
        });
        if (!packList) {
          if (others.length) return;
          return cache.keys().then(function (keys) {
            return Promise.all(keys.map(function (k) { return cache.delete(k); }));
          });
        }
        var plans = others.map(function (info) { return planPack(packList, info.title); });
        // a saved title that has left the list may need any of them
        if (plans.indexOf(null) >= 0) return;
        var needed = Object.create(null);
        plans.forEach(function (p) { p.shared.forEach(function (f) { needed[f.url || f] = true; }); });
        return Promise.all(
          (packList.shared || []).concat(packList.bookShared || []).map(function (f) {
            return needed[f.url || f] ? null : cache.delete(abs(f.url || f));
          })
        );
      });
    }
    // the other saved titles use the same shared files, so what they are checked against with no connection follows what is stored now
    function shareChecks(cache, title, files, write) {
      var now = Object.create(null);
      files.forEach(function (f) { now[f.url] = f; });
      return readSaved().then(function (all) {
        return Promise.all(all.map(function (other) {
          return readInfo(cache, other.title).then(function (info) {
            if (!info || info.title === title || !info.check) return;
            info.check = info.check.map(function (f) { return now[f.url] || f; });
            return write(abs(infoKey(info.title)), infoResponse(info));
          });
        }));
      });
    }
    function infoResponse(info) {
      return new Response(JSON.stringify(info), { headers: { 'content-type': 'application/json' } });
    }
    // saves one tractate, onProgress(doneBytes, totalBytes) gets called as it goes, if anything fails whatever this download added is removed again and the promise rejects
    function download(title, onProgress) {
      onProgress = onProgress || function () {};
      return exclusive(function () {
        return Promise.all([list(), open()]).then(function (both) {
          var plan = planPack(both[0], title),
            cache = both[1];
          if (!plan) throw new Error(title + ' has no offline pack.');
          return missingShared(cache, plan).then(function (missing) {
            var files = plan.own.concat(missing),
              total = files.reduce(function (n, f) {
                return n + f.bytes;
              }, 0),
              done = 0,
              journal = { version: 1, entries: [] };
            async function replace(url, response) {
              if (!journal.entries.some(function (entry) { return entry.url === url; })) {
                var old = await cache.match(url);
                if (old) await cache.put(backupKey(url), old);
                journal.entries.push({ url: url, existed: !!old });
                // Never mutate the committed file until its rollback record is saved.
                await writeJournal(cache, journal);
              }
              return cache.put(url, response);
            }
            onProgress(0, total);
            function fetchOne(i) {
              if (i >= files.length) return Promise.resolve();
              var url = abs(files[i].url);
              return env
                .fetch(packUrl(url), { cache: 'no-store' })
                .then(function (res) {
                  if (!res.ok)
                    throw new Error(
                      'Could not download ' + files[i].url + ' (' + res.status + ').'
                    );
                  return readWithProgress(res, function (n) {
                    done += n;
                    onProgress(Math.min(done, total), total);
                  });
                })
                .then(function (stored) {
                  return verifyStored(files[i], stored);
                })
                .then(function (stored) {
                  return replace(url, stored);
                })
                .then(function () {
                  return fetchOne(i + 1);
                });
            }
            // markup for the tractate is optional, most have none so a 404 is fine
            function fetchAnnotations() {
              if (!plan.annotations) return Promise.resolve();
              var url = abs(plan.annotations);
              return env
                .fetch(packUrl(url), { cache: 'no-store' })
                .catch(function () { return null; })
                .then(function (res) {
                  if (!res || !res.ok) return;
                  return replace(url, res);
                });
            }
            return fetchOne(0)
              .then(fetchAnnotations)
              .then(function () {
                var info = {
                  title: title,
                  bytes: plan.bytes,
                  files: plan.own
                    .map(function (f) {
                      return f.url;
                    })
                    .concat(plan.annotations ? [plan.annotations] : []),
                  // the sizes and checksums of what was saved, so the copy can be checked with no connection
                  check: plan.own.concat(plan.shared),
                  savedAt: Date.now(),
                };
                return replace(abs(infoKey(title)), infoResponse(info))
                  .then(function () {
                    return shareChecks(cache, title, plan.shared, replace);
                  })
                  .then(function () {
                    onProgress(total, total);
                    // Removing the journal is the commit point. Orphaned backup
                    // entries after this point can be cleaned on the next visit.
                    return cache.delete(abs(JOURNAL));
                  })
                  .then(function () {
                    return cleanupBackups(cache).catch(function () {});
                  })
                  .then(function () {
                    return dropOtherCopies(info.files.map(abs)).catch(function () {});
                  })
                  .then(function () { return info; });
              })
              .catch(function (e) {
                return recover().then(function () { throw e; });
              });
          });
        });
      });
    }
    // removes one tractate, the readers shared files go too once no other pack needs them
    function remove(title) {
      return exclusive(function () {
        return Promise.all([listOrNone(), open()]).then(function (both) {
          var cache = both[1];
          return readInfo(cache, title).then(function (info) {
            if (!info) return false;
            return Promise.all(
              info.files.map(function (url) {
                return cache.delete(abs(url));
              })
            )
              .then(function () {
                return cache.delete(abs(infoKey(title)));
              })
              .then(function () {
                return dropSharedIfUnused(cache, both[0], title);
              })
              .then(function () {
                return true;
              });
          });
        });
      });
    }
    // reads what is stored for a saved tractate and reports what is wrong, files the browser evicted (missing) and files whose bytes no longer match the list (corrupt), nothing is changed
    function verify(title) { return exclusive(function () { return readVerify(title); }); }
    function readVerify(title) {
      return Promise.all([listOrNone(), open()]).then(function (both) {
        var plan = both[0] && planPack(both[0], title),
          cache = both[1];
        if (both[0] && !plan) throw new Error(title + ' has no offline pack.');
        return readInfo(cache, title).then(function (info) {
          if (!info) return { title: title, saved: false, ok: false, missing: [], corrupt: [] };
          if (!plan && !info.check) throw new Error('Connect to the internet to check this copy.');
          var files = plan ? plan.own.concat(plan.shared) : info.check,
            missing = [],
            corrupt = [];
          return Promise.all(
            files.map(function (f) {
              return cache.match(abs(f.url)).then(function (hit) {
                if (!hit) {
                  missing.push(f);
                  return;
                }
                return verifyStored(f, hit).catch(function () {
                  corrupt.push(f);
                });
              });
            })
          ).then(function () {
            return { title: title, saved: true, ok: !missing.length && !corrupt.length, missing: missing, corrupt: corrupt, files: files, own: plan ? plan.own : [] };
          });
        });
      });
    }
    // downloads again only the missing or corrupt files of a saved tractate, each verified before it replaces anything, a failed file leaves the old copy alone and the promise rejects
    function repair(title, onProgress) {
      onProgress = onProgress || function () {};
      return exclusive(function () {
        return readVerify(title).then(function (v) {
          var bad = v.missing.concat(v.corrupt);
          if (!v.saved || !bad.length) return v;
          return open().then(function (cache) {
            var done = 0,
              total = bad.reduce(function (n, f) {
                return n + f.bytes;
              }, 0);
            function one(i) {
              if (i >= bad.length) return Promise.resolve();
              return env
                .fetch(packUrl(abs(bad[i].url)), { cache: 'no-store' })
                .then(function (res) {
                  if (!res.ok) throw new Error('Could not download ' + bad[i].url + ' (' + res.status + ').');
                  return readWithProgress(res, function (n) {
                    done += n;
                    onProgress(Math.min(done, total), total);
                  });
                })
                .then(function (stored) {
                  return verifyStored(bad[i], stored);
                })
                .then(function (stored) {
                  return cache.put(abs(bad[i].url), stored);
                })
                .then(function () {
                  return one(i + 1);
                });
            }
            return one(0).then(function () {
              return readInfo(cache, title);
            }).then(function (info) {
              info.check = v.files;
              // a release can add a file to a title, remove has to know it
              v.own.forEach(function (f) { if (info.files.indexOf(f.url) < 0) info.files.push(f.url); });
              return cache.put(abs(infoKey(title)), infoResponse(info));
            }).then(function () {
              return shareChecks(cache, title, v.files, function (url, res) { return cache.put(url, res); });
            }).then(function () {
              return { title: title, saved: true, ok: true, repaired: bad.map(function (f) { return f.url; }), missing: [], corrupt: [] };
            });
          });
        });
      });
    }
    return {
      list: list,
      verify: verify,
      repair: repair,
      status: status,
      saved: saved,
      size: size,
      download: download,
      remove: remove,
      plan: planPack,
    };
  }

  var api = { CACHE: CACHE, formatBytes: formatBytes, planPack: planPack, makePacks: makePacks };
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
    return;
  }
  // packs need the cache api and a service worker to read them back, without those theres nothing to offer
  api.supported = !!(root.caches && root.navigator && 'serviceWorker' in root.navigator);
  if (api.supported) {
    var packs = makePacks({
      caches: root.caches,
      fetch: root.fetch.bind(root),
      locks: root.navigator.locks,
      crypto: root.crypto,
      base: new URL('.', root.location.href).href,
    });
    Object.keys(packs).forEach(function (k) {
      api[k] = packs[k];
    });
  }

  // the control shown in the reader and on the library page of a tractate or book, shown is the name the library uses when it is not the stored title: the size, a save button, a progress bar while it downloads, and a remove button once it is saved
  api.control = function (title, shown) {
    shown = shown || title;
    var doc = root.document,
      box = doc.createElement('div');
    box.className = 'pack-control';
    if (!api.supported) {
      box.hidden = true;
      return box;
    }
    var text = doc.createElement('p');
    text.className = 'pack-status';
    text.setAttribute('aria-live', 'polite');
    var bar = doc.createElement('div');
    bar.className = 'pack-bar';
    bar.setAttribute('role', 'progressbar');
    bar.setAttribute('aria-label', 'Saving ' + shown + ' for offline reading');
    bar.setAttribute('aria-valuemin', '0');
    bar.setAttribute('aria-valuemax', '100');
    bar.hidden = true;
    bar.appendChild(doc.createElement('span'));
    var button = doc.createElement('button');
    button.type = 'button';
    button.className = 'pack-button';
    // a plain note once it is saved: browsers can clear stored files, so say what to do if a copy goes missing
    var note = doc.createElement('p');
    note.className = 'hint pack-note';
    note.hidden = true;
    // checks the stored files against their checksums and downloads again only what is missing or damaged
    var check = doc.createElement('button');
    check.type = 'button';
    check.className = 'pack-button secondary';
    check.textContent = 'Check saved copy';
    check.hidden = true;
    check.addEventListener('click', function () {
      if (busy) return;
      busy = true;
      check.disabled = true;
      note.hidden = true;
      text.textContent = 'Checking ' + shown + '…';
      api
        .verify(title)
        .then(function (v) {
          if (v.ok) return 'The saved copy of ' + shown + ' is complete and unchanged.';
          text.textContent = 'Repairing ' + (v.missing.length + v.corrupt.length) + ' file(s)…';
          return api.repair(title).then(function (r) {
            return r.ok ? 'Repaired ' + r.repaired.length + ' file(s). The saved copy is complete.' : 'Some files could not be repaired. Your connection may be down; the rest still works. Try again later.';
          });
        })
        .catch(function (e) {
          return 'Could not check the saved copy: ' + String((e && e.message) || 'error').replace(/[.!?]?$/, '.');
        })
        .then(function (msg) {
          busy = false;
          check.disabled = false;
          return refresh().then(function () {
            note.textContent = msg;
            note.hidden = false;
          });
        });
    });
    box.append(text, bar, button, check, note);
    var busy = false, isBook = false;

    function showSaved(info) {
      text.textContent =
        shown +
        ' is saved on this device (' +
        formatBytes(info.bytes) +
        '), so it opens without a connection.';
      button.textContent = 'Remove offline copy';
      button.dataset.action = 'remove';
      button.disabled = false;
      check.hidden = false;
      bar.hidden = true;
      note.textContent =
        'A browser can clear saved files when the device runs low on space, and Safari on iPhone and iPad may clear them after about a week without use. If a copy goes missing, save it again.';
      note.hidden = false;
    }
    function showNotSaved(sizes) {
      text.textContent =
        'Save ' +
        shown +
        ' to read it with no connection. The download is ' +
        formatBytes(sizes.total) +
        (sizes.shared
          ? ', which includes ' +
            formatBytes(sizes.shared) +
            (isBook ? ' of reader files saved once for every book.' : ' of reader files saved once for every tractate.')
          : '.');
      button.textContent = 'Save for offline';
      button.dataset.action = 'save';
      button.disabled = false;
      check.hidden = true;
      bar.hidden = true;
      note.hidden = true;
    }
    function refresh() {
      return Promise.all([api.list().catch(function () { return null; }), api.status(title)])
        .then(function (both) {
          // with no connection a saved copy can still be checked and removed
          if (!both[0] && both[1]) {
            box.hidden = false;
            return showSaved(both[1]);
          }
          if (!planPack(both[0], title)) {
            box.hidden = true;
            return;
          }
          box.hidden = false;
          isBook = !(both[0].tractates && both[0].tractates[title]);
          if (both[1]) return showSaved(both[1]);
          return api.size(title).then(showNotSaved);
        })
        .catch(function () {
          box.hidden = true; // no pack list on this host
        });
    }
    button.addEventListener('click', function () {
      if (busy) return;
      busy = true;
      button.disabled = true;
      if (button.dataset.action === 'remove') {
        text.textContent = 'Removing…';
        api
          .remove(title)
          .then(refresh)
          .catch(function (e) {
            text.textContent = 'Could not remove the saved copy: ' +
              String((e && e.message) || 'storage error').replace(/[.!?]?$/, '.') +
              ' Try again.';
            button.disabled = false;
          })
          .finally(function () {
            busy = false;
          });
        return;
      }
      // ask the browser to keep this storage even when space runs low (fine if it says no)
      if (root.navigator.storage && root.navigator.storage.persist)
        root.navigator.storage.persist().catch(function () {});
      bar.hidden = false;
      api
        .download(title, function (done, total) {
          var pct = total ? Math.round((done / total) * 100) : 0;
          bar.setAttribute('aria-valuenow', String(pct));
          bar.firstChild.style.width = pct + '%';
          text.textContent =
            'Saving ' + shown + '… ' + formatBytes(done) + ' of ' + formatBytes(total);
        })
        .then(function (info) {
          busy = false;
          showSaved(info);
        })
        .catch(function (e) {
          busy = false;
          bar.hidden = true;
          button.disabled = false;
          text.textContent =
            'The download stopped: ' +
            String(e.message || 'network error').replace(/[.!?]?$/, '.') +
            ' Any previous saved copy is kept when recovery succeeds. Try again.';
          button.textContent = 'Try again';
        });
    });
    refresh();
    return box;
  };
  root.IYUN_PACKS = api;
})(typeof window !== 'undefined' ? window : globalThis);
