import {A,esc,go,save,setCurriculum,notify,modal,personalSnapshot} from './core.js';
import {validateBackup,applyAppearance} from './settings.js';
import {syncRemote,mergeSnapshots,resolveConflicts} from './sync.js';

const AUTH_KEY='axiom.cloud.authentication.v1';
const DB='axiom-cloud-sync-v1';
const blank=()=>({version:1,config:null,auth:null,binding:null,enabled:false,autoSync:true,lastSync:null,lastRevision:null,resetBaseline:false});
const clone=v=>JSON.parse(JSON.stringify(v));
const canonical=v=>{
 if(Array.isArray(v))return '['+v.map(canonical).join(',')+']';
 if(v&&typeof v==='object')return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}';
 return JSON.stringify(v);
};
let cloud=blank(),busy=false,authBusy=false,applying=false,timer=null,poll=null,lastPrompt=null,pending=false,storageWarning='',status='Local-only mode',statusType='neutral',dbPromise=null,initialized=false,lastApplied='';
let memoryBaseline=new Map();
const identity=()=>cloud.auth&&cloud.config?cloud.config.projectId+':'+cloud.auth.uid:'';
const currentSnapshot=()=>clone({...personalSnapshot(),timer:null});
const supported=()=>globalThis.isSecureContext===true&&['https:','http:'].includes(location.protocol);
const updateStatus=(text,type='neutral')=>{status=text;statusType=type;updateCloudStatus()};
const persist=()=>{try{localStorage.setItem(AUTH_KEY,JSON.stringify(cloud));return true}catch{storageWarning='Authentication preferences could not be persisted. You may need to sign in again after closing.';return false}};
function safeLoad(){
 try{const raw=localStorage.getItem(AUTH_KEY);if(!raw)return;const obj=JSON.parse(raw);if(obj.version!==1)return;cloud={...blank(),...obj};if(cloud.auth&&(!cloud.config||typeof cloud.auth.uid!=='string'||typeof cloud.auth.refreshToken!=='string')){cloud.auth=null;cloud.enabled=false}}
 catch{storageWarning='Saved account preferences are unavailable. Local study data remains separate.'}
}
const field=(label,type,name,attrs='',value='')=>`<label class="field"><span>${esc(label)}</span><input type="${type}" name="${name}" value="${esc(value)}" ${attrs}></label>`;
const label=(v)=>v?' checked':'';
function networkError(e){
 const code=String(e?.message||e||'Error').replace(/[\r\n]+/g,' ').slice(0,300);
 const known={
 EMAIL_EXISTS:'That email already has an account in this Firebase project. Sign in instead.',
 INVALID_LOGIN_CREDENTIALS:'The email or password is invalid.',
 INVALID_PASSWORD:'The email or password is invalid.',
 EMAIL_NOT_FOUND:'The email or password is invalid.',
 OPERATION_NOT_ALLOWED:'Email/password authentication is not enabled in the Firebase project.',
 USER_DISABLED:'This account has been disabled.',
 TOO_MANY_ATTEMPTS_TRY_LATER:'Too many attempts; try again later.',
 TOKEN_EXPIRED:'Your session has expired. Sign out and sign in again.',
 INVALID_REFRESH_TOKEN:'Your session has expired. Sign out and sign in again.',
 API_KEY_INVALID:'The Firebase Web API key is invalid.',
 INVALID_API_KEY:'The Firebase Web API key is invalid.',
 PERMISSION_DENIED:'Firestore rejected permission. Confirm that the database and private per-user security rules are configured.',
 UNAUTHENTICATED:'Authentication expired. Sign out and sign in again.'
 };
 for(const [k,m] of Object.entries(known))if(code.includes(k))return m;
 if(/weak_password/i.test(code))return 'Choose a stronger password matching your Firebase project policy.';
 if(/failed to fetch|networkerror|network request/i.test(code))return 'Network unavailable or request blocked. Your local data is unchanged.';
 return code.replace(/https?:\/\/[^\s]+/g,'[endpoint]').replace(/(AIza[A-Za-z0-9_-]+|eyJ[A-Za-z0-9._-]+)/g,'[credential]');
}
function authEndpoint(method){return 'https://identitytoolkit.googleapis.com/v1/accounts:'+method+'?key='+encodeURIComponent(cloud.config.apiKey)}
async function request(url,body,form=false){
 if(!supported())throw Error('Cloud sync requires HTTPS or a secure localhost server.');
 const response=await fetch(url,{method:'POST',headers:{'Content-Type':form?'application/x-www-form-urlencoded':'application/json'},body:form?new URLSearchParams(body):JSON.stringify(body),cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer'});
 let payload;try{payload=await response.json()}catch{throw Error('Authentication server returned an unreadable response.')}
 if(!response.ok)throw Error(payload?.error?.message||payload?.error?.status||'Authentication request failed ('+response.status+').');
 return payload;
}
function validateConfig(projectId,apiKey){
 const project=String(projectId||'').trim(),key=String(apiKey||'').trim();
 if(!/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(project))throw Error('Use the Firebase project ID (6–30 lowercase letters, digits and hyphens), not the project display name.');
 if(!/^[A-Za-z0-9_-]{20,120}$/.test(key))throw Error('Enter the public Firebase Web API key. Never enter a service-account or admin key.');
 return {projectId:project,apiKey:key};
}
async function sign(email,password,create){
 if(!cloud.config)throw Error('Save your Firebase project configuration first.');
 const a=await request(authEndpoint(create?'signUp':'signInWithPassword'),{email,password,returnSecureToken:true});
 if(!a.localId||!a.idToken||!a.refreshToken)throw Error('Incomplete authentication response.');
 cloud.auth={uid:a.localId,email:a.email||email,idToken:a.idToken,refreshToken:a.refreshToken,expiresAt:Date.now()+Math.max(1,Number(a.expiresIn)||3600)*1000};cloud.enabled=false;cloud.lastSync=null;cloud.lastRevision=null;pending=false;persist();
 updateStatus('Signed in. Confirm connection before sharing study records with this account.');
}
async function token(){
 if(!cloud.auth)throw Error('Sign in first.');
 if(cloud.auth.idToken&&cloud.auth.expiresAt>Date.now()+60_000)return cloud.auth.idToken;
 const old=cloud.auth.uid;
 const a=await request('https://securetoken.googleapis.com/v1/token?key='+encodeURIComponent(cloud.config.apiKey),{grant_type:'refresh_token',refresh_token:cloud.auth.refreshToken},true);
 if(a.user_id!==old||!a.id_token||!a.refresh_token)throw Error('Unexpected account in refreshed token.');
 cloud.auth.idToken=a.id_token;cloud.auth.refreshToken=a.refresh_token;cloud.auth.expiresAt=Date.now()+Math.max(1,Number(a.expires_in)||3600)*1000;persist();
 return cloud.auth.idToken;
}
function openDB(){
 if(dbPromise)return dbPromise;
 dbPromise=new Promise((resolve,reject)=>{
  if(!globalThis.indexedDB){reject(Error('IndexedDB unavailable'));return;}
  const r=indexedDB.open(DB,1);
  r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains('baseline'))r.result.createObjectStore('baseline')};
  r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error||Error('Unable to open sync metadata'));r.onblocked=()=>reject(Error('Sync metadata database blocked'));
 });
 return dbPromise;
}
async function getBaseline(key){
 try{const db=await openDB();return await new Promise((resolve,reject)=>{const tx=db.transaction('baseline','readonly'),r=tx.objectStore('baseline').get(key);r.onsuccess=()=>resolve(r.result||null);r.onerror=()=>reject(r.error)})}
 catch{storageWarning='Sync baseline is not durable on this device. Axiom will request conflict decisions rather than guessing after a restart.';return memoryBaseline.get(key)||null;}
}
async function putBaseline(key,value){
 memoryBaseline.set(key,clone(value));
 try{const db=await openDB();await new Promise((resolve,reject)=>{const tx=db.transaction('baseline','readwrite');tx.objectStore('baseline').put(value,key);tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error('Transaction aborted'))})}
 catch{storageWarning='Sync succeeded, but its baseline could not be persisted. Keep JSON backups.'}
}
const displayValue=v=>v===undefined?'(Absent / deletion)':JSON.stringify(v,null,2);
function conflictChoices(conflicts){
 return new Promise(resolve=>{
  let settled=false;
  const finish=val=>{if(!settled){settled=true;resolve(val)}};
  const d=modal('Resolve synchronization conflicts',`<div class="stack cloud-conflicts"><p>These entries changed differently on your device and in Firebase. Select which version to keep for every conflict. Nothing will be automatically discarded.</p><form id="cloud-conflicts" class="stack">${conflicts.map((c,i)=>`<section class="card stack"><h3>${esc(c.path)}</h3><div class="cloud-versions">${['local','remote'].map(key=>`<div><label class="row"><input type="radio" name="conflict-${i}" value="${key}" required><strong>${key==='local'?'This device':'Cloud'}</strong></label><pre tabindex="0">${esc(displayValue(c[key]))}</pre></div>`).join('')}</div></section>`).join('')}<div class="row"><button type="submit" class="btn primary">Apply choices</button><button type="button" id="cloud-cancel-conflicts" class="btn">Cancel sync</button></div></form></div>`);
  d.addEventListener('close',()=>finish(null),{once:true});
  d.querySelector('#cloud-cancel-conflicts').onclick=()=>{finish(null);d.close()};
  d.querySelector('form').onsubmit=e=>{e.preventDefault();const fd=new FormData(e.target),choices=Object.create(null);for(let i=0;i<conflicts.length;i++){const value=fd.get('conflict-'+i);if(!value)return;choices[conflicts[i].path]=value}finish(choices);d.close()};
 });
}
function deferredConflicts(conflicts){
 pending=true;lastPrompt=conflicts?.length||1;updateStatus(lastPrompt+' conflict'+(lastPrompt===1?'':'s')+' need your review. Use Sync now to choose versions.','error');
 notify('Cloud sync paused: review conflicts in Settings → Cloud sync.');
}
function applySnapshot(snapshot){
 validateBackup(snapshot);
 const previous=A.data;
 applying=true;
 try{
   A.data={...snapshot,timer:previous.timer};
   setCurriculum(A.data.activeCurriculum);
   if(!save())throw Error('Device storage is full or unavailable; cloud data was not applied locally.');
   applyAppearance();
 }catch(e){A.data=previous;setCurriculum(previous.activeCurriculum);throw e}
 finally{applying=false;}
}
async function runSync(interactive=false){
 if(!supported()||!cloud.auth||!cloud.enabled||busy||authBusy)return;
 if(pending&&!interactive)return;
 if(!navigator.onLine){updateStatus('Offline. Local changes remain saved.','neutral');return}
 if(!interactive&&document.querySelector('#dialog')?.open){schedule(4000);return}
 busy=true;pending=false;lastPrompt=null;updateStatus('Synchronizing study data…','working');
 const key=identity();
 try{
   const baseline=cloud.resetBaseline?null:await getBaseline(key);
   if(identity()!==key||!cloud.enabled)return;
   const local=currentSnapshot();
   const result=await syncRemote({projectId:cloud.config.projectId,uid:cloud.auth.uid,token:await token(),local,baseline:baseline?.snapshot??null,baselineRevision:baseline?.revision??null,resolve:interactive?conflictChoices:undefined,validate:validateBackup});
   if(identity()!==key||!cloud.enabled)return;
   if(result.conflicts?.length){deferredConflicts(result.conflicts);return;}
   const remote={...result.snapshot,timer:null};
   validateBackup(remote);
   let merged=remote;
   // Local saves made while authentication, network or conflict resolution was pending
   // cannot be replaced by the snapshot from the beginning of the request.
   for(let attempts=0;attempts<4;attempts++){
    if(identity()!==key||!cloud.enabled)return;
    const latest=currentSnapshot(),before=canonical(latest);
    if(before===canonical(local)){merged=remote;break}
    const m=mergeSnapshots(local,latest,remote);
    if(m.conflicts.length){
     if(!interactive){deferredConflicts(m.conflicts);return}
     const choices=await conflictChoices(m.conflicts);
     if(!choices){deferredConflicts(m.conflicts);return}
     merged=resolveConflicts(m,choices);
    }else merged=m.merged;
    if(canonical(currentSnapshot())===before)break;
    if(attempts===3){throw Error('Local records continued changing during sync. Retry after editing.')}
   }
   if(identity()!==key||!cloud.enabled)return;
   // Do not mutate the workspace when the synced snapshot is identical.
   const changedLocally=canonical(currentSnapshot())!==canonical(merged);
   if(changedLocally)applySnapshot(merged);
   // The stored baseline is the confirmed cloud revision, never local edits not yet uploaded.
   await putBaseline(key,{snapshot:{...(result.baseline??remote),timer:null},revision:result.revision});
   cloud.lastSync=new Date().toISOString();cloud.lastRevision=result.revision??null;cloud.resetBaseline=false;persist();
   lastApplied=canonical(remote);
   const newChanges=canonical(currentSnapshot())!==lastApplied;
   updateStatus(newChanges?'Synced; subsequent local changes pending.':'Cloud and local records are synchronized.','good');
   // Refresh only dashboard-like routes. Session forms may contain unsaved text.
   if(changedLocally&&A.view!=='cloud'){
    const focused=document.activeElement;
    if(A.view==='today'&&!['INPUT','TEXTAREA','SELECT'].includes(focused?.tagName))go('today');
    else notify('Cloud updates saved locally. Reopen this view to refresh displayed records.');
   }
   if(newChanges&&cloud.autoSync)schedule(900);
 }catch(e){updateStatus(networkError(e),'error');if(interactive)notify(networkError(e))}
 finally{busy=false;updateCloudStatus()}
}
function schedule(ms=1500){
 clearTimeout(timer);
 if(!supported()||!cloud.enabled||!cloud.auth||!cloud.autoSync||pending)return;
 timer=setTimeout(()=>runSync(false),ms);
}
export function cloudChanged(){
 if(!supported()||applying||!cloud.enabled||!cloud.auth||!cloud.autoSync)return;
 const now=canonical(currentSnapshot());
 if(now===lastApplied)return;
 schedule();
}
export function initCloud(){
 if(initialized)return;initialized=true;safeLoad();
 if(!supported()){status='Cloud sync is unavailable in file previews; use HTTPS or localhost.';return}
 if(cloud.enabled&&cloud.auth){status='Cloud sync enabled. Waiting for a connection.';schedule(1200)}
 else if(cloud.auth)status='Signed in; cloud synchronization paused.';
 else status='Local-only mode';
 window.addEventListener('online',()=>{if(cloud.enabled&&cloud.auth){if(cloud.autoSync)schedule(500);else updateStatus('Online. Sync manually when ready.')}});
 window.addEventListener('offline',()=>{if(cloud.enabled)updateStatus('Offline. Local records remain available.','neutral')});
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&cloud.enabled&&cloud.autoSync)schedule(800)});
 poll=setInterval(()=>{if(cloud.enabled&&cloud.autoSync&&document.visibilityState==='visible')schedule(100)},5*60*1000);
}
function cloudAccountHTML(){
 if(!supported())return '<p class="muted">Account access is disabled in local file previews.</p>';
 if(!cloud.config)return '<p class="muted">Save your project configuration before signing in.</p>';
 if(cloud.auth)return `<div class="cloud-account"><span class="cloud-avatar" aria-hidden="true">${esc(cloud.auth.email?.[0]?.toUpperCase()||'A')}</span><div><strong>${esc(cloud.auth.email||'Signed in')}</strong><small class="muted">Firebase project: ${esc(cloud.config.projectId)}</small></div></div><div class="row"><button type="button" class="btn" id="cloud-signout"${busy?' disabled':''}>Sign out</button></div>`;
 return `<form id="cloud-auth-form" class="stack">${field('Email','email','email','required autocomplete="email"')}${field('Password','password','password','required minlength="6" autocomplete="current-password"')}<div class="row"><button class="btn primary" type="submit" name="mode" value="signin">Sign in</button><button class="btn" type="submit" name="mode" value="signup">Create account</button></div></form><details><summary>Forgot your password?</summary><form id="cloud-reset" class="stack">${field('Account email','email','email','required autocomplete="email"')}<button class="btn" type="submit">Send password-reset email</button></form></details>`;
}
function updateCloudStatus(){
 const el=document.querySelector('#cloud-status-readout');
 if(el){el.textContent=status;el.dataset.status=statusType;}
 const when=document.querySelector('#cloud-last-sync');if(when)when.textContent=cloud.lastSync?new Date(cloud.lastSync).toLocaleString():'Never';
 const online=document.querySelector('#cloud-online');if(online)online.textContent=navigator.onLine?'Available':'Offline';
 const warning=document.querySelector('#cloud-warning');if(warning){warning.textContent=storageWarning;warning.hidden=!storageWarning;}
 for(const e of document.querySelectorAll('#cloud-now,#cloud-signout,#cloud-pause,#cloud-connect'))e.disabled=busy||authBusy||!supported();
 if(!supported())for(const e of document.querySelectorAll('#cloud-config input,#cloud-config button'))e.disabled=true;
}
function connect(){
 if(!supported()||!cloud.auth||!cloud.config||busy)return;
 const prior=cloud.binding,different=prior&&(prior.uid!==cloud.auth.uid||prior.projectId!==cloud.config.projectId);
 const warning=different?'This device was previously connected to '+(prior.email||'a different account')+' in '+prior.projectId+'. Connecting now will share your existing local academic records with a different Firebase account. Export a backup first if needed. Continue only if that is your intention.':'Connect this local workspace to '+cloud.auth.email+'? Axiom will store a private copy of your academic records in your Firebase project, merge non-conflicting changes, and ask before choosing a conflicting version. Your passwords and auth tokens are not included.';
 if(!confirm(warning))return;
 if(different)cloud.resetBaseline=true;cloud.binding={projectId:cloud.config.projectId,uid:cloud.auth.uid,email:cloud.auth.email};cloud.enabled=true;pending=false;persist();updateStatus('Connected. Ready to synchronize.','good');runSync(true);
}
export function renderCloud(root){
 root.innerHTML=`<div class="cloud-page stack"><header><div class="eyebrow">Optional · account & data</div><h1>Cloud sync</h1><p class="muted">Axiom remains local-first. Connect your own Firebase project if you want to synchronize your records between devices.</p></header>
 <section class="card stack cloud-status-card"><div class="row spread"><h2>Connection status</h2><span class="tag ${cloud.enabled?'good':''}">${cloud.enabled?'Connected':cloud.auth?'Paused':'Local only'}</span></div><p id="cloud-status-readout" class="cloud-status" role="status" data-status="${statusType}">${esc(status)}</p><div class="cloud-facts"><div><small>Last successful sync</small><strong id="cloud-last-sync">${cloud.lastSync?esc(new Date(cloud.lastSync).toLocaleString()):'Never'}</strong></div><div><small>Internet</small><strong id="cloud-online">${navigator.onLine?'Available':'Offline'}</strong></div></div>
 ${cloud.auth?`<div class="row">${cloud.enabled?'<button id="cloud-now" class="btn primary">Sync now</button><button id="cloud-pause" class="btn">Pause sync</button>':'<button id="cloud-connect" class="btn primary">Connect this workspace</button>'}</div><label class="row"><input type="checkbox" id="cloud-auto"${label(cloud.autoSync)}> Automatically sync after local changes and on reconnect</label>`:''}
 <p id="cloud-warning" class="cloud-warning"${storageWarning?'':' hidden'}>${esc(storageWarning)}</p></section>
 <section class="card stack"><h2>1. Firebase configuration</h2><p class="muted">Use the project ID and public Web API key from your own Firebase Web app. Enable Email/Password Authentication and a Cloud Firestore database with the supplied private per-user rules. Never enter a service-account JSON file, admin credential or private key.</p><form id="cloud-config" class="stack">${field('Firebase project ID','text','projectId','required autocapitalize="none" spellcheck="false" '+(cloud.auth?'disabled':''),cloud.config?.projectId||'')}${field('Web API key (public)','text','apiKey','required autocapitalize="none" spellcheck="false" '+(cloud.auth?'disabled':''),cloud.config?.apiKey||'')}<button class="btn" type="submit"${cloud.auth?' disabled':''}>Save configuration</button></form>${cloud.auth?'<small class="muted">Sign out before changing configuration.</small>':''}</section>
 <section class="card stack"><h2>2. Account</h2>${cloudAccountHTML()}</section>
 <section class="card stack"><h2>What is synchronized?</h2><ul><li>Personal study records, time logs, review history, notes, assessments, curricula and preferences.</li><li>Only after you explicitly connect your workspace to an account. Active study timers stay on their originating device.</li><li>All records remain available offline. Connection credentials and sync baselines are stored separately and excluded from Axiom JSON backups.</li><li>Sign out or pause at any time. Local records remain on your device. Signing out does not delete your remote copy.</li><li>Continue exporting JSON backups; synchronization is not an independent backup and does not protect against every accidental deletion.</li></ul><p class="muted">Other devices must use the same Firebase project and account. Firestore is billed by the project; free-tier limits apply. Do not use public Firestore rules.</p><button type="button" class="btn" id="cloud-back">Back to settings</button></section></div>`;
 function rerender(){renderCloud(root)}
 function act(fn){return async e=>{e.preventDefault();if(authBusy||busy)return;if(!supported()){notify('Cloud sync requires HTTPS or localhost.');return}authBusy=true;updateCloudStatus();try{await fn(e)}catch(err){updateStatus(networkError(err),'error');notify(networkError(err))}finally{authBusy=false;if(A.view==='cloud')rerender()}}}
 root.querySelector('#cloud-config')?.addEventListener('submit',act(async e=>{const d=new FormData(e.target),config=validateConfig(d.get('projectId'),d.get('apiKey'));cloud.config=config;cloud.enabled=false;persist();updateStatus('Configuration saved. Sign in to continue.');}));
 root.querySelector('#cloud-auth-form')?.addEventListener('submit',act(async e=>{
  const form=e.target,d=new FormData(form),password=String(d.get('password')||''),email=String(d.get('email')||'').trim(),create=e.submitter?.value==='signup';
  form.elements.password.value='';await sign(email,password,create);
 }));
 root.querySelector('#cloud-reset')?.addEventListener('submit',act(async e=>{
  const d=new FormData(e.target);await request(authEndpoint('sendOobCode'),{requestType:'PASSWORD_RESET',email:String(d.get('email')).trim()});updateStatus('If this account is eligible, a reset email has been requested.','good');
 }));
 root.querySelector('#cloud-signout')?.addEventListener('click',()=>{if(busy)return;if(!confirm('Sign out and stop syncing? Study records remain on this device and your cloud copy is not deleted.'))return;clearTimeout(timer);cloud.auth=null;cloud.enabled=false;cloud.lastSync=null;cloud.lastRevision=null;lastApplied='';pending=false;try{localStorage.removeItem(AUTH_KEY)}catch{}persist();updateStatus('Signed out. Your local records are intact.');rerender()});
 root.querySelector('#cloud-connect')?.addEventListener('click',()=>{connect();rerender()});
 root.querySelector('#cloud-now')?.addEventListener('click',()=>runSync(true));
 root.querySelector('#cloud-pause')?.addEventListener('click',()=>{if(busy)return;clearTimeout(timer);cloud.enabled=false;pending=false;persist();updateStatus('Synchronization paused. Local-only study continues.');rerender()});
 root.querySelector('#cloud-auto')?.addEventListener('change',e=>{cloud.autoSync=e.target.checked;persist();if(cloud.autoSync)schedule();else clearTimeout(timer)});
 root.querySelector('#cloud-back').onclick=()=>go('settings');
 updateCloudStatus();
}
