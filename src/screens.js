import { icon } from './icons.js';
import { heading, fmt, fixed, fullDate, tag, iconTile, input, field, selected, dot, recordRows, recordValue,
  rugbyRows, weekRange, weeklyChart, statCard, workoutSummary, measurementPanel, panelHead, form, formFooter,
  modalRow, dialogFrame, action, iconButton, esc } from './ui.js';
import { DAYS, EQUIPMENT, formatDate, formatTime, shiftDate, daysBetween, weekStart, weekStats, weekday, workoutVolume,
  trainingStreak, personalRecords, bodyStats, upcomingRugby, readiness, recommendation, recentWorkouts,
  targetLabel, completedCount, previousSets } from './model.js';
import { weeklyReport, duration, summary, diff, suggest, exerciseStats, modes, variants, clearDay, plateOptions } from './coach.js';
import { photoTypes } from './storage.js';

const link = (label,name,id,use='') => action(label,name,{style:'small-link',id,use});
const go = (label,page) => link(label,'navigate',page,'right');
const hint = text => `<p class="hint">${text}</p>`;
const counter = (name,val,foot='') => `<div class="counter"><small>${name}</small><strong>${val}</strong>${foot ? `<small>${foot}</small>` : ''}</div>`;
const attr = (name,value) => `data-${name}="${esc(value)}"`;
const dateTitle = day => formatDate(day, {weekday:'long',day:'numeric',month:'long'});
const label = (n,unit) => n === 1 ? '1 '+unit : n+' '+unit+'s';
const sum = list => list.reduce((n,x) => n+x,0);
const daysTo = (date,today) => daysBetween(today,date) === 0 ? 'Today' :
  daysBetween(today,date) > 0 ? label(daysBetween(today,date),'day') : 'Past';
const range = (active,name) => `<div class="segmented ranges" role="group" aria-label="Period">
  ${[['30','1M'],['90','3M'],['180','6M'],['365','1Y'],['all','All']].map(([n,title]) =>
    `<button type="button" data-action="${name}" data-id="${n}" aria-pressed="${active===n}">${title}</button>`).join('')}</div>`;

function weekStrip(db,week,today) {
  const count = week.count;
  const pct = Math.min(100,count*100/(week.planned || 1));
  return `<section class="panel week-widget">
    ${panelHead('This week','',go(weekRange(week.days[0].date),'calendar'))}
    <div class="week-main"><div class="ring" style="--percent:${pct}%"><span>${count}<small>/${week.planned || '–'}</small></span></div>
      <div><strong>Gym sessions</strong><p>${week.planned ? label(Math.max(0,week.planned-count),'session')+' remaining' : 'Open week'}</p></div></div>
    <div class="strip">${week.days.map(d => {
      const rugby = db.rugby.some(x=>x.date===d.date);
      return `<button data-action="day" data-id="${d.date}" class="${d.date===today?'now':''}" aria-label="${dateTitle(d.date)}">
        <small>${d.name.slice(0,1)}</small><b>${d.workouts.length ? icon('check',15) : +d.date.slice(-2)}</b>
        <span>${d.planned.length?'<i></i>':''}${rugby?'<i class="rug"></i>':''}</span></button>`;
    }).join('')}</div>
    <div class="legend"><span><i></i>Gym</span><span><i class="rug"></i>Rugby</span><span>${icon('check',13)}Logged</span></div>
  </section>`;
}

export function homeView(db,today) {
  const week = weekStats(db,weekStart(today),today);
  const rec = recommendation(db,today,week);
  const {template:t, reduce, complete, guidance} = rec;
  const a = db.active;
  const {latest,average} = bodyStats(db,today);
  const check = readiness(db,today);
  const records = personalRecords(db,today).slice(0,3);
  const rugby = upcomingRugby(db,today);
  const fixture = rugby.find(x=>x.type==='match');
  const idle = !a && (complete || rec.resting || rec.played || rec.justTrained);
  const easy = !a && reduce && !idle;
  const items = t ? variants(t,easy ? 'recovery':'full') : [];
  const title = a?.name ?? (rec.played ? 'Match day' : rec.resting ? 'Recovery day' : complete ? 'Week complete' : rec.justTrained ? 'Session complete' :
    easy ? items.length ? 'Light session' : 'Recovery day' : t?.name || 'Open session');
  const cta = a ? action('Resume workout','start-workout',{use:'play',style:'primary'})
    : rec.justTrained && !complete && !rec.played ? action('View progress','navigate',{id:'progress',style:'primary',use:'progress'})
    : idle || easy && !items.length ? action(complete ? 'Weekly report':'View calendar',complete?'report':'navigate',{style:'primary',id:complete?weekStart(today):'calendar',use:'arrow'})
    : action(easy?'Review light session':'Start workout','start-workout',{style:'primary',id:t?.id,use:'play'});
  const meta = a ? `${label(completedCount(a),'set')} complete${dot}Saved on this device` :
    idle ? '' : items.length ? `${items.length} exercises${dot}${sum(items.map(x=>x.sets))} sets${dot}~${minutes(items)} min` : '';
  const count = trainingStreak(db,today,week);
  const day = rec.date && rec.date !== today ? (rec.date < today ? 'Next lift' : 'Next · '+DAYS[weekday(rec.date)]) : 'Today';
  const recent = recentWorkouts(db,today).slice(0,3);
  const overdue = db.workouts.length && (!db.backupDate || daysBetween(db.backupDate,today)>=14);
  return `${heading(db.settings.name ? `Hi, ${esc(db.settings.name.split(' ')[0])}` : 'Today','',
    action('Quick start','quick-start',{use:'plus',style:'secondary quick-start'}),dateTitle(today))}
    <div class="home-top">
      <section class="hero"><div class="hero-content">
        <span class="hero-kicker"><i></i>${a?'In progress':idle?'Training plan':easy?'Adjusted for recovery':day+' · '+(t ? 'Session '+(db.programme.indexOf(t)+1) : 'Gym')}</span>
        <h2>${esc(title)}</h2>${meta?`<div class="hero-meta">${meta}</div>`:''}
        <p>${esc(a?'Continue from your last completed set.':guidance)}</p>
        <div class="hero-actions">${cta}${!a && t && !idle ? action('Targets','targets',{id:t.id,style:'glass'}):''}</div>
      </div></section>${weekStrip(db,week,today)}
    </div>
    <div class="stats-grid">
      ${statCard({label:'Bodyweight',use:'scale',tone:'lime',value:latest?fixed(latest.value):'—',unit:latest?'kg':'',
        hint:average!=null?`7-day avg <b>${fixed(average)} kg</b>`:'Log a weigh-in',name:'metric-form',id:'weight'})}
      ${statCard({label:'Readiness',use:'pulse',tone:'purple',value:check?check.score:'—',unit:check?'/ 100':'',
        hint:check ? check.label+' · Check in again' : 'Check in for today', name:'recovery-form'})}
      ${statCard({label:'Training streak',use:'fire',tone:'amber',value:count,unit:count===1?'week':'weeks',hint:'Weekly goals met',name:'navigate',id:'progress'})}
      ${statCard({label:'Project May',use:'flag',tone:'blue',value:daysTo(db.settings.holiday,today),hint:fullDate(db.settings.holiday),name:'holiday-form'})}
    </div>
    <div class="home-bottom">
      <div class="stack">
        <section class="panel review-row">${iconTile('progress','lime')}<div class="row-grow"><strong>Weekly coaching report</strong>
          <small>${week.sets ? `${week.sets} working sets · ${fmt(week.volume)} kg lifted` : 'Review your lifting, rugby and recovery.'}</small></div>
          ${link('Review','report',weekday(today)===0?shiftDate(today,-7):weekStart(today),'arrow')}</section>
        <section class="panel">${panelHead(recent.length?'Recent training':'Your programme','',recent.length?go('Progress','progress'):go('Train','train'))}
        ${recent.length ? recent.map(workoutSummary).join('') :
          `<div class="plan-list">${db.programme.filter(p=>p.exercises.length).slice(0,3).map((p,i)=>`<button data-action="targets" data-id="${esc(p.id)}"><b>0${i+1}</b><span class="row-grow"><strong>${esc(p.name)}</strong><small>${p.exercises.length} exercises · ${p.weekday==null?'Flexible':DAYS[p.weekday]}</small></span>${icon('right',17)}</button>`).join('') || hint('Create a session in Train.')}</div>`}
        </section>
      </div>
      <div class="stack">
        <section class="panel">${panelHead('Rugby','rugby',iconButton('Add rugby event','plus','rugby-form'))}
        ${fixture ? `<div class="split"><span>Next match</span>${tag(daysTo(fixture.date,today),'amber')}</div>`:''}
        ${rugby.length ? rugbyRows(rugby.slice(0,3),true) : hint('Add your next training session or match to adjust your gym plan.')}
        ${go('Open calendar','calendar')}</section>
        <section class="panel">${panelHead('Latest bests','trophy',go('All','progress'))}
          ${records.length ? recordRows(records) : hint('Your first working sets will establish your personal bests.')}</section>
      </div>
    </div>${overdue ? go('Save a local backup','settings') : ''}`;
}

const minutes = items => 6 + Math.max(5,Math.round((sum(items.map(x => x.sets * (40+(x.side?30:0)) + (x.sets-1)*x.rest + 65)))/60));
export function startDialog(db,t,today,details=false) {
  const rec = recommendation(db,today,weekStats(db,weekStart(today),today));
  const targets = t.exercises.map(x=>{
    const past = previousSets(db,x,today,t.id);
    const tip = suggest(db,x,t.id,today);
    const result = past.map(set => recordValue({...set,mode:x.mode})).join(' · ');
    return `<div class="split"><span>${esc(x.name)}</span><b>${targetLabel(x)}</b></div>
      ${result?hint('Last time · '+result):''}${result && !rec.reduce?hint(esc(tip.reason)):''}`;
  }).join('');
  const order = rec.reduce ? ['recovery','full','express','minimum'] : Object.keys(modes);
  return dialogFrame(t.name, `${rec.reduce ? `<p class="callout amber">${esc(rec.guidance)} Full and shorter versions retain the planned lifts.</p>`:''}
    <details class="targets" ${details?'open':''}><summary>Session targets · ${t.exercises.length} exercises</summary>
      ${targets}</details>
    <div class="modal-list">${order.map(mode => {
      const ex = variants(t,mode);
      if (!ex.length) return '';
      return `<button type="button" class="modal-row mode ${order[0]===mode?'picked':''}" data-action="begin" data-id="${esc(t.id)}" data-mode="${mode}">
        ${icon(mode==='recovery'?'pulse':'play',19)}<span>${modes[mode]} <small>~${minutes(ex)} min</small>
        <small>${mode==='recovery'?'Easy upper body & core · ':''}${ex.length} exercises · ${sum(ex.map(x=>x.sets))} sets</small></span>${icon('right',16)}</button>`;
    }).join('')}</div>${rec.reduce ? go('Move or rest this session','calendar') : ''}`,
    'Choose a session length. Your saved programme stays the same.');
}

export function calendarView(db,today,view) {
  const start = view.calendar ?? weekStart(today);
  const week = weekStats(db,start,today);
  const days = week.days.map(day => {
    const events = db.rugby.filter(x=>x.date===day.date);
    const near = db.rugby.some(x=>x.type==='match' && daysBetween(day.date,x.date)>=0 && daysBetween(day.date,x.date)<=2);
    return `<button class="agenda-row ${day.date===today?'is-today':''}" data-action="day" data-id="${day.date}">
      <span class="date-tile"><small>${day.name.slice(0,3)}</small><strong>${+day.date.slice(-2)}</strong></span>
      <span class="row-grow">
      ${day.workouts.map(w=>`<strong class="accent">${icon('check',14)} ${esc(w.name)}</strong>`).join('')}
      ${day.planned.filter(p=>!day.workouts.some(w=>w.programmeId===p.id)).map(p=>`<strong>${esc(p.name)}</strong>${near?'<small class="amber">Near a match · review leg work</small>':''}`).join('')}
      ${events.map(x=>`<strong class="rugby-name">${icon('rugby',14)} ${esc(x.name)}</strong>
        <small>${[formatTime(x.time), x.minutes?x.minutes+' min · '+x.intensity+'/10':''].filter(Boolean).join(' · ')}</small>`).join('')}
      ${day.recovery.length?'<small>Recovery agreed</small>':''}
      ${!day.recovery.length && !day.workouts.length && !day.planned.length && !events.length?'<small>Open day</small>':''}
      </span>${icon('right',16)}</button>`;
  }).join('');
  const totals = summary(db,start,[today,shiftDate(start,6)].sort()[0]);
  return `${heading('Calendar','',action('Add rugby','rugby-form',{style:'primary', use:'plus'}))}
    <div class="content-grid"><section class="panel">
      <div class="panel-head"><h2>${weekRange(start)} · ${shiftDate(start,6).slice(0,4)}</h2>
      <div class="week-controls">${iconButton('Earlier week','left','calendar-week','-7')}${link('Today','calendar-week','0')}${iconButton('Later week','right','calendar-week','7')}</div></div>
      ${days}</section>
    <div class="stack"><section class="panel">${panelHead('Weekly load','pulse',tag(db.settings.season==='in'?'In season':'Off season','soft'))}
      <div class="counters">${counter('Gym sessions',week.count+' / '+week.planned)}${counter('Rugby',totals.rugby)}${counter('Rugby load',totals.load || '—')}</div>
      ${hint('Rugby load adds up minutes × effort for completed events. Select a day to log your effort or move a lift.')}
      ${start <= today ? link('Coaching report','report',start,'arrow') : ''}</section>
      <section class="panel">${panelHead('Upcoming rugby','rugby',link('Manage','rugby-schedule'))}
      ${rugbyRows(upcomingRugby(db,today).slice(0,5),true)||hint('Add your next fixture or set up weekly training.')}
      ${link('Set up a rugby week','season',null,'calendar')}</section>
      <section class="panel">${panelHead('Recovery','pulse',link('Check in','recovery-form'))}
      ${db.recovery.slice().sort((a,b)=>b.date.localeCompare(a.date)).slice(0,7).map(x=>`<div class="list-row"><span class="row-grow"><strong>${formatDate(x.date)}</strong><small>Sleep ${x.sleep}/5${x.hours!=null?' · '+x.hours+' h':''} · Energy ${x.energy}/5 · Soreness ${x.soreness}/5${x.fatigue?' · Fatigue '+x.fatigue+'/5':''}</small></span>${tag(readiness(db,x.date).label,'soft')}</div>`).join('')||hint('Check in with sleep, energy, soreness and fatigue.')}</section></div></div>`;
}

export function dayView(db,date,today) {
  const day = weekStats(db,weekStart(date),today).days[weekday(date)];
  const suggestion = clearDay(db,date,today);
  const events = db.rugby.filter(x=>x.date===date);
  return dialogFrame(dateTitle(date), `${day.workouts.map(workoutSummary).join('')}
    ${day.planned.map(p=>{
      const override = db.exceptions.find(x => x.to===date && x.programmeId===p.id);
      if (day.workouts.some(w=>w.programmeId===p.id)) return '';
      const attrs = attr('id',p.id)+' '+attr('date',override?.date || date);
      return `<section class="schedule-item"><div class="split"><strong>${esc(p.name)}</strong>${date===today?link('Train','start-workout',p.id):''}</div>
        ${form('move',field('Move this session',input('to',suggestion||date,'date',`required min="${weekStart(date)}" max="${shiftDate(weekStart(date),6)}"`)),
          `<div class="actions">${action('Move','',{type:'submit',style:'secondary compact'})}
          ${action('Rest instead','rest-day',{data:attrs,style:'secondary compact'})}
          ${override? action('Undo move','undo-day',{data:attrs,style:'small-link'}):''}</div>`,attrs)}
        ${hint(suggestion?'Suggested clear day this week. You can change it.':'Choose any day this week, or adjust the weekly goal for recovery.')}</section>`;
    }).join('')}
    ${db.exceptions.filter(x=>x.date===date).map(x=>`<div class="split"><span>${esc(db.programme.find(p=>p.id===x.programmeId)?.name)} · ${x.to?'Moved to '+formatDate(x.to):'Recovery'}</span>${action('Undo','undo-day',{id:x.programmeId,data:attr('date',date),style:'small-link'})}</div>`).join('')}
    ${rugbyRows(events,true)}<div class="actions">${action('Add rugby','rugby-form',{data:attr('date',date),use:'plus'})}${go('Edit weekly plan','train')}</div>`);
}

export function reportView(db,start,today) {
  const {results:r, previous, week, records, stable, tip, avg, change} = weeklyReport(db,start,today);
  const flags = records.slice(-5).reverse();
  return dialogFrame('Weekly report',`<div class="counters">
    ${counter('Gym',r.count+' / '+week.planned,'sessions')}
    ${counter('Volume',fmt(r.volume),'kg lifted')}
    ${counter('Best sets',records.length,'new records')}
    ${counter('Rugby',r.rugby,r.rugby?fmt(r.load)+' load':'sessions logged')}
    ${counter('Readiness',r.readiness ?? '—','mean score')}
    ${counter('Gym time',r.timed?r.minutes:'—','minutes')}</div>
    <div class="split"><span>7-day weight average</span><strong>${avg!=null?fixed(avg)+' kg':'—'}${change!=null?' ('+diff(change)+' kg)':''}</strong></div>
    <div class="split"><span>Volume vs prior week to date</span><b>${previous.count && r.count?diff(r.volume-previous.volume,1)+' kg':'Insufficient logs'}</b></div>
    ${flags.map(x=>`<div class="split"><span>${esc(x.name)}</span><b>${x.load?fmt(x.load)+' kg × ':''}${x.reps}${x.mode==='time'?' s':''}</b></div>`).join('')}
    ${stable.length?hint('Steady top sets · '+stable.map(e=>esc(e.item.name)).join(', ')):''}
    <p class="callout">${esc(tip)}</p>
    <div class="split">${link('Previous week','report',shiftDate(start,-7),'left')}${shiftDate(start,7)<=today?link('Next week','report',shiftDate(start,7),'right'):''}</div>`,
    weekRange(start)+' · '+start.slice(0,4));
}

const liftName = x => x.name+(x.side?' / '+x.side:'')+(x.mode==='time'?' (sec)':x.mode==='bodyweight'?' (reps)':'');
function periodSummary(db,today,view) {
  const span = view.range;
  const start = span==='all'? recentWorkouts(db,today).at(-1)?.date||today : shiftDate(today,1-Number(span));
  const result = summary(db,start,today);
  const prev = span==='all'?null:summary(db,shiftDate(start,-Number(span)),shiftDate(start,-1));
  const month = today.slice(0,7)+'-01';
  const last = shiftDate(month,-1);
  const thisMonth = summary(db,month,today);
  const priorMonth = summary(db,last.slice(0,7)+'-01',last);
  const groups = Object.entries(result.distribution).sort((a,b)=>b[1]-a[1]);
  const all = exerciseStats(db,today,span);
  const stats = all.sort((a,b)=>b.sessions.length-a.sessions.length);
  const counts = new Map();
  recentWorkouts(db,today).forEach(w=>counts.set(w.date,(counts.get(w.date)||0)+1));
  const history = Array.from({length:84},(_,i)=>shiftDate(weekStart(today),i-77));
  const delta = k => prev?.count && result.count ? diff(result[k]-prev[k],0)+' vs prior' : '';
  return `<section class="panel wide trends">${panelHead('Training overview','progress',range(span,'range'))}
    <div class="counters">${counter('Sessions',result.count,delta('count'))}${counter('Volume (kg)',fmt(result.volume),delta('volume'))}
      ${counter('Time (min)',result.timed?result.minutes:'—',result.timed?'Avg '+result.average+' min':'No timed sessions')}</div>
      <div class="split"><span>${formatDate(month,{month:'long'})} so far</span><b>${thisMonth.count} sessions · ${fmt(thisMonth.volume)} kg</b></div>
      <div class="split"><span>${formatDate(last,{month:'long'})}</span><b>${priorMonth.count} sessions · ${fmt(priorMonth.volume)} kg</b></div></section>
    <section class="panel">${panelHead('Exercise history','dumbbell',tag(label(stats.length,'exercise'),'soft'))}
      ${stats.map(x=>`<button class="list-row history-row" data-action="lift" data-id="${esc(x.key)}">
        <span class="row-grow"><strong>${esc(liftName(x.item))}</strong><small>${label(new Set(x.sessions.map(s=>s.id)).size,'session')} · ${label(sum(x.sessions.map(s=>s.sets.length)),'set')}</small></span>
        <b>${recordValue({...x.item,weight:x.best.load,reps:x.best.reps})}</b>${icon('right',16)}</button>`).join('') || hint('Finish a session to see your lift history, best sets and estimated maxes.')}
    </section>
    <div class="stack"><section class="panel">${panelHead('Consistency','calendar',tag('12 weeks','soft'))}
      <div class="heat">${history.map(d=>`<button title="${fullDate(d)}" aria-label="${fullDate(d)}, ${label(counts.get(d) || 0,'session')}" class="${d>today?'future':counts.has(d)?'lit':d===today?'outline':''}" data-action="day" data-id="${d}"></button>`).join('')}</div>
      <div class="split"><span>${formatDate(history[0])}</span><span>Mon–Sun ↓</span><span>${formatDate(today)}</span></div></section>
      <section class="panel">${panelHead('Working sets by focus','body')}
        ${groups.map(([name,total])=>`<div class="muscle"><span>${name}</span><progress max="${Math.max(1,groups[0][1])}" value="${total}"></progress><b>${total}</b></div>`).join('')||hint('Your working sets will appear here. Warm-ups are excluded.')}
      </section></div>`;
}

export function progressView(db,today,view) {
  const start = view.week ?? weekStart(today);
  const weekly = weekStats(db,start,today);
  const workouts = recentWorkouts(db,today);
  const records = personalRecords(db,today);
  return `${heading('Progress','',action('Weekly report','report',{id:start,use:'progress'}))}
    <div class="content-grid">${periodSummary(db,today,view)}
      ${weeklyChart(weekly,today,start,view,true)}
      <section class="panel">${panelHead('Personal bests','trophy') }${recordRows(records)||hint('Log working sets to start your record book.')}</section>
      <section class="panel wide">${panelHead('Workout history','timer',tag(label(workouts.length,'workout'),'soft'))}
        ${workouts.map(workoutSummary).join('')||hint('Saved sessions will appear here for review and editing.')}</section></div>`;
}

export function liftView(db,today,view) {
  const stat = exerciseStats(db,today,view.liftRange).find(x=>x.key===view.lift);
  const item = stat?.item;
  const intro = range(view.liftRange,'lift-range');
  if (!stat) return dialogFrame('Exercise history', intro+hint('No sets in this period. Try a longer range.'));
  const measures = {reps:item.mode==='time'?'Seconds':'Reps'};
  if (stat.sessions.some(x=>x.load)) Object.assign(measures,{load:'Load',volume:'Volume'});
  if (stat.sessions.some(x=>x.estimate)) measures.estimate='Est. 1RM';
  const field = measures[view.measure]?view.measure:measures.estimate?'estimate':measures.load?'load':'reps';
  const unit = field==='reps' ? item.mode==='time'?'s':'reps':'kg';
  const values = stat.sessions.filter(x=>x[field]!=null).map(x=>({date:x.date,value:x[field],id:x.id}));
  const active = values.find(x=>x.id===view.metricPoint.lift)||values.at(-1);
  const idx = values.indexOf(active);
  const weight = bodyStats(db,today).latest;
  const max = Math.max(...values.map(x=>x.value));
  return dialogFrame(liftName(item), `${intro}
    <div class="segmented ranges">${Object.entries(measures).map(([k,v])=>`<button data-action="measure" data-id="${k}" aria-pressed="${field===k}">${v}</button>`).join('')}</div>
    <div class="metric-chart"><canvas data-chart="${esc(JSON.stringify({values,unit,active:active.id,type:'lift'}))}" height="164" aria-hidden="true"></canvas></div>
    <div class="split">${iconButton('Previous point','left','point',values[idx-1]?.id,idx===0)}
      <b>${formatDate(active.date)} · ${fmt(active.value)} ${unit}</b>
      ${iconButton('Next point','right','point',values[idx+1]?.id,idx===values.length-1)}</div>
    ${field==='estimate'?hint(`Epley estimate for 1–10 reps. Peak ${fmt(max)} kg${weight?' · '+fixed(max/weight.value)+'× latest bodyweight':''}.`):''}
    <h3>Best at each load</h3>
    ${[...stat.byLoad].sort((a,b)=>b[0]-a[0]).map(([load,x])=>`<div class="split"><span>${formatDate(x.date)}</span><b>${recordValue({...item,weight:load,reps:x.reps})}</b></div>`).join('')}
    <details class="targets"><summary>Record timeline</summary>${stat.records.map(x=>`<div class="split"><span>${fullDate(x.date)}</span><b>${recordValue({...item,weight:x.load,reps:x.reps})}</b></div>`).join('')||hint('Baseline established. New best sets will appear here.')}</details>
    <h3>Sessions</h3>${stat.sessions.slice().reverse().map(x=>`<button class="list-row history-row" data-action="workout-detail" data-id="${esc(x.id)}"><span class="row-grow"><strong>${fullDate(x.date)} · ${esc(x.name)}</strong><small>${x.sets.map(s=>recordValue({...s,mode:item.mode})).join(' / ')}</small></span>${icon('right',18)}</button>`).join('')}`);
}

function project(db,today) {
  const cfg = db.settings;
  const data = summary(db,cfg.since,today);
  const change = data.weight;
  const start = cfg.since;
  const elapsed = Math.max(0,daysBetween(start,today));
  const pct = Math.min(100,elapsed*100/Math.max(1,daysBetween(start,cfg.holiday)));
  const phase = pct < 10 ? 'Establish a baseline' : pct < 30 ? 'Build a routine' :
    pct < 60 ? 'Build strength' : pct < 85 ? 'Review your progress' : 'Maintain performance';
  const lifts = exerciseStats(db,today,elapsed+1).flatMap(x=>{
    const estimates = x.sessions.map(s=>s.estimate).filter(Boolean);
    return estimates.length<2?[]:[`<div class="split"><span>${esc(x.item.name)}</span><b>${diff(estimates.at(-1)-estimates[0])} kg</b></div>`];
  });
  const a = bodyStats(db,today).average;
  const b = bodyStats(db,shiftDate(today,-7)).average;
  const target = cfg.minimum && cfg.maximum ? (cfg.minimum===cfg.maximum ? fmt(cfg.minimum) : fmt(cfg.minimum)+'–'+fmt(cfg.maximum))+' kg':'Optional';
  const status = a && cfg.minimum && cfg.maximum ?
    (a<cfg.minimum?fixed(cfg.minimum-a)+' kg below':a>cfg.maximum?fixed(a-cfg.maximum)+' kg above':'In range'):'';
  return `<section class="panel project">${panelHead('Project May','flag',link(fullDate(cfg.holiday),'holiday-form',null,'edit'))}
    <div class="project-number">${daysTo(cfg.holiday,today)}</div><p>${today>=cfg.holiday?'Target date reached':phase}</p>
    <progress max="100" value="${pct}" aria-label="Time to holiday"></progress>
    <div class="counters">${counter('Weeks',Math.floor(elapsed/7))}${counter('Sessions',data.count)}${counter('Change',change==null?'—':diff(change)+' kg')}</div>
    <div class="split"><span>7-day average change</span><b>${a!=null&&b!=null?diff(a-b)+' kg':'Need two weeks'}</b></div>
    <div class="split"><span>Target · ${target}</span>${link(status || 'Set target','goals',null,'edit')}</div>
    <details class="targets"><summary>Milestones since ${fullDate(start)}</summary>
      ${hint('Estimated strength change from your first to latest comparable set.')}
      ${lifts.join('')||hint('Log the same barbell lift twice to compare.') }
      ${[...new Set(data.workouts.map(w=>w.date.slice(0,7)))].map(month=>`<div class="split"><span>${formatDate(month+'-01',{month:'long',year:'numeric'})}</span><b>${label(data.workouts.filter(w=>w.date.startsWith(month)).length,'session')}</b></div>`).join('')}
    </details></section>`;
}

function nutrition(db,today,view) {
  const day = view.foodDay || today;
  const meals = db.meals.filter(x=>x.date===day);
  const week = db.meals.filter(x=>x.date>=shiftDate(day,-6) && x.date<=day);
  const days = new Set(week.map(x=>x.date)).size;
  return `<section class="panel">${panelHead('Nutrition','bolt',link('Targets','goals',null,'edit'))}
    <div class="split">${iconButton('Previous day','left','food-day',shiftDate(day,-1))}<strong>${day===today?'Today · ':''}${formatDate(day)}</strong>${iconButton('Next day','right','food-day',shiftDate(day,1),day>=today)}</div>
    ${['protein','calories'].map(k=>{
      const total = sum(meals.map(x=>x[k]));
      const avg = days?Math.round(sum(week.map(x=>x[k]))/days):null;
      const goal = db.settings[k];
      return `<div class="split"><strong>${k==='protein'?'Protein':'Calories'}</strong><b>${fmt(total)}${goal?' / '+fmt(goal):''} ${k==='protein'?'g':'kcal'}</b></div>
        ${goal?`<progress max="${goal}" value="${Math.min(total,goal)}"></progress>`:''}
        ${avg!=null?hint(`7-day average · ${avg} over ${label(days,'logged day')}`):''}`;
    }).join('')}
    ${action('Add meal','meal',{use:'plus',style:'primary compact',id:day})}
    ${meals.map(x=>`<div class="list-row"><span class="row-grow"><strong>${esc(x.name)}</strong><small>${fmt(x.protein)} g · ${fmt(x.calories)} kcal</small></span>${iconButton('Remove meal','trash','delete-meal',x.id)}</div>`).join('')}
    ${db.foods.length?`<h3>Quick add</h3>${db.foods.map(x=>`<div class="split">${link(esc(x.name),'quick-meal',x.id,'plus')}${iconButton('Forget favourite','trash','delete-food',x.id)}</div>`).join('')}`:''}</section>`;
}

function photoPanel(db,today,view) {
  const pics = view.photos || [];
  const type = view.photoType;
  const filtered = pics.filter(p=>p.type===type);
  const selector = (key,defaultItem) => {
    const current = filtered.find(x=>x.id===view[key]) || defaultItem;
    if (!current) return '';
    const kg = bodyStats(db,current.date).latest;
    return `<div class="shot"><img alt="${type} on ${current.date}" src="${esc(current.url)}">
      <select aria-label="Photo ${key==='leftPic'?'one':'two'}" data-photo="${key}">${filtered.map(p=>`<option value="${esc(p.id)}"${selected(p===current)}>${fullDate(p.date)}</option>`).join('')}</select>
      <div class="split"><span>${kg?fixed(kg.value)+' kg':'—'}</span>${iconButton('Delete photo','trash','delete-photo',current.id)}</div></div>`;
  };
  return `<section class="panel">${panelHead('Progress photos','person',link('Add photo','photo',null,'plus'))}
    <div class="segmented">${photoTypes.map(x=>`<button data-action="photo-type" data-id="${x}" aria-pressed="${x===type}">${x}</button>`).join('')}</div>
    <div class="shots">${selector('leftPic',filtered[0])}${filtered.length>1?selector('rightPic',filtered.at(-1)):''}</div>
    ${hint(pics.length?'Saved locally · Weight uses the most recent weigh-in on or before each photo.':'Choose an angle and add photos to compare them side by side. They stay in this browser.')}
    ${db.settings.reminders && filtered.length && daysBetween(filtered.at(-1).date,today)>=30 ? hint('It’s been a month. Add a new comparison when ready.') : ''}</section>`;
}

export function bodyView(db,today,view) {
  return `${heading('Body','',action('Log weight','metric-form',{id:'weight',use:'plus',style:'primary'}))}
    <div class="content-grid">${measurementPanel(db,today,view)}${project(db,today)}
    ${db.settings.nutrition?nutrition(db,today,view):''}${photoPanel(db,today,view)}</div>`;
}

const option = (k,label,v) => `<option value="${k}"${selected(v===k)}>${label}</option>`;
const tick = (name,title,checked,other='') => `<label class="switch-row"><span>${title}</span><input type="checkbox" name="${name}" ${checked?'checked':''} ${other}></label>`;
const number = (name,value,min,max,step='1',attrs='') => input(name,value,'number',`inputmode="decimal" min="${min}" max="${max}" step="${step}" ${attrs}`);

export function settingsView(db,today,view) {
  const s = db.settings;
  return `${heading('Settings','Athlete HQ · 2.1.2',go('Today','home'))}
    <div class="content-grid"><section class="panel">${panelHead('Preferences','settings')}
      ${form('preferences',`${field('Name',input('name',s.name,'text','maxlength="50" autocomplete="given-name"'))}
        <div class="form-pair">${field('Appearance',`<select name="theme">${option('dark','Dark',s.theme)}${option('light','Light',s.theme)}${option('system','System',s.theme)}</select>`)}
        ${field('Rugby',`<select name="season">${option('in','In season',s.season)}${option('off','Off season',s.season)}</select>`)}</div>
        ${hint('In season, rugby training days also default to easier lifts. Match adjustments apply all year.')}
        ${field('Custom rest (seconds)',number('defaultRest',s.defaultRest,0,1800,1,'required'))}
        ${tick('autoRest','Automatic rest timer',s.autoRest)}${tick('nutrition','Show nutrition',s.nutrition)}
        ${tick('reminders','Monthly photo reminders in Body',s.reminders)}`,formFooter('Save preferences',false))}
    </section>
    <div class="stack"><section class="panel">${panelHead('Home gym','dumbbell',link('Calculator','plates'))}
      ${form('equipment',`<div class="form-pair">${field('Bar weight (kg)',number('bar',s.bar,1,100,.01,'required'))}
        ${field('Dumbbell step (kg)',number('step',s.step,.01,50,.01,'required'))}</div>
        ${field('Plate pairs (kg)',input('plates',s.plates.join(', '),'text','maxlength="240" required'))}
        ${hint('Enter one weight per pair. For four 20 kg plates, write 20, 20. Adjust the starting inventory to match your gym.')}
        <details class="targets"><summary>Equipment list</summary>${EQUIPMENT.map((x,i)=>tick('tool',x,s.equipment.includes(x),`value="${i}"`)).join('')}</details>`,
        formFooter('Save equipment',false))}
    </section>
    <section class="panel">${panelHead('Goals & schedule','flag')}
      <div class="modal-list">${modalRow('Project May · '+fullDate(s.holiday),'flag','holiday-form')}
        ${modalRow('Bodyweight & nutrition','scale','goals')}${modalRow('Rugby schedule','rugby','rugby-schedule')}</div></section></div>
    <section class="panel wide">${panelHead('Data & backups','download')}
      ${hint('Saved on this device in this browser. Clearing site data can remove your logs. Keep a backup before updating or switching phones.')}
      <div class="split"><span>Storage on this site</span><strong id="usage">${view.usage || 'Checking…'}</strong></div>
      <div class="split"><span>Last log export</span><strong>${db.backupDate?fullDate(db.backupDate):'None yet'}</strong></div>
      <div class="actions">${action('Export backup','export-backup',{use:'download',style:'primary'})}
        ${action('Import backup','import-backup')}${action('Export photos','export-photos')}
        ${action('Workout CSV','export-csv')}${action('Bodyweight CSV','weight-csv')}</div>
      ${hint('JSON can include private photos by choice. A photo-only archive adds pictures without replacing training data.')}
      ${action('Reset app data','reset-data',{style:'danger text-button'})}</section>
    <section class="panel wide">${panelHead('Install on iPhone','phone')}${hint('In Safari, choose Share → Add to Home Screen. Open the installed app online once before using it offline. Restore a backup if this browser is new.')}</section></div>`;
}

export function plateDialog(db,value,exercise) {
  const total = Number(value);
  const {exact,lower,higher} = plateOptions(db.settings,total);
  const answer = exact ? `<div class="plate-stack"><i></i>${exact.stack.map(p=>`<b style="height:${Math.min(88,38+p*2.5)}px">${fmt(p)}</b>`).join('')}</div>
    <div class="split"><strong>Each side</strong><b>${exact.stack.map(fmt).join(' + ') || 'Bar only'}${exact.stack.length?' kg':''}</b></div>` :
    `<p class="callout amber">Unavailable with your plates. Closest options</p>
    <div class="actions">${[lower,higher].filter(Boolean).map(x=>action(fmt(x.weight)+' kg','plates',{id:exercise,data:attr('value',x.weight)})).join('')}</div>`;
  return dialogFrame('Plate calculator',`${form('plates',field('Total load (kg)',number('total',value,0,10000,.01,'required')),formFooter('Calculate',false),attr('id',exercise||''))}
    ${answer}${hint('Inventory per side · '+db.settings.plates.map(fmt).join(', ')+' kg')}<div class="actions">
    ${exact && exercise?action('Use for remaining sets','load-plates',{id:exercise,data:attr('value',total),style:'primary'}):''}
    ${go('Change plates','settings')}</div>`,`${fmt(db.settings.bar)} kg bar · Load both sides equally.`);
}

export function editHistory(w,today) {
  return dialogFrame('Edit workout',form('history',`${field('Workout name',input('name',w.name,'text','required maxlength="100"'))}
    ${field('Workout date',input('date',w.date,'date',`required max="${today}"`))}
    ${field('Duration in minutes',number('duration',duration(w),0,10000000))}
    ${w.exercises.map((e,i)=>`<h3>${esc(e.name)}</h3>
      ${e.sets.map((set,j)=>{
        const id = i+'-'+j;
        return `<div class="edit-set"><b>${set.warmup?'W':j+1}</b>
          ${e.mode==='weight'?field('kg',number('w'+id,set.weight,0,100000,'any')):''}
          ${field(e.mode==='time'?'sec':'reps',number('r'+id,set.reps,0,86400,1,'required'))}
          ${field('RIR',number('i'+id,set.rir,0,10))}${tick('x'+id,'Drop',false)}</div>`;
      }).join('')}
      ${field('Exercise note',input('n'+i,e.note,'text','maxlength="1000"'))}`).join('')}
    ${field('Session notes',`<textarea name="notes" maxlength="4000">${esc(w.notes)}</textarea>`)}`,formFooter('Save changes'),attr('id',w.id)));
}

export function sessionSummary(db,w) {
  const newBest = exerciseStats(db,w.date).filter(x=>x.records.some(r=>r.id===w.id));
  const sets = w.exercises.flatMap(x=>x.sets).filter(s=>s.done && !s.warmup).length;
  return dialogFrame('Workout saved',`<div class="counters">${counter('Working sets',sets)}${counter('Volume (kg)',fmt(workoutVolume(w)))}${counter('Minutes',duration(w)??'—')}</div>
    ${newBest.length?`<div class="callout">${icon('trophy',17)} New best · ${newBest.map(x=>esc(x.item.name)).join(', ')}</div>`:''}
    ${w.exercises.map(e=>`<div class="split"><span>${esc(e.name)}</span><b>${label(e.sets.length,'set')}</b></div>`).join('')}
    <div class="dialog-actions">${link('Review session','workout-detail',w.id)}${action('Done','close-dialog',{style:'primary'})}</div>`,
    esc(w.name)+' · '+fullDate(w.date));
}

export function supplemental(kind,db,today,view,id,setid) {
  const s = db.settings;
  const item = db.active?.exercises.find(e=>e.id===id);
  const simple = (title,fields,save='Save',desc='',extra='') => dialogFrame(title,
    form(kind,fields,formFooter(save),attr('id',id||'')+' '+extra),desc);
  switch(kind) {
    case 'season': {
      const choose = (key,title,day)=>field(title,`<select name="${key}"><option value="">None</option>${DAYS.map((x,i)=>option(i,x,day)).join('')}</select>`);
      return simple('Set up a rugby week',`<div class="form-pair">${choose('first','Training 1',0)}${choose('second','Training 2',2)}</div>
        <div class="form-pair">${choose('match','Match',5)}${field('Weeks',number('weeks',4,1,24,1,'required'))}</div>
        ${tick('moveGym','Set gym days to Tue, Thu and Fri',false)}
        ${hint('This optional change updates the three standard workout days. Before a Saturday match, Friday defaults to an easy session.')}`,
        'Add schedule','Starts today. Skips existing events of the same type on each date. Switches on in-season adjustments.');
    }
    case 'goals': return simple('Your targets',`<div class="form-pair">
      ${field('Low (kg)',number('minimum',s.minimum,.1,1000,.1))}${field('High (kg)',number('maximum',s.maximum,.1,1000,.1))}</div>
      ${hint('Use one number for a single target, or two for a range. Leave both blank to track trends only.')}
      <div class="form-pair">${field('Protein (g)',number('protein',s.protein,1,1000))}${field('Calories (kcal)',number('calories',s.calories,1,100000))}</div>
      ${field('Project start',input('since',s.since,'date',`max="${today}" required`))}`);
    case 'meal': return simple('Log a meal',`${field('Meal',input('name','','text','placeholder="e.g. Porridge" maxlength="80" required'))}
      <div class="form-pair">${field('Protein (g)',number('protein','',0,10000,.1))}${field('Calories (kcal)',number('calories','',0,100000,.1))}</div>
      ${tick('favourite','Save for quick add',false)}`,'Add meal',fullDate(id));
    case 'photo': return simple('Add progress photo',`${field('Photo','<input type="file" name="photo" accept="image/*" required>')}
      ${field('View',`<select name="angle">${photoTypes.map(x=>option(x,x,view.photoType)).join('')}</select>`)}
      ${field('Date',input('date',today,'date',`max="${today}" required`))}`,'Save locally','Stored in this browser. Include photos in backups only if you choose.');
    case 'export': return simple('Export backup',tick('photos','Include private progress photos',false),'Download JSON','Your entire training log, programme, goals, meals and check-ins will be included.');
    case 'exercise-note': return simple('Exercise note',field(esc(item.name),`<textarea name="note" maxlength="1000">${esc(item.note)}</textarea>`));
    case 'effort': {
      const set = item.sets.find(x=>x.id===setid) || item.sets.filter(x=>x.done).at(-1) || item.sets[0];
      return simple('Reps in reserve',field('Reps left at the end of set '+(item.sets.indexOf(set)+1),
        `<select name="rir"><option value="">Unrated</option>${[0,1,2,3,4,5].map(x=>option(x,x===5?'5+':x,set.rir)).join('')}</select>`),
        'Save effort','Optional. Log the last working set to guide your next target.',attr('setid',set.id));
    }
    case 'pair': return simple('Pair exercises',field('Alternate with',`<select name="partner"><option value="">No partner</option>${db.active.exercises.filter(x=>x.id!==id).map(x=>`<option value="${esc(x.id)}"${selected(x.id===item.partner)}>${esc(x.name)}</option>`).join('')}</select>`),
      'Save pairing','Alternate sets. Rest starts after both exercises in a round.');
  }
}
