# Changelog

What changed in Shiftella for its users, newest first. The same notes, in Czech, English, Slovak and Ukrainian, are at https://shiftella.app/updates and in the app under Announcements → What’s new.

<!-- Generated from the published What’s new posts (npx jiti tools/update-changelog.ts) — do not edit by hand. -->

## 1.17.12 — 2027-01-02

**Get a new team going right on the Dashboard.** When you create an organization, your first rota takes four steps, all in one place.

### New

- The guide for new owners is now all on the Dashboard: name your location and set its opening hours, invite colleagues, tap the days to plan next week, and publish the rota.
- You can plan your colleagues’ shifts right away, before they accept the invitation. You can also invite them later.

### Improved

- The help article “Set up your organization” describes the new steps.

## 1.17.11 — 2026-12-29

**Shiftella is on Google Play.** Get the Android app from the store, and find your way around the website more easily on a phone.

### New

- Shiftella for Android is on Google Play in Czechia and Slovakia. The link is on the website and in the help; on an iPhone the website shows how to add Shiftella to the Home Screen instead.

### Improved

- On a phone the website has one clear menu: every link, the language and the look in one place.

### Fixed

- The page no longer shows through the website’s top bar.

## 1.17.10 — 2026-12-28

**Colleagues’ phone and Telegram.** Add your phone number and Telegram to your profile, so colleagues can reach you easily.

### New

- Your profile has a new Contacts section: phone number and Telegram username. It is optional, and everyone in your organization can see it.
- Employees have a Colleagues page in the menu. One tap calls a colleague or opens a Telegram chat.

### Improved

- Managers see the same contacts in a person’s profile on the Team page.

## 1.17.9 — 2026-12-24

**The menu on iPhone no longer freezes.** A fix for Shiftella added to the iPhone Home Screen.

### Fixed

- With Shiftella added to your iPhone’s Home Screen, the More menu opens right away. Before, the screen could freeze for a few seconds after the tap.
- The time worked on your current shift stays on one line.

## 1.17.8 — 2026-12-24

**Publish each location’s rota on its own.** The button is now right under the rota, and the whole app moves more smoothly.

### New

- Every location with drafts now has a Publish button under its rota. It publishes only that location’s drafts and stays at the bottom of the screen, so you don’t have to scroll up. The button above the rotas still publishes every location at once.
- The app now uses motion to show what changed: lists rearrange smoothly, published shifts are marked one after another in the rota, and a new look opens from where you tap. If your device is set to reduce motion, only gentle fades remain.

### Improved

- On a phone, pull a dialog down to close it.
- Choose the language with one tap in Settings and in the More menu.
- On the web, the Refresh button also loads a new version of the app if one has come out.

### Fixed

- Labels in the bottom bar no longer break on narrow phones.

## 1.17.7 — 2026-12-24

**Errors now reach us on their own.** When the app crashes, we find out without you having to write, and we check that Shiftella is up every five minutes.

### New

- When the app crashes or hits an unexpected error, it sends us an anonymous record so we can fix it. It doesn't include who you are, your organization or your IP address. Details are in the Privacy Policy.

### Improved

- We check the website and the server automatically every five minutes, so we know about an outage sooner.

## 1.17.6 — 2026-12-23

**A note when you're in another time zone.** Two small improvements for travel and new colleagues.

### New

- When your device is set to another time zone than your team, a short note at the top says that shift times are shown in your device's time. Close it with ×.

### Fixed

- The invitation and new-password pages open in the language of the email, unless you've already chosen a language on that device.

## 1.17.5 — 2026-12-22

**Send an invitation again.** Send an unaccepted invitation again with one tap, and dozens of things in the rota, attendance and requests now work more reliably.

### New

- Anyone who hasn't accepted their invitation yet has an “Invited” label in Team and a button to send it again. A fresh link goes out and the old one stops working. An unaccepted invitation lapses on its own after 14 days if that person has no shift on the rota.

### Improved

- Withdrawing a request or availability, removing a venue Wi-Fi network or a leave adjustment, and deleting a role are one tap with Undo instead of a confirmation window.
- Undo after removing a shift from the rota also brings back the employee's confirmation that they saw it.
- Night shifts are no longer ended at midnight. A forgotten shift is closed after 13 hours, ending at the planned end (or after 12 hours of work).
- Vacation over New Year is split between both years in the balances. Half days, home office and business trips no longer remove shifts from the rota.
- CSV exports in Czech, Slovak and Ukrainian use a semicolon and a decimal comma, so Excel opens them correctly. Hours read as “7.5 h”.

### Fixed

- Late arrival alerts also come for back-to-back shifts, and the Activity log lists them per person.
- Large teams see all confirmations, availability and worked hours, not just the first thousand rows.
- A short network outage no longer signs you out, and switching accounts no longer shows the previous account's data.
- Invitations sent from the Android app work, opening hours are right on clock-change days, and Copy month skips archived locations.

## 1.17.4 — 2026-12-22

**Every language at its own address.** Search engines find Shiftella more easily, and you can share a link in the right language.

### New

- Every language has its own address (for example shiftella.app/?lang=uk). This works for the how-tos too, so you can send a colleague a link in the language they read.

### Improved

- On the web, the privacy policy, terms and data processing agreement have a CZ/EN/SK/UA switch and their own name in the browser tab.

### Fixed

- Search engines now see the home page in Czech. Google had stored it in English, so Czech searches hardly found it.

## 1.17.3 — 2026-12-21

**Comparisons that read well on a phone.** Small fixes to the documentation and the link preview.

### Improved

- The link preview for shiftella.app (for example in Telegram or WhatsApp) shows a new picture: a rota that follows Czech labour law.

### Fixed

- Comparison tables in the how-tos show as cards on a phone, so nothing slides off to the side any more.

## 1.17.2 — 2026-12-20

**How-tos you can try out.** New documentation with hands-on examples, a faster website and a complete export of your data.

### New

- Documentation at shiftella.app/docs: how-tos for every feature, tools and guides, in Czech, English, Slovak and Ukrainian.
- In every how-to you can try the feature on sample data; nothing is saved. Each how-to also shows which plans include the feature.
- Free tools: a DPP calculator, public holidays and working-time fund, and a rota template for Excel.

### Improved

- A new home page at shiftella.app.
- The website loads faster, especially on a phone with mobile data.
- Export my data (Settings) on the web now downloads everything we hold about you, including requests, documents, pay rates, leave balances and your Telegram link.

### Fixed

- The tip in the Telegram settings named commands the bot doesn't know. It now shows /shifts, /today and /hours.

## 1.17.1 — 2026-12-19

**Shiftella right inside Telegram.** The Shiftella button in our bot opens your shifts, hours and today's team right inside Telegram.

### New

- The Shiftella button next to the message box in the bot opens the app right inside Telegram: your shifts for the next 14 days with Confirm all, your hours this month and who is on shift today.
- Take an open shift with one tap. Those who decide requests can approve or decline them there, and managers also see today's brief.

## 1.17.0 “Chomutov” — 2026-12-19

**Faces and a smarter Telegram.** Everyone has a picture, open shifts reach people and managers get a morning brief.

### New

- Profile pictures: instead of initials everyone has a hand-drawn face. In your Profile, tap your picture to pick another of 23 faces or upload your photo.
- Pictures show on Home, in the menu, on Team, Timesheets, Requests and the kiosk.
- Telegram speaks Slovak and Ukrainian, like the app's notifications.
- A new open shift reaches everyone who can take it, and in Telegram you take it with “🙋 I'll take it”. The manager learns who took it.
- Morning brief for managers in Telegram at 7:00 (and with /brief): who works today, who is away, unfilled open shifts, forgotten clock-outs and waiting requests.

### Improved

- Home rows are tidier: picture, name and role, the time in a coloured chip. A long role no longer wraps.

### Fixed

- The sign-in page no longer scrolls on phones, and the open-shift card no longer squeezes its title on narrow phones.

## 1.16.4 — 2026-12-16

**Lighter Android app.** The Android app is smaller and scans the kiosk QR code without camera permission.

### Improved

- The Android app is much smaller and downloads faster. It still runs from Android 7, also on devices without a camera.
- In the Android app, Google scans the kiosk pairing QR code, so the app needs no camera permission.

## 1.16.3 — 2026-12-16

**Live kiosk.** The device at the entrance updates at once, and colleagues' profiles open again.

### New

- Try the kiosk in the demo: from the kiosk feature on the website, or in the demo’s kiosk settings. The demo PIN is 1234.

### Improved

- The kiosk shows a clock in, clock out, schedule change or new PIN at once, with no waiting and no refresh.
- The kiosk clock shows seconds when the screen has room.
- The kiosk keeps to the screen: the page no longer scrolls, only a long list of names does. A phone works as the kiosk too, upright or on its side.

### Fixed

- A kiosk added to the iPad Home Screen no longer hides its header under the status bar.
- A colleague's profile opens again from Home, Schedule, Timesheets and the Activity Log instead of “Profile not found”.

## 1.16.2 — 2026-12-16

**What's new, right in the app.** Every update in one place, plus a few fixes.

### New

- Announcements has a new What's new tab: every Shiftella update since 1.0.0 in plain words, newest first. A number on the tab shows what you haven't seen yet.
- Anyone can read it without an account at shiftella.app/updates; it is linked in the website header and footer.
- Tap the version in Settings → About, in the menu or under the sign-in screen to open What's new.

### Improved

- Help has a new article on What's new and an updated kiosk article.

### Fixed

- Going back from the Privacy, Terms and Data processing pages no longer shows the error screen.
- The website header fits on tablets in every language.

## 1.16.1 — 2026-12-15

**Kiosk polish and iPhone fixes.** An easier kiosk set-up and a PIN reminder for everyone who clocks in on a tablet.

### New

- A “Use this tablet as a kiosk” link on the sign-in screen. With the next app update, the Android and iPhone apps can also scan the pairing QR code.
- A reminder on Home to set your kiosk PIN, for everyone listed on a tablet who has no PIN yet.

### Improved

- Your kiosk PIN is now in Settings → Kiosk (it used to be in your profile).
- The kiosk has a refresh button and reloads the list of people every minute, so a PIN set a moment ago works right away.
- You can clock out 1 minute after clocking in (it was 2), and the kiosk explains why when you tap too soon.

### Fixed

- Opening hours on iPhone: the Opens and Closes fields no longer overlap, and an empty field shows --:--.

## 1.16.0 “Hradec” — 2026-12-15

**Czech labour law in the rota.** The rota warns about zákoník práce limits but never stops you from saving or publishing.

### New

- Contract types: HPP, DPP or DPČ for each person.
- Rota warnings: shifts over 12 hours, DPP over 300 hours a year, DPČ over 20 hours a week on average, overtime limits, and a confirmation when you publish shifts at short notice.
- Rota read log: who has opened the published rota and when, with reminders and a CSV export.
- Vacation on DPP and DPČ, counted the way the law sets it.
- Clock-in only on the venue Wi-Fi: optional for each location, with exceptions for people such as couriers. Clocking out from elsewhere still works and is marked in Timesheets.
- Kiosk on a shared tablet at the entrance: everyone clocks in and out with a personal PIN, and the tablet can show who is at work today.

### Improved

- The payroll export (Podklady pro mzdy) adds the contract type, overtime and DPP / DPČ hours since 1 January.
- Plans reworked: Team now grows smoothly with your team, and Free includes push notifications and a read-only hours overview.

### Fixed

- The Team page no longer fails to load, and no text is cut off on small phones.

## 1.15.9 — 2026-12-14

**The demo inside the app.** The demo opens right in the Android and iPhone apps.

### Improved

- The demo opens inside the app instead of an outside browser.
- The demo’s sample texts follow your language.

### Fixed

- The demo bar fits narrow phones.

## 1.15.8 — 2026-12-14

**Fewer sign-up mistakes.** Sign-up catches a mistyped e-mail address.

### New

- Sign-up suggests a fix for a mistyped e-mail domain (“Did you mean …@gmail.com?”).

### Improved

- A sign-up that is never confirmed is removed after 7 days, together with its empty organization.

### Fixed

- The made-up addresses of demo people are no longer shown in the Team list and profiles.

## 1.15.7 — 2026-12-14

**Open the demo from the sign-in screen.** Look around Shiftella without an account.

### New

- An “Open the demo” link on the sign-in screen.

## 1.15.4 — 2026-12-13

**Safer invites and sign-in.** Security improvements you don’t have to do anything about.

### Improved

- Invite links lead only to Shiftella’s own page, and the number of invites in a short time is limited.
- Sign-in with a username is better protected against guessing.

## 1.15.2 — 2026-12-13

**Filter by role and a refresh button.** Find the right people faster and reload the screen with one tap.

### New

- Filter by role on Team, Schedule and Timesheets, including people with no role.
- A refresh button in the header on phones and in the sidebar reloads everything on screen.

### Fixed

- Drop-down menus stay on screen: near the bottom they open upwards and scroll inside dialogs.

## 1.15.1 — 2026-12-12

**Better on phones.** Cards instead of wide tables, and a guided start for new organizations.

### New

- An anonymous count of app opens, with no personal data — described in the privacy policy.

### Improved

- Phones: cards instead of wide tables, nothing slides sideways, and the month picker fits.
- A new organization without a location is guided to add its first one, and staff see why they can’t clock in yet.
- Company details (IČO) are kept in one place.

## 1.15.0 “Gruna” — 2026-12-10

**Ready for paid plans.** Billing is ready for the end of the free beta. Payments stay off during the beta.

### New

- Before you change your plan, you see the exact amount the card will be charged today.
- The payment pages and invoices are in your language.
- E-mails about the trial and about a failed payment.
- Terms of the paid service and a data processing agreement on the website.

### Improved

- Deleting the last account cancels the subscription, so an empty organization is never charged.

## 1.14.11 — 2026-12-10

**Account deletion page.** How to delete your account, explained on one page.

### New

- A page at shiftella.app/delete-account explains how to delete your account in the app or by e-mail.

### Improved

- The Android app is ready for Google Play.

### Fixed

- Phones: the “swipe to end shift” label is no longer hidden under the button.

## 1.14.10 — 2026-11-25

**Clearer Home on phones.** Small fixes on the Home screen.

### Improved

- The greeting spells out the month.

### Fixed

- The shift note and handover cards keep their full titles on phones.

## 1.14.9 — 2026-11-25

**A demo that really works.** Actions in the demo now take effect.

### Fixed

- In the demo, approving a swap or a request, publishing the rota and editing timesheets now really take effect.

## 1.14.8 — 2026-11-25

**Smoother on phones and tablets.** Nothing spills out of its card, and motion is calmer.

### Improved

- Smoother motion: sheets slide up, closing fades out, and the system “reduce motion” setting is respected everywhere.

### Fixed

- Phones and tablets: nothing spills out of its card any more, and icon buttons are compact on small screens.

## 1.14.7 — 2026-11-25

**Demo and privacy fixes.** The demo works every day, and fonts come from our own server.

### Improved

- Fonts are served from shiftella.app, with no requests to Google Fonts.

### Fixed

- The demo works on every day of the month (it was empty late in the month).

## 1.14.6 — 2026-11-25

**Demo link fixed.** A quick fix for the demo link.

### Fixed

- “See the demo” opens the demo again instead of the home page.

## 1.14.5 — 2026-11-25

**Try Shiftella in your browser.** A full demo on a sample café, with nothing stored.

### New

- A demo at shiftella.app/demo: the whole app on a sample café, nothing is stored, and it is wiped when you close the tab.

### Improved

- The language switch reads CZ / EN / SK / UA.
- The setup checklist can be hidden for now or for good.

## 1.14.4 — 2026-11-25

**New link preview.** A fresh picture when you share shiftella.app.

### Improved

- A new preview picture when you share a link to shiftella.app, and a fresh screenshot on the website.

## 1.14.3 — 2026-11-25

**New privacy policy.** A clearer privacy policy in four languages.

### New

- A new privacy policy in Czech, English, Slovak and Ukrainian: who processes which data, for how long, and your rights.

## 1.14.2 — 2026-11-25

**Security update.** Fairer clock-ins and better-protected accounts.

### Improved

- Clock-in and clock-out use the server’s time, so a start time can’t be moved afterwards.
- After too many wrong passwords, sign-in pauses for 15 minutes.
- Passwords must have at least 8 characters.
- Support is at support@shiftella.app everywhere.

## 1.14.1 — 2026-11-25

**iPad fixes.** Small layout fixes on tablets.

### Fixed

- Tablets: the app keeps clear of the iPad status bar.
- Sidebar rows have the same spacing everywhere.

## 1.14.0 “Frýdlant” — 2026-11-25

**Time off, shift notes and payroll.** Leave in hours, handovers between shifts, a payroll export and two new languages.

### New

- Leave: more absence types, vacation balance in hours, part-day requests and náhradní volno for work on public holidays.
- Shift notes and handover: the next person at the location sees your note and marks it read.
- Rota cost: wages and overtime in the schedule before you publish.
- Payroll export (Podklady pro mzdy) to Excel, CSV or Money S3.
- Owner analytics: hours against the plan, labour cost, absences and lateness.
- Employee documents (contracts, health certificates, trainings) with expiry reminders.
- Shift reminders, a morning summary and announcements for chosen locations or roles, with read receipts.
- Demo data: try Shiftella on a filled-in café and remove it with one tap.
- A help centre and “Send feedback” right in the app.
- Slovak and Ukrainian, in the app and on the website.

## 1.13.0 “Ejpovice” — 2026-11-24

**Telegram, calendar and import.** Your shifts in Telegram and in your calendar, and a whole team imported from Excel.

### New

- Telegram bot @shiftella_bot: your shifts, today, hours and announcements, and managers can approve requests. It also sends a copy of every notification.
- Calendar subscription: your published shifts and approved time off in Google, Apple or Outlook Calendar.
- Import members from Excel or CSV, with a preview before anyone is invited.
- A new website at shiftella.app with features, plans and answers to common questions.

## 1.12.0 “Děčín” — 2026-11-22

**Hello, Shiftella.** A new name, a new home and plans.

### New

- A new name, logo and address: shiftella.app.
- Plans: Free, Team and Business, and every new organization can try Business free.

### Improved

- Sign-in: a forgotten-password flow, a clear “confirm your e-mail” step, checks as you type and a Caps Lock warning.
- A new home on our own server in Germany (EU).

## 1.11.0 “Cheb” — 2026-11-07

**Your own roles and shift swaps.** Owners can sign up, roles are yours to define, and every action is on record.

### New

- Owner sign-up: create an account and your organization, and you become its Head Admin.
- Custom roles with any name and colour, and rights per area (rota, timesheets, requests, announcements, team, wages, locations…).
- Shift swaps: offer a shift, a colleague takes it, and a manager approves it.
- New requests: ask for a role, anything else, or file a complaint — anonymously if you like.
- Four eyes: nobody approves their own request.
- Czech rest rules: a warning for less than 11 hours between shifts and more than 6 days in a row.

### Improved

- The Activity Log records every action: clock-ins, rota, requests, swaps, announcements, roles and more.
- Opening hours of a location show in the rota grid, with a flag for shifts outside them.

### Fixed

- My hours no longer scrolls into empty space, and pages open at the top.

## 1.10.0 “Beroun” — 2026-11-06

**A new look and a clear role model.** A fresh design across the app and a set of planning tools for the rota.

### New

- A new, compact glass design on every page, with a matching dark mode.
- Roles: admins plan and decide, managers see the team’s rota, timesheets and requests without changing them.
- Requests in one inbox: approve, or decline with a reason the person sees; you can withdraw your own pending request.
- Shift confirmations, availability (days you can’t work), coverage targets and open shifts to claim.
- Shift templates and a brush to paint shifts in the grid.
- A warning when you plan someone on a public holiday.
- Announcements: post, pin, edit, with a push notification and an unread badge.
- Location settings: opening hours and break.

### Improved

- My hours: a month plan and a chart of hours through the month, compared with last month.
- The phone tab bar depends on your role.

### Fixed

- Dialogs are no longer trapped under blurred panels, and “Start shift” without a location shows a hint again.

## 1.9.0 “Adamov” — 2026-07-05

**The rota.** Plan shifts for the whole month and publish them when they are ready.

### New

- A rota grid (people × days, like a paper rota) and a month calendar for each location.
- Draft and publish: people see only published shifts.
- Copy last month, quick fill for short and long weeks, location letters and an hours total per person.
- Time off: vacation, sick leave and other absence, with requests and approval.
- Notifications when shifts are published or changed, and an alert when someone is late for a shift.
- Exports that look like the screen, and a “next shift” card on Home.
- Optional app lock with Face ID or a fingerprint, a collapsible sidebar and an offline notice.

## 1.8.0 — 2026-07-02

**Push notifications.** Notifications on your phone, and a smoother way to start and end shifts.

### New

- Push notifications for shift changes, account changes and requests, with a switch for each kind in Settings.
- A live “on shift” timer and swipe to end the shift on phones.

### Improved

- Requests redesigned, with Undo after a decision.
- Buttons and texts have better contrast in every colour scheme.

### Fixed

- A manager editing a past shift no longer ends your current one.
- Shifts are grouped by your local month.

## 1.7.5 — 2026-06-27

**Feels like a native app.** Back button, pull to refresh and haptics on phones.

### New

- Pull down on Home to refresh.
- Gentle vibrations when you start or end a shift and pick a location.

### Improved

- The phone’s back button closes an open sheet or dialog first.
- Tables show a calm loading placeholder instead of a spinner.

## 1.7.4 — 2026-06-27

**A new More menu.** Everything on phones in one tidy menu.

### New

- The More menu on phones is grouped into sections, with quick Theme and Language switches.

### Fixed

- Saving your name or username on a phone no longer reloads the app.
- Exports on phones open the share sheet, for PDF, CSV and Excel.
- The app version in Settings is correct.

## 1.7.3 — 2026-06-27

**Search everything.** Jump to any page or location in a second.

### New

- Search with ⌘K / Ctrl K, or the search icon on phones: jump to any page or location.

## 1.7.2 — 2026-06-27

**Phone app polish.** Small things that make the app feel at home on your phone.

### New

- A light and a dark splash screen.

### Improved

- The Android back button and the keyboard behave as you expect.
- Exports can be shared straight from the phone.

### Fixed

- The search field in the admin panel uses normal-sized text.

## 1.7.0 — 2026-06-26

**New navigation and location picker.** A tidier sidebar and a faster way to pick a location.

### New

- The sidebar is grouped into Work, Manage and System.
- A new location picker with recent locations first and search, as a pop-over on computers and a sheet on phones.

### Improved

- Home shows only locations where someone is working right now.

## 1.6.6 — 2026-06-26

**A sidebar with your location.** Your current location and the list of locations right in the sidebar.

### New

- The sidebar shows where you are on shift, and you can clock in or switch location from it.

### Improved

- A more compact sidebar.

## 1.6.5 — 2026-06-26

**Faster loading.** The app starts faster.

### Improved

- The app loads faster and updates download less.

## 1.6.4 — 2026-06-26

**Dates in your language.** Month and day names follow the app language.

### Improved

- Month and weekday names follow the app language everywhere, including exports.
- The clock in the header follows your 12 / 24-hour setting.

## 1.6.3 — 2026-06-26

**Sidebar fixes.** Small fixes in the sidebar.

### Fixed

- Switching the language no longer duplicates an item in the sidebar.
- A long list of locations scrolls properly.

## 1.6.2 — 2026-06-26

**12 / 24-hour time everywhere.** Your time format applies across the app.

### Improved

- The 12 / 24-hour setting applies everywhere: timesheets, overview, activity log, notifications and exports.

## 1.6.1 — 2026-06-26

**The whole app in Czech.** Switch between English and Czech in Settings.

### New

- The whole app is translated into Czech.

## 1.6.0 — 2026-06-26

**Settings and notifications.** Make the app yours, and see what changed in the bell.

### New

- Settings: language, light or dark theme, 12 / 24-hour time, your default clock-in location and colour schemes.
- Notifications in the app (the bell): shift changes and decisions on name changes.
- A person’s profile opens from the board, timesheets and the activity log.

### Improved

- The activity log also records username and name changes.

## 1.5.0 — 2026-06-17

**Made for phones.** A tab bar, bigger buttons and dialogs that fit the screen.

### New

- A bottom tab bar on phones.

### Improved

- Bigger buttons and touch areas.
- Dialogs open as sheets from the bottom and stay above the keyboard.

### Fixed

- Nothing hides under the notch or the browser bar.

## 1.4.0 — 2026-06-17

**Invitations.** Invite your team by e-mail.

### New

- Invite people by e-mail: the invitation shows their name, organization and role.
- Change your username and name in Settings.
- My shifts: your shift history with statistics and charts.

### Improved

- Sign-in with a username is safer.

## 1.3.2 — 2026-03-25

**Admin panel.** Manage employees and locations in one place.

### New

- An admin panel for employees, locations and the organization.

### Fixed

- Shift card colours after a change of location.

## 1.3.0 — 2026-03-24

**Reworked location change.** Changing location during a shift works more reliably.

### Improved

- Changing location during a shift works more reliably, and the app is faster and safer.

## 1.2.3 — 2026-03-11

**Overview of your shifts.** Your shifts and hours on one page.

### New

- The Overview page: your shifts with a date picker and a live duration of the current shift.

## 1.2.2 — 2026-03-05

**Mobile redesign.** Designed for phones first.

### Improved

- The whole app is redesigned for phones first.

### Fixed

- Spacing on iPhone and avatars in dark mode.

## 1.2.1 — 2026-03-05

**Dark mode.** Easy on the eyes at night.

### New

- Dark mode, with smooth transitions.

## 1.1.0 — 2026-03-02

**New dashboard.** A redesigned dashboard and shift cards.

### Improved

- A redesigned dashboard and shift cards.
- Location buttons that work well on phones.

## 1.0.2 — 2026-02-25

**Organizations and live shifts.** Each company sees only its own team, and shifts update live.

### New

- Organizations: each company sees only its own people and shifts.
- Sign in with your username, and log out.
- Shift cards update live, without reloading.

### Fixed

- Names and dates are shown correctly.

## 1.0.0 — 2026-02-23

**The first version.** Clock in at a location and see who is working.

### New

- Pick your location, start and end your shift.
- A board of who is working at each location.
- Works in the browser on a phone and a computer.
