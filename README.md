# Athlete HQ

A standalone, mobile-friendly training tracker for the 3-day rugby strength and physique programme. No ADA integration, accounts, or external services.

## Run locally
Open `index.html` in a browser. For installable/offline PWA behaviour, publish the folder on a static HTTPS host such as GitHub Pages.

## Publish with GitHub Pages
1. Extract the ZIP.
2. Upload `index.html`, `manifest.json`, and `sw.js` to the root of your GitHub repository.
3. In the repository, open **Settings → Pages**.
4. Under **Build and deployment**, choose **Deploy from a branch**, select your main branch and `/ (root)`, then Save.
5. Wait for GitHub Pages to publish. Open the generated HTTPS URL in Safari on iPhone.
6. Tap **Share → Add to Home Screen**.

## Data and privacy
Workout logs and measurements are stored in browser local storage on the current device. They are not synced to a server. Use **Settings → Export backup** regularly. Import a backup on another device to restore it. CSV export includes workout set data.

## Included features
- 3-day plan with exercise targets and coaching notes
- Set-by-set workout logging (load, reps, completion)
- Workout history and deletion
- Bodyweight and waist logs with trend charts
- Best logged weighted sets
- JSON backup/restore and workout CSV export
- Installable PWA shell with basic offline caching
