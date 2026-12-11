import { icon } from './icons.js';
import { DAYS, MODES, EXERCISES, EQUIPMENT, dateKey, formatDate, formatTime, shiftDate, daysBetween,
  weekStart, weekStats, trainingStreak, personalRecords, bodyStats, upcomingRugby, readiness,
  recommendation, targetLabel, workoutHistory, previousSets, completedCount, workoutVolume } from './model.js';

export const esc = value => String(value ?? '').replace(/[&<>"']/g, char =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const fmt = value => Number(value).toLocaleString('en-GB', { maximumFractionDigits: 1 });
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
  ['home', 'Home', 'home'], ['train', 'Train', 'dumbbell'], ['progress', 'Progress', 'progress'],
  ['body', 'Body', 'body'], ['settings', 'Settings', 'settings'],
];
function nav(active) {
  return NAV.map(([page, label, use]) => `<button class="nav-item${active === page ? ' current' : ''}" type="button" data-action="navigate" data-id="${page}"${active === page ? ' aria-current="page"' : ''}>${icon(use, 21)}<span>${label}</span></button>`).join('');
}
function brand() {
  return `<button class="brand" type="button" data-action="navigate" data-id="home" aria-label="Athlete HQ home"><span class="brand-mark">${icon('bolt', 21)}</span><strong>ATHLETE<span> HQ</span></strong></button>`;
}
export function navigation(active, database) {
  const name = database.settings.name.trim();
  return {
    rail: `${brand()}<nav class="rail-nav" aria-label="Primary">${nav(active)}</nav>
      <button class="rail-profile" type="button" data-action="navigate" data-id="settings">${iconTile('person')}<span><strong>${esc(name || 'Athlete')}</strong><small>Home gym</small></span>${icon('right', 16)}</button>`,
    mobile: `${brand()}${iconButton('Profile and settings', 'person', 'navigate', 'settings')}`,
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

function weekWidget(week, today) {
  const percent = week.planned ? Math.min(100, Math.round(100 * week.count / week.planned)) : 0;
  return `<section class="panel week-widget">
    ${panelHead('This week', 'calendar', action('View', 'navigate', { style: 'small-link', id: 'progress' }))}
    <div class="week-main"><div class="ring" style="--percent:${percent}%"><span>${week.count}<small>/${week.planned || '–'}</small></span></div>
      <div><strong>Training sessions</strong><p>${week.planned ? `${percent}% of weekly goal` : 'No sessions scheduled'}</p></div></div>
    <div class="week-days">${week.days.map(day => {
      const completed = day.workouts.length;
      const todayClass = day.date === today ? ' today' : '';
      const state = completed ? ' complete' : day.planned.length ? ' scheduled' : '';
      return `<button class="week-day${todayClass}${state}" type="button" aria-label="${day.name}, ${completed} logged, ${day.planned.length} scheduled" data-action="week-day" data-id="${day.date}"><span>${day.name.slice(0, 1)}</span><b>${completed ? icon('check', 14) : day.planned.length ? '<i></i>' : ''}</b></button>`;
    }).join('')}</div>
  </section>`;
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

export function homeView(database, today, view) {
  const start = weekStart(today);
  const week = weekStats(database, start, today);
  const { template, guidance } = recommendation(database, today, week);
  const { latest, average } = bodyStats(database, today);
  const recovery = readiness(database, today);
  const streak = trainingStreak(database, today, week);
  const holiday = daysBetween(today, database.settings.holiday);
  const records = personalRecords(database, today).slice(0, 3);
  const events = upcomingRugby(database, today).slice(0, 3);
  const date = formatDate(today, { weekday: 'long', day: 'numeric', month: 'long' });
  const workoutIndex = database.programme.indexOf(template);
  const dateText = date.charAt(0).toUpperCase() + date.slice(1);
  const displayName = database.settings.name.trim();
  return `${heading(displayName ? `Training overview, ${esc(displayName)}` : 'Training overview',
    'Your training, recovery and progress at a glance.',
    action('Quick start', 'quick-start', { use: 'bolt', style: 'secondary quick-start' }), dateText)}
  <div class="home-top">
    <section class="hero">
      <div class="hero-content">
        <span class="hero-kicker"><i></i>${database.active ? 'In progress' : 'Recommended workout'}</span>
        <h2>${esc(database.active?.name || template?.name || 'Custom workout')}</h2>
        <div class="hero-meta">${database.active ? `${completedCount(database.active)} sets completed` :
          template ? `Day ${workoutIndex + 1}${dot}${template.exercises.length} exercises${dot}${template.exercises.reduce((total, item) => total + item.sets, 0)} sets` : 'Build as you go'}</div>
        <p>${database.active ? 'Your session is saved on this device.' : esc(guidance)}</p>
        ${action(database.active ? 'Resume workout' : 'Start workout', 'start-workout', { use: 'play', style: 'primary', id: template?.id })}
      </div>
    </section>
    ${weekWidget(week, today)}
  </div>
  <div class="stats-grid">
    ${statCard({ label: 'Bodyweight', use: 'scale', tone: 'lime', value: latest ? fixed(latest.value) : '—', unit: latest ? 'kg' : '',
      hint: average === null ? latest ? 'No entries in the last 7 days' : 'Log a weigh-in' : `7-day avg <b>${fixed(average)} kg</b>`, name: 'navigate', id: 'body' })}
    ${statCard({ label: 'Training streak', use: 'fire', tone: 'amber', value: streak, unit: streak === 1 ? 'week' : 'weeks',
      hint: 'Consecutive weekly goals', name: 'navigate', id: 'progress' })}
    ${statCard({ label: 'Readiness', use: 'pulse', tone: 'purple', value: recovery ? recovery.score : '—', unit: recovery ? '/ 100' : '',
      hint: recovery ? `${recovery.label} · Today’s check-in` : 'Log a recovery check-in', name: 'recovery-form' })}
    ${statCard({ label: 'May holiday', use: 'flag', tone: 'blue', value: holiday < 0 ? 'Past' : holiday, unit: holiday < 0 ? '' : holiday === 1 ? 'day' : 'days',
      hint: fullDate(database.settings.holiday), name: 'holiday-form' })}
  </div>
  <div class="home-bottom">
    <div class="stack">
      ${weeklyChart(week, today, start, view)}
      <section class="panel">${panelHead('Personal records', 'trophy', action('View all', 'navigate', { style: 'small-link', id: 'progress' }))}
      ${records.length ? recordRows(records) : empty('trophy', 'No records yet', 'Finish a workout to start building your records.')}</section>
    </div>
    <div class="stack">
      <section class="panel">${panelHead('Upcoming rugby', 'rugby', iconButton('Add rugby event', 'plus', 'rugby-form'))}
      ${events.length ? rugbyRows(events) : empty('calendar', 'No sessions scheduled', 'Add your next rugby training or match.')}
      ${action(events.length ? 'Manage schedule' : 'Rugby schedule', 'rugby-schedule', { use: 'arrow', style: 'text-button' })}</section>
    </div>
  </div>`;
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
  return `${heading('Train', 'Manage your programme or start a workout.',
    action('New workout', 'programme-form', { use: 'plus', style: 'primary' }))}
    ${database.active ? `<div class="panel resume-banner"><div>${tag('In progress', 'lime')} <strong>${esc(database.active.name)}</strong></div>${action('Resume workout', 'start-workout', { use: 'play', style: 'primary' })}</div>` : ''}
    <div class="section-title"><h2>Your programme</h2>${database.active ? '' : action('Start empty workout', 'start-workout', { use: 'plus', style: 'secondary' })}</div>
    <div class="programme-grid">${database.programme.length ? database.programme.map((day, index) => programmeCard(day, index, !!database.active)).join('') :
      `<section class="panel">${empty('dumbbell', 'No workouts in your programme', 'Create a workout to plan your next session.')}</section>`}</div>
    <section class="panel equipment">${panelHead('Home gym equipment', 'dumbbell')}<div class="equipment-list">${EQUIPMENT.map(item => tag(item, 'soft')).join('')}</div></section>`;
}

function workoutSummary(workout) {
  const completed = completedCount(workout);
  return `<button class="list-row history-row" type="button" data-action="workout-detail" data-id="${esc(workout.id)}">
    ${iconTile('dumbbell', 'lime')}<span class="row-grow"><strong>${esc(workout.name)}</strong><small>${fullDate(workout.date)}${dot}${workout.exercises.length} exercises${dot}${completed} completed sets</small></span>
    ${icon('right', 18)}</button>`;
}
export function progressView(database, today, view) {
  const current = weekStats(database, weekStart(today), today);
  const start = view.week ?? weekStart(today);
  const weekly = weekStats(database, start, today);
  const streak = trainingStreak(database, today, current);
  const workouts = workoutHistory(database);
  const records = personalRecords(database, today);
  return `${heading('Progress', 'Review your training volume, personal records and workout history.')}
    <div class="summary-grid"><div class="panel summary"><span>${iconTile('dumbbell', 'lime')}Total sessions</span><strong>${workouts.length}</strong></div>
    <div class="panel summary"><span>${iconTile('fire', 'amber')}Current streak</span><strong>${streak} <small>${streak === 1 ? 'week' : 'weeks'}</small></strong></div>
    <div class="panel summary"><span>${iconTile('trophy', 'purple')}Personal records</span><strong>${records.length}</strong></div></div>
    <div class="content-grid">
      ${weeklyChart(weekly, today, start, view, true)}
      <section class="panel">${panelHead('Personal records', 'trophy')}${records.length ? recordRows(records) : empty('trophy', 'No records yet', 'Complete working sets to see your best efforts here.')}</section>
      <section class="panel wide">${panelHead('Workout history', 'timer')}${workouts.length ? workouts.map(workoutSummary).join('') :
        empty('dumbbell', 'No workouts logged', 'Save a workout to see it here.')}</section>
    </div>`;
}
function measurementPanel(database, type, today, view) {
  const isWeight = type === 'weight';
  const unit = isWeight ? 'kg' : 'cm';
  const name = isWeight ? 'Bodyweight' : 'Waist';
  const range = view.metricRange[type];
  const entries = database[type].slice().sort((a, b) => a.date.localeCompare(b.date));
  const history = entries.slice().reverse();
  const recorded = entries.filter(item => item.date <= today);
  const values = recorded.filter(item => range === 'all' || item.date >= shiftDate(today, 1 - Number(range)));
  const current = recorded.at(-1);
  const active = values.find(item => item.id === view.metricPoint[type]) ?? values.at(-1);
  const average = isWeight ? bodyStats(database, today).average : null;
  const chartData = JSON.stringify({ values, unit, active: active?.id, type });
  return `<section class="panel metric-panel">${panelHead(name, isWeight ? 'scale' : 'body', action(isWeight ? 'Log weight' : 'Log waist', 'metric-form', { use: 'plus', style: 'secondary compact', id: type }))}
    <div class="metric-main"><div><strong>${current ? fixed(current.value) : '—'}</strong> <span>${unit}</span>
      <p>${average === null ? current ? `Latest entry · ${formatDate(current.date)}` : 'No measurements yet' : `7-day average · ${fixed(average)} kg`}</p></div>
      <div class="segmented" role="group" aria-label="${name} time range">${[['7', '7D'], ['30', '30D'], ['all', 'All']].map(([value, label]) =>
        `<button type="button" data-action="metric-range" data-id="${value}" data-type="${type}" aria-pressed="${range === value}">${label}</button>`).join('')}</div></div>
    ${values.length ? `<div class="metric-chart"><canvas data-chart="${esc(chartData)}" height="170" aria-hidden="true"></canvas>
      <div class="chart-foot"><span><strong>${formatDate(active.date)}</strong>${dot}${fixed(active.value)} ${unit}</span>
      <span class="chart-navigation">${iconButton('Previous measurement', 'left', 'metric-step', '-1', values[0] === active, `data-type="${type}"`)}
      ${iconButton('Next measurement', 'right', 'metric-step', '1', values.at(-1) === active, `data-type="${type}"`)}</span></div></div>` :
      empty(isWeight ? 'scale' : 'body', 'No measurements in this range', 'Log a measurement to track your trend.')}
    ${history.length ? `<details class="metric-history"><summary>Measurement history <span>${history.length}</span></summary>
      ${history.map(item => `<div class="list-row"><div class="row-grow"><strong>${fixed(item.value)} ${unit}</strong><small>${fullDate(item.date)}</small></div>
        ${iconButton('Edit measurement', 'edit', 'metric-form', type, false, `data-entry="${esc(item.id)}"`)}</div>`).join('')}</details>` : ''}
    </section>`;
}
export function bodyView(database, today, view) {
  const recovery = readiness(database, today);
  return `${heading('Body', 'Track measurements and check in on recovery.', action('Recovery check-in', 'recovery-form', { use: 'pulse', style: 'primary' }))}
    <div class="content-grid">${measurementPanel(database, 'weight', today, view)}${measurementPanel(database, 'waist', today, view)}
    <section class="panel wide">${panelHead('Recovery & readiness', 'pulse')}
      <p class="muted">${recovery ? `Today’s self-reported readiness is <strong>${recovery.label.toLowerCase()} (${recovery.score}/100)</strong>.` : 'Log sleep quality, energy and soreness to see today’s readiness.'}</p>
      ${database.recovery.length ? database.recovery.slice().sort((a, b) => b.date.localeCompare(a.date)).slice(0, 7).map(entry => {
        const status = readiness(database, entry.date);
        return `<div class="list-row">${iconTile('pulse', 'purple')}<div class="row-grow"><strong>${formatDate(entry.date)}</strong><small>Sleep ${entry.sleep}/5${dot}Energy ${entry.energy}/5${dot}Soreness ${entry.soreness}/5</small></div>${tag(`${status.score}/100`, 'soft')}</div>`;
      }).join('') : ''}</section></div>`;
}
export function settingsView(database) {
  const settings = database.settings;
  return `${heading('Settings', 'Make Athlete HQ work for the way you train.')}
    <div class="content-grid">
      <section class="panel">${panelHead('Preferences', 'settings')}<form data-form="preferences" class="settings-form">
        ${field('Name', input('name', settings.name, 'text', 'maxlength="50" autocomplete="given-name" placeholder="Your name"'))}
        ${field('Appearance', `<select name="theme"><option value="dark"${selected(settings.theme === 'dark')}>Dark</option><option value="light"${selected(settings.theme === 'light')}>Light</option></select>`)}
        ${field('Default rest for custom exercises (seconds)', input('defaultRest', settings.defaultRest, 'number', 'min="0" max="1800" required inputmode="numeric"'))}
        <label class="switch-row"><span><strong>Automatic rest timer</strong><small>Start a countdown when you complete a set.</small></span><input type="checkbox" name="autoRest"${settings.autoRest ? ' checked' : ''}></label>
        ${action('Save preferences', '', { style: 'primary', type: 'submit' })}
      </form></section>
      <div class="stack">
        <section class="panel">${panelHead('Schedule', 'calendar')}
          <button type="button" class="list-row history-row" data-action="holiday-form">${iconTile('flag', 'blue')}<span class="row-grow"><strong>May holiday</strong><small>${fullDate(settings.holiday)}</small></span>${icon('right', 18)}</button>
          <button type="button" class="list-row history-row" data-action="rugby-schedule">${iconTile('rugby', 'lime')}<span class="row-grow"><strong>Rugby schedule</strong><small>Manage training and matches</small></span>${icon('right', 18)}</button>
        </section>
        <section class="panel">${panelHead('Install on iPhone', 'phone')}<p class="muted">Open Athlete HQ in Safari, tap Share, then Add to Home Screen. After the first online visit, the app works offline.</p></section>
      </div>
      <section class="panel wide">${panelHead('Data & backups', 'download')}<p class="muted">Your data stays in this browser. Export a backup to move it to another device or save a copy.</p>
        <div class="actions">${action('Export backup', 'export-backup', { use: 'download', style: 'primary' })}${action('Import backup', 'import-backup')}
          ${action('Export workout CSV', 'export-csv')}${action('Reset app data', 'reset-data', { style: 'danger' })}</div></section>
    </div>`;
}

function previousValue(set, mode) {
  if (!set) return '—';
  if (mode === 'time') return `${set.reps} s`;
  return mode === 'weight' && set.weight !== null ? `${fmt(set.weight)} × ${set.reps}` : `${set.reps} reps`;
}
function loggerCard(item, database, workout, cache) {
  const prior = previousSets(database, item, workout.date, workout.programmeId, cache);
  const loaded = item.mode === 'weight';
  const unit = item.mode === 'time' ? 'Seconds' : 'Reps';
  return `<article class="panel logger-card" data-exercise="${esc(item.id)}">
    <div class="panel-head"><div class="logger-title">${iconTile('dumbbell', 'lime')}<div><h2>${esc(item.name)}</h2><p>${item.target ? `${esc(item.target)}${dot}` : ''}Rest ${time(item.rest)}${item.side && !item.target.includes(`per ${item.side}`) ? `${dot}Per ${item.side}` : ''}</p></div></div>
    ${iconButton(`Options for ${item.name}`, 'more', 'exercise-menu', item.id)}</div>
    <div class="sets${loaded ? ' with-weight' : ''}">
      <div class="set-row set-header"><span>Set</span><span>Previous${loaded ? ' (kg)' : ''}</span>${loaded ? '<span>kg</span>' : ''}<span>${unit}</span><span aria-hidden="true">${icon('check', 17)}</span></div>
      ${item.sets.map((set, index) => {
        const description = `${item.name} set ${index + 1}`;
        return `<div class="set-row${set.done ? ' done' : ''}" data-set="${esc(set.id)}">
          <button type="button" class="set-number" data-action="set-menu" data-id="${esc(set.id)}" aria-label="Options for ${esc(description)}">${index + 1}</button>
          <span class="previous">${previousValue(prior[index] ?? prior.at(-1), item.mode)}</span>
          ${loaded ? input('weight', set.weight, 'number', `inputmode="decimal" min="0" max="100000" step="any" data-log-field placeholder="—" aria-label="${esc(description)} weight in kg"`) : ''}
          ${input('reps', set.reps, 'number', `inputmode="numeric" min="0" max="86400" step="1" data-log-field placeholder="—" aria-label="${esc(description)} ${unit.toLowerCase()}"`)}
          <button type="button" class="set-check" data-action="toggle-set" data-id="${esc(set.id)}" aria-pressed="${set.done}" aria-label="${set.done ? 'Undo' : 'Complete'} ${esc(description)}">${icon('check', 19)}</button>
        </div>`;
      }).join('')}
    </div>
    ${action('Add set', 'add-set', { use: 'plus', style: 'text-button add-set', id: item.id })}</article>`;
}
export function loggerView(database) {
  const workout = database.active;
  const total = workout.exercises.reduce((sum, item) => sum + item.sets.length, 0);
  const completed = completedCount(workout);
  const cache = new Map();
  return `<div class="logger-page">
    <div class="logger-top"><button class="back-button" type="button" data-action="leave-workout">${icon('left', 18)} Programme</button>${tag('In progress', 'lime')}</div>
    ${heading(esc(workout.name), formatDate(workout.date, { weekday: 'long', day: 'numeric', month: 'long' }),
      action('Finish workout', 'finish-workout', { use: 'check', style: 'primary' }))}
    <section class="panel workout-status"><div><strong>${completed} of ${total} sets</strong><small>Completed</small></div>
      <progress aria-label="Workout completion" max="${Math.max(1, total)}" value="${completed}"></progress>
      <div><strong id="elapsed">0:00</strong><small>Elapsed</small></div>
      ${iconButton('Workout options', 'more', 'workout-options')}</section>
    <div class="stack logger-stack">${workout.exercises.map(item => loggerCard(item, database, workout, cache)).join('')}</div>
    <div class="logger-footer">${action('Add exercise', 'choose-exercise', { use: 'plus', style: 'secondary' })}
      <label class="field"><span>Session notes</span><textarea rows="3" maxlength="4000" placeholder="How did the workout feel?" data-log-notes>${esc(workout.notes)}</textarea></label>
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
  const { template } = recommendation(database, today, weekStats(database, weekStart(today), today));
  return dialogFrame('Quick start', `<div class="modal-list">${database.programme.filter(item => item.exercises.length).map(item =>
    modalRow(`${esc(item.name)}${item.id === template?.id ? ' <small>Recommended</small>' : ''}`, 'dumbbell', 'start-workout', item.id)).join('')}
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
    field(label, `<select name="${name}" required><option value="" disabled${selected(!current)}>Select a score</option>
      ${[1, 2, 3, 4, 5].map(value => `<option value="${value}"${selected(current?.[name] === value)}>${value}${value === 1 ? ` · ${low}` : value === 5 ? ` · ${high}` : ''}</option>`).join('')}</select>`);
  return dialogFrame('Recovery check-in', form('recovery',
    `${scale('Sleep quality', 'sleep', 'Poor', 'Excellent')}${scale('Energy', 'energy', 'Very low', 'Very high')}${scale('Soreness', 'soreness', 'None', 'Very sore')}`,
    formFooter('Save check-in')), 'Rate how you feel today. Your readiness score is based on these three answers.');
}
export function metricDialog(type, item, today) {
  const unit = type === 'weight' ? 'kg' : 'cm';
  const label = type === 'weight' ? 'Bodyweight' : 'Waist';
  return dialogFrame(item ? 'Edit measurement' : `Log ${label.toLowerCase()}`, form('metric', `
    ${field(`${label} (${unit})`, input('value', item?.value, 'number', 'min="0.1" max="10000" step="0.1" inputmode="decimal" required'))}
    ${field('Date', input('date', item?.date ?? today, 'date', `required max="${item?.date > today ? item.date : today}"`))}
    ${item ? action('Delete measurement', 'delete-metric', { style: 'danger text-button', id: item.id, data: `data-type="${type}"` }) : ''}`,
    formFooter('Save measurement'), `data-type="${type}" data-id="${esc(item?.id)}"`));
}
export function dayDialog(database, date, today) {
  const day = weekStats(database, weekStart(date), today).days.find(item => item.date === date);
  return dialogFrame(day.name, `<div class="day-detail">
    ${day.workouts.length ? day.workouts.map(workoutSummary).join('') : '<p class="muted">No workouts logged.</p>'}
    ${day.planned.length ? `<h3>Scheduled</h3>${day.planned.map(item => modalRow(esc(item.name), 'play', 'start-workout', item.id)).join('')}` : ''}</div>`,
    fullDate(date));
}
export function historyDialog(workout) {
  return dialogFrame(workout.name, `<div class="history-detail">
    ${workout.notes ? `<p class="history-notes">${esc(workout.notes)}</p>` : ''}
    ${workout.exercises.map(item => `<div class="history-exercise"><h3>${esc(item.name)}${item.side ? ` <small>per ${item.side}</small>` : ''}</h3>
      ${item.sets.map((set, index) => `<div><span>Set ${index + 1}</span><strong>${previousValue(set, item.mode)}</strong>${set.done ? icon('check', 16) : '<span>Unchecked</span>'}</div>`).join('')}</div>`).join('')}
    </div><div class="dialog-actions">${action('Delete workout', 'delete-history', { use: 'trash', style: 'danger', id: workout.id })}${action('Done', 'close-dialog', { style: 'primary' })}</div>`,
    `${fullDate(workout.date)}${dot}${fmt(workoutVolume(workout))} kg lifted`);
}
export function confirmDialog(title, description, label, name, options = {}) {
  return dialogFrame(title, `<div class="dialog-actions">${action('Cancel', 'close-dialog')}${action(label, name, { ...options, style: 'danger solid' })}</div>`, description);
}
export function importDialog() {
  return dialogFrame('Import backup', form('import', field('Athlete HQ JSON backup', '<input name="file" type="file" accept=".json,application/json" required>'),
    formFooter('Replace app data')), 'Importing replaces the data stored in this browser.');
}
