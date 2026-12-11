// Progressive web app support: registers the service worker, offers "Install app" where the
// browser allows it, and shows short status messages (install, offline, update ready).
(function () {
  'use strict';
  // Shows a status message in the shared #toast element, creating it on first use.
  function toast(msg) {
    var node = document.getElementById('toast');
    if (!node) {
      node = document.createElement('div');
      node.id = 'toast';
      node.className = 'toast';
      node.setAttribute('role', 'status');
      node.setAttribute('aria-live', 'polite');
      document.body.appendChild(node);
    }
    node.textContent = msg;
    node.classList.add('show');
    clearTimeout(node._hideTimer);
    node._hideTimer = setTimeout(function () {
      node.classList.remove('show');
    }, 3200);
  }
  // Service workers only run on https (or localhost while developing).
  var secure =
    location.protocol === 'https:' ||
    location.hostname === 'localhost' ||
    location.hostname === '127.0.0.1';
  if ('serviceWorker' in navigator && secure) {
    window.addEventListener('load', function () {
      navigator.serviceWorker
        .register('sw.js')
        .then(function (reg) {
          // A controller is only present when an older worker already runs the page. So a new worker
          // reaching "installed" then means an update is waiting, not a first install.
          reg.addEventListener('updatefound', function () {
            var worker = reg.installing;
            if (!worker) return;
            worker.addEventListener('statechange', function () {
              if (worker.state === 'installed' && navigator.serviceWorker.controller)
                toast('A new version is ready. Reload to update.');
            });
          });
        })
        .catch(function () {
          /* the site works without it */
        });
    });
  }
  // Hold on to the browser's install prompt and show it when someone presses a [data-install] button.
  // The default is cancelled so the browser does not show its own prompt at a time of its choosing.
  var installPrompt = null;
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    installPrompt = e;
    document.querySelectorAll('[data-install]').forEach(function (b) {
      b.hidden = false;
    });
  });
  document.addEventListener('click', function (e) {
    var button = e.target.closest && e.target.closest('[data-install]');
    if (!button || !installPrompt) return;
    installPrompt.prompt();
    installPrompt.userChoice.finally(function () {
      installPrompt = null;
      document.querySelectorAll('[data-install]').forEach(function (b) {
        b.hidden = true;
      });
    });
  });
  window.addEventListener('appinstalled', function () {
    toast('Installed. You can open it from your home screen.');
  });
  window.addEventListener('offline', function () {
    toast('You are offline. Texts you have opened still work.');
  });
  window.addEventListener('online', function () {
    toast('Back online.');
  });
})();

/* Site appearance is device-local; text themes in readers remain independent. */
(function () {
  'use strict';
  const key = 'iyun.workspace.appearance.v1';
  const choices = {
    theme: ['blue','night','light','sepia'],
    accent: ['blue','green','gold','purple'],
    density: ['comfortable','compact']
  };
  function read() {
    try {
      const p = JSON.parse(localStorage.getItem(key) || localStorage.getItem('iyun-home-design-v1') || '{}');
      return p && typeof p === 'object' && !Array.isArray(p) ? p : {};
    } catch { return {}; }
  }
  let prefs = read();
  let dialog = null;
  const fields = {};
  function get(name) { return choices[name].includes(prefs[name]) ? prefs[name] : choices[name][0]; }
  function applyAppearance() {
    const root = document.documentElement;
    root.dataset.appearance = get('theme');
    root.dataset.uiAccent = get('accent');
    root.dataset.uiDensity = get('density');
    root.dataset.uiMotion = prefs.motion === false ? 'off' : 'on';
    if(typeof prefs.customAccent==='string' && /^#[0-9a-f]{6}$/i.test(prefs.customAccent))root.style.setProperty('--workspace-custom-accent',prefs.customAccent);else root.style.removeProperty('--workspace-custom-accent');
    Object.keys(choices).forEach(name => { if (fields[name]) fields[name].value = get(name); });
    if (fields.motion) fields.motion.checked = prefs.motion !== false;
  }
  function set(name, value) {
    // Preserve homepage section ordering and other preferences when saving a single control.
    prefs = {...read(), ...prefs, [name]:value};
    try { localStorage.setItem(key,JSON.stringify(prefs)); localStorage.removeItem('iyun-home-design-v1'); } catch {}
    applyAppearance();
  }
  function node(tag, text) {
    const e = document.createElement(tag);
    if (text) e.textContent = text;
    return e;
  }
  function openAppearance() {
    if (!dialog) {
      dialog = node('dialog');
      dialog.className = 'workspace-appearance';
      dialog.setAttribute('aria-labelledby','workspaceAppearanceTitle');
      const head = node('div');
      head.className = 'workspace-appearance-head';
      const title = node('h2','Appearance'); title.id='workspaceAppearanceTitle';
      const close=node('button','Close');close.type='button';close.onclick=()=>dialog.close();
      head.append(title,close);dialog.append(head);
      [['theme','Theme'],['accent','Accent color'],['density','Spacing']].forEach(([name,label])=>{
        const row=node('label',label),sel=node('select');
        for(const value of choices[name]){const o=node('option',value[0].toUpperCase()+value.slice(1));o.value=value;sel.append(o);}
        fields[name]=sel;sel.onchange=()=>set(name,sel.value);row.append(sel);dialog.append(row);
      });
      const motion=node('label','Animations'),check=node('input');check.type='checkbox';fields.motion=check;
      check.onchange=()=>set('motion',check.checked);motion.append(check);dialog.append(motion);
      const note=node('p','Reading font, text size and commentary layout are adjusted in the reader.');
      const home=node('a','Customize homepage sections');home.href='index.html#appearance';
      dialog.append(note,home);document.body.append(dialog);
    }
    applyAppearance();dialog.showModal();
  }
  applyAppearance();
  const footer = document.querySelector('.page-foot, .site-footer');
  if (footer && !document.body.classList.contains('iyun-redesign')) {
    const link = node('a',document.documentElement.lang==='he'?'עיצוב':'Appearance');
    link.href='index.html#appearance';link.className='workspace-appearance-link';
    if (typeof HTMLDialogElement !== 'undefined' && HTMLDialogElement.prototype.showModal)
      link.addEventListener('click', e=>{e.preventDefault();openAppearance();});
    footer.append(document.createTextNode(' · '),link);
    window.addEventListener('iyun:lang',()=>{link.textContent=document.documentElement.lang==='he'?'עיצוב':'Appearance';});
  }
  window.addEventListener('iyun:appearance',()=>{prefs=read();applyAppearance();});
  window.addEventListener('storage',e=>{if(e.key===key||e.key===null){prefs=read();applyAppearance();}});
})();
