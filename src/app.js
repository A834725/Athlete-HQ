import { STORAGE_KEY, LEGACY_KEY, EXERCISES, MODES, copy, uid, dateKey, isDate, shiftDate, weekStart,
  freshDatabase, normalizeDatabase, exerciseKey, weekStats, recommendation, readiness, previousSets,
  loggerExercise, startSession, completedCount } from './model.js';
import * as ui from './ui.js';
import { chartPoint, drawMetricChart } from './charts.js';

const $ = selector => document.querySelector(selector);
const main = $('#main');
const dialog = $('#dialog');
const routes = new Set(['home', 'train', 'progress', 'body', 'settings', 'workout']);
const pages = { home: ui.homeView, train: ui.trainView, progress: ui.progressView, body: ui.bodyView,
  settings: ui.settingsView, workout: ui.loggerView };
const view = { week: null, chartMode: 'sessions', chartDate: null,
  metricRange: { weight: '30', waist: '30' }, metricPoint: { weight: null, waist: null } };
let today = dateKey();
let stored = null;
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
let database = loadDatabase();
let page = routeFromHash();

function loadDatabase() {
  try {
    stored = localStorage.getItem(STORAGE_KEY);
    const raw = stored ?? localStorage.getItem(LEGACY_KEY);
    return raw === null ? freshDatabase(today) : normalizeDatabase(JSON.parse(raw), today);
  } catch {
    storageError = 'Could not read stored data. Import a valid backup to restore it.';
    return freshDatabase(today);
  }
}

function persist(change, { refresh = true } = {}) {
  const next = copy(database);
  change(next);
  try {
    if (localStorage.getItem(STORAGE_KEY) !== stored) {
      database = loadDatabase();
      dismissDialog();
      if (page === 'workout' && !database.active) navigate('train');
      else render();
      notify('Athlete HQ changed in another tab. Please retry your edit.');
      return false;
    }
    const snapshot = JSON.stringify(next);
    localStorage.setItem(STORAGE_KEY, snapshot);
    stored = snapshot;
  } catch {
    notify('Could not save your changes. Check whether browser storage is available.');
    return false;
  }
  database = next;
  if (refresh) render();
  return true;
}

function routeFromHash() {
  const hash = location.hash.slice(1);
  if (!routes.has(hash)) return 'home';
  return hash === 'workout' && !database.active ? 'train' : hash;
}

function navigate(target, { resume = false } = {}) {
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
  document.documentElement.dataset.theme = database.settings.theme;
  const light = database.settings.theme === 'light';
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
  main.dataset.page = page;
  main.innerHTML = pages[page](database, today, view);
  main.querySelectorAll('details').forEach((item, index) => { item.open = !!openHistories[index]; });
  if (focusIn) restoreControl(focusIn, button);
  requestAnimationFrame(drawCharts);
  updateClock();
}

function drawCharts() {
  for (const canvas of main.querySelectorAll('canvas[data-chart]')) drawMetricChart(canvas);
}

function showDialog(content, { back = null } = {}) {
  if (!dialog.open) dialogOpener = document.activeElement;
  dialogBack = back;
  dialog.innerHTML = content;
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
  const focus = dialog.querySelector('input:not([type="hidden"]), select, .dialog-head button');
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

function save(change, message, target = page) {
  if (!persist(change, { refresh: false })) return false;
  dismissDialog();
  navigate(target);
  if (message) notify(message);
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
  save(next => { next.active = startSession(next, template, today); }, '', 'workout');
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
    if (updated.done && next.settings.autoRest && item.rest > 0) startTimer(next.active, item.rest, updated.id);
    if (!updated.done && next.active.timer?.setId === id) next.active.timer = null;
  });
}

function dropExercise(id) {
  const item = activeExercise(id);
  if (!item) return;
  const remove = () => save(next => {
    const removed = activeExercise(id, next);
    if (removed.sets.some(set => set.id === next.active.timer?.setId)) next.active.timer = null;
    next.active.exercises = next.active.exercises.filter(entry => entry.id !== id);
  }, 'Exercise removed');
  if (item.sets.some(set => set.done)) {
    ask('Remove this exercise?', 'Its completed sets will be removed from this workout.', 'Remove exercise', remove, () => showExerciseMenu(id));
  } else remove();
}

function dropSet(id, exerciseId) {
  const set = setFrom(id, activeExercise(exerciseId));
  if (!set) return;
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
  save(next => {
    const { timer, ...workout } = next.active;
    workout.exercises = workout.exercises.map(item => ({ ...item, sets: item.sets.filter(set => set.done) }))
      .filter(item => item.sets.length);
    workout.finishedAt = Date.now();
    next.workouts.unshift(workout);
    next.active = null;
    view.week = weekStart(workout.date);
  }, 'Workout saved', 'progress');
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
  const reference = previous[item.sets.length] ?? item.sets.at(-1) ?? previous.at(-1);
  persist(next => {
    activeExercise(id, next).sets.push({ id: uid(), weight: reference?.weight ?? null, reps: reference?.reps ?? null, done: false });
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
  const rows = [['Date', 'Training day', 'Exercise', 'Set', 'Weight kg', 'Reps', 'Completed', 'Seconds', 'Per side', 'Notes']];
  for (const workout of database.workouts) {
    for (const exercise of workout.exercises) {
      exercise.sets.forEach((set, index) => rows.push([
        workout.date, workout.name, exercise.name, index + 1, set.weight,
        exercise.mode === 'time' ? '' : set.reps, set.done,
        exercise.mode === 'time' ? set.reps : '', exercise.side, workout.notes,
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
  if (!save(next => Object.assign(next, freshDatabase(today)), 'App data reset', 'home')) return;
  try {
    localStorage.removeItem(LEGACY_KEY);
  } catch {
    notify('The current app was reset. The browser could not clear the original version’s storage.');
  }
}

const actions = {
  'navigate': ({ id }) => navigate(id, { resume: true }),
  'quick-start': () => database.active ? navigate('workout') : showDialog(ui.quickStartDialog(database, today)),
  'start-workout': ({ id }) => startWorkout(id),
  'leave-workout': () => navigate('train'),
  'close-dialog': closeDialog,
  'confirm-action': () => confirmAction?.(),
  'week-day': ({ id }) => showDialog(ui.dayDialog(database, id, today)),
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
    'Delete workout', () => save(next => { next.programme = next.programme.filter(item => item.id !== id); }, 'Workout removed'), renderEditor),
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
  'rugby-form': ({ id }) => showDialog(ui.rugbyDialog(database.rugby.find(item => item.id === id), today)),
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
  'export-backup': () => download(JSON.stringify(database, null, 2), 'application/json', 'athlete-hq-backup.json'),
  'export-csv': downloadCsv,
  'import-backup': () => showDialog(ui.importDialog()),
  'reset-data': () => ask('Reset Athlete HQ?', 'This permanently removes your workouts, measurements and settings from this browser.',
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
          defaultRest: Number(values.get('defaultRest')), autoRest: values.has('autoRest') };
      }, 'Preferences saved');
      break;
    case 'programme':
      editor.data.name = name;
      save(next => {
        const index = next.programme.findIndex(item => item.id === editor.data.id);
        if (index >= 0) next.programme[index] = editor.data;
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
    case 'rugby':
      if (!isDate(date)) return;
      save(next => {
        const entry = { id: id || uid(), name, type: values.get('type'), time: values.get('time'), date };
        next.rugby = next.rugby.filter(item => item.id !== entry.id);
        next.rugby.push(entry);
      }, 'Rugby event saved');
      break;
    case 'recovery':
      save(next => {
        next.recovery = next.recovery.filter(item => item.date !== today);
        next.recovery.push({ date: today, sleep: Number(values.get('sleep')), energy: Number(values.get('energy')),
          soreness: Number(values.get('soreness')) });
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
    case 'import': {
      const file = values.get('file');
      try {
        const imported = normalizeDatabase(JSON.parse(await file.text()), today);
        if (!dialog.open || !form.isConnected) return;
        save(next => Object.assign(next, imported), 'Backup imported', 'home');
      } catch {
        if (form.isConnected) validateInput(form.elements.file, 'Choose a valid Athlete HQ backup.');
      }
      break;
    }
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
  const cleared = existing.done && field.name === 'reps' && !(value > 0);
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
    render();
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
  void submit(form.dataset.form, form);
});
dialog.addEventListener('cancel', event => { event.preventDefault(); closeDialog(); });
window.addEventListener('resize', drawCharts, { passive: true });
window.addEventListener('hashchange', () => { if (location.hash !== '#main') navigate(routeFromHash()); });
window.addEventListener('storage', event => {
  if (event.key !== STORAGE_KEY || event.newValue === stored) return;
  database = loadDatabase();
  if (dialog.open) dismissDialog();
  navigate(page === 'workout' && !database.active ? 'train' : page);
  notify('Updated from another tab.');
});
document.addEventListener('visibilitychange', () => { if (!document.hidden) updateClock(); });
setInterval(updateClock, 250);
setInterval(() => {
  const date = dateKey();
  if (date === today || dialog.open || document.activeElement?.matches('input, select, textarea')) return;
  today = date;
  render();
}, 30000);

render();
if (storageError) notify(storageError);
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      if (!navigator.onLine && !navigator.serviceWorker.controller) notify('Offline setup needs an online visit.');
    });
  });
}
