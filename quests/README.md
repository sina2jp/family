# Quest Hub

The family's front door at `/family/quests/`: sign in, pick a quest, and see each person's goals.

- **Sign in:** Google (when a client ID is saved under People) or by choosing a name. A grown-up on the kid's laptop also types the family PIN; the quests then open as the Grown-up player. Switching person gives the laptop back to the kid.
- **Kid:** the next goal, today's plan with one Continue button, and all six quests.
- **Grown-up:** per goal (contest, evaluation, performance, league) what is going well and up to three things to practice, with "Copy for the tutor". Finished goals move to Achievements with their result.
- **Data:** it only reads the apps' saved progress. Its own settings are `familyApps.people.v1` and `familyApps.goals.v1` (grown-up settings in the family store) and `familyApps.gp.<id>.v1` (a grown-up's own minutes). The sign-in session (`familyApps.questSession.v1`) stays on the device. No names, emails or keys are in this code.

Files: `index.html`, `boot.js`, `app.js`, `app.css`, `insights.js` (pure readers), `quest-index.js` (skill and unit names, generated from the apps' own content), `manifest.webmanifest`, two icons. It loads `../family-wallet.js` and `../family-sync.js` unchanged.
