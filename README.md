# Athlete HQ

An installable, iPhone-first training app for a three-day home gym programme and rugby schedule. Athlete HQ runs on a static host. Workouts, measurements and check-ins are stored in the browser.

## Run locally

Serve the repository over HTTP and open http://localhost:3000.

```sh
python3 -m http.server 3000 --bind 0.0.0.0
```

JavaScript modules and service workers need a served origin. Self-hosted assets keep the app usable offline after the first successful load.

## Use Athlete HQ

- **Home** shows a recommended workout, training consistency, the weekly chart, bodyweight, readiness, personal records, rugby and the holiday countdown.
- **Train** starts the default Strength, Athletic development and Full body sessions. Edit a workout to change its day, setup, exercises and targets. Use the exercise library or add your own. The first schedule uses Monday, Wednesday and Friday.
- **During a workout**, tap the checkmark to complete a set and start rest. Tap the set number for move and remove controls. The exercise menu offers rest adjustments, substitutions and ordering. The active workout survives reloads. Finishing saves completed sets to workout history.
- **Progress** shows session counts and loaded volume by week, previous sessions and personal records. A training streak counts consecutive weeks that meet the current number of scheduled sessions. Volume doubles the repetitions for sets logged per arm or leg. Timed and bodyweight sets are tracked separately.
- **Body** logs weight and waist measurements and recovery check-ins. The seven-day average weights each day with a measurement equally. Readiness is calculated from today's self-reported sleep quality, energy and soreness.
- **Settings** changes theme and rest preferences, manages the holiday date and rugby schedule, and exports workout CSV or a full JSON backup. The initial holiday target is the next 1 May.

## Install on iPhone

Deploy the repository root to a static HTTPS host. With GitHub Pages, select **Deploy from a branch** and choose the repository root. Open the published URL in Safari and select **Share → Add to Home Screen**.

## Upgrading from Athlete HQ 1.0

Open the new version on the same origin and in the same browser to see the old workouts, weight and waist measurements. On another origin or device, export a JSON backup from the old version and import it in **Settings → Data & backups**. Both versions use device-local storage. Back up your data before resetting the browser or switching devices.

## Checks

Run the data model checks with Node.js 22 or later.

```sh
node --test tests/*.test.mjs
```
