import { suggest, isBar, modes } from './coach.js';
import { icon } from './icons.js';
import { DAYS, MODES, EXERCISES, formatDate, formatTime, shiftDate,
  weekStart, weekStats, readiness, bodyStats,
  recommendation, targetLabel, previousSets, completedCount, workoutVolume } from './model.js';

export const esc = value => String(value ?? '').replace(/[&<>"']/g, char =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const fmt = value => Number(value).toLocaleString('en-GB', { maximumFractionDigits: 2 });
const fixed = value => Number(value).toFixed(1);
const time = value => `${Math.floor(value / 60)}:${String(Math.floor(value % 60)).padStart(2, '0')}`;
const fullDate = value => formatDate(value, { day: 'numeric', month: 'long', year: 'numeric' });
const dot = '<span class="dot" aria-hidden="true">·</span>';
const tag = (text, tone = '') => `<span class="tag ${tone}">${esc(text)}</span>`;
const iconTile = (use, tone = '', size = 18) => `<span class="icon-tile ${tone}">${icon(use, size)}</span>`;
const selected = condition => condition ? ' selected' : '';
const disabled = condition => condition ? ' disabled' : '';
const empty = (iconName, title, description) => `<div class="empty">${iconTile(iconName)}<strong>${title}</strong>${description ? `<p>${description}</p>` : ''}</div>`;
export const action = (label, name, { use = '', style = 'secondary', id, data = '', type = 'button', isDisabled = false } = {}) =>
  `<button class="button ${style}" type="${type}"${name ? ` data-action="${name}"` : ''}${id == null ? '' : ` data-id="${esc(id)}"`}${data ? ` ${data}` : ''}${disabled(isDisabled)}>${use ? icon(use, 18) : ''}${label}</button>`;
export const iconButton = (label, use, name, id, isDisabled = false, data = '') =>
  `<button class="icon-button" type="button" aria-label="${esc(label)}" title="${esc(label)}" data-action="${name}"${id == null ? '' : ` data-id="${esc(id)}"`}${data ? ` ${data}` : ''}${disabled(isDisabled)}>${icon(use, 18)}</button>`;
let fieldSequence = 0;
function field(label, control) {
  const labelId = `field-label-${fieldSequence++}`;
  const labelled = control.replace(/^<(input|select|textarea)\b/, `<$1 aria-labelledby="${labelId}"`);
  return `<label class="field"><span id="${labelId}">${label}</span>${labelled}</label>`;
}
const input = (name, value, type = 'text', attrs = '') =>
  `<input name="${name}" type="${type}" value="${esc(value)}" ${attrs}>`;
const formFooter = (label = 'Save', cancel = true, attrs = '') =>
  `<footer class="dialog-actions">${cancel ? action('Cancel', 'close-dialog', { style: 'secondary' }) : ''}${action(label, '', { style: 'primary', type: 'submit', data: attrs })}</footer>`;
const panelHead = (title, use, extra = '') => `<div class="panel-head"><h2>${use ? icon(use, 19) : ''}${title}</h2>${extra}</div>`;

const NAV = [
  ['home', 'Today', 'home'], ['train', 'Train', 'dumbbell'], ['calendar', 'Calendar', 'calendar'], ['progress', 'Progress', 'progress'],
  ['body', 'Body', 'body'],
];
function nav(active) {
  return NAV.map(([page, label, use]) => `<button class="nav-item${active === page ? ' current' : ''}" type="button" data-action="navigate" data-id="${page}"${active === page ? ' aria-current="page"' : ''}>${icon(use, 21)}<span>${label}</span></button>`).join('');
}
function brand() {
  return `<button class="brand" type="button" data-action="navigate" data-id="home" aria-label="Athlete HQ home"><span class="brand-mark">${icon('logo', 30)}</span><strong>ATHLETE<span> HQ</span></strong></button>`;
}
export function navigation(active, database) {
  const name = database.settings.name.trim();
  return {
    rail: `${brand()}<nav class="rail-nav" aria-label="Primary">${nav(active)}</nav>
      <button class="rail-profile" type="button" data-action="navigate" data-id="settings">${iconTile('person')}<span><strong>${esc(name || 'Athlete')}</strong><small>Home gym</small></span>${icon('right', 16)}</button>`,
    mobile: `${brand()}${iconButton('Profile and settings', 'settings', 'navigate', 'settings')}`,
    bottom: nav(active),
  };
}
function heading(title, description, right = '', date = '') {
  return `<div class="page-heading"><div>${date ? `<div class="eyebrow heading-date">${icon('calendar', 15)} ${esc(date)}</div>` : ''}<h1>${title}</h1>${description ? `<p>${description}</p>` : ''}</div>${right}</div>`;
}
const recordValue = item => item.mode === 'time' ? `${item.reps} sec` : item.weight ? `${fmt(item.weight)} kg × ${item.reps}` : `${item.reps} reps`;

function recordRows(records) {
  return records.map(item => `<div class="list-row">${iconTile('trophy', 'amber')}
    <div class="row-grow"><strong>${esc(item.name)}</strong><small>${formatDate(item.date)}</small></div>
    <strong class="row-value">${recordValue(item)}${item.side ? `<small>per ${item.side}</small>` : ''}</strong></div>`).join('');
}

function rugbyRows(events, editable = false) {
  return events.map(item => `<div class="list-row rugby-row"><span class="date-tile"><small>${formatDate(item.date, { month: 'short' })}</small><strong>${Number(item.date.slice(-2))}</strong></span>
    <div class="row-grow"><strong>${esc(item.name)}</strong><small>${editable ? `${item.type === 'match' ? 'Match' : 'Training'}${item.time ? dot : ''}` : ''}${item.time ? formatTime(item.time) : editable ? '' : 'Time TBD'}</small></div>
    ${editable ? iconButton(`Edit ${item.name}`, 'edit', 'rugby-form', item.id) : tag(item.type === 'match' ? 'Match' : 'Training', item.type === 'match' ? 'amber' : 'soft')}</div>`).join('');
}

function statCard({ label, use, tone, value, hint, name, id, unit = '' }) {
  return `<button class="panel stat-card" type="button" data-action="${name}"${id ? ` data-id="${esc(id)}"` : ''}><span class="stat-top">${iconTile(use, tone)}<span>${label}</span>${icon('diagonal', 15)}</span>
    <strong class="stat-value">${value}${unit ? ` <small>${unit}</small>` : ''}</strong><span class="stat-caption">${hint}</span></button>`;
}
function weekRange(start) {
  const end = shiftDate(start, 6);
  return start.slice(0, 7) === end.slice(0, 7)
    ? `${Number(start.slice(-2))}–${formatDate(end)}` : `${formatDate(start)} – ${formatDate(end)}`;
}

function weeklyChart(week, today, start, view, controls = false) {
  const mode = view.chartMode === 'volume' ? 'volume' : 'sessions';
  const values = week.days.map(day => mode === 'volume' ? day.volume : day.workouts.length);
  const ceiling = Math.max(mode === 'volume' ? 100 : 2, ...values);
  const active = week.days.find(day => day.date === view.chartDate) ?? week.days.find(day => day.date === today);
  return `<section class="panel performance" id="weekly-performance">
    ${panelHead('Weekly performance', 'progress', controls ? `<div class="week-controls">${iconButton('Previous week', 'left', 'move-week', '-7')}<span>${weekRange(start)}</span>${iconButton('Next week', 'right', 'move-week', '7', start >= weekStart(today))}</div>` : tag(weekRange(start), 'soft'))}
    <div class="performance-meta"><div class="week-total"><strong>${mode === 'volume' ? fmt(week.volume) : week.count}</strong> <span>${mode === 'volume' ? 'kg lifted' : 'sessions logged'}</span>
    ${week.sets ? `<small>${week.sets} completed ${week.sets === 1 ? 'set' : 'sets'}</small>` : ''}</div>
    <div class="segmented" role="group" aria-label="Chart metric"><button type="button" data-action="chart-mode" data-id="sessions" aria-pressed="${mode === 'sessions'}">Sessions</button><button type="button" data-action="chart-mode" data-id="volume" aria-pressed="${mode === 'volume'}">Volume</button></div></div>
    <div class="bar-chart">
      <div class="chart-lines" aria-hidden="true"><i></i><i></i><i></i></div>
      ${week.days.map((day, index) => {
        const height = 100 * values[index] / ceiling;
        const planned = mode === 'sessions' && day.planned.length;
        return `<button class="bar-column${active?.date === day.date ? ' is-selected' : ''}" type="button" data-action="chart-day" data-id="${day.date}" aria-pressed="${active?.date === day.date}" aria-label="${day.name}, ${fmt(values[index])} ${mode === 'volume' ? 'kilograms' : 'sessions'}${planned ? `, ${day.planned.length} planned` : ''}">
          <span class="bar-zone">${planned ? `<i class="bar planned" style="--height:${100 * day.planned.length / ceiling}%"></i>` : ''}<i class="bar${height ? ' filled' : ''}" style="--height:${height}%"></i></span>
          <span class="bar-label">${day.name.slice(0, 3)}</span></button>`;
      }).join('')}
    </div>
    <div class="chart-foot">${active ? `<span><strong>${active.name}</strong>${dot}${active.workouts.length} logged${dot}${mode === 'volume' ? `${fmt(active.volume)} kg` : `${active.planned.length} planned`}</span>` : '<span>Select a day to see the breakdown</span>'}
    ${mode === 'sessions' ? '<span class="chart-key"><i></i>Planned</span>' : '<span>Completed sets</span>'}</div>
  </section>`;
}

function programmeCard(day, index, active) {
  const total = day.exercises.reduce((sum, item) => sum + item.sets, 0);
  return `<article class="panel programme-card"><div class="panel-head"><div class="programme-label"><span class="eyebrow">Day ${String(index + 1).padStart(2, '0')}</span>${tag(day.weekday === null ? 'Unscheduled' : DAYS[day.weekday], day.weekday === null ? 'soft' : 'lime')}</div>${iconButton(`Edit ${day.name}`, 'edit', 'programme-form', day.id)}</div>
    <h2>${esc(day.name)}</h2><p>${esc(day.focus) || `${day.exercises.length} exercises${dot}${total} sets`}</p>
    <div class="programme-exercises">${day.exercises.length ? day.exercises.map(item =>
      `<div class="exercise-preview"><span>${esc(item.name)}</span><strong>${targetLabel(item)}</strong></div>`).join('') :
      '<p class="muted">Add an exercise to start this workout.</p>'}</div>
    <div class="programme-actions">${action('Start workout', 'start-workout', { use: 'play', style: 'primary', id: day.id, isDisabled: !day.exercises.length || active })}</div></article>`;
}
export function trainView(database) {
  return `${heading('Train', 'Choose a session, then set the time you have.',
    action('New workout', 'programme-form', { use: 'plus', style: 'primary' }))}
    ${database.active ? `<div class="panel resume-banner"><div>${tag(modes[database.active.variant] || 'In progress', 'lime')} <strong>${esc(database.active.name)}</strong></div>${action('Resume workout', 'start-workout', { use: 'play', style: 'primary' })}</div>` : ''}
    <div class="section-title"><h2>Your programme</h2>${database.active ? '' : action('Start empty workout', 'start-workout', { use: 'plus', style: 'secondary' })}</div>
    <div class="programme-grid">${database.programme.length ? database.programme.map((day, index) => programmeCard(day, index, !!database.active)).join('') :
      `<section class="panel">${empty('dumbbell', 'No workouts in your programme', 'Create a workout to plan your next session.')}</section>`}</div>
    <section class="panel equipment">${panelHead('Home gym equipment', 'dumbbell',action('Plate calculator','plates',{style:'small-link'}))}<div class="equipment-list">${database.settings.equipment.map(item => tag(item, 'soft')).join('')}</div></section>`;
}

function workoutSummary(workout) {
  const completed = completedCount(workout);
  return `<button class="list-row history-row" type="button" data-action="workout-detail" data-id="${esc(workout.id)}">
    ${iconTile('dumbbell', 'lime')}<span class="row-grow"><strong>${esc(workout.name)}</strong><small>${fullDate(workout.date)}${dot}${workout.exercises.length} exercises${dot}${completed} completed sets</small></span>
    ${icon('right', 18)}</button>`;
}
function measurementPanel(database, today, view) {
  const name = 'Bodyweight', unit = 'kg', type = 'weight';
  const range = view.metricRange[type];
  const entries = database[type].slice().sort((a, b) => a.date.localeCompare(b.date));
  const history = entries.slice().reverse();
  const recorded = entries.filter(item => item.date <= today);
  const values = recorded.filter(item => range === 'all' || item.date >= shiftDate(today, 1 - Number(range)));
  const current = recorded.at(-1);
  const active = values.find(item => item.id === view.metricPoint[type]) ?? values.at(-1);
  const average = bodyStats(database, today).average;
  const chartData = JSON.stringify({ values, unit, active: active?.id, type });
  return `<section class="panel metric-panel">${panelHead(name, 'scale')}
    <div class="metric-main"><div><strong>${current ? fixed(current.value) : '—'}</strong> <span>${unit}</span>
      <p>${average === null ? current ? `Latest entry · ${formatDate(current.date)}` : 'No measurements yet' : `7-day average · ${fixed(average)} kg`}</p></div>
      <div class="segmented" role="group" aria-label="${name} time range">${[['7','7D'], ['30','1M'], ['90','3M'], ['180','6M'], ['365','1Y'], ['all','All']].map(([value, label]) =>
        `<button type="button" data-action="metric-range" data-id="${value}" data-type="${type}" aria-pressed="${range === value}">${label}</button>`).join('')}</div></div>
    ${values.length ? `<div class="metric-chart"><canvas data-chart="${esc(chartData)}" height="170" aria-hidden="true"></canvas>
      <div class="chart-foot"><span><strong>${formatDate(active.date)}</strong>${dot}${fixed(active.value)} ${unit}</span>
      <span class="chart-navigation">${iconButton('Previous measurement', 'left', 'metric-step', '-1', values[0] === active, `data-type="${type}"`)}
      ${iconButton('Next measurement', 'right', 'metric-step', '1', values.at(-1) === active, `data-type="${type}"`)}</span></div></div>` :
      empty('scale', 'No measurements in this range', 'Log a measurement to track your trend.')}
    ${history.length ? `<details class="metric-history"><summary>Measurement history <span>${history.length}</span></summary>
      ${history.map(item => `<div class="list-row"><div class="row-grow"><strong>${fixed(item.value)} ${unit}</strong><small>${fullDate(item.date)}</small></div>
        ${iconButton('Edit measurement', 'edit', 'metric-form', type, false, `data-entry="${esc(item.id)}"`)}</div>`).join('')}</details>` : ''}
    </section>`;
}
function previousValue(set, mode) {
  if (!set) return '—';
  if (mode === 'time') return `${set.reps} s`;
  return mode === 'weight' && set.weight !== null ? `${fmt(set.weight)} × ${set.reps}` : `${set.reps} reps`;
}
function loggerCard(item, database, workout, cache, today) {
  const tip = suggest(database, item, workout.programmeId, today, workout.variant);
  const pair = workout.exercises.find(other => other.id === item.partner);
  const apply = tip.series || tip.weight != null;
  let workIndex = 0;
  const prior = previousSets(database, item, workout.date, workout.programmeId, cache);
  const loaded = item.mode === 'weight';
  const unit = item.mode === 'time' ? 'Seconds' : 'Reps';
  return `<article class="panel logger-card" data-exercise="${esc(item.id)}">
    <div class="panel-head"><div class="logger-title">${iconTile('dumbbell', 'lime')}<div><h2>${esc(item.name)}</h2><p>${item.target ? `${esc(item.target)}${dot}` : ''}Rest ${time(item.rest)}${item.side && !item.target.includes(`per ${item.side}`) ? `${dot}Per ${item.side}` : ''}</p></div></div>
    ${iconButton(`Options for ${item.name}`, 'more', 'exercise-menu', item.id)}</div>
    ${item.key==='pullups'?'<p class="hint">Leave kg empty for bodyweight. Enter added load only.</p>':''}
    ${pair ? `<span class="tag purple">Superset · ${esc(pair.name)}</span>` : ''}
    ${item.note ? `<p class="cue">${esc(item.note)}</p>` : ''}
    <div class="tip">${icon('bolt',16)}<span>${esc(tip.reason)}</span>${apply ? action('Apply','apply-tip',{id:item.id,style:'small-link'}) : ''}</div>
    <div class="sets${loaded ? ' with-weight' : ''}">
      <div class="set-row set-header"><span>Set</span><span>Previous${loaded ? ' (kg)' : ''}</span>${loaded ? item.key==='pullups'?'<span>+ kg</span>':'<span>kg</span>' : ''}<span>${unit}</span><span aria-hidden="true">${icon('check', 17)}</span></div>
      ${item.sets.map((set, index) => {
        const description = `${item.name} set ${index + 1}`;
        const previous = set.warmup ? null : prior[workIndex++] ?? prior.at(-1);
        return `<div class="set-row${set.done ? ' done' : ''}" data-set="${esc(set.id)}">
          <button type="button" class="set-number" data-action="set-menu" data-id="${esc(set.id)}" aria-label="Options for ${esc(description)}">${set.warmup ? 'W' : workIndex}${set.rir != null ? `<small>${set.rir} RIR</small>` : ''}</button>
          <span class="previous">${set.warmup ? 'Warm-up' : previousValue(previous, item.mode)}</span>
          ${loaded ? input('weight', set.weight, 'number', `inputmode="decimal" min="0" max="100000" step="any" data-log-field placeholder="—" aria-label="${esc(description)} weight in kg"`) : ''}
          ${input('reps', set.reps, 'number', `inputmode="numeric" min="0" max="86400" step="1" data-log-field placeholder="—" aria-label="${esc(description)} ${unit.toLowerCase()}"`)}
          <button type="button" class="set-check" data-action="toggle-set" data-id="${esc(set.id)}" aria-pressed="${set.done}" aria-label="${set.done ? 'Undo' : 'Complete'} ${esc(description)}">${icon('check', 19)}</button>
        </div>`;
      }).join('')}
    </div>
    <div class="row-tools">${action('Add set', 'add-set', { use: 'plus', style: 'text-button add-set', id: item.id })}
      ${action('Warm-up','warmup',{ style:'small-link', id:item.id })}
      ${isBar(item.key) && loaded ? action('Plates','plates',{use:'dumbbell',style:'small-link',id:item.id}) : ''}
      ${action('Effort','effort',{style:'small-link',id:item.id})}</div></article>`;
}
export function loggerView(database, today) {
  const workout = database.active;
  const total = workout.exercises.reduce((sum, item) => sum + item.sets.length, 0);
  const completed = completedCount(workout);
  const cache = new Map();
  return `<div class="logger-page">
    <div class="logger-top"><button class="back-button" type="button" data-action="leave-workout">${icon('left', 18)} Programme</button>${tag(modes[workout.variant] || 'In progress', 'lime')}</div>
    ${heading(esc(workout.name), formatDate(workout.date, { weekday: 'long', day: 'numeric', month: 'long' }),
      action('Finish workout', 'finish-workout', { use: 'check', style: 'primary' }))}
    <section class="panel workout-status"><div><strong>${completed} of ${total} sets</strong><small>Completed</small></div>
      <progress aria-label="Workout completion" max="${Math.max(1, total)}" value="${completed}"></progress>
      <div><strong id="elapsed">0:00</strong><small>Elapsed</small></div>
      ${iconButton('Workout options', 'more', 'workout-options')}</section>
    <p class="hint">Tap a set number for effort, warm-up and order. Pair exercises from their options menu.</p>
    <div class="stack logger-stack">${workout.exercises.map(item => loggerCard(item, database, workout, cache, today)).join('')}</div>
    <div class="logger-footer">${action('Add exercise', 'choose-exercise', { use: 'plus', style: 'secondary' })}
      <label class="field"><span>Session notes</span><textarea rows="3" maxlength="4000" placeholder="How did the workout feel?" data-log-notes>${esc(workout.notes)}</textarea></label>
      ${action('Finish workout','finish-workout',{style:'primary'})}
    </div></div>`;
}

export function restView(timer, remaining) {
  return `<section class="rest-panel" aria-label="Rest timer">${iconTile('timer', 'lime')}
    <div class="rest-content"><div><strong id="rest-label">${remaining ? 'Rest timer' : 'Rest complete'}</strong><time id="rest-count">${time(remaining)}</time></div>
    <progress id="rest-progress" max="${timer.duration}" value="${remaining}" aria-label="Rest time remaining"></progress></div>
    ${action('+15s', 'extend-rest', { style: 'secondary compact' })}${iconButton(remaining ? 'Skip rest' : 'Dismiss rest timer', 'close', 'skip-rest')}</section>`;
}
export const clock = time;

export const dialogFrame = (title, body, description = '') =>
  `<div class="dialog-inner"><div class="dialog-head"><div><h2 id="dialog-title">${esc(title)}</h2>${description ? `<p>${description}</p>` : ''}</div>
  ${iconButton('Close dialog', 'close', 'close-dialog')}</div>${body}</div>`;
const form = (kind, body, footer, attrs = '') => `<form class="dialog-form" data-form="${kind}" ${attrs}>${body}${footer}</form>`;
const modalRow = (label, use, name, id, muted = false, data = '') =>
  `<button class="modal-row${muted ? ' danger' : ''}" type="button" data-action="${name}"${id == null ? '' : ` data-id="${esc(id)}"`} ${data}>${icon(use, 18)}<span>${label}</span>${icon('right', 16)}</button>`;

export function quickStartDialog(database, today) {
  const { template, reduce, complete } = recommendation(database, today, weekStats(database, weekStart(today), today));
  return dialogFrame('Quick start', `<div class="modal-list">${database.programme.filter(item => item.exercises.length).map(item =>
    modalRow(`${esc(item.name)}${item.id === template?.id && !reduce && !complete ? ' <small>Recommended</small>' : ''}`, 'dumbbell', 'start-workout', item.id)).join('')}
    ${modalRow('Start empty workout', 'plus', 'start-workout')}</div>`, 'Choose a workout from your programme.');
}

export function programmeDialog(day, exists) {
  const schedules = DAYS.map((name, index) => `<option value="${index}"${selected(day.weekday === index)}>${name}</option>`).join('');
  return dialogFrame(exists ? 'Edit workout' : 'New workout', form('programme', `
    ${field('Workout name', input('name', day.name, 'text', 'required maxlength="70" placeholder="e.g. Upper body" data-editor-field'))}
    ${field('Training day', `<select name="weekday" data-editor-field><option value=""${selected(day.weekday === null)}>Unscheduled</option>${schedules}</select>`)}
    ${field('Focus (optional)', input('focus', day.focus, 'text', 'maxlength="150" placeholder="What are you working on?" data-editor-field'))}
    <div class="editor-exercises"><h3>Exercises</h3>${day.exercises.map((item, index) => `<div class="editor-exercise">
      <button class="editor-exercise-title" type="button" data-action="edit-template-exercise" data-id="${index}"><strong>${esc(item.name)}</strong><small>${targetLabel(item)}${dot}Rest ${time(item.rest)}</small></button>
      ${iconButton(`Move ${item.name} up`, 'up', 'move-template-exercise', index, index === 0, 'data-direction="-1"')}
      ${iconButton(`Move ${item.name} down`, 'down', 'move-template-exercise', index, index === day.exercises.length - 1, 'data-direction="1"')}
      ${iconButton(`Remove ${item.name}`, 'trash', 'remove-template-exercise', index)}</div>`).join('')}
      ${action('Add exercise', 'choose-exercise', { use: 'plus', style: 'secondary', data: 'data-origin="programme"' })}</div>
    ${exists ? action('Delete workout', 'delete-programme', { style: 'danger text-button', id: day.id }) : ''}`, formFooter('Save workout')));
}
export function chooseExerciseDialog(origin) {
  return dialogFrame(origin === 'substitute' || origin === 'template-substitute' ? 'Substitute exercise' : 'Add exercise', form('choose-exercise',
    field('Exercise library', `<select name="exercise" required><option value="" selected disabled>Choose an exercise</option>${EXERCISES.map(item => `<option value="${esc(item.key)}">${esc(item.name)}</option>`).join('')}<option value="custom">Custom exercise…</option></select>`),
    formFooter('Continue')));
}
export function exerciseDialog(item, edit, origin, index) {
  const units = item.mode === 'time' ? 'seconds' : 'reps';
  return dialogFrame(edit ? 'Edit exercise' : 'Exercise setup', form('exercise', `
    ${field('Exercise name', input('name', item.name, 'text', 'required maxlength="80" placeholder="Exercise name"'))}
    ${field('Log by', `<select name="mode" data-exercise-mode>${Object.entries(MODES).map(([key, label]) => `<option value="${key}"${selected(item.mode === key)}>${label}</option>`).join('')}</select>`)}
    <div class="form-pair">${field('Sets', input('sets', item.sets, 'number', 'min="1" max="30" inputmode="numeric" required'))}
    ${field('Rest (seconds)', input('rest', item.rest, 'number', 'min="0" max="1800" inputmode="numeric" required'))}</div>
    <div class="form-pair">${field(`<span data-rep-unit>Target ${units}</span>`, input('reps', item.reps, 'number', 'min="1" max="3600" inputmode="numeric" placeholder="Max clean reps"'))}
    ${field(`<span data-rep-unit="max">Max ${units} (optional)</span>`, input('max', item.max, 'number', 'min="1" max="3600" inputmode="numeric"'))}</div>
    ${field('Count each side separately', `<select name="side"><option value="">No</option><option value="arm"${selected(item.side === 'arm')}>Per arm</option><option value="leg"${selected(item.side === 'leg')}>Per leg</option></select>`)}
    ${edit && origin === 'programme' ? action('Substitute exercise', 'choose-exercise', { use: 'swap', style: 'secondary', data: `data-origin="template-substitute" data-index="${index}"` }) : ''}`,
    formFooter(edit ? 'Apply changes' : 'Add to workout')));
}
export function workoutOptionsDialog(workout, today) {
  return dialogFrame('Workout options', form('workout-options',
    `${field('Workout name', input('name', workout.name, 'text', 'required maxlength="70"'))}
    ${field('Date', input('date', workout.date, 'date', `required max="${today}"`))}
    ${action('Discard workout', 'discard-workout', { use: 'trash', style: 'danger text-button' })}`,
    formFooter('Save changes')));
}
export function workoutFinishDialog(workout) {
  const done = completedCount(workout);
  const description = done ? `${done} completed ${done === 1 ? 'set will' : 'sets will'} be saved to your history.` : 'Complete at least one set to save this workout.';
  return dialogFrame('Finish workout?', `<div class="finish-summary"><span>${icon('dumbbell', 20)} ${esc(workout.name)}</span><strong>${fmt(workoutVolume(workout))} kg lifted</strong></div>
    <div class="dialog-actions">${action('Keep training', 'close-dialog')}${action('Save workout', 'save-workout', { use: 'check', style: 'primary', isDisabled: !done })}</div>`, description);
}
export function exerciseMenuDialog(item, index, length) {
  return dialogFrame(item.name, `<div class="modal-list">
    ${modalRow('Exercise note', 'edit', 'exercise-note', item.id)}
    ${modalRow(item.partner ? 'Unpair superset' : 'Pair as superset', 'swap', 'pair', item.id)}
    ${modalRow('Change rest duration', 'timer', 'exercise-rest', item.id)}
    ${item.rest ? modalRow('Start rest timer', 'timer', 'manual-rest', item.id) : ''}
    ${index > 0 ? modalRow('Move exercise up', 'up', 'move-exercise', item.id, false, 'data-direction="-1"') : ''}
    ${index + 1 < length ? modalRow('Move exercise down', 'down', 'move-exercise', item.id, false, 'data-direction="1"') : ''}
    ${modalRow('Substitute exercise', 'swap', 'choose-exercise', item.id, false, 'data-origin="substitute"')}
    ${modalRow('Remove exercise', 'trash', 'remove-exercise', item.id, true)}</div>`);
}
export function exerciseRestDialog(item) {
  return dialogFrame('Rest duration', form('exercise-rest',
    field('Seconds', input('rest', item.rest, 'number', 'min="0" max="1800" inputmode="numeric" required')),
    formFooter('Save rest duration'), `data-id="${esc(item.id)}"`), esc(item.name));
}
export function setMenuDialog(item, set, index) {
  return dialogFrame(`Set ${index + 1}`, `<div class="modal-list">
    ${modalRow('Reps in reserve', 'pulse', 'effort', item.id, false, `data-setid="${esc(set.id)}"`)}
    ${modalRow(set.warmup ? 'Mark working set' : 'Mark warm-up','fire','classify',item.id,false,`data-setid="${esc(set.id)}"`)}
    ${index > 0 ? modalRow('Move set up', 'up', 'move-set', set.id, false, `data-direction="-1" data-exercise="${esc(item.id)}"`) : ''}
    ${index + 1 < item.sets.length ? modalRow('Move set down', 'down', 'move-set', set.id, false, `data-direction="1" data-exercise="${esc(item.id)}"`) : ''}
    ${modalRow('Remove set', 'trash', 'remove-set', set.id, true, `data-exercise="${esc(item.id)}"`)}</div>`, esc(item.name));
}
export function rugbyScheduleDialog(database) {
  const events = database.rugby.slice().sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`));
  return dialogFrame('Rugby schedule', `<div class="rugby-schedule">
    ${events.length ? rugbyRows(events, true) : empty('rugby', 'No rugby events yet', 'Add a training session or match.')}</div>
    <div class="dialog-actions">${action('Add event', 'rugby-form', { use: 'plus', style: 'primary' })}</div>`);
}
export function rugbyDialog(item, today) {
  return dialogFrame(item ? 'Edit rugby event' : 'Add rugby event', form('rugby', `
    ${field('Event name', input('name', item?.name, 'text', 'maxlength="80" placeholder="e.g. Club training" required'))}
    ${field('Event type', `<select name="type"><option value="training">Training</option><option value="match"${selected(item?.type === 'match')}>Match</option></select>`)}
    <div class="form-pair">${field('Date', input('date', item?.date ?? today, 'date', 'required'))}
    ${field('Time (optional)', input('time', item?.time, 'time'))}</div>
    ${!item ? field('Repeat weekly', `<select name="repeat">${[1,2,4,6,8,12,16,24].map(n => `<option value="${n}">${n === 1 ? 'One event' : n+' weeks'}</option>`).join('')}</select>`) : ''}
    <p class="muted">After training, fill in both fields to record your workload.</p>
    <div class="form-pair">${field('Minutes played', input('minutes',item?.minutes,'number','min="1" max="1440" inputmode="numeric"'))}
    ${field('Effort (1–10)', input('intensity',item?.intensity,'number','min="1" max="10" inputmode="numeric"'))}</div>
    ${item?.series ? action('Remove this and later repeats','delete-series',{style:'danger text-button',id:item.id}) : ''}
    ${item ? action('Delete event', 'delete-rugby', { style: 'danger text-button', id: item.id }) : ''}`,
    formFooter('Save event'), `data-id="${esc(item?.id)}"`));
}
export function holidayDialog(date) {
  return dialogFrame('May holiday', form('holiday', field('Target date', input('holiday', date, 'date', 'required')),
    formFooter('Save date')), 'Choose the date to count down to.');
}
export function recoveryDialog(database, today) {
  const current = readiness(database, today)?.entry;
  const scale = (label, name, low, high) =>
    field(label, `<select name="${name}" required><option value="" disabled${selected(!current?.[name])}>Select a score</option>
      ${[1, 2, 3, 4, 5].map(value => `<option value="${value}"${selected(current?.[name] === value)}>${value}${value === 1 ? ` · ${low}` : value === 5 ? ` · ${high}` : ''}</option>`).join('')}</select>`);
  return dialogFrame('Recovery check-in', form('recovery',
    `${field('Hours slept (optional)', input('hours',current?.hours,'number','min="0" max="24" step="0.1" inputmode="decimal"'))}
    ${scale('Sleep quality', 'sleep', 'Poor', 'Excellent')}${scale('Energy', 'energy', 'Very low', 'Very high')}${scale('Soreness', 'soreness', 'None', 'Very sore')}${scale('Fatigue','fatigue','Fresh','Exhausted')}`,
    formFooter('Save check-in')), 'Your readiness averages sleep quality, energy, low soreness and low fatigue on a 0–100 scale. Hours are for context.');
}
export function metricDialog(type, item, today) {
  const unit = 'kg';
  const label = 'Bodyweight';
  return dialogFrame(item ? 'Edit measurement' : `Log ${label.toLowerCase()}`, form('metric', `
    ${field(`${label} (${unit})`, input('value', item?.value, 'number', 'min="0.1" max="10000" step="0.1" inputmode="decimal" required'))}
    ${field('Date', input('date', item?.date ?? today, 'date', `required max="${item?.date > today ? item.date : today}"`))}
    ${item ? action('Delete measurement', 'delete-metric', { style: 'danger text-button', id: item.id, data: `data-type="${type}"` }) : ''}`,
    formFooter('Save measurement'), `data-type="${type}" data-id="${esc(item?.id)}"`));
}
export function historyDialog(workout) {
  return dialogFrame(workout.name, `<div class="history-detail">
    ${workout.notes ? `<p class="history-notes">${esc(workout.notes)}</p>` : ''}
    ${workout.exercises.map(item => `<div class="history-exercise"><h3>${esc(item.name)}${item.side ? ` <small>per ${item.side}</small>` : ''}</h3>
      ${item.note ? `<p class="muted">${esc(item.note)}</p>` : ''}
      ${item.sets.map((set, index) => `<div><span>${set.warmup ? 'Warm-up' : 'Set '+(index+1)}${set.rir != null ? ' · '+set.rir+' RIR' : ''}</span><strong>${previousValue(set, item.mode)}</strong>${set.done ? icon('check', 16) : '<span>Unchecked</span>'}</div>`).join('')}</div>`).join('')}
    </div><div class="dialog-actions">${action('Edit workout','edit-history',{use:'edit',id:workout.id})}${action('Delete workout', 'delete-history', { use: 'trash', style: 'danger', id: workout.id })}${action('Done', 'close-dialog', { style: 'primary' })}</div>`,
    `${fullDate(workout.date)}${dot}${fmt(workoutVolume(workout))} kg lifted`);
}
export function confirmDialog(title, description, label, name, options = {}) {
  return dialogFrame(title, `<div class="dialog-actions">${action('Cancel', 'close-dialog')}${action(label, name, { ...options, style: 'danger solid' })}</div>`, description);
}
export function importDialog() {
  return dialogFrame('Import backup', form('import', field('Athlete HQ JSON backup', '<input name="file" type="file" accept=".json,application/json" required>'),
    formFooter('Preview backup')), 'Review the contents before replacing any records.');
}

export { field, selected, heading, fmt, fixed, fullDate, time, tag, iconTile, input, empty, dot, recordRows, recordValue,
  rugbyRows, weekRange, weeklyChart, statCard, workoutSummary, measurementPanel, panelHead, form, formFooter, modalRow };
