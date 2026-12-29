export const STORAGE_KEY = 'athleteHQ_v2';
export const LEGACY_KEY = 'athleteHQ_v1';
export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const MODES = {
  weight: 'Weight + reps',
  bodyweight: 'Reps',
  time: 'Seconds',
};
export const EQUIPMENT = ['Squat rack', 'Bench', 'Barbell', 'Weight plates', 'Adjustable dumbbell', 'Pull-up bar'];

const exercise = (key, name, sets, reps, rest, mode = 'weight', max = null, side = '') =>
  ({ id: key, key, name, sets, reps, rest, mode, max, side });

export const DEFAULT_PLAN = [
  {
    id: 'strength', name: 'Strength', weekday: 0, focus: 'Squat, press and pull to build your strength base.',
    exercises: [
      exercise('squat', 'Barbell back squat', 3, 5, 180),
      exercise('bench', 'Barbell bench press', 3, 6, 150),
      exercise('pullups', 'Pull-ups', 3, null, 120),
      exercise('rdl', 'Barbell Romanian deadlift', 2, 8, 120),
      exercise('knee-raise', 'Hanging knee raises', 3, 12, 60, 'bodyweight'),
    ],
  },
  {
    id: 'athletic', name: 'Athletic development', weekday: 2, focus: 'Develop explosive power and single-leg strength.',
    exercises: [
      exercise('broad-jump', 'Broad jumps', 3, 3, 120, 'bodyweight'),
      exercise('ohp', 'Barbell overhead press', 3, 6, 150),
      exercise('barbell-row', 'Barbell bent-over row', 3, 8, 120),
      exercise('split-squat', 'Bulgarian split squat', 3, 8, 90, 'weight', null, 'leg'),
      exercise('single-lateral', 'Single-arm dumbbell lateral raise', 3, 12, 60, 'weight', 15, 'arm'),
      exercise('plank', 'Plank', 3, 45, 60, 'time', 60),
    ],
  },
  {
    id: 'full-body', name: 'Full body', weekday: 4, focus: 'Train the big lifts and round out the week.',
    exercises: [
      exercise('deadlift', 'Barbell deadlift', 3, 5, 180),
      exercise('bench', 'Barbell bench press', 3, 8, 150),
      exercise('pullups', 'Pull-ups', 3, null, 120),
      exercise('dumbbell-row', 'Single-arm dumbbell row', 3, 10, 90, 'weight', null, 'arm'),
      exercise('dumbbell-lateral', 'Dumbbell lateral raise', 2, 15, 60),
      exercise('reverse-crunch', 'Reverse crunch', 3, 15, 60, 'bodyweight'),
    ],
  },
];

export const EXERCISES = [...new Map(DEFAULT_PLAN.flatMap(day => day.exercises)
  .map(item => [item.key, item])).values(),
  exercise('front-squat', 'Barbell front squat', 3, 5, 150),
  exercise('close-grip-bench', 'Close-grip barbell bench press', 3, 8, 120),
  exercise('goblet-squat', 'Dumbbell goblet squat', 3, 10, 90),
  exercise('single-floor-press', 'Single-arm dumbbell floor press', 3, 10, 90, 'weight', null, 'arm'),
  exercise('reverse-lunge', 'Dumbbell reverse lunge', 3, 8, 90, 'weight', null, 'leg'),
  exercise('pushup', 'Push-ups', 3, 10, 60, 'bodyweight'),
  exercise('side-plank', 'Side plank', 3, 30, 60, 'time'),
];

const LEGACY_NAMES = {
  'back squat': 'squat', 'bench press': 'bench', 'overhead press': 'ohp',
  'bent-over barbell row': 'barbell-row', deadlift: 'deadlift',
  'single-arm db lateral raise': 'single-lateral', 'single-arm db row': 'dumbbell-row',
  'db lateral raise': 'dumbbell-lateral',
};

export const copy = value => JSON.parse(JSON.stringify(value));
export const uid = () => globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
export const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const list = value => Array.isArray(value) ? value.filter(isRecord) : [];
const string = (value, fallback = '') => typeof value === 'string' ? value : fallback;
const number = value => (typeof value === 'number' || typeof value === 'string' && value.trim()) &&
  Number.isFinite(Number(value)) ? Number(value) : null;
const between = (value, min, max, fallback = null) => {
  const numeric = number(value);
  return numeric !== null && numeric >= min && numeric <= max ? numeric : fallback;
};

const dateObject = date => new Date(`${date}T12:00:00`);
export function dateKey(date = new Date()) {
  const pad = value => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
export const isDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && dateKey(dateObject(value)) === value;
export function shiftDate(date, quantity) {
  const next = dateObject(date);
  next.setDate(next.getDate() + quantity);
  return dateKey(next);
}
export const weekday = date => (dateObject(date).getDay() + 6) % 7;
export const weekStart = date => shiftDate(date, -weekday(date));
export function daysBetween(from, to) {
  const utc = date => Date.parse(`${date}T00:00:00Z`);
  return Math.round((utc(to) - utc(from)) / 86400000);
}
export const formatDate = (date, options = { day: 'numeric', month: 'short' }) =>
  dateObject(date).toLocaleDateString('en-GB', options);
export function formatTime(time) {
  if (!time) return '';
  const [hours, minutes] = time.split(':').map(Number);
  return `${hours % 12 || 12}:${String(minutes).padStart(2, '0')} ${hours < 12 ? 'am' : 'pm'}`;
}

export function nextMay(today = dateKey()) {
  const year = Number(today.slice(0, 4));
  const thisMay = `${year}-05-01`;
  return today <= thisMay ? thisMay : `${year + 1}-05-01`;
}

export function freshDatabase(today = dateKey()) {
  return {
    version: 3, workouts: [], weight: [], rugby: [], recovery: [], exceptions: [], meals: [], foods: [],
    settings: { name: '', theme: 'dark', holiday: nextMay(today), defaultRest: 90, autoRest: true,
      bar: 20, plates: [20, 20, 10, 5, 2.5], step: 1, equipment: [...EQUIPMENT], season: 'in',
      protein: null, calories: null, minimum: null, maximum: null, since: today, nutrition: true, reminders: true },
    programme: copy(DEFAULT_PLAN), active: null,
  };
}

export function exerciseKey(name) {
  const text = name.trim().toLowerCase();
  return Object.hasOwn(LEGACY_NAMES, text) ? LEGACY_NAMES[text] :
    EXERCISES.find(item => item.name.toLowerCase() === text)?.key ?? `custom:${text}`;
}

export function targetLabel(item) {
  const units = item.mode === 'time' ? ' sec' : '';
  const reps = item.reps === null ? 'max clean reps' : `${item.reps}${item.max ? `–${item.max}` : ''}${units}`;
  return `${item.sets} × ${reps}${item.side ? ` per ${item.side}` : ''}`;
}

function normalizeTemplate(item, defaultRest) {
  const name = string(item.name).trim();
  if (!name) return null;
  const reps = item.reps === null ? null : between(item.reps, 1, 3600, 8);
  return {
    id: String(item.id ?? uid()), key: string(item.key) || exerciseKey(name), name,
    sets: Math.trunc(between(item.sets, 1, 30, 3)), reps,
    max: reps === null ? null : between(item.max, reps + 1, 3600),
    rest: Math.trunc(between(item.rest, 0, 1800, defaultRest)),
    mode: Object.hasOwn(MODES, item.mode) ? item.mode : 'weight',
    side: ['leg', 'arm'].includes(item.side) ? item.side : '',
  };
}

function normalizeSet(set, legacy = false) {
  const weight = between(set.weight, 0, 100000);
  const reps = between(set.reps, 0, 86400);
  return {
    id: String(set.id ?? uid()), weight, reps, done: set.done === true,
    warmup: set.warmup === true, rir: between(set.rir, 0, 10),
    ...(legacy || set.legacy === true ? { legacy: true } : {}),
  };
}

function normalizeLoggedExercise(item, defaultRest, legacy = false) {
  const name = string(item.name).trim();
  if (!name) return null;
  const key = string(item.key) || exerciseKey(name);
  const preset = EXERCISES.find(option => option.key === key);
  return {
    note: string(item.note), partner: string(item.partner),
    id: String(item.id ?? uid()), key, name, target: string(item.target),
    mode: Object.hasOwn(MODES, item.mode) ? item.mode : preset?.mode ?? 'weight',
    side: ['', 'leg', 'arm'].includes(item.side) ? item.side : preset?.side ?? '',
    rest: Math.trunc(between(item.rest, 0, 1800, preset?.rest ?? defaultRest)),
    sets: list(item.sets).map(set => normalizeSet(set, legacy)),
  };
}

export function normalizeDatabase(raw, today = dateKey()) {
  if (!isRecord(raw) || ![undefined, 1, 2, 3].includes(raw.version) ||
      !['workouts', 'weight'].every(key => Array.isArray(raw[key]))) {
    throw new Error('Choose a valid Athlete HQ backup.');
  }
  const database = freshDatabase(today);
  if (isDate(raw.backupDate)) database.backupDate=raw.backupDate;
  const legacy = (raw.version ?? 1) === 1;
  // Retain original measurements for round trips only, with no tracking UI.
  if (Array.isArray(raw.waist)) database.waist = copy(raw.waist);
  const settings = isRecord(raw.settings) ? raw.settings : {};
  database.settings = {
    ...database.settings,
    name: string(settings.name),
    since: isDate(settings.since) ? settings.since : [today, ...raw.workouts.map(w => w?.date).filter(isDate),
      ...raw.weight.map(w => w?.date).filter(isDate)].sort()[0],
    bar: between(settings.bar, 1, 100, 20),
    plates: Array.isArray(settings.plates) ? settings.plates.map(Number).filter(x => between(x, 0.01, 100)).slice(0, 30) : database.settings.plates,
    step: between(settings.step, 0.01, 50, 1),
    equipment: Array.isArray(settings.equipment) ? EQUIPMENT.filter(x => settings.equipment.includes(x)) : [...EQUIPMENT],
    season: settings.season === 'off' ? 'off' : 'in',
    ...Object.fromEntries(['protein', 'calories', 'minimum', 'maximum'].map(k => [k, between(settings[k], 0.1, 100000)])),
    nutrition: settings.nutrition !== false, reminders: settings.reminders !== false,
    theme: ['system','light'].includes(settings.theme) ? settings.theme : 'dark',
    holiday: isDate(settings.holiday) ? settings.holiday : nextMay(today),
    defaultRest: Math.trunc(between(settings.defaultRest, 0, 1800, 90)),
    autoRest: settings.autoRest !== false,
  };
  const { defaultRest } = database.settings;
  if (Array.isArray(raw.programme)) {
    database.programme = list(raw.programme).filter(item => string(item.name).trim()).map(item => ({
      id: String(item.id ?? uid()), name: item.name, focus: string(item.focus),
      weekday: Number.isInteger(between(item.weekday, 0, 6)) ? Number(item.weekday) : null,
      exercises: list(item.exercises).map(entry => normalizeTemplate(entry, defaultRest)).filter(Boolean),
    }));
  }
  const workout = (item, active = false) => {
    const template = legacy ? DEFAULT_PLAN[item.day] : null;
    const exercises = list(item.exercises).map(entry => normalizeLoggedExercise(entry, defaultRest, legacy)).filter(Boolean);
    return {
      id: String(item.id ?? uid()), programmeId: string(item.programmeId) || template?.id || null,
      name: string(item.name) || template?.name || 'Workout', date: item.date,
      notes: string(item.notes), exercises, variant: string(item.variant, 'full'),
      startedAt: between(item.startedAt, 0, Number.MAX_SAFE_INTEGER),
      ...(active ? {
        timer: isRecord(item.timer) ? {
          endAt: between(item.timer.endAt, 0, Number.MAX_SAFE_INTEGER, 0),
          duration: between(item.timer.duration, 1, 86400, 1),
          setId: string(item.timer.setId),
        } : null,
      } : {
        finishedAt: between(item.finishedAt, 0, Number.MAX_SAFE_INTEGER),
      }),
    };
  };
  database.workouts = list(raw.workouts).filter(item => isDate(item.date)).map(item => workout(item));
  if (isRecord(raw.active) && isDate(raw.active.date)) database.active = workout(raw.active, true);
  database.weight = list(raw.weight).filter(item => isDate(item.date) && number(item.value) > 0)
    .map(item => ({ id: String(item.id ?? uid()), date: item.date, value: number(item.value) }));
  database.rugby = list(raw.rugby).filter(item => isDate(item.date)).map(item => ({
    id: String(item.id ?? uid()), date: item.date, name: string(item.name) || 'Rugby',
    time: /^([01]\d|2[0-3]):[0-5]\d$/.test(item.time) ? item.time : '',
    type: item.type === 'match' ? 'match' : 'training',
    minutes: between(item.minutes, 1, 1440), intensity: between(item.intensity, 1, 10),
    series: string(item.series),
  }));
  database.recovery = list(raw.recovery).filter(item => isDate(item.date) && [item.sleep, item.energy, item.soreness]
    .every(value => between(value, 1, 5) !== null)).map(item => ({
      date: item.date, sleep: Number(item.sleep), energy: Number(item.energy), soreness: Number(item.soreness),
      fatigue: between(item.fatigue, 1, 5), hours: between(item.hours, 0, 24),
    }));
  database.exceptions = list(raw.exceptions).filter(x => isDate(x.date) && (x.to === null || isDate(x.to)))
    .map(x => ({ date: x.date, to: x.to, programmeId: string(x.programmeId) }));
  for (const key of ['meals', 'foods']) {
    database[key] = list(raw[key]).filter(x => key === 'foods' || isDate(x.date)).map(x => ({
      id: String(x.id ?? uid()), name: string(x.name, 'Meal'), calories: between(x.calories, 0, 100000, 0),
      protein: between(x.protein, 0, 10000, 0), ...(key === 'meals' ? { date: x.date } : {}),
    }));
  }
  return database;
}

export const workingSet = set => !set.warmup && (set.done || set.legacy === true && set.reps > 0);
export const completedCount = workout => workout.exercises.reduce((total, item) =>
  total + item.sets.filter(set => set.done).length, 0);
export const workoutVolume = workout => workout.exercises.reduce((total, item) =>
  total + (item.mode === 'weight' ? item.sets.filter(workingSet).reduce((sum, set) =>
    sum + (set.weight ?? 0) * (set.reps ?? 0) * (item.side ? 2 : 1), 0) : 0), 0);

export const workoutHistory = database => database.workouts.slice()
  .sort((a, b) => b.date.localeCompare(a.date) || (b.finishedAt ?? 0) - (a.finishedAt ?? 0));
export const recentWorkouts = (database, today = dateKey()) =>
  workoutHistory(database).filter(item => item.date <= today);

export const performanceKey = item => JSON.stringify([item.key, item.mode, item.side]);

export function previousSets(database, item, date, preferredId, cache) {
  const cacheKey = JSON.stringify([performanceKey(item), date, preferredId]);
  if (cache?.has(cacheKey)) return cache.get(cacheKey);
  const candidates = recentWorkouts(database, date).filter(w => w.variant !== 'recovery').map(workout => ({
    workout, exercise: workout.exercises.find(exercise => exercise.key === item.key && exercise.mode === item.mode &&
      exercise.side === item.side &&
      exercise.sets.some(set => workingSet(set) && set.reps > 0)),
  })).filter(item => item.exercise);
  const same = candidates.find(item => preferredId && item.workout.programmeId === preferredId);
  const fallback = preferredId && item.key === 'bench' ? null : candidates[0];
  const result = (same ?? fallback)?.exercise.sets.filter(set => workingSet(set) && set.reps > 0) ?? [];
  cache?.set(cacheKey, result);
  return result;
}

export function loggerExercise(database, item, date, preferredId) {
  const previous = previousSets(database, item, date, preferredId);
  return {
    id: uid(), key: item.key, name: item.name, mode: item.mode, side: item.side,
    rest: item.rest, target: targetLabel(item), note: '', partner: '',
    sets: Array.from({ length: item.sets }, (_, index) => {
      const match = previous[index] ?? previous.at(-1);
      return {
        id: uid(), done: false,
        weight: item.mode === 'weight' ? match?.weight ?? null : null, rir: null, warmup: false,
        reps: match?.reps ?? item.reps,
      };
    }),
  };
}

export function startSession(database, template, date = dateKey(), now = Date.now()) {
  return {
    id: uid(), programmeId: template?.id ?? null,
    name: template?.name ?? 'Custom workout', variant: 'full', date, notes: '', startedAt: now, timer: null,
    exercises: template?.exercises.map(item => loggerExercise(database, item, date, template.id)) ?? [],
  };
}

export function scheduled(database, date) {
  return database.programme.filter(item => item.exercises.length && (
    item.weekday === weekday(date) && !database.exceptions.some(x => x.programmeId === item.id && x.date === date) ||
    database.exceptions.some(x => x.programmeId === item.id && x.to === date)
  ));
}

export function weekStats(database, start, today = dateKey()) {
  const end = shiftDate(start, 6);
  const workouts = recentWorkouts(database, today).filter(workout => workout.date >= start && workout.date <= end);
  const days = DAYS.map((name, index) => {
    const date = shiftDate(start, index);
    const sessions = workouts.filter(workout => workout.date === date);
    return {
      name, date, workouts: sessions, volume: sessions.reduce((sum, workout) => sum + workoutVolume(workout), 0),
      planned: scheduled(database, date),
      recovery: database.exceptions.filter(x => x.date === date && !x.to),
    };
  });
  const planned = days.reduce((sum, day) => sum + day.planned.length, 0);
  return {
    workouts, days, planned, count: workouts.length,
    sets: workouts.reduce((sum, item) => sum + item.exercises.reduce((n,e) => n + e.sets.filter(workingSet).length, 0), 0),
    volume: days.reduce((sum, day) => sum + day.volume, 0),
  };
}

export function trainingStreak(database, today, current) {
  const trainingWeeks = new Map();
  for (const workout of recentWorkouts(database, today)) {
    const start = weekStart(workout.date);
    trainingWeeks.set(start, (trainingWeeks.get(start) ?? 0) + 1);
  }
  const first = weekStart(today);
  let start = current.planned && current.count >= current.planned ? first : shiftDate(first, -7);
  let streak = 0;
  while (true) {
    const planned = DAYS.reduce((n, _, index) => n + scheduled(database, shiftDate(start, index)).length, 0);
    if (!planned) {
      if (!database.exceptions.some(x => !x.to && weekStart(x.date) === start)) break;
    } else if ((trainingWeeks.get(start) ?? 0) >= planned) streak++;
    else break;
    start = shiftDate(start, -7);
  }
  return streak;
}

export function personalRecords(database, today = dateKey()) {
  const records = new Map();
  for (const workout of recentWorkouts(database, today).reverse()) {
    for (const item of workout.exercises) {
      for (const set of item.sets.filter(workingSet)) {
        if (!(set.reps > 0)) continue;
        const key = performanceKey(item);
        const old = records.get(key);
        const load = item.mode === 'weight' ? set.weight ?? 0 : 0;
        if (!old || load > old.weight || load === old.weight && set.reps > old.reps) {
          records.set(key, { key: item.key, name: item.name, mode: item.mode, side: item.side, weight: load, reps: set.reps, date: workout.date });
        }
      }
    }
  }
  return [...records.values()].sort((a, b) => b.date.localeCompare(a.date) || a.name.localeCompare(b.name));
}

export function bodyStats(database, today) {
  const entries = database.weight.filter(item => item.date <= today).sort((a, b) => a.date.localeCompare(b.date));
  const window = entries.filter(item => item.date >= shiftDate(today, -6));
  const byDay = new Map();
  for (const item of window) {
    const previous = byDay.get(item.date) ?? { total: 0, count: 0 };
    byDay.set(item.date, { total: previous.total + item.value, count: previous.count + 1 });
  }
  const daily = [...byDay.values()].map(item => item.total / item.count);
  return { latest: entries.at(-1), average: daily.length ? daily.reduce((a, b) => a + b, 0) / daily.length : null, entries };
}

export function upcomingRugby(database, today = dateKey(), now = new Date()) {
  return database.rugby.filter(item => item.date >= today && (
    item.date !== today || !item.time || new Date(`${item.date}T${item.time}:00`) >= now
  )).sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`));
}

export function readiness(database, today) {
  const entry = database.recovery.find(item => item.date === today);
  if (!entry) return null;
  const factors = [entry.sleep - 1, entry.energy - 1, 5 - entry.soreness];
  if (entry.fatigue) factors.push(5 - entry.fatigue);
  const score = Math.round(25 * factors.reduce((a, b) => a + b) / factors.length);
  return { entry, score, label: score >= 75 ? 'High' : score >= 42 ? 'Moderate' : 'Low' };
}

export function nearMatch(database, today, now = new Date()) {
  return upcomingRugby(database, today, now).find(item => item.type === 'match' && (
    item.time ? new Date(`${item.date}T${item.time}:00`) - now <= 48 * 3600000 : daysBetween(today, item.date) <= 2
  ));
}

export function recommendation(database, today, current, now = new Date()) {
  const completed = new Set(current.workouts.map(item => item.programmeId));
  const pending = current.days.flatMap(day => day.planned.filter(item => !completed.has(item.id))
    .map(item => ({ template: item, date: day.date })));
  const next = pending.find(item => item.date === today) ?? pending[0];
  const template = next?.template ?? database.programme.find(item => item.exercises.length && !completed.has(item.id));
  const match = nearMatch(database, today, now);
  const training = database.rugby.find(item => item.date === today && item.type === 'training');
  const status = readiness(database, today);
  const complete = !pending.length && current.planned > 0 && current.count >= current.planned;
  const justTrained = current.workouts.some(w => w.date === today) && next?.date !== today;
  const resting = current.days.some(d => d.date === today && d.recovery.length && !d.planned.length);
  const played = database.rugby.some(x => x.date === today && x.type === 'match');
  const postMatch = database.settings.season === 'in' && database.rugby.some(x=>x.type==='match' && shiftDate(x.date,1)===today);
  const reduce = postMatch || !!match || played || status?.label === 'Low' || resting ||
    (database.settings.season === 'in' && !!training);
  let guidance = template?.focus || 'Choose a session to begin.';
  if (justTrained) guidance = 'Session saved. Review your work and take time to recover.';
  if (complete) guidance = 'Weekly goal complete. Review your training or take a rest day.';
  if (training && !complete) guidance = 'Rugby training today. Save a full lift for a clear day.';
  if (status?.label === 'Low') guidance = 'Energy or recovery is low. Rest or choose a short, easy session.';
  if (postMatch) guidance = 'You had a match scheduled yesterday. Check in before choosing a light session.';
  if (resting) guidance = 'You marked today for recovery. Your weekly target has been adjusted.';
  if (match) guidance = 'A match is coming up. Move heavy leg work or choose a light session.';
  if (played) guidance = 'Match day. Keep the gym session for another day.';
  return { template, guidance, match, training, complete, justTrained, reduce, resting, played, date: next?.date };
}
