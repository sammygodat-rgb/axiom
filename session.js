import {A,esc,md,button,go,save,record,sessionById,blocked,notify,modal,uid,date,activities,masteries} from './core.js';

const E=esc;
const now=()=>new Date().toISOString();
const today=()=>new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10);
const arr=v=>Array.isArray(v)?v:[];
const text=v=>typeof v==='string'?v:v==null?'':JSON.stringify(v);
const current=()=>A.curriculum;
const all=()=>arr(current()?.sessions);
const stored=id=>A.data.records[current().id+':'+id]||{};
const safeURL=url=>{try {const u=new URL(url);return ['http:','https:'].includes(u.protocol)?u.href:''} catch{return ''}};
const action=(label,kind,id='',cls='',extra='')=>'<button type="button" class="btn '+cls+'" data-action="'+E(kind)+'" data-id="'+E(id)+'" '+extra+'>'+E(label)+'</button>';
const checked=(x)=>x?' checked':'';
const opt=(v,t='')=>'<option value="'+E(v)+'">'+E(t||v)+'</option>';
const selectOpts=(xs,val)=>xs.map(x=>'<option '+(x===val?'selected':'')+' value="'+E(x)+'">'+E(x)+'</option>').join('');
const percent=(n,d)=>d?Math.round(n/d*100):0;
const bar=(n,d)=>'<div class="progress ax-progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+percent(n,d)+'"><span style="width:'+percent(n,d)+'%"></span></div>';
const heading=(title,sub='')=>'<div class="ax-heading"><h1>'+E(title)+'</h1>'+(sub?'<p class="muted">'+E(sub)+'</p>':'')+'</div>';
const desc=s=>current().subjects.find(x=>x.id===s.subject);
const moduleOf=s=>desc(s)?.modules?.find(x=>x.id===s.module);
const sessionName=id=>sessionById(id)?.title||id;
const subjectName=id=>current().subjects.find(s=>s.id===id)?.name||id;
const hours=m=>(Number(m||0)/60).toLocaleString(undefined,{maximumFractionDigits:1});
const minutesOf=l=>Number(l.minutes??l.duration??l.durationMinutes??0);
const relevantLog=(l,id)=> (!l.curriculumId||l.curriculumId===current().id||l.curriculum===current().id) && (!id || (l.sessionId??l.session)===id);
const sessionHours=id=>arr(A.data.logs).filter(l=>relevantLog(l,id)).reduce((a,l)=>a+minutesOf(l),0);
const pathways=()=>arr(current().pathways);
const pathSessions=(p)=>arr(p?.sessionIds).map(x=>typeof x==='string'?x:x.id);
const inPath=s=>pathways().some(p=>pathSessions(p).includes(s.id))||s.pathwayStage!=null;
const bookList=()=>A.data.bookmarks||(A.data.bookmarks=[]);
const records=()=>A.data.records;
const isBook=(s,url)=>bookList().some(b=>b.curriculumId===current().id&&b.sessionId===s.id&&b.url===url);
function link(label,url) {let u=safeURL(url);return u?'<a href="'+E(u)+'" target="_blank" rel="noopener noreferrer">'+E(label)+' ↗</a>':E(label)}
function state(s) {let r=stored(s.id);return r.mastery==='Mastered'?'Mastered':r.complete?'Completed':Object.values(r.checks||{}).some(Boolean)||r.mastery&&r.mastery!=='Not started'?'In progress':'Not started'}
function dependencies(s) {
 const v=blocked(s.id);
 if(Array.isArray(v)) return v.map(p=>typeof p==='string'?p:(p.id??p.sessionId)).filter(Boolean);
 return arr(s.prerequisites).filter(p=>!p.optional&&p.type!=='inferred'&&!stored(p.id).complete&&!['Proficient','Mastered'].includes(stored(p.id).mastery)).map(p=>p.id);
}
function titleLink(id){return action(id+' · '+sessionName(id),'open',id,'ax-inline')}
function modify(id,fn,redraw,msg){const r=record(id);fn(r);const ok=save();if(redraw)redraw();if(msg&&ok)notify(msg)}
function setComplete(s,val) {modify(s.id,r=>{r.complete=val;r.completedAt=val?now():null;r.completionHistory ||= [];r.completionHistory.push({date:now(),complete:val});if(val&&!r.reviewDate&&!r.reviewSuppressed){r.reviewDate=todayPlus(1);r.autoScheduledReview=r.reviewDate}if(!val&&r.autoScheduledReview&&r.reviewDate===r.autoScheduledReview&&!r.reviewFlag&&!r.reviews?.length){r.reviewDate='';delete r.autoScheduledReview}},null,val?'Session marked complete.':'Completion undone.')}
function todayPlus(d){let x=new Date();x.setDate(x.getDate()+d);return new Date(x.getTime()-x.getTimezoneOffset()*60000).toISOString().slice(0,10)}
function category(r){let s=(r.title||'').toLowerCase();return /exam|assessment|quiz/.test(s)?'Assessment':/textbook|openstax|calculus|physics volume|chemistry 2e|interactive linear algebra|elementary differential/.test(s)?'Textbook':/dataset|zenodo|measurement file|simulat/.test(s)?'Project / data':/lecture|course|ocw|onramp/.test(s)?'Lecture':/problem set|practice|cody|exercise/.test(s)?'Practice':'Reference'}
function badge(s){let r=stored(s.id),status=state(s),b=dependencies(s);return '<span class="tag ax-status '+(r.complete?'done':b.length?'blocked':'ready')+'">'+E(status==='Not started'?(b.length?'Blocked':'Available'):status)+'</span>'+(status==='Mastered'&&!r.complete?'<span class="tag">Incomplete</span>':'')+(status!=='Not started'&&b.length?'<span class="tag ax-status blocked">Prerequisites pending</span>':'')+(r.mastery&&r.mastery!=='Not started'&&r.mastery!==status?'<span class="tag">'+E(r.mastery)+'</span>':'')+(r.reviewFlag||r.reviewDate&&r.reviewDate<=today()?'<span class="tag ax-review">Review</span>':'')+(r.difficulty?'<span class="tag">Difficulty '+r.difficulty+'/5</span>':'')+(inPath(s)?'<span class="tag ax-path">Pathway</span>':'')}
function miniRow(s){
 let r=stored(s.id);
 return '<div class="ax-session-row"><label class="ax-check"><input type="checkbox" aria-label="Complete '+E(s.id)+'" data-action="complete" data-id="'+E(s.id)+'"'+checked(r.complete)+'></label><button type="button" class="ax-session-link" data-action="open" data-id="'+E(s.id)+'"><span class="ax-session-meta">'+E(s.id)+' · '+(s.minutes||60)+' min</span><strong>'+E(s.title)+'</strong><span class="ax-tags">'+badge(s)+'</span></button>'+action('›','open',s.id,'ax-arrow','aria-label="Open '+E(s.id)+'"')+'</div>';
}
let filter={q:'',subject:'',complete:'',difficulty:'',mastery:'',review:'',availability:'',path:''};
let expanded=new Set(), openModules=new Set(), searchOpen=true;
function matches(s){
 let r=stored(s.id);let q=filter.q.trim().toLowerCase(), searchable=[s.id,s.subject,subjectName(s.subject),s.title,s.source,s.objectives,s.practice,s.prereqText,JSON.stringify(s.resources),JSON.stringify(r.notes),JSON.stringify(r.mistakes)].map(text).join(' ').toLowerCase();
 return (!q||q.split(/\s+/).every(w=>searchable.includes(w)))&&(!filter.subject||s.subject===filter.subject)&&(!filter.complete||(filter.complete==='yes')===!!r.complete)&&(!filter.difficulty||Number(filter.difficulty)===Number(r.difficulty||0))&&(!filter.mastery||filter.mastery===(r.mastery||'Not started'))&&(!filter.review||(filter.review==='yes')===!!(r.reviewFlag||r.reviewDate&&r.reviewDate<=today()))&&(!filter.availability||(filter.availability==='blocked')===(dependencies(s).length>0))&&(!filter.path||pathSessions(pathways().find(p=>p.id===filter.path)).includes(s.id));
}
function stats(ss){
 const complete=ss.filter(s=>stored(s.id).complete).length;
 const mastered=ss.filter(s=>stored(s.id).mastery==='Mastered').length;
 const review=ss.filter(s=>stored(s.id).reviewFlag||stored(s.id).reviewDate&&stored(s.id).reviewDate<=today()).length;
 const ids=new Set(ss.map(s=>s.id));
 const mins=arr(A.data.logs).filter(l=>relevantLog(l)&&ids.has(l.sessionId??l.session)).reduce((a,l)=>a+minutesOf(l),0);
 return {complete,mastered,review,mins,planned:ss.reduce((a,s)=>a+(s.minutes||60),0)};
}
function statMarkup(ss){let x=stats(ss);return '<div class="ax-statline"><strong>'+x.complete+' / '+ss.length+' complete</strong><span>'+x.mastered+' mastered</span><span>'+x.review+' review</span><span>'+hours(x.mins)+' / '+hours(x.planned)+' h</span></div>'+bar(x.complete,ss.length)+'<div class="ax-statline muted"><span>'+percent(x.complete,ss.length)+'% completion</span><span>'+percent(x.mastered,ss.length)+'% mastery</span></div>'}
function fillCurriculum(root){
 let target=root.querySelector('#ax-curriculum-list');if(!target)return;
 const summaryStats=root.querySelector('#ax-curriculum-stats');if(summaryStats)summaryStats.innerHTML=statMarkup(all());
 const subset=all().filter(matches),q=filter.q.trim()&&searchOpen,path=pathways().find(p=>p.id===filter.path);
 root.querySelector('#ax-matchcount').textContent=subset.length+' matching sessions';
 root.querySelectorAll('.ax-subject-index [data-action="subject"]').forEach(b=>{b.classList.toggle('active',b.dataset.id===filter.subject);b.setAttribute('aria-current',b.dataset.id===filter.subject?'true':'false')});
 if(!subset.length){target.innerHTML='<p class="card empty">No sessions match these filters.</p>';return}
 const bind=(detail,kind,key,makeBody)=>{
   let body=detail.querySelector(':scope > .ax-detailbody, :scope > .ax-module-body');
   const draw=()=>{if(detail.open&&!body.dataset.drawn){makeBody(body);body.dataset.drawn='true'}if(!detail.open&&body.dataset.drawn){body.innerHTML='';delete body.dataset.drawn}};
   detail.addEventListener('toggle',()=>{let set=kind==='module'?openModules:expanded;if(!q){detail.open?set.add(key):set.delete(key)}draw()});
   draw();
 };
 if(path){
  let chosen=new Map(subset.map(s=>[s.id,s])),sorted=pathSessions(path).map(id=>chosen.get(id)).filter(Boolean);
  let stages=arr(path.stages);
  target.innerHTML='<section class="card ax-path-card"><h2>'+E(path.name)+'</h2>'+statMarkup(all().filter(s=>pathSessions(path).includes(s.id)))+'<p class="muted">'+hours(all().filter(s=>pathSessions(path).includes(s.id)&&!stored(s.id).complete).reduce((n,s)=>n+(s.minutes||60),0))+' planned hours remaining</p>'+action('Career reflection journal','career')+'<p class="muted">'+md(text(path.description))+'</p></section>'+
  (stages.length?stages.map((st,i)=>{let ss=arr(st.sessionIds).map(id=>chosen.get(id)).filter(Boolean);if(!ss.length)return '';return '<details class="card ax-subject" '+(expanded.has('stage'+i)||q?'open':'')+' data-group="stage'+i+'"><summary><div><strong>'+E(st.name)+'</strong><div class="muted">'+ss.length+' sessions</div></div></summary><div class="ax-detailbody"></div></details>'}).join(''):sorted.map(miniRow).join(''));
  target.querySelectorAll('[data-group]').forEach(el=>{let st=stages[Number(el.dataset.group.slice(5))];bind(el,'group',el.dataset.group,body=>{body.innerHTML=md(text(st.description||''))+arr(st.sessionIds).map(id=>chosen.get(id)).filter(Boolean).map(miniRow).join('')})});return;
 }
 const subjectSessions=new Map(current().subjects.map(sub=>[sub.id,subset.filter(s=>s.subject===sub.id)]));
 target.innerHTML=current().subjects.map(sub=>{
  let ss=subjectSessions.get(sub.id);if(!ss.length)return '';
  return '<details class="card ax-subject" data-group="'+E(sub.id)+'" '+(expanded.has(sub.id)||q?'open':'')+'><summary><div class="ax-summary"><div class="ax-sub-title"><span class="ax-initial">'+E(sub.id)+'</span><strong>'+E(sub.name)+'</strong></div>'+statMarkup(all().filter(s=>s.subject===sub.id))+'</div></summary><div class="ax-detailbody"></div></details>';
 }).join('');
 target.querySelectorAll('[data-group]').forEach(el=>{
   const sub=current().subjects.find(s=>s.id===el.dataset.group),ss=subjectSessions.get(sub.id);
   bind(el,'group',sub.id,body=>{
    body.innerHTML=arr(sub.modules).map(m=>{let ms=ss.filter(s=>s.module===m.id);if(!ms.length)return '';let key=sub.id+':'+m.id;return '<details class="ax-module" data-module="'+E(key)+'" data-id="'+E(m.id)+'" '+(openModules.has(key)||q?'open':'')+'><summary><div><strong>'+E(m.name)+'</strong><div class="muted">'+ms.filter(s=>stored(s.id).complete).length+' / '+ms.length+' complete</div></div></summary><div class="ax-module-body"></div></details>'}).join('')+ss.filter(s=>!arr(sub.modules).some(m=>m.id===s.module)).map(miniRow).join('')+'<details class="ax-info"><summary>Subject scope, prerequisites and sources</summary>'+md(text(sub.description||''))+'</details>';
    body.querySelectorAll('[data-module]').forEach(el=>bind(el,'module',el.dataset.module,box=>{box.innerHTML=ss.filter(s=>s.module===el.dataset.id).map(miniRow).join('')}));
   });
 });
}
export function renderCurriculum(root){
 const p=pathways();
 if(!p.some(x=>x.id===filter.path))filter.path='';
 if(filter.subject&&!current().subjects.some(s=>s.id===filter.subject))filter.subject='';
 root.innerHTML=heading('Curriculum',current().name||'Independent curriculum')+
 '<div class="card ax-curriculum-head"><div id="ax-curriculum-stats">'+statMarkup(all())+'</div><div class="row ax-wrap">'+action('Prerequisite map','map','')+action('Notes & mistakes','journal')+action('Bookmarks','bookmarks')+'</div></div>'+
 '<div class="ax-curriculum-layout"><aside class="ax-curriculum-side"><div class="card ax-filters"><label class="field">Search curriculum & records<input type="search" id="ax-search" placeholder="Subject, session, resource, note…" value="'+E(filter.q)+'"></label>'+
 '<label class="field">Learning pathway<select data-filter="path">'+opt('','Complete curriculum')+p.map(x=>opt(x.id,x.name+' · '+pathSessions(x).length+' sessions')).join('')+'</select></label>'+
 '<details '+(window.innerWidth>=1100?'open':'')+'><summary>Filters</summary><div class="ax-filtergrid"><label>Subject<select data-filter="subject">'+opt('','All subjects')+current().subjects.map(s=>opt(s.id,s.name)).join('')+'</select></label><label>Completion<select data-filter="complete">'+opt('','Any')+opt('yes','Complete')+opt('no','Incomplete')+'</select></label><label>Difficulty<select data-filter="difficulty">'+opt('','Any')+opt('0','Unrated')+[1,2,3,4,5].map(n=>opt(n)).join('')+'</select></label><label>Mastery<select data-filter="mastery">'+opt('','Any')+masteries.map(m=>opt(m)).join('')+'</select></label><label>Review<select data-filter="review">'+opt('','Any')+opt('yes','Needs review')+opt('no','Not flagged')+'</select></label><label>Prerequisites<select data-filter="availability">'+opt('','Any')+opt('available','Available')+opt('blocked','Blocked')+'</select></label></div>'+action('Clear filters','clear')+'</details>'+
 '<div class="row ax-wrap"><small id="ax-matchcount" class="muted"></small><span class="ax-flex"></span>'+action('Expand all','expand')+action('Collapse all','collapse')+'</div></div><section class="card ax-subject-index"><h2>Jump to subject</h2><div class="stack ax-index-list">'+action('All subjects','subject','')+current().subjects.map(sub=>action(sub.id+' · '+sub.name,'subject',sub.id)).join('')+'</div></section></aside><div class="ax-curriculum-tree stack"><div class="ax-tree-title"><h2>Course outline</h2><span class="muted">Expand subjects and modules to study.</span></div><div id="ax-curriculum-list" class="stack"></div>'+
 (current().sourceMarkdown?'<details class="card"><summary>Original source & academic boundaries</summary>'+md(text(current().description||''))+'</details>':'')+'</div></div>';
 root.querySelectorAll('[data-filter]').forEach(e=>e.value=filter[e.dataset.filter]||'');
 const refresh=()=>fillCurriculum(root);
 let debounce;
 root.querySelector('#ax-search').addEventListener('input',e=>{filter.q=e.target.value;searchOpen=true;clearTimeout(debounce);debounce=setTimeout(refresh,130)});
 root.querySelectorAll('[data-filter]').forEach(e=>e.addEventListener('change',()=>{filter[e.dataset.filter]=e.value;refresh()}));
 
 root.onclick=e=>{
  let b=e.target.closest('button[data-action]');if(!b)return;let a=b.dataset.action,id=b.dataset.id;
  if(a==='open')go('session',id);else if(a==='map')go('map');else if(a==='journal')go('journal');else if(a==='bookmarks')go('bookmarks');else if(a==='career')go('career');else if(a==='subject'){filter.subject=id;if(id)expanded.add(id);root.querySelector('[data-filter="subject"]').value=id;refresh()}else if(a==='clear'){filter={q:'',subject:'',complete:'',difficulty:'',mastery:'',review:'',availability:'',path:''};renderCurriculum(root)}else if(a==='expand'){searchOpen=true;current().subjects.forEach(s=>{expanded.add(s.id);arr(s.modules).forEach(m=>openModules.add(s.id+':'+m.id))});pathways().forEach(p=>arr(p.stages).forEach((st,i)=>expanded.add('stage'+i)));refresh()}else if(a==='collapse'){expanded.clear();openModules.clear();searchOpen=false;refresh()};
 };
 root.onchange=e=>{let c=e.target.closest('input[data-action="complete"]');if(c){let s=sessionById(c.dataset.id);if(s){setComplete(s,c.checked);refresh()}}};
 refresh();
}
let activeTab='study', nextSessionTab='', lastSession='', editing={};
const input=(label,name,val='',type='text',extra='')=>'<label class="field">'+E(label)+'<input '+extra+' name="'+E(name)+'" type="'+E(type)+'" value="'+E(val??'')+'"></label>';
const textarea=(label,name,val='',placeholder='')=>'<label class="field">'+E(label)+'<textarea rows="3" name="'+E(name)+'" placeholder="'+E(placeholder)+'">'+E(val??'')+'</textarea></label>';
const selector=(label,name,xs,val='')=>'<label class="field">'+E(label)+'<select name="'+E(name)+'">'+selectOpts(xs,val)+'</select></label>';
const card=(title,body,extra='')=>'<section class="card ax-section" '+extra+'><h2>'+E(title)+'</h2>'+body+'</section>';
const summary=(title,body,open=false)=>'<details class="card ax-section" '+(open?'open':'')+'><summary><strong>'+E(title)+'</strong></summary><div class="ax-detailbody">'+body+'</div></details>';
const formStart=(kind,id='')=>'<form class="ax-form" data-form="'+kind+'" data-edit="'+E(id)+'">';
const submit=(label)=>'<button type="submit" class="btn primary">'+E(label)+'</button>';
const noteText=n=>n.body??n.text??n.note??'';
const rdate=n=>n.modifiedAt||n.date||n.createdAt||'';
const dateLabel=v=>v?String(v).slice(0,10):'';
const listEmpty=(message)=>'<p class="muted">'+E(message)+'</p>';
const namedSession=(id)=>sessionById(id)||{};
const showNotes=(s,r)=>card('Session notes',formStart('note',editing.note||'')+input('Title','title',arr(r.notes).find(n=>n.id===editing.note)?.title||'')+textarea('Note (Markdown supported)','body',noteText(arr(r.notes).find(n=>n.id===editing.note)||{}),'# Heading, bullets, formulas…')+input('Tags (comma separated)','tags',arr(arr(r.notes).find(n=>n.id===editing.note)?.tags).join(', '))+'<div class="row ax-wrap">'+submit(editing.note?'Save note':'Add note')+(editing.note?action('Cancel','cancel-edit','note'):'')+'</div></form>'+
 (arr(r.notes).map(n=>'<article class="ax-entry"><div class="row ax-wrap"><strong>'+E(n.title||'Untitled note')+'</strong><small class="muted">'+E(dateLabel(rdate(n)))+'</small></div><div class="ax-note-text">'+md(noteText(n))+'</div><div class="row ax-wrap">'+arr(n.tags).map(t=>'<span class="tag">'+E(t)+'</span>').join('')+'</div><div class="row ax-wrap">'+action('Edit','edit-note',n.id)+action(n.bookmark?'Unbookmark':'Bookmark','bookmark-note',n.id)+action('Delete','delete-note',n.id)+'</div></article>').join('')||listEmpty('No notes saved.')));
const mistakeTypes=['Conceptual','Procedural','Calculation','Interpretation','Recall','Other'];
function showMistakes(s,r){
 let m=arr(r.mistakes).find(n=>n.id===editing.mistake)||{};
 return card('Mistake journal',formStart('mistake',m.id||'')+input('Concept','concept',m.concept||'','text','required')+textarea('Question / problem','question',m.question)+textarea('My original reasoning','originalReasoning',m.originalReasoning)+textarea('Correct reasoning','correctReasoning',m.correctReasoning)+selector('Mistake type','type',mistakeTypes,m.type||'Conceptual')+selector('Review priority','priority',['Low','Normal','High','Critical'],m.priority||'Normal')+input('Review date','reviewDate',m.reviewDate||'','date')+'<label class="ax-labelcheck"><input type="checkbox" name="reviewFlag"'+checked(m.reviewFlag??true)+'> Add to review queue</label><label class="ax-labelcheck"><input type="checkbox" name="resolved"'+checked(m.resolved===true||m.resolved==='Resolved')+'> Resolved</label><div class="row ax-wrap">'+submit(m.id?'Save mistake':'Record mistake')+(m.id?action('Cancel','cancel-edit','mistake'):'')+'</div></form>'+
 (arr(r.mistakes).map(m=>'<article class="ax-entry"><div class="row ax-wrap"><strong>'+E(m.concept||'Mistake')+'</strong><span class="tag">'+E(m.type||'')+'</span><span class="tag">'+E(m.priority||'Normal')+'</span>'+(m.resolved?'<span class="tag">Resolved</span>':'')+'</div><p>'+E(m.question||'')+'</p><p><b>Original:</b> '+E(m.originalReasoning||'—')+'</p><p><b>Correct:</b> '+E(m.correctReasoning||'—')+'</p><p class="muted">'+E(m.reviewFlag?'Review · '+(m.reviewDate||'unscheduled'):'Not flagged')+'</p><div class="row ax-wrap">'+action('Edit','edit-mistake',m.id)+action(m.resolved?'Reopen':'Resolve','resolve-mistake',m.id)+action(m.reviewFlag?'Remove review':'Flag review','review-mistake',m.id)+action('Delete','delete-mistake',m.id)+'</div></article>').join('')||listEmpty('No mistakes recorded.')));
}
const ascore=a=>Number(a.score??0),amax=a=>Number(a.maxScore??a.max??0);
function showAssessments(s,r){
 let a=arr(r.assessments).find(n=>n.id===editing.assessment)||{};
 return card('Assessment attempts',formStart('assessment',a.id||'')+input('Assessment name','name',a.name||s.title,'text','required')+input('Date','date',dateLabel(a.date)||today(),'date','required')+
 '<div class="ax-two">'+input('Score','score',a.score??'','number','min="0" step="any" required')+input('Maximum score','maxScore',a.maxScore??a.max??'','number','min=".01" step="any" required')+input('Time (minutes)','minutes',a.minutes??'','number','min="0" step="1"')+selector('Difficulty','difficulty',['1','2','3','4','5'],String(a.difficulty||3))+'</div>'+selector('Type','type',['Diagnostic','Practice','Cumulative assessment','Unit assessment','Research project','Independent assessment'],a.type||(s.title.toLowerCase().includes('diagnostic')?'Diagnostic':'Practice'))+input('Associated session IDs (comma separated)','sessionIds',arr(a.sessionIds).length?arr(a.sessionIds).join(', '):s.id)+textarea('Questions missed','questionsMissed',text(a.questionsMissed))+textarea('Weak concepts','weakConcepts',text(a.weakConcepts))+textarea('Notes','notes',a.notes||'')+'<div class="row ax-wrap">'+submit(a.id?'Update attempt':'Record attempt')+(a.id?action('Cancel','cancel-edit','assessment'):'')+'</div></form>'+
 (arr(r.assessments).map(a=>'<article class="ax-entry"><div class="row ax-wrap"><strong>'+E(a.name)+'</strong><span class="tag">'+E(amax(a)>0?percent(ascore(a),amax(a))+'%':'Unscored')+'</span></div><p>'+E(ascore(a))+' / '+E(amax(a))+' · '+E(dateLabel(a.date))+' · '+E(a.type||'Assessment')+'</p><p><b>Missed:</b> '+E(text(a.questionsMissed)||'—')+'</p><p><b>Weaknesses:</b> '+E(text(a.weakConcepts)||'—')+'</p><p>'+E(a.notes||'')+'</p><p class="muted">'+E(amax(a)>0?(percent(ascore(a),amax(a))>=80?'Mastery suggestion: potentially proficient; verify varied, independent application.':'Mastery suggestion: revisit weak concepts before progressing.'):'No score-based mastery suggestion.')+'</p><div class="row ax-wrap">'+action('Edit','edit-assessment',a.id)+action('Delete','delete-assessment',a.id)+'</div></article>').join('')||listEmpty('No attempts yet. Assessment performance does not automatically change mastery.')));
}
function showHistory(s,r){
 let logs=arr(A.data.logs).filter(l=>relevantLog(l,s.id)).sort((a,b)=>String(b.date).localeCompare(String(a.date)));
 return card('Study history','<div class="row ax-wrap"><strong>'+hours(sessionHours(s.id))+' actual hours</strong>'+action('Log time','manual',s.id)+'</div>'+ (logs.map(l=>'<div class="ax-entry"><strong>'+E(dateLabel(l.date))+' · '+E(minutesOf(l))+' min</strong><p>'+E(l.activity||'Study')+' '+E(l.notes||'')+'</p></div>').join('')||listEmpty('No time records.')))+
 card('Review history',arr(r.reviews).map(x=>'<article class="ax-entry"><strong>'+E(dateLabel(x.date||x.reviewedAt))+' · '+E(x.recall||x.rating||x.result||'Reviewed')+'</strong><p>'+E(x.notes||x.reason||'')+'</p></article>').join('')||listEmpty('No completed reviews.'))+
 card('Mastery and difficulty history',arr(r.masteryHistory).map(x=>'<div class="ax-entry">'+E(dateLabel(x.date))+' · '+E(x.mastery)+'</div>').join('')+arr(r.difficultyHistory).map(x=>'<div class="ax-entry">'+E(dateLabel(x.date))+' · '+E(x.difficulty)+'/5 '+E(x.reason||x.explanation||'')+'</div>').join('')||listEmpty('No historical ratings.'));
}
const baseInstructions='Begin with a substantive, academically rigorous lesson. Divide lessons into manageable sections without omitting necessary information. Teach conceptual understanding rather than memorization alone. Present one practice question at a time and wait for my answer before revealing the solution. Provide immediate, precise feedback. Track concepts I clearly understand, those I am shaky on, and those I repeatedly miss. Avoid unnecessarily drilling material I have already mastered. Spend additional time on weak areas and high-yield concepts. Include cumulative review of earlier material. Progress to more difficult applications only when understanding is demonstrated. Do not prematurely declare mastery after a single easy question. Distinguish knowledge gaps from procedural or calculation errors. Finish with an assessment aligned to the actual session objectives.';
const reportTemplate={sessionId:'SESSION-ID',conceptsCovered:[''],demonstratedConcepts:[''],weakConcepts:[''],incorrectReasoning:[''],assessment:{name:'Assessment name',score:0,maxScore:100,questionsMissed:['']},suggestedMastery:'Developing',suggestedReviewPriority:'Normal',nextSteps:[''],reviewQuestions:['']};
export function promptFor(kind,s,r){
 const mode={Learn:'Teach the session material from the beginning, diagnose necessary prerequisite gaps, and supply worked examples before independent practice.',Practice:'Give rigorous, varied problems aligned to the assigned exercises and applications; test independent selection of methods.',Review:'Target the recorded weaknesses, missed questions, previous reasoning errors, and weak prerequisite concepts. Test retention with new variants.',Assessment:'Assess the original learning objectives through independent, varied, closed-note questions. Do not provide hints or answers before a response. Report evidence by objective.'}[kind];
 let pref=A.data.settings?.tutoringInstructions||A.data.settings?.tutorInstructions||'';
 return [`Axiom independent study — ${kind}`,mode,baseInstructions,pref?'Additional tutoring preferences: '+pref:'',`Session: ${s.id}: ${s.title}`,`Subject: ${subjectName(s.subject)} · ${moduleOf(s)?.name||s.module||''} · ${s.minutes||60} planned minutes`,`Objectives: ${text(s.objectives)}`,`Prerequisite knowledge: ${text(s.prereqText)}`,`Prerequisites: ${arr(s.prerequisites).map(p=>p.id+' ('+p.type+(p.optional?', optional':'')+')').join(', ')}`,`Source / textbook / sections: ${text(s.source)}`,`Resources: ${arr(s.resources).map(x=>x.title+' — '+x.url).join('\n')}`,`Practice and assessment requirements: ${text(s.practice)}`,`Mastery: ${r.mastery||'Not started'}; difficulty: ${r.difficulty||'unrated'}; review reason: ${r.reviewReason||'none'}`,`Prior assessments: ${JSON.stringify(arr(r.assessments))}`,`Saved mistakes: ${JSON.stringify(arr(r.mistakes))}`,`Notes: ${arr(r.notes).map(n=>n.title+' — '+noteText(n)).join('\n')}`,`Previous reviews: ${JSON.stringify(arr(r.reviews))}`, 'Do not claim access to restricted material. If the assigned resource is inaccessible, disclose that and use a legitimate equivalent for the same objective. The curriculum is independent study; laboratory exercises are analysis or simulation only.', 'When I request a session report, return one JSON object in a code block using exactly this structure; list only actual observed results; use null for unscored assessment. Do not fabricate scores or mastery evidence. Suggested mastery must be one of Not started, Introduced, Developing, Shaky, Proficient, Mastered. Suggested review priority: Low, Normal, High, or Critical.',JSON.stringify({...reportTemplate,sessionId:s.id},null,2)].filter(Boolean).join('\n\n');
}
function showTutor(s,r){
 const prompts=card('ChatGPT study prompts','<p class="muted">Copy a prompt to ChatGPT for tutoring. Axiom does not send your personal records, receive conversation results, or use an API; you decide what to share.</p>'+['Learn','Practice','Review','Assessment'].map(k=>'<details class="ax-entry"><summary><strong>'+E(k)+' prompt</strong></summary><textarea class="ax-prompt" rows="6" readonly id="p-'+k+'">'+E(promptFor(k,s,r))+'</textarea>'+action('Copy prompt','copy',k,'primary')+' <a class="btn" href="https://chatgpt.com/" target="_blank" rel="noopener noreferrer">Open ChatGPT ↗</a></details>').join(''));
 const reports=card('Import study report','<p class="muted">Paste the JSON report from the tutor. Validate and preview it, edit if necessary, then explicitly confirm. Existing notes and mastery are not replaced.</p><label class="field">Report JSON<textarea id="ax-report" rows="9" placeholder="'+E(JSON.stringify({...reportTemplate,sessionId:s.id},null,2))+'"></textarea></label><div class="row ax-wrap">'+action('Validate preview','preview-report',s.id,'primary')+action('Manual entry','manual-report',s.id)+'</div><div id="ax-report-preview"></div>');
 return '<div class="ax-records-grid"><div class="stack">'+prompts+'</div><div class="stack">'+reports+'</div></div>';
}
export function validateReport(value,s){
 let d;
 if(value.length>250000)throw Error('Report is too large.');
 try{d=JSON.parse(value.trim().replace(/^\x60\x60\x60(?:json)?\s*/i,'').replace(/\s*\x60\x60\x60$/,''))}catch{throw Error('Invalid JSON. Use a single JSON object.')}
 if(!d||typeof d!=='object'||Array.isArray(d))throw Error('Report must be an object.');
 if(d.sessionId!==s.id)throw Error('Session ID must match '+s.id+'.');
 let clean={sessionId:s.id};
 for(let k of ['conceptsCovered','demonstratedConcepts','weakConcepts','incorrectReasoning','nextSteps','reviewQuestions']){
  let v=d[k]??[];
  if(!Array.isArray(v)||v.some(x=>typeof x!=='string'||x.length>10000))throw Error(k+' must be an array of text.');
  clean[k]=v.filter(x=>x.trim());
 }
 if(d.suggestedMastery!=null&&!masteries.includes(d.suggestedMastery))throw Error('Unknown mastery value.');
 clean.suggestedMastery=d.suggestedMastery||'';
 if(d.suggestedReviewPriority!=null&&!['Low','Normal','High','Critical'].includes(d.suggestedReviewPriority))throw Error('Unknown priority.');
 clean.suggestedReviewPriority=d.suggestedReviewPriority||'';
 if(d.assessment!=null){
  let a=d.assessment;
  if(!a||typeof a!=='object'||typeof a.name!=='string'||!Number.isFinite(a.score)||!Number.isFinite(a.maxScore)||a.score<0||a.maxScore<=0||a.score>a.maxScore)throw Error('Assessment requires a name and numeric score from zero to maximum; use null if unscored.');
  if(a.questionsMissed!=null&&(!Array.isArray(a.questionsMissed)||a.questionsMissed.some(x=>typeof x!=='string')))throw Error('questionsMissed must be an array of text.');
  clean.assessment={name:a.name,score:a.score,maxScore:a.maxScore,questionsMissed:arr(a.questionsMissed)};
 }
 return clean;
}
function reportText(d){let groups=['conceptsCovered','demonstratedConcepts','weakConcepts','incorrectReasoning','nextSteps','reviewQuestions'];return groups.map(k=>'## '+k.replace(/([A-Z])/g,' $1').replace(/^./,x=>x.toUpperCase())+'\n'+arr(d[k]).map(v=>'- '+v).join('\n')).join('\n\n')+'\n\nSuggested mastery: '+(d.suggestedMastery||'—')+'\nSuggested review priority: '+(d.suggestedReviewPriority||'—')}
function showStudy(s,r){
 const b=dependencies(s),tasks=arr(s.tasks).length?s.tasks:[{id:'source',text:'Study: '+text(s.source)},{id:'practice',text:'Practice: '+text(s.practice)}];
 const n=tasks.filter(x=>r.checks?.[x.id]).length;
 let resources=arr(s.resources);
 const readiness=card('Prerequisite readiness','<p>'+md(text(s.prereqText||'No prerequisite knowledge listed.'))+'</p>'+
 (b.length?'<div class="ax-warning"><strong>Prerequisites remain incomplete</strong><div class="ax-prereq-list">'+b.map(titleLink).join('')+'</div><p>Proceed only if you can demonstrate equivalent prerequisite competence.</p><label class="ax-labelcheck"><input data-change="override" type="checkbox"'+checked(r.overridePrerequisites)+'> Acknowledge / allow prerequisite override</label></div>':'<p class="ax-positive">No unresolved required session dependencies.</p>')+(r.overridePrerequisites&&!b.length?'<label class="ax-labelcheck"><input data-change="override" type="checkbox" checked> Prerequisite override active — uncheck to remove</label>':'')+
 (arr(s.prerequisites).length?'<div class="ax-prereq-list">'+arr(s.prerequisites).map(p=>'<div class="row ax-wrap">'+titleLink(p.id)+'<small class="muted">'+E(p.type||'documented')+(p.optional?' · optional/conditional':'')+'</small></div>').join('')+'</div>':'')+
 action('Open dependency map','map',s.id));
 const objectives=card('Learning objectives',md(text(s.objectives)));
 const reading=card('Lesson & assigned reading',md(text(s.source))+'<details class="ax-info"><summary>Subject textbook and access references</summary>'+md(text(desc(s)?.description||''))+'</details>');
 const resourcesCard=card('Educational resources',resources.length?resources.map((x,i)=>'<div class="ax-resource"><div><small class="muted">'+E(x.category||category(x))+'</small><strong>'+link(x.title,x.url)+'</strong>'+ (x.description?'<p>'+E(x.description)+'</p>':'')+'</div>'+action(isBook(s,x.url)?'★':'☆','bookmark-resource',String(i),'ax-book','aria-label="'+(isBook(s,x.url)?'Remove bookmark':'Bookmark resource')+'"')+'</div>').join(''):listEmpty('No direct links are documented for this session. See bibliographic references above.'));
 const practice=card('Practice and assessment',md(text(s.practice)));
 const moduleInstructions=(moduleOf(s)?.description?summary('Module instructions',md(text(moduleOf(s).description))):'');
 const checklist=card('Session checklist','<div class="ax-statline"><strong>'+n+' / '+tasks.length+' tasks</strong><span>'+percent(n,tasks.length)+'%</span></div>'+bar(n,tasks.length)+'<div class="ax-checklist">'+tasks.map((t,i)=>'<article class="ax-task"><label class="ax-labelcheck"><input type="checkbox" data-check="'+E(t.id)+'"'+checked(r.checks?.[t.id])+'><span>'+md(text(t.text))+'</span></label>'+action(r.subreviews?.[t.id]?'Flagged':'Flag review','task-review',t.id,'ax-small')+'</article>').join('')+'</div><p class="muted">Partial progress is saved automatically. Completion and mastery are independent.</p>'+action(r.complete?'Undo session completion':'Mark entire session complete','session-complete',s.id,r.complete?'':'primary'));
 const difficulty=card('Difficulty & mastery','<label class="field">Mastery<select data-change="mastery">'+selectOpts(masteries,r.mastery||'Not started')+'</select></label><p class="muted">Completion does not automatically establish mastery.</p><label>Difficulty</label><div class="row ax-rating">'+[1,2,3,4,5].map(i=>action(String(i),'difficulty',String(i),r.difficulty===i?'primary':'','aria-label="Difficulty '+i+' of 5" aria-pressed="'+(r.difficulty===i)+'"')).join('')+'</div><p class="muted">'+E(['Unrated','Very easy','Easy','Moderate','Difficult','Very difficult'][r.difficulty||0])+'</p>'+formStart('difficultyReason')+textarea('What made this difficult?','reason',r.difficultyReason||'')+submit('Save difficulty explanation')+'</form>');
 const review=card('Review flag',formStart('reviewFlag')+'<label class="ax-labelcheck"><input type="checkbox" name="flag"'+checked(r.reviewFlag)+'> Mark for review</label>'+input('Review date','due',r.reviewDate||'','date')+textarea('Reason / important weak concept','reason',r.reviewReason||'')+selector('Review priority','priority',['Low','Normal','High','Critical'],r.reviewPriority||'Normal')+'<div class="row ax-wrap">'+submit('Save review settings')+action('Review now','review',s.id)+'</div></form>');
 const related=summary('Related sessions and unlocks',(()=>{let following=all().filter(x=>arr(x.prerequisites).some(p=>p.id===s.id));let related=all().filter(x=>x.id!==s.id&&x.subject===s.subject&&x.module===s.module&&!following.includes(x)).slice(0,8);return '<h3>Direct dependents ('+following.length+')</h3><div class="ax-prereq-list">'+(following.map(x=>titleLink(x.id)).join('')||listEmpty('No direct dependents.'))+'</div><h3>Same module</h3><div class="ax-prereq-list">'+related.map(x=>titleLink(x.id)).join('')+'</div>'})());
 const original=summary('Original session text',md(text(s.raw||'')));
 const notesPreview=arr(r.notes).slice(-2).reverse().map(note=>'<div class="ax-entry"><strong>'+E(note.title||'Untitled note')+'</strong><p class="ax-note-preview">'+E(noteText(note))+'</p></div>').join('')||listEmpty('No notes yet. Keep questions and observations close to your learning materials.');
 const notes=card('Study notes',notesPreview+'<div class="row ax-wrap">'+action('Open notes & records','tab','records')+'</div>');
 const part=(key,content)=>content?'<div class="ax-part ax-part-'+key+'">'+content+'</div>':'';
 return '<div class="ax-workbench"><div class="ax-work-main">'+part('readiness',readiness)+part('objectives',objectives)+part('reading',reading)+part('practice',practice)+part('module',moduleInstructions)+part('checklist',checklist)+part('related',related)+part('original',original)+'</div><aside class="ax-work-tools" aria-label="Study resources and controls">'+part('resources',resourcesCard)+part('notes',notes)+part('difficulty',difficulty)+part('review',review)+'</aside></div>';
}
function renderTabs(s,r){return '<div class="ax-session-top card"><div class="row ax-wrap"><span class="tag">'+E(s.id)+'</span>'+(s.alignment?'<span class="tag">'+E(s.alignment)+'</span>':'')+'<span class="tag">'+(s.minutes||60)+' min planned</span><span class="tag">'+hours(sessionHours(s.id))+' h actual</span>'+badge(s)+'</div><h1>'+E(s.title)+'</h1><p class="muted">'+E(subjectName(s.subject))+' · '+E(moduleOf(s)?.name||s.module||'')+'</p><div class="row ax-wrap">'+action('Start timer','timer',s.id,'primary')+action('Log time','manual',s.id)+action(r.reviewFlag?'Unflag review':'Flag review','quick-review',s.id)+'</div></div><div class="ax-tabs" role="tablist" aria-label="Session workspace">'+[['study','Study'],['records','Records'],['tutor','Tutor']].map(([k,t])=>action(t,'tab',k,activeTab===k?'primary':'','role="tab" aria-selected="'+(activeTab===k)+'"')).join('')+'</div>'}
function cleanup(r){for(let k of ['notes','mistakes','assessments','masteryHistory','difficultyHistory','reviews']) r[k] ||= [];r.checks ||= {};r.subreviews ||= {}}
function refreshSame(root,s){const top=window.scrollY;renderSession(root,s.id);requestAnimationFrame(()=>window.scrollTo(0,top))}
export function renderSession(root,id){
 let s=sessionById(id);if(!s){root.innerHTML='<div class="card"><p>Session not found.</p>'+action('Curriculum','curriculum')+'</div>';root.onclick=()=>go('curriculum');return}
 if(lastSession!==current().id+':'+id){activeTab=nextSessionTab||'study';nextSessionTab='';editing={};lastSession=current().id+':'+id}
 const r=record(id);cleanup(r);
 const redraw=()=>refreshSame(root,s);
 root.innerHTML='<div class="row ax-wrap ax-breadcrumb">'+action('‹ Curriculum','curriculum')+action('Dependency map','map',s.id)+action('Review urgency','urgency',s.id)+'</div>'+renderTabs(s,r)+'<div class="stack ax-page-panel">'+(activeTab==='study'?showStudy(s,r):activeTab==='records'?'<div class="ax-records-grid ax-personal-records"><div class="ax-record-notes stack"><div class="ax-record-note-form">'+showNotes(s,r)+'</div><div class="ax-record-history stack">'+showHistory(s,r)+'</div></div><div class="ax-record-assess stack"><div class="ax-record-mistakes">'+showMistakes(s,r)+'</div><div class="ax-record-assessments">'+showAssessments(s,r)+'</div></div></div>':showTutor(s,r))+'</div>';
 root.onclick=async e=>{
  let b=e.target.closest('button[data-action]');if(!b)return;
  const a=b.dataset.action,k=b.dataset.id;
  if(a==='curriculum'){go('curriculum');return}
  if(a==='open'){go('session',k);return}
  if(['map','timer','manual','review','urgency'].includes(a)){go(a,k||id);return}
  if(a==='tab'){activeTab=k;editing={};redraw();return}
  if(a==='session-complete'){setComplete(s,!r.complete);redraw();return}
  if(a==='difficulty'){const n=Number(k);modify(id,x=>{x.difficulty=n;x.difficultyHistory.push({date:now(),difficulty:n,reason:x.difficultyReason||''})},redraw,'Difficulty recorded.');return}
  if(a==='quick-review'){modify(id,x=>{x.reviewFlag=!x.reviewFlag;if(x.reviewFlag){x.reviewDate ||=today();x.reviewSuppressed=x.reviewDisabled=false}else{x.reviewDate='';x.reviewSuppressed=x.reviewDisabled=true}},redraw,'Review flag updated.');return}
  if(a==='task-review'){modify(id,x=>{if(x.subreviews[k]){delete x.subreviews[k];if(!Object.keys(x.subreviews).length&&x.reviewReason?.startsWith('Subtopic: ')){x.reviewFlag=false;x.reviewReason='';x.reviewDate='';x.reviewSuppressed=x.reviewDisabled=true}}else{x.subreviews[k]={date:today(),reason:arr(s.tasks).find(t=>t.id===k)?.text||k};x.reviewFlag=true;x.reviewSuppressed=x.reviewDisabled=false;x.reviewDate ||=today();x.reviewReason='Subtopic: '+x.subreviews[k].reason}},redraw,'Subtopic review updated.');return}
  if(a==='bookmark-resource'){const res=arr(s.resources)[Number(k)];if(!res)return;let list=bookList(), i=list.findIndex(b=>b.curriculumId===current().id&&b.sessionId===s.id&&b.url===res.url);
   if(i>=0)list.splice(i,1);else list.push({id:uid(),curriculumId:current().id,sessionId:s.id,url:res.url,title:res.title,date:now()});save();redraw();notify(i>=0?'Bookmark removed.':'Resource bookmarked.');return}
  if(a==='copy'){const ta=root.querySelector('#p-'+k);if(!ta)return;try{await navigator.clipboard.writeText(ta.value);notify('Prompt copied.')}catch{ta.select();try{if(document.execCommand('copy'))notify('Prompt copied.');else notify('Select and copy the prompt manually.')}catch{notify('Select and copy the prompt manually.')}}return}
  if(a==='preview-report'){
   const inp=root.querySelector('#ax-report');const preview=root.querySelector('#ax-report-preview');
   try{let d=validateReport(inp.value,s);preview.innerHTML='<div class="ax-entry ax-report-box"><h3>Validated report</h3>'+md(reportText(d))+(d.assessment?'<p><strong>Assessment:</strong> '+E(d.assessment.name)+' · '+E(d.assessment.score)+' / '+E(d.assessment.maxScore)+'</p>':'')+
   '<p class="muted">Review or edit the normalized JSON before saving. A note will be appended, and any assessment or mistakes will be added as new records. Mastery remains unchanged.</p><textarea id="ax-confirm-report" rows="9">'+E(JSON.stringify(d,null,2))+'</textarea>'+action('Confirm import','confirm-report',s.id,'primary')+'</div>'}
   catch(err){preview.innerHTML='<p role="alert" class="ax-warning">'+E(err.message)+'</p>'}return;
  }
  if(a==='manual-report'){activeTab='records';redraw();notify('Add a session note, mistake, or assessment manually.');return}
  if(a==='confirm-report'){
   try{let v=validateReport(root.querySelector('#ax-confirm-report').value,s);let signature=JSON.stringify(v);
    if(arr(r.importedReports).includes(signature)){notify('This exact report has already been imported.');return}
    modify(id,x=>{x.importedReports ||= [];x.importedReports.push(signature);x.notes.push({id:uid(),title:'Imported study report',body:reportText(v),tags:['study report'],createdAt:now(),modifiedAt:now()});
     v.weakConcepts.forEach((concept,i)=>x.mistakes.push({id:uid(),concept,question:'Imported report',originalReasoning:v.incorrectReasoning[i]||'',correctReasoning:'',type:'Conceptual',priority:v.suggestedReviewPriority||'Normal',reviewFlag:true,reviewDate:today(),resolved:false,date:now()}));
     if(v.assessment)x.assessments.push({...v.assessment,id:uid(),date:today(),type:'Independent assessment',sessionIds:[s.id],weakConcepts:v.weakConcepts,notes:'Imported study report',percentage:percent(v.assessment.score,v.assessment.maxScore)});
     if(v.weakConcepts.length){x.reviewFlag=true;x.reviewDate ||=today();x.reviewSuppressed=x.reviewDisabled=false;x.reviewReason='Imported report: '+v.weakConcepts.join('; ')}
    },()=>{activeTab='records';redraw()},'Report imported. Existing mastery and notes preserved.');
   }catch(err){notify(err.message)}return;
  }
  if(a==='cancel-edit'){delete editing[k];redraw();return}
  if(a.startsWith('edit-')){editing[a.slice(5)]=k;redraw();let f=root.querySelector('[data-edit="'+CSS.escape(k)+'"]');f?.scrollIntoView({block:'start'});return}
  if(a==='bookmark-note'){modify(id,x=>{let n=x.notes.find(n=>n.id===k);if(n)n.bookmark=!n.bookmark},redraw,'Note bookmark updated.');return}
  if(a==='resolve-mistake'||a==='review-mistake'){modify(id,x=>{let m=x.mistakes.find(m=>m.id===k);if(!m)return;if(a==='resolve-mistake'){m.resolved=!m.resolved;if(m.resolved){m.reviewFlag=false;m.reviewDate=''}}else{m.reviewFlag=!m.reviewFlag;if(m.reviewFlag){m.reviewDate ||=today();m.resolved=false}else m.reviewDate=''}},redraw,'Mistake updated.');return}
  if(a.startsWith('delete-')){
   let kind=a.slice(7),field={note:'notes',mistake:'mistakes',assessment:'assessments'}[kind];
   if(field&&confirm('Permanently delete this '+kind+'?'))modify(id,x=>{x[field]=x[field].filter(v=>v.id!==k);delete editing[kind]},redraw,'Deleted.');return
  }
 };
 root.onchange=e=>{
  const t=e.target;
  if(t.dataset.check){modify(id,x=>{x.checks[t.dataset.check]=t.checked;if(t.checked)x.startedAt ||=now()},redraw);return}
  if(t.dataset.change==='override'){modify(id,x=>{x.overridePrerequisites=t.checked},redraw);return}
  if(t.dataset.change==='mastery'){
   if(!masteries.includes(t.value))return;
   modify(id,x=>{x.mastery=t.value;x.masteryHistory.push({date:now(),mastery:t.value});x.masteredAt=t.value==='Mastered'?now():null},redraw,'Mastery updated.');return;
  }
 };
 root.onsubmit=e=>{
  let f=e.target.closest('form[data-form]');if(!f)return;e.preventDefault();
  let d=Object.fromEntries(new FormData(f)),kind=f.dataset.form,edited=f.dataset.edit;
  if(kind==='difficultyReason'){modify(id,x=>{x.difficultyReason=d.reason;let last=x.difficultyHistory.at(-1);if(last)last.reason=d.reason},redraw,'Difficulty explanation saved.');return}
  if(kind==='reviewFlag'){modify(id,x=>{x.reviewFlag=!!d.flag;x.reviewDate=d.due||(d.flag?today():'');x.reviewReason=d.reason;x.reviewPriority=d.priority;x.reviewSuppressed=!x.reviewDate&&!x.reviewFlag},redraw,'Review settings saved.');return}
  if(kind==='note'){
   if(!d.body.trim()&&!d.title.trim()){notify('Enter a note or title.');return}
   modify(id,x=>{let n=x.notes.find(y=>y.id===edited);let fields={title:d.title.trim(),body:d.body,tags:d.tags.split(',').map(v=>v.trim()).filter(Boolean),modifiedAt:now()};if(n)Object.assign(n,fields);else x.notes.push({id:uid(),createdAt:now(),...fields});delete editing.note},redraw,'Note saved.');return
  }
  if(kind==='mistake'){
   if(!d.concept.trim()){notify('A concept is required.');return}
   modify(id,x=>{let m=x.mistakes.find(y=>y.id===edited);let fields={...d,resolved:!!d.resolved,reviewFlag:!!d.reviewFlag&&!d.resolved,reviewDate:d.resolved?'':d.reviewDate||(d.reviewFlag?today():''),modifiedAt:now()};if(m)Object.assign(m,fields);else x.mistakes.push({id:uid(),date:now(),...fields});delete editing.mistake},redraw,'Mistake saved.');return
  }
  if(kind==='assessment'){
   let score=Number(d.score),maxScore=Number(d.maxScore),sessionIds=d.sessionIds.split(',').map(x=>x.trim()).filter(Boolean);
   if(!Number.isFinite(score)||!Number.isFinite(maxScore)||score<0||maxScore<=0||score>maxScore){notify('Score must be between zero and the positive maximum.');return}
   if(!sessionIds.length||sessionIds.some(x=>!sessionById(x))){notify('Enter valid session IDs in this curriculum.');return}
   modify(id,x=>{let a=x.assessments.find(y=>y.id===edited),fields={...d,score,maxScore,max:maxScore,percentage:percent(score,maxScore),minutes:Number(d.minutes)||0,difficulty:Number(d.difficulty),sessionIds:[...new Set(sessionIds)],subject:s.subject,sessionId:s.id};if(a)Object.assign(a,fields);else x.assessments.push({id:uid(),...fields});delete editing.assessment},redraw,'Assessment saved.');return
  }
 };
}
function journalSearch(root,type){
 let q=(root.querySelector('#ax-journal-search')?.value||'').trim().toLowerCase();
 let out=root.querySelector('#ax-journal-results');
 let entries=[];
 for(let s of all()){let r=stored(s.id);for(let n of arr(r.notes))entries.push({type:'Note',s,n,title:n.title||'Untitled note',body:noteText(n)});for(let n of arr(r.mistakes))entries.push({type:'Mistake',s,n,title:n.concept||'Mistake',body:[n.question,n.originalReasoning,n.correctReasoning].filter(Boolean).join('\n')});for(let n of arr(r.assessments))entries.push({type:'Assessment',s,n,title:n.name||'Assessment',body:ascore(n)+' / '+amax(n)+' · '+(n.notes||'')})}
 entries=entries.filter(x=>(type==='All'||x.type===type)&&(!q||[x.s.id,x.s.title,x.title,x.body,JSON.stringify(x.n)].join(' ').toLowerCase().includes(q))).sort((a,b)=>String(rdate(b.n)).localeCompare(String(rdate(a.n))));
 out.innerHTML=entries.map(x=>'<article class="card ax-entry"><div class="row ax-wrap"><span class="tag">'+E(x.type)+'</span><span class="muted">'+E(x.s.id)+' · '+E(dateLabel(rdate(x.n)))+'</span></div><h2>'+E(x.title)+'</h2><div class="ax-note-text">'+(x.type==='Note'?md(x.body):E(x.body))+'</div>'+action('Open session','open',x.s.id)+'</article>').join('')||'<p class="card empty">No matching records. Record notes, mistakes, or assessment attempts from a session.</p>';
}
export function renderJournal(root){
 root.innerHTML=heading('Academic journal','Search notes, mistakes, and assessments across the active curriculum.')+'<div class="card"><label class="field">Search records<input type="search" id="ax-journal-search" placeholder="Concept, title, session…"></label><label class="field">Record type<select id="ax-journal-type">'+['All','Note','Mistake','Assessment'].map(x=>opt(x)).join('')+'</select></label></div><div id="ax-journal-results" class="stack"></div>';
 const run=()=>journalSearch(root,root.querySelector('#ax-journal-type').value);root.querySelector('#ax-journal-search').oninput=run;root.querySelector('#ax-journal-type').onchange=run;
 root.onclick=e=>{let b=e.target.closest('[data-action="open"]');if(b){lastSession='';nextSessionTab='records';go('session',b.dataset.id)}};run();
}
export function renderBookmarks(root){
 let resources=bookList().filter(x=>x.curriculumId===current().id);let notes=all().flatMap(s=>arr(stored(s.id).notes).filter(n=>n.bookmark).map(n=>({n,s})));
 root.innerHTML=heading('Bookmarks','Resources and important notes saved from your sessions.')+card('Resources',resources.map(b=>'<article class="ax-entry"><strong>'+link(b.title,b.url)+'</strong><p class="muted">'+E(b.sessionId)+'</p><div class="row ax-wrap">'+action('Open session','open',b.sessionId)+action('Remove','remove',b.id)+'</div></article>').join('')||listEmpty('No resources bookmarked.'))+card('Notes',notes.map(({n,s})=>'<article class="ax-entry"><strong>'+E(n.title||'Untitled note')+'</strong><p class="muted">'+E(s.id)+'</p><div class="ax-note-text">'+md(noteText(n))+'</div>'+action('Open session','open',s.id)+'</article>').join('')||listEmpty('No notes bookmarked.'));
 root.onclick=e=>{let b=e.target.closest('button[data-action]');if(!b)return;if(b.dataset.action==='open')go('session',b.dataset.id);else if(b.dataset.action==='remove'){A.data.bookmarks=bookList().filter(x=>x.id!==b.dataset.id);save();renderBookmarks(root);notify('Bookmark removed.')}};
}
