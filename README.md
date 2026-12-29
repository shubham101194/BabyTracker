# Baby Tracker

One-hand tracker for sleep, poop, feeds, medicine, pumped milk (4 h) and formula (2 h).
No notifications: countdowns and medicine reminders show while the app is open.

## 1. Firebase (shared records)
1. https://console.firebase.google.com > Create a project (Analytics not needed).
2. Build > Firestore Database > Create database > production mode.
3. In the Rules tab, paste `firestore.rules` and Publish.
4. Project settings > Your apps > Web (`</>`) > register, then copy the config into `firebase-config.js`:

       export default { apiKey: "...", authDomain: "...", projectId: "...", appId: "..." };

The config is meant to be public. The family link is the secret: do not post it anywhere.

## 2. GitHub Pages
1. Create a repository and upload every file in this folder.
2. Settings > Pages > Deploy from a branch > main, / (root).

## 3. Phones (Android, Chrome)
1. On the first phone open the Pages URL, then Settings > Copy family link.
2. Send it to the other phone and open it in Chrome.
3. On both: menu (⋮) > Add to Home screen.

## Check the expiry rules
The 2 h / 4 h timers count from preparation or pumping. Guidance is shorter once the baby
has started a bottle. Confirm with your paediatrician.
