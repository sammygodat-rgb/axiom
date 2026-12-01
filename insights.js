import {A,esc,go,record,sessionById,blocked} from './core.js';

const iso=d=>{const z=new Date(d);return isNaN(+z)?'':z.getFullYear()+'-'+String(z.getMonth()+1).padStart(2,'0')+'-'+String(z.getDate()).padStart(2,'0')};
const shift=(d,n)=>{const z=new Date(d+'T12:00:00');z.setDate(z.getDate()+n);return iso(z)};
const dayNow=()=>iso(new Date());
const dt=s=>String(s||'').slice(0,10);
const sum=a=>a.reduce((s,n)=>s+(Number(n)||0),0);
const hrs=n=>Number((n/60).toFixed(2)).toLocaleString();
const pct=(a,b)=>b?Math.round(a/b*100):0;
const by=(arr,key)=>{const m=new Map();for(const x of arr){const k=key(x);if(!m.has(k))m.set(k,[]);m.get(k).push(x)}return m};
const state={range:'30',subject:'',activity:'',from:'',to:'',curriculumId:''};
const ranges=[['1','Today'],['7','Last seven days'],['30','Last thirty days'],['84','Last twelve weeks'],['180','Last six months'],['365','Last year'],['all','All time'],['custom','Custom date range']];
const options=(items,value)=>items.map(([id,name])=>'<option value="'+esc(id)+'"'+(id===value?' selected':'')+'>'+esc(name)+'</option>').join('');
const currentRecords=()=>A.curriculum.sessions.map(session=>({session,r:A.data.records?.[A.curriculum.id+':'+session.id]||{}}));
const actualLogs=()=> (A.data.logs||[]).filter(l=>l.curriculumId===A.curriculum.id && Number.isFinite(Number(l.minutes)) && Number(l.minutes)>0);
const getSession=id=>sessionById(id);
const subjectName=id=>A.curriculum.subjects.find(s=>s.id===id)?.name||id;
const sessionName=id=>getSession(id)?.title||id||'Independent study';
const pathIds=()=>new Set((A.curriculum.pathways||[])[0]?.sessionIds||[]);
const endDate=(s)=>s&&(s.date||s.at||s.timestamp||s.completedAt||s.createdAt);
const scoreOf=a=>Number.isFinite(Number(a.score))&&Number(a.maxScore??a.max??a.maximum??a.maximumScore)>0?pct(Number(a.score),Number(a.maxScore??a.max??a.maximum??a.maximumScore)):null;
const title=(t,sub='')=>'<div class="insight-heading"><h2>'+esc(t)+'</h2>'+(sub?'<p class="muted">'+esc(sub)+'</p>':'')+'</div>';
const empty=t=>'<p class="insight-empty muted">'+esc(t)+'</p>';
function metric(label,value,sub=''){return '<div class="card insight-metric"><span class="muted">'+esc(label)+'</span><strong>'+esc(value)+'</strong>'+(sub?'<small>'+esc(sub)+'</small>':'')+'</div>'}
function chart(label,points,unit='h',summary=''){
 if(!points.length||points.every(p=>p.value===0&&p.detail?.endsWith('no records')))return '<section class="card">'+title(label,summary)+empty('No recorded data for this period.')+'</section>';
 const max=unit==='%'?100:unit==='/5'?5:Math.max(1,...points.map(p=>p.value));const longest=points.length>30;
 return '<section class="card">'+title(label,summary)+'<div class="chart-scroller"><div class="bar-chart'+(longest?' dense-chart':'')+'" style="--count:'+points.length+'">'+points.map((p,i)=>'<button class="chart-point" type="button" style="--value:'+Math.max(0,Math.min(100,p.value/max*100))+'%" data-detail="'+esc(p.detail||p.label+': '+p.value+' '+unit)+'" aria-label="'+esc(p.detail||p.label+': '+p.value+' '+unit)+'"><span class="chart-bar"></span><span class="chart-label">'+esc((points.length>24&&(i%Math.ceil(points.length/16)!==0)&&i!==points.length-1)?'':p.label)+'</span></button>').join('')+'</div></div><div class="chart-detail muted" aria-live="polite">Select a bar for details. Scale maximum: '+esc(Number(max.toFixed(2))+' '+unit)+'</div></section>'
}
function horizontal(label,points,unit='h',summary=''){
 if(!points.length)return '<section class="card">'+title(label,summary)+empty('No records yet.')+'</section>';
 const max=Math.max(1,...points.map(p=>p.value));
 return '<section class="card">'+title(label,summary)+'<div class="hbar-list">'+points.map(p=>'<button class="hbar" data-detail="'+esc(p.detail||p.label+': '+p.value+' '+unit)+'"><span>'+esc(p.label)+'</span><b>'+esc(Number(p.value.toFixed(2))+unit)+'</b><i style="--value:'+Math.min(100,p.value/max*100)+'%"></i></button>').join('')+'</div><div class="chart-detail muted" aria-live="polite">Select a row for details.</div></section>'
}
function bucket(rows,period,value,detail){
 const m=by(rows,x=>{const d=dt(x.date);if(period==='month')return d.slice(0,7);if(period==='week'){const wd=new Date(d+'T12:00:00').getDay();return shift(d,-(wd+6)%7)}return d});
 return [...m.entries()].filter(([d])=>d).sort(([a],[b])=>a.localeCompare(b)).map(([label,group])=>({label,value:value(group),detail:detail?detail(label,group):label+': '+group.length+' records'}))
}
function bounds(logs,recs){const today=dayNow();let from,to=today;
 if(state.range==='custom'){from=state.from||shift(today,-29);to=state.to||today}
 else if(state.range==='all'){const ds=[...logs.map(l=>dt(l.date)),...recs.flatMap(({r})=>[dt(r.completedAt),dt(r.masteredAt),...(r.completionHistory||[]).map(a=>dt(endDate(a))),...(r.masteryHistory||[]).map(a=>dt(endDate(a))),...(r.assessments||[]).map(a=>dt(endDate(a))),...(r.reviews||[]).map(a=>dt(endDate(a))),...(r.difficultyHistory||[]).map(a=>dt(endDate(a)))])].filter(Boolean).sort();from=ds[0]||today;to=ds.at(-1)>today?ds.at(-1):today}
 else from=shift(today,1-Number(state.range));
 return [from,to]
}
function expandPoints(points,from,to,step='day'){
 const map=new Map(points.map(x=>[x.label,x]));let start=from;
 if(step==='week'){start=shift(from,-(new Date(from+'T12:00:00').getDay()+6)%7)}
 if(step==='month')start=from.slice(0,7)+'-01';
 const out=[];let n=0;
 for(let d=start;d<=to&&n++<400;){const key=step==='month'?d.slice(0,7):d;out.push(map.get(key)||{label:key,value:0,detail:key+': no records'});
 if(step==='month'){let z=new Date(d+'T12:00:00');z.setMonth(z.getMonth()+1);d=iso(z)}else d=shift(d,step==='week'?7:1)}
 return out
}
function renderHeat(rows,from,to){
 // Limit display to the most recent 182 days in the chosen range; every visible day remains explicit.
 const start=from<shift(to,-181)?shift(to,-181):from;
 const m=by(rows,l=>dt(l.date));const days=[];for(let d=start;d<=to&&days.length<182;d=shift(d,1)){const minutes=sum((m.get(d)||[]).map(l=>l.minutes));days.push('<button class="heat-day" style="--level:'+Math.min(1,minutes/Math.max(60,Number(A.data.settings?.dailyGoal)||60))+'" data-detail="'+esc(d+': '+hrs(minutes)+' h')+'" aria-label="'+esc(d+': '+hrs(minutes)+' hours')+'"></button>')}
 return '<section class="card">'+title('Study activity heatmap',start+' to '+to+(start!==from?' (latest 182 days of selected range)':''))+'<div class="heat-grid">'+days.join('')+'</div><div class="chart-detail muted" aria-live="polite">Select a square to inspect a date. Shading represents progress toward the daily goal.</div></section>'
}
function renderStudyCalendar(logs,from,to){
 const begin=from<shift(to,-41)?shift(to,-41):from;const m=by(logs,l=>dt(l.date));const pad=(new Date(begin+'T12:00:00').getDay()+6)%7;
 let html=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d=>'<span class="study-cal-weekday">'+d+'</span>').join('')+'<span></span>'.repeat(pad);
 for(let d=begin;d<=to;d=shift(d,1)){const min=sum((m.get(d)||[]).map(l=>l.minutes));html+='<button class="study-cal-day'+(min?' logged':'')+'" data-detail="'+esc(d+' · '+hrs(min)+' h')+'"><b>'+esc(d.slice(-2))+'</b><small>'+esc(min?hrs(min)+'h':'—')+'</small></button>'}
 return '<section class="card">'+title('Study calendar',begin+' to '+to+' · '+(begin!==from?'Latest six weeks':'Selected period'))+'<div class="study-cal-grid">'+html+'</div><div class="chart-detail muted" aria-live="polite">Select a day to inspect recorded time.</div></section>'
}
export function renderAnalytics(root){
 if(state.curriculumId!==A.curriculum.id){state.curriculumId=A.curriculum.id;state.subject='';state.activity=''}
 const recs=currentRecords();const allLogs=actualLogs();const [from,to]=bounds(allLogs,recs);const selected=recs.filter(({session})=>!state.subject||session.subject===state.subject);const ids=new Set(selected.map(({session})=>session.id));
 const inRange=d=>{d=dt(d);return d&&d>=from&&d<=to};const logs=allLogs.filter(l=>inRange(l.date)&&(!state.subject||(l.subject||getSession(l.sessionId)?.subject)===state.subject)&&(!state.activity||l.activity===state.activity));
 const path=pathIds(), pathSessions=recs.filter(x=>path.has(x.session.id));const completed=selected.filter(({r})=>r.complete), mastered=selected.filter(({r})=>r.mastery==='Mastered');
 const total=sum(logs.map(x=>x.minutes)), planned=sum(selected.map(({session})=>session.minutes)), remaining=sum(selected.filter(({r})=>!r.complete).map(({session})=>session.minutes));
 const elapsedDays=Math.max(1,Math.round((new Date(to+'T12:00:00')-new Date(from+'T12:00:00'))/86400000)+1);
 const dateCount=new Set(logs.map(x=>dt(x.date))).size;const daily=Number(A.data.settings?.dailyGoal??60);
 const weekly=Number(A.data.settings?.weeklyGoal??420);const reviewMin=sum(logs.filter(l=>String(l.activity).toLowerCase()==='review').map(l=>l.minutes));
 const group=(step)=>bucket(logs,step,g=>sum(g.map(l=>l.minutes))/60,(label,g)=>label+': '+hrs(sum(g.map(l=>l.minutes)))+' h; '+[...new Set(g.map(l=>sessionName(l.sessionId)))].slice(0,5).join(', '));
 const dailySeries=group('day'),weeklySeries=group('week'),monthlySeries=group('month');
 const timePeriod=elapsedDays>100?'week':'day';const cumul=expandPoints(group(timePeriod),from,to,timePeriod);let running=0;cumul.forEach(p=>{running+=p.value;p.value=running;p.detail=p.label+': '+Number(running.toFixed(2))+' cumulative hours'});
 const eventRows=(name)=>selected.flatMap(({session,r})=>{const events=name==='completed'?(r.completionHistory||[]).filter(x=>x.complete):(r.masteryHistory||[]).filter(x=>x.mastery==='Mastered');const first=events.map(endDate).filter(Boolean).sort()[0]||(name==='completed'?r.completedAt:r.masteredAt);return first?[{date:first,id:session.id}]:[]}).filter(x=>inRange(x.date));
 const eventPoints=name=>expandPoints(bucket(eventRows(name),timePeriod,g=>g.length,(d,g)=>d+': '+g.map(x=>x.id).join(', ')),from,to,timePeriod);
 const assessment=selected.flatMap(({session,r})=>(r.assessments||[]).map(a=>({...a,sessionId:session.id,date:endDate(a)}))).filter(a=>inRange(a.date)&&scoreOf(a)!==null).sort((a,b)=>dt(a.date).localeCompare(dt(b.date)));
 const difficulty=selected.flatMap(({session,r})=>(r.difficultyHistory||[]).map(a=>({...a,sessionId:session.id,date:endDate(a)}))).filter(a=>inRange(a.date)&&Number(a.difficulty??a.rating)>0).sort((a,b)=>dt(a.date).localeCompare(dt(b.date)));
 const masteryRows=selected.flatMap(({session,r})=>(r.masteryHistory||[]).map(a=>({...a,sessionId:session.id,date:endDate(a)}))).filter(a=>inRange(a.date));
 const reviews=selected.flatMap(({session,r})=>(r.reviews||[]).map(a=>({...a,sessionId:session.id,date:endDate(a)}))).filter(a=>inRange(a.date));
 const weakness=selected.flatMap(({session,r})=>(r.mistakes||[]).filter(x=>!x.resolved&&x.status!=='Resolved').map(x=>({label:x.concept||x.topic||session.title,id:session.id})));
 const recent=allLogs.filter(l=>dt(l.date)>=shift(dayNow(),-27)&&dt(l.date)<=dayNow()&&String(l.activity).toLowerCase()!=='review'&&(!state.subject||(l.subject||getSession(l.sessionId)?.subject)===state.subject));
 const pace=sum(recent.map(l=>l.minutes))/4;const rate=Math.min(pace,weekly,(A.data.settings?.days||[]).length*daily);
 const estimate=remaining===0?'Complete':rate>0?shift(dayNow(),Math.ceil(remaining/rate*7)):'Insufficient recent data';
 const allSelectedTime=sum(allLogs.filter(l=>!state.subject||(l.subject||getSession(l.sessionId)?.subject)===state.subject).map(l=>l.minutes));
 const activities=[...new Set(['Learning','Reading','Practice','Assessment','Review','Research','Project work','Independent study',...allLogs.map(l=>l.activity)].filter(Boolean))];
 const subjectProgress=A.curriculum.subjects.filter(s=>!state.subject||s.id===state.subject).map(s=>{const rows=selected.filter(x=>x.session.subject===s.id);return {subject:s,rows}});
 const completionCard=(label,selector)=>horizontal(label,subjectProgress.map(({subject,rows})=>{const n=rows.filter(selector).length;return {label:subject.name,value:pct(n,rows.length),detail:subject.name+': '+n+'/'+rows.length}}),'%','All-time status; not restricted to date range.');
 const lookup=(arr,key)=>[...by(arr,key).entries()].map(([label,g])=>({label,value:g.length,detail:label+': '+g.length+' records'})).sort((a,b)=>b.value-a.value);
 root.innerHTML='<div class="insights-page"><div class="insight-heading"><p class="eyebrow">ACADEMIC RECORD</p><h1>Analytics</h1><p class="muted">Actual study records only. Choose a period to inspect your academic activity.</p><button class="btn" data-weekly-link>Weekly academic report</button></div><div class="card insights-filters"><label>Period<select data-filter="range">'+options(ranges,state.range)+'</select></label><label>Subject<select data-filter="subject">'+options([['','All subjects'],...A.curriculum.subjects.map(s=>[s.id,s.name])],state.subject)+'</select></label><label>Activity<select data-filter="activity">'+options([['','All activities'],...activities.map(a=>[a,a])],state.activity)+'</select></label>'+(state.range==='custom'?'<label>From<input type="date" data-filter="from" value="'+esc(from)+'"></label><label>To<input type="date" data-filter="to" value="'+esc(to)+'"></label>':'')+'</div>'+
 '<div class="insights-metrics">'+metric('Recorded time',hrs(total)+' h',dateCount+' active days · '+pct(dateCount,elapsedDays)+'% of period')+metric('Completed',completed.length+' / '+selected.length,pct(completed.length,selected.length)+'% all-time')+metric('Mastered',mastered.length+' / '+selected.length,pct(mastered.length,selected.length)+'% all-time')+metric('Remaining workload',hrs(remaining)+' h','Planned, not actual')+metric('Daily average',hrs(total/elapsedDays)+' h','Includes days without study')+metric('Weekly average',hrs(total/elapsedDays*7)+' h','Per seven calendar days')+metric('Estimated finish',estimate,'Recent learning pace, capped by weekly target')+metric('Career exploration',pathSessions.filter(({r})=>r.complete).length+' / '+pathSessions.length,'All subjects, all time')+'</div>'+
 '<div class="insights-chart-grid">'+
 chart('Daily study hours',expandPoints(dailySeries,elapsedDays>90?shift(to,-89):from,to),'h',elapsedDays>90?'Latest 90 days of selected period.':'Recorded minutes grouped by calendar day.')+
 chart('Weekly study hours',expandPoints(weeklySeries,from,to,'week'),'h','Weeks begin on Monday.')+
 chart('Monthly study hours',expandPoints(monthlySeries,from,to,'month'),'h')+
 chart('Cumulative study hours',cumul,'h','Running total within the selected range.')+
 horizontal('Time by subject',[...by(logs,l=>l.subject||getSession(l.sessionId)?.subject||'Independent').entries()].map(([id,g])=>({label:subjectName(id),value:sum(g.map(x=>x.minutes))/60})),' h')+
 horizontal('Time by activity',[...by(logs,l=>l.activity||'Unspecified').entries()].map(([id,g])=>({label:id,value:sum(g.map(x=>x.minutes))/60})),' h')+
 horizontal('Learning and review',[{label:'Review',value:reviewMin/60},{label:'Other recorded activities',value:(total-reviewMin)/60}],' h','Review time is separate from other activities.')+
 horizontal('Planned versus actual',[{label:'Whole selected curriculum plan',value:planned/60},{label:'All recorded time in selected subjects',value:allSelectedTime/60}],' h','All-time comparison; date and activity filters do not apply to these totals.')+
 completionCard('Completion by subject',x=>x.r.complete)+completionCard('Mastery by subject',x=>x.r.mastery==='Mastered')+
 chart('Completed sessions over time',eventPoints('completed'),' sessions','First recorded completion of each session; only stored dates are shown.')+
 chart('Mastered sessions over time',eventPoints('mastered'),' sessions','First recorded mastery of each session; only stored dates are shown.')+
 chart('Assessment scores',assessment.map(a=>({label:dt(a.date),value:scoreOf(a),detail:dt(a.date)+' · '+a.sessionId+' · '+(a.name||a.title||'Assessment')+': '+scoreOf(a)+'%'})),'%')+
 chart('Difficulty ratings',difficulty.map(a=>({label:dt(a.date),value:Number(a.difficulty??a.rating),detail:dt(a.date)+' · '+a.sessionId+': '+(a.difficulty??a.rating)+'/5'})),'/5')+
 chart('Mastery progression',masteryRows.filter(a=>['Not started','Introduced','Developing','Shaky','Proficient','Mastered'].includes(a.mastery)).sort((a,b)=>String(a.date).localeCompare(String(b.date))).map(a=>({label:dt(a.date),value:['Not started','Introduced','Developing','Shaky','Proficient','Mastered'].indexOf(a.mastery),detail:dt(a.date)+' · '+a.sessionId+': '+a.mastery})),'/5','Ordinal state at each recorded change, not an assessment score or retention estimate.')+
 horizontal('Review performance',lookup(reviews,x=>x.recall||x.rating||x.outcome||'Unspecified'),' reviews')+
 horizontal('Recurring unresolved weaknesses',lookup(weakness,x=>x.label).slice(0,12),' entries','Current recorded weaknesses. Date filter not applied.')+
 horizontal('Topics with most study time',[...by(logs,l=>l.sessionId||'').entries()].map(([id,g])=>({label:id? id+' · '+sessionName(id):'Independent study',value:sum(g.map(x=>x.minutes))/60})).sort((a,b)=>b.value-a.value).slice(0,12),' h')+
 renderHeat(logs,from,to)+renderStudyCalendar(logs,from,to)+
 horizontal('Current study goals',[{label:'Today',value:sum(allLogs.filter(l=>dt(l.date)===dayNow()).map(l=>l.minutes))/60,detail:'Daily time and daily goal: '+hrs(daily)+' h planned'},{label:'Daily goal',value:daily/60},{label:'Past 7 calendar days',value:sum(allLogs.filter(l=>dt(l.date)>=shift(dayNow(),-6)&&dt(l.date)<=dayNow()).map(l=>l.minutes))/60,detail:'Weekly goal: '+hrs(weekly)+' h'},{label:'Weekly goal',value:weekly/60}],' h','Across all recorded subjects and activities.')+'</div><p class="muted">Estimates are planning aids, not predictions of mastery. No activity is recorded from planned duration alone.</p></div>';
 root.querySelector('[data-weekly-link]').onclick=()=>go('weekly');
 root.querySelectorAll('[data-filter]').forEach(el=>el.addEventListener('change',()=>{state[el.dataset.filter]=el.value;if(state.range==='custom'&&state.from&&state.to&&state.from>state.to){[state.from,state.to]=[state.to,state.from]}renderAnalytics(root)}));
 root.querySelectorAll('[data-detail]').forEach(el=>el.addEventListener('click',()=>{const info=el.closest('.card')?.querySelector('.chart-detail');if(info)info.textContent=el.dataset.detail;el.parentElement.querySelectorAll('[aria-pressed]').forEach(x=>x.removeAttribute('aria-pressed'));el.setAttribute('aria-pressed','true')}));
}

const mapUI={subject:'',id:'',module:'',focus:false,filter:'all',curriculumId:''};
const stateStyles={mastered:'#4ade80',complete:'#60a5fa',review:'#f59e0b',progress:'#a78bfa',blocked:'#64748b',available:'#38bdf8'};
function status(s){const r=A.data.records?.[A.curriculum.id+':'+s.id]||{};
 if(r.reviewFlag)return 'review';if(r.mastery==='Mastered')return 'mastered';if(r.complete)return 'complete';
 if(Object.values(r.checks||{}).some(Boolean)||r.mastery&&r.mastery!=='Not started'||r.difficulty)return 'progress';
 return blocked(s.id).length?'blocked':'available'
}
function buildConnections(){
 const lookup=new Map(A.curriculum.sessions.map(x=>[x.id,x]));const prior=new Map(),subsequent=new Map(),edges=[];
 A.curriculum.sessions.forEach(s=>{prior.set(s.id,[]);subsequent.set(s.id,[])});
 for(const s of A.curriculum.sessions)for(const pre of s.prerequisites||[]){if(!lookup.has(pre.id))continue;const e={from:pre.id,to:s.id,type:pre.type||'documented',optional:!!pre.optional};edges.push(e);prior.get(s.id).push(e);subsequent.get(pre.id).push(e)}
 return {lookup,prior,subsequent,edges}
}
function walk(graph,start,dir){
 const visited=new Map(),queue=[[start,0]];
 while(queue.length){const [id,d]=queue.shift();for(const e of graph[dir].get(id)||[]){const next=dir==='prior'?e.from:e.to;if(next===start||visited.has(next))continue;visited.set(next,d+1);queue.push([next,d+1])}}
 return visited
}
function aggregateEdges(edges,nodeFor){
 const m=new Map();for(const e of edges){const from=nodeFor(e.from),to=nodeFor(e.to);if(!from||!to||from===to)continue;
 const k=from+'|'+to;const x=m.get(k);if(x){x.count++;if(e.type==='documented')x.type='documented';x.optional=x.optional&&e.optional}
 else m.set(k,{from,to,type:e.type,optional:e.optional,count:1})}
 return [...m.values()]
}
function summaryState(sessions){
 if(!sessions.length)return 'blocked';
 const stats=sessions.map(status);if(stats.includes('review'))return 'review';if(stats.every(s=>s==='mastered'))return 'mastered';if(stats.every(s=>['complete','mastered'].includes(s)))return 'complete';if(stats.includes('progress')||stats.includes('complete')||stats.includes('mastered'))return 'progress';if(stats.includes('available'))return 'available';return 'blocked'
}
const labelState={mastered:'Mastered',complete:'Completed',review:'Requires review',progress:'In progress',blocked:'Blocked · not started',available:'Available · not started'};
function nodeLabel(s){return s.title||s.name||s.id}
function wrapText(text,limit=21){
 const words=String(text).split(/\s+/),lines=[];let line='';for(const w of words){if((line+' '+w).trim().length>limit&&line){lines.push(line);line=w}else line=(line+' '+w).trim();if(lines.length===2)break}if(line)lines.push(line);
 const result=lines.slice(0,3);if(words.join(' ').length>result.join(' ').length&&result.length){result[result.length-1]=result.at(-1).slice(0,Math.max(4,limit-1))+'…'}return result
}
function svgGraph(nodes,edges,width,height,selected){
 const rectW=164,rectH=85,positions=new Map(nodes.map(n=>[n.id,n]));
 const linePaths=edges.map(e=>{const a=positions.get(e.from),b=positions.get(e.to);if(!a||!b)return '';
 let sx=a.x+rectW/2,sy=a.y+rectH/2,ex=b.x+rectW/2,ey=b.y+rectH/2;
 if(Math.abs(a.x-b.x)>=80){const sign=a.x<b.x?1:-1;sx=a.x+(sign>0?rectW:0);ex=b.x+(sign>0?0:rectW);const sm=sx+(ex-sx)*.5;return '<path class="map-edge '+(e.type==='inferred'||e.optional?'inferred':'')+'" d="M '+sx+' '+sy+' C '+sm+' '+sy+', '+sm+' '+ey+', '+ex+' '+ey+'" marker-end="url(#a-arrow)"><title>'+esc((e.type==='inferred'?'Inferred':e.optional?'Optional':'Documented')+' · '+(e.count||1)+' connection(s)')+'</title></path>'}
 const sign=a.y<b.y?1:-1;sy=a.y+(sign>0?rectH:0);ey=b.y+(sign>0?0:rectH);let ox=Math.max(a.x,b.x)+rectW+15;return '<path class="map-edge '+(e.type==='inferred'||e.optional?'inferred':'')+'" d="M '+sx+' '+sy+' C '+ox+' '+sy+', '+ox+' '+ey+', '+ex+' '+ey+'" marker-end="url(#a-arrow)"><title>'+esc(e.type==='inferred'?'Inferred':'Documented')+'</title></path>'
 }).join('');
 const shapes=nodes.map(n=>'<g class="map-node '+esc(n.state||'available')+(n.id===selected?' selected':'')+'" role="button" tabindex="0" aria-label="'+esc(n.label+' - '+labelState[n.state])+'" data-node="'+esc(n.id)+'" transform="translate('+n.x+' '+n.y+')"><rect width="'+rectW+'" height="'+rectH+'" rx="10"/><circle cx="12" cy="13" r="4"/><text class="map-id" x="22" y="17">'+esc(n.kicker||n.id)+'</text><text x="12" y="36">'+wrapText(n.label).map((line,i)=>'<tspan x="12" dy="'+(i?15:0)+'">'+esc(line)+'</tspan>').join('')+'</text><title>'+esc(n.label+' — '+labelState[n.state])+'</title></g>').join('');
 return '<svg id="map-svg" viewBox="0 0 '+width+' '+height+'" role="group" aria-label="Interactive prerequisite network"><defs><marker id="a-arrow" markerWidth="7" markerHeight="7" refX="6" refY="3" orient="auto"><path d="M0,0 L6,3 L0,6 Z" fill="var(--map-line)"/></marker><pattern id="map-grid" width="24" height="24" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="0.8" fill="var(--map-line)" opacity=".22"/></pattern></defs><rect width="100%" height="100%" fill="url(#map-grid)"/><g id="map-transform">'+linePaths+shapes+'</g></svg>'
}
function graphList(graph,ids,center,dir,chain=false,allowed=null){
 if(!ids.length)return empty('None documented.');
 return '<div class="map-list">'+ids.map(id=>{const s=graph.lookup.get(id);if(!s)return '';const e=(graph[dir].get(center)||[]).find(e=>(dir==='prior'?e.from:e.to)===id);
 const st=status(s);return '<div class="map-list-row"><span class="map-dot '+st+'"></span><button type="button" data-node="'+esc(id)+'"><b>'+esc(id)+'</b> '+esc(s.title)+'</button><small>'+esc(e?e.type+(e.optional?' · optional':''):chain?'Indirect':'')+' · '+labelState[st]+'</small><button type="button" class="map-open" data-open="'+esc(id)+'">Open ↗</button></div>'}).join('')+'</div>'
}
function deriveMap(){
 const curr=A.curriculum, graph=buildConnections();let nodes=[],edges=[],width=710,height=620,heading='',info='',legend='';
 const selected=graph.lookup.get(mapUI.id),sub=curr.subjects.find(s=>s.id===mapUI.subject);
 if(selected){
  const ancestors=walk(graph,selected.id,'prior'),descendants=walk(graph,selected.id,'subsequent');const directBefore=(graph.prior.get(selected.id)||[]).map(e=>e.from),directAfter=(graph.subsequent.get(selected.id)||[]).map(e=>e.to);
  // Show a bounded focused network by default; text lists still include the complete dependency chain.
  const ordered=(m,d)=>[...new Set([...d,...m.keys()])];const allBefore=ordered(ancestors,directBefore),allAfter=ordered(descendants,directAfter);
  const before=(mapUI.focus?directBefore:allBefore).slice(0,8),after=(mapUI.focus?directAfter:allAfter).slice(0,8);
  const n=Math.max(before.length,after.length,1);height=Math.max(300,n*106+20);width=690;const mid=height/2-43;
  const make=(id,x,y)=>{const s=graph.lookup.get(id);return {id,label:s.title,kicker:id,state:status(s),x,y}};
  nodes=[make(selected.id,263,mid),...before.map((id,i)=>make(id,22,15+i*106)),...after.map((id,i)=>make(id,504,15+i*106))];
  const shown=new Set(nodes.map(n=>n.id));edges=graph.edges.filter(e=>shown.has(e.from)&&shown.has(e.to));heading=selected.id+' · '+selected.title;
  const blocks=blocked(selected.id);info='<div class="card">'+title('Selected session',subjectName(selected.subject))+'<p><span class="map-dot '+status(selected)+'"></span> '+esc(labelState[status(selected)])+'</p><p class="muted">'+esc(selected.prereqText||'No additional prerequisite text.')+'</p>'+(blocks.length?'<p class="map-warning">Incomplete requirements: '+esc(blocks.map(p=>p.id||p).join(', '))+'</p>':'<p class="muted">No unsatisfied numbered prerequisites.</p>')+'<button class="btn primary" data-open="'+esc(selected.id)+'">Open study workspace ↗</button></div>'+
  '<section class="card">'+title('Direct prerequisites',directBefore.length+' documented or inferred session connections')+graphList(graph,directBefore,selected.id,'prior')+'</section>'+
  '<section class="card">'+title('Sessions unlocked',directAfter.length+' direct dependents; other requirements may still apply')+graphList(graph,directAfter,selected.id,'subsequent')+'</section>'+
  '<section class="card"><details><summary>Full prerequisite chain ('+allBefore.length+')</summary>'+graphList(graph,allBefore,selected.id,'prior',true)+'</details><details><summary>All subsequent dependencies ('+allAfter.length+')</summary>'+graphList(graph,allAfter,selected.id,'subsequent',true)+'</details></section>';
  legend='Showing '+before.length+' of '+allBefore.length+' prerequisites and '+after.length+' of '+allAfter.length+' dependents. Expand full text chains below.';
 } else if(sub){
  const mods=sub.modules||[];const sm=curr.sessions.filter(s=>s.subject===sub.id);const moduleById=new Map(mods.map(m=>[m.id,m]));
  nodes=mods.map((m,i)=>({id:m.id,label:m.name,kicker:'MODULE '+(i+1),state:summaryState(sm.filter(s=>s.module===m.id)),x:24+(i%3)*239,y:22+Math.floor(i/3)*121}));width=690;height=Math.max(280,Math.ceil(nodes.length/3)*121+20);
  edges=aggregateEdges(graph.edges,id=>{const s=graph.lookup.get(id);return s?.subject===sub.id?s.module:null});heading=sub.name+' · module relationships';
  const active=moduleById.get(mapUI.module);const visible=active?sm.filter(s=>s.module===active.id):sm;
  info='<section class="card">'+title(active?.name||'Modules and sessions',active?active.description:'Choose a module or individual session.')+(active?'<button class="btn" data-module-clear>All modules</button>':'')+'<div class="map-list">'+visible.filter(s=>mapUI.filter==='all'||status(s)===mapUI.filter).map(s=>'<div class="map-list-row"><span class="map-dot '+status(s)+'"></span><button data-node="'+esc(s.id)+'"><b>'+esc(s.id)+'</b> '+esc(s.title)+'</button><small>'+labelState[status(s)]+'</small><button class="map-open" data-open="'+esc(s.id)+'">Open ↗</button></div>').join('')+'</div></section>';
  legend='Arrows aggregate session-level dependencies within '+sub.name+'. Select a module to narrow the session list.';
 } else {
  nodes=curr.subjects.map((s,i)=>({id:s.id,label:s.name,kicker:'SUBJECT '+(i+1),state:summaryState(curr.sessions.filter(t=>t.subject===s.id)),x:24+(i%3)*239,y:22+Math.floor(i/3)*121}));width=690;height=Math.max(280,Math.ceil(nodes.length/3)*121+20);
  edges=aggregateEdges(graph.edges,id=>graph.lookup.get(id)?.subject);heading='Curriculum overview';
  info='<section class="card">'+title('Subject connections','Aggregated direct prerequisites from the source.')+'<div class="map-list">'+curr.subjects.map(s=>'<div class="map-list-row"><span class="map-dot '+summaryState(curr.sessions.filter(x=>x.subject===s.id))+'"></span><button data-node="'+esc(s.id)+'"><b>'+esc(s.name)+'</b></button><small>'+curr.sessions.filter(x=>x.subject===s.id).length+' sessions</small></div>').join('')+'</div><details><summary>Text-based cross-subject connections ('+edges.length+')</summary><ul>'+edges.map(e=>'<li>'+esc(subjectName(e.from)+' → '+subjectName(e.to)+' ('+e.count+'; '+e.type+')')+'</li>').join('')+'</ul></details></section>';
  legend='Each node aggregates the subject. Arrows summarize direct numbered dependencies; read the subject descriptions for unnumbered prerequisites.';
 }
 return {nodes,edges,width,height,heading,info,legend,selected}
}
function setupPan(root,width,height){
 const svg=root.querySelector('#map-svg'),g=root.querySelector('#map-transform');if(!svg||!g)return;
 let x=0,y=0,k=1,drag=false;const pointers=new Map();let prev=null;
 const apply=()=>g.setAttribute('transform','translate('+x+' '+y+') scale('+k+')');
 function point(e){const p=svg.createSVGPoint();p.x=e.clientX;p.y=e.clientY;const m=svg.getScreenCTM();if(!m)return [p.x,p.y];const q=p.matrixTransform(m.inverse());return [q.x,q.y]}
 function zoom(f,cx=width/2,cy=height/2){const old=k;k=Math.min(4,Math.max(.4,k*f));x=cx-(cx-x)*k/old;y=cy-(cy-y)*k/old;apply()}
 svg.addEventListener('wheel',e=>{e.preventDefault();const [a,b]=point(e);zoom(Math.exp(-e.deltaY*.002),a,b)},{passive:false});
 svg.addEventListener('pointerdown',e=>{pointers.set(e.pointerId,point(e));if(pointers.size===1){prev=point(e);drag=false}if(pointers.size===2)prev=null});
 svg.addEventListener('pointermove',e=>{if(!pointers.has(e.pointerId))return;const p=point(e);const old=pointers.get(e.pointerId);pointers.set(e.pointerId,p);
 if(pointers.size===2){drag=true;const other=[...pointers.entries()].find(([id])=>id!==e.pointerId)[1];const d0=Math.hypot(old[0]-other[0],old[1]-other[1]);const d1=Math.hypot(p[0]-other[0],p[1]-other[1]);if(d0>0)zoom(d1/d0,(p[0]+other[0])/2,(p[1]+other[1])/2)}
 else if(prev){const dx=p[0]-prev[0],dy=p[1]-prev[1];if(Math.abs(dx)+Math.abs(dy)>2||drag){drag=true;x+=dx;y+=dy;apply()}prev=p}});
 const done=e=>{pointers.delete(e.pointerId);prev=pointers.size===1?[...pointers.values()][0]:null};
 svg.addEventListener('pointerup',done);svg.addEventListener('pointercancel',done);svg.addEventListener('pointerleave',done);
 svg.addEventListener('click',e=>{if(drag){e.stopImmediatePropagation();drag=false}},true);
 root.querySelector('[data-zoom="in"]').onclick=()=>zoom(1.3);root.querySelector('[data-zoom="out"]').onclick=()=>zoom(1/1.3);root.querySelector('[data-zoom="fit"]').onclick=()=>{k=1;x=y=0;apply()};
}
export function renderMap(root,id){
 if(mapUI.curriculumId!==A.curriculum.id){Object.assign(mapUI,{subject:'',id:'',module:'',focus:false,filter:'all',curriculumId:A.curriculum.id})}
 if(id&&getSession(id)){mapUI.id=id;mapUI.subject=getSession(id).subject;mapUI.module=''}else if(id&&A.curriculum.subjects.some(s=>s.id===id)){mapUI.subject=id;mapUI.id='';mapUI.module=''}
 if(mapUI.id&&!getSession(mapUI.id))mapUI.id='';if(mapUI.subject&&!A.curriculum.subjects.some(s=>s.id===mapUI.subject))mapUI.subject='';
 const {nodes,edges,width,height,heading,info,legend,selected}=deriveMap();
 const sessionOptions=A.curriculum.sessions.filter(s=>!mapUI.subject||s.subject===mapUI.subject);
 root.innerHTML='<div class="insights-page"><div class="insight-heading"><p class="eyebrow">DEPENDENCY ATLAS</p><h1>Prerequisite map</h1><p class="muted">Explore the foundations that support your next academic step.</p><button class="btn" data-urgency-link>Review urgency map</button></div><div class="card insights-filters"><label>Subject<select id="map-subject">'+options([['','Entire curriculum'],...A.curriculum.subjects.map(s=>[s.id,s.name])],mapUI.subject)+'</select></label><label>Find session<input id="map-search" type="search" list="map-sessions" placeholder="Search ID or title"><datalist id="map-sessions">'+sessionOptions.map(s=>'<option value="'+esc(s.id)+'">'+esc(s.title)+'</option>').join('')+'</datalist></label><label>Status filter<select id="map-filter">'+options([['all','All statuses'],...Object.entries(labelState)],mapUI.filter)+'</select></label><button class="btn" data-overview>Overview</button><button class="btn" data-focus aria-pressed="'+mapUI.focus+'">'+(mapUI.focus?'Show wider chain':'Direct focus')+'</button></div><div id="map-results" aria-live="polite"></div><section class="card"><div class="insight-heading"><h2>'+esc(heading)+'</h2><p class="muted">'+esc(legend)+'</p></div><div class="map-toolbar"><button class="btn" data-zoom="out" aria-label="Zoom out">−</button><button class="btn" data-zoom="fit">Fit</button><button class="btn" data-zoom="in" aria-label="Zoom in">+</button><span class="muted">Drag or pinch to explore</span></div><div class="map-viewport">'+svgGraph(nodes,edges,width,height,selected?.id||mapUI.module)+'</div><div class="map-legend">'+Object.entries(labelState).map(([k,v])=>'<span><i class="map-dot '+k+'"></i>'+v+'</span>').join('')+'<span><i class="map-solid"></i>Documented</span><span><i class="map-dash"></i>Inferred / optional</span></div></section><div class="insights-chart-grid map-information">'+info+'</div></div>';
 const selectNode=id=>{const s=getSession(id);if(s){mapUI.id=id;mapUI.subject=s.subject;mapUI.module=''}else if(A.curriculum.subjects.some(x=>x.id===id)){mapUI.subject=id;mapUI.id='';mapUI.module=''}else{mapUI.id='';mapUI.module=id}renderMap(root)};
 // Bind controls to stable inner wrapper instead of persistent root; redraws replace the wrapper entirely.
 root.querySelector('[data-urgency-link]').onclick=()=>go('urgency',mapUI.id||mapUI.subject||null);
 const page=root.querySelector('.insights-page');
 page.addEventListener('click',e=>{const b=e.target.closest('[data-node],[data-open],[data-overview],[data-focus],[data-module-clear]');if(!b)return;e.stopPropagation();if(b.dataset.open)return go('session',b.dataset.open);if(b.dataset.node)return selectNode(b.dataset.node);if(b.hasAttribute('data-overview')){mapUI.subject='';mapUI.id='';mapUI.module=''}if(b.hasAttribute('data-focus'))mapUI.focus=!mapUI.focus;if(b.hasAttribute('data-module-clear'))mapUI.module='';renderMap(root)});
 page.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.classList.contains('map-node')){e.preventDefault();selectNode(e.target.dataset.node)}});
 root.querySelector('#map-subject').onchange=e=>{mapUI.subject=e.target.value;mapUI.id='';mapUI.module='';renderMap(root)};
 root.querySelector('#map-filter').onchange=e=>{mapUI.filter=e.target.value;renderMap(root)};
 const search=root.querySelector('#map-search'),results=root.querySelector('#map-results');search.addEventListener('input',()=>{const q=search.value.trim().toLowerCase();if(!q){results.innerHTML='';return}const found=sessionOptions.filter(s=>(s.id+' '+s.title).toLowerCase().includes(q)).slice(0,8);results.innerHTML='<div class="card map-list">'+found.map(s=>'<button class="btn" data-node="'+esc(s.id)+'">'+esc(s.id+' · '+s.title)+'</button>').join('')+(found.length?'':empty('No sessions match.'))+'</div>'});search.addEventListener('keydown',e=>{if(e.key==='Enter'){const s=sessionOptions.find(s=>s.id.toLowerCase()===search.value.toLowerCase());if(s)selectNode(s.id)}});
 setupPan(root,width,height);
}
