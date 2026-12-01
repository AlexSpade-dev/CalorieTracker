Testing, UAT and Screenshots Guide

This covers the open items: automated tests (Jest), running all tests, the user acceptance test (SUS), real screenshots, and the microphone decision.

1. Automated tests (Jest)

One-time setup (in the project folder):

npx expo install jest-expo jest @types/jest -- --save-dev

Then add these to package.json (they are already in the zip version):

json
"scripts": { "test": "jest", "test:watch": "jest --watch" },
"jest": { "preset": "jest-expo", "testMatch": ["**/__tests__/**/*.test.js"] }

Run: npm test

File in __tests__/	What it checks	Tests
calories.test.js	Daily calorie goal formula: male/female, activity levels, lose/gain/maintain, 1200 and 6000 limits, bad input	11
period.test.js	Day / Week / Month / Year logic: Monday weeks, month lengths and leap years, year lists, the 1900 and 5000 limits	27
xlsxWriter.test.js	Excel file structure (ZIP, CRC, sheets, styles), character escaping, emoji, CSV quoting and formula protection	19
database.test.js	Every table has row level security, admin role cannot be self-assigned, admin functions closed to non-admins, feedback and inquiry rules	12
config.test.js	No microphone permission in the build config; the camera plugin does not bring the microphone	5
foodLookup.test.js	Barcode look-up, food-or-drink detection, pack sizes, nutrition scaling and cleaning of the AI answer	30

Total: 104 tests. They were run once with a stand-in runner (results are in Test_Results.xlsx, sheet Automated (Jest)) and checked by breaking the code on purpose to make sure the tests fail when they should. Run npm test yourself to confirm with real Jest. If a result differs, update the sheet.

What these do not cover: screens and buttons, Supabase over the network, and phone behaviour. Those are the manual tests below.

2. Running all the tests

Open Test_Results.xlsx:

Manual Tests has 55 test cases, each starting as Pending. Follow the Steps, compare with the Expected result, then set the Status to Pass, Fail or Blocked. Add Tester, Date and notes.
Summary updates automatically.
Use a separate test account, a second account for the security tests, and demo-data.sql so Analytics has data.

A test only counts as Pass if you ran it and it matched. Nobody else can fill this in for you, so the Pending results stay until you run them.

3. User acceptance test with SUS (20 to 30 students)

Use SUS_UAT_Kit.xlsx (sheets: Instructions, Questionnaire, Tasks, Task Results, SUS Responses, Results).

Plan

Recruit 20 to 30 students. Aim for about 25 so you still have 20 if some drop out. Participation is voluntary and anonymous (P01, P02, ...).
Each session is about 20 minutes: short briefing, the 9 tasks, then the 10-question SUS form.
Do not coach. Help only if someone is stuck for more than 2 minutes, and then mark that task as not completed unaided.
Type the answers into SUS Responses. The score per person and the Results sheet are automatic.

Pass condition: at least 20 completed questionnaires and a mean SUS of 70 or higher. The Results sheet shows PASS or NOT YET and also the median, spread, the share of people scoring 70+, and task completion.

If the mean is below 70: report it honestly, fix the problems seen in the tasks and comments, and test again. A truthful 66 is a better result than an invented 72.

Sentence you can adapt for the report: "A user acceptance test was held with N students. Participants completed nine tasks and then the System Usability Scale. The mean SUS score was X (SD Y), with Z% of participants scoring 70 or higher."

4. Real screenshots

See SCREENSHOT_CHECKLIST.md for the list of screens, how to reach each one and the file names. Screenshots must come from the running app, so they have to be captured on your side. Use demo-data.sql on a test account so the screens are populated, and say in the report that sample data was used.

5. Microphone permission: decision

Decision: remove it. The app never records audio. expo-audio is only used to play a short chime for notifications, which needs no microphone permission. The "AI Voice Log" tile in Quick Add had no function behind it.

What was changed:

app.json: removed the old permissions list (it asked for RECORD_AUDIO twice, plus background-playback permissions that are not needed), added the same permissions to blockedPermissions, and set the audio plugin to "microphonePermission": false.
Quick Add: the Scan Barcode and AI Voice Log tiles were first greyed out as "Coming soon". They are now implemented (see SCAN_VOICE_SETUP.md).
config.test.js checks this automatically.

Why this is the better choice: asking for a permission the app does not use is poor privacy practice, can raise questions in store review, and the documentation already says to remove it. Update: AI Voice Log is now built without the microphone permission: desktop browsers use the browser's own speech recognition, and phones use the keyboard's dictation key. If you later want an in-app microphone button on phones, that needs the microphone permission back and a clear explanation shown to the user.

Note: permissions are only applied in a native build (EAS build or expo run:android). They do not show in Expo Go or on web, so verify in a real build: Settings > Apps > CalorieTracker > Permissions should not list Microphone.

6. Final checklist
[ ] npm test passes with real Jest
[ ] All 55 manual tests changed from Pending to Pass/Fail, failures fixed and re-run
[ ] 20 to 30 students completed the SUS; mean is 70 or higher
[ ] Real screenshots captured and inserted in the UI section
[ ] Microphone removed in a real build and the documentation states voice input as future work