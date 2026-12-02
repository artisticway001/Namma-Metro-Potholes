# Namma Metro & Potholes

A 2–4 player online Snakes & Ladders variant. Plain static files (`index.html`, `style.css`, `game.js`), no build step. Multiplayer runs on Firebase Realtime Database.

## Setup

1. **Create a Firebase project** at https://console.firebase.google.com (Analytics not needed). Then add a Web app (`</>` icon) and copy its config.
2. **Enable Realtime Database**: Build > Realtime Database > Create database > start in **test mode**.
3. **Paste the config** into the `firebaseConfig` object at the top of `game.js`. Make sure `databaseURL` is included (it is shown on the Realtime Database page).
4. **Deploy on Vercel**: push this folder to a Git repo and import it at https://vercel.com/new (Framework: *Other*, no build command, no output directory), or run `npx vercel --prod` inside the folder.

To test locally, serve the folder with any static server, for example `npx serve` (ES modules do not load from `file://`).

## Notes

- Test mode rules expire after 30 days. Before then, update the database rules (for example, restrict writes to `rooms/$code` paths) or the game will stop working.
- Moves use Firebase transactions, so two clients cannot move at once, and only the current player can roll.
- Anyone with the room link can join while the room is in the lobby. Players are identified by an id stored in the browser, so a refresh rejoins automatically.
