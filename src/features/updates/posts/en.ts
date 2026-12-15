import { f, i, n, type UpdateTexts } from './types';

/** What's new — English. Same versions and item order as every other language. */
export const POSTS: UpdateTexts = {
    '1.16.1': {
        title: 'Kiosk polish and iPhone fixes',
        summary: 'An easier kiosk set-up and a PIN reminder for everyone who clocks in on a tablet.',
        items: [
            n('A “Use this tablet as a kiosk” link on the sign-in screen. With the next app update, the Android and iPhone apps can also scan the pairing QR code.'),
            n('A reminder on Home to set your kiosk PIN, for everyone listed on a tablet who has no PIN yet.'),
            i('Your kiosk PIN is now in Settings → Kiosk (it used to be in your profile).'),
            i('The kiosk has a refresh button and reloads the list of people every minute, so a PIN set a moment ago works right away.'),
            i('You can clock out 1 minute after clocking in (it was 2), and the kiosk explains why when you tap too soon.'),
            f('Opening hours on iPhone: the Opens and Closes fields no longer overlap, and an empty field shows --:--.'),
        ],
    },
    '1.16.0': {
        title: 'Czech labour law in the rota',
        summary: 'The rota warns about zákoník práce limits but never stops you from saving or publishing.',
        items: [
            n('Contract types: HPP, DPP or DPČ for each person.'),
            n('Rota warnings: shifts over 12 hours, DPP over 300 hours a year, DPČ over 20 hours a week on average, overtime limits, and a confirmation when you publish shifts at short notice.'),
            n('Rota read log: who has opened the published rota and when, with reminders and a CSV export.'),
            n('Vacation on DPP and DPČ, counted the way the law sets it.'),
            n('Clock-in only on the venue Wi-Fi: optional for each location, with exceptions for people such as couriers. Clocking out from elsewhere still works and is marked in Timesheets.'),
            n('Kiosk on a shared tablet at the entrance: everyone clocks in and out with a personal PIN, and the tablet can show who is at work today.'),
            i('The payroll export (Podklady pro mzdy) adds the contract type, overtime and DPP / DPČ hours since 1 January.'),
            i('Plans reworked: Team now grows smoothly with your team, and Free includes push notifications and a read-only hours overview.'),
            f('The Team page no longer fails to load, and no text is cut off on small phones.'),
        ],
    },
    '1.15.9': {
        title: 'The demo inside the app',
        summary: 'The demo opens right in the Android and iPhone apps.',
        items: [
            i('The demo opens inside the app instead of an outside browser.'),
            i('The demo’s sample texts follow your language.'),
            f('The demo bar fits narrow phones.'),
        ],
    },
    '1.15.8': {
        title: 'Fewer sign-up mistakes',
        summary: 'Sign-up catches a mistyped e-mail address.',
        items: [
            n('Sign-up suggests a fix for a mistyped e-mail domain (“Did you mean …@gmail.com?”).'),
            i('A sign-up that is never confirmed is removed after 7 days, together with its empty organization.'),
            f('The made-up addresses of demo people are no longer shown in the Team list and profiles.'),
        ],
    },
    '1.15.7': {
        title: 'Open the demo from the sign-in screen',
        summary: 'Look around Shiftella without an account.',
        items: [n('An “Open the demo” link on the sign-in screen.')],
    },
    '1.15.4': {
        title: 'Safer invites and sign-in',
        summary: 'Security improvements you don’t have to do anything about.',
        items: [
            i('Invite links lead only to Shiftella’s own page, and the number of invites in a short time is limited.'),
            i('Sign-in with a username is better protected against guessing.'),
        ],
    },
    '1.15.2': {
        title: 'Filter by role and a refresh button',
        summary: 'Find the right people faster and reload the screen with one tap.',
        items: [
            n('Filter by role on Team, Schedule and Timesheets, including people with no role.'),
            n('A refresh button in the header on phones and in the sidebar reloads everything on screen.'),
            f('Drop-down menus stay on screen: near the bottom they open upwards and scroll inside dialogs.'),
        ],
    },
    '1.15.1': {
        title: 'Better on phones',
        summary: 'Cards instead of wide tables, and a guided start for new organizations.',
        items: [
            i('Phones: cards instead of wide tables, nothing slides sideways, and the month picker fits.'),
            i('A new organization without a location is guided to add its first one, and staff see why they can’t clock in yet.'),
            i('Company details (IČO) are kept in one place.'),
            n('An anonymous count of app opens, with no personal data — described in the privacy policy.'),
        ],
    },
    '1.15.0': {
        title: 'Ready for paid plans',
        summary: 'Billing is ready for the end of the free beta. Payments stay off during the beta.',
        items: [
            n('Before you change your plan, you see the exact amount the card will be charged today.'),
            n('The payment pages and invoices are in your language.'),
            n('E-mails about the trial and about a failed payment.'),
            n('Terms of the paid service and a data processing agreement on the website.'),
            i('Deleting the last account cancels the subscription, so an empty organization is never charged.'),
        ],
    },
    '1.14.11': {
        title: 'Account deletion page',
        summary: 'How to delete your account, explained on one page.',
        items: [
            n('A page at shiftella.app/delete-account explains how to delete your account in the app or by e-mail.'),
            i('The Android app is ready for Google Play.'),
            f('Phones: the “swipe to end shift” label is no longer hidden under the button.'),
        ],
    },
    '1.14.10': {
        title: 'Clearer Home on phones',
        summary: 'Small fixes on the Home screen.',
        items: [
            f('The shift note and handover cards keep their full titles on phones.'),
            i('The greeting spells out the month.'),
        ],
    },
    '1.14.9': {
        title: 'A demo that really works',
        summary: 'Actions in the demo now take effect.',
        items: [f('In the demo, approving a swap or a request, publishing the rota and editing timesheets now really take effect.')],
    },
    '1.14.8': {
        title: 'Smoother on phones and tablets',
        summary: 'Nothing spills out of its card, and motion is calmer.',
        items: [
            f('Phones and tablets: nothing spills out of its card any more, and icon buttons are compact on small screens.'),
            i('Smoother motion: sheets slide up, closing fades out, and the system “reduce motion” setting is respected everywhere.'),
        ],
    },
    '1.14.7': {
        title: 'Demo and privacy fixes',
        summary: 'The demo works every day, and fonts come from our own server.',
        items: [
            f('The demo works on every day of the month (it was empty late in the month).'),
            i('Fonts are served from shiftella.app, with no requests to Google Fonts.'),
        ],
    },
    '1.14.6': {
        title: 'Demo link fixed',
        summary: 'A quick fix for the demo link.',
        items: [f('“See the demo” opens the demo again instead of the home page.')],
    },
    '1.14.5': {
        title: 'Try Shiftella in your browser',
        summary: 'A full demo on a sample café, with nothing stored.',
        items: [
            n('A demo at shiftella.app/demo: the whole app on a sample café, nothing is stored, and it is wiped when you close the tab.'),
            i('The language switch reads CZ / EN / SK / UA.'),
            i('The setup checklist can be hidden for now or for good.'),
        ],
    },
    '1.14.4': {
        title: 'New link preview',
        summary: 'A fresh picture when you share shiftella.app.',
        items: [i('A new preview picture when you share a link to shiftella.app, and a fresh screenshot on the website.')],
    },
    '1.14.3': {
        title: 'New privacy policy',
        summary: 'A clearer privacy policy in four languages.',
        items: [n('A new privacy policy in Czech, English, Slovak and Ukrainian: who processes which data, for how long, and your rights.')],
    },
    '1.14.2': {
        title: 'Security update',
        summary: 'Fairer clock-ins and better-protected accounts.',
        items: [
            i('Clock-in and clock-out use the server’s time, so a start time can’t be moved afterwards.'),
            i('After too many wrong passwords, sign-in pauses for 15 minutes.'),
            i('Passwords must have at least 8 characters.'),
            i('Support is at support@shiftella.app everywhere.'),
        ],
    },
    '1.14.1': {
        title: 'iPad fixes',
        summary: 'Small layout fixes on tablets.',
        items: [
            f('Tablets: the app keeps clear of the iPad status bar.'),
            f('Sidebar rows have the same spacing everywhere.'),
        ],
    },
    '1.14.0': {
        title: 'Time off, shift notes and payroll',
        summary: 'Leave in hours, handovers between shifts, a payroll export and two new languages.',
        items: [
            n('Leave: more absence types, vacation balance in hours, part-day requests and náhradní volno for work on public holidays.'),
            n('Shift notes and handover: the next person at the location sees your note and marks it read.'),
            n('Rota cost: wages and overtime in the schedule before you publish.'),
            n('Payroll export (Podklady pro mzdy) to Excel, CSV or Money S3.'),
            n('Owner analytics: hours against the plan, labour cost, absences and lateness.'),
            n('Employee documents (contracts, health certificates, trainings) with expiry reminders.'),
            n('Shift reminders, a morning summary and announcements for chosen locations or roles, with read receipts.'),
            n('Demo data: try Shiftella on a filled-in café and remove it with one tap.'),
            n('A help centre and “Send feedback” right in the app.'),
            n('Slovak and Ukrainian, in the app and on the website.'),
        ],
    },
    '1.13.0': {
        title: 'Telegram, calendar and import',
        summary: 'Your shifts in Telegram and in your calendar, and a whole team imported from Excel.',
        items: [
            n('Telegram bot @shiftella_bot: your shifts, today, hours and announcements, and managers can approve requests. It also sends a copy of every notification.'),
            n('Calendar subscription: your published shifts and approved time off in Google, Apple or Outlook Calendar.'),
            n('Import members from Excel or CSV, with a preview before anyone is invited.'),
            n('A new website at shiftella.app with features, plans and answers to common questions.'),
        ],
    },
    '1.12.0': {
        title: 'Hello, Shiftella',
        summary: 'Planuj Směny is now Shiftella, at shiftella.app.',
        items: [
            n('A new name, logo and address: shiftella.app.'),
            n('Plans: Free, Team and Business, and every new organization can try Business free.'),
            i('Sign-in: a forgotten-password flow, a clear “confirm your e-mail” step, checks as you type and a Caps Lock warning.'),
            i('A new home on our own server in Germany (EU).'),
        ],
    },
    '1.11.0': {
        title: 'Your own roles and shift swaps',
        summary: 'Owners can sign up, roles are yours to define, and every action is on record.',
        items: [
            n('Owner sign-up: create an account and your organization, and you become its Head Admin.'),
            n('Custom roles with any name and colour, and rights per area (rota, timesheets, requests, announcements, team, wages, locations…).'),
            n('Shift swaps: offer a shift, a colleague takes it, and a manager approves it.'),
            n('New requests: ask for a role, anything else, or file a complaint — anonymously if you like.'),
            n('Four eyes: nobody approves their own request.'),
            n('Czech rest rules: a warning for less than 11 hours between shifts and more than 6 days in a row.'),
            i('The Activity Log records every action: clock-ins, rota, requests, swaps, announcements, roles and more.'),
            i('Opening hours of a location show in the rota grid, with a flag for shifts outside them.'),
            f('My hours no longer scrolls into empty space, and pages open at the top.'),
        ],
    },
    '1.10.0': {
        title: 'A new look and a clear role model',
        summary: 'A fresh design across the app and a set of planning tools for the rota.',
        items: [
            n('A new, compact glass design on every page, with a matching dark mode.'),
            n('Roles: admins plan and decide, managers see the team’s rota, timesheets and requests without changing them.'),
            n('Requests in one inbox: approve, or decline with a reason the person sees; you can withdraw your own pending request.'),
            n('Shift confirmations, availability (days you can’t work), coverage targets and open shifts to claim.'),
            n('Shift templates and a brush to paint shifts in the grid.'),
            n('A warning when you plan someone on a public holiday.'),
            n('Announcements: post, pin, edit, with a push notification and an unread badge.'),
            n('Location settings: opening hours and break.'),
            i('My hours: a month plan and a chart of hours through the month, compared with last month.'),
            i('The phone tab bar depends on your role.'),
            f('Dialogs are no longer trapped under blurred panels, and “Start shift” without a location shows a hint again.'),
        ],
    },
    '1.9.0': {
        title: 'The rota',
        summary: 'Plan shifts for the whole month and publish them when they are ready.',
        items: [
            n('A rota grid (people × days, like a paper rota) and a month calendar for each location.'),
            n('Draft and publish: people see only published shifts.'),
            n('Copy last month, quick fill for short and long weeks, location letters and an hours total per person.'),
            n('Time off: vacation, sick leave and other absence, with requests and approval.'),
            n('Notifications when shifts are published or changed, and an alert when someone is late for a shift.'),
            n('Exports that look like the screen, and a “next shift” card on Home.'),
            n('Optional app lock with Face ID or a fingerprint, a collapsible sidebar and an offline notice.'),
        ],
    },
    '1.8.0': {
        title: 'Push notifications',
        summary: 'Notifications on your phone, and a smoother way to start and end shifts.',
        items: [
            n('Push notifications for shift changes, account changes and requests, with a switch for each kind in Settings.'),
            n('A live “on shift” timer and swipe to end the shift on phones.'),
            i('Requests redesigned, with Undo after a decision.'),
            i('Buttons and texts have better contrast in every colour scheme.'),
            f('A manager editing a past shift no longer ends your current one.'),
            f('Shifts are grouped by your local month.'),
        ],
    },
    '1.7.5': {
        title: 'Feels like a native app',
        summary: 'Back button, pull to refresh and haptics on phones.',
        items: [
            n('Pull down on Home to refresh.'),
            n('Gentle vibrations when you start or end a shift and pick a location.'),
            i('The phone’s back button closes an open sheet or dialog first.'),
            i('Tables show a calm loading placeholder instead of a spinner.'),
        ],
    },
    '1.7.4': {
        title: 'A new More menu',
        summary: 'Everything on phones in one tidy menu.',
        items: [
            n('The More menu on phones is grouped into sections, with quick Theme and Language switches.'),
            f('Saving your name or username on a phone no longer reloads the app.'),
            f('Exports on phones open the share sheet, for PDF, CSV and Excel.'),
            f('The app version in Settings is correct.'),
        ],
    },
    '1.7.3': {
        title: 'Search everything',
        summary: 'Jump to any page or location in a second.',
        items: [n('Search with ⌘K / Ctrl K, or the search icon on phones: jump to any page or location.')],
    },
    '1.7.2': {
        title: 'Phone app polish',
        summary: 'Small things that make the app feel at home on your phone.',
        items: [
            n('A light and a dark splash screen.'),
            i('The Android back button and the keyboard behave as you expect.'),
            i('Exports can be shared straight from the phone.'),
            f('The search field in the admin panel uses normal-sized text.'),
        ],
    },
    '1.7.0': {
        title: 'New navigation and location picker',
        summary: 'A tidier sidebar and a faster way to pick a location.',
        items: [
            n('The sidebar is grouped into Work, Manage and System.'),
            n('A new location picker with recent locations first and search, as a pop-over on computers and a sheet on phones.'),
            i('Home shows only locations where someone is working right now.'),
        ],
    },
    '1.6.6': {
        title: 'A sidebar with your location',
        summary: 'Your current location and the list of locations right in the sidebar.',
        items: [
            n('The sidebar shows where you are on shift, and you can clock in or switch location from it.'),
            i('A more compact sidebar.'),
        ],
    },
    '1.6.5': {
        title: 'Faster loading',
        summary: 'The app starts faster.',
        items: [i('The app loads faster and updates download less.')],
    },
    '1.6.4': {
        title: 'Dates in your language',
        summary: 'Month and day names follow the app language.',
        items: [
            i('Month and weekday names follow the app language everywhere, including exports.'),
            i('The clock in the header follows your 12 / 24-hour setting.'),
        ],
    },
    '1.6.3': {
        title: 'Sidebar fixes',
        summary: 'Small fixes in the sidebar.',
        items: [
            f('Switching the language no longer duplicates an item in the sidebar.'),
            f('A long list of locations scrolls properly.'),
        ],
    },
    '1.6.2': {
        title: '12 / 24-hour time everywhere',
        summary: 'Your time format applies across the app.',
        items: [i('The 12 / 24-hour setting applies everywhere: timesheets, overview, activity log, notifications and exports.')],
    },
    '1.6.1': {
        title: 'The whole app in Czech',
        summary: 'Switch between English and Czech in Settings.',
        items: [n('The whole app is translated into Czech.')],
    },
    '1.6.0': {
        title: 'Settings and notifications',
        summary: 'Make the app yours, and see what changed in the bell.',
        items: [
            n('Settings: language, light or dark theme, 12 / 24-hour time, your default clock-in location and colour schemes.'),
            n('Notifications in the app (the bell): shift changes and decisions on name changes.'),
            n('A person’s profile opens from the board, timesheets and the activity log.'),
            i('The activity log also records username and name changes.'),
        ],
    },
    '1.5.0': {
        title: 'Made for phones',
        summary: 'A tab bar, bigger buttons and dialogs that fit the screen.',
        items: [
            n('A bottom tab bar on phones.'),
            i('Bigger buttons and touch areas.'),
            i('Dialogs open as sheets from the bottom and stay above the keyboard.'),
            f('Nothing hides under the notch or the browser bar.'),
        ],
    },
    '1.4.0': {
        title: 'Invitations',
        summary: 'Invite your team by e-mail.',
        items: [
            n('Invite people by e-mail: the invitation shows their name, organization and role.'),
            n('Change your username and name in Settings.'),
            n('My shifts: your shift history with statistics and charts.'),
            i('Sign-in with a username is safer.'),
        ],
    },
    '1.3.2': {
        title: 'Admin panel',
        summary: 'Manage employees and locations in one place.',
        items: [
            n('An admin panel for employees, locations and the organization.'),
            f('Shift card colours after a change of location.'),
        ],
    },
    '1.3.0': {
        title: 'Reworked location change',
        summary: 'Changing location during a shift works more reliably.',
        items: [i('Changing location during a shift works more reliably, and the app is faster and safer.')],
    },
    '1.2.3': {
        title: 'Overview of your shifts',
        summary: 'Your shifts and hours on one page.',
        items: [n('The Overview page: your shifts with a date picker and a live duration of the current shift.')],
    },
    '1.2.2': {
        title: 'Mobile redesign',
        summary: 'Designed for phones first.',
        items: [
            i('The whole app is redesigned for phones first.'),
            f('Spacing on iPhone and avatars in dark mode.'),
        ],
    },
    '1.2.1': {
        title: 'Dark mode',
        summary: 'Easy on the eyes at night.',
        items: [n('Dark mode, with smooth transitions.')],
    },
    '1.1.0': {
        title: 'New dashboard',
        summary: 'A redesigned dashboard and shift cards.',
        items: [
            i('A redesigned dashboard and shift cards.'),
            i('Location buttons that work well on phones.'),
        ],
    },
    '1.0.2': {
        title: 'Organizations and live shifts',
        summary: 'Each company sees only its own team, and shifts update live.',
        items: [
            n('Organizations: each company sees only its own people and shifts.'),
            n('Sign in with your username, and log out.'),
            n('Shift cards update live, without reloading.'),
            f('Names and dates are shown correctly.'),
        ],
    },
    '1.0.0': {
        title: 'The first version',
        summary: 'Clock in at a location and see who is working.',
        items: [
            n('Pick your location, start and end your shift.'),
            n('A board of who is working at each location.'),
            n('Works in the browser on a phone and a computer.'),
        ],
    },
};
