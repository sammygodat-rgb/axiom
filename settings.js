import {A,esc,go,save,record,notify,uid,activities,masteries,validateCurriculum,defaultData,setCurriculum,download,personalSnapshot} from './core.js';

const colorKeys=['bg','surface','card','text','muted','accent','button','border','progress','graph','map','review','complete'];
const colorLabels=['Primary background','Secondary background','Cards & panels','Primary text','Secondary text','Accent','Buttons','Borders','Progress bars','Graphs','Prerequisite map','Review indicators','Completion indicators'];
const styles=['Modern dashboard','Minimalist academic','Compact checklist','Traditional textbook','Distraction-free study mode'];
const preset=(bg,surface,card,text,muted,accent,border,review,complete)=>({bg,surface,card,text,muted,accent,button:accent,border,progress:accent,graph:accent,map:accent,review,complete});
export const THEMES={
 'Midnight Purple':preset('#101425','#151b30','#1b223b','#f1f3ff','#a6b0ca','#a9a6ff','#313b58','#f2bd74','#65d9aa'),
 'Obsidian':preset('#101112','#18191b','#222325','#f5f5f6','#b2b4b8','#b8c7ff','#383b40','#efc178','#73d7a7'),
 'Deep Ocean':preset('#071d2c','#0e293a','#15364a','#eef8fc','#b0cedb','#5ed5f5','#284b5d','#fbd18a','#5ee5bd'),
 'Forest':preset('#101d18','#182a21','#22382c','#eff9ee','#b1c7b5','#91d5a4','#37523f','#f2c680','#76dda8'),
 'Burgundy':preset('#23131c','#311d29','#402736','#fff5f8','#d1b4c3','#ee9bb6','#624050','#f5bd93','#8adcba'),
 'Nordic':preset('#19222c','#222e3b','#2d3b4a','#f3f7fb','#b2c3d2','#88c4e1','#43556a','#ffd18f','#8fd8b3'),
 'Espresso':preset('#201813','#2e241d','#3d3027','#fff5e9','#d2bdab','#e9b781','#594537','#efd17b','#a5d99e'),
 'Graphite':preset('#1a1b22','#22242d','#2d303b','#f1f2f8','#b8bac9','#b1b8d8','#484b58','#efcb83','#81d4ad'),
 'Amethyst':preset('#21182e','#2c223b','#392b4d','#faf2ff','#cfb9df','#d5a5ef','#554369','#ffd080','#8de2ba'),
 'Emerald':preset('#08231e','#11332b','#1a4337','#eefcf6','#acd4c4','#6fe0b0','#2e6554','#ffce86','#7ff0b6'),
 'Dark Academia':preset('#201f19','#2d2b23','#3a382e','#f5efe0','#c4bda9','#d2bd83','#5b5746','#e7b478','#b6d5a0'),
 'Solarized':preset('#002b36','#073642','#10414c','#eff4e9','#a6c0bd','#8bc6e7','#285968','#eab96d','#9cd18b'),
 'Crimson':preset('#251518','#331e23','#44292e','#fff3f1','#d8b8b8','#f2a39d','#694148','#efcc83','#94dbac'),
 'Indigo':preset('#10162f','#1b2346','#263059','#f0f2ff','#b9c4e9','#9ab0ff','#44547d','#f1c578','#85dabe'),
 'Mocha':preset('#221d20','#30282c','#40353a','#fbf2ed','#d3bbb7','#e2b09d','#654d54','#f2cb8c','#a4d8b7'),
 'Ivory':preset('#f7f3eb','#efe9df','#fffdfa','#292823','#68645c','#6353a5','#d5cec0','#9a5a15','#236e4d'),
 'Paper':preset('#f6f6f3','#e8e9e3','#ffffff','#242827','#606862','#315f79','#d3dad2','#945711','#21654a'),
 'Sage':preset('#e8efe6','#dce7dc','#f8fcf8','#21372e','#4d675d','#29674c','#afc7b7','#8f591c','#1f6c46'),
 'Glacier':preset('#e8f2f8','#dbe9f3','#f9fdff','#21384b','#4b6378','#26688e','#bfd4e4','#985914','#226c53'),
 'Lavender':preset('#f0edf8','#e6e0f2','#fcfaff','#352c46','#6b5e82','#7555b7','#d1c4e4','#8b5218','#266847')
};
const fillTheme=(theme)=>({...THEMES['Midnight Purple'],...theme});
const validColor=v=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v);
const safeColor=(v,fallback)=>validColor(v)?v:fallback;
const copy=x=>JSON.parse(JSON.stringify(x));
const settings=()=>A.data.settings;
const customThemes=()=>settings().customThemes ||= [];
const activeTheme=()=>fillTheme(THEMES[settings().theme] || customThemes().find(t=>t.name===settings().theme)?.colors);
const options=(values,selected)=>values.map(v=>`<option value="${esc(v)}"${v===selected?' selected':''}>${esc(v)}</option>`).join('');
const checked=v=>v?' checked':'';
const field=(label,html)=>`<label class="field"><span>${esc(label)}</span>${html}</label>`;
const input=(name,value,type='text',attrs='')=>`<input type="${type}" name="${name}" value="${esc(value??'')}" ${attrs}>`;
const rows=(text)=>String(text||'').split('\n').map(s=>s.trim()).filter(Boolean);
const select=(name,vals,current)=>`<select name="${name}">${options(vals,current)}</select>`;
const card=(title,body)=>`<section class="card stack"><h2>${esc(title)}</h2>${body}</section>`;
const prefix=()=>A.curriculum.id+':';
function msg(error){notify(error instanceof Error?error.message:String(error));}
function contrast(a,b){
  if(!validColor(a)||!validColor(b))return 0;
  const lum=v=>[1,3,5].map(i=>parseInt(v.slice(i,i+2),16)/255).map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4).reduce((s,n,i)=>s+n*[.2126,.7152,.0722][i],0);
  const x=lum(a),y=lum(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);
}
export function applyAppearance(){
 const s=settings(), base=activeTheme(), overrides=s.appearance||{}, theme=fillTheme({...base,...(overrides.colors||{})}), r=document.documentElement;
 for(const k of colorKeys) r.style.setProperty('--'+k,safeColor(theme[k],THEMES['Midnight Purple'][k]));
 r.style.setProperty('--button-text',contrast(theme.button,'#ffffff')>=contrast(theme.button,'#101218')?'#ffffff':'#101218');
 const numeric=(k,fallback,min,max)=>Math.max(min,Math.min(max,(Number.isFinite(Number(overrides[k]??fallback))?Number(overrides[k]??fallback):fallback)));
 r.style.setProperty('--font-size',numeric('fontSize',16,14,22)+'px');
 r.style.setProperty('--radius',numeric('radius',16,0,28)+'px');
 r.style.setProperty('--density',numeric('density',1,.75,1.4));
 const motion=Math.max(0,Math.min(1,Number(overrides.motion??1)||0));r.style.setProperty('--motion',motion);r.dataset.motion=motion===0?'off':'on';
 r.dataset.interfaceStyle=styles.includes(s.style)?s.style:styles[0];
 r.style.colorScheme=contrast(theme.bg,'#ffffff')>contrast(theme.bg,'#101218')?'dark':'light';
 document.querySelector('meta[name="theme-color"]')?.setAttribute('content',theme.bg);
}
function themePreview(name,colors,selected){
 const t=fillTheme(colors);
 return `<button type="button" class="axiom-theme${selected?' active':''}" data-theme="${esc(name)}" style="--preview-bg:${safeColor(t.bg,'#101425')};--preview-card:${safeColor(t.card,'#1b223b')};--preview-accent:${safeColor(t.accent,'#a9a6ff')};--preview-text:${safeColor(t.text,'#f1f3ff')};--preview-muted:${safeColor(t.muted,'#a6b0ca')}"><span class="theme-mini"><i></i><b></b><em></em></span><strong>${esc(name)}</strong>${selected?'<small>Selected</small>':''}</button>`;
}
function checkContrast(colors){
 const low=[['Primary text / card','text','card'],['Secondary text / card','muted','card'],['Primary text / background','text','bg'],['Accent / panel','accent','card']].map(([name,x,y])=>({name,ratio:contrast(colors[x],colors[y])})).filter(x=>x.ratio<4.5);
 return low.length?'Contrast warning: '+low.map(x=>x.name+' '+x.ratio.toFixed(2)+':1').join(' · ')+'. Aim for 4.5:1 for normal text.':'Text and accent contrast meet 4.5:1 on tested surfaces.';
}
const allCurricula=()=>[A.data.curricula.find(c=>c.id===A.builtin.id)||A.builtin,...A.data.curricula.filter(c=>c.id!==A.builtin.id)];
function curriculumFile(c){download(c.id+'.json',JSON.stringify(c,null,2),'application/json');}
function ensureCurriculum(c){
 const errors=validateCurriculum(c);
 if(errors.length)throw new Error('Invalid curriculum: '+errors.slice(0,8).join('; '));
 return c;
}
function replaceCurriculum(c){
 const previous=[...A.data.curricula],previousId=A.data.activeCurriculum;
 const index=A.data.curricula.findIndex(x=>x.id===c.id);
 if(index===-1)A.data.curricula.push(c);else A.data.curricula[index]=c;
 setCurriculum(c.id);if(!save()){A.data.curricula=previous;setCurriculum(previousId);throw new Error('Unable to save curriculum. Local storage may be full or unavailable.');}
}
export function validateBackup(o){
 if(!o||typeof o!=='object'||Array.isArray(o)||o.version!==1||!o.records||Array.isArray(o.records)||!o.settings||typeof o.settings!=='object')throw new Error('Expected a version 1 Axiom backup.');
 for(const k of ['logs','bookmarks','calendar','reflections','curricula'])if(!Array.isArray(o[k]))throw new Error('Missing or invalid '+k);
 const seen=new Set();
 for(const c of o.curricula){ensureCurriculum(c);if(seen.has(c.id))throw new Error('Duplicate curriculum ID '+c.id);seen.add(c.id);}
 if(o.activeCurriculum!==A.builtin.id&&!seen.has(o.activeCurriculum))throw new Error('Selected curriculum does not exist.');
 for(const [key,r] of Object.entries(o.records)){
   if(!key.includes(':')||!r||typeof r!=='object'||Array.isArray(r))throw new Error('Invalid session record '+key);
   if('complete' in r&&typeof r.complete!=='boolean')throw new Error('Invalid completion '+key);
   if('mastery' in r&&!masteries.includes(r.mastery))throw new Error('Invalid mastery '+key);
   if('difficulty' in r&&(!Number.isInteger(r.difficulty)||r.difficulty<0||r.difficulty>5))throw new Error('Invalid difficulty '+key);
   for(const k of ['notes','reviews','assessments','mistakes','difficultyHistory','masteryHistory']){
    if(k in r&&!Array.isArray(r[k]))throw new Error('Invalid '+k+' for '+key);
    const ids=new Set();for(const x of r[k]||[]){
     if(!x||typeof x!=='object'||Array.isArray(x))throw new Error('Malformed '+k+' for '+key);
     if(x.id&&ids.has(x.id))throw new Error('Duplicate '+k+' ID '+x.id);if(x.id)ids.add(x.id);
    }
   }
   if('checks' in r&&(!r.checks||typeof r.checks!=='object'||Array.isArray(r.checks)))throw new Error('Invalid checklist '+key);
 }
 for(const k of ['logs','calendar','bookmarks','reflections']){
  const ids=new Set();for(const x of o[k]){if(!x||typeof x!=='object'||Array.isArray(x))throw new Error('Invalid '+k+' entry');if(x.id&&ids.has(x.id))throw new Error('Duplicate '+k+' ID '+x.id);if(x.id)ids.add(x.id);}
 }
 for(const x of o.logs)if(typeof x.id!=='string'||typeof x.date!=='string'||!Number.isFinite(x.minutes)||x.minutes<=0||!activities.includes(x.activity))throw new Error('Malformed time log.');
 if(o.timer!==null&&(!o.timer||typeof o.timer!=='object'||typeof o.timer.id!=='string'||!Number.isFinite(o.timer.elapsedMs)||o.timer.elapsedMs<0||!(o.timer.runningSince===null||Number.isFinite(o.timer.runningSince))))throw new Error('Invalid timer');
 if(!Number.isFinite(o.settings.dailyGoal)||o.settings.dailyGoal<0||!Number.isFinite(o.settings.weeklyGoal)||o.settings.weeklyGoal<0)throw new Error('Invalid study goals.');
 if(o.settings.days&&(!Array.isArray(o.settings.days)||o.settings.days.some(d=>!Number.isInteger(d)||d<0||d>6)))throw new Error('Invalid study days.');
 if(o.settings.customThemes&&!Array.isArray(o.settings.customThemes))throw new Error('Invalid custom themes.');
 for(const t of o.settings.customThemes||[])if(!t?.name||!t.colors||colorKeys.some(k=>!validColor(t.colors[k])))throw new Error('Malformed custom theme.');
 return o;
}
function csv(name,headers,data){
 const quote=v=>{let a=String(v??'');if(/^[=+@\-\t\r]/.test(a))a="'"+a;return '"'+a.replace(/"/g,'""')+'"';};
 download(name, '\ufeff'+[headers,...data].map(row=>row.map(quote).join(',')).join('\r\n'),'text/csv;charset=utf-8');
}
let tab='General', editDraft=null, selectedSubject='',selectedModule='',selectedSession='', draftPathway='';
const draftSession=()=>editDraft.sessions.find(x=>x.id===selectedSession);
const draftSubject=()=>editDraft.subjects.find(x=>x.id===selectedSubject);
const uniqueID=(list,id)=>{if(!/^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/.test(id))throw new Error('IDs must use letters, numbers, dashes, or underscores.');if(list.some(x=>x.id===id))throw new Error('ID already exists.');return id;};
function formData(form){return Object.fromEntries(new FormData(form));}
function blankCurriculum(id,name){return {id,name,description:'',subjects:[],sessions:[],pathways:[]};}
function openDraft(c){editDraft=copy(c);selectedSubject=c.subjects[0]?.id||'';selectedModule=c.subjects[0]?.modules?.[0]?.id||'';selectedSession=c.sessions[0]?.id||'';}
function editorHTML(){
 if(!editDraft)return '';
 const c=editDraft,sub=draftSubject(),session=draftSession(),mod=sub?.modules?.find(m=>m.id===selectedModule);
 const ids=c.subjects.map(x=>x.id), mods=sub?.modules?.map(x=>x.id)||[], sess=c.sessions.map(x=>x.id);
 const req=JSON.stringify(session?.prerequisites||[],null,2);
 return `<section class="card stack"><h2>Edit curriculum draft</h2><p class="muted">Changes are not saved until you choose Save draft. Existing session IDs cannot be renamed in the field editor, preserving study history.</p>
 <form id="curr-meta" class="stack"><div class="settings-two">${field('Curriculum ID',input('id',c.id,'text','readonly'))}${field('Name',input('name',c.name))}</div>${field('Description',`<textarea name="description">${esc(c.description||'')}</textarea>`)}<button class="btn">Update name & description in draft</button></form>
 <hr><h3>Subjects & modules</h3><div class="settings-two">${field('Subject',`<select id="draft-subject">${options(ids,selectedSubject)}</select>`)}${field('Module',`<select id="draft-module">${options(mods,selectedModule)}</select>`)}</div>
 ${sub?`<form id="edit-subject" class="stack">${field('Subject name',input('name',sub.name))}${field('Subject description',`<textarea name="description">${esc(sub.description||'')}</textarea>`)}<button class="btn">Update subject</button></form>`:''}
 ${mod?`<form id="edit-module" class="stack">${field('Module name',input('name',mod.name))}${field('Module description',`<textarea name="description">${esc(mod.description||'')}</textarea>`)}<button class="btn">Update module</button></form>`:''}
 <details><summary>Add subject or module</summary><form id="add-subject" class="stack">${field('New subject ID',input('id','','text','required'))}${field('Subject name',input('name','','text','required'))}<button class="btn">Add subject</button></form>${sub?`<form id="add-module" class="stack">${field('New module ID (within '+sub.id+')',input('id','','text','required'))}${field('Module name',input('name','','text','required'))}<button class="btn">Add module</button></form>`:''}</details>
 <hr><h3>Sessions</h3>${field('Selected session',`<select id="draft-session">${options(sess,selectedSession)}</select>`)}
 ${session?`<form id="edit-session" class="stack"><div class="settings-two">${field('ID',input('id',session.id,'text','readonly'))}${field('Planned minutes',input('minutes',session.minutes,'number','min="1" max="1440" required'))}</div>${field('Title',input('title',session.title,'text','required'))}${field('Subject / module',`<select name="location">${c.subjects.flatMap(s=>s.modules.map(m=>`<option value="${esc(s.id+'|'+m.id)}"${s.id===session.subject&&m.id===session.module?' selected':''}>${esc(s.name+' / '+m.name)}</option>`)).join('')}</select>`)}
 ${[['objectives','Objectives'],['source','Lesson & textbook references'],['practice','Practice / assessment'],['prereqText','Prerequisite knowledge']].map(([k,label])=>field(label,`<textarea name="${k}">${esc(session[k]||'')}</textarea>`)).join('')}
 ${field('Prerequisite edges (JSON; documented or inferred)',`<textarea name="prerequisites" spellcheck="false">${esc(req)}</textarea>`)}
 ${field('Resource links (JSON, title/url)',`<textarea name="resources" spellcheck="false">${esc(JSON.stringify(session.resources||[],null,2))}</textarea>`)}
 ${field('Checklist (JSON, stable ID and text)',`<textarea name="tasks" spellcheck="false">${esc(JSON.stringify(session.tasks||[],null,2))}</textarea>`)}
 <button class="btn">Update session</button></form><div class="row"><button data-action="move-up" class="btn" type="button">↑ Move earlier</button><button data-action="move-down" class="btn" type="button">↓ Move later</button></div>`:''}
 ${sub&&mod?`<details><summary>Add session</summary><form id="add-session" class="stack">${field('Session ID',input('id','','text','required'))}${field('Title',input('title','','text','required'))}${field('Duration (minutes)',input('minutes',60,'number','min="1" max="1440" required'))}<p class="muted">Adds to ${esc(sub.name)} / ${esc(mod.name)}.</p><button class="btn">Add session</button></form></details>`:''}
 <hr><h3>Custom pathways</h3><p class="muted">${(c.pathways||[]).length} configured. Create an ordered pathway using existing IDs.</p><form id="add-pathway" class="stack">${field('Pathway ID',input('id','','text','required'))}${field('Name',input('name','','text','required'))}${field('Ordered session IDs (one per line)',`<textarea name="ids" required></textarea>`)}<button class="btn">Add pathway</button></form>
 <details><summary>Advanced JSON editor</summary><p class="muted">This exposes the complete curriculum, including source notes and pathways. Validate before applying.</p><form id="draft-json" class="stack"><textarea name="json" rows="12" spellcheck="false">${esc(JSON.stringify(c,null,2))}</textarea><button class="btn">Validate & load JSON into draft</button></form></details>
 <div class="row"><button data-action="save-draft" class="primary btn">Save draft</button><button data-action="cancel-draft" class="btn">Discard draft</button></div></section>`;
}
function curriculaHTML(){
 return card('Curricula',`<p class="muted">Your built-in curriculum is preserved. Changes are saved as a local override; historical records keep their session IDs.</p>
 <div class="stack">${allCurricula().map(c=>`<div class="settings-curriculum"><div><strong>${esc(c.name)}</strong><div class="muted">${c.sessions.length} sessions · ${c.subjects.length} subjects${c.archived?' · Archived':''}${c.id===A.curriculum.id?' · Active':''}</div></div><div class="row settings-controls"><button class="btn" data-switch="${esc(c.id)}">Switch</button><button class="btn" data-edit="${esc(c.id)}">Edit</button><button class="btn" data-export-curr="${esc(c.id)}">Export</button>${c.id!==A.builtin.id?`<button class="btn" data-archive="${esc(c.id)}">${c.archived?'Unarchive':'Archive'}</button>`:''}</div></div>`).join('')}</div>
 <details><summary>Create a curriculum</summary><form id="create-curr" class="stack">${field('Stable unique ID',input('id','','text','required'))}${field('Curriculum name',input('name','','text','required'))}<button class="btn">Create editable draft</button></form></details>
 <details><summary>Import curriculum JSON</summary><form id="import-curr" class="stack"><input type="file" id="curr-file" accept=".json,application/json"><textarea name="json" rows="5" placeholder="Or paste curriculum JSON" spellcheck="false"></textarea><button class="btn">Validate and open draft</button></form><p class="muted">An import with an existing curriculum ID requires explicit confirmation; existing session history will be preserved. Choose a new ID for an independent copy.</p></details>`)+editorHTML();
}
function generalHTML(){
 const s=settings();
 return card('Study goals',`<form id="settings-goals" class="stack"><div class="settings-two">${field('Daily target (minutes)',input('dailyGoal',s.dailyGoal,'number','min="0" max="1440" required'))}${field('Weekly target (minutes)',input('weeklyGoal',s.weeklyGoal,'number','min="0" max="10080" required'))}</div><h3>Available study days</h3><div class="settings-days">${['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map((v,i)=>`<label><input type="checkbox" name="day" value="${i}"${checked(s.days?.includes(i))}>${v}</label>`).join('')}</div><h3>Subject priorities</h3><div class="settings-priorities">${A.curriculum.subjects.map(x=>`<label><input type="checkbox" name="priority" value="${esc(x.id)}"${checked(s.priorities?.includes(x.id))}>${esc(x.name)}</label>`).join('')}</div><label class="row"><input type="checkbox" name="career"${checked(s.career)}> Prioritize the career exploration pathway</label><button class="btn primary">Save goals & priorities</button></form>`)+card('ChatGPT tutoring',`<form id="settings-tutor" class="stack"><p class="muted">These optional instructions are appended to generated prompts. Axiom does not communicate with ChatGPT automatically.</p><textarea name="instructions" rows="6" placeholder="Additional tutoring preferences…">${esc(s.tutorInstructions||'')}</textarea><button class="btn">Save tutoring instructions</button></form>`)+card('Academic workspace',`<div class="settings-shortcuts">${[['map','Prerequisite map'],['history','Study history'],['calendar','Calendar'],['journal','Notes & mistake journal'],['career','Career reflections'],['bookmarks','Bookmarks']].map(([v,n])=>`<button class="btn" data-go="${v}">${n}</button>`).join('')}</div>`);
}
function appearanceHTML(){
 const s=settings(),t=activeTheme(),o=s.appearance||{},c={...t,...o.colors};
 return card('Theme presets',`<p class="muted">Choose from twenty curated palettes, or save your own custom theme.</p><div class="settings-themes">${Object.entries(THEMES).map(([n,p])=>themePreview(n,p,n===s.theme)).join('')}${customThemes().map(x=>themePreview(x.name,x.colors,x.name===s.theme)).join('')}</div>`)+card('Interface style',`<div class="settings-styles">${styles.map(v=>`<button class="btn ${v===s.style?'selected-style':''}" data-style="${esc(v)}">${esc(v)}</button>`).join('')}</div>`)+card('Custom appearance',`<form id="custom-theme" class="stack"><div class="settings-colors">${colorKeys.map((k,i)=>`<label class="settings-color"><span>${colorLabels[i]}</span><input type="color" name="${k}" value="${safeColor(c[k],t[k])}"></label>`).join('')}</div>
 <div id="contrast-result" class="muted" role="status">${esc(checkContrast(c))}</div>
 <div class="settings-two">${field('Font size (px)',input('fontSize',o.fontSize??16,'number','min="14" max="22" step="1"'))}${field('Corner roundness (px)',input('radius',o.radius??16,'number','min="0" max="28" step="1"'))}${field('Density',input('density',o.density??1,'number','min=".75" max="1.4" step=".05"'))}${field('Animation intensity',input('motion',o.motion??1,'number','min="0" max="1" step=".1"'))}</div>
 ${field('Custom theme name',input('name',customThemes().some(x=>x.name===s.theme)?s.theme:'','text','placeholder="Name your theme" maxlength="60"'))}
 <div class="row settings-controls"><button type="button" class="btn" data-action="preview">Preview & apply adjustments</button><button type="submit" class="btn primary">Save named theme</button></div>
 </form>
 ${customThemes().some(x=>x.name===s.theme)?`<div class="row settings-controls"><button class="btn" data-action="duplicate-theme">Duplicate</button><button class="btn" data-action="export-theme">Export theme</button><button class="btn" data-action="delete-theme">Delete theme</button></div>`:''}
 <details><summary>Import a custom theme</summary><form id="import-theme" class="stack"><textarea name="json" placeholder="Paste Axiom theme JSON" spellcheck="false" required></textarea><button class="btn">Import theme</button></form></details>
 <button class="btn" data-action="reset-appearance">Restore default appearance</button>`);
}
function dataHTML(){
 const bytes=new Blob([JSON.stringify(A.data)]).size, cap=5*1024*1024;
 return card('Your data stays on this device',`<p>Personal study records, notes, settings and imported curricula are stored locally unless you explicitly enable optional Firebase synchronization. Browser data removal or a device change can erase records unless you export a backup.</p><div class="settings-storage"><strong>${(bytes/1024).toFixed(1)} KB stored</strong><progress max="${cap}" value="${bytes}"></progress><small class="muted">Approximate serialized data size, against a typical 5 MB allowance. Browser quotas differ.</small></div><button class="btn primary" data-action="backup">Export complete backup (.json)</button><button class="btn" data-go="cloud">Optional cloud synchronization</button>
 <form id="restore-backup" class="stack"><h3>Restore backup</h3><input type="file" id="backup-file" accept=".json,application/json" required><button class="btn">Validate backup and preview</button></form><p class="muted">Restore replaces personal records only after validation and explicit confirmation. Current records are not merged automatically.</p>`)+card('CSV exports',`<button class="btn" data-action="csv-logs">Study-time records</button><button class="btn" data-action="csv-assessments">Assessment attempts</button><button class="btn" data-action="csv-progress">Curriculum progress</button>`);
}
export function renderSettings(root){
 root.innerHTML=`<div class="settings-page stack"><header><span class="muted">YOUR WORKSPACE</span><h1>Settings</h1><p class="muted">Customize Axiom and manage your data.</p><button class="btn" data-go="cloud">Cloud synchronization</button></header><div class="settings-tabs" role="group" aria-label="Settings categories">${['General','Appearance','Curricula','Data'].map(n=>`<button class="btn ${n===tab?'active':''}" data-tab="${n}" aria-pressed="${n===tab}">${n}</button>`).join('')}</div>${tab==='General'?generalHTML():tab==='Appearance'?appearanceHTML():tab==='Curricula'?curriculaHTML():dataHTML()}</div>`;
 const refresh=()=>renderSettings(root), on=(id,fn)=>root.querySelector('#'+id)?.addEventListener('submit',async e=>{e.preventDefault();try{await fn(e.target);refresh();}catch(err){msg(err);}});
 root.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{tab=b.dataset.tab;refresh()});
 root.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>go(b.dataset.go));
 root.querySelectorAll('[data-theme]').forEach(b=>b.onclick=()=>{settings().theme=b.dataset.theme;settings().appearance=copy(customThemes().find(t=>t.name===b.dataset.theme)?.appearance||{});applyAppearance();save();refresh()});
 root.querySelectorAll('[data-style]').forEach(b=>b.onclick=()=>{settings().style=b.dataset.style;applyAppearance();save();refresh()});
 root.querySelectorAll('[data-switch]').forEach(b=>b.onclick=()=>{setCurriculum(b.dataset.switch);save();refresh()});
 root.querySelectorAll('[data-export-curr]').forEach(b=>b.onclick=()=>curriculumFile(allCurricula().find(c=>c.id===b.dataset.exportCurr)));
 root.querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>{openDraft(allCurricula().find(c=>c.id===b.dataset.edit));refresh()});
 root.querySelectorAll('[data-archive]').forEach(b=>b.onclick=()=>{const c=A.data.curricula.find(c=>c.id===b.dataset.archive);if(c){if(!c.archived&&!confirm('Archive this curriculum? Study records remain available.'))return;c.archived=!c.archived;save();refresh();}});
 on('settings-goals',f=>{const fd=new FormData(f),s=settings();s.dailyGoal=Number(fd.get('dailyGoal'));s.weeklyGoal=Number(fd.get('weeklyGoal'));s.days=fd.getAll('day').map(Number);s.priorities=fd.getAll('priority');s.career=fd.has('career');save();notify('Study goals saved.');});
 on('settings-tutor',f=>{settings().tutorInstructions=formData(f).instructions.trim();save();notify('Tutoring instructions saved.');});
 const form=root.querySelector('#custom-theme');
 function themeFromForm(){const data=formData(form), colors=Object.fromEntries(colorKeys.map(k=>[k,data[k]]));if(colorKeys.some(k=>!validColor(colors[k])))throw new Error('Invalid color.'); const appearance=Object.fromEntries(['fontSize','radius','density','motion'].map(k=>[k,Number(data[k])]));
 return {name:data.name.trim(),colors,appearance};}
 form?.addEventListener('input',()=>{root.querySelector('#contrast-result').textContent=checkContrast(themeFromForm().colors);});
 on('custom-theme',()=>{const t=themeFromForm();if(!t.name)throw new Error('Name your custom theme.');if(THEMES[t.name])throw new Error('Choose a name different from a built-in theme.');const i=customThemes().findIndex(x=>x.name===t.name);if(i>=0&&settings().theme!==t.name&&!confirm('Replace existing theme '+t.name+'?'))return; if(i>=0)customThemes()[i]=t;else customThemes().push(t);settings().theme=t.name;settings().appearance=t.appearance;applyAppearance();save();notify('Theme saved.');});
 on('import-theme',f=>{const t=JSON.parse(formData(f).json);if(!t.name||THEMES[t.name]||customThemes().some(x=>x.name===t.name)||colorKeys.some(k=>!validColor(t.colors?.[k])))throw new Error('Theme name must be unique and all 13 colors must be valid hexadecimal colors.');customThemes().push(t);settings().theme=t.name;settings().appearance=t.appearance||{};save();applyAppearance();});
 on('create-curr',f=>{const d=formData(f),id=uniqueID(allCurricula(),d.id.trim());openDraft(blankCurriculum(id,d.name.trim()));});
 on('import-curr',async f=>{const file=root.querySelector('#curr-file').files[0],c=ensureCurriculum(JSON.parse(file?await file.text():formData(f).json));if(allCurricula().some(x=>x.id===c.id)&&!confirm('This curriculum ID exists. Open an editable imported draft? No data changes until Save draft.'))return;openDraft(c);});
 on('curr-meta',f=>{const d=formData(f);if(!d.name.trim())throw new Error('Name is required.');editDraft.name=d.name;editDraft.description=d.description;});
 root.querySelector('#draft-subject')?.addEventListener('change',e=>{selectedSubject=e.target.value;selectedModule=draftSubject()?.modules?.[0]?.id||'';refresh()});
 root.querySelector('#draft-module')?.addEventListener('change',e=>{selectedModule=e.target.value;refresh()});
 root.querySelector('#draft-session')?.addEventListener('change',e=>{selectedSession=e.target.value;refresh()});
 on('edit-subject',f=>Object.assign(draftSubject(),formData(f)));
 on('edit-module',f=>Object.assign(draftSubject().modules.find(x=>x.id===selectedModule),formData(f)));
 on('add-subject',f=>{const d=formData(f),id=uniqueID(editDraft.subjects,d.id.trim());editDraft.subjects.push({id,name:d.name,description:'',modules:[]});selectedSubject=id;selectedModule='';});
 on('add-module',f=>{const d=formData(f),id=uniqueID(draftSubject().modules,d.id.trim());draftSubject().modules.push({id,name:d.name,description:''});selectedModule=id;});
 on('add-session',f=>{const d=formData(f),id=uniqueID(editDraft.sessions,d.id.trim());editDraft.sessions.push({id,title:d.title,subject:selectedSubject,module:selectedModule,minutes:Number(d.minutes),objectives:'',source:'',practice:'',prereqText:'',prerequisites:[],resources:[],tasks:[],raw:'',pathwayStage:null});selectedSession=id;});
 on('edit-session',f=>{const d=formData(f),s=draftSession(),[subject,module]=d.location.split('|');const updated={...s,title:d.title,subject,module,minutes:Number(d.minutes),objectives:d.objectives,source:d.source,practice:d.practice,prereqText:d.prereqText,prerequisites:JSON.parse(d.prerequisites),resources:JSON.parse(d.resources),tasks:JSON.parse(d.tasks)};updated.raw=`${updated.title}\nObjectives/skills: ${updated.objectives}\nSource: ${updated.source}\nPractice: ${updated.practice}\nPrereq: ${updated.prereqText}`;const temp=copy(editDraft);temp.sessions[temp.sessions.findIndex(x=>x.id===s.id)]=updated;ensureCurriculum(temp);Object.assign(s,updated);});
 on('add-pathway',f=>{const d=formData(f),ids=rows(d.ids),list=editDraft.pathways||=[];if(ids.length!==new Set(ids).size||ids.some(id=>!editDraft.sessions.some(s=>s.id===id)))throw new Error('Enter unique existing session IDs.');list.push({id:uniqueID(list,d.id.trim()),name:d.name,sessionIds:ids,description:'Custom pathway',stages:[]});});
 on('draft-json',f=>{const c=ensureCurriculum(JSON.parse(formData(f).json));if(c.id!==editDraft.id)throw new Error('Do not change the ID in an existing draft. Use Import curriculum instead.');openDraft(c);});
 on('restore-backup',async()=>{const file=root.querySelector('#backup-file').files[0],o=validateBackup(JSON.parse(await file.text()));const count=Object.keys(o.records).length;if(!confirm(`Restore backup? Preview: ${count} session records, ${o.logs.length} time records, ${o.curricula.length} local curricula, ${o.calendar.length} calendar entries. This will REPLACE the personal data currently on this device. Export first if needed.`))return;const empty=defaultData(),previous=A.data;A.data={...empty,...o,settings:{...empty.settings,...o.settings}};setCurriculum(A.data.activeCurriculum);if(!save()){A.data=previous;setCurriculum(previous.activeCurriculum);throw new Error('Restoration could not be saved; the earlier records remain unchanged.');}applyAppearance();notify('Backup restored.');});
 root.querySelectorAll('[data-action]').forEach(b=>b.onclick=()=>{try{
 const a=b.dataset.action,s=settings();
 if(a==='preview'){const t=themeFromForm();s.appearance={...t.appearance,colors:t.colors};applyAppearance();save();notify('Appearance adjustments applied.');}
 if(a==='reset-appearance'){if(!confirm('Restore default palette, style, and appearance adjustments? Saved custom themes are kept.'))return;s.theme='Midnight Purple';s.appearance={};s.style=styles[0];applyAppearance();save();refresh();}
 if(a==='duplicate-theme'){const t=copy(customThemes().find(x=>x.name===s.theme));let n=2,name=t.name+' copy';while(customThemes().some(x=>x.name===name))name=t.name+' copy '+n++;t.name=name;customThemes().push(t);s.theme=name;save();refresh();}
 if(a==='export-theme'){const t=customThemes().find(x=>x.name===s.theme);download('axiom-theme.json',JSON.stringify(t,null,2),'application/json');}
 if(a==='delete-theme'){if(!confirm('Delete this custom theme?'))return;s.customThemes=customThemes().filter(x=>x.name!==s.theme);s.theme='Midnight Purple';s.appearance={};applyAppearance();save();refresh();}
 if(a==='backup')download('axiom-backup-'+new Date().toISOString().slice(0,10)+'.json',JSON.stringify(personalSnapshot(),null,2),'application/json');
 if(a==='csv-logs')csv('axiom-study-time.csv',['ID','Date','Curriculum','Session','Minutes','Activity','Notes'],A.data.logs.map(l=>[l.id,l.date,l.curriculumId,l.sessionId,l.minutes,l.activity,l.notes]));
 if(a==='csv-assessments')csv('axiom-assessments.csv',['Curriculum/session','Name','Date','Score','Maximum','Percent','Difficulty','Time','Missed','Weaknesses','Notes'],Object.entries(A.data.records).flatMap(([k,r])=>(r.assessments||[]).map(x=>[k,x.name,x.date,x.score,x.maxScore??x.max,x.percentage??(x.maxScore?100*x.score/x.maxScore:''),x.difficulty,x.minutes??x.time,x.missed??x.questionsMissed,x.weakConcepts??x.weaknesses??x.concepts,x.notes])));
 if(a==='csv-progress')csv('axiom-progress.csv',['Curriculum','Session','Subject','Title','Planned minutes','Completed','Mastery','Difficulty','Review date','Review flag'],allCurricula().flatMap(c=>c.sessions.map(s=>{const r=A.data.records[c.id+':'+s.id]||{};return [c.id,s.id,s.subject,s.title,s.minutes,!!r.complete,r.mastery||'Not started',r.difficulty||'',r.reviewDate||'',!!r.reviewFlag]})));
 if(a==='move-up'||a==='move-down'){const i=editDraft.sessions.findIndex(x=>x.id===selectedSession),j=i+(a==='move-up'?-1:1);if(j>=0&&j<editDraft.sessions.length)[editDraft.sessions[i],editDraft.sessions[j]]=[editDraft.sessions[j],editDraft.sessions[i]];refresh();}
 if(a==='save-draft'){ensureCurriculum(editDraft);const previous=allCurricula().find(c=>c.id===editDraft.id);if(previous&&!confirm('Save changes to '+previous.name+'? Existing study records are kept.'))return;if(previous&&previous.sessions.some(x=>!editDraft.sessions.some(s=>s.id===x.id))&&!confirm('Some session IDs are absent from the new draft. Their records remain stored but will be inaccessible until those IDs are restored. Continue?'))return;replaceCurriculum(editDraft);editDraft=null;notify('Curriculum saved.');refresh();}
 if(a==='cancel-draft'){if(confirm('Discard all unsaved changes to this draft?')){editDraft=null;refresh();}}
 }catch(err){msg(err);}});
}
