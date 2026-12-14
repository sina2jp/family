# Grammar & Spelling Quest

A calm, adventure-themed spelling and grammar app for a 4th grader, with Grade 3 foundations and a Grade 5 stretch
(Common Core / California ELA Language standards L.3.1–3.2, L.4.1–4.3, L.5.1–5.2). It is the fifth family app and
follows the same rules as Math Arena, Language Quest, Code Quest and Music Quest.

## For grown-ups: the short version
- **Home has three big buttons:** **Today**, **Review** and **Play**. The top bar is the same in every family app:
  ← · title · ⏱ Today chip · 🎁 🪙 his tokens · ⚙ grown-ups.
- **Today (about 15 minutes)** is one path. A short story beat opens it. Then come a warm-up on his missed words,
  today's spelling step, one grammar mini-lesson, and a "Done for today" celebration with the tokens he earned and a
  "Next up" link to the next app in the family plan.
  - **Spelling, by weekday:** Monday is the pretest. Tuesday to Thursday he practices only the words he missed.
    Friday is the posttest (80% graduates the list). A missed day catches up on its own, and there is never more than
    one test a day.
  - **Grammar:** a new skill starts with a quick check (he can test out). Then comes a short picture-first lesson,
    "Fix the sign" practice with hints, and the 5-question check (4 right with no hints; one question in a new
    context and one "explain why"). A miss means the skill is taught another way, and a fresh check comes the next day.
- **Review** holds the memory checks that are due (after 1, 3 and 7 days, which lead to Mastered) and his missed words.
- **Play** is **Hookshot Speller** with this week's words. Its **▶ Play / 👀 Watch demo** toggle keeps his place, and the
  demo never earns anything. Play time counts toward tokens only after that day's Today is done.
- **Tokens are the only reward:** every 10 minutes of learning in any family app = 1 🪙, up to 6 a day, spent on your
  reward list (his tokens and tickets live in the family wallet). There are no shards, rupees, Market, cosmetics or
  Secret Treasures any more. Wallet 1.5 turns his saved shards and rupees into tokens once.
- **Level:** Grade 4 by default. The placement check on the first day can route him to Grade 3 foundations or the
  Grade 5 stretch; you can change it in the grown-ups corner.
- **Help, never a dead end:** 💡 hint → a narrower hint → after 2 tries the answer appears with its reason. Feedback is
  always kind. **🔊** reads any card aloud and lights up each word as it is read.

## Grown-ups corner (⚙, family PIN)
- **Who's playing:** the Grown-up player (your own run of the same simple app, every level open; it never earns and
  never touches his progress). "Back to …" is one tap. Grown-up progress is saved on this device only.
- **School list:** paste his school spelling list (one word per line or comma-separated; "word - sentence" keeps your
  sentence). It becomes this week's list.
- **Mastery:** every grammar skill and spelling list with its status, checks and memory checks; confirm or unlock review.
- **Missed words** and his past quick writes. **Paper test:** prints his answer sheet and your word list.
- **Rewards:** your reward list and his tickets (family wallet). **Settings:** look (Hyrule / Starlit Grove), reading
  font (Standard, Easy-read, OpenDyslexic), read-aloud, voice, sound, motion, keyboard, level and the placement check,
  PIN, reset (keeps a copy). **Backup:** Family Sync and a backup code you can save and restore.

## What changed in this version (simplification)
His screens now show only Today, Review and Play. Spelling Bee, dictionary skills, quick writes, Grammar Gauntlet,
Goron Word Forge, temple bosses, the old doors and More, the Market and the Secret Treasures are off his screens. Their
code stays in the source behind one switch (`GQ.FEATURES.simple`), and none of his data was deleted: progress,
mastery, missed words, quick writes and history carry over on the same keys.

## Family modules
`family-wallet.js` 1.5.0 (tokens only) and `family-sync.js` 1.3.3 are the shared files, unchanged (sha256 pinned in
`tools/build.mjs`; swap both files and the two pins for a newer version). App id `grammar`; this app's own keys
use the prefix `grammarQuest.` (`grammarQuest.v1` progress — synced; `grammarQuest.pin.v1`, `grammarQuest.archive.v1`
local). The grown-up player's copy is `grammarQuest.v1@gp` (local only). Other apps' keys are never touched.

## Content
1,500 spelling words in 75 weekly lists (25 per grade), each with a pattern tag, a kid-friendly definition, a
kid-safe sentence, syllables and an origin for Spelling Bee mode; 935 grammar items in 41 skills, each with an
explanation and hints. Painted pictures for about 290 everyday words appear on word cards, rule cards, lesson
stories and questions. Every answer key was checked twice: by code (word in sentence, syllables, patterns, word
parts, tokens, kid-safety) and by an independent AI model from a different model family that solved every grammar
item without seeing the key and reviewed every spelling entry; each flag was fixed, replaced, or kept with a written
reason, then everything was checked again (record: `content/CHECK.json`). Content lives in `content/` as JSON.

## Technical
- Static site: GitHub Pages, a local folder (file://) or offline (service worker on http/https: fresh precache with
  `cache: 'reload'`, network-first `index.html` / `app.js` / `app.css`, versioned cache name). No eval. CSP like the
  sibling apps; `connect-src` allows Family Sync (script.google.com, script.googleusercontent.com).
- Files: `index.html`, `app.js`, `app.css`, `data.js` (content), `games.js`, `kit.js` (shared Hyrule kit),
  `art-N.js` (images), `audio-N.js` (recorded words and sentences, loaded on demand), the two family modules,
  `sw.js`, `manifest.webmanifest`, `icon-256.webp`, `source.zip` (everything needed to rebuild), `SHA256SUMS`.
- Build: `python3 tools/sync_content.py && python3 tools/prep_art.py && python3 tools/tts.py && node tools/build.mjs`
  (`GQ_FULL=1` also bundles the two dropped games and the boss art).
- Tests (headless Chromium via playwright-core + @sparticuz/chromium): `tests/smoke.mjs`, `tests/walk.mjs`,
  `tests/preview.mjs` and the others listed in `tests/`.
- Theme: fan art inspired by The Legend of Zelda: Ocarina of Time; not affiliated with or endorsed by Nintendo.
  The original "Starlit Grove" look (hero Wren, firefly Glim) uses no game names.
