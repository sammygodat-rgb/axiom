// Axiom: transparent, local review-urgency estimates. Not a validated memory model.
import {A,esc,go,save,notify,recommend} from './core.js';

const LEVELS=['low','approaching','recommended','high','unknown'];
const LABELS={low:'Low',approaching:'Approaching',recommended:'Recommended',high:'High',unknown:'Insufficient evidence'};
const DEFAULT_COLORS={low:'#64B99B',approaching:'#BBA652',recommended:'#DC9150',high:'#E66E85',unknown:'#8390A9'};
const E=x=>esc(String(x??''));
const arr=x=>Array.isArray(x)?x:[];
const clamp=(x,min=0,max=100)=>Math.max(min,Math.min(max,x));
const localDay=value=>{
 if(value===null||value===undefined||value==='')return '';
 if(typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)){const n=Date.parse(value+'T00:00:00Z');return Number.isFinite(n)&&new Date(n).toISOString().slice(0,10)===value?value:'';}
 const d=new Date(value);if(!Number.isFinite(+d))return '';
 return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
};
function dayNumber(day){const n=Date.parse(localDay(day)+'T00:00:00Z');return Number.isFinite(n)?n/86400000:NaN}
function daysFrom(a,b){return Math.round(dayNumber(b)-dayNumber(a))}
function dayShift(day,n){const value=dayNumber(day);return Number.isFinite(value)?new Date((value+n)*86400000).toISOString().slice(0,10):null}
const pretty=d=>d?new Date(d+'T12:00:00').toLocaleDateString(undefined,{year:'numeric',month:'short',day:'numeric'}):'No date';
const latest=(entries,day)=>entries.map(localDay).filter(d=>d&&d<=day).sort().at(-1)||'';
const when=x=>x?.date||x?.timestamp||x?.at||x?.reviewedAt||x?.createdAt||'';
const percent=a=>{
 const max=Number(a?.maxScore??a?.max??a?.maximum??a?.maximumScore);
 if(a?.score===null||a?.score===''||!Number.isFinite(Number(a?.score))||!Number.isFinite(max)||max<=0)return null;
 const value=Number(a.score)/max;return value>=0&&value<=1?value*100:null;
};
const recordFor=id=>A.data?.records?.[(A.curriculum?.id||'')+':'+id]||{};
const sortedEvidence=(rows,today)=>rows.filter(x=>localDay(when(x))&&localDay(when(x))<=today).slice().sort((a,b)=>String(when(a)).localeCompare(String(when(b))));
/** Build one data index for a full-curriculum calculation. Upcoming suggestions
 * are optional and never treated as actually scheduled sessions. */
export function urgencyContext(nowDate=new Date(),additionalUpcomingSessions=[]){
 const today=localDay(nowDate)||localDay(new Date()),cid=A.curriculum?.id;
 const sessions=new Map(arr(A.curriculum?.sessions).map(s=>[s.id,s]));
 const latestLog=new Map(),logCount=new Map(),upcoming=new Map();
 for(const l of arr(A.data?.logs)){
  const day=localDay(l.date);if(l.curriculumId!==cid||!l.sessionId||!day||day>today||!Number.isFinite(+l.minutes)||+l.minutes<=0)continue;
  if(day>(latestLog.get(l.sessionId)||''))latestLog.set(l.sessionId,day);
  logCount.set(l.sessionId,(logCount.get(l.sessionId)||0)+1);
 }
 function add(session,scheduled,date=''){
  if(!session?.id)return;
  for(const p of arr(session.prerequisites)){
   if(p.type!=='documented'||p.optional)continue;
   if(!upcoming.has(p.id))upcoming.set(p.id,new Map());
   const map=upcoming.get(p.id),existing=map.get(session.id);
   if(!existing||scheduled&&!existing.scheduled)map.set(session.id,{id:session.id,title:session.title,scheduled,date});
  }
 }
 for(const e of arr(A.data?.calendar)){
  const d=localDay(e.date),diff=daysFrom(today,d);
  if(e.curriculumId===cid&&e.type==='Study'&&diff>=0&&diff<=7)add(sessions.get(e.sessionId),true,d);
 }
 for(const x of arr(additionalUpcomingSessions))add(x?.session||x,false);
 return {today,latestLog,logCount,upcoming};
}
/**
 * Returns a bounded, inspectable priority score, not a forgetting probability.
 * Unknown means insufficient directly relevant recorded evidence; it is never
 * treated as zero urgency or mastered material.
 */
export function urgency(session,record={},nowDate=new Date(),context=null){
 const r=record||{},id=session?.id,ctx=context||urgencyContext(nowDate),today=ctx.today||localDay(nowDate)||localDay(new Date());
 const reviews=sortedEvidence(arr(r.reviews).filter(x=>!x.mistakeId),today);
 const lastReview=reviews.at(-1);
 const exams=sortedEvidence(arr(r.assessments),today).filter(a=>percent(a)!==null);
 const due=localDay(r.reviewDate),mastery=r.mastery||'Not started',difficulty=Number(r.difficulty)||0;
 const lastStudy=latest([r.completedAt,r.masteredAt,ctx.latestLog?.get(id),...reviews.map(when),...exams.map(when),...arr(r.masteryHistory).filter(x=>x.mastery!=='Not started').map(when)],today);
 const mistakes=arr(r.mistakes).filter(m=>!m.resolved);
 const hasEvidence=!!(lastStudy||reviews.length||exams.length||difficulty>0||mastery!=='Not started'||r.reviewFlag||due||mistakes.length);
 if(!hasEvidence)return {score:null,level:'unknown',reasons:['No dated study, recall, assessment, difficulty, mastery, or explicit review evidence is recorded.'],nextDate:null};
 let score=0;const reasons=[];
 const add=(points,label)=>{score+=points;reasons.push(label+(points?' ('+(points>0?'+':'')+points+')':''))};
 const defaultCadence={Introduced:3,Developing:7,Shaky:3,Proficient:14,Mastered:30,'Not started':3};
 const interval=Number(lastReview?.intervalDays)>0?clamp(Math.round(lastReview.intervalDays),1,90):defaultCadence[mastery]||7;
 let nextDate=due||null;
 if(lastStudy){
  const age=Math.max(0,daysFrom(lastStudy,today));
  let horizon=interval;
  if(due){const distance=daysFrom(lastStudy,due);if(distance>0)horizon=Math.max(1,distance)}
  const timePoints=Math.round(Math.min(40,35*age/Math.max(1,horizon)));
  add(timePoints,'Last recorded study/assessment/review '+age+' '+(age===1?'day':'days')+' ago; reference interval '+horizon+' days');
  if(!nextDate)nextDate=dayShift(lastStudy,interval);
 }else reasons.push('No dated learning event; time-based estimate is omitted.');
 if(due){
  const delta=daysFrom(today,due);
  if(delta<0)add(Math.min(25,15+Math.abs(delta)),'Review overdue by '+Math.abs(delta)+' '+(delta===-1?'day':'days'));
  else if(delta===0)add(15,'Review due today');
  else if(delta<=7)add(Math.max(2,9-delta),'Review scheduled in '+delta+' '+(delta===1?'day':'days'));
  else reasons.push('Review scheduled for '+pretty(due)+'.');
 }
 const masteryWeight={Introduced:14,Developing:19,Shaky:24,Proficient:5,Mastered:0,'Not started':0};
 if(mastery!=='Not started')add(masteryWeight[mastery]||0,'Recorded mastery: '+mastery);
 if(difficulty>0&&difficulty<=5)add([0,0,2,5,9,15][difficulty]||0,'Difficulty '+difficulty+'/5');
 if(lastReview){
  const recall=lastReview.recall||lastReview.rating||lastReview.result;
  const recallWeight={Forgot:20,Difficult:12,Good:2,Easy:0};
  if(recall in recallWeight)add(recallWeight[recall],'Most recent recall: '+recall);
  let streak=0;for(const h of reviews.slice().reverse()){if(!['Good','Easy'].includes(h.recall||h.rating||h.result))break;streak++}
  if(streak)add(-Math.min(9,streak*3),streak+' consecutive successful '+(streak===1?'review':'reviews'));
 }
 if(exams.length){
  const recent=exams.slice(-3),mean=recent.reduce((n,a)=>n+percent(a),0)/recent.length;
  const pts=mean<80?Math.min(18,Math.round((80-mean)/4+4)):mean>=95?-4:0;
  add(pts,'Mean of latest '+recent.length+' scored '+(recent.length===1?'assessment':'assessments')+': '+Math.round(mean)+'%');
 }
 if(mistakes.length)add(Math.min(12,mistakes.length*4),mistakes.length+' unresolved '+(mistakes.length===1?'mistake':'mistakes'));
 if(r.reviewFlag)add(45,'Manually flagged for review'+(r.reviewReason?': '+r.reviewReason:''));
 const dependents=[...(ctx.upcoming?.get(id)?.values()||[])];
 if(dependents.length){
  const scheduled=dependents.filter(x=>x.scheduled),suggested=dependents.length-scheduled.length;
  add(Math.min(15,scheduled.length*7+suggested*4),(scheduled.length?scheduled.length+' scheduled dependent '+(scheduled.length===1?'session':'sessions'):'')+(scheduled.length&&suggested?' and ':'')+(suggested?suggested+' suggested dependent '+(suggested===1?'session':'sessions'):'')+' require this material');
 }
 if(r.reviewSuppressed||r.reviewDisabled)reasons.push('Automatic queue entry is suppressed by the user; this estimate does not re-enable scheduling.');
 const bounded=clamp(Math.round(score));
 return {score:bounded,level:bounded<25?'low':bounded<45?'approaching':bounded<70?'recommended':'high',reasons:reasons.length?reasons:['Recorded evidence exists, but no urgency factors were identified.'],nextDate};
}

let viewState={curriculumId:null,search:'',filter:'all',more:100};
const colors=()=>Object.fromEntries(LEVELS.map(k=>[k,/^#[0-9a-f]{6}$/i.test(A.data.settings.urgencyColors?.[k]||'')?A.data.settings.urgencyColors[k]:DEFAULT_COLORS[k]]));
const levelBadge=(u)=>'<span class="urg-badge" data-level="'+u.level+'"><i></i>'+E(LABELS[u.level])+(u.score===null?'':' · '+u.score+'/100')+'</span>';
const tabBtn=(text,cmd,id='',extra='')=>'<button class="btn" type="button" data-urg-'+cmd+'="'+E(id)+'" '+extra+'>'+E(text)+'</button>';
const empty=text=>'<p class="empty">'+E(text)+'</p>';
const groups=rows=>Object.fromEntries(LEVELS.map(k=>[k,rows.filter(x=>x.u.level===k).length]));
function aggregate(rows){
 const counts=groups(rows),known=rows.filter(x=>x.u.score!==null);
 return {counts,total:rows.length,known:known.length,mean:known.length?Math.round(known.reduce((n,x)=>n+x.u.score,0)/known.length):null};
}
function stacked(data){
 return '<div class="urg-distribution" role="img" aria-label="'+E(LEVELS.map(k=>LABELS[k]+': '+data.counts[k]).join('; '))+'">'+LEVELS.filter(k=>data.counts[k]).map(k=>'<span data-level="'+k+'" style="width:'+100*data.counts[k]/Math.max(1,data.total)+'%"></span>').join('')+'</div>';
}
function countText(data){
 return '<div class="urg-counts">'+LEVELS.filter(k=>data.counts[k]).map(k=>'<span data-level="'+k+'"><i></i>'+data.counts[k]+' '+E(LABELS[k])+'</span>').join('')+'</div>';
}
function groupCard(label,rows,id,kind){
 const a=aggregate(rows);
 return '<button class="urg-group-card" data-urg-open="'+E(kind+':'+id)+'"><div class="urg-card-top"><strong>'+E(label)+'</strong><span class="muted">›</span></div><small>'+a.known+' / '+a.total+' sessions with evidence</small>'+stacked(a)+countText(a)+(a.mean!==null?'<small>Average known urgency: '+a.mean+'/100 (not a mastery average)</small>':'<small>No scored sessions</small>')+'</button>';
}
function sessionCard(x){
 return '<button class="urg-session" data-level="'+x.u.level+'" data-urg-open="'+E('session:'+x.s.id)+'"><span class="urg-session-id">'+E(x.s.id)+' · '+E(x.s.minutes)+' min</span><strong>'+E(x.s.title)+'</strong>'+levelBadge(x.u)+'<small>'+E(x.u.reasons[0]||'')+'</small></button>';
}
const conceptRecord=(r,id,type)=>{
 const raw=type==='task'?r.subreviews?.[id]:arr(r.mistakes).find(x=>x.id===id);
 const reviews=arr(r.reviews).filter(h=>h.mistakeId===(type==='task'?'sub:'+id:id)).map(h=>({...h,mistakeId:undefined}));
 if(!raw&&!reviews.length)return {};
 return {reviews,reviewDate:raw?.reviewDate||(type==='task'?raw?.date:'')||'',reviewFlag:!!raw?.reviewFlag||!!(type==='task'&&raw&&!raw.reviewDate),reviewReason:raw?.reason||raw?.concept||'',mistakes:type==='mistake'&&raw&&!raw.resolved?[raw]:[],reviewSuppressed:raw?.reviewSuppressed};
};
function renderEvidence(session,r,ctx){
 const entries=[];
 const push=(kind,day,detail,extra='')=>{const d=localDay(day);if(d)entries.push({kind,d,detail,extra})};
 for(const l of arr(A.data.logs))if(l.curriculumId===A.curriculum.id&&l.sessionId===session.id)push('Study time',l.date,l.activity+' · '+l.minutes+' minutes',l.notes);
 for(const h of arr(r.reviews))push('Review',when(h),(h.recall||'Recorded')+' recall'+(h.intervalDays?' · '+h.intervalDays+' day interval':''),h.notes);
 for(const a of arr(r.assessments))push('Assessment',when(a),a.name+' · '+(percent(a)===null?'Unscored':Math.round(percent(a))+'%'),[a.notes,a.weakConcepts].filter(Boolean).join(' · '));
 for(const h of arr(r.masteryHistory))push('Mastery rating',when(h),h.mastery);
 for(const h of arr(r.difficultyHistory))push('Difficulty rating',when(h),h.difficulty+'/5',h.reason);
 for(const h of arr(r.completionHistory))push('Completion',when(h),h.complete?'Marked complete':'Completion undone');
 if(!arr(r.completionHistory).length&&r.completedAt)push('Completion',r.completedAt,'Marked complete');
 entries.sort((a,b)=>b.d.localeCompare(a.d));const visible=entries.slice(0,40);
 return '<section class="card"><h2>Recorded evidence timeline</h2><p class="muted">These are actual historical records, not reconstructed or hypothetical urgency values. Select an entry for its details.</p>'+(visible.length?'<div class="urg-timeline">'+visible.map((h,i)=>'<details class="urg-history"><summary><span>'+E(pretty(h.d))+'</span><strong>'+E(h.kind)+'</strong></summary><p>'+E(h.detail)+'</p>'+(h.extra?'<small>'+E(h.extra)+'</small>':'')+'</details>').join('')+'</div>'+(entries.length>40?'<p class="muted">Showing the 40 most recent records. Full records remain in the study workspace.</p>':''):empty('No dated personal evidence recorded for this session.'))+'</section>';
}
function conceptMarkup(session,r,today){
 const miniCtx={today,latestLog:new Map(),logCount:new Map(),upcoming:new Map()};
 const things=[...arr(session.tasks).map(t=>({id:t.id,label:t.text,type:'task'})),...arr(r.mistakes).map(m=>({id:m.id,label:m.concept||m.question||'Recorded mistake',type:'mistake'}))];
 return things.length?things.map(t=>{const raw=conceptRecord(r,t.id,t.type),u=urgency({id:t.id},raw,today,miniCtx);return '<details class="urg-concept"><summary><div><strong>'+E(t.label)+'</strong><small>'+E(t.type==='task'?'Curriculum task':'Mistake journal concept')+'</small></div>'+levelBadge(u)+'</summary><div class="urg-concept-detail">'+(u.score===null?'<p class="muted">No individual recall evidence. Session-level estimates are not assigned to this concept automatically.</p>':'<ul>'+u.reasons.map(x=>'<li>'+E(x)+'</li>').join('')+'</ul>')+(u.nextDate?'<p>Next indication: '+E(pretty(u.nextDate))+'</p>':'')+(raw.reviews?.length?'<p>Recorded concept reviews: '+raw.reviews.length+'</p>'+raw.reviews.slice().reverse().slice(0,12).map(h=>'<details><summary>'+E(pretty(localDay(when(h)))+' · '+(h.recall||'Recorded'))+'</summary><p>'+E((h.notes||'')+(h.intervalDays?' · Next interval '+h.intervalDays+' days':''))+'</p></details>').join(''):'')+'</div></details>'}).join(''):empty('No original tasks or recorded concepts in this session.');
}
function sessionDetail(x,ctx){
 const {s,r,u}=x;
 const subject=A.curriculum.subjects.find(y=>y.id===s.subject);
 const module=subject?.modules.find(m=>m.id===s.module);
 const dep=[...(ctx.upcoming.get(s.id)?.values()||[])];
 return '<section class="card urg-detail"><div class="eyebrow">'+E(s.id+' · '+(subject?.name||s.subject))+'</div><h2>'+E(s.title)+'</h2><div class="urg-detail-score" data-level="'+u.level+'"><strong>'+ (u.score===null?'—':u.score)+'</strong><div>'+E(LABELS[u.level])+'<small>'+(u.score===null?'Insufficient recorded evidence':'Estimated review-urgency score out of 100')+'</small></div></div>'+(u.score!==null?'<div class="urg-score-track" data-level="'+u.level+'"><span style="width:'+u.score+'%"></span></div>':'')+
 '<div class="row"><button class="btn primary" data-urg-nav="review:'+E(s.id)+'">Review session</button><button class="btn" data-urg-nav="session:'+E(s.id)+'">Open workspace</button><button class="btn" data-urg-nav="map:'+E(s.id)+'">Prerequisite map</button></div><h3>Why this estimate?</h3><ul class="urg-reasons">'+u.reasons.map(v=>'<li>'+E(v)+'</li>').join('')+'</ul><p><strong>'+ E(r.reviewDate?'Scheduled review': 'Estimated next review')+':</strong> '+E(pretty(u.nextDate))+'</p><p class="muted">Recorded mastery: '+E(r.mastery||'Not started')+' · Difficulty: '+E(r.difficulty?r.difficulty+'/5':'Not rated')+' · Completion: '+(r.complete?'Complete':'Not complete')+'</p>'+
 (dep.length?'<h3>Dependent sessions approaching</h3>'+dep.map(d=>'<div class="urg-dependency"><div><strong>'+E(d.id+' · '+d.title)+'</strong><small>'+E(d.scheduled?'Scheduled '+pretty(d.date):'Suggested, not scheduled')+'</small></div>'+tabBtn('Open','nav','session:'+d.id)+'</div>').join(''):'')+'</section>'+
 '<section class="card"><h2>Individual tasks & concepts</h2><p class="muted">Only task-specific review flags and recorded concept reviews contribute to concept-level estimates.</p>'+conceptMarkup(s,r,ctx.today)+'</section>'+renderEvidence(s,r,ctx);
}
function legend(){
 const c=colors();
 return '<section class="card urg-legend"><h2>Interpret the scale</h2><div class="urg-legend-items">'+LEVELS.map(k=>'<div data-level="'+k+'"><i></i><span>'+E(LABELS[k])+'</span><small>'+E({low:'0–24',approaching:'25–44',recommended:'45–69',high:'70–100',unknown:'Not scored'}[k])+'</small></div>').join('')+'</div><details><summary>Customize urgency colors</summary><form id="urg-colors" class="stack">'+LEVELS.map(k=>'<label class="urg-color-control"><span>'+E(LABELS[k])+'</span><input type="color" name="'+k+'" value="'+c[k]+'"></label>').join('')+'<div class="row"><button type="submit" class="btn primary">Save colors</button><button type="button" class="btn" id="urg-reset-colors">Restore defaults</button></div></form><p class="muted">Each category always has a text label; colors are supplementary.</p></details><p class="muted">A local heuristic using your recorded exposure, mastery, difficulty, assessment evidence, recall, review dates, and upcoming dependencies. It does not measure memory or predict forgetting, guarantee mastery, or substitute for an assessment. Date and scores are estimates unless you explicitly scheduled a review.</p></section>';
}
export function renderUrgency(root,id=''){
 if(viewState.curriculumId!==A.curriculum.id)viewState={curriculumId:A.curriculum.id,search:'',filter:'all',more:100};
 let selected=id||'';
 if(selected&&!selected.includes(':')){if(A.curriculum.sessions.some(s=>s.id===selected))selected='session:'+selected;else if(A.curriculum.subjects.some(s=>s.id===selected))selected='subject:'+selected;else selected=''}
 const ctx=urgencyContext(new Date(),recommend().slice(0,5)),rows=A.curriculum.sessions.map(s=>{const r=recordFor(s.id);return {s,r,u:urgency(s,r,new Date(),ctx)}});
 const a=aggregate(rows);
 const selectedSession=selected.startsWith('session:')?rows.find(x=>x.s.id===selected.slice(8)):null;
 const selectedSubject=selected.startsWith('subject:')?A.curriculum.subjects.find(s=>s.id===selected.slice(8)):null;
 const moduleKey=selected.startsWith('module:')?selected.slice(7):'';
 const split=moduleKey.indexOf(':'); const moduleSubjectId=split<0?'':moduleKey.slice(0,split),moduleId=split<0?moduleKey:moduleKey.slice(split+1);
 const moduleSubject=moduleId?A.curriculum.subjects.find(s=>(!moduleSubjectId||s.id===moduleSubjectId)&&s.modules.some(m=>m.id===moduleId)):null;
 const selectedModule=moduleSubject?.modules.find(m=>m.id===moduleId);
 const subject=selectedSession?A.curriculum.subjects.find(s=>s.id===selectedSession.s.subject):selectedSubject||moduleSubject;
 const module=selectedSession?subject?.modules.find(m=>m.id===selectedSession.s.module):selectedModule;
 const style=LEVELS.map(k=>'--urg-'+k+':'+colors()[k]).join(';');
 const crumbs='<nav class="urg-crumbs" aria-label="Urgency navigation">'+tabBtn('Overview','open','')+(subject?' › '+tabBtn(subject.name,'open','subject:'+subject.id):'')+(module?' › '+tabBtn(module.name,'open','module:'+subject.id+':'+module.id):'')+(selectedSession?' › <span>'+E(selectedSession.s.id)+'</span>':'')+'</nav>';
 let content;
 if(selectedSession)content=sessionDetail(selectedSession,ctx);
 else if(selectedSubject)content='<section class="card"><h2>'+E(selectedSubject.name)+'</h2><p class="muted">Open a module for its individual sessions.</p>'+selectedSubject.modules.map(m=>groupCard(m.name,rows.filter(x=>x.s.module===m.id&&x.s.subject===selectedSubject.id),selectedSubject.id+':'+m.id,'module')).join('')+'</section>';
 else if(selectedModule)content='<section class="card"><h2>'+E(selectedModule.name)+'</h2><p class="muted">Open a session for recorded evidence and its specific tasks and concepts.</p><div class="urg-session-grid">'+rows.filter(x=>x.s.module===moduleId&&x.s.subject===moduleSubject.id).map(sessionCard).join('')+'</div></section>';
 else content='<section class="card"><h2>Curriculum overview</h2>'+stacked(a)+countText(a)+'<p>'+a.known+' of '+a.total+' sessions have evidence. Unscored sessions remain unknown, not green.</p><div class="urg-subject-grid">'+A.curriculum.subjects.map(s=>groupCard(s.name,rows.filter(x=>x.s.subject===s.id),s.id,'subject')).join('')+'</div></section>';
 root.innerHTML='<div class="urg-view stack" style="'+style+'"><header><div class="eyebrow">Learning retention • planning</div><h1>Review urgency map</h1><p class="muted">A transparent, evidence-based planning aid. Higher scores suggest checking understanding sooner, not proven knowledge loss.</p></header>'+
 '<div class="urg-summary">'+LEVELS.map(k=>'<button class="urg-summary-tile" data-level="'+k+'" data-urg-filter="'+k+'"><i></i><strong>'+a.counts[k]+'</strong><span>'+E(LABELS[k])+'</span></button>').join('')+'</div>'+crumbs+content+
 '<section class="card"><h2>Find a session</h2><label>Search IDs or titles<input type="search" id="urg-search" value="'+E(viewState.search)+'" placeholder="Search the actual curriculum"></label><label>Urgency filter<select id="urg-filter"><option value="all">All levels</option>'+LEVELS.map(k=>'<option value="'+k+'" '+(viewState.filter===k?'selected':'')+'>'+E(LABELS[k])+'</option>').join('')+'</select></label><div id="urg-search-results"></div></section>'+legend()+'</div>';
 const wrap=root.querySelector('.urg-view');
 function renderSearch(){
  const q=viewState.search.toLowerCase().trim();const f=viewState.filter;
  const list=rows.filter(x=>(f==='all'||f===x.u.level)&&(!q||[x.s.id,x.s.title,x.s.objectives].join(' ').toLowerCase().includes(q)));
  const ordered=list.slice().sort((a,b)=>(b.u.score??-1)-(a.u.score??-1));
  wrap.querySelector('#urg-search-results').innerHTML=(q||f!=='all')?'<p class="muted">'+list.length+' matching sessions</p><div class="urg-session-grid">'+ordered.slice(0,viewState.more).map(sessionCard).join('')+'</div>'+(ordered.length>viewState.more?'<button type="button" class="btn" data-urg-more="">Show more</button>':'')+(list.length?'':empty('No matching sessions.')):'<p class="muted">Enter a search term or choose an urgency category.</p>';
 }
 wrap.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;
  if('urgOpen' in b.dataset){go('urgency',b.dataset.urgOpen||undefined);return}
  if('urgNav' in b.dataset){const i=b.dataset.urgNav.indexOf(':');go(b.dataset.urgNav.slice(0,i),b.dataset.urgNav.slice(i+1));return}
  if('urgFilter' in b.dataset){viewState.filter=b.dataset.urgFilter;viewState.more=100;wrap.querySelector('#urg-filter').value=viewState.filter;renderSearch();wrap.querySelector('#urg-search-results').scrollIntoView({block:'start',behavior:'smooth'});return}
  if('urgMore' in b.dataset){viewState.more+=100;renderSearch();return}
  if(b.id==='urg-reset-colors'){delete A.data.settings.urgencyColors;if(save())notify('Default urgency colors restored.');renderUrgency(root,id)}
 });
 wrap.querySelector('#urg-search').oninput=e=>{viewState.search=e.target.value;viewState.more=100;renderSearch()};
 wrap.querySelector('#urg-filter').onchange=e=>{viewState.filter=e.target.value;viewState.more=100;renderSearch()};
 wrap.querySelector('#urg-colors').onsubmit=e=>{e.preventDefault();const d=Object.fromEntries(new FormData(e.target));if(LEVELS.some(k=>!/^#[0-9a-f]{6}$/i.test(d[k]||'')))return notify('All colors must be valid hexadecimal values.');A.data.settings.urgencyColors=Object.fromEntries(LEVELS.map(k=>[k,d[k]]));if(save())notify('Urgency colors saved.');renderUrgency(root,id)};
 renderSearch();
}
