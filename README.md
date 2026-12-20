# Cadence

A Next.js App Router dashboard for Pakistani university students. Use guest mode locally or sign in with Supabase to save your semester across devices.

## Local development

Use an active Node.js LTS release with npm. In the folder containing package.json, run the following commands.

```sh
npm ci
npm test
npm run dev
```

Visit http://localhost:3000. The committed package-lock.json records the dependency versions. Skip npm ci if already installed.

## Connect a Supabase project

**Already using Cadence with Supabase?** To save marks, run the full updated [setup script](supabase/setup.sql) once in your existing project's SQL Editor and reload Cadence. The update adds an optional marks column and refreshes the workspace functions and policies. Existing courses and grade points are preserved. Signed-in users on the older schema can try calculations until reload. Guest plans save in this browser.

1. Create a fresh hosted project in the [Supabase dashboard](https://supabase.com/dashboard). In SQL Editor, open a new query, paste the entire contents of [supabase/setup.sql](supabase/setup.sql), and run it. The seven tables live in the `cadence` schema. Keep that schema private and the public Data API enabled.
2. In the project Connect dialog copy the project URL and the publishable key starting with `sb_publishable_`. Put them in `.env.local` beside package.json, using the two variable names from [.env.example](.env.example). Never enter a service role key, secret key or database password here.
3. In Authentication → URL Configuration, use http://localhost:3000 as the site URL while developing. For production set this to the final HTTPS site. Keep email confirmation enabled for sign-ups.
4. Restart the dev server. For a new student choose **New to Cadence? Create an account**. Open the latest confirmation link in the same browser profile and at the same site where you signed up. Cadence exchanges the one-time code for a session using PKCE and updates the original tab. For older links or a different browser, sign in with your original email and password after confirming. If the address is still unconfirmed, use **Resend confirmation email**. Do not share confirmation URLs. Start empty or copy this browser's guest records once. The guest copy remains separate.
5. Add a course and wait for **Saved to Supabase**. Sign in from a second browser to verify persistence. A different account should start with an empty workspace setup screen.

With Supabase configured, the opening screen offers sign-in or a guest workspace. If the browser already has a valid session, check the email shown on **Welcome back** and choose **Continue to Cadence** or **Sign out and switch account**. Reloading an active tab keeps that workspace open. The sidebar shows the current email or guest status. Use **Sign out** on shared devices even when you plan to close the browser.

The same-origin Next.js endpoint at `/api/workspace` manages the session using HttpOnly browser-session cookies. It validates the student session, checks inputs and calls two PostgreSQL functions using the student's token. Row-level security compares ownership to `auth.uid()`. Each save writes one student's small workspace in a transaction and checks its revision. Concurrent edits require a reload. Download unsaved edits before reloading after a conflict. This is a semester-scale implementation with a 1 MB save limit.

## Make it yours

Settings lets you change your first name, semester, attendance target and monthly PKR allowance. **Clear records** removes the active workspace records and preserves settings. Signed-in changes apply across devices.

- **Planner** tracks tasks, quizzes and assignments. Choose a course and assessment type to count an item. Each course starts with a minimum target of four quizzes and four assignments. Completing an item updates the course totals.
- **Courses** uses the credit-weighted mean of entered grade points on a 4.0 scale. Blank grades are excluded. The attendance estimate assumes each recorded class counts equally. Check your university's rules for labs or excused absences.
- **Marks calculator** estimates the minimum score needed on each remaining final. Choose a course, enter internals, and select a target grade. Leave any unknown final blank. Entering a zero fixes that exam at zero. **Save plan** keeps the estimate separate from the grade points in Courses.
- **Timetable** schedules recurring classes. Four credits default to three theory credits (two 90-minute meetings) and a single three-hour lab each week. A four-credit course still carries four GPA credits. Adjust the lab checkbox if necessary. Remove incompatible meetings before changing a course's credit split.
- **Date sheet** sorts midterms, finals and lab exams by date and time in Pakistan. Overlaps are checked separately within the timetable and the exam list. Select any scheduled item to edit or delete it.
- **Wallet** subtracts expenses recorded this calendar month from your allowance and divides the remaining whole rupees across the days left, including today. Day boundaries follow Asia/Karachi.
- **Focus room** logs completed 15, 25 and 50 minute sessions. Its original Web Audio loop can be toggled independently. Keep the tab open while studying. Select a gallery tile to change the background or open the full artwork to see its details. The six public-domain works load from Wikimedia Commons over the internet. Each has a source link. Cadence remembers the choice in this browser and falls back to the local Islamabad illustration if a work is unavailable.

Guest records use localStorage. Avoid confidential records on shared devices. Guest storage is separate for each browser profile and origin. Sign out before leaving a shared device.

## How the finals estimate works

The [CUI grading notification](https://ww2.comsats.edu.pk/qec/downloads/Notification4304.pdf) for Fall 2021 admissions onward sets the grade bands and rounding rule. The calculator rounds once after combining the theory and lab totals. For example, 84.5 rounds to 85 and earns 4.00 course grade points.

Following the [CUI assessment criteria](https://ww2.comsats.edu.pk/qec/downloads/Notification%202321%20CUI%20Revised%20Criteria.pdf), each component has 50 internal marks and a 50-mark final. This planner uses 15 for quizzes, 10 for assignments and 25 for the theory midterm. In the lab, each of four assignments contributes 6.25 times its earned fraction. The lab midterm adds up to 25 marks. Set three credits and enable the lab for a 2+1 course, or four credits with a lab for 3+1. Theory and lab count in proportion to their credits.

With both finals blank, the result assumes the same score on each. Enter an expected score on one to solve for the other. **Semester GPA** uses the same approach across the remaining exams, comparing the unrounded credit-weighted average to your target. It includes drafts and uses recorded grade points for courses without a plan. The estimate covers this semester only and assumes no additional exam pass requirements.

## Build and deployment

```sh
npm run build
npm start
```

Check the production site locally. Import the GitHub repository into Vercel with the Next.js preset and the repository root as the project directory. Add SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY in Vercel's environment variables before deploying for account support. With both absent, only guest mode is available. Verify the public deployment URL and the build logs.

## Source guide

- `app/page.jsx` coordinates navigation and dashboard views.
- `app/Workspace.jsx` handles guest storage, account setup and saves.
- `app/api/workspace/route.js` and `lib/backend.mjs` implement the HTTP endpoint.
- `app/Schedule.jsx` and `lib/academic.mjs` implement scheduling and validation.
- `app/Editor.jsx` contains forms and input checks.
- `app/Marks.jsx` and `lib/marks.mjs` implement the finals calculator and course and semester estimates.
- `app/Focus.jsx` implements the timer and music. `app/Gallery.jsx` displays works listed in `lib/gallery.mjs`.
- `lib/student.mjs` contains the calculations and editable sample records.
- `tests/student.test.mjs` exercises the calculations with the Node.js test runner.
- `public/margalla.svg` is an original illustration of the Faisal Mosque and Margalla Hills.
