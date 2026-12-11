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

/* Reader workspace: presentation preferences only, independent of source text and annotations. */
(function () {
  'use strict';
  const panel=document.getElementById('controlCenter')||document.getElementById('controls');
  const apps=document.getElementById('appsList');
  if(!panel||!apps)return;
  const key='iyun.workspace.reader.v1';
  const toolIds=['markup','flowcharts','sync','punctuate','writer','golem','touchquiz','collections','media','chavruta','live','networks'];
  const labels={markup:'Markup',flowcharts:'Flowcharts',sync:'Audio sync',punctuate:'Punctuation',writer:'Writer',golem:'Golem',touchquiz:'TouchQuiz',collections:'Collections',media:'Media',chavruta:'Chavruta',live:'Live',networks:'Chaburahs'};
  const defaults={width:340,reading:'standard',leading:'normal',side:'right',translation:'parallel',pins:[],layouts:[]};
  function clean(value) {
    value=value&&typeof value==='object'?value:{};
    const w=Number(value.width);
    return {width:Number.isFinite(w)?Math.min(560,Math.max(280,w)):340,
      reading:['narrow','standard','wide'].includes(value.reading)?value.reading:'standard',
      leading:['normal','relaxed','compact'].includes(value.leading)?value.leading:'normal',
      side:value.side==='left'?'left':'right',
      translation:value.translation==='stacked'?'stacked':'parallel',
      pins:Array.isArray(value.pins)?[...new Set(value.pins.filter(x=>toolIds.includes(x)))].slice(0,4):[]};
  }
  let raw={};try{raw=JSON.parse(localStorage.getItem(key)||'{}')||{};}catch{}
  let prefs=clean(raw);
  let layouts=Array.isArray(raw.layouts)?raw.layouts.filter(x=>x&&typeof x.name==='string'&&x.name.length<=40).slice(0,8).map(x=>({name:x.name,settings:clean(x.settings)})):[];
  const root=document.documentElement;
  const section=document.createElement('section');section.className='reader-workspace-settings ctl-block';
  const title=document.createElement('h2');title.className='ctl-title';title.textContent='Workspace';section.append(title);
  const fields={};
  function label(name,control){const l=document.createElement('label');l.textContent=name;l.append(control);section.append(l);}
  function select(name,labelText,options){const el=document.createElement('select');for(const [value,text] of options){const o=document.createElement('option');o.value=value;o.textContent=text;el.append(o);}fields[name]=el;el.onchange=()=>{prefs[name]=el.value;apply(true);};label(labelText,el);}
  const range=document.createElement('input');range.type='range';range.min=280;range.max=560;range.step=10;fields.width=range;
  range.oninput=()=>{prefs.width=Number(range.value);apply(true);};label('Tool panel width',range);
  select('side','Tool panel side',[['right','Right'],['left','Left']]);
  select('reading','Reading width',[['narrow','Narrow'],['standard','Standard'],['wide','Wide']]);
  select('leading','Line spacing',[['compact','Compact'],['normal','Normal'],['relaxed','Relaxed']]);
  if(document.getElementById('bookText'))select('translation','Translation layout',[['parallel','Side by side'],['stacked','Below text']]);
  const pinHeading=document.createElement('h3');pinHeading.textContent='Pinned tools (up to 4)';section.append(pinHeading);
  const pinList=document.createElement('div');pinList.className='workspace-pin-options';section.append(pinList);
  const checks={};toolIds.forEach(id=>{const l=document.createElement('label'),c=document.createElement('input');c.type='checkbox';c.onchange=()=>{prefs.pins=c.checked?[...prefs.pins,id].slice(0,4):prefs.pins.filter(x=>x!==id);apply(true);};l.append(c,document.createTextNode(labels[id]));pinList.append(l);checks[id]=c;});
  const heading=document.createElement('h3');heading.textContent='Saved workspaces';section.append(heading);
  const list=document.createElement('select');list.setAttribute('aria-label','Saved workspace');section.append(list);
  const name=document.createElement('input');name.type='text';name.maxLength=40;name.placeholder='Layout name';name.setAttribute('aria-label','Layout name');section.append(name);
  function button(text,fn){const b=document.createElement('button');b.type='button';b.textContent=text;b.onclick=fn;section.append(b);return b;}
  const status=document.createElement('p');status.setAttribute('role','status');
  function showLayouts(){const current=list.value;list.replaceChildren();const blank=document.createElement('option');blank.value='';blank.textContent='Choose a layout';list.append(blank);layouts.forEach(x=>{const o=document.createElement('option');o.value=x.name;o.textContent=x.name;list.append(o);});list.value=current;}
  button('Save layout',()=>{const n=name.value.trim();if(!n)return;layouts=layouts.filter(x=>x.name!==n);if(layouts.length>=8){status.textContent='Remove a layout first (maximum 8).';return;}layouts.push({name:n,settings:clean(prefs)});showLayouts();list.value=n;apply(true);status.textContent='Layout saved.';});
  button('Load layout',()=>{const x=layouts.find(x=>x.name===list.value);if(x){prefs=clean(x.settings);apply(true);status.textContent='Layout loaded.';}});
  button('Delete layout',()=>{if(list.value){layouts=layouts.filter(x=>x.name!==list.value);showLayouts();apply(true);}});
  button('Reset workspace',()=>{prefs=clean(defaults);apply(true);});section.append(status);
  panel.append(section);
  const pinned=document.createElement('nav');pinned.className='workspace-pinned';pinned.setAttribute('aria-label','Pinned study tools');apps.before(pinned);
  function renderPins(){pinned.replaceChildren();pinned.hidden=!prefs.pins.length;prefs.pins.forEach(id=>{const b=document.createElement('button');b.type='button';b.textContent=labels[id];b.onclick=()=>{const launch=apps.querySelector('[data-workspace-tool="'+id+'"]');if(launch)launch.click();};pinned.append(b);});}
  function apply(save){root.style.setProperty('--workspace-tool-width',prefs.width+'px');root.dataset.workspaceSide=prefs.side;root.dataset.workspaceReading=prefs.reading;root.dataset.workspaceLeading=prefs.leading;root.dataset.workspaceTranslation=prefs.translation;Object.entries(fields).forEach(([k,e])=>e.value=prefs[k]);Object.entries(checks).forEach(([id,c])=>{c.checked=prefs.pins.includes(id);c.disabled=prefs.pins.length>=4&&!c.checked;});renderPins();if(save)try{localStorage.setItem(key,JSON.stringify({...prefs,layouts}));}catch{}}
  showLayouts();apply(false);
})();

/* Personal flowcharts are the learner's own work, never published or promoted to reviewed markup. */
(function(){
  'use strict';
  function cleanNodes(v){
    return Array.isArray(v)?v.filter(x=>x&&Number.isSafeInteger(x.segment)&&x.segment>=0&&typeof x.label==='string').slice(0,40).map(x=>({segment:x.segment,label:x.label.slice(0,160)})):[];
  }
  window.IYUN_PERSONAL_FLOW={mount:function(root,opts){
    const section=document.createElement('section');section.className='personal-flow';root.append(section);
    function el(tag,txt){const n=document.createElement(tag);if(txt)n.textContent=txt;return n;}
    function read(){try{const x=JSON.parse(localStorage.getItem(opts.key)||'{}');return x&&typeof x==='object'&&!Array.isArray(x)?x:{};}catch{return {};}}
    let nodes=cleanNodes(read()[opts.ref]);
    function persist(){try{const data=read();Object.defineProperty(data,opts.ref,{value:nodes,enumerable:true,writable:true,configurable:true});localStorage.setItem(opts.key,JSON.stringify(data));status.textContent='Saved.';}catch{status.textContent='Could not save on this device.';}}
    section.append(el('h3','My flowchart'),el('p','Personal notes and connections. Separate from reviewed annotations.'));
    const label=el('input');label.type='text';label.maxLength=160;label.placeholder='Name this step';label.setAttribute('aria-label','Flowchart step name');
    const status=el('p');status.setAttribute('role','status');
    const list=el('div');list.className='personal-flow-list';
    function button(parent,txt,fn){const b=el('button',txt);b.type='button';b.onclick=fn;parent.append(b);return b;}
    section.append(label);
    button(section,'Add current passage',()=>{if(nodes.length>=40){status.textContent='Maximum 40 steps per flowchart.';return;}const i=opts.current();if(!Number.isSafeInteger(i)||i<0||!opts.text(i))return;nodes.push({segment:i,label:label.value.trim()||'Passage '+(i+1)});label.value='';persist();draw();});
    section.append(list,status);
    function draw(){
      list.replaceChildren();
      if(!nodes.length)list.append(el('p','No personal steps yet.'));
      nodes.forEach((n,i)=>{
        const card=el('article');card.className='personal-flow-node';
        const title=el('input');title.type='text';title.maxLength=160;title.value=n.label;title.setAttribute('aria-label','Step '+(i+1)+' title');title.onchange=()=>{n.label=title.value.trim()||'Passage '+(n.segment+1);persist();};
        card.append(title);
        const quote=el('p',opts.text(n.segment));quote.dir='auto';card.append(quote);
        const actions=el('div');actions.className='study-action-row';
        button(actions,'Open passage',()=>opts.open(n.segment));
        [-1,1].forEach(d=>{const b=button(actions,d<0?'↑':'↓',()=>{const j=i+d;if(j<0||j>=nodes.length)return;[nodes[i],nodes[j]]=[nodes[j],nodes[i]];persist();draw();});b.disabled=i+d<0||i+d>=nodes.length;b.setAttribute('aria-label','Move step '+(d<0?'up':'down'));});
        button(actions,'Remove',()=>{nodes.splice(i,1);persist();draw();});card.append(actions);list.append(card);
        if(i<nodes.length-1){const arrow=el('div','↓');arrow.className='personal-flow-arrow';arrow.setAttribute('aria-hidden','true');list.append(arrow);}
      });
    }draw();
  }};
})();
