import { connect, parseBackup, localPhoto } from './storage.js';
import * as screens from './screens.js';
import { suggest, sessionFor, fixtureSeries, planSeason, realSets, exerciseStats } from './coach.js';
import { EXERCISES, MODES, copy, uid, dateKey, isDate, shiftDate, weekStart,
  freshDatabase, exerciseKey, previousSets,
  loggerExercise, startSession, completedCount } from './model.js';
import * as ui from './ui.js';
import { chartPoint, drawMetricChart } from './charts.js';

const $ = selector => document.querySelector(selector);
const main = $('#main');
const dialog = $('#dialog');
const routes = new Set(['home', 'train', 'calendar', 'progress', 'body', 'settings', 'workout']);
const pages = { home:screens.homeView, train:ui.trainView, calendar:screens.calendarView,
  progress:screens.progressView, body:screens.bodyView, settings:screens.settingsView, workout:ui.loggerView };
const view = { week:null, calendar:null, range:'30', liftRange:'all', chartMode:'sessions', chartDate:null,
  metricRange:{weight:'30'}, metricPoint:{weight:null,lift:null}, photoType:'Front', photos:[] };
const systemTheme = matchMedia('(prefers-color-scheme: light)');
let today = dateKey();
let storage, database;
let toastTimeout;
let editor = null;
let flow = null;
let exerciseDraft = null;
let dialogBack = null;
let dialogOpener = null;
let confirmAction = null;
let timerSignature = '';
let lastRemaining = null;
let storageError = '';
let page;
function storageFailure(message) {
  storageError = message;
  const alert = $('#storage-error');
  alert.hidden = false;
  alert.textContent = message;
}
function persist(change, { refresh = true, ...options } = {}) {
  if (!storage || (storageError || storage.broken) && !options.restore) {
    notify('Storage unavailable. Please check the warning above.');
    return false;
  }
  const next = copy(database);
  change(next);
  database = next;
  storage.save(next,{...options, failed:err => storageFailure(err.message)});
  if (refresh) render();
  return true;
}

async function restoreFromDisk() {
  if (!storage || storage.busy) return;
  const incoming = await storage.refresh();
  if (incoming) {
    database = incoming;
    if (dialog.open) dismissDialog();
    navigate(page === 'workout' && !database.active ? 'train' : page);
    notify('Updated from another tab.');
  }
}

function routeFromHash() {
  const hash = location.hash.slice(1);
  if (!routes.has(hash)) return 'home';
  return hash === 'workout' && !database.active ? 'train' : hash;
}

function navigate(target, { resume = false } = {}) {
  if (dialog.open) dismissDialog();
  const next = target === 'train' && resume && database.active ? 'workout' : target;
  if (!routes.has(next) || next === 'workout' && !database.active) return;
  const change = page !== next;
  page = next;
  history.replaceState(null, '', page === 'home' ? location.pathname + location.search : `#${page}`);
  render();
  if (change) {
    window.scrollTo({ top: 0, behavior: 'instant' });
    main.focus({ preventScroll: true });
  }
}

function restoreControl(container, attrs) {
  if (!attrs) return;
  const element = Array.from(container.querySelectorAll('button[data-action]')).find(button =>
    button.dataset.action === attrs.action && button.dataset.id === attrs.id && button.dataset.type === attrs.type);
  element?.focus({ preventScroll: true });
}

function render() {
  if (page === 'workout' && !database.active) page = 'train';
  const light = database.settings.theme === 'light' || database.settings.theme === 'system' && systemTheme.matches;
  document.documentElement.dataset.theme = light ? 'light' : 'dark';
  $('meta[name="theme-color"]').content = light ? '#f4f5ef' : '#10110f';
  $('meta[name="apple-mobile-web-app-status-bar-style"]').content = light ? 'default' : 'black-translucent';
  const focused = document.activeElement;
  const focusIn = focused instanceof HTMLButtonElement ? (main.contains(focused) ? main :
    $('#rail').contains(focused) ? $('#rail') : $('#bottom-nav').contains(focused) ? $('#bottom-nav') : null) : null;
  const button = focusIn ? { ...focused.dataset } : null;
  const openHistories = Array.from(main.querySelectorAll('details')).map(item => item.open);
  const active = page === 'workout' ? 'train' : page;
  const navigation = ui.navigation(active, database);
  $('#rail').innerHTML = navigation.rail;
  $('#mobile-header').innerHTML = navigation.mobile;
  $('#bottom-nav').innerHTML = navigation.bottom;
  const changed = main.dataset.page !== page;
  main.dataset.page = page;
  if (page !== 'body') view.photos = [];
  if (page === 'settings') storageInfo();
  main.innerHTML = pages[page](database, today, view);
  if (!changed) main.querySelectorAll('details').forEach((item, index) => { item.open = !!openHistories[index]; });
  if (focusIn) restoreControl(focusIn, button);
  requestAnimationFrame(drawCharts);
  if (page === 'body' && storage) refreshPhotos();
  updateClock();
}

function drawCharts() {
  for (const canvas of document.querySelectorAll('canvas[data-chart]')) drawMetricChart(canvas);
}

function showDialog(content, { back = null } = {}) {
  if (!dialog.open) dialogOpener = document.activeElement;
  dialogBack = back;
  dialog.innerHTML = content;
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
  requestAnimationFrame(drawCharts);
  const focus = dialog.querySelector('.dialog-head button');
  focus?.focus({ preventScroll: true });
}

function dismissDialog() {
  if (dialog.open) dialog.close();
  dialogBack = null;
  confirmAction = null;
  editor = null;
  flow = null;
  exerciseDraft = null;
  if (dialogOpener?.isConnected) dialogOpener.focus({ preventScroll: true });
  dialogOpener = null;
}

function closeDialog() {
  if (dialogBack) {
    const back = dialogBack;
    dialogBack = null;
    back();
  } else dismissDialog();
}

function ask(title, description, label, handler, back = null) {
  confirmAction = handler;
  showDialog(ui.confirmDialog(title, description, label, 'confirm-action'), { back });
}

function notify(message) {
  const element = $('#toast');
  clearTimeout(toastTimeout);
  element.textContent = message;
  toastTimeout = setTimeout(() => { element.textContent = ''; }, 4500);
}

function save(change, message, target = page, options = {}) {
  if (!persist(change, { refresh: false, ...options })) return false;
  dismissDialog();
  navigate(target);
  if (message) storage.flush().then(() => { if (!storage.broken) notify(message); });
  return true;
}

function move(list, index, direction) {
  const target = index + direction;
  if (index < 0 || target < 0 || target >= list.length) return;
  [list[index], list[target]] = [list[target], list[index]];
}
const templateById = id => database.programme.find(item => item.id === id);
const workoutById = id => database.workouts.find(item => item.id === id);
const activeExercise = (id, data = database) => data.active?.exercises.find(item => item.id === id);
const setFrom = (id, exercise) => exercise?.sets.find(item => item.id === id);
const formValues = form => new FormData(form);
const asNumber = (values, name) => values.get(name) === '' ? null : Number(values.get(name));
const visibleMetric = type => database[type].filter(item => item.date <= today &&
  (view.metricRange[type] === 'all' || item.date >= shiftDate(today, 1 - Number(view.metricRange[type]))))
  .sort((a, b) => a.date.localeCompare(b.date));

function startWorkout(id) {
  if (database.active) {
    dismissDialog();
    navigate('workout');
    return;
  }
  const template = id ? templateById(id) : null;
  if (id && !template?.exercises.length) return;
  if (template) return showDialog(screens.startDialog(database,template,today));
  save(next => { next.active = startSession(next, null, today); }, '', 'workout');
}

function openEditor(id) {
  const current = templateById(id);
  editor = { exists: !!current, data: current ? copy(current) :
    { id: uid(), name: '', focus: '', weekday: null, exercises: [] } };
  renderEditor();
}

function renderEditor() {
  showDialog(ui.programmeDialog(editor.data, editor.exists));
}

function syncEditorField(field) {
  if (!editor || !field.matches('[data-editor-field]')) return;
  editor.data[field.name] = field.name === 'weekday' ? field.value === '' ? null : Number(field.value) : field.value;
}

function openExercisePicker(origin, id, index) {
  flow = { origin: origin ?? 'logger', id, index: Number(index) };
  const inEditor = ['programme', 'template-substitute'].includes(flow.origin);
  const back = inEditor ? renderEditor : flow.origin === 'substitute' ? () => showExerciseMenu(flow.id) : null;
  showDialog(ui.chooseExerciseDialog(flow.origin), { back });
}

function showExerciseEditor(item, editing, back) {
  exerciseDraft = { item, editing };
  showDialog(ui.exerciseDialog(item, editing, flow.origin, flow.index), { back });
}

function showExerciseMenu(id) {
  const exercise = activeExercise(id);
  if (!exercise) return;
  const items = database.active.exercises;
  showDialog(ui.exerciseMenuDialog(exercise, items.indexOf(exercise), items.length));
}

function showSetMenu(id, exerciseId) {
  const item = activeExercise(exerciseId);
  const set = setFrom(id, item);
  if (!set) return;
  showDialog(ui.setMenuDialog(item, set, item.sets.indexOf(set)));
}

function startTimer(active, duration, setId = '') {
  active.timer = { endAt: Date.now() + duration * 1000, duration, setId };
}

function updateClock() {
  const active = database.active;
  const elapsed = $('#elapsed');
  if (elapsed) {
    const next = ui.clock(Math.max(0, Math.floor((Date.now() - (active.startedAt ?? Date.now())) / 1000)));
    if (elapsed.textContent !== next) elapsed.textContent = next;
  }
  const timer = active?.timer;
  const host = $('#rest-timer');
  const signature = timer ? `${active.id}/${timer.endAt}` : '';
  const remaining = timer ? Math.max(0, Math.ceil((timer.endAt - Date.now()) / 1000)) : 0;
  if (signature !== timerSignature) {
    host.innerHTML = timer ? ui.restView(timer, remaining) : '';
    timerSignature = signature;
    lastRemaining = remaining;
  }
  if (!timer || remaining === lastRemaining) return;
  $('#rest-count').textContent = ui.clock(remaining);
  $('#rest-progress').value = remaining;
  if (remaining === 0) {
    $('#rest-label').textContent = 'Rest complete';
    host.querySelector('[data-action="skip-rest"]').setAttribute('aria-label', 'Dismiss rest timer');
    notify('Rest complete');
    navigator.vibrate?.(120);
  }
  lastRemaining = remaining;
}

function toggleSet(id, exerciseId) {
  const exercise = activeExercise(exerciseId);
  const set = setFrom(id, exercise);
  if (!set) return;
  const row = main.querySelector(`[data-set="${CSS.escape(id)}"]`);
  const invalid = row?.querySelector('input:invalid');
  if (!set.done && exercise.mode==='weight' && set.weight==null && exercise.key!=='pullups') {
    notify('Enter a load, or 0 for an unloaded set.');
    row?.querySelector('[name="weight"]')?.focus();
    return;
  }
  if (!set.done && invalid) {
    invalid.reportValidity();
    return;
  }
  if (!set.done && !(set.reps > 0)) {
    notify(exercise.mode === 'time' ? 'Enter the time in seconds.' : 'Enter the repetitions you completed.');
    row?.querySelector('[name="reps"]')?.focus();
    return;
  }
  persist(next => {
    const item = activeExercise(exerciseId, next);
    const updated = setFrom(id, item);
    updated.done = !updated.done;
    const partner = activeExercise(item.partner,next);
    const alternate = partner && realSets(partner).length < realSets(item).length && partner.sets.some(s=>!s.done && !s.warmup);
    if (updated.done && !alternate && next.settings.autoRest && item.rest > 0) startTimer(next.active, item.rest, updated.id);
    if (updated.done && alternate && !updated.warmup) {
      next.active.timer = null;
      requestAnimationFrame(() => main.querySelector(`[data-exercise="${CSS.escape(partner.id)}"]`)?.scrollIntoView({block:'center'}));
    }
    if (!updated.done && next.active.timer?.setId === id) next.active.timer = null;
    if (updated.done && !updated.warmup) {
      const sets = [...previousSets(next,item,next.active.date,null),
        ...realSets(item).filter(s=>s.id!==id)];
      const past = exerciseStats(next,next.active.date).find(x=>x.key===JSON.stringify([item.key,item.mode,item.side]));
      const load = item.mode === 'weight' ? updated.weight || 0 : 0;
      const best = Math.max(0,...sets.filter(s=>(s.weight||0)===load).map(s=>s.reps),past?.byLoad.get(load)?.reps||0);
      if (past && (best>0 && updated.reps>best || !best && load>past.best.load && !sets.some(s=>(s.weight||0)>load)))
        notify('New personal best · '+item.name);
    }
  });
}

function dropExercise(id) {
  const item = activeExercise(id);
  if (!item) return;
  const remove = () => save(next => {
    const removed = activeExercise(id, next);
    if (removed.sets.some(set => set.id === next.active.timer?.setId)) next.active.timer = null;
    const partner = activeExercise(removed.partner,next);
    if (partner) partner.partner = '';
    next.active.exercises = next.active.exercises.filter(entry => entry.id !== id);
  }, 'Exercise removed');
  if (item.sets.some(set => set.done)) {
    ask('Remove this exercise?', 'Its completed sets will be removed from this workout.', 'Remove exercise', remove, () => showExerciseMenu(id));
  } else remove();
}

function dropSet(id, exerciseId) {
  const set = setFrom(id, activeExercise(exerciseId));
  if (!set) return;
  if (activeExercise(exerciseId).sets.length === 1) return notify('Keep one set or remove the exercise.');
  const remove = () => save(next => {
    const item = activeExercise(exerciseId, next);
    item.sets = item.sets.filter(set => set.id !== id);
    if (next.active.timer?.setId === id) next.active.timer = null;
  }, 'Set removed');
  if (set.done) ask('Remove this set?', 'This set will be removed from the workout.', 'Remove set', remove, () => showSetMenu(id, exerciseId));
  else remove();
}

function finishWorkout() {
  if (!database.active || !completedCount(database.active)) return;
  if (!database.active.exercises.some(e=>realSets(e).length)) {
    closeDialog();
    return notify('Complete a working set to save a session.');
  }
  const id = database.active.id;
  const saved = save(next => {
    const { timer, ...workout } = next.active;
    workout.exercises = workout.exercises.map(item => ({ ...item, sets: item.sets.filter(set => set.done) }))
      .filter(item => item.sets.length);
    workout.finishedAt = Date.now();
    next.workouts.unshift(workout);
    next.active = null;
    view.week = weekStart(workout.date);
  }, '', 'progress');
  if (saved) storage.flush().then(() => {
    const w = workoutById(id);
    if (!storage.broken && w && !dialog.open && page === 'progress') showDialog(screens.sessionSummary(database,w));
  });
}

function addSet(id) {
  const item = activeExercise(id);
  if (!item) return;
  if (item.sets.length >= 30) {
    notify('An exercise can contain up to 30 sets.');
    return;
  }
  const { date, programmeId } = database.active;
  const previous = previousSets(database, item, date, programmeId);
  const reference = previous[item.sets.filter(s=>!s.warmup).length] ?? item.sets.at(-1) ?? previous.at(-1);
  persist(next => {
    activeExercise(id, next).sets.push({ id: uid(), weight: reference?.weight ?? null, reps: reference?.reps ?? null, done: false, warmup:false, rir:null });
  });
}

function download(content, type, filename) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function downloadCsv() {
  const rows = [['Date', 'Training day', 'Exercise', 'Set', 'Weight kg', 'Reps', 'Completed', 'Seconds', 'Per side', 'Notes', 'Type', 'RIR', 'Exercise notes']];
  for (const workout of database.workouts) {
    for (const exercise of workout.exercises) {
      exercise.sets.forEach((set, index) => rows.push([
        workout.date, workout.name, exercise.name, index + 1, set.weight,
        exercise.mode === 'time' ? '' : set.reps, set.done,
        exercise.mode === 'time' ? set.reps : '', exercise.side, workout.notes, set.warmup?'Warm-up':'Working',set.rir,exercise.note,
      ]));
    }
  }
  const cell = value => {
    const text = String(value ?? '');
    const safe = typeof value === 'string' && /^[\s]*[=+@-]|^[\r\n\t]/.test(text) ? `'${text}` : text;
    return `"${safe.replaceAll('"', '""')}"`;
  };
  download(rows.map(row => row.map(cell).join(',')).join('\r\n'), 'text/csv;charset=utf-8', 'athlete-hq-workouts.csv');
}

function resetData() {
  if (save(next => {
    for (const k of Object.keys(next)) delete next[k];
    Object.assign(next,freshDatabase(today));
  },'App data reset','home',{reset:true,pictures:{rows:[]}})) view.photos = [];
}

const actions = {
  'navigate': ({ id }) => navigate(id, { resume: true }),
  'quick-start': () => database.active ? navigate('workout') : showDialog(ui.quickStartDialog(database, today)),
  'start-workout': ({ id }) => startWorkout(id),
  'leave-workout': () => navigate('train'),
  'close-dialog': closeDialog,
  'confirm-action': () => confirmAction?.(),
  'day': ({id}) => showDialog(screens.dayView(database,id,today)),
  'chart-day': ({ id }) => { view.chartDate = id; render(); },
  'chart-mode': ({ id }) => { view.chartMode = id; render(); },
  'move-week': ({ id }) => {
    view.week = shiftDate(view.week ?? weekStart(today), Number(id));
    view.chartDate = null;
    render();
  },
  'workout-detail': ({ id }) => {
    const workout = workoutById(id);
    if (workout) showDialog(ui.historyDialog(workout));
  },
  'delete-history': ({ id }) => ask('Delete workout?', 'This workout and its sets will be removed from your history.',
    'Delete workout', () => save(next => { next.workouts = next.workouts.filter(item => item.id !== id); }, 'Workout deleted'),
    () => showDialog(ui.historyDialog(workoutById(id)))),
  'programme-form': ({ id }) => openEditor(id),
  'edit-template-exercise': ({ id }) => {
    flow = { origin: 'programme', index: Number(id) };
    const item = editor.data.exercises[flow.index];
    if (item) showExerciseEditor(copy(item), true, renderEditor);
  },
  'move-template-exercise': ({ id, direction }) => {
    move(editor.data.exercises, Number(id), Number(direction));
    renderEditor();
  },
  'remove-template-exercise': ({ id }) => {
    editor.data.exercises.splice(Number(id), 1);
    renderEditor();
  },
  'delete-programme': ({ id }) => ask('Delete workout from programme?', 'Saved workout history will still be available.',
    'Delete workout', () => save(next => { next.programme = next.programme.filter(item => item.id !== id); next.exceptions=next.exceptions.filter(x=>x.programmeId!==id); }, 'Workout removed'), renderEditor),
  'choose-exercise': ({ origin, id, index }) => openExercisePicker(origin, id, index),
  'workout-options': () => showDialog(ui.workoutOptionsDialog(database.active, today)),
  'discard-workout': () => ask('Discard workout?', 'The sets and notes in this session will be removed.',
    'Discard workout', () => save(next => { next.active = null; }, 'Workout discarded', 'train'),
    () => showDialog(ui.workoutOptionsDialog(database.active, today))),
  'finish-workout': () => {
    const invalid = main.querySelector('.set-row.done input:invalid');
    if (invalid) invalid.reportValidity();
    else showDialog(ui.workoutFinishDialog(database.active));
  },
  'save-workout': finishWorkout,
  'exercise-menu': ({ id }) => showExerciseMenu(id),
  'set-menu': ({ id }, button) => showSetMenu(id, button.closest('[data-exercise]')?.dataset.exercise),
  'toggle-set': ({ id }, button) => toggleSet(id, button.closest('[data-exercise]')?.dataset.exercise),
  'add-set': ({ id }) => addSet(id),
  'exercise-rest': ({ id }) => {
    const item = activeExercise(id);
    if (item) showDialog(ui.exerciseRestDialog(item), { back: () => showExerciseMenu(id) });
  },
  'manual-rest': ({ id }) => {
    const item = activeExercise(id);
    if (item?.rest) save(next => { startTimer(next.active, item.rest); });
  },
  'move-exercise': ({ id, direction }) => save(next => {
    const items = next.active.exercises;
    move(items, items.findIndex(item => item.id === id), Number(direction));
  }),
  'remove-exercise': ({ id }) => dropExercise(id),
  'move-set': ({ id, exercise, direction }) => save(next => {
    const sets = activeExercise(exercise, next).sets;
    move(sets, sets.findIndex(item => item.id === id), Number(direction));
  }),
  'remove-set': ({ id, exercise }) => dropSet(id, exercise),
  'skip-rest': () => persist(next => { if (next.active) next.active.timer = null; }, { refresh: false }) && updateClock(),
  'extend-rest': () => persist(next => {
    const timer = next.active?.timer;
    if (!timer) return;
    timer.endAt = Math.max(Date.now(), timer.endAt) + 15000;
    timer.duration = Math.max(timer.duration, Math.ceil((timer.endAt - Date.now()) / 1000));
  }, { refresh: false }) && updateClock(),
  'holiday-form': () => showDialog(ui.holidayDialog(database.settings.holiday)),
  'recovery-form': () => showDialog(ui.recoveryDialog(database, today)),
  'rugby-schedule': () => showDialog(ui.rugbyScheduleDialog(database)),
  'rugby-form': ({ id,date }) => showDialog(ui.rugbyDialog(database.rugby.find(item => item.id === id), date || today)),
  'delete-rugby': ({ id }) => ask('Delete rugby event?', 'The event will be removed from your schedule.',
    'Delete event', () => save(next => { next.rugby = next.rugby.filter(item => item.id !== id); }, 'Event deleted'),
    () => showDialog(ui.rugbyDialog(database.rugby.find(item => item.id === id), today))),
  'metric-form': ({ id, entry }) => showDialog(ui.metricDialog(id, database[id].find(item => item.id === entry), today)),
  'delete-metric': ({ id, type }) => ask('Delete measurement?', 'The measurement will be removed from your history.',
    'Delete measurement', () => save(next => { next[type] = next[type].filter(item => item.id !== id); }, 'Measurement deleted'),
    () => showDialog(ui.metricDialog(type, database[type].find(item => item.id === id), today))),
  'metric-range': ({ id, type }) => { view.metricRange[type] = id; view.metricPoint[type] = null; render(); },
  'metric-step': ({ id, type }) => {
    const entries = visibleMetric(type);
    const index = entries.findIndex(entry => entry.id === view.metricPoint[type]);
    const entry = entries[(index === -1 ? entries.length - 1 : index) + Number(id)];
    if (entry) { view.metricPoint[type] = entry.id; render(); }
  },
  'export-backup': () => showDialog(screens.supplemental('export',database,today,view)),
  'export-csv': downloadCsv,
  'import-backup': () => showDialog(ui.importDialog()),
  'reset-data': () => ask('Reset Athlete HQ?', 'This permanently removes all local workouts, photos, bodyweight logs, meals, rugby events, check-ins and settings. Export a backup first.',
    'Reset all app data', resetData),
};

function validateInput(input, message) {
  input.setCustomValidity(message);
  input.reportValidity();
}

async function submit(kind, form) {
  const values = formValues(form);
  const name = values.get('name')?.trim() ?? '';
  const date = values.get('date');
  const id = form.dataset.id;
  const type = form.dataset.type;
  if (form.elements.namedItem('name')?.required && !name) {
    validateInput(form.elements.namedItem('name'), 'Enter a name.');
    return;
  }
  switch (kind) {
    case 'preferences':
      save(next => {
        next.settings = { ...next.settings, name, theme: values.get('theme'),
          defaultRest: Number(values.get('defaultRest')), autoRest: values.has('autoRest'),
          season:values.get('season'), nutrition:values.has('nutrition'), reminders:values.has('reminders') };
      }, 'Preferences saved');
      break;
    case 'programme':
      editor.data.name = name;
      save(next => {
        const index = next.programme.findIndex(item => item.id === editor.data.id);
        if (index >= 0) {
          if (next.programme[index].weekday!==editor.data.weekday)
            next.exceptions=next.exceptions.filter(x=>x.programmeId!==editor.data.id);
          next.programme[index] = editor.data;
        }
        else next.programme.push(editor.data);
      }, 'Programme saved');
      break;
    case 'choose-exercise': {
      const key = values.get('exercise');
      const preset = EXERCISES.find(item => item.key === key);
      const item = preset ? { ...preset, id: uid() } :
        { id: uid(), key: '', name: '', sets: 3, reps: 8, max: null, rest: database.settings.defaultRest, mode: 'weight', side: '' };
      if (flow.origin === 'template-substitute') {
        item.id = editor.data.exercises[flow.index].id;
      }
      showExerciseEditor(item, false, () => {
        const back = ['programme', 'template-substitute'].includes(flow.origin) ? renderEditor
          : flow.origin === 'substitute' ? () => showExerciseMenu(flow.id) : null;
        showDialog(ui.chooseExerciseDialog(flow.origin), { back });
      });
      break;
    }
    case 'exercise': {
      const { item: existing, editing } = exerciseDraft;
      const reps = asNumber(values, 'reps');
      const max = asNumber(values, 'max');
      const mode = values.get('mode');
      if (mode === 'time' && reps === null) {
        validateInput(form.elements.reps, 'Enter a time in seconds.');
        return;
      }
      if (max !== null && (reps === null || max <= reps)) {
        validateInput(form.elements.max, 'Enter a maximum greater than the target.');
        return;
      }
      const item = {
        id: existing.id, key: name === existing.name && existing.key ? existing.key : exerciseKey(name), name,
        sets: Number(values.get('sets')), rest: Number(values.get('rest')), reps, max,
        mode: Object.hasOwn(MODES, mode) ? mode : 'weight', side: values.get('side'),
      };
      if (flow.origin === 'programme' || flow.origin === 'template-substitute') {
        if (editing || flow.origin === 'template-substitute') editor.data.exercises[flow.index] = item;
        else editor.data.exercises.push(item);
        renderEditor();
        return;
      }
      const add = () => save(next => {
        const active = next.active;
        const entry = loggerExercise(next, item, active.date, active.programmeId);
        if (flow.origin !== 'substitute') {
          active.exercises.push(entry);
          return;
        }
        const index = active.exercises.findIndex(exercise => exercise.id === flow.id);
        if (index === -1) return;
        if (active.exercises[index].sets.some(set => set.id === active.timer?.setId)) active.timer = null;
        const oldPartner = activeExercise(active.exercises[index].partner,next);
        if (oldPartner) oldPartner.partner = '';
        active.exercises[index] = entry;
      }, flow.origin === 'substitute' ? 'Exercise substituted' : 'Exercise added');
      if (flow.origin === 'substitute' && activeExercise(flow.id)?.sets.some(set => set.done)) {
        const back = dialogBack;
        ask('Substitute exercise?', 'Completed sets for the original exercise will be removed.',
          'Substitute exercise', add, () => showExerciseEditor(item, editing, back));
      } else add();
      break;
    }
    case 'workout-options':
      if (!isDate(date) || date > today) return;
      save(next => { next.active.name = name; next.active.date = date; }, 'Workout updated');
      break;
    case 'exercise-rest':
      save(next => { activeExercise(id, next).rest = Number(values.get('rest')); }, 'Rest duration saved');
      break;
    case 'holiday': {
      const holiday = values.get('holiday');
      if (isDate(holiday)) save(next => { next.settings.holiday = holiday; }, 'Holiday date saved');
      break;
    }
    case 'rugby': {
      if (!isDate(date)) return;
      const minutes = asNumber(values,'minutes'), intensity = asNumber(values,'intensity');
      if (!!minutes !== !!intensity || minutes && date > today)
        return validateInput(form.elements.minutes,'Record both duration and effort for a past or current date only.');
      const entry = {id:id||uid(), name, type:values.get('type'),time:values.get('time'),date,
        minutes,intensity,series:database.rugby.find(x=>x.id===id)?.series || ''};
      const events = fixtureSeries(entry, Number(values.get('repeat')||1));
      const remaining = database.rugby.filter(x=>x.id!==id);
      if (events.some(x=>remaining.some(y=>y.name===name && y.date===x.date && y.time===x.time)))
        return validateInput(form.elements.date,'An event already exists at that time.');
      view.calendar = weekStart(date);
      save(next=>{ next.rugby = remaining.concat(events); }, 'Schedule saved');
      break;
    }
    case 'recovery':
      save(next => {
        next.recovery = next.recovery.filter(item => item.date !== today);
        next.recovery.push({ date: today, sleep: Number(values.get('sleep')), energy: Number(values.get('energy')),
          soreness: Number(values.get('soreness')), hours:asNumber(values,'hours'), fatigue:Number(values.get('fatigue')) });
      }, 'Recovery check-in saved');
      break;
    case 'metric':
      if (!isDate(date) || date > today && date > (database[type].find(item => item.id === id)?.date ?? today)) return;
      save(next => {
        const entry = { id: id || uid(), date, value: Number(values.get('value')) };
        const target = next[type].findIndex(item => item.id === entry.id);
        if (target === -1) next[type].push(entry);
        else next[type][target] = entry;
        view.metricPoint[type] = entry.id;
      }, 'Measurement saved');
      break;
    default:
      return extraSubmit(kind,form,values,id,date,name);
  }
}

function updateLoggerField(field) {
  if (!database.active || !field.validity.valid) return;
  const id = field.closest('[data-exercise]').dataset.exercise;
  const row = field.closest('[data-set]');
  const setId = row.dataset.set;
  const value = field.value === '' ? null : field.valueAsNumber;
  const existing = setFrom(setId, activeExercise(id));
  if (!existing || existing[field.name] === value) return;
  const cleared = existing.done && (field.name === 'reps' && !(value > 0) ||
    field.name==='weight' && value==null && activeExercise(id).key!=='pullups');
  const saved = persist(next => {
    const set = setFrom(setId, activeExercise(id, next));
    set[field.name] = value;
    if (cleared) {
      set.done = false;
      if (next.active.timer?.setId === setId) next.active.timer = null;
    }
  }, { refresh: false });
  if (saved && cleared) {
    const button = row.querySelector('.set-check');
    button.setAttribute('aria-pressed', 'false');
    button.setAttribute('aria-label', button.getAttribute('aria-label').replace(/^Undo /, 'Complete '));
    row.classList.remove('done');
    const count = completedCount(database.active);
    const total = database.active.exercises.reduce((sum, item) => sum + item.sets.length, 0);
    $('.workout-status strong').textContent = `${count} of ${total} sets`;
    $('.workout-status progress').value = count;
    updateClock();
  }
}

document.addEventListener('click', event => {
  const button = event.target.closest('button[data-action]');
  if (button && !button.disabled) {
    actions[button.dataset.action]?.(button.dataset, button);
    return;
  }
  const canvas = event.target.closest('canvas[data-chart]');
  if (canvas) {
    const { type } = JSON.parse(canvas.dataset.chart);
    view.metricPoint[type] = chartPoint(canvas, event.clientX);
    if (type==='lift') openLift();
    else render();
  }
});

document.addEventListener('input', event => {
  const field = event.target;
  if (typeof field.setCustomValidity === 'function') field.setCustomValidity('');
  syncEditorField(field);
  if (field.matches('[data-log-field]')) updateLoggerField(field);
  if (field.matches('[data-log-notes]') && database.active && field.value !== database.active.notes) {
    persist(next => { next.active.notes = field.value; }, { refresh: false });
  }
});
document.addEventListener('change', event => {
  const field = event.target;
  syncEditorField(field);
  if (field.matches('[data-photo]')) {
    view[field.dataset.photo] = field.value;
    render();
  }
  if (field.matches('[data-exercise-mode]')) {
    const units = field.value === 'time' ? 'seconds' : 'reps';
    dialog.querySelector('[data-rep-unit]').textContent = `Target ${units}`;
    dialog.querySelector('[data-rep-unit="max"]').textContent = `Max ${units} (optional)`;
    field.form.elements.reps.placeholder = field.value === 'time' ? '' : 'Max clean reps';
    field.form.elements.reps.setCustomValidity('');
  }
});

document.addEventListener('submit', event => {
  const form = event.target;
  if (!form.matches('[data-form]')) return;
  event.preventDefault();
  void submit(form.dataset.form, form).catch(() => {
    const node = form.querySelector('input:not([type=hidden]),select');
    if (node) validateInput(node,'Could not save this entry. Please check your input.');
    else notify('Could not save these changes.');
  });
});
dialog.addEventListener('cancel', event => { event.preventDefault(); closeDialog(); });
window.addEventListener('resize', drawCharts, { passive: true });
window.addEventListener('hashchange', () => { if (location.hash !== '#main') navigate(routeFromHash()); });
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && database) { updateClock(); void restoreFromDisk(); }
});
systemTheme.addEventListener('change',()=> {if(database?.settings.theme==='system') render();});
setInterval(()=>{if(database) updateClock();},250);
setInterval(() => {
  const date = dateKey();
  if (!database || date === today || dialog.open || document.activeElement?.matches('input, select, textarea')) return;
  today = date;
  view.foodDay = null;
  render();
}, 30000);

let pictureRequest = 0;
async function refreshPhotos() {
  const request = ++pictureRequest;
  await storage.flush();
  const pictures = await storage.fetchPhotos();
  if (page !== 'body' || request !== pictureRequest) return;
  const ordered = pictures.sort((a,b)=>a.date.localeCompare(b.date));
  if (view.photos.length===ordered.length && ordered.every((p,i)=>{
    const old = view.photos[i];
    return old.id===p.id && old.url===p.url && old.date===p.date && old.type===p.type;
  })) return;
  view.photos = ordered;
  render();
}
async function storageInfo() {
  let label = 'Unavailable';
  try {
    const {usage,quota} = await navigator.storage.estimate();
    label = `${(usage/1048576).toFixed(1)} MB of ${Math.round(quota/1048576)} MB`;
  } catch { /* Optional browser capability */ }
  view.usage = label;
  if ($('#usage')) $('#usage').textContent = label;
}
function openLift() { showDialog(screens.liftView(database,today,view)); }
function planChange(id,date,to,undo=false) {
  const other = database.exceptions.filter(x=>x.programmeId!==id || x.date!==date);
  save(next=>{ next.exceptions = other; if (!undo && date!==to) next.exceptions.push({programmeId:id,date,to}); },
    undo?'Schedule restored':to?'Session moved':'Recovery day saved');
}
function pairing(next,id,partner) {
  const items = next.active.exercises;
  for (const e of items) {
    if (e.partner===id || partner && e.partner===partner) e.partner='';
  }
  activeExercise(id,next).partner = partner;
  if (partner) activeExercise(partner,next).partner = id;
}
function applyTip(id) {
  const w = database.active;
  const tip = suggest(database,activeExercise(id),w.programmeId,today,w.variant);
  if (!tip.series && tip.weight==null) return;
  persist(next=> {
    activeExercise(id,next).sets.filter(s=>!s.warmup).forEach((s,i)=>{
      if (s.done) return;
      if (tip.weight!=null) s.weight=tip.weight;
      s.reps = tip.series?.[i] ?? tip.reps ?? s.reps;
    });
  });
}
function photoBackup() {
  if (!storage) return;
  storage.flush().then(()=>storage.fetchPhotos()).then(photos=>{
    if (!photos.length) return notify('No progress photos yet.');
    download(JSON.stringify({format:'athlete-photos',photos}),'application/json',`athlete-photos-${today}.json`);
  });
}
const itemDialog = ['season','goals','photo','meal','exercise-note','pair','effort'];
Object.assign(actions,Object.fromEntries(itemDialog.map(k=>[k,({id,setid})=>{
  if (k==='effort' && !activeExercise(id).sets.length) return notify('Add a set first.');
  if (k==='pair' && activeExercise(id).partner) return save(next=>pairing(next,id,''),'Superset removed');
  showDialog(screens.supplemental(k,database,today,view,id,setid));
}])),{
  'targets':({id})=>{
    if (database.active) return navigate('workout');
    const t = templateById(id);
    if (t) showDialog(screens.startDialog(database,t,today,true));
  },
  'begin':({id,mode})=>{
    if (database.active) return navigate('workout');
    const template = templateById(id);
    if (!template?.exercises.length) return;
    save(next=>{next.active=sessionFor(next,template,mode,today);},'','workout');
  },
  'apply-tip':({id})=>applyTip(id),
  'plates':({id,value})=>{
    const item = id && activeExercise(id);
    const total = value ?? (item && item.sets.find(s=>!s.warmup && !s.done)?.weight) ?? database.settings.bar;
    showDialog(screens.plateDialog(database,total,id));
  },
  'load-plates':({id,value})=>save(next=>{
    activeExercise(id,next).sets.forEach(s=>{ if (!s.done && !s.warmup) s.weight=Number(value); });
  },'Working weight applied'),
  'warmup':({id})=>{
    if (activeExercise(id).sets.length>=30) return notify('Set limit reached.');
    persist(next=>activeExercise(id,next).sets.unshift({id:uid(),warmup:true,weight:null,reps:null,rir:null,done:false}));
  },
  'classify':({id,setid})=>save(next=>{
    const set = setFrom(setid,activeExercise(id,next));
    set.warmup=!set.warmup;
  },'Set updated'),
  'edit-history':({id})=>showDialog(screens.editHistory(workoutById(id),today)),
  'report':({id})=>showDialog(screens.reportView(database,id,today)),
  'calendar-week':({id})=>{ view.calendar=Number(id)?shiftDate(view.calendar||weekStart(today),Number(id)):null;render(); },
  'rest-day':({id,date})=>ask('Confirm recovery day?','This session will be removed from this week’s goal. Your usual plan stays intact.',
    'Rest this day',()=>planChange(id,date,null)),
  'undo-day':({id,date})=>planChange(id,date,date,true),
  'delete-series':({id})=>{
    const event=database.rugby.find(x=>x.id===id);
    ask('Remove remaining events?','Past events and logged effort stay in your calendar.','Remove repeats',()=>save(next=>{
      next.rugby=next.rugby.filter(x=>x.series!==event.series || x.minutes || x.date<event.date || x.date<today);
    },'Schedule updated'));
  },
  'range':({id})=>{view.range=id;render();},
  'lift':({id})=>{view.lift=id;view.measure=null;view.liftRange=view.range;view.metricPoint.lift=null;openLift();},
  'measure':({id})=>{view.measure=id;openLift();},
  'lift-range':({id})=>{view.liftRange=id;openLift();},
  'point':({id})=>{view.metricPoint.lift=id;openLift();},
  'food-day':({id})=>{view.foodDay=id;render();},
  'quick-meal':({id})=>save(next=>next.meals.push({...next.foods.find(x=>x.id===id),id:uid(),date:view.foodDay||today}),'Meal added'),
  'delete-meal':({id})=>ask('Remove meal?','This entry will be removed from your day.','Remove',
    ()=>save(next=>{next.meals=next.meals.filter(x=>x.id!==id);},'Meal removed')),
  'delete-food':({id})=>ask('Remove favourite?','Logged meals will stay in your history.','Remove',
    ()=>save(next=>{next.foods=next.foods.filter(x=>x.id!==id);},'Favourite removed')),
  'photo-type':({id})=>{view.photoType=id;view.leftPic=view.rightPic=null;render();},
  'delete-photo':({id})=>ask('Delete photo?','This removes the photo from this device.','Delete',
    ()=>save(()=>{},'Photo removed','body',{pictures:{merge:true,rows:[],remove:id}})),
  'export-photos':photoBackup,
  'weight-csv':()=>download(['Date,Weight kg',...database.weight.slice().sort((a,b)=>a.date.localeCompare(b.date))
    .map(x=>`${x.date},${x.value}`)].join('\r\n'),'text/csv;charset=utf-8','athlete-hq-bodyweight.csv'),
});

async function previewImport(form,file) {
  let archive;
  try {
    archive=parseBackup(await file.text(),database,today);
  } catch(err) {
    return validateInput(form.elements.file,err instanceof SyntaxError?'Choose a valid JSON backup.':err.message);
  }
  if (!dialog.open || !form.isConnected) return;
  const {data,pictures,photosOnly,overlap} = archive;
  if (photosOnly && (storageError || storage?.broken)) {
    return validateInput(form.elements.file,'Restore a training backup before importing photos.');
  }
  const counts = photosOnly ? 'Add these photos to this device. Matching IDs are updated. Workouts stay untouched.'
    : `Replace your ${database.workouts.length} workouts with ${data.workouts.length} workouts, ${data.weight.length} weigh-ins, ${data.rugby.length} rugby events and ${data.meals.length} meals. ${overlap} workouts have matching IDs. ${database.active?'This replaces your unfinished workout. ':''}`;
  const photoInfo = pictures ? ` ${pictures.length} photos ${photosOnly?'to import.':'will replace this device’s photo library.'}` : ' Your existing photos stay in place.';
  ask('Review backup',counts+photoInfo,photosOnly?'Add photos':'Replace data',async()=>{
    if (!storage) return notify('Storage unavailable. Reopen with site storage enabled.');
    const options = {restore:true,pictures:pictures?{rows:pictures,merge:photosOnly}:null};
    const saved = persist(next=>{
      if (!data) return;
      for (const k of Object.keys(next)) delete next[k];
      Object.assign(next,data);
    },{refresh:false,...options});
    dismissDialog();
    await storage.flush();
    if (saved && !storage.broken) {
      storageError=''; $('#storage-error').hidden=true;
      view.photos=[];view.week=view.calendar=null;
      navigate(photosOnly?'body':'home');
      notify('Backup restored');
    }
  },()=>showDialog(ui.importDialog()));
}
async function extraSubmit(kind,form,values,id,date,name) {
  const num = k=>asNumber(values,k);
  switch(kind) {
    case 'season': {
      const training=[num('first'),num('second')].filter(n=>n!=null);
      if (training.length===2 && training[0]===training[1]) return validateInput(form.elements.second,'Choose another day or None.');
      if (!training.length && num('match')==null) return validateInput(form.elements.first,'Choose at least one event.');
      view.calendar=null;
      return save(next=>planSeason(next,today,training,num('match'),num('weeks'),values.has('moveGym')),'Rugby schedule updated');
    }
    case 'equipment': {
      const plates = values.get('plates').trim().split(/[,\s]+/).map(Number);
      if (plates.length>30 || plates.some(x=>!(x>=.01 && x<=100) || Math.abs(x*100-Math.round(x*100))>1e-6))
        return validateInput(form.elements.plates,'Use up to 30 pairs with weights between 0.01 and 100 kg.');
      return save(next=>Object.assign(next.settings,{plates,bar:num('bar'),step:num('step'),
        equipment:values.getAll('tool').map(index=>EQUIPMENT[index])}),'Equipment saved');
    }
    case 'plates': return showDialog(screens.plateDialog(database,num('total'),id));
    case 'goals': {
      const min=num('minimum')??num('maximum'),max=num('maximum')??num('minimum');
      if (min>max) return validateInput(form.elements.maximum,'Enter a value at least as high as the low target.');
      return save(next=>Object.assign(next.settings,{minimum:min,maximum:max,protein:num('protein'),
        calories:num('calories'),since:values.get('since')}),'Targets saved');
    }
    case 'pair': return save(next=>pairing(next,id,values.get('partner')),'Superset saved');
    case 'exercise-note': return save(next=>{activeExercise(id,next).note=values.get('note');},'Note saved');
    case 'effort': return save(next=>{setFrom(form.dataset.setid,activeExercise(id,next)).rir=num('rir');},'Effort saved');
    case 'move': {
      const to = values.get('to');
      if (!isDate(to) || weekStart(form.dataset.date)!==weekStart(to)) return validateInput(form.elements.to,'Choose a date in the same week.');
      return planChange(id,form.dataset.date,to);
    }
    case 'history': {
      const w = copy(workoutById(id));
      w.date = date;
      w.name = name;
      w.notes = values.get('notes');
      if (num('duration')!=null) {
        w.finishedAt??=Date.now();
        w.startedAt=w.finishedAt-num('duration')*60000;
      } else w.startedAt=null;
      w.exercises.forEach((e,i)=>{
        e.note=values.get('n'+i);
        e.sets=e.sets.filter((s,j)=>{
          const index=i+'-'+j;
          if (values.has('x'+index)) return false;
          if (e.mode==='weight') s.weight=num('w'+index);
          s.reps=num('r'+index);s.rir=num('i'+index);
          return s.reps>0;
        });
      });
      w.exercises=w.exercises.filter(x=>x.sets.length);
      if (!w.exercises.some(x=>realSets(x).length)) return validateInput(form.elements.namedItem('name'),'Keep at least one working set.');
      const apply=()=>save(next=>{next.workouts[next.workouts.findIndex(x=>x.id===id)]=w;},'History updated');
      if (completedCount(w)<completedCount(workoutById(id)))
        return ask('Remove sets?','Dropped sets and sets with zero reps will be removed.','Save changes',apply);
      return apply();
    }
    case 'meal': {
      const calories=num('calories')||0,protein=num('protein')||0;
      if (!calories && !protein) return validateInput(form.elements.protein,'Enter calories, protein or both.');
      const meal={name,calories,protein,id:uid()};
      return save(next=>{
        next.meals.push({...meal,date:id});
        if (values.has('favourite')) next.foods.push({...meal,id:uid()});
      },'Meal logged');
    }
    case 'photo': {
      const button = form.querySelector('button[type=submit]');
      button.disabled=true;
      try {
        const url = await localPhoto(values.get('photo'));
        if (!form.isConnected || !dialog.open) return;
        view.photoType=values.get('angle');
        view.leftPic=view.rightPic=null;
        return save(()=>{},'Saved on device','body',{pictures:{merge:true,rows:[{id:uid(),date,type:view.photoType,url}]}});
      } catch {
        button.disabled=false;
        return validateInput(form.elements.photo,'Unable to read this photo. Try a JPEG or PNG.');
      }
    }
    case 'import': return previewImport(form,values.get('file'));
    case 'export': {
      if (values.has('photos') && !storage) return;
      await storage?.flush();
      const photos = values.has('photos')?await storage.fetchPhotos():undefined;
      const archive = {...database,photos};
      delete archive.backupDate;
      download(JSON.stringify(archive,null,2),'application/json',`athlete-hq-${today}.json`);
      dismissDialog();
      if (!storageError) persist(next=>{next.backupDate=today;});
      return;
    }
  }
}

async function boot() {
  try {
    storage = await connect(today);
    database = storage.db;
    if (storage.error) storageFailure(storage.error);
    if (storage.channel) storage.channel.onmessage=restoreFromDisk;
  } catch {
    database=freshDatabase(today);
    storageFailure('Browser storage is unavailable. Reopen with site storage enabled to record sessions.');
  }
  page=routeFromHash();
  render();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(()=>notify('Offline setup needs another online visit.'));
  }
}
void boot();
