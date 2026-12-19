# Cadence

A Next.js App Router dashboard for Pakistani university students. Track coursework, attendance, expenses and focus sessions in one browser. No API key or external account is required.

## Local development

Use an active Node.js LTS release with npm. In the folder containing package.json, run the following commands.

```sh
npm install
npm test
npm run dev
```

Visit http://localhost:3000. After the first online install, commit the generated package-lock.json. Use npm ci on subsequent clean installs.

## Make it yours

Settings lets you change your first name, semester, attendance target and monthly PKR allowance. Choose **Clear records** to start without the example courses, tasks, expenses or focus history. This action removes all records from the current browser. It preserves your settings.

- **Planner** tracks upcoming deadlines. Select a task to edit it, or check its box to finish it.
- **Courses** uses the credit-weighted mean of entered grade points on a 4.0 scale. Blank grades are excluded. The attendance estimate assumes each recorded class counts equally. Check your university's rules for labs or excused absences.
- **Wallet** subtracts expenses recorded this calendar month from your allowance and divides the remaining whole rupees across the days left, including today. Day boundaries follow Asia/Karachi.
- **Focus room** logs completed 15, 25 and 50 minute sessions. Its original Web Audio loop can be toggled independently. Keep the tab open while studying.

Records use localStorage. They stay on this browser profile and origin. Avoid confidential records on shared devices. The offline preview, localhost and a Vercel deployment each have separate storage.

## Build and deployment

```sh
npm run build
npm start
```

Check the production site locally. Import the GitHub repository into Vercel with the Next.js preset and the repository root as the project directory. No environment variables are needed. Verify the public deployment URL and the build logs.

## Source guide

- `app/page.jsx` coordinates navigation, records and browser storage.
- `app/Editor.jsx` contains forms and input checks.
- `app/Focus.jsx` implements the timer and music.
- `lib/student.mjs` contains the calculations and editable sample records.
- `tests/student.test.mjs` exercises the calculations with the Node.js test runner.
- `public/margalla.svg` is an original illustration of the Faisal Mosque and Margalla Hills.
