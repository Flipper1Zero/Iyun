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

/* Derive accessible light or dark foregrounds from a user-selected base hue. */
window.IYUN_PALETTE_THEME={make(hex){
  if(!/^#[0-9a-f]{6}$/i.test(hex))return null;
  const rgb=hex.slice(1).match(/../g).map(x=>parseInt(x,16));
  const luminance=c=>c.map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0);
  const mix=(c,d,t)=>c.map((v,i)=>Math.round(v*(1-t)+d[i]*t));
  // Normalize to a dark or light surface band, ensuring the foreground remains readable.
  const dark=luminance(rgb)<.35,base=mix(rgb,dark?[0,0,0]:[255,255,255],dark?.55:.65);
  const white=[255,255,255],black=[0,0,0],fg=dark?white:black;
  const css=c=>'rgb('+c.join(',')+')';
  return {bg:css(base),panel:css(mix(base,fg,.08)),hero:css(mix(base,fg,.13)),ink:css(fg),muted:css(mix(base,fg,.78)),line:css(mix(base,fg,.30)),accent:css(dark?[170,215,255]:[10,65,122])};
}};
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
    root.dataset.uiPanelMotion=prefs.panelMotion===false?'off':'on';
    const colors=window.IYUN_PALETTE_THEME.make(prefs.customSurface||'');
    root.toggleAttribute('data-ui-custom-theme',!!colors);
    ['bg','panel','hero','ink','muted','line','accent'].forEach(k=>{if(colors)root.style.setProperty('--workspace-theme-'+k,colors[k]);else root.style.removeProperty('--workspace-theme-'+k);});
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
  button('Export layout',()=>{
    const blob=new Blob([JSON.stringify({app:'iyun-workspace',version:1,settings:clean(prefs)},null,2)],{type:'application/json'});
    const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='iyun-layout.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
  const importer=document.createElement('input');importer.type='file';importer.accept='.json,application/json';importer.setAttribute('aria-label','Import workspace layout');
  importer.onchange=async()=>{try{const file=importer.files[0];if(!file||file.size>20000)throw Error('Choose a layout JSON under 20 KB.');const data=JSON.parse(await file.text());if(data?.app!=='iyun-workspace'||data.version!==1||!data.settings||typeof data.settings!=='object')throw Error('Invalid Iyun layout.');prefs=clean(data.settings);apply(true);status.textContent='Layout imported.';}catch(e){status.textContent=e.message;}finally{importer.value='';}};
  label('Import layout',importer);
  button('Reset workspace',()=>{prefs=clean(defaults);apply(true);});section.append(status);
  panel.append(section);
  const pinned=document.createElement('nav');pinned.className='workspace-pinned';pinned.setAttribute('aria-label','Pinned study tools');apps.before(pinned);
  function renderPins(){pinned.replaceChildren();pinned.hidden=!prefs.pins.length;prefs.pins.forEach(id=>{const b=document.createElement('button');b.type='button';b.textContent=labels[id];b.onclick=()=>{const launch=apps.querySelector('[data-workspace-tool="'+id+'"]');if(launch)launch.click();};pinned.append(b);});}
  function apply(save){root.style.setProperty('--workspace-tool-width',prefs.width+'px');root.dataset.workspaceSide=prefs.side;root.dataset.workspaceReading=prefs.reading;root.dataset.workspaceLeading=prefs.leading;root.dataset.workspaceTranslation=prefs.translation;Object.entries(fields).forEach(([k,e])=>e.value=prefs[k]);Object.entries(checks).forEach(([id,c])=>{c.checked=prefs.pins.includes(id);c.disabled=prefs.pins.length>=4&&!c.checked;});renderPins();if(save)try{localStorage.setItem(key,JSON.stringify({...prefs,layouts}));}catch{}}
  const toolPanel=document.getElementById('toolPanel');
  if(toolPanel){
    const grip=document.createElement('button');grip.type='button';grip.className='workspace-resize';grip.setAttribute('aria-label','Resize tool panel with arrow keys or drag');toolPanel.append(grip);
    let start=null;
    grip.onpointerdown=e=>{if(e.button!==0)return;start={x:e.clientX,width:prefs.width};grip.setPointerCapture(e.pointerId);};
    grip.onpointermove=e=>{if(!start)return;prefs.width=Math.max(280,Math.min(560,start.width+(e.clientX-start.x)*(prefs.side==='left'?1:-1)));root.style.setProperty('--workspace-tool-width',prefs.width+'px');range.value=prefs.width;};
    grip.onpointerup=grip.onpointercancel=()=>{if(start){start=null;apply(true);}};
    grip.onkeydown=e=>{if(!['ArrowLeft','ArrowRight'].includes(e.key))return;e.preventDefault();prefs.width=Math.max(280,Math.min(560,prefs.width+(e.key==='ArrowRight'?10:-10)*(prefs.side==='left'?1:-1)));apply(true);};
  }
  showLayouts();apply(false);
})();

/* Personal flowcharts are separate from reviewed annotations. */
(function(){
  'use strict';
  const uid=()=>crypto.randomUUID?crypto.randomUUID():Date.now().toString(36)+Math.random().toString(36).slice(2);
  function cleanNodes(v){
    if(!Array.isArray(v))return [];
    const seen=new Set();
    const nodes=v.filter(x=>x&&Number.isSafeInteger(x.segment)&&x.segment>=0&&typeof x.label==='string').slice(0,40).map((x,i)=>{
      let id=typeof x.id==='string'&&x.id.length<80&&!seen.has(x.id)?x.id:uid();seen.add(id);
      return {id,segment:x.segment,label:x.label.slice(0,160),parent:typeof x.parent==='string'?x.parent:null};
    });
    nodes.forEach(n=>{if(n.parent===n.id||!seen.has(n.parent))n.parent=null;});
    nodes.forEach(n=>{const walked=new Set([n.id]);let at=n;while(at.parent){if(walked.has(at.parent)){n.parent=null;break;}walked.add(at.parent);at=nodes.find(x=>x.id===at.parent);if(!at)break;}});
    return nodes;
  }
  window.IYUN_PERSONAL_FLOW={mount:function(root,opts){
    const section=document.createElement('section');section.className='personal-flow';root.append(section);
    function el(tag,txt){const n=document.createElement(tag);if(txt)n.textContent=txt;return n;}
    function read(){try{const x=JSON.parse(localStorage.getItem(opts.key)||'{}');return x&&typeof x==='object'&&!Array.isArray(x)?x:{};}catch{return {};}}
    let nodes=cleanNodes(read()[opts.ref]);
    function persist(){try{const data=read();Object.defineProperty(data,opts.ref,{value:nodes,enumerable:true,writable:true,configurable:true});localStorage.setItem(opts.key,JSON.stringify(data));status.textContent='Saved.';}catch{status.textContent='Could not save.';}}
    section.append(el('h3','My flowchart'),el('p','Connect passages into a personal argument tree. These are not reviewed annotations.'));
    const label=el('input');label.type='text';label.maxLength=160;label.placeholder='Name this step';label.setAttribute('aria-label','Flowchart step name');
    const status=el('p');status.setAttribute('role','status');
    const list=el('div');list.className='personal-flow-list';
    const parent=el('select');parent.setAttribute('aria-label','Connect new step to');
    function button(parent,txt,fn){const b=el('button',txt);b.type='button';b.onclick=fn;parent.append(b);return b;}
    function option(select,value,txt){const o=el('option',txt);o.value=value;select.append(o);}
    function descendants(id){const ids=new Set([id]);let changed=true;while(changed){changed=false;nodes.forEach(n=>{if(ids.has(n.parent)&&!ids.has(n.id)){ids.add(n.id);changed=true;}});}return ids;}
    section.append(label,parent);
    button(section,'Add current passage',()=>{if(nodes.length>=40){status.textContent='Maximum 40 steps.';return;}const i=opts.current();if(!Number.isSafeInteger(i)||i<0||!opts.text(i))return;nodes.push({id:uid(),segment:i,label:label.value.trim()||'Passage '+(i+1),parent:parent.value||null});label.value='';persist();draw();});
    section.append(list,status);
    function draw(){
      const previous=parent.value;parent.replaceChildren();option(parent,'','Start new branch');nodes.forEach(n=>option(parent,n.id,n.label));if(nodes.some(n=>n.id===previous))parent.value=previous;
      list.replaceChildren();if(!nodes.length)list.append(el('p','No personal steps yet.'));
      function branch(n,depth){
        const group=el('div');group.className='personal-flow-branch';
        const card=el('article');card.className='personal-flow-node';card.dataset.nodeId=n.id;
        const title=el('input');title.type='text';title.maxLength=160;title.value=n.label;title.setAttribute('aria-label','Step title');title.onchange=()=>{n.label=title.value.trim()||'Passage '+(n.segment+1);persist();draw();};
        const grip=el('button','↕ Drag to reorder');grip.type='button';grip.draggable=true;grip.ondragstart=e=>e.dataTransfer.setData('application/x-iyun-flow',n.id);
        card.ondragover=e=>{if(e.dataTransfer.types.includes('application/x-iyun-flow'))e.preventDefault();};
        card.ondrop=e=>{const id=e.dataTransfer.getData('application/x-iyun-flow'),from=nodes.findIndex(x=>x.id===id),to=nodes.indexOf(n);if(from<0||from===to)return;e.preventDefault();const moving=nodes[from];if(moving.parent!==n.parent){status.textContent='Use Connect to change branches.';return;}nodes.splice(to,0,nodes.splice(from,1)[0]);persist();draw();};
        card.append(grip,title);
        const quote=el('p',opts.text(n.segment));quote.dir='auto';card.append(quote);
        const connect=el('select');connect.setAttribute('aria-label','Connect '+n.label+' to');option(connect,'','Root step');const excluded=descendants(n.id);nodes.filter(x=>!excluded.has(x.id)).forEach(x=>option(connect,x.id,x.label));connect.value=n.parent||'';connect.onchange=()=>{n.parent=connect.value||null;persist();draw();};card.append(connect);
        const actions=el('div');actions.className='study-action-row';button(actions,'Open passage',()=>opts.open(n.segment));
        [-1,1].forEach(d=>{const siblings=nodes.filter(x=>x.parent===n.parent),i=siblings.indexOf(n),b=button(actions,d<0?'↑':'↓',()=>{const other=siblings[i+d];if(!other)return;const a=nodes.indexOf(n),b=nodes.indexOf(other);[nodes[a],nodes[b]]=[nodes[b],nodes[a]];persist();draw();});b.disabled=i+d<0||i+d>=siblings.length;b.setAttribute('aria-label','Move step '+(d<0?'up':'down'));});
        button(actions,'Remove',()=>{nodes.forEach(x=>{if(x.parent===n.id)x.parent=n.parent;});nodes=nodes.filter(x=>x!==n);persist();draw();});card.append(actions);group.append(card);
        const children=nodes.filter(x=>x.parent===n.id);if(children.length){const nested=el('div');nested.className='personal-flow-children';children.forEach(x=>nested.append(branch(x,depth+1)));group.append(nested);}return group;
      }nodes.filter(n=>!n.parent).forEach(n=>list.append(branch(n,0)));
    }draw();
  }};
})();

/* A waveform is decoded locally from the selected audio, never uploaded. */
(function(){
  window.IYUN_AUDIO_TIMELINE={mount(root,audio,file,getCues){
    const wrap=document.createElement('div');wrap.className='audio-timeline';
    const canvas=document.createElement('canvas');canvas.width=640;canvas.height=80;canvas.setAttribute('aria-hidden','true');
    const seek=document.createElement('input');seek.type='range';seek.min=0;seek.max=0;seek.step=.1;seek.value=0;seek.disabled=true;seek.setAttribute('aria-label','Audio timeline position');
    const marks=document.createElement('div');marks.className='audio-timeline-cues';
    const status=document.createElement('p');status.className='small';status.textContent='Select an audio file to see its waveform.';
    wrap.append(canvas,seek,marks,status);audio.after(wrap);
    let peaks=[],generation=0,ctx=null,closed=false;
    function draw(){
      if(closed)return;
      const c=canvas.getContext('2d');if(!c)return;c.clearRect(0,0,640,80);c.fillStyle='#739bc5';
      peaks.forEach((v,i)=>{const h=Math.max(2,v*76);c.fillRect(i*4,40-h/2,2,h);});
      const duration=audio.duration;if(Number.isFinite(duration)&&duration>0){c.fillStyle='#2269b3';c.fillRect(audio.currentTime/duration*640,0,2,80);}
      seek.disabled=!(Number.isFinite(duration)&&duration>0);seek.max=seek.disabled?0:duration;seek.value=audio.currentTime||0;
      marks.replaceChildren();if(seek.disabled)return;
      (getCues()||[]).filter(x=>Number.isFinite(x.time)&&x.time>=0&&x.time<=duration).slice(0,200).forEach(x=>{const b=document.createElement('button');b.type='button';b.textContent='•';b.style.left=(x.time/duration*100)+'%';b.setAttribute('aria-label','Seek to '+x.time.toFixed(1)+' seconds');b.onclick=()=>{audio.currentTime=x.time;};marks.append(b);});
    }
    async function decode(){const ticket=++generation;peaks=[];draw();const f=file.files[0];if(!f)return;
      if(f.size>20*1024*1024||!window.AudioContext){status.textContent='Waveform unavailable for this file; timeline and playback still work.';return;}
      status.textContent='Reading waveform…';
      let local;try{local=new AudioContext();ctx=local;const data=await local.decodeAudioData(await f.arrayBuffer());if(closed||ticket!==generation)return;const channel=data.getChannelData(0),n=Math.max(1,Math.floor(channel.length/160));peaks=Array.from({length:160},(_,i)=>{let max=0;const end=Math.min(channel.length,(i+1)*n);for(let j=i*n;j<end;j+=Math.max(1,Math.floor(n/200)))max=Math.max(max,Math.abs(channel[j]));return max;});status.textContent='Waveform · local audio';draw();}catch{if(!closed&&ticket===generation)status.textContent='Waveform unavailable; playback still works.';}finally{if(local&&local.state!=='closed')local.close().catch(()=>{});if(ctx===local)ctx=null;}
    }
    seek.oninput=()=>{if(!seek.disabled)audio.currentTime=Number(seek.value);};
    file.addEventListener('change',decode);audio.addEventListener('loadedmetadata',draw);audio.addEventListener('timeupdate',()=>{if(!seek.disabled)seek.value=audio.currentTime;const c=canvas.getContext('2d');if(c)draw();});
    wrap._cleanup=()=>{closed=true;generation++;if(ctx&&ctx.state!=='closed')ctx.close().catch(()=>{});audio.pause();};
    return {refresh:draw};
  }};
})();

/* Conversation history is only held while this tool is open; each question uses the existing API. */
(function(){
  window.IYUN_GOLEM_LOG={mount(root){
    const log=document.createElement('div');log.className='golem-history';log.setAttribute('aria-label','Questions and answers');
    const clear=document.createElement('button');clear.type='button';clear.textContent='Clear conversation';clear.onclick=()=>log.replaceChildren();root.append(log,clear);
    return {add(q,a){const item=document.createElement('article'),question=document.createElement('strong'),answer=document.createElement('p');question.textContent=q;answer.textContent=a;item.append(question,answer);log.append(item);while(log.children.length>12)log.firstChild.remove();}};
  }};
})();

window.dispatchEvent(new Event('iyun:theme-ready'));
