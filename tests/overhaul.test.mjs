import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { freshDatabase, weekStats, weekStart, previousSets, shiftDate, startSession, workoutVolume,
  personalRecords, readiness, recommendation, trainingStreak, nearMatch } from '../src/model.js';
import { suggest, planSeason, plateOptions, loads, sessionFor, variants, epley, exerciseStats,
  summary, weeklyReport, clearDay } from '../src/coach.js';
import { decode, parseBackup } from '../src/storage.js';
import * as screens from '../src/screens.js';
import * as ui from '../src/ui.js';

const day = '2027-01-15';
const now = new Date(day + 'T12:00:00');
const week = db => weekStats(db,weekStart(day),day);
const newDB = () => freshDatabase(day);
const log = (db, session, date, index, weight, reps, effort = 2) => {
  const w = startSession(db,db.programme[session],date,Date.parse(date+'T10:00:00Z'));
  w.finishedAt=w.startedAt+20*60*1000;
  const item = w.exercises[index];
  item.sets.forEach((s,i)=>Object.assign(s,{done:i<reps.length,reps:reps[i]??null,weight,rir:effort}));
  w.exercises=[item];db.workouts.unshift(w);
  return item;
};

test('matched plates are finite, fractional and use the smallest available stack',()=>{
  const db=newDB();
  assert.deepEqual(plateOptions(db.settings,85).exact.stack,[20,10,2.5]);
  assert.equal(plateOptions(db.settings,60).higher.weight,65);
  assert.equal(plateOptions(db.settings,62.5).lower.weight,60);
  assert.deepEqual(loads({bar:15,plates:[2.5,1.25,1.25]}).map(x=>x.weight),[15,17.5,20,22.5,25]);
  assert.deepEqual(plateOptions({bar:15,plates:[2.5,1.25,1.25]},20).exact.stack,[2.5]);
  assert.equal(plateOptions(db.settings,999).higher,undefined);
});

test('same bench exercise, two targets, independent load and rep suggestions',()=>{
  const db=newDB();
  const heavy=log(db,0,'2027-01-11',1,65,[6,6,6]);
  const higher=log(db,2,'2027-01-12',1,55,[8,8,7]);
  assert.deepEqual(suggest(db,higher,'full-body',day).series,[8,8,8]);
  assert.equal(suggest(db,heavy,'strength',day).weight,70);
  assert.equal(previousSets(db,higher,day,'strength')[0].weight,65);
  db.workouts.pop();
  assert.deepEqual(previousSets(db,higher,day,'strength'),[]);
  assert.equal(suggest(db,higher,'strength',day).weight,undefined);
});

test('insufficient effort information, failure, fatigue, unavailable loads and matches pause increases',()=>{
  const db=newDB();
  const x=log(db,0,day,0,80,[5,5,5],null);
  const next=()=>suggest(db,x,'strength',day,'full',now).weight;
  assert.equal(next(),undefined);
  x.sets[2].rir=0;assert.equal(next(),undefined);
  x.sets[2].rir=2;assert.equal(next(),85);
  db.settings.plates=[20];assert.equal(next(),undefined);
  db.settings.plates=[20,10,2.5];
  db.rugby.push({date:'2027-01-16',type:'match',time:'13:00'});assert.equal(next(),undefined);
  db.rugby=[];
  db.recovery.push({date:day,sleep:1,energy:1,soreness:5,fatigue:5,hours:4});
  assert.equal(readiness(db,day).score,0); assert.equal(next(),undefined);
});

test('two successive drops recommend an available lighter load',()=>{
  const db=newDB();
  log(db,0,'2027-01-01',0,80,[5,5,5]);
  log(db,0,'2027-01-08',0,80,[5,5,4]);
  const x=log(db,0,day,0,80,[5,4,4]);
  assert.equal(suggest(db,x,'strength',day).weight,75);
});

test('accessory double progression, clean pull-ups, planks and jumps',()=>{
  const db=newDB();
  const x=log(db,1,day,4,7,[15,15,14]);
  assert.deepEqual(suggest(db,x,'athletic',day).series,[15,15,15]);
  x.sets[2].reps=15;
  assert.equal(suggest(db,x,'athletic',day).weight,8);
  assert.equal(suggest(db,x,'athletic',day).reps,12);
  const pull=log(db,0,day,2,null,[4,4,4]);
  assert.match(suggest(db,pull,'strength',day).reason,/12 reps/);
  const plank=log(db,1,day,5,null,[45,50,45]);
  assert.deepEqual(suggest(db,plank,'athletic',day).series,[50,50,45]);
  assert.match(suggest(db,db.programme[1].exercises[0],'athletic',day).reason,/jumps/);
});

test('variants keep templates intact, filter match-day legs and never preload an easy effort',()=>{
  const db=newDB(),p=db.programme[2];
  const bench=log(db,2,'2027-01-01',1,60,[8,8,8]);
  assert.equal(variants(p,'minimum').length,2);
  assert.equal(variants(p,'express').length,4);
  const w=sessionFor(db,p,'recovery',day);
  assert.equal(w.exercises.some(x=>x.key==='deadlift'),false);
  assert.equal(w.exercises[0].sets[0].weight,null);
  Object.assign(w.exercises[0].sets[0],{weight:35,reps:5,done:true});
  db.workouts.push(w);
  assert.equal(previousSets(db,bench,day,p.id)[0].weight,60);
  assert.equal(p.exercises.length,6);assert.equal(p.exercises[1].sets,3);
});

test('warm-ups stay in history without inflating volume, PBs, frequency or estimates',()=>{
  const db=newDB();
  const x=log(db,0,day,0,60,[8,8]);
  x.sets.unshift({id:'wu',weight:100,reps:1,done:true,warmup:true});
  assert.equal(workoutVolume(db.workouts[0]),960);
  assert.equal(personalRecords(db,day)[0].weight,60);
  assert.equal(week(db).sets,2);
  assert.equal(epley(x,x.sets[0]),null);
  assert.equal(epley(x,x.sets[1]),76);
  assert.equal(epley(x,{weight:100,done:true,reps:1}),100);
  assert.equal(epley(x,{weight:40,done:true,reps:15}),null);
  assert.equal(epley({...x,key:'pullups'},x.sets[1]),null);
  assert.equal(exerciseStats(db,day)[0].sessions[0].estimate,76);
  assert.deepEqual(summary(db,day,day).distribution,{Legs:2});
});

test('recurring rugby fixtures deduplicate and make Friday a lighter session',()=>{
  const db=newDB();
  planSeason(db,'2027-01-11',[0,2],5,4,true);
  planSeason(db,'2027-01-11',[0,2],5,4,true);
  assert.equal(db.rugby.length,12);
  assert.deepEqual(db.programme.map(x=>x.weekday),[1,3,4]);
  assert.equal(recommendation(db,day,week(db),now).reduce,true);
  assert.equal(recommendation(db,day,week(db),now).template.id,'full-body');
  assert.match(screens.startDialog(db,db.programme[2],day),/picked"[^>]+data-mode="recovery"/);
  assert.equal(clearDay(db,day,day),undefined);
  db.rugby=[{date:'2027-01-17',type:'match',time:'12:00'}];
  assert.ok(nearMatch(db,day,now));
  db.rugby[0].time='12:01';
  assert.equal(nearMatch(db,day,now),undefined);
});

test('one-week moves and agreed recovery adjust the goal without changing the saved plan',()=>{
  const db=newDB();
  db.exceptions.push({programmeId:'full-body',date:day,to:null});
  db.exceptions.push({programmeId:'athletic',date:'2027-01-13',to:'2027-01-14'});
  log(db,0,'2027-01-11',0,60,[5]);log(db,1,'2027-01-14',1,30,[6]);
  assert.equal(week(db).days[3].planned[0].id,'athletic');
  assert.equal(week(db).planned,2);
  assert.equal(trainingStreak(db,day,week(db)),1);
  assert.equal(weekStats(db,shiftDate(weekStart(day),7),day).planned,3);
});

test('weekly report compares daily averages and completed rugby load, with honest missing data',()=>{
  const db=newDB();
  db.rugby=[{date:day,minutes:60,intensity:7}, {date:day,minutes:0,intensity:null}];
  db.weight=[{date:day,value:81},{date:day,value:83}];
  const report=()=>weeklyReport(db,weekStart(day),day);
  assert.equal(report().change,null);assert.equal(report().avg,82);assert.equal(report().results.load,420);
  db.weight.push({date:shiftDate(day,-7),value:83});
  log(db,0,day,0,80,[5,5,5]);
  assert.equal(report().change,-1);
  assert.equal(report().results.average,20);
});

test('v2 upgrades and complete JSON round trips preserve active sets, notes, fixtures and meals',()=>{
  const db=newDB();
  db.version=2;db.waist=[{date:day,value:88}];
  db.active=startSession(db,db.programme[0],day);
  db.active.exercises[0].note='Test note';
  db.active.exercises[0].sets[0].rir=2;
  db.active.timer={endAt:200,duration:90,setId:'z'};
  db.meals=[{date:day,id:'food',name:'Oats',protein:12,calories:200}];
  db.settings.theme='system';
  db.rugby=[{date:day,id:'rugby',name:'Club',type:'match',minutes:60,intensity:6}];
  const got=decode(db,day);
  assert.equal(got.version,3);assert.equal(got.active.exercises[0].note,'Test note');
  assert.equal(got.active.exercises[0].sets[0].rir,2);
  assert.deepEqual(got.waist,db.waist);
  assert.deepEqual(parseBackup(JSON.stringify(got),got,day).data,got);
  assert.equal(parseBackup(JSON.stringify({version:1,workouts:[],weight:[]}),got,day).data.workouts.length,0);
});

test('backup validation rejects damaged arrays, duplicate IDs and invalid photos before editing anything',()=>{
  const db=newDB();
  log(db,0,day,0,80,[5,5,5]);
  const read = value=>parseBackup(JSON.stringify(value),db,day);
  assert.equal(read(db).overlap,1);
  assert.throws(()=>read({...db,weight:[{date:'invalid',value:2}]}));
  assert.throws(()=>read({...db,workouts:[...db.workouts,...db.workouts]}),/Duplicate/);
  assert.throws(()=>read({...db,photos:[{id:'p',date:day,type:'Side',url:'https://example.org'}]}));
  assert.throws(()=>read({...db,version:80}));
  assert.equal(db.workouts.length,1);
});

test('all main screens escape user content and keep archived measurements out of the interface',()=>{
  const db=newDB();
  db.settings.name='<bad>';db.programme[0].name='<bad>';db.waist=[{date:day,value:80}];
  db.active=startSession(db,db.programme[0],day);
  log(db,0,day,0,80,[5,5,5]);
  const view={range:'30',metricPoint:{},metricRange:{weight:'30'},photoType:'Front'};
  for (const fn of [screens.homeView,screens.calendarView,screens.bodyView,screens.settingsView,screens.progressView,ui.trainView,ui.loggerView]) {
    const html=fn(db,day,view);
    assert.doesNotMatch(html,/<bad>|waist|NaN|undefined/i);
    assert.ok(html.length>100);
  }
});

test('the offline worker preloads all app dependencies, serves offline and leaves other caches alone', async()=>{
  const handlers={}, cache=new Map(),deleted=[];
  const base='https://example.org/Athlete-HQ/';
  const shell=new URL('index.html',base).href;
  const fake={addAll:async requests=>{for(const r of requests) {
    assert.ok(existsSync(new URL('../'+r.url,import.meta.url)),r.url);
    cache.set(new URL(r.url,base).href,'cached:'+r.url);
  }},match:async req=>cache.get(req.url??req)};
  runInNewContext(readFileSync(new URL('../sw.js',import.meta.url),'utf8'),{
    self:{registration:{scope:base},addEventListener:(event,fn)=>{handlers[event]=fn;},skipWaiting(){},clients:{claim(){}}},
    caches:{open:async()=>fake,keys:async()=>['athlete-hq-v1','another-application'],delete:key=>deleted.push(key)},
    URL,Request:class {constructor(url){this.url=url;}},fetch(){throw Error('offline');},
  });
  let wait;
  const waitUntil=p=>{wait=p;};
  handlers.install({waitUntil});await wait;
  handlers.activate({waitUntil});await wait;
  assert.deepEqual(deleted,['athlete-hq-v1']);
  for (const file of ['index.html','performance.css','assets/icon-192.png','assets/icon-512.png','src/app.js',
    'src/model.js','src/screens.js','src/storage.js','src/ui.js','src/icons.js','src/charts.js','src/coach.js']) {
    assert.ok(cache.has(new URL(file,base).href));
    handlers.fetch({request:{method:'GET',mode:'same-origin',url:new URL(file,base).href},respondWith:waitUntil});
    assert.match(await wait,/cached/);
  }
  handlers.fetch({request:{method:'GET',mode:'navigate',url:base},respondWith:waitUntil});
  assert.equal(await wait,cache.get(shell));
});

test('saved session summary shows working volume, escapes custom names and recognises only real improvements',()=>{
  const db=newDB();
  log(db,0,'2027-01-11',0,80,[5,5,5]);
  log(db,0,'2027-01-13',0,75,[5,5,5]);
  assert.doesNotMatch(screens.sessionSummary(db,db.workouts[0]),/New best/);
  const x=log(db,0,day,0,75,[6,5,5]);
  x.sets.unshift({id:'wu',weight:20,reps:8,done:true,warmup:true});
  db.workouts[0].name='Heavy <test>';
  const result=screens.sessionSummary(db,db.workouts[0]);
  assert.match(result,/Heavy &lt;test&gt;/);
  assert.match(result,/Workout saved/);
  assert.match(result,/1,200/);
  assert.match(result,/New best/);
  assert.doesNotMatch(result,/<test>|undefined|NaN/);
});

test('the 12-week consistency grid keeps older sessions when the overview is set to a month',()=>{
  const db=newDB();
  log(db,0,'2026-11-30',0,80,[5,5,5]);
  const html=screens.progressView(db,day,{range:'30'});
  assert.match(html,/30 November 2026, 1 session" class="lit"/);
});

test('exercise, scheduling, reporting and backup dialogs render with a live session',()=>{
  const db=newDB();
  const x=log(db,0,day,0,80,[5,5,5]);
  const last=db.workouts[0];
  const w=db.active=startSession(db,db.programme[0],day);
  const view={lift:exerciseStats(db,day)[0].key,liftRange:'all',metricPoint:{},photoType:'Front'};
  const e=w.exercises[0];
  const forms=[
    screens.editHistory(last,day), screens.liftView(db,day,view), screens.reportView(db,weekStart(day),day),
    screens.dayView(db,day,day), screens.plateDialog(db,85,e.id), ui.historyDialog(last),
    ui.exerciseMenuDialog(x,0,2), ui.setMenuDialog(x,x.sets[0],0), ui.workoutFinishDialog(w),
    ui.exerciseDialog(db.programme[0].exercises[0],true,'programme',0), ui.programmeDialog(db.programme[0],true),
    ui.rugbyDialog(null,day), ui.recoveryDialog(db,day), ui.quickStartDialog(db,day), ui.importDialog(),
    ...['season','goals','photo','export','exercise-note','pair','effort','meal'].map(k=>
      screens.supplemental(k,db,day,view,k==='meal'?day:e.id,e.sets[0].id)),
  ];
  for (const html of forms) {
    assert.match(html,/id="dialog-title"/);
    assert.doesNotMatch(html,/undefined|NaN|Invalid Date/);
  }
});
