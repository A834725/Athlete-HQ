# Athlete HQ V2

Athlete HQ is a three-day home gym planner and workout log for rugby players. The app runs on static hosting and keeps training data and optional progress photos in the current browser. There is no account, analytics service, cloud sync or build step.

## First use

1. Open the published HTTPS address. On iPhone, use Safari's **Share → Add to Home Screen**. Launch the installed copy online once so it can cache the app.
2. Open **Settings → Home gym** and check the equipment. The starter setup assumes a 20 kg bar, plate pairs of 20, 20, 10, 5 and 2.5 kg, and a 1 kg dumbbell increment. Enter one number per pair. For example, four 20 kg plates become `20, 20`. The calculator shows the stack for each side, including nearby alternatives when a load is unavailable.
3. Open **Train** to customise the three workouts. The default week has Strength on Monday, Athletic development on Wednesday and Full body on Friday. Each exercise has an editable target and rest time. You can substitute movements, create a custom workout or log an empty session.
4. In **Calendar**, add individual rugby events or choose **Set up a rugby week**. The optional preset offers Monday and Wednesday training and a Saturday match. Alter the days and number of weeks before saving. Moving the standard gym days to Tuesday, Thursday and Friday is a separate choice.
5. Set the date for **Project May**. New profiles use the next 1 May. Bodyweight, protein and calorie targets are optional. Preferences also include light, dark and system themes.

## A training week

- **Today** shows the next lift or a session to resume, a weekly goal, rugby, readiness, recent bests and a holiday countdown. Weekly streaks count weeks meeting the gym goal, with one-week rest adjustments.
- **Train** offers Full, Express and Minimum sessions. Recovery uses up to three eligible upper-body and core movements without prefilling prior weights. Shorter versions leave the saved programme intact.
- **Calendar** combines lifts, club sessions, fixtures and recovery check-ins. Tap a day to move a planned session within the week or mark it for rest. Match proximity and low readiness can prompt easier training. In-season mode also accounts for training days and the day after a match. Suggestions are optional. Rugby load sums minutes × self-rated effort for events with both fields recorded.
- **Progress** includes weekly reports, a 12-week consistency grid, personal bests, exercise charts, working sets by focus and editable history. The estimated one-rep max uses Epley for relevant barbell sets of 2–10 reps and the actual load for singles. These are training estimates.
- **Body** tracks weigh-ins, the seven-day average, optional meals and favourites, goal progress and side-by-side photos. Multiple measurements on one day count as a single daily mean. Nutrition averages use days with logged meals. Photo reminders appear in the app.

## Logging a session

Enter total barbell weight in kilograms. Leave the added weight blank for unweighted pull-ups. Tap the checkmark when a set is complete. Automatic rest uses the exercise timer, which can be extended or dismissed. Timers use the saved end time so they can catch up after the app is backgrounded. Background alerts depend on the browser.

Tap a set number to log reps in reserve (RIR), change its order or mark a warm-up. Exercise options include notes, supersets, substitutions and rest duration. Paired exercises start rest after the round. Finishing keeps checked sets, including warm-ups, and requires at least one working set. Loaded volume excludes warm-ups and doubles reps for per-arm or per-leg sets.

Suggested targets use prior work for the same programme and exercise. The two bench press targets progress independently. The app suggests rep improvements before increasing load and checks last-set effort, available plates and rugby or recovery flags. **Apply** changes unfinished working sets. You can always enter your own numbers.

## Backups and upgrades

**Export a JSON backup before changing devices, updating, resetting or clearing browser data.** Keep it private and confirm the file is saved. The app does not upload it.

- On the first visit in the same browser and site, Athlete HQ copies the previous `athleteHQ_v2` or `athleteHQ_v1` data into IndexedDB. It retains the original keys until an explicit reset. Archived measurements from older versions are preserved for backup compatibility and have no tracking screen.
- After an update, reopen the app online if Settings still shows the previous version. Use the same browser or Home Screen installation where you recorded the data. A different browser, host or installation may have separate storage.
- To transfer data, choose **Settings → Data & backups → Import backup**. Review the counts before confirming. A training backup replaces the log, goals, settings and unfinished session. A backup with embedded photos replaces the local photo collection too. Without photos the existing collection stays intact.
- **Export backup** omits photos by default. Include them explicitly or choose **Export photos** for a separate archive. A photo-only import adds images or updates matching IDs. The browser resizes photos locally. JSON files containing photos can be large and are unencrypted.
- Workout and bodyweight CSV files are for analysis. Use JSON for restoration. If you see a storage or migration warning, keep the original data and check available space before restoring. Close other tabs before editing. The app blocks writes from stale tabs.
- If the code is rolled back, the previous release can see its original browser data. New IndexedDB changes are separate. Retain the old backup and export a current backup before reverting.

## Development

Serve the repository root over local HTTP, then visit [localhost](http://localhost:3000). Opening the HTML file directly will not load the app correctly.

```sh
python3 -m http.server 3000 --bind 127.0.0.1
```

Run the tests with Node.js 22.7 or later.

```sh
node --test tests/*.test.mjs
```

For browser testing, check an interrupted workout, a saved summary, a rugby week, an earlier JSON backup, a photo round trip and an offline reload after service worker installation. Use a disposable browser profile for restore and reset checks.

GitHub Pages can serve the repository root directly. Relative URLs support a project subdirectory. Keep the service worker asset list and cache version in `sw.js` current when changing the application. No server-side storage or API keys are required.
