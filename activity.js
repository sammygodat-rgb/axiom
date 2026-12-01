// Study activity, review queue, planning, career reflections.
import {A,esc,md,go,save,record,sessionById,blocked,notify,uid,activities,recommend,recommendReviews} from './core.js';

const E=v=>esc(String(v??''));
const today=()=>localDate(new Date());
function localDate(d){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
function addDays(day,n){let d=new Date(day+'T12:00:00');d.setDate(d.getDate()+n);return localDate(d)}
function pretty(day){return day?new Date(day.slice(0,10)+'T12:00:00').toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'}):'Unscheduled'}
const sum=(xs,f=x=>x.minutes)=>xs.reduce((a,x)=>a+(Number(f(x))||0),0);
const hours=m=>(m/60).toLocaleString(undefined,{maximumFractionDigits:1})+' h';
const current=()=>A.curriculum.id;
const currentLogs=()=>A.data.logs.filter(l=>l.curriculumId===current());
const r0=id=>A.data.records[current()+':'+id]||{};
const s0=id=>A.curriculum.sessions.find(s=>s.id===id);
const name=id=>s0(id)?.title||id||'Independent study';
const subjectName=id=>A.curriculum.subjects.find(s=>s.id===id)?.name||id;
const safeMinutes=(n,max=1440)=>Number.isFinite(+n)&&+n>0&&+n<=max;
const options=(items,val='')=>items.map(v=>'<option value="'+E(v)+'"'+(v===val?' selected':'')+'>'+E(v)+'</option>').join('');
const sessionOptions=(id='',allowEmpty=true)=> (allowEmpty?'<option value="">Independent / unassigned</option>':'')+A.curriculum.subjects.map(sub=>'<optgroup label="'+E(sub.name)+'">'+A.curriculum.sessions.filter(s=>s.subject===sub.id).map(s=>'<option value="'+E(s.id)+'"'+(id===s.id?' selected':'')+'>'+E(s.id+' · '+s.title)+'</option>').join('')+'</optgroup>').join('');
const subjectOptions=(id='')=>'<option value="">No subject assigned</option>'+A.curriculum.subjects.map(s=>'<option value="'+E(s.id)+'"'+(s.id===id?' selected':'')+'>'+E(s.name)+'</option>').join('');
const head=(eyebrow,title,sub)=>'<header class="activity-head"><div class="eyebrow">'+E(eyebrow)+'</div><h1>'+E(title)+'</h1><p class="muted">'+E(sub)+'</p></header>';
const open=(root,view)=>root.querySelectorAll('[data-open]').forEach(b=>b.addEventListener('click',()=>go(view,b.dataset.open)));
const nav=(root)=>root.querySelectorAll('[data-nav]').forEach(b=>b.addEventListener('click',()=>go(b.dataset.nav,b.dataset.id||undefined)));
const empty=text=>'<div class="empty">'+E(text)+'</div>';
const validId=id=>!id||!!s0(id);
function changed(msg,render){const ok=save();if(ok&&msg)notify(msg);render?.()}
function activityList(){return Array.isArray(activities)?activities:['Learning','Reading','Practice','Assessment','Review','Research','Project work','Independent study']}

// Timer uses wall-clock timestamps rather than relying on a foreground interval.
export function elapsedTimer(t=A.data.timer,now=Date.now()){
 if(!t)return 0;
 return Math.max(0,Number(t.elapsedMs)||0)+(t.runningSince?Math.max(0,now-Number(t.runningSince)):0);
}
function clock(ms){let n=Math.floor(ms/1000);return [Math.floor(n/3600),Math.floor(n/60)%60,n%60].map(x=>String(x).padStart(2,'0')).join(':')}
export function timerTick(){
 const t=A.data.timer; const value=clock(elapsedTimer(t));
 document.querySelectorAll('[data-timer-clock]').forEach(e=>{e.textContent=value});
}
export function renderTimer(root,id){
 const t=A.data.timer;
 const active=t?.curriculumId===current();
 const chosen=active?t.sessionId:(id||'');
 root.innerHTML=head('FOCUS • STUDY TIME','Study timer','Track actual time, not the planned duration.')+
 '<section class="card timer-face"><span class="tag">'+(t?(t.runningSince?'Running':'Paused'):'Ready')+'</span><div class="timer-clock" data-timer-clock>'+clock(elapsedTimer(t))+'</div><p>'+E(t?(active?name(t.sessionId):'Active timer belongs to another curriculum'):'Choose a session or start independent study.')+'</p>'+
 '<form id="timerForm" class="stack"><label>Session<select name="sessionId" '+(t?'disabled':'')+'>'+sessionOptions(chosen)+'</select></label><label>Subject if independent<select name="subject" '+(t?'disabled':'')+'>'+subjectOptions(t?.subject||s0(chosen)?.subject)+'</select></label><label>Activity<select name="activity" '+(t?'disabled':'')+'>'+options(activityList(),t?.activity||'Learning')+'</select></label><label>Notes<textarea name="notes" placeholder="Optional details" '+(t?'disabled':'')+'>'+E(t?.notes)+'</textarea></label>'+
 '<div class="row wrap">'+(!t?'<button type="submit" class="primary">Start timer</button>':(t.runningSince?'<button type="button" class="primary" data-act="pause">Pause</button>':'<button type="button" class="primary" data-act="resume">Resume</button>')+'<button type="button" data-act="stop">Stop &amp; save</button><button type="button" data-act="reset">Reset</button>')+'</div></form><p class="muted">Your timer survives closing or minimizing Axiom. Paused time is excluded. Stop to save the elapsed interval once.</p></section>'+
 '<section class="card row wrap"><button data-nav="manual" data-id="'+E(id||'')+'">Log time manually</button><button data-nav="history">Study history</button>'+(chosen?'<button data-nav="session" data-id="'+E(chosen)+'">Back to session</button>':'')+'</section>';
 const redraw=()=>renderTimer(root,id);
 root.querySelector('#timerForm').addEventListener('submit',e=>{
  e.preventDefault();if(A.data.timer)return;
  const fd=new FormData(e.target);let sid=String(fd.get('sessionId')||'');
  if(!validId(sid)||!activityList().includes(String(fd.get('activity')||'')))return notify('Choose a valid session and activity.');
  A.data.timer={id:uid(),curriculumId:current(),sessionId:sid,subject:s0(sid)?.subject||String(fd.get('subject')||''),activity:String(fd.get('activity')||'Learning'),date:today(),notes:String(fd.get('notes')||''),elapsedMs:0,runningSince:Date.now(),createdAt:new Date().toISOString()};
  changed('Timer started.',redraw);
 });
 root.querySelectorAll('[data-act]').forEach(b=>b.addEventListener('click',()=>{
  const t=A.data.timer;if(!t)return;
  switch(b.dataset.act){
   case 'pause':t.elapsedMs=elapsedTimer(t);t.runningSince=null;changed('Paused.',redraw);break;
   case 'resume':if(!t.runningSince)t.runningSince=Date.now();changed('Resumed.',redraw);break;
   case 'reset':if(confirm('Discard this elapsed interval? It has not been logged.')){A.data.timer=null;changed('Timer cleared.',redraw);}break;
   case 'stop':{
    const ms=elapsedTimer(t); if(ms>=12*60*60*1000&&!confirm('This timer exceeds 12 hours. Save the full elapsed interval?'))return; if(ms<1000){notify('No meaningful elapsed time to save.');return}
    const minutes=Math.max(.01,Math.round(ms/600)/100);
    if(!A.data.logs.some(l=>l.id===t.id)) A.data.logs.push({id:t.id,curriculumId:t.curriculumId,sessionId:t.sessionId,subject:t.subject||'',date:t.date,minutes,activity:t.activity,notes:t.notes,createdAt:new Date().toISOString(),source:'timer'});
    A.data.timer=null;changed('Saved '+minutes+' minutes.',redraw);break;
   }
  }
 }));
 nav(root);
}

function manualForm(id='',log=null){
 return '<form class="stack" id="manualForm"><label>Session<select name="sessionId">'+sessionOptions(log?.sessionId??id)+'</select></label><label>Subject if independent<select name="subject">'+subjectOptions(log?.subject||s0(id)?.subject)+'</select></label><label>Date<input required type="date" name="date" value="'+E(log?.date||today())+'"></label><label>Duration in minutes<input required type="number" name="minutes" min="0.01" max="1440" step="0.01" value="'+E(log?.minutes||60)+'"></label><label>Activity type<select name="activity">'+options(activityList(),log?.activity||'Learning')+'</select></label><label>Notes<textarea name="notes">'+E(log?.notes)+'</textarea></label><div class="row wrap"><button class="primary" type="submit">'+(log?'Save changes':'Save time record')+'</button><button type="button" data-nav="history">View history</button></div></form>';
}
function bindManual(root,log=null,onFinish){
 root.querySelector('#manualForm').addEventListener('submit',e=>{
  e.preventDefault();const d=Object.fromEntries(new FormData(e.target));
  if(!safeMinutes(d.minutes)||!/^\d{4}-\d{2}-\d{2}$/.test(d.date)||!validId(d.sessionId)||!activityList().includes(d.activity))return notify('Check the date, session, activity, and duration.');
  const payload={sessionId:d.sessionId,subject:s0(d.sessionId)?.subject||d.subject||'',date:d.date,minutes:Number(d.minutes),activity:d.activity,notes:d.notes};
  if(log){Object.assign(log,payload)}else{
   const duplicate=A.data.logs.some(l=>l.curriculumId===current()&&l.sessionId===d.sessionId&&l.date===d.date&&l.minutes===+d.minutes&&l.activity===d.activity&&(l.subject||'')===payload.subject&&l.notes===d.notes);
   if(duplicate&&!confirm('An identical time record already exists. Save another?'))return;
   A.data.logs.push({id:uid(),curriculumId:current(),...payload,createdAt:new Date().toISOString(),source:'manual'});
  }
  changed('Time record saved.',onFinish);
 });
}
export function renderManual(root,id){
 root.innerHTML=head('STUDY RECORDS','Log study time','Add a real study interval, including work outside Axiom.')+'<section class="card">'+manualForm(id)+'</section>';
 bindManual(root,null,()=>go('history'));nav(root);
}
export function renderHistory(root){
 const logs=currentLogs().sort((a,b)=>b.date.localeCompare(a.date)||String(b.createdAt||'').localeCompare(String(a.createdAt||'')));
 root.innerHTML=head('PERSONAL ARCHIVE','Study history','Review and correct your actual study-time records.')+
 '<div class="grid activity-metrics"><div class="card"><span class="muted">Logged</span><strong>'+hours(sum(logs))+'</strong></div><div class="card"><span class="muted">Records</span><strong>'+logs.length+'</strong></div><div class="card"><span class="muted">Review time</span><strong>'+hours(sum(logs.filter(l=>l.activity==='Review')))+'</strong></div></div>'+
 '<div class="row wrap"><button class="primary" data-nav="manual">New time record</button><button data-nav="timer">Timer</button></div><section class="card"><div class="row wrap"><label>Search history<input type="search" id="historyQ" placeholder="Session, date, type or notes"></label><label>Activity<select id="historyType"><option value="">All activities</option>'+options(activityList())+'</select></label></div><div id="historyList"></div></section><div id="logEditor"></div>';
 let limit=100;
 function list(){const q=root.querySelector('#historyQ').value.toLowerCase(),type=root.querySelector('#historyType').value;
  let rows=logs.filter(l=>(!type||type===l.activity)&&(!q||[l.date,l.sessionId,name(l.sessionId),subjectName(l.subject),l.activity,l.notes].join(' ').toLowerCase().includes(q)));
  const box=root.querySelector('#historyList');
  box.innerHTML=rows.length?rows.slice(0,limit).map(l=>'<article class="activity-list-item"><div><strong>'+E(l.sessionId?l.sessionId+' · '+name(l.sessionId):'Independent study')+'</strong><div class="muted">'+E(pretty(l.date))+' · '+E(l.activity)+(l.subject?' · '+E(subjectName(l.subject)):'')+' · '+E(l.minutes)+' min</div>'+(l.notes?'<p>'+E(l.notes)+'</p>':'')+'</div><div class="row wrap"><button data-edit="'+E(l.id)+'">Edit</button><button data-delete="'+E(l.id)+'">Delete</button></div></article>').join('')+(rows.length>limit?'<button id="moreLogs">Load '+Math.min(100,rows.length-limit)+' more</button>':''):empty('No recorded study time matches this view.');
  box.querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>{const l=logs.find(x=>x.id===b.dataset.edit);let editor=root.querySelector('#logEditor');editor.innerHTML='<section class="card"><h2>Edit time record</h2>'+manualForm(l.sessionId,l)+'</section>';bindManual(editor,l,()=>renderHistory(root));nav(editor);editor.scrollIntoView({block:'start',behavior:'smooth'})});
  box.querySelectorAll('[data-delete]').forEach(b=>b.onclick=()=>{if(confirm('Delete this time record?')){A.data.logs=A.data.logs.filter(x=>x.id!==b.dataset.delete);changed('Deleted record.',()=>renderHistory(root))}});
  box.querySelector('#moreLogs')?.addEventListener('click',()=>{limit+=100;list()});
 }
 root.querySelector('#historyQ').oninput=()=>{limit=100;list()};root.querySelector('#historyType').onchange=()=>{limit=100;list()};list();nav(root);
}

// Transparent adaptive review intervals. A recall judgment affects a separate
// schedule; it does not automatically change session mastery/completion.
const intervals=[1,3,7,14,30,60,90];
export function nextReviewInterval(previous,recall){
 const ix=Math.max(0,intervals.indexOf(+previous));
 if(recall==='Forgot')return 1;
 if(recall==='Difficult')return intervals[Math.max(0,ix-1)];
 if(recall==='Good')return intervals[Math.min(intervals.length-1,ix+(previous?1:0))];
 if(recall==='Easy')return intervals[Math.min(intervals.length-1,ix+(previous?2:1))];
 throw new Error('Invalid recall value');
}
function queue(){
 const items=[], context=A.urgencyContext?.(new Date());
 for(const session of A.curriculum.sessions){
  const r=r0(session.id),u=A.urgency?.(session,r,new Date(),context),weak=['Introduced','Developing','Shaky'].includes(r.mastery),last=(r.reviews||[]).at(-1);
  if(r.reviewFlag||r.reviewDate||(!r.reviewSuppressed&&!r.reviewDisabled&&u?.level==='high')||(!r.reviewSuppressed&&!r.reviewDisabled&&(r.complete||r.mastery&&r.mastery!=='Not started')&&(weak||r.difficulty>=4||(r.assessments||[]).some(a=>(Number(a.score)/(Number(a.maxScore||a.maximum||a.max)||1))<.8)))){
   items.push({session,r,date:r.reviewDate||'',reasons:[r.reviewFlag?'Manually marked':null,r.reviewReason||null,u&&u.score!==null?'Estimated urgency: '+u.level:null,weak?'Mastery: '+r.mastery:null,r.difficulty>=4?'Difficulty '+r.difficulty+'/5':null,last?'Last review '+pretty(last.date):null].filter(Boolean)});
  }
  for(const m of r.mistakes||[])if(!m.resolved&&(m.reviewFlag||m.reviewDate)){items.push({session,r,m,date:m.reviewDate||'',reasons:['Mistake: '+(m.concept||m.question||'Recorded weakness'),m.priority?'Priority: '+m.priority:null].filter(Boolean)})}
  for(const [key,t] of Object.entries(r.subreviews||{}))if(!t.reviewSuppressed){items.push({session,r,m:{...t,id:'sub:'+key,concept:t.reason||'Flagged subtopic',subtopic:true},date:t.reviewDate||t.date||'',reasons:['Flagged subtopic']})}
 }
 return items.sort((a,b)=>String(a.date||'9999').localeCompare(String(b.date||'9999'))||((b.r.difficulty||0)-(a.r.difficulty||0)));
}
function reviewRow(it){let {session,r,m}=it;return '<article class="activity-list-item"><div><span class="tag">'+E(it.date?pretty(it.date):'Unscheduled')+'</span> <small>'+E(session.id)+'</small><strong>'+E(m?m.concept||m.question||session.title:session.title)+'</strong><p class="muted">'+E(it.reasons.join(' · ')||'Scheduled review')+'</p></div><div class="row wrap"><button class="primary" data-review="'+E(session.id)+'" data-mistake="'+E(m?.id||'')+'">Review</button><button data-postpone="'+E(session.id)+'" data-mistake="'+E(m?.id||'')+'">+3 days</button><button data-remove-review="'+E(session.id)+'" data-mistake="'+E(m?.id||'')+'">Remove</button></div></article>'}
export function renderReview(root,id,mid=''){
 const entries=queue(),now=today(), selected=s0(id);
 const recommendations=recommendReviews().slice(0,5);
 const r=selected?r0(id):null,m=mid.startsWith('sub:')?{...(r?.subreviews?.[mid.slice(4)]||{}),id:mid,concept:r?.subreviews?.[mid.slice(4)]?.reason,subtopic:true}:r?.mistakes?.find(x=>x.id===mid);
 const prev=(r?.reviews||[]).filter(x=>(x.mistakeId||'')===mid).sort((a,b)=>String(a.date).localeCompare(String(b.date))).at(-1);
 const sections=[['Overdue',entries.filter(x=>x.date&&x.date<now)],['Due today',entries.filter(x=>x.date===now)],['Flagged & weak concepts',entries.filter(x=>!x.date)],['Upcoming',entries.filter(x=>x.date>now)]];
 root.innerHTML=head('SPACED PRACTICE','Review','Recall first. Then record how well you actually understood the material.')+
 '<div class="row"><button data-nav="urgency">Knowledge decay map</button><button data-nav="weekly">Weekly report</button></div><div class="grid activity-metrics"><div class="card"><span class="muted">Overdue</span><strong>'+sections[0][1].length+'</strong></div><div class="card"><span class="muted">Due today</span><strong>'+sections[1][1].length+'</strong></div><div class="card"><span class="muted">Upcoming</span><strong>'+sections[3][1].length+'</strong></div></div>'+
 (selected?'<section class="card" id="reviewWorkspace"><div class="eyebrow">'+E(selected.id)+'</div><h2>'+E(m?m.concept||m.question||selected.title:selected.title)+'</h2><p>'+E(m?(m.subtopic?'Retrieve and explain this flagged task independently.':'Retrieve and correct your original reasoning before checking the explanation.'):selected.objectives||'Recall the learning objectives independently before looking at the sources.')+'</p>'+(m&&!m.subtopic?'<details><summary>Check recorded correction</summary><p>'+E(m.correctReasoning||m.correct||m.correction||'No correction saved.')+'</p></details>':'<button data-nav="session" data-id="'+E(id)+'">Open source session</button>')+
 '<form id="recallForm" class="stack"><label>Review date<input required type="date" name="date" value="'+now+'"></label><label>Minutes spent<input type="number" name="minutes" min="0" max="1440" step=".01" value="0"></label><label>Notes / remaining weakness<textarea name="notes"></textarea></label><fieldset><legend>Recall quality</legend><div class="recall-options">'+['Forgot','Difficult','Good','Easy'].map((x,i)=>'<label class="recall-choice"><input type="radio" name="recall" value="'+x+'" required><span>'+x+'</span><small>'+['1 day','Shorter','Longer','Much longer'][i]+'</small></label>').join('')+'</div></fieldset><button class="primary" type="submit">Complete review</button></form><p class="muted">Previous interval: '+E(prev?.intervalDays||'not recorded')+'. Review results do not change mastery automatically.</p><h3>Review history</h3>'+((r.reviews||[]).length?(r.reviews||[]).slice().reverse().slice(0,12).map(h=>'<div class="activity-list-item"><strong>'+E(pretty(h.date))+' · '+E(h.recall)+'</strong><p class="muted">'+E(h.minutes||0)+' min · next '+E(pretty(h.nextDate))+'</p><p>'+E(h.notes||'')+'</p></div>').join(''):empty('No previous reviews for this session.'))+'</section>':'')+
 '<section class="card"><h2>Recommended review</h2>'+ (recommendations.length?recommendations.map(({session,reason})=>'<article class="activity-list-item"><div><strong>'+E(session.id+' · '+session.title)+'</strong><p class="muted">'+E(reason)+'</p></div><button data-review="'+E(session.id)+'">Review</button></article>').join(''):empty('No recommended review yet. Complete or flag a session to begin.'))+'</section>'+
 '<section class="card"><h2>Schedule a review</h2><form id="scheduleReview" class="stack"><label>Session<select name="sessionId" required><option value="">Choose a session</option>'+sessionOptions(id,false)+'</select></label><label>Date<input type="date" name="date" required value="'+now+'"></label><label>Reason<input name="reason" placeholder="Optional review reason"></label><button type="submit">Schedule</button></form></section>'+
 sections.map(([title,items],i)=>'<section class="card"><h2>'+E(title)+' <span class="tag">'+items.length+'</span></h2><div data-review-list="'+i+'">'+(items.length?items.slice(0,40).map(reviewRow).join(''):empty('Nothing in this group.'))+'</div>'+(items.length>40?'<button data-show-group="'+i+'">Show all '+items.length+'</button>':'')+'</section>').join('')+
 '<p class="muted">Intervals follow a simple local 1, 3, 7, 14, 30, 60, 90-day heuristic, adjusted by recall. This is not evidence of mastery or a scientifically optimal schedule.</p>';
 function bindQueue(){root.querySelectorAll('[data-review]').forEach(b=>b.onclick=()=>{renderReview(root,b.dataset.review,b.dataset.mistake||'');root.querySelector('#reviewWorkspace')?.scrollIntoView({behavior:'smooth',block:'start'})});
 root.querySelectorAll('[data-postpone],[data-remove-review]').forEach(b=>b.onclick=()=>{let sid=b.dataset.postpone||b.dataset.removeReview,rec=record(sid),target=b.dataset.mistake?.startsWith('sub:')?rec.subreviews?.[b.dataset.mistake.slice(4)]:b.dataset.mistake?rec.mistakes.find(x=>x.id===b.dataset.mistake):rec;if(!target)return;if(b.dataset.postpone){target.reviewDate=addDays(today(),3);target.reviewCalendarId=null;target.reviewFlag=true;target.reviewSuppressed=false;target.reviewDisabled=false;}else{if(b.dataset.mistake?.startsWith('sub:'))delete rec.subreviews[b.dataset.mistake.slice(4)];else{target.reviewDate='';target.reviewFlag=false;target.reviewCalendarId=null;target.reviewSuppressed=true;target.reviewDisabled=true;}}changed(b.dataset.postpone?'Review postponed.':'Removed from queue.',()=>renderReview(root,id,mid))})}
 bindQueue();nav(root);
 root.querySelectorAll('[data-show-group]').forEach(b=>b.onclick=()=>{let i=Number(b.dataset.showGroup),items=sections[i][1];root.querySelector('[data-review-list="'+i+'"]').innerHTML=items.map(reviewRow).join('');b.remove();bindQueue()});
 root.querySelector('#recallForm')?.addEventListener('submit',e=>{
  e.preventDefault();const d=Object.fromEntries(new FormData(e.target)),minutes=Number(d.minutes||0);
  if(!['Forgot','Difficult','Good','Easy'].includes(d.recall)||!Number.isFinite(minutes)||minutes<0||minutes>1440||!/^\d{4}-\d{2}-\d{2}$/.test(d.date))return notify('Check review information.');
  const rec=record(id);rec.reviews||=[];const intervalDays=nextReviewInterval(prev?.intervalDays,d.recall),nextDate=addDays(d.date,intervalDays);
  const h={id:uid(),date:d.date,recall:d.recall,minutes,notes:d.notes,intervalDays,nextDate,...(mid?{mistakeId:mid}:{})};
  rec.reviews.push(h);const target=mid.startsWith('sub:')?rec.subreviews?.[mid.slice(4)]:mid?rec.mistakes.find(x=>x.id===mid):rec;
  if(target){target.reviewFlag=false;target.reviewSuppressed=false;target.reviewDisabled=false;target.reviewDate=nextDate;target.reviewCalendarId=null;}
  if(minutes>0)A.data.logs.push({id:h.id,curriculumId:current(),sessionId:id,subject:selected.subject,date:d.date,minutes,activity:'Review',notes:d.notes,createdAt:new Date().toISOString(),source:'review'});
  changed('Review recorded. Next: '+pretty(nextDate),()=>renderReview(root,id,mid));
 });
 root.querySelector('#scheduleReview').onsubmit=e=>{e.preventDefault();const d=Object.fromEntries(new FormData(e.target));if(!s0(d.sessionId))return notify('Select a valid session.');Object.assign(record(d.sessionId),{reviewFlag:true,reviewDate:d.date,reviewReason:d.reason,reviewSuppressed:false,reviewDisabled:false,reviewCalendarId:null});changed('Review scheduled.',()=>renderReview(root,d.sessionId));};
}

let monthAnchor='';
let proposed=[];
function getMonth(day=today()){return day.slice(0,7)+'-01'}
function monthShift(day,n){let d=new Date(day+'T12:00:00');d.setMonth(d.getMonth()+n);return getMonth(localDate(d))}
function dayCapacity(){return Math.min(1440,Math.max(0,+A.data.settings.dailyGoal||0))}
const planMinutes=e=>Number(e.minutes)||s0(e.sessionId)?.minutes||60;
const events=()=>A.data.calendar.filter(e=>e.curriculumId===current());
function syncCalendarReview(entry){
 if(entry.type!=='Review'||!entry.sessionId)return;
 const rec=record(entry.sessionId);
 Object.assign(rec,{reviewFlag:true,reviewDate:entry.date,reviewReason:entry.notes||'Scheduled in study calendar',reviewSuppressed:false,reviewDisabled:false,reviewCalendarId:entry.id});
}
function detachCalendarReview(entry){
 if(entry?.type!=='Review'||!entry.sessionId)return;
 const rec=record(entry.sessionId);
 if(rec.reviewCalendarId!==entry.id)return;
 const other=events().filter(e=>e.id!==entry.id&&e.type==='Review'&&e.sessionId===entry.sessionId&&e.date>=today()).sort((a,b)=>a.date.localeCompare(b.date))[0];
 if(other)syncCalendarReview(other);else Object.assign(rec,{reviewCalendarId:null,reviewFlag:false,reviewDate:'',reviewSuppressed:true,reviewDisabled:true});
}
export function scheduleWeek(start){
 const result=[], settings=A.data.settings;
 const allowed=Array.isArray(settings.days)?settings.days:[0,1,2,3,4,5,6];
 const saved=events(), reviews=queue().filter(q=>q.date&&q.date<=addDays(start,6)).sort((a,b)=>a.date.localeCompare(b.date));
 const scheduled=new Set(saved.filter(e=>e.date>=start&&e.type==='Study').map(e=>e.sessionId));
 const priority=(s)=>((settings.career&&s.pathwayStage?150-s.pathwayStage*4:0)+(settings.priorities?.includes(s.subject)?40:0)+(r0(s.id).checks&&Object.values(r0(s.id).checks).some(Boolean)?20:0));
 const suggested=A.curriculum.sessions.filter(s=>!r0(s.id).complete&&!scheduled.has(s.id)&&blocked(s).length===0).sort((a,b)=>priority(b)-priority(a));
 let availableWeek= Math.max(0,(Number(settings.weeklyGoal)||0)-sum(saved.filter(e=>e.date>=start&&e.date<=addDays(start,6)&&['Study','Review'].includes(e.type)),planMinutes));
 const handled=new Set();
 for(let i=0;i<7;i++){
  const d=addDays(start,i);if(!allowed.includes(new Date(d+'T12:00:00').getDay())||saved.some(x=>x.date===d&&x.type==='Unavailable'))continue;
  let remaining=Math.min(availableWeek,Math.max(0,dayCapacity()-sum(saved.filter(x=>x.date===d&&['Study','Review'].includes(x.type)),planMinutes)));
  const r=reviews.find(x=>!handled.has(x.session.id)&&x.date<=d&&!saved.some(e=>e.sessionId===x.session.id&&e.type==='Review'&&e.date===d));
  if(r&&remaining>=15&&availableWeek>=15){result.push({id:uid(),curriculumId:current(),sessionId:r.session.id,date:d,type:'Review',notes:'Suggested due review',minutes:15});handled.add(r.session.id);remaining-=15;availableWeek-=15}
  while(remaining>0&&suggested.length){
   const ix=suggested.findIndex(s=>s.minutes<=remaining&&s.minutes<=availableWeek);if(ix<0)break;
   const s=suggested.splice(ix,1)[0];result.push({id:uid(),curriculumId:current(),sessionId:s.id,date:d,type:'Study',notes:'Suggested eligible session',minutes:s.minutes});remaining-=s.minutes;availableWeek-=s.minutes;
  }
 }
 return result;
}
function eventTitle(e){return e.sessionId?e.sessionId+' · '+name(e.sessionId):e.notes||e.type}
export function renderCalendar(root){
 if(!monthAnchor)monthAnchor=getMonth();
 const saved=events(),monthEnd=monthShift(monthAnchor,1), firstWeekday=new Date(monthAnchor+'T12:00:00').getDay();
 // Month length is calendar arithmetic; use a direct count to avoid daylight-saving boundary rounding.
 const days=new Date(Number(monthEnd.slice(0,4)),Number(monthEnd.slice(5,7))-1,0).getDate();
 const scheduledReviews=queue().filter(x=>x.date&&!saved.some(e=>e.type==='Review'&&e.date===x.date&&e.sessionId===x.session.id)).map(x=>({date:x.date,type:'Review due',sessionId:x.session.id,notes:x.m?.concept||x.session.title,derived:true}));
 const display=[...saved,...scheduledReviews];
 const remaining=sum(A.curriculum.sessions.filter(s=>!r0(s.id).complete),s=>s.minutes);
 const weekly=Number(A.data.settings.weeklyGoal)||0, estimate=weekly>0?addDays(today(),Math.ceil(remaining/weekly*7)):'';
 root.innerHTML=head('ACADEMIC PLANNING','Study calendar','Plan sessions, reviews, deadlines, and unavailable days.')+
 '<div class="grid activity-metrics"><div class="card"><span class="muted">Remaining planned</span><strong>'+hours(remaining)+'</strong></div><div class="card"><span class="muted">Weekly target</span><strong>'+hours(weekly)+'</strong></div><div class="card"><span class="muted">Target-based estimate</span><strong>'+E(estimate?pretty(estimate):'No estimate')+'</strong></div></div><p class="muted">Estimate assumes the current weekly target can be met; additional remediation and review can extend it.</p>'+
 '<section class="card"><div class="row activity-calendar-controls"><button id="prevMonth" aria-label="Previous month">‹</button><h2>'+E(new Date(monthAnchor+'T12:00:00').toLocaleDateString(undefined,{month:'long',year:'numeric'}))+'</h2><button id="nextMonth" aria-label="Next month">›</button><button id="thisMonth">Today</button></div><div class="activity-calendar-grid">'+['S','M','T','W','T','F','S'].map(x=>'<span class="muted weekday">'+x+'</span>').join('')+Array(firstWeekday).fill('<span></span>').join('')+Array.from({length:days},(_,i)=>{const day=addDays(monthAnchor,i);const es=display.filter(e=>e.date===day);return '<button class="calendar-date '+(day===today()?'calendar-today':'')+' '+(es.some(e=>e.type==='Unavailable')?'calendar-unavailable':'')+'" data-day="'+day+'" aria-label="'+E(pretty(day)+', '+es.length+' events')+'"><span>'+Number(day.slice(-2))+'</span><small>'+ (es.length?es.length+' •':'')+'</small></button>'}).join('')+'</div><div id="calendarDay"></div></section>'+
 '<section class="card"><h2>Schedule entry</h2><form id="calendarForm" class="stack"><input name="editId" type="hidden"><label>Date<input name="date" type="date" required value="'+today()+'"></label><label>Type<select name="type">'+options(['Study','Review','Deadline','Unavailable'],'Study')+'</select></label><label>Session (optional for deadlines / unavailable days)<select name="sessionId">'+sessionOptions('')+'</select></label><label>Planned minutes<input type="number" name="minutes" value="60" min="0" max="1440"></label><label>Notes / deadline title<textarea name="notes"></textarea></label><button class="primary" type="submit">Save schedule entry</button><button id="clearCalendarForm" type="button">New entry / clear form</button></form></section>'+
 '<section class="card"><h2>Generate a suggested seven-day schedule</h2><p class="muted">Uses current availability, daily and weekly goals, subject priorities, pathway priority, and actual prerequisite completion. At most one due-review block per day. Already scheduled sessions are excluded; only currently eligible material is proposed.</p><form id="suggestForm" class="stack"><label>Start date<input type="date" required value="'+today()+'" name="start"></label><button type="submit">Preview suggested schedule</button></form><div id="suggestedPlan"></div></section>'+
 '<section class="card"><h2>Availability and goals</h2><form id="availabilityForm" class="stack"><label>Daily study target (minutes)<input name="daily" type="number" min="0" max="1440" required value="'+E(dayCapacity())+'"></label><label>Weekly study target (minutes)<input name="weekly" type="number" min="0" max="10080" required value="'+E(weekly)+'"></label><fieldset><legend>Available weekdays</legend><div class="recall-options">'+['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map((x,i)=>'<label><input type="checkbox" name="weekday" value="'+i+'" '+((A.data.settings.days||[0,1,2,3,4,5,6]).includes(i)?'checked':'')+'>'+x+'</label>').join('')+'</div></fieldset><fieldset><legend>Subject priorities</legend><div class="subject-priority-list">'+A.curriculum.subjects.map(s=>'<label><input type="checkbox" name="priority" value="'+E(s.id)+'" '+((A.data.settings.priorities||[]).includes(s.id)?'checked':'')+'>'+E(s.name)+'</label>').join('')+'</div></fieldset><button type="submit">Save availability</button></form></section>'+
 '<section class="card"><h2>Upcoming schedule</h2><div id="calendarUpcoming"></div></section>';
 const form=root.querySelector('#calendarForm');
 function resetForm(d=today()){form.reset();form.elements.editId.value='';form.elements.date.value=d;}
 function renderRows(box,rows){
  box.innerHTML=rows.length?rows.map(e=>'<article class="activity-list-item"><div><span class="tag">'+E(e.type)+'</span><strong>'+E(eventTitle(e))+'</strong><small class="muted">'+E(pretty(e.date))+(e.type==='Study'||e.type==='Review'?' · '+planMinutes(e)+' min':'')+'</small>'+(e.notes&&e.sessionId?'<p>'+E(e.notes)+'</p>':'')+'</div><div class="row wrap">'+(e.sessionId?'<button data-nav="'+(e.type.includes('Review')?'review':'session')+'" data-id="'+E(e.sessionId)+'">Open</button>':'')+(!e.derived?'<button data-edit-event="'+E(e.id)+'">Edit</button><button data-delete-event="'+E(e.id)+'">Delete</button>':'')+'</div></article>').join(''):empty('No scheduled events.');
  nav(box);
  box.querySelectorAll('[data-edit-event]').forEach(b=>b.onclick=()=>{const e=saved.find(x=>x.id===b.dataset.editEvent);if(!e)return;for(const k of ['date','type','sessionId','minutes','notes'])form.elements[k].value=e[k]??(k==='minutes'?60:'');form.elements.editId.value=e.id;form.scrollIntoView({behavior:'smooth',block:'start'})});
  box.querySelectorAll('[data-delete-event]').forEach(b=>b.onclick=()=>{if(confirm('Delete schedule entry?')){detachCalendarReview(saved.find(e=>e.id===b.dataset.deleteEvent));A.data.calendar=A.data.calendar.filter(e=>e.id!==b.dataset.deleteEvent);changed('Schedule updated.',()=>renderCalendar(root))}});
 }
 function showDay(d){let box=root.querySelector('#calendarDay');box.innerHTML='<h3>'+E(pretty(d))+'</h3><div class="calendar-day-rows"></div><button id="addDay">Add entry for this date</button>';renderRows(box.querySelector('.calendar-day-rows'),display.filter(e=>e.date===d));box.querySelector('#addDay').onclick=()=>{resetForm(d);form.scrollIntoView({behavior:'smooth',block:'start'})};}
 root.querySelectorAll('[data-day]').forEach(b=>b.onclick=()=>{root.querySelectorAll('[data-day]').forEach(x=>x.classList.remove('calendar-selected'));b.classList.add('calendar-selected');showDay(b.dataset.day)});
 showDay(today().slice(0,7)===monthAnchor.slice(0,7)?today():monthAnchor);
 root.querySelector('#prevMonth').onclick=()=>{monthAnchor=monthShift(monthAnchor,-1);renderCalendar(root)};
 root.querySelector('#nextMonth').onclick=()=>{monthAnchor=monthShift(monthAnchor,1);renderCalendar(root)};
 root.querySelector('#thisMonth').onclick=()=>{monthAnchor=getMonth();renderCalendar(root)};
 root.querySelector('#clearCalendarForm').onclick=()=>resetForm();
 form.onsubmit=e=>{e.preventDefault();let d=Object.fromEntries(new FormData(form));let minutes=Number(d.minutes);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(d.date)||!['Study','Review','Deadline','Unavailable'].includes(d.type)||!Number.isFinite(minutes)||minutes<0||minutes>1440||!validId(d.sessionId)||(['Study','Review'].includes(d.type)&&(!d.sessionId||!minutes)))return notify('Choose a date, valid session and duration for study or review.');
  if(d.type==='Study'&&blocked(d.sessionId).length&&!confirm('This session has incomplete prerequisites. Schedule it anyway?'))return;
  const payload={curriculumId:current(),sessionId:['Study','Review','Deadline'].includes(d.type)?d.sessionId:'',date:d.date,type:d.type,minutes:['Study','Review'].includes(d.type)?minutes:0,notes:d.notes};
  const previous=saved.find(x=>x.id===d.editId);
  if(previous){detachCalendarReview(previous);Object.assign(previous,payload);syncCalendarReview(previous)}else{if(saved.some(x=>x.date===d.date&&x.type===d.type&&x.sessionId===payload.sessionId&&x.notes===d.notes)&&!confirm('A similar schedule entry exists. Add another?'))return;const entry={id:uid(),...payload};A.data.calendar.push(entry);syncCalendarReview(entry);}
  monthAnchor=getMonth(d.date);changed('Schedule saved.',()=>renderCalendar(root));
 };
 root.querySelector('#availabilityForm').onsubmit=e=>{e.preventDefault();const f=new FormData(e.target);Object.assign(A.data.settings,{dailyGoal:Number(f.get('daily')),weeklyGoal:Number(f.get('weekly')),days:f.getAll('weekday').map(Number),priorities:f.getAll('priority')});changed('Availability saved.',()=>renderCalendar(root))};
 root.querySelector('#suggestForm').onsubmit=e=>{e.preventDefault();proposed=scheduleWeek(new FormData(e.target).get('start'));const box=root.querySelector('#suggestedPlan');
  box.innerHTML=proposed.length?'<p>'+proposed.length+' suggested entries · '+hours(sum(proposed))+'</p>'+proposed.map(x=>'<article class="activity-list-item"><div><strong>'+E(eventTitle(x))+'</strong><small class="muted">'+E(pretty(x.date))+' · '+E(x.type)+' · '+x.minutes+' min</small></div><button data-remove-proposal="'+E(x.id)+'">Remove</button></article>').join('')+'<button class="primary" id="acceptProposals">Add selected plan</button>':empty('No currently eligible sessions or due reviews fit the selected availability. Check your goals and schedule.');
  box.querySelectorAll('[data-remove-proposal]').forEach(b=>b.onclick=()=>{proposed=proposed.filter(x=>x.id!==b.dataset.removeProposal);b.closest('article').remove()});
  box.querySelector('#acceptProposals')?.addEventListener('click',()=>{for(const p of proposed){if(!A.data.calendar.some(x=>x.date===p.date&&x.curriculumId===p.curriculumId&&x.type===p.type&&x.sessionId===p.sessionId)){A.data.calendar.push(p);syncCalendarReview(p)}}proposed=[];changed('Suggested plan added.',()=>renderCalendar(root))})
 };
 renderRows(root.querySelector('#calendarUpcoming'),display.filter(x=>x.date>=today()).sort((a,b)=>a.date.localeCompare(b.date)).slice(0,40));
}

const reflectionTopics=['Mathematical work','Scientific reasoning','Experimental research','Engineering design','Computational work','Difficult technical problems','Data analysis','Materials science','Graduate-level research','Frustrations and concerns','Activities I would or would not want professionally','General reflection'];
const ratingNames=[['interest','Interest'],['enjoyment','Enjoyment'],['aptitude','Perceived aptitude'],['willingness','Willingness to continue']];
function reflectionForm(r){
 return '<form id="reflectionForm" class="stack"><input type="hidden" name="editId" value="'+E(r?.id)+'"><label>Date<input type="date" required name="date" value="'+E(r?.date||today())+'"></label><label>Topic<select name="topic">'+options(reflectionTopics,r?.topic||'General reflection')+'</select></label><label>Linked session (optional)<select name="sessionId">'+sessionOptions(r?.sessionId)+'</select></label><label>Reflection<textarea required name="notes" rows="5" placeholder="What did you actually do? Which parts were satisfying or frustrating, and why?">'+E(r?.notes)+'</textarea></label><div class="grid rating-grid">'+ratingNames.map(([key,title])=>'<label>'+title+'<select name="'+key+'"><option value="">Not rated</option>'+[1,2,3,4,5].map(n=>'<option value="'+n+'" '+(+r?.[key]===n?'selected':'')+'>'+n+'/5</option>').join('')+'</select></label>').join('')+'</div><button type="submit" class="primary">'+(r?'Save reflection changes':'Add reflection')+'</button>'+(r?'<button id="cancelReflection" type="button">Cancel edit</button>':'')+'</form>';
}
export function renderCareer(root){
 const path=A.curriculum.pathways?.find(p=>p.id==='career'||p.name?.toLowerCase().includes('career'))||A.curriculum.pathways?.[0];
 const sessions=(path?.sessionIds||[]).map(s0).filter(Boolean),ids=new Set(sessions.map(x=>x.id));
 const finished=sessions.filter(s=>r0(s.id).complete),planned=sum(sessions,s=>s.minutes),remaining=sum(sessions.filter(s=>!r0(s.id).complete),s=>s.minutes),actual=sum(currentLogs().filter(l=>ids.has(l.sessionId)));
 const reflections=(A.data.reflections||[]).filter(r=>r.curriculumId===current()).sort((a,b)=>b.date.localeCompare(a.date));
 const pct=sessions.length?Math.round(finished.length/sessions.length*100):0;
 root.innerHTML=head('CAREER EXPLORATION','Career pathway & reflections','Evaluate the work itself, not an abstract job title.')+
 (path?'<section class="card"><div class="eyebrow">PRIORITIZED PATHWAY</div><h2>'+E(path.name)+'</h2><div class="grid activity-metrics"><div><span class="muted">Completed</span><strong>'+finished.length+'/'+sessions.length+'</strong></div><div><span class="muted">Actual time</span><strong>'+hours(actual)+'</strong></div><div><span class="muted">Remaining</span><strong>'+hours(remaining)+'</strong></div></div><div class="activity-progress"><span style="width:'+pct+'%"></span></div><p class="muted">'+pct+'% complete · '+hours(planned)+' planned</p><details><summary>Pathway scope and instructions</summary><div>'+md(path.description||'')+'</div></details></section>'+
 (path.stages||[]).map((st,i)=>{const ss=(st.sessionIds||[]).map(s0).filter(Boolean),done=ss.filter(s=>r0(s.id).complete).length;return '<details class="card career-stage"><summary><strong>'+E(st.name||'Stage '+(i+1))+'</strong><small class="muted">'+done+'/'+ss.length+' complete</small></summary><p>'+md(st.description||'')+'</p><div class="activity-progress"><span style="width:'+(ss.length?100*done/ss.length:0)+'%"></span></div>'+ss.map(s=>'<article class="activity-list-item"><div><strong>'+E(s.id+' · '+s.title)+'</strong><small class="muted">'+(r0(s.id).complete?'Completed':blocked(s).length?'Prerequisites incomplete':'Available')+' · '+s.minutes+' min</small></div><button data-open="'+E(s.id)+'">Open</button></article>').join('')+'</details>'}).join(''):empty('No career exploration pathway is defined for this curriculum.'))+
 '<section class="card"><h2>Reflection journal</h2><p class="muted">Record what interested you, what you disliked, what reasoning was difficult, and what you would want to do professionally. Ratings are subjective evidence about your experience, not a scientific career suitability test.</p><div id="reflectionEditor">'+reflectionForm()+'</div></section>'+
 '<section class="card"><h2>Reflection trends</h2>'+ratingNames.map(([k,title])=>{const rated=reflections.filter(r=>Number(r[k])>=1&&Number(r[k])<=5);if(!rated.length)return '<div class="rating-trend"><span>'+title+'</span><small class="muted">No ratings</small></div>';const avg=sum(rated,r=>r[k])/rated.length;return '<div class="rating-trend"><span>'+title+'</span><strong>'+avg.toFixed(1)+'/5</strong><div class="activity-progress"><span style="width:'+avg*20+'%"></span></div><small class="muted">'+rated.length+' ratings · latest '+rated[0][k]+'/5</small></div>'}).join('')+'</section>'+
 '<section class="card"><h2>Past reflections</h2>'+(reflections.length?reflections.map(r=>'<article class="activity-list-item"><div><span class="tag">'+E(r.topic)+'</span><strong>'+E(pretty(r.date))+'</strong><p>'+E(r.notes)+'</p><small class="muted">'+E(ratingNames.filter(([k])=>r[k]).map(([k,title])=>title+' '+r[k]+'/5').join(' · '))+'</small>'+(r.sessionId?'<small>'+E(r.sessionId+' · '+name(r.sessionId))+'</small>':'')+'</div><div class="row wrap"><button data-edit-reflection="'+E(r.id)+'">Edit</button><button data-delete-reflection="'+E(r.id)+'">Delete</button></div></article>').join(''):empty('No reflections recorded yet.'))+'</section>';
 const editor=root.querySelector('#reflectionEditor');
 function bind(){
  editor.querySelector('#cancelReflection')?.addEventListener('click',()=>{editor.innerHTML=reflectionForm();bind()});
  editor.querySelector('#reflectionForm').onsubmit=e=>{e.preventDefault();const d=Object.fromEntries(new FormData(e.target));if(!d.notes.trim()||!reflectionTopics.includes(d.topic)||!validId(d.sessionId))return notify('A reflection is required.');
   const ratings=Object.fromEntries(ratingNames.map(([k])=>[k,d[k]?Number(d[k]):null]));
   if(Object.values(ratings).some(v=>v!==null&&(v<1||v>5||!Number.isInteger(v))))return notify('Ratings must be 1–5.');
   const payload={curriculumId:current(),topic:d.topic,date:d.date,sessionId:d.sessionId,notes:d.notes,...ratings,modifiedAt:new Date().toISOString()};
   const prev=reflections.find(r=>r.id===d.editId);
   if(prev)Object.assign(prev,payload);else{A.data.reflections||=[];A.data.reflections.push({id:uid(),createdAt:new Date().toISOString(),...payload})}
   changed('Reflection saved.',()=>renderCareer(root));
  };
 }
 bind();open(root,'session');
 root.querySelectorAll('[data-edit-reflection]').forEach(b=>b.onclick=()=>{editor.innerHTML=reflectionForm(reflections.find(r=>r.id===b.dataset.editReflection));bind();editor.scrollIntoView({block:'start',behavior:'smooth'})});
 root.querySelectorAll('[data-delete-reflection]').forEach(b=>b.onclick=()=>{if(confirm('Delete this reflection?')){A.data.reflections=A.data.reflections.filter(r=>r.id!==b.dataset.deleteReflection);changed('Reflection deleted.',()=>renderCareer(root))}});
}
