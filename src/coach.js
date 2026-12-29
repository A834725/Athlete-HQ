import { dateKey, shiftDate, daysBetween, weekStart, weekStats, bodyStats, readiness, workingSet,
  recentWorkouts, weekday as weekdayOf, performanceKey, workoutVolume, startSession, nearMatch, uid, scheduled } from './model.js';

export const groups = {
  Legs: ['squat','front-squat','goblet-squat','split-squat','reverse-lunge'],
  'Posterior chain': ['deadlift','rdl'], Power: ['broad-jump'],
  Chest: ['bench','close-grip-bench','single-floor-press','pushup'],
  Back: ['barbell-row','dumbbell-row','pullups'],
  Shoulders: ['ohp','single-lateral','dumbbell-lateral'],
  Core: ['knee-raise','reverse-crunch','plank','side-plank'],
};
export function muscle(key) {
  return Object.keys(groups).find(group => groups[group].includes(key)) || 'Other';
}
export const isBar = key => ['squat','front-squat','bench','close-grip-bench','rdl','deadlift','ohp','barbell-row'].includes(key);
export const modes = { full: 'Full session', express: 'Express', minimum: 'Minimum', recovery: 'Recovery' };
const sum = a => a.reduce((x, y) => x + y, 0);
const round = value => Math.round(value * 100) / 100;
export const diff = (n, decimals = 1) => n == null ? '—' : (n > 0 ? '+' : '') + n.toFixed(decimals);
export const realSets = item => item.sets.filter(s => workingSet(s) && s.reps > 0);
export const duration = w => w.finishedAt && w.startedAt && w.finishedAt >= w.startedAt
  ? Math.round((w.finishedAt - w.startedAt) / 60000) : null;

// Quantities are per side. One entry represents one matched pair.
export function loads({bar, plates}) {
  const sums = new Map([[Math.round(bar * 100), []]]);
  for (const plate of [...plates].sort((a,b) => b - a)) {
    const increment = Math.round(200 * plate);
    for (const [weight, stack] of [...sums]) {
      const proposed = weight + increment;
      if (!sums.has(proposed) || sums.get(proposed).length > stack.length + 1)
        sums.set(proposed, [...stack, plate]);
    }
  }
  return [...sums].sort((a,b) => a[0] - b[0]).map(([weight, stack]) => ({ weight: weight / 100, stack }));
}

export function plateOptions(settings, goal) {
  const options = loads(settings);
  return { exact: options.find(x => x.weight === goal), lower: options.filter(x => x.weight < goal).at(-1),
    higher: options.find(x => x.weight > goal) };
}

export function variants(template, variant) {
  const all = template.exercises;
  if (variant === 'recovery') {
    // Whitelist easy options. Unknown or substituted movements may involve the legs.
    const options = all.filter(x => ['Chest','Shoulders','Back','Core'].includes(muscle(x.key)) && x.key !== 'barbell-row');
    return options.slice(0, 3).map(x => ({ ...x, sets: Math.min(2,x.sets), reps: null, max: null }));
  }
  if (variant === 'minimum') return all.slice(0, 2).map(x => ({ ...x, sets: Math.min(2,x.sets) }));
  if (variant === 'express') return all.slice(0, 4).map((x,i) => ({...x, sets: i < 2 ? x.sets : Math.min(x.sets, 2)}));
  return all;
}

export function sessionFor(db, template, variant, today = dateKey()) {
  const exercises = variants(template, variant);
  const session = startSession(db, {...template, exercises}, today);
  session.variant = variant;
  if (variant === 'recovery') {
    session.name += ' · Easy';
    for (const item of session.exercises) {
      item.target = `${item.sets.length} easy sets · choose comfortable reps`;
      item.sets.forEach(set => { set.weight = set.reps = null; });
    }
  }
  return session;
}

export function suggest(db, exercise, programmeId, today, variant = 'full', now = new Date()) {
  const same = item => performanceKey(item) === performanceKey(exercise);
  const target = db.programme.find(p => p.id === programmeId)?.exercises.find(same);
  const text = reason => ({reason});
  if (variant === 'recovery' || readiness(db,today)?.label === 'Low' || nearMatch(db,today,now) ||
      db.rugby.some(x => (x.date === today || db.settings.season === 'in' && shiftDate(x.date,1)===today) && x.type === 'match') ||
      db.settings.season === 'in' && db.rugby.some(x => x.date === today && x.type === 'training'))
    return text('Keep effort comfortable today. Load increases are paused for recovery or rugby.');
  if (!target) return text('Choose a comfortable load for this exercise. Log it to build a baseline.');
  if (exercise.key === 'broad-jump') return text('Rest between jumps and keep the landings controlled.');
  const history = recentWorkouts(db, today)
    .filter(w => w.programmeId === programmeId && w.variant !== 'recovery')
    .map(w => w.exercises.find(same)).filter(Boolean).map(realSets).filter(sets => sets.length).slice(0,5);
  if (!history.length) return text('First session for this target. Record your working sets.');
  const last = history[0];
  const total = sets => sum(sets.slice(0, target.sets).map(s => s.reps));
  const top = target.max ?? target.reps;
  const weight = last[0].weight ?? 0;
  const unit = target.mode === 'time' ? 'sec' : 'reps';
  if (last.length < target.sets) return text(`${last.length} of ${target.sets} working sets logged last time. Complete the planned sets before changing load.`);
  const level = history.filter(sets => sets.length >= target.sets &&
    sets.slice(0,target.sets).every(s => (s.weight ?? 0) === weight)).map(total);
  const declining = level.length >= 3 && level[0] < level[1] && level[1] < level[2];
  const barbell = isBar(exercise.key);
  const options = barbell && weight ? plateOptions(db.settings,weight) : null;
  if (options && !options.exact) return text('Your last load is unavailable with these plates. Review your inventory before changing weight.');
  if (declining) {
    const lighter = options ? options.lower?.weight : round(weight - db.settings.step);
    if (weight && lighter > 0 && lighter >= .8 * weight)
      return { weight: lighter, reps: target.reps, reason: `Reps fell twice at ${weight} kg. Try ${lighter} kg for an easier session.` };
    return text('Performance dipped twice at this effort. Consider an easier session.');
  }
  if (last.slice(0,target.sets).some(s => (s.weight ?? 0) !== weight))
    return text('Mixed loads last time. Repeat your setup before increasing.');
  const done = total(last);
  if (top == null) return text(`Last time, ${done} ${unit} over ${target.sets} sets. Aim for one more clean ${unit === 'sec' ? 'second' : 'rep'} in total if comfortable.`);
  const next = last.slice(0,target.sets).map(s => Math.min(s.reps,top));
  const gap = next.findIndex(x => x < top);
  if (gap !== -1) {
    next[gap] = Math.min(top,next[gap] + (unit === 'sec' ? 5 : 1));
    return { series: next, reason: `Last time, ${done} ${unit}. Aim for ${next.join(' / ')} ${unit} at the same effort.` };
  }
  if (!weight) return text(`Target met across all ${target.sets} sets. Repeat with control or edit your target.`);
  const effort = last.slice(0,target.sets).map(s => s.rir).filter(v => v != null);
  if (last[target.sets - 1].rir == null || effort.some(x => x < 1))
    return text('Target met. Repeat and log at least one rep in reserve on the last set before adding weight.');
  if (exercise.mode !== 'weight' || !barbell && !['single-floor-press','single-lateral','dumbbell-lateral',
    'dumbbell-row','split-squat','goblet-squat','reverse-lunge'].includes(exercise.key))
    return text('All targets met. Select the next available load when ready.');
  if (barbell && (!db.settings.equipment.includes('Barbell') || !db.settings.equipment.includes('Weight plates')))
    return text('Review your home equipment before adding a barbell load.');
  const higher = barbell ? options.higher?.weight : round(weight + db.settings.step);
  if (!higher) return text('Top available load reached. Keep the weight or review your plates.');
  if (higher - weight > Math.min(5, weight * .15) && barbell)
    return text(`Your next available load is ${higher} kg. Keep ${weight} kg for now or add smaller plates.`);
  return { weight:higher, reps:target.reps, reason:`All targets met with reps to spare. Try ${higher} kg × ${target.reps} if ready.` };
}

export function fixtureSeries(event, count = 1) {
  const series = count > 1 ? uid() : event.series;
  return Array.from({length: count}, (_, i) => ({...event, id: i ? uid() : event.id, series,
    date: shiftDate(event.date, i * 7), minutes: i ? null : event.minutes, intensity: i ? null : event.intensity }));
}

export function clearDay(db, from, today) {
  const monday = weekStart(from);
  return Array.from({length:7},(_,i) => shiftDate(monday, i)).filter(date => date !== from && date >= today &&
    !scheduled(db,date).length && !db.workouts.some(w => w.date === date) &&
    !db.exceptions.some(x => x.date === date && !x.to) && !db.rugby.some(x => x.date === date ||
      x.type === 'match' && daysBetween(date,x.date) >= (db.settings.season==='in'?-1:0) && daysBetween(date,x.date) <= 2))
    .sort((a,b) => Math.abs(daysBetween(a,from)) - Math.abs(daysBetween(b,from)))[0];
}

export function epley(item, set) {
  if (!isBar(item.key) || item.mode !== 'weight' || item.side || !workingSet(set) ||
      !(set.weight > 0 && set.reps >= 1 && set.reps <= 10)) return null;
  return set.reps === 1 ? set.weight : round(set.weight * (1 + set.reps / 30));
}

export function exerciseStats(db, today, days = 'all') {
  const stats = new Map();
  for (const workout of recentWorkouts(db,today).reverse()) {
    if (days !== 'all' && daysBetween(workout.date,today) >= Number(days)) continue;
    for (const item of workout.exercises) {
      const key = performanceKey(item);
      const sets = realSets(item);
      if (!sets.length) continue;
      if (!stats.has(key)) stats.set(key,{ key, item, sessions:[], records:[], byLoad: new Map(), best: null });
      const stat = stats.get(key);
      const estimates = sets.map(s => epley(item,s)).filter(Boolean);
      const entry = { id: workout.id, date: workout.date, sets, name: workout.name,
        load: Math.max(...sets.map(s => s.weight || 0)), reps: Math.max(...sets.map(s => s.reps)),
        volume: workoutVolume({exercises:[item]}), estimate: estimates.length ? Math.max(...estimates) : null };
      stat.sessions.push(entry);
      for (const set of sets) {
        const load = item.mode === 'weight' ? set.weight || 0 : 0;
        const bestAtLoad = stat.byLoad.get(load);
        if (bestAtLoad && bestAtLoad.reps >= set.reps) continue;
        const record = { date:workout.date, load, reps:set.reps, id:workout.id };
        if (stat.best && (bestAtLoad || load > stat.best.load)) stat.records.push(record);
        if (!stat.best || load >= stat.best.load) stat.best = record;
        stat.byLoad.set(load, record);
      }
    }
  }
  return [...stats.values()];
}

export function summary(db, from, until) {
  const workouts = recentWorkouts(db,until).filter(w => w.date >= from);
  const durations = workouts.map(duration).filter(v => v != null);
  const distribution = {};
  for (const w of workouts) for (const x of w.exercises) {
    const name = muscle(x.key);
    distribution[name] = (distribution[name] || 0) + realSets(x).length;
  }
  const weights = db.weight.filter(x => x.date >= from && x.date <= until).sort((a,b) => a.date.localeCompare(b.date));
  const training = db.rugby.filter(x => x.date >= from && x.date <= until && x.minutes && x.intensity);
  const scores = db.recovery.filter(x => x.date >= from && x.date <= until).map(x => readiness(db,x.date).score);
  return { workouts, distribution, count: workouts.length, volume: sum(workouts.map(workoutVolume)),
    minutes:sum(durations), timed:durations.length, average:durations.length ? Math.round(sum(durations)/durations.length) : null,
    weight: weights.length > 1 ? round(weights.at(-1).value - weights[0].value) : null,
    rugby:training.length, load:sum(training.map(x => x.minutes * x.intensity)),
    readiness:scores.length ? Math.round(sum(scores)/scores.length) : null };
}

export function weeklyReport(db, start, today) {
  const end = [shiftDate(start,6),today].sort()[0];
  const results = summary(db,start,end);
  const previous = summary(db,shiftDate(start,-7),shiftDate(end,-7));
  const week = weekStats(db,start,end);
  const exercises = exerciseStats(db,end);
  const records = exercises.flatMap(stat => stat.records.filter(r => r.date >= start)
    .map(r => ({...r,name:stat.item.name,mode:stat.item.mode})));
  const stable = exercises.filter(stat => {
    const recent = stat.sessions.slice(-3);
    return recent.length === 3 && recent[2].date >= start &&
      recent.every(s => s.load === recent[0].load && s.reps === recent[0].reps && s.name === recent[0].name);
  });
  const upcoming = db.rugby.filter(x => x.type === 'match' && x.date > end &&
    x.date <= shiftDate(start,13)).sort((a,b) => a.date.localeCompare(b.date))[0];
  const avg = bodyStats(db,end).average;
  const lastAvg = bodyStats(db,shiftDate(end,-7)).average;
  const tip = upcoming ? 'A match is coming up. Review lower-body sessions in the two days before kick-off.'
    : results.readiness != null && results.readiness < 42 ? 'Your check-ins suggest a lighter session or a rest day.'
    : stable.length ? `${stable[0].item.name} has the same top load and reps for three sessions. Review your set targets and effort.`
    : !results.count ? 'Log a workout to start comparing weeks.'
    : week.count < week.planned ? 'Check your calendar and choose a clear slot for the next lift.'
    : 'Review your last set on each main lift before choosing next week’s loads.';
  return {results, previous, week, records, stable, tip, avg, change:avg != null && lastAvg != null ? avg - lastAvg : null};
}

// This preset is opt-in. The user can exclude matches and change weekdays.
export function planSeason(db,today,training,game,count,moveGym) {
  const events=[];
  for (const [weekday,type] of [...training.map(day=>[day,'training']),[game,'match']]) {
    if (weekday==null) continue;
    const date=shiftDate(today,(weekday+7-weekdayOf(today))%7);
    const entries=fixtureSeries({id:uid(),name:type==='match'?'Club match':'Club training',date,time:'',
      minutes:null,intensity:null,type},count);
    events.push(...entries.filter(e=>!db.rugby.some(x=>x.type===e.type && x.date===e.date)));
  }
  db.rugby.push(...events);
  if (moveGym) {
    for (const p of db.programme) {
      const index=['strength','athletic','full-body'].indexOf(p.id);
      if (index>=0) p.weekday=[1,3,4][index];
    }
  }
  db.settings.season='in';
}
