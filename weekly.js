import {A,esc,go,date,download,recommend,recommendReviews} from './core.js';
const arr=x=>Array.isArray(x)?x:[];
const n=x=>Number.isFinite(Number(x))?Number(x):0;
const pos=x=>Math.max(0,n(x));
const sum=xs=>xs.reduce((a,b)=>a+n(b),0);
const day=x=>{if(x instanceof Date||typeof x==='string'&&x.includes('T')){const d=new Date(x);return Number.isFinite(+d)?date(d):''}return /^\d{4}-\d{2}-\d{2}/.test(String(x||''))?String(x).slice(0,10):''};
const shift=(d,k)=>{const z=new Date(d+'T12:00:00');z.setDate(z.getDate()+k);return date(z)};
const monday=d=>shift(d,-(new Date(d+'T12:00:00').getDay()+6)%7);
const inPeriod=(d,start,end)=>{d=day(d);return !!d&&d>=start&&d<=end};
const group=(xs,key,val)=>{const m=new Map;for(const x of xs){const k=key(x);m.set(k,(m.get(k)||0)+val(x))}return Object.fromEntries(m)};
const hrs=m=>Number((m/60).toFixed(2))+' h';
const pct=(x,total)=>total?100*x/total:0;
const mean=xs=>xs.length?sum(xs)/xs.length:null;
const timestamp=x=>x?.date||x?.at||x?.timestamp||x?.createdAt||x?.reviewedAt||'';
const percent=a=>{const score=n(a.score),max=n(a.maxScore??a.max??a.maximum??a.maximumScore);return max>0&&a.score!==undefined&&a.score!==null&&score>=0&&score<=max?score/max*100:null};
function historic(r,history,field,current,dated,cutoff){
 const hist=arr(r[history]).filter(x=>day(timestamp(x))).sort((a,b)=>String(timestamp(a)).localeCompare(String(timestamp(b))));
 const eligible=hist.filter(x=>day(timestamp(x))<=cutoff);
 if(eligible.length)return eligible.at(-1)[field];
 if(hist.length)return field==='complete'?false:'Not started';
 return day(r[dated])&&day(r[dated])<=cutoff?r[current]:field==='complete'?false:'Not started'
}
function events(r,history,field,dated,fallback){
 const hist=arr(r[history]).filter(x=>day(timestamp(x)));return hist.length?hist:day(r[dated])?[{date:r[dated],[field]:fallback}]:[];
}
function validLog(l,cid){return l.curriculumId===cid&&day(l.date)&&Number.isFinite(Number(l.minutes))&&Number(l.minutes)>0}

/**
 * Read-only weekly report. Accepts an ISO date (any day of the week) or Date.
 * The optional inputs allow isolated deterministic tests without writing storage.
 */
export function computeWeekly(anchor=date(),{curriculum=A.curriculum,data=A.data,today=date()}={}){
 const start=monday(day(anchor)||day(today)),end=shift(start,6),currentStart=monday(day(today)),cutoff=end>today?today:end;
 const previousStart=shift(start,-7),previousEnd=shift(start,-1);
 const sessions=arr(curriculum.sessions),lookup=new Map(sessions.map(s=>[s.id,s]));const records=data.records||{},settings=data.settings||{};
 const pathIds=new Set(arr(curriculum.pathways)[0]?.sessionIds||[]);
 const allLogs=arr(data.logs).filter(l=>validLog(l,curriculum.id));
 const rows=sessions.map(session=>({session,r:records[curriculum.id+':'+session.id]||{}}));
 const assessments=rows.flatMap(({session,r})=>arr(r.assessments).map(a=>({...a,sessionId:session.id,subject:session.subject,percentage:percent(a)})));
 const reviews=rows.flatMap(({session,r})=>arr(r.reviews).map(a=>({...a,sessionId:session.id,subject:session.subject})));
 const mistakes=rows.flatMap(({session,r})=>arr(r.mistakes).map(a=>({...a,sessionId:session.id,subject:session.subject})));
 const weekly=(a,b)=>{
  const logs=allLogs.filter(l=>inPeriod(l.date,a,b)),minutes=sum(logs.map(l=>pos(l.minutes)));
  const reviewMinutes=sum(logs.filter(l=>String(l.activity).toLowerCase()==='review').map(l=>pos(l.minutes)));
  const assessmentAttempts=assessments.filter(x=>inPeriod(timestamp(x),a,b)).sort((x,y)=>String(timestamp(x)).localeCompare(String(timestamp(y))));
  const reviewAttempts=reviews.filter(x=>inPeriod(timestamp(x),a,b)).sort((x,y)=>String(timestamp(x)).localeCompare(String(timestamp(y))));
  const completionEvents=[],masteryEvents=[],difficultyEvents=[];
  for(const {session,r} of rows){
   for(const h of events(r,'completionHistory','complete','completedAt',true))if(inPeriod(timestamp(h),a,b))completionEvents.push({...h,sessionId:session.id});
   for(const h of events(r,'masteryHistory','mastery','masteredAt','Mastered'))if(inPeriod(timestamp(h),a,b))masteryEvents.push({...h,sessionId:session.id});
   for(const h of arr(r.difficultyHistory))if(inPeriod(timestamp(h),a,b)&&n(h.difficulty??h.rating)>0)difficultyEvents.push({...h,sessionId:session.id});
  }
  const completed=[...new Set(completionEvents.filter(x=>x.complete).map(x=>x.sessionId))];
  const mastered=[...new Set(masteryEvents.filter(x=>x.mastery==='Mastered').map(x=>x.sessionId))];
  const undone=[...new Set(completionEvents.filter(x=>x.complete===false).map(x=>x.sessionId))];
  const dayData=Array.from({length:7},(_,i)=>{const d=shift(a,i),ls=logs.filter(l=>day(l.date)===d);return{date:d,minutes:sum(ls.map(l=>pos(l.minutes))),reviewMinutes:sum(ls.filter(l=>String(l.activity).toLowerCase()==='review').map(l=>pos(l.minutes))),records:ls}});
  const weaknesses=mistakes.filter(x=>inPeriod(timestamp(x),a,b));const validScores=assessmentAttempts.map(a=>a.percentage).filter(x=>x!==null);
  const studyMinutes=minutes-reviewMinutes;
  return {start:a,end:b,minutes,learningMinutes:studyMinutes,reviewMinutes,days:dayData,activeDays:dayData.filter(x=>x.minutes>0).length,
   bySubject:group(logs,l=>l.subject||lookup.get(l.sessionId)?.subject||'Independent',l=>pos(l.minutes)),
   byActivity:group(logs,l=>l.activity||'Unspecified',l=>pos(l.minutes)),assessments:assessmentAttempts,assessmentAverage:mean(validScores),validScores:validScores.length,
   reviews:reviewAttempts,recalls:group(reviewAttempts,l=>l.recall||l.rating||l.result||'Unspecified',()=>1),completionEvents,completed,mastered,masteryEvents,undone,difficultyEvents,
   weaknesses,pathMinutes:sum(logs.filter(l=>pathIds.has(l.sessionId)).map(l=>pos(l.minutes))),pathCompleted:completed.filter(id=>pathIds.has(id)),
   pathMastered:mastered.filter(id=>pathIds.has(id))
  };
 };
 const week=weekly(start,cutoff),previous=weekly(previousStart,previousEnd);
 const current=start===currentStart;const totalMinutes=sum(sessions.map(s=>s.minutes));
 const snapshot=rows.map(({session,r})=>({session,complete:current?!!r.complete:historic(r,'completionHistory','complete','complete','completedAt',cutoff),
  mastered:current?r.mastery==='Mastered':historic(r,'masteryHistory','mastery','mastery','masteredAt',cutoff)==='Mastered'}));
 const incompleteHistory=rows.filter(({r})=>r.complete&&!day(r.completedAt)&&!arr(r.completionHistory).some(x=>day(timestamp(x)))||r.mastery==='Mastered'&&!day(r.masteredAt)&&!arr(r.masteryHistory).some(x=>day(timestamp(x)))).length;
 const completedNow=snapshot.filter(x=>x.complete),masteredNow=snapshot.filter(x=>x.mastered);
 const remainingMinutes=sum(snapshot.filter(x=>!x.complete).map(x=>pos(x.session.minutes)));
 const pathSessions=snapshot.filter(x=>pathIds.has(x.session.id)),pathRemaining=sum(pathSessions.filter(x=>!x.complete).map(x=>pos(x.session.minutes)));
 const goals={daily:Math.max(0,n(settings.dailyGoal??60)),weekly:Math.max(0,n(settings.weeklyGoal??420)),days:arr(settings.days)};
 const plan=arr(data.calendar).filter(x=>x.curriculumId===curriculum.id&&inPeriod(x.date,start,end));
 const nextPlan=arr(data.calendar).filter(x=>x.curriculumId===curriculum.id&&inPeriod(x.date,shift(start,7),shift(start,13))).sort((a,b)=>String(a.date).localeCompare(String(b.date)));
 const eligiblePlan=plan.filter(x=>['Study','Review'].includes(x.type));
 const plannedMinutes=sum(eligiblePlan.map(x=>pos(x.minutes)));
 const unavailable=new Set(plan.filter(x=>x.type==='Unavailable').map(x=>day(x.date)));
 const availableDays=week.days.filter(d=>goals.days.includes(new Date(d.date+'T12:00:00').getDay())&&!unavailable.has(d.date)).length;
 const daysMet=week.days.filter(d=>d.date<=cutoff&&goals.daily>0&&d.minutes>=goals.daily).length;
 const historicStart=shift(cutoff,-27);const recentLearning=allLogs.filter(l=>inPeriod(l.date,historicStart,cutoff)&&String(l.activity).toLowerCase()!=='review');
 const recentActiveDays=new Set(recentLearning.map(l=>day(l.date))).size;
 const pace=sum(recentLearning.map(l=>pos(l.minutes)))/4;const weeklyCapacity=Math.min(goals.weekly,goals.daily*goals.days.length);
 const effectivePace=Math.min(pace,weeklyCapacity);
 const forecast=(left)=>left===0?'Complete':effectivePace>0&&recentActiveDays>=2&&(!incompleteHistory||current)?shift(cutoff,Math.ceil(left/effectivePace*7)):null;
 const overdue=[];
 for(const {session,r} of rows){
  const mark=(due,concept)=>{const d=day(due);if(d&&d<cutoff)overdue.push({sessionId:session.id,concept,date:d})};
  if(current){if(!r.reviewSuppressed&&!r.reviewDisabled)mark(r.reviewDate,session.title);for(const m of arr(r.mistakes))if(!m.resolved&&!m.reviewSuppressed)mark(m.reviewDate,m.concept||'Mistake');for(const t of Object.values(r.subreviews||{}))if(!t.reviewSuppressed)mark(t.reviewDate||t.date,t.reason||'Flagged subtopic')}
  else{const h=arr(r.reviews).filter(x=>!x.mistakeId&&day(x.date)<=cutoff).sort((a,b)=>String(a.date).localeCompare(String(b.date))).at(-1);if(h)mark(h.nextDate,session.title)}
 }
 overdue.sort((a,b)=>a.date.localeCompare(b.date));
 const recurring=Object.entries(group(mistakes.filter(m=>day(timestamp(m))&&day(timestamp(m))<=cutoff&&m.concept),m=>m.concept.trim().toLowerCase(),()=>1)).filter(([,count])=>count>1).sort((a,b)=>b[1]-a[1]);
 const currentWeak=mistakes.filter(m=>!m.resolved&&m.status!=='Resolved').sort((a,b)=>({Critical:3,High:2,Normal:1,Low:0}[b.priority]??1)-({Critical:3,High:2,Normal:1,Low:0}[a.priority]??1));
 const weakSessions=rows.filter(({r,session})=>r.mastery==='Shaky'||r.difficulty>=4||(r.reviewFlag&&!r.reviewDisabled)||currentWeak.some(x=>x.sessionId===session.id)).map(({session,r})=>({sessionId:session.id,mastery:r.mastery||'Not started',difficulty:r.difficulty||0,reason:r.reviewReason||''}));
 return {curriculumId:curriculum.id,start,end,cutoff,current,week,previous,goals,availableDays,daysMet,plannedMinutes,plan,nextPlan,
  progress:{total:sessions.length,completed:completedNow.length,mastered:masteredNow.length,totalMinutes,remainingMinutes,incompleteHistory,
  pathTotal:pathSessions.length,pathComplete:pathSessions.filter(x=>x.complete).length,pathMastered:pathSessions.filter(x=>x.mastered).length,pathRemaining,
  pathActualMinutes:sum(allLogs.filter(l=>day(l.date)<=cutoff&&pathIds.has(l.sessionId)).map(l=>pos(l.minutes)))},
  currentWeak,weakSessions,overdue,recurring,forecast:{date:forecast(remainingMinutes),pathDate:forecast(pathRemaining),observedPace:pace,capacity:weeklyCapacity,effectivePace,recentActiveDays},comparison:{
  minutes:week.minutes-previous.minutes,learningMinutes:week.learningMinutes-previous.learningMinutes,reviewMinutes:week.reviewMinutes-previous.reviewMinutes,
  completed:week.completed.length-previous.completed.length,mastered:week.mastered.length-previous.mastered.length,activeDays:week.activeDays-previous.activeDays,
  reviewAttempts:week.reviews.length-previous.reviews.length,assessmentAverage:week.assessmentAverage!==null&&previous.assessmentAverage!==null?week.assessmentAverage-previous.assessmentAverage:null}}
}
const txt=esc;
const formatDay=d=>new Date(d+'T12:00:00').toLocaleDateString(undefined,{month:'short',day:'numeric'});
const formatRange=(a,b)=>formatDay(a)+' – '+formatDay(b)+', '+b.slice(0,4);
const delta=(n,format=String)=>n===0?'No change':(n>0?'+':'−')+format(Math.abs(n));
const fmtPct=x=>x===null?'No scored attempts':Math.round(x*10)/10+'%';
const getSession=id=>A.curriculum.sessions.find(s=>s.id===id);
const titleFor=id=>getSession(id)?.title||id||'Independent study';
const subjectFor=id=>A.curriculum.subjects.find(s=>s.id===id)?.name||id;
function card(title,body,sub=''){return '<section class="card week-card"><h2>'+txt(title)+'</h2>'+(sub?'<p class="muted">'+txt(sub)+'</p>':'')+body+'</section>'}
function metric(t,val,sub=''){return '<div class="week-metric"><span class="muted">'+txt(t)+'</span><strong>'+txt(val)+'</strong><small class="muted">'+txt(sub)+'</small></div>'}
function table(headers,rows){if(!rows.length)return '<p class="muted">No records in this period.</p>';return '<div class="table-scroll"><table><thead><tr>'+headers.map(x=>'<th scope="col">'+txt(x)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(x=>'<tr>'+x.map(y=>'<td>'+y+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'}
function graphDaily(w,p,goal){
 const max=Math.max(1,goal,...w.days.map(d=>d.minutes),...p.days.map(d=>d.minutes));
 return '<div class="week-graph-legend"><span><i class="week-legend-current"></i>Selected week</span><span><i class="week-legend-prev"></i>Previous week</span></div><div class="week-day-chart">'+w.days.map((d,i)=>'<button class="week-day" data-week-detail="'+txt(d.date+' · '+hrs(d.minutes)+' actual, '+hrs(d.reviewMinutes)+' review. '+p.days[i].date+' · '+hrs(p.days[i].minutes)+' actual in prior week.')+'" aria-label="'+txt(formatDay(d.date)+', '+hrs(d.minutes))+'"><div class="week-column-bars"><i class="week-bar-current" style="height:'+d.minutes/max*100+'%"></i><i class="week-bar-prev" style="height:'+p.days[i].minutes/max*100+'%"></i></div><b>'+['Mon','Tue','Wed','Thu','Fri','Sat','Sun'][i]+'</b><small>'+txt(hrs(d.minutes))+'</small></button>').join('')+'</div><p class="week-chart-detail muted" aria-live="polite">Select a day for exact totals. Chart scale: '+txt(hrs(max))+'</p>'
}
function barRows(values,labelFor=String,unit=hrs){const entries=Object.entries(values).sort((a,b)=>b[1]-a[1]);if(!entries.length)return '<p class="muted">No records in this period.</p>';const max=Math.max(1,...entries.map(x=>x[1]));return '<div class="week-rows">'+entries.map(([key,v])=>'<button class="week-bar-row" data-week-detail="'+txt(labelFor(key)+': '+unit(v))+'"><span>'+txt(labelFor(key))+'</span><b>'+txt(unit(v))+'</b><i><em style="width:'+v/max*100+'%"></em></i></button>').join('')+'</div><p class="week-chart-detail muted" aria-live="polite">Select a row for details.</p>'}
function linkSession(id,label=''){return '<button class="week-session-link" data-week-session="'+txt(id)+'">'+txt(label||id+' · '+titleFor(id))+'</button>'}
function progressBar(value,max){return '<div class="progress week-progress" role="progressbar" aria-valuenow="'+Math.min(max||1,value)+'" aria-valuemax="'+(max||1)+'"><span style="width:'+Math.min(100,pct(value,max))+'%"></span></div>'}
function recommendationRows(list,kind){return list.length?'<div class="week-recs">'+list.map(({session,reason,score})=>'<article><div>'+linkSession(session.id)+'<small class="muted">'+txt(reason)+'</small></div>'+(kind==='review'?'<button class="btn" data-week-review="'+txt(session.id)+'">Review</button>':'')+'</article>').join('')+'</div>':'<p class="muted">No current candidates meet the recommendation rules.</p>'}
let weekAnchor='',lastCurriculum='';
export function renderWeekly(root){
 if(lastCurriculum!==A.curriculum.id){lastCurriculum=A.curriculum.id;weekAnchor=''}
 const report=computeWeekly(weekAnchor||date()),{week:w,previous:p,progress:g,goals,comparison:c}=report;
 const future=report.start>monday(date());
 if(future){weekAnchor=date();return renderWeekly(root)}
 const hasActivity=!!(w.minutes||w.completed.length||w.masteryEvents.length||w.reviews.length||w.assessments.length||w.weaknesses.length);
 const scoreChange=c.assessmentAverage===null?'Insufficient comparable scored attempts':delta(c.assessmentAverage,x=>Math.round(x*10)/10+' pp');
 const periodText=report.current?'Week in progress through '+formatDay(report.cutoff):'Completed week';
 const summary=hasActivity?'Recorded '+hrs(w.minutes)+' across '+w.activeDays+' active day'+(w.activeDays===1?'':'s')+'. '+w.completed.length+' session'+(w.completed.length===1?'':'s')+' gained completion and '+w.mastered.length+' reached mastery during this period.':'No personal study activity is recorded for this week. This is an empty record, not a judgment about learning.';
 root.innerHTML='<div class="weekly-page"><header class="weekly-header"><p class="eyebrow">ACADEMIC REFLECTION</p><h1>Weekly academic report</h1><p class="muted">A concise, evidence-based record of your study week.</p><div class="week-browser"><button class="btn" data-week-shift="-7" aria-label="Previous week">‹</button><div><strong>'+txt(formatRange(report.start,report.end))+'</strong><small class="muted">'+txt(periodText)+'</small></div><button class="btn" data-week-shift="7" aria-label="Next week" '+(report.current?'disabled':'')+'>›</button></div><div class="row"><label class="week-date-label">Jump to week<input type="date" id="weekly-date" value="'+report.start+'" max="'+date()+'"></label><button class="btn" data-week-current>Current week</button><button class="btn" data-week-export>Export report</button></div></header>'+
 card('Week in brief','<p>'+txt(summary)+'</p><div class="week-metrics">'+metric('Recorded study',hrs(w.minutes),delta(c.minutes,hrs)+' vs prior week')+metric('Active days',w.activeDays+' / 7',delta(c.activeDays)+' days vs prior week')+metric('Completions',w.completed.length,delta(c.completed)+' vs prior week')+metric('Reached mastery',w.mastered.length,delta(c.mastered)+' vs prior week')+metric('Review sessions',w.reviews.length,delta(c.reviewAttempts)+' vs prior week')+metric('Mean attempt score',fmtPct(w.assessmentAverage),scoreChange)+'</div>',report.current?'Selected week is partial; comparison uses the entire preceding week and therefore is not like for like.':'Comparison: '+formatRange(p.start,p.end))+
 '<div class="weekly-grid">'+card('Daily study time',graphDaily(w,p,goals.daily),'Recorded minutes, not planned session durations.')+
 card('Goals and schedule','<div class="week-goal"><div class="row spread"><b>'+txt(hrs(w.minutes))+' studied</b><span>'+txt(hrs(goals.weekly))+' weekly goal</span></div>'+progressBar(w.minutes,goals.weekly)+'</div><div class="week-metrics">'+metric('Daily goal',hrs(goals.daily),report.daysMet+' day(s) met')+metric('Available study days',report.availableDays+' / 7','Current availability minus calendar exceptions')+metric('Scheduled minutes',hrs(report.plannedMinutes),'Study + review entries')+metric('Actual vs scheduled',delta(w.minutes-report.plannedMinutes,hrs),'Difference, not quality judgment')+'</div><p class="muted">Current preferences and current calendar entries are applied to this week; past versions of goals are not stored.</p>')+
 card('Study time by subject',barRows(w.bySubject,subjectFor))+card('Study time by activity',barRows(w.byActivity))+
 card('Curriculum progress','<div class="week-goal"><div class="row spread"><b>'+g.completed+' / '+g.total+' complete</b><span>'+Math.round(pct(g.completed,g.total))+'%</span></div>'+progressBar(g.completed,g.total)+'</div><div class="week-goal"><div class="row spread"><b>'+g.mastered+' / '+g.total+' mastered</b><span>'+Math.round(pct(g.mastered,g.total))+'%</span></div>'+progressBar(g.mastered,g.total)+'</div><p class="muted">'+txt(hrs(g.remainingMinutes))+' planned study remains. Completion and mastery are independent.</p>'+(g.incompleteHistory&&!report.current?'<p class="muted">Historical reconstruction omits '+g.incompleteHistory+' record(s) without relevant dated state history; totals may be incomplete.</p>':'')+'<details><summary>Completed this week ('+w.completed.length+')</summary><div class="week-links">'+w.completed.map(id=>linkSession(id)).join('')+'</div></details><details><summary>Mastered this week ('+w.mastered.length+')</summary><div class="week-links">'+w.mastered.map(id=>linkSession(id)).join('')+'</div></details>'+(w.undone.length?'<p class="muted">'+w.undone.length+' completion(s) also reversed during the week. Weekly event totals are unique session IDs, not net status changes.</p>':''))+
 card('Career exploration',g.pathTotal?'<div class="week-goal"><div class="row spread"><b>'+g.pathComplete+' / '+g.pathTotal+' complete</b><span>'+Math.round(pct(g.pathComplete,g.pathTotal))+'%</span></div>'+progressBar(g.pathComplete,g.pathTotal)+'</div><div class="week-metrics">'+metric('Hours invested',hrs(w.pathMinutes),'Selected week')+metric('Overall invested',hrs(g.pathActualMinutes),'Recorded through report date')+metric('Pathway completed',w.pathCompleted.length,'This week')+metric('Planned remaining',hrs(g.pathRemaining),'Not actual')+'</div><button class="btn" data-week-route="career">Open pathway</button>':'<p class="muted">This curriculum has no pathway.</p>')+
 card('Assessments and performance',table(['Date','Assessment','Result'],w.assessments.map(a=>[txt(day(timestamp(a))),linkSession(a.sessionId,a.name||'Assessment · '+a.sessionId),txt(a.percentage===null?'Unscored':fmtPct(a.percentage))]))+'<p class="muted">'+w.validScores+' scored attempt(s). Mean of individual percentages: '+txt(fmtPct(w.assessmentAverage))+'. Previous week: '+txt(fmtPct(p.assessmentAverage))+'.</p>'+(w.assessments.some(a=>a.weakConcepts?.length||a.questionsMissed?.length)?'<details><summary>Missed concepts and questions</summary>'+w.assessments.filter(a=>a.weakConcepts?.length||a.questionsMissed?.length).map(a=>'<p><b>'+txt(a.sessionId)+':</b> '+txt([...(Array.isArray(a.weakConcepts)?a.weakConcepts:[a.weakConcepts]),...(Array.isArray(a.questionsMissed)?a.questionsMissed:[a.questionsMissed])].filter(Boolean).join(' · '))+'</p>').join('')+'</details>':''),'Attempt percentages are unweighted by possible points; attempts can differ in scope.')+
 card('Review activity','<div class="week-metrics">'+metric('Overdue reviews',report.overdue.length,report.current?'Current overdue queue':'From recorded historical review schedules')+metric('Time reviewing',hrs(w.reviewMinutes),delta(c.reviewMinutes,hrs)+' vs prior week')+metric('Other activities',hrs(w.learningMinutes),delta(c.learningMinutes,hrs)+' vs prior week')+'</div>'+barRows(w.recalls,String,x=>x+' recall judgment'+(x===1?'':'s'))+table(['Date','Reviewed material','Recall'],w.reviews.map(x=>[txt(day(timestamp(x))),linkSession(x.sessionId),txt(x.recall||x.rating||x.result||'Unrated')]))+'<details><summary>Overdue material ('+report.overdue.length+')</summary>'+table(['Due date','Concept'],report.overdue.map(x=>[txt(x.date),linkSession(x.sessionId,x.concept)]))+'</details><button class="btn" data-week-route="urgency">Explore estimated review urgency</button>','Review records and logged review time are separate records; only recorded time contributes to hours.')+
 card('Mistakes and recorded difficulty','<h3>Recurring concepts</h3>'+barRows(Object.fromEntries(report.recurring.slice(0,8)),String,x=>x+' mistakes')+table(['Concept','Session','Type / priority'],w.weaknesses.map(x=>[txt(x.concept||'Unspecified'),linkSession(x.sessionId),txt((x.type||'')+' · '+(x.priority||'Normal'))]))+'<h3>Difficulty rating changes</h3>'+table(['Date','Session','Rating'],w.difficultyEvents.map(x=>[txt(day(timestamp(x))),linkSession(x.sessionId),txt((x.difficulty??x.rating)+'/5')])),'Mistake entries are grouped by creation date; subsequent edits may affect their present descriptions.')+
 card('Current unresolved weaknesses',(report.currentWeak.length?'<div class="week-recs">'+report.currentWeak.slice(0,8).map(x=>'<article><div><strong>'+txt(x.concept||'Unnamed concept')+'</strong>'+linkSession(x.sessionId)+'<small class="muted">'+txt(x.priority||'Normal')+'</small></div><button class="btn" data-week-review="'+txt(x.sessionId)+'">Review</button></article>').join('')+'</div><p class="muted">'+report.currentWeak.length+' unresolved mistake(s) currently recorded.</p>':'<p class="muted">No unresolved mistakes recorded.</p>')+(report.weakSessions.length?'<h3>Flagged, shaky or difficult sessions</h3><div class="week-recs">'+report.weakSessions.slice(0,8).map(x=>'<article><div>'+linkSession(x.sessionId)+'<small class="muted">'+txt(x.mastery+(x.difficulty?' · Difficulty '+x.difficulty+'/5':'')+(x.reason?' · '+x.reason:''))+'</small></div><button class="btn" data-week-review="'+txt(x.sessionId)+'">Review</button></article>').join('')+'</div>':''),'Current status, not a reconstructed historical snapshot.')+
 card('Suggested next priorities',recommendationRows(recommend().slice(0,4),'session')+'<h3>Review priorities</h3>'+recommendationRows(recommendReviews().slice(0,4),'review'),'Live recommendations use present-day records and prerequisite rules, including when browsing a historical report.')+
 card('Next week’s calendar',table(['Date','Type','Entry'],report.nextPlan.map(x=>[txt(x.date),txt(x.type),x.sessionId?linkSession(x.sessionId):txt(x.notes||x.type)]))+'<button class="btn" data-week-route="calendar">Manage schedule</button>','Calendar entries are current records for the week after the selected report.')+
 card('Estimated completion','<div class="week-metrics">'+metric('Curriculum estimate',report.forecast.date||'Not enough data','Remaining planned workload')+metric('Pathway estimate',g.pathTotal?report.forecast.pathDate||'Not enough data':'No pathway','Using overall learning pace')+metric('Observed weekly pace',hrs(report.forecast.observedPace),'Non-review time during prior 28 days ÷ four')+metric('Current capacity',hrs(report.forecast.capacity),'Based on daily/weekly goals and available weekdays')+'</div><p class="muted">The estimate uses the smaller of observed pace and configured weekly capacity; at least two actual study days are required. Time spent does not guarantee completed sessions or mastery. Pathway timing assumes all future effort goes to that pathway.</p>')+
 '</div></div>';
 const page=root.querySelector('.weekly-page');
 page.querySelectorAll('[data-week-shift]').forEach(b=>b.onclick=()=>{weekAnchor=shift(report.start,Number(b.dataset.weekShift));renderWeekly(root)});
 page.querySelector('[data-week-current]').onclick=()=>{weekAnchor=date();renderWeekly(root)};
 page.querySelector('#weekly-date').onchange=e=>{if(e.target.value){weekAnchor=e.target.value;renderWeekly(root)}};
 page.querySelectorAll('[data-week-session]').forEach(b=>b.onclick=()=>go('session',b.dataset.weekSession));
 page.querySelectorAll('[data-week-review]').forEach(b=>b.onclick=()=>go('review',b.dataset.weekReview));
 page.querySelectorAll('[data-week-route]').forEach(b=>b.onclick=()=>go(b.dataset.weekRoute));
 page.querySelectorAll('[data-week-detail]').forEach(b=>b.onclick=()=>{const d=b.closest('.week-card')?.querySelector('.week-chart-detail');if(d)d.textContent=b.dataset.weekDetail;b.parentElement.querySelectorAll('[aria-pressed]').forEach(a=>a.removeAttribute('aria-pressed'));b.setAttribute('aria-pressed','true')});
 page.querySelector('[data-week-export]').onclick=()=>download('Axiom-week-'+report.start+'.md',exportWeekly(report),'text/markdown');
}
export function exportWeekly(r){
 const {week:w,previous:p,progress:g,goals}=r;
 const lines=['# Axiom weekly academic report',r.start+' to '+r.end,'Recorded through '+r.cutoff,'',
 '## Recorded time','- Total: '+hrs(w.minutes),'- Other activities: '+hrs(w.learningMinutes),'- Review time: '+hrs(w.reviewMinutes),'- Prior week: '+hrs(p.minutes),'- Weekly goal (current preferences): '+hrs(goals.weekly),'- Active days: '+w.activeDays+'/7','',
 '## Curriculum progress','- Completed during week: '+w.completed.length,'- Reached mastery: '+w.mastered.length,'- Overall completion: '+g.completed+'/'+g.total,'- Overall mastery: '+g.mastered+'/'+g.total,'- Remaining planned time: '+hrs(g.remainingMinutes),'- Pathway: '+g.pathComplete+'/'+g.pathTotal+' complete; '+hrs(w.pathMinutes)+' this week','',
 '### Completed sessions',...w.completed.map(id=>'- '+id+': '+titleFor(id)),'','### Mastered sessions',...w.mastered.map(id=>'- '+id+': '+titleFor(id)),'',
 '## Assessments','- Scored attempts: '+w.validScores,'- Mean percentage: '+fmtPct(w.assessmentAverage),...w.assessments.map(a=>'- '+day(timestamp(a))+' | '+a.sessionId+' | '+(a.name||'Assessment')+' | '+(a.percentage===null?'Unscored':fmtPct(a.percentage))),'',
 '## Reviews','- Attempts: '+w.reviews.length,...Object.entries(w.recalls).map(([k,v])=>'- '+k+': '+v),'',
 '## Mistakes recorded this week',...w.weaknesses.map(m=>'- '+m.sessionId+' | '+(m.concept||'Unspecified')+' | '+(m.priority||'Normal')),'',
 '## Completion estimate','- Curriculum: '+(r.forecast.date||'Insufficient recorded pace'),' - Pathway: '+(r.forecast.pathDate||'Insufficient recorded pace'),'','Estimates use actual logged non-review time, not planned session duration. Current settings are applied to historical reports. This export contains personal study information. Keep it private.'];
 return lines.join('\n')
}
