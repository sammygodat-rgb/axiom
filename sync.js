/** Optional Axiom Firestore sync. No SDK, credentials persistence, or telemetry. */
export const CHUNK_BYTES=240000, MAX_SNAPSHOT_BYTES=6000000, MAX_CHUNKS=25;
const enc=new TextEncoder(), dec=new TextDecoder('utf-8',{fatal:true});
const clone=x=>x===undefined?undefined:JSON.parse(JSON.stringify(x));
const object=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const get=(o,k)=>own(o,k)?o[k]:undefined;
const escapePath=s=>String(s).replace(/~/g,'~0').replace(/\//g,'~1');
const path=(p,k)=>p+'/'+escapePath(k);
const context=new WeakMap();
function stable(x){
 if(Array.isArray(x))return '['+x.map(y=>stable(y)??'null').join(',')+']';
 if(object(x))return '{'+Object.keys(x).sort().filter(k=>x[k]!==undefined).map(k=>JSON.stringify(k)+':'+stable(x[k])).join(',')+'}';
 return JSON.stringify(x);
}
export const canonicalJSON=stable;
const equal=(a,b)=>a===b||stable(a)===stable(b);
const keyFor=x=>object(x)&&typeof x.id==='string'&&x.id?'id:'+x.id:null;
function keyedArray(a,p){
 if(!Array.isArray(a)||!a.length)return true;
 const isHistory=/(?:difficultyHistory|masteryHistory)$/.test(p);
 const keys=a.map(x=>keyFor(x)||(isHistory&&object(x)&&typeof x.date==='string'?'date:'+x.date:null));
 return !keys.includes(null)&&new Set(keys).size===keys.length;
}
function arrayMap(a,p){
 const isHistory=/(?:difficultyHistory|masteryHistory)$/.test(p);
 return new Map((a||[]).map(x=>[keyFor(x)||(isHistory?'date:'+x.date:null),x]));
}
function choiceAt(choices,p){
 return choices instanceof Map?choices.get(p):choices&&own(choices,p)?choices[p]:undefined;
}
function mergeRun(base,local,remote,choices){
 const conflicts=[];
 function conflict(base,l,r,p){
  const item={path:p||'/',base:clone(base),local:clone(l),remote:clone(r)};
  conflicts.push(item);
  const ch=choiceAt(choices,item.path);
  if(ch!==undefined&&ch!=='local'&&ch!=='remote')throw Error('Invalid conflict choice at '+item.path);
  return clone(ch==='remote'?r:l);
 }
 function merge(b,l,r,p,known){
  if(equal(l,r))return clone(l);
  if(known&&equal(l,b))return clone(r);
  if(known&&equal(r,b))return clone(l);
  if(!known){
   if(l===undefined)return clone(r);
   if(r===undefined)return clone(l);
  }
  if(object(l)&&object(r)&&(b===undefined||object(b))){
   const result=[];
   for(const k of new Set([...Object.keys(b||{}),...Object.keys(l),...Object.keys(r)])){
    const v=merge(get(b||{},k),get(l,k),get(r,k),path(p,k),known);
    if(v!==undefined)result.push([k,v]);
   }
   return Object.fromEntries(result);
  }
  if(Array.isArray(l)&&Array.isArray(r)&&(b===undefined||Array.isArray(b))&&[b||[],l,r].every(a=>keyedArray(a,p))){
   const lm=arrayMap(l,p),rm=arrayMap(r,p),bm=arrayMap(b,p), vals=new Map();
   for(const k of new Set([...bm.keys(),...lm.keys(),...rm.keys()])){
    const v=merge(bm.get(k),lm.get(k),rm.get(k),path(p,'@'+k),known);
    if(v!==undefined)vals.set(k,v);
   }
   // Preserve an explicit reorder on either device, and flag conflicting reorder of shared records.
   const common=new Set([...lm.keys()].filter(k=>rm.has(k)&&vals.has(k)));
   const lCommon=[...lm.keys()].filter(k=>common.has(k)),rCommon=[...rm.keys()].filter(k=>common.has(k));
   const bCommon=[...bm.keys()].filter(k=>common.has(k));
   const commonBaseSet=new Set(bCommon);
   const lBase=lCommon.filter(k=>commonBaseSet.has(k)),rBase=rCommon.filter(k=>commonBaseSet.has(k));
   const lReorder=!equal(lBase,bCommon),rReorder=!equal(rBase,bCommon);
   let primary=lm,secondary=rm;
   if(known&&rReorder&&!lReorder){primary=rm;secondary=lm}
   else if(!equal(lCommon,rCommon)&&((known&&lReorder&&rReorder)||!known)){
    const selected=conflict(bCommon,lCommon,rCommon,path(p,'@order'));
    if(equal(selected,rCommon)){primary=rm;secondary=lm}
   }
   const ordered=[...primary.keys()].filter(k=>vals.has(k));
   const extra=[...secondary.keys()].filter(k=>vals.has(k));
   for(let i=0;i<extra.length;i++){
    const k=extra[i];if(ordered.includes(k))continue;
    const prev=extra.slice(0,i).reverse().find(x=>ordered.includes(x));
    const next=extra.slice(i+1).find(x=>ordered.includes(x));
    if(prev)ordered.splice(ordered.indexOf(prev)+1,0,k);
    else if(next)ordered.splice(ordered.indexOf(next),0,k);
    else ordered.push(k);
   }
   for(const k of vals.keys())if(!ordered.includes(k))ordered.push(k);
   return ordered.map(k=>vals.get(k));
  }
  return conflict(known?b:undefined,l,r,p);
 }
 return {merged:merge(base??undefined,local,remote,'',base!==null&&base!==undefined),conflicts};
}
/**
 * Three-way merge. A null/undefined baseline means this device has no ancestor.
 * Non-overlapping object fields and ID-keyed records merge; conflicts retain
 * explicit local and remote values. No implicit deletion when baseline unknown.
 */
export function mergeSnapshots(base,local,remote){
 const r=mergeRun(base,local,remote,undefined);context.set(r,{base,local,remote});return r;
}
/** choices: plain object or Map from each conflict.path to 'local' or 'remote'. */
export function resolveConflicts(result,choices){
 const c=context.get(result);if(!c)throw Error('Use an unmodified mergeSnapshots result');
 for(const conflict of result.conflicts)if(!['local','remote'].includes(choiceAt(choices,conflict.path)))throw Error('Choose a side for '+conflict.path);
 return mergeRun(c.base,c.local,c.remote,choices).merged;
}
function assertSnapshot(x){
 if(!object(x)||x.version!==1||!object(x.records)||!object(x.settings)||
 !['logs','bookmarks','calendar','reflections','curricula'].every(k=>Array.isArray(x[k])))
  throw Error('Invalid or unsupported Axiom cloud snapshot.');
}
function b64(bytes){let s='';for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(s)}
function unb64(s){const chars=atob(s),out=new Uint8Array(chars.length);for(let i=0;i<chars.length;i++)out[i]=chars.charCodeAt(i);return out}
async function hash(bytes){
 if(!globalThis.crypto?.subtle)throw Error('Secure browser context required for cloud sync.');
 return [...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(x=>x.toString(16).padStart(2,'0')).join('');
}
async function prepare(snapshot){
 assertSnapshot(snapshot);
 const bytes=enc.encode(stable(snapshot));
 if(bytes.length>MAX_SNAPSHOT_BYTES)throw Error('Cloud snapshot exceeds 6 MB. Export a backup; reduce local data before syncing.');
 const chunks=[];
 for(let i=0;i<bytes.length;i+=CHUNK_BYTES){
  const raw=bytes.slice(i,i+CHUNK_BYTES);chunks.push({raw,hash:await hash(raw)});
 }
 return {sizeBytes:bytes.length,chunks};
}
const stringValue=stringValue=>({stringValue}), integerValue=n=>({integerValue:String(n)});
const chunkId=i=>'chunk-'+String(i).padStart(3,'0');
function parseManifest(doc){
 const f=doc?.fields;if(!f||f.format?.stringValue!=='axiom-sync-v1')throw Error('Unexpected cloud manifest format.');
 const revision=f.revision?.stringValue,chunkCount=Number(f.chunkCount?.integerValue),sizeBytes=Number(f.sizeBytes?.integerValue),hashes=(f.chunkHashes?.arrayValue?.values||[]).map(x=>x.stringValue);
 if(typeof revision!=='string'||!revision||typeof doc.updateTime!=='string'||!Number.isInteger(chunkCount)||chunkCount<1||chunkCount>MAX_CHUNKS||!Number.isInteger(sizeBytes)||sizeBytes<1||sizeBytes>MAX_SNAPSHOT_BYTES||chunkCount!==Math.ceil(sizeBytes/CHUNK_BYTES)||hashes.length!==chunkCount||hashes.some(h=>!/^([0-9a-f]{64})$/.test(h)))throw Error('Cloud manifest is invalid or exceeds sync limits.');
 return {revision,chunkCount,sizeBytes,hashes,updateTime:doc.updateTime};
}
function sameManifest(a,b){return a?.revision===b?.revision&&a?.updateTime===b?.updateTime}
function matchesPrepared(manifest,p){return manifest.sizeBytes===p.sizeBytes&&equal(manifest.hashes,p.chunks.map(x=>x.hash))}
class SyncHttpError extends Error{constructor(status,kind){super(status===401?'Cloud authorization expired. Sign in again.':status===403?'Cloud sync denied. Check account and Firestore rules.':status===404?'Firestore document unavailable.':status===429?'Cloud service quota exceeded. Try again later.':'Cloud operation failed (HTTP '+status+').');this.status=status;this.kind=kind}}
class ConcurrentChange extends Error{}
async function request(url,token,body,notFound=false){
 const response=await fetch(url,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
 if(notFound&&response.status===404)return null;
 if(!response.ok){
  let err;try{err=await response.json()}catch{}
  throw new SyncHttpError(response.status,err?.error?.status);
 }
 return await response.json();
}
function firestore(projectId,uid,token){
 if(typeof projectId!=='string'||! /^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$/.test(projectId)||typeof uid!=='string'||! /^[A-Za-z0-9_-]{1,128}$/.test(uid)||typeof token!=='string'||!token.trim())throw Error('Valid Firebase project, account, and sign-in required.');
 const docRoot='projects/'+projectId+'/databases/(default)/documents';
 const root=docRoot+'/users/'+uid+'/axiom/';
 const url='https://firestore.googleapis.com/v1/';
 return {
  async manifest(){const doc=await request(url+root+'manifest',token,undefined,true);return doc?parseManifest(doc):null},
  async chunk(i){return await request(url+root+chunkId(i),token)},
  async commit(manifest,prepared){
   const revision=globalThis.crypto?.randomUUID?.()||'r-'+Date.now()+'-'+Math.random().toString(36).slice(2);
   const hashes=prepared.chunks.map(x=>x.hash),writes=[];
   for(let i=0;i<prepared.chunks.length;i++){
    if(manifest?.hashes[i]===hashes[i])continue;
    const chunk=prepared.chunks[i];
    writes.push({update:{name:root+chunkId(i),fields:{format:stringValue('axiom-chunk-v1'),index:integerValue(i),hash:stringValue(chunk.hash),data:{bytesValue:b64(chunk.raw)}}}});
   }
   for(let i=prepared.chunks.length;i<(manifest?.chunkCount||0);i++)writes.push({delete:root+chunkId(i)});
   writes.push({update:{name:root+'manifest',fields:{format:stringValue('axiom-sync-v1'),revision:stringValue(revision),chunkCount:integerValue(hashes.length),sizeBytes:integerValue(prepared.sizeBytes),chunkHashes:{arrayValue:{values:hashes.map(stringValue)}},updatedAt:{timestampValue:new Date().toISOString()}}},currentDocument:manifest?{updateTime:manifest.updateTime}:{exists:false}});
   const body={writes};
   if(enc.encode(JSON.stringify(body)).length>10*1024*1024)throw Error('Cloud commit exceeds Firestore request size.');
   try{await request(url+docRoot+':commit',token,body)}catch(e){
    if(e.status===409||e.status===412||['ABORTED','FAILED_PRECONDITION','ALREADY_EXISTS'].includes(e.kind))throw new ConcurrentChange();
    throw e;
   }
   return revision;
  }
 };
}
async function fetchRemote(fs,baseline,baselineRevision){
 for(let attempt=0;attempt<3;attempt++){
  const m=await fs.manifest();if(!m)return {manifest:null,snapshot:undefined};
  if(baseline&&m.revision===baselineRevision){
   // The stored baseline is reused only when all canonical chunk checksums agree.
   const p=await prepare(baseline);
   if(matchesPrepared(m,p))return {manifest:m,snapshot:clone(baseline)};
  }
  let docs;
  try{docs=await Promise.all(Array.from({length:m.chunkCount},(_,i)=>fs.chunk(i)))}
  catch(e){const after=await fs.manifest();if(!sameManifest(m,after))continue;throw e}
  const after=await fs.manifest();if(!sameManifest(m,after))continue;
  const raw=new Uint8Array(m.sizeBytes);let offset=0;
  for(let i=0;i<docs.length;i++){
   const f=docs[i]?.fields;
   if(f?.format?.stringValue!=='axiom-chunk-v1'||Number(f.index?.integerValue)!==i||f.hash?.stringValue!==m.hashes[i]||typeof f.data?.bytesValue!=='string')throw Error('Cloud chunk metadata is invalid.');
   const bytes=unb64(f.data.bytesValue),expected=Math.min(CHUNK_BYTES,m.sizeBytes-offset);
   if(bytes.length!==expected||await hash(bytes)!==m.hashes[i])throw Error('Cloud snapshot failed its integrity check.');
   raw.set(bytes,offset);offset+=bytes.length;
  }
  if(offset!==m.sizeBytes)throw Error('Cloud snapshot length mismatch.');
  const snapshot=JSON.parse(dec.decode(raw));assertSnapshot(snapshot);
  return {manifest:m,snapshot};
 }
 throw Error('Cloud data changed repeatedly during read. Try syncing again.');
}
/**
 * Optional optimistic sync. Never overwrites an existing cloud snapshot without
 * a successful compare-and-swap against the manifest version seen during read.
 * resolve(conflicts, result) may return a choice map or null to cancel.
 */
export async function syncRemote({projectId,uid,token,local,baseline=null,baselineRevision=null,resolve,validate}){
 const fs=firestore(projectId,uid,token);
 assertSnapshot(local);
 if(typeof validate==='function')await validate(local);
 const localPrepared=await prepare(local);
 for(let retry=0;retry<3;retry++){
  const {manifest,snapshot:remote}=await fetchRemote(fs,baseline,baselineRevision);
  if(!manifest&&baselineRevision)throw Error('Previously synced cloud data is missing. Export a backup before reconnecting.');
  let merged=clone(local);
  if(manifest){
   const result=mergeSnapshots(baseline,local,remote);
   if(result.conflicts.length){
    const choices=typeof resolve==='function'?await resolve(result.conflicts,result):null;
    if(!choices)return {snapshot:clone(local),revision:baselineRevision,conflicts:result.conflicts,baseline:clone(baseline)};
    merged=resolveConflicts(result,choices);
   }else merged=result.merged;
  }
  assertSnapshot(merged);
  if(typeof validate==='function')await validate(merged);
  const prepared=equal(merged,local)?localPrepared:await prepare(merged);
  if(manifest&&matchesPrepared(manifest,prepared))return {snapshot:merged,revision:manifest.revision,baseline:clone(merged),conflicts:[]};
  try{
   const revision=await fs.commit(manifest,prepared);
   return {snapshot:merged,revision,baseline:clone(merged),conflicts:[]};
  }catch(e){if(e instanceof ConcurrentChange)continue;throw e}
 }
 throw Error('Concurrent cloud updates prevented syncing. Your local data remains unchanged; retry when ready.');
}
