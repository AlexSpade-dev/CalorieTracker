Scan Barcode and AI Voice Log: setup and testing

Both tools live in Log tab > Add > Quick Log Entry. Each one ends by adding a normal meal to the daily log (with calories and macros), so charts, Meal History and exports pick it up automatically.

What each tool does

Scan Barcode

Scan a packaged food with the phone camera (in the browser, type the number under the barcode instead).
The app looks the product up in Open Food Facts, a free food database. No account or key is needed.
The app works out whether it is a food or a drink from the product's categories in the database. Food is measured in grams, drinks in milliliters (ml), with quick buttons that fit (for example 1 serving, whole bottle or can, 250 / 330 / 500 ml for drinks). A DRINK or FOOD badge shows what it decided.
If the guess is wrong, tap Food (grams) or Drink (ml) to switch the unit.
Pick how much you had, choose the meal, tap Add to Daily Log. The log entry includes the amount, for example "Coca-Cola - 330 ml".

AI Voice Log

Say or type what you ate, for example "2 eggs and a slice of toast with coffee".
A small Supabase function asks an AI model to split it into foods and estimate portions, calories and macros.
You can change each calorie number or remove an item, then add it as one meal.

How you "say" it: on desktop Chrome or Edge there is a Tap and speak button. On a phone, tap the microphone key on the keyboard to dictate. Because of this the app still asks for no microphone permission, which matches the earlier decision to remove it.

Setup
1. Barcode scanning (about 5 minutes)
Copy the new files into the project (list at the end).
In the terminal run: npx expo install expo-camera
Web works without it. The phone needs it.
Expo Go: nothing more to do.
Development build: rebuild it once (eas build --platform android --profile development) because a new native module was added.
Try these well-known barcodes in the type-the-number box: 3017620422003 (Nutella) and 5449000000996 (Coca-Cola). Popular products are normally found. Smaller local products may not be in the database yet, and the app then tells you so.
2. AI Voice Log (about 15 minutes)

This needs an AI key. The key is stored in Supabase and never inside the app.

Create an account at console.anthropic.com, add a small amount of credit and create an API key. Set a monthly spend limit there. Each voice entry costs a fraction of a cent.
Open your Supabase project, go to Edge Functions > Deploy a new function (the dashboard editor).
Name it exactly parse-meal, paste in the whole contents of supabase/functions/parse-meal/index.ts, and click Deploy.
Keep Verify JWT turned on for this function. Only signed-in users can use it.
Go to Edge Functions > Secrets and add a secret named ANTHROPIC_API_KEY with your key as the value.
In the app, log in with a real account (the demo account is not signed in, so it cannot use this), open AI Voice Log and try a sentence.

If the app says "not set up yet", the function name is not exactly parse-meal or it is not deployed.

Manual test cases (add these to Test_Results.xlsx)

The old test LOG-12 ("Placeholder tiles ... Coming soon") no longer applies. Replace it with the cases below.

ID	Test case	Steps	Expected result
SCAN-01	Look up a known product	Quick Add > Scan Barcode > type 3017620422003 > Look Up	Product name and calories per 100 g are shown
SCAN-02	Add a scanned product	Set 30 g, choose Snack, Add to Daily Log	Meal appears in the log with scaled calories and macros
SCAN-03	Unknown barcode	Type 1234567890128	A clear "not in the database" message; nothing is added
SCAN-04	Invalid number	Type 5 digits	Look Up stays disabled
SCAN-07	A drink is detected	Type 5449000000996 (Coca-Cola)	Badge says DRINK; amounts are in ml; a bottle/can button appears
SCAN-08	A food is detected	Type 3017620422003 (Nutella)	Badge says FOOD; amounts are in grams
SCAN-09	Switch the unit	On a scanned drink tap "Food (grams)"	Labels and quick buttons change to grams; tap "Drink (ml)" to go back
SCAN-10	Drink amount	Scan a drink, tap 250 ml, Add to Daily Log	Calories are scaled to 250 ml and the log entry name ends with "- 250 ml"
SCAN-11	Zero-calorie drink	Scan a plain water or a zero-sugar drink	A "no calories" note is shown and Add stays disabled
SCAN-05	Camera scan (phone)	Allow the camera and point it at a real barcode	Product is found without typing
SCAN-06	Camera permission denied (phone)	Deny the camera	A message with Allow / Open settings; typing still works
VOICE-01	Estimate from text	AI Voice Log > type "2 eggs and a slice of toast" > Estimate Calories	Two foods with plausible calories
VOICE-02	Edit before adding	Change one calorie value, remove one item	The total updates
VOICE-03	Add to log	Choose a meal > Add to Daily Log	One meal entry with the combined calories
VOICE-04	Not food	Type "what is the weather"	"I could not find any food" message
VOICE-05	Not signed in	Use the demo account	"Sign in to use AI Voice Log" message
VOICE-06	Speech (desktop Chrome)	Tap and speak	Spoken words appear in the box
PRV-02	No microphone permission	Android build > App info > Permissions	Camera is listed, microphone is not
Limits to be honest about
Food-or-drink detection uses the database's categories. A few products are filed under the wrong category, which is why you can switch the unit by hand.
Barcode data comes from a community database. Coverage of local (for example Philippine) products varies, and values can be wrong or incomplete.
AI calories are estimates. Portions are guessed when you do not say them. The screen tells the user to check the numbers.
In a web browser the camera cannot read food barcodes, so typing the number is the web way.
The text of a voice entry is sent to an AI service. Mention this in your privacy section.
This was written and checked in code only. The camera, the AI function and speech recognition have not been run on a device, so the test cases above are how you confirm them.
Files added or changed
File	Where it goes
foodLookup.js	src/lib/ (new)
CameraScanner.native.js, CameraScanner.web.js	src/components/ (new)
ScanBarcode.js, VoiceLog.js	src/screens/ (new)
Dialogs.js	src/screens/ (replace)
app.json	project root (replace)
index.ts	supabase/functions/parse-meal/ (new folders)
foodLookup.test.js, config.test.js	__tests__/ (new / replace)