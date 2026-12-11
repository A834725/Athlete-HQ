import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_PLAN, bodyStats, dateKey, daysBetween, freshDatabase, nextMay, normalizeDatabase,
  personalRecords, previousSets, recommendation, shiftDate, startSession, targetLabel, trainingStreak, weekStats,
  weekStart, workoutHistory, workoutVolume,
} from '../src/model.js';

const today = '2026-12-10';

test('preserves the home gym programme targets and equipment-compatible exercise modes', () => {
  assert.deepEqual(DEFAULT_PLAN.map(item => item.exercises.map(targetLabel)), [
    ['3 × 5', '3 × 6', '3 × max clean reps', '2 × 8', '3 × 12'],
    ['3 × 3', '3 × 6', '3 × 8', '3 × 8 per leg', '3 × 12–15 per arm', '3 × 45–60 sec'],
    ['3 × 5', '3 × 8', '3 × max clean reps', '3 × 10 per arm', '2 × 15', '3 × 15'],
  ]);
  assert.equal(DEFAULT_PLAN[1].exercises[5].mode, 'time');
  assert.equal(DEFAULT_PLAN[1].exercises[0].mode, 'bodyweight');
});

test('migrates original workouts and measurements, and carries previous performance into a new session', () => {
  const legacy = {
    workouts: [{ id: 21, day: 0, date: '2026-12-08', notes: 'Original notes', exercises: [
      { name: 'Back squat', target: '3 × 5', sets: [{ weight: 85, reps: 6, done: false }] },
      { name: 'Bench press', target: '3 × 6', sets: [{ weight: 60, reps: 7, done: true }] },
    ] }],
    weight: [{ id: 33, date: '2026-12-08', value: 81.2 }],
    waist: [{ id: 34, date: '2026-12-08', value: 83 }],
  };
  const migrated = normalizeDatabase(legacy, today);
  assert.equal(migrated.workouts[0].notes, 'Original notes');
  assert.equal(migrated.workouts[0].programmeId, 'strength');
  assert.equal(migrated.workouts[0].exercises[0].sets[0].done, false);
  assert.equal(migrated.weight[0].value, 81.2);
  assert.equal(migrated.waist[0].value, 83);
  const resumed = startSession(migrated, migrated.programme[0], today);
  assert.deepEqual(resumed.exercises[0].sets.map(item => [item.weight, item.reps, item.done]),
    [[85, 6, false], [85, 6, false], [85, 6, false]]);
  assert.equal(personalRecords(migrated, today).find(item => item.name === 'Bench press').weight, 60);
  assert.deepEqual(normalizeDatabase(migrated, today), migrated);
});

test('excludes future logs and unfinished v2 sets from weekly performance and records', () => {
  const database = freshDatabase(today);
  const workout = startSession(database, database.programme[0], today);
  const squat = workout.exercises[0];
  Object.assign(squat.sets[0], { weight: 80, reps: 5, done: true });
  Object.assign(squat.sets[1], { weight: 300, reps: 20, done: false });
  database.workouts.push(workout, { ...workout, date: '2026-12-11' });
  assert.equal(workoutVolume(workout), 400);
  const week = weekStats(database, weekStart(today), today);
  assert.equal(week.planned, 3);
  assert.equal(week.count, 1);
  assert.equal(week.sets, 1);
  assert.equal(workoutHistory(database).length, 2);
  assert.equal(personalRecords(database, today)[0].weight, 80);
});

test('preserves explicit side settings and compares matching exercise configurations', () => {
  const database = freshDatabase(today);
  const template = database.programme[1];
  const exercise = template.exercises.find(item => item.key === 'split-squat');
  const workout = startSession(database, template, today);
  const perLeg = workout.exercises.find(item => item.key === exercise.key);
  Object.assign(perLeg.sets[0], { weight: 20, reps: 8, done: true });
  const combined = { ...perLeg, id: 'combined', side: '', sets: [{ id: 'combined-set', weight: 30, reps: 10, done: true }] };
  const timed = { ...combined, id: 'timed', mode: 'time', sets: [{ id: 'timed-set', weight: null, reps: 45, done: true }] };
  workout.exercises.push(combined, timed);
  database.workouts.push(workout);

  const restored = normalizeDatabase(database, today);
  assert.equal(restored.workouts[0].exercises.find(item => item.id === combined.id).side, '');
  assert.equal(workoutVolume(restored.workouts[0]), 620);
  assert.equal(personalRecords(restored, today).filter(item => item.name === exercise.name).length, 3);
  const cache = new Map();
  assert.equal(previousSets(restored, perLeg, today, template.id, cache)[0].reps, 8);
  assert.equal(previousSets(restored, combined, today, template.id, cache)[0].reps, 10);
  assert.equal(previousSets(restored, timed, today, template.id, cache)[0].reps, 45);
});

test('keeps a streak while the current week is still in progress', () => {
  const database = freshDatabase(today);
  for (const date of ['2026-11-30', '2026-12-02', '2026-12-04', '2026-12-07']) {
    database.workouts.push(startSession(database, database.programme[0], date));
  }
  assert.equal(trainingStreak(database, today, weekStats(database, weekStart(today), today)), 1);
});

test('weights each measured day equally and excludes measurements outside the seven-day window', () => {
  const database = freshDatabase(today);
  database.weight = [
    { date: '2026-12-03', value: 90 }, { date: '2026-12-04', value: 80 },
    { date: today, value: 81 }, { date: today, value: 83 }, { date: '2026-12-11', value: 99 },
  ];
  assert.equal(bodyStats(database, today).latest.value, 83);
  assert.equal(bodyStats(database, today).average, 81);
});

test('recommends the scheduled session and considers nearby rugby matches', () => {
  const date = '2026-12-09';
  const database = freshDatabase(date);
  database.rugby.push({ date: '2026-12-10', time: '18:00', type: 'match' });
  const result = recommendation(database, date, weekStats(database, weekStart(date), date), new Date(`${date}T12:00:00`));
  assert.equal(result.template.id, 'athletic');
  assert.match(result.guidance, /match is coming up/);
});

test('uses local calendar dates across month boundaries and chooses the next May target', () => {
  assert.equal(dateKey(new Date(2026, 11, 10, 23, 55)), today);
  assert.equal(shiftDate('2026-12-31', 1), '2027-01-01');
  assert.equal(daysBetween('2026-03-07', '2026-03-09'), 2);
  assert.equal(nextMay(today), '2027-05-01');
  assert.equal(nextMay('2027-03-19'), '2027-05-01');
});
