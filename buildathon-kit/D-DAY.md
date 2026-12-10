# D-Day runbook - 10 Dec GTM Buildathon

Rubric: 30 works live / 25 fit / 20 GTM thinking / 15 real proof / 10 clear demo.
Hard deadline is the **4:15 PM mentor demo** (top teams go to the final). Build for 4:15.

## A. The ONLY things that need you (everything else is prepared)

Tonight / tomorrow (9 Dec):
1. **Team**: fix 2-3 people, assign roles (Builder = you + Claude Code; GTM & proof; demo & polish). Submit the Google form **before end of day 9 Dec**.
2. **Keys** (accounts are yours to create; never paste keys into chat): Exa, YouTube Data API, Gemini (you already have one in jarvis - put a copy in `buildathon-kit/.env`). Optional by company: Apify, Hunter; voice: ElevenLabs or Vapi; SBL: free trial + API token if the organizers allow.
3. Run `npm run check-keys` once keys are in. Anything FAIL - tell Claude the name of the service, not the key.
4. **Dry run** (strongly recommended, 4 hours, evening of the 9th): follow `DRYRUN.md`. This is the single best use of your time.
5. Pack: charger, phone hotspot (test it), headphones + mic, a second device for the backup video.
6. Sleep.

Morning of the 10th:
- Open Claude Code in this folder. Check `npm test` passes and `npm run check-keys` is green.
- At kickoff, take notes in the founders' exact words. Paste the problem statement to Claude with the company name, e.g. "SBL problem: <paste>". The matching skill (`buildathon-sbl`, `buildathon-revrag`, `buildathon-magicroll`) triggers and produces the Scope Card.

## A2. How the build goes (Claude does this part)

1. You paste "<company> problem: ...". Claude writes the Scope Card + proof plan (matching skill).
2. Claude copies the kit to a fresh repo, runs `npm test` + `npm run check-keys`.
3. Claude writes ONE workflow file for your problem on top of the existing backend, agent loops and frontend, and runs it in the UI on real inputs.
4. You pick the demo inputs, check outputs with your own eyes, and own the pitch. Claude builds the proof run and the README numbers.
Rehearse this exact flow with `npm run dev:mock` tonight if you want to see the UI before the day.

## B. Choosing between problems (fill during kickoff, 10 minutes)

Score 1-5, multiply by weight. Pick the highest. Ties go to the one with real data you can get today.

| Question | Weight | SBL | Revrag | MagicRoll |
|---|---|---|---|---|
| Can we get REAL data for it within 30 min? | 4 | | | |
| Do we already own a head start (repos/skills)? | 3 | | | |
| Is there a 60-second wow moment for a judge? | 3 | | | |
| Can we produce a measurable proof by 3:30? | 4 | | | |
| Is it likely to be a crowded pick (5 = unlikely)? | 2 | | | |
| Do we understand the founder's pain in their words? | 3 | | | |

Head-start reminder: SBL (3 repos + API/MCP angle) > Revrag (voice stack + CFO engine) > MagicRoll (no own video code).

## C. Timeline (build window 12:00-4:15)

- 11:00-12:00 Kickoff. Capture words. Ask the 3 questions from the skill. Fill the Scope Card.
- 12:00-12:30 Repo from this kit, keys, 5 real examples through search. **Write the proof plan now.**
- 12:30-1:30 Core pipeline on 5 real examples end to end. Cache everything.
- 1:30 Mentor: show something that RUNS. Ask the one question that most changes the build.
- 1:30-2:30 Scale to 50-200 + critic + thin UI (`ui/index.html` is a starting point).
- 2:30-3:30 Proof run. Fix the top 3 failure categories. Record backup video.
- 3:30 **FEATURE FREEZE.** Polish, README with Scope Card + numbers + limits.
- 4:00-4:15 Rehearse twice. Test on hotspot. `OFFLINE=1` full run.
- 4:15 Demo to mentor. If finalist: retune to the founders' words; one mentor-requested feature if < 45 min.
- 6:00 Founder demo. 7:15 Winners.

## D. The 3-minute demo (all companies)

1. 0:00-0:15 Problem in the founder's words + the number you move.
2. 0:15-1:45 Live run on an input the judge supplies. Evidence click-through.
3. 1:45-2:15 Proof: ONE big number, the method in a line, the limitation in a line.
4. 2:15-2:45 GTM: who uses it Monday, what it replaces, cost per output (real token + API cost), how it plugs into their stack.
5. 2:45-3:00 The ask (pilot on their next 50 accounts / their next ICP).
Backup: recorded run. Say "here is the recorded run" without apology.

Say in the first 30 seconds: "we reused our own scoring/critic modules; the app was built today."

## E. Do-not list

- No LinkedIn automation or sending to strangers. Drafts + approve queue only.
- No real calls to strangers; no real PAN/Aadhaar/OTP anywhere.
- Do not download or republish other people's videos; use embeds with start/end, official captions, or footage you own.
- No invented companies, customers, or numbers. Synthetic data is labeled and never used as proof.
- No auth, billing, or settings pages.
- Do not claim `sellbird`, `sales-followup-agent-upstream` or `hyperframes` as yours (third-party code).

## F. If something breaks

| Symptom | Fix |
|---|---|
| LLM returns bad JSON | `llmJson` already repairs once; tighten the schema; shorten the prompt |
| API quota / rate limit | `OFFLINE=1` with warm cache; fewer rows, better rows |
| Judge's input is not cached | Run live for that one input only; if it fails show the cached ones |
| Wifi dies | Hotspot; then `OFFLINE=1` |
| Teammate stuck on UI | Ship table + CSV; the engine is 30 points, the UI is 10 |
| Running out of time | Cut scope, never proof. A smaller slice with a real number beats a bigger slice with none |
