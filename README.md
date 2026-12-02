# SkoolSync

A school management workspace for Ghanaian senior high schools. It keeps students, scores, attendance, report cards, fees and the timetable in one place.

Built with React 19, TypeScript, Vite and Tailwind CSS.

## Screenshots

<img width="1919" height="894" alt="skoolsync-1-overview" src="https://github.com/user-attachments/assets/274fc5ba-175f-47c6-bcd2-b3ee1c61db4c" />
<img width="1919" height="896" alt="skoolsync-2-students" src="https://github.com/user-attachments/assets/27e38f04-3710-4583-8432-ec61eead1585" />
<img width="1919" height="898" alt="skoolsync-3-attendance-dark" src="https://github.com/user-attachments/assets/83f9eb66-4c11-4174-b01f-a21ae13b9f03" />
<img width="1919" height="896" alt="skoolsync-4-finance-dark" src="https://github.com/user-attachments/assets/8566b725-7f78-4803-93ae-97569d89d039" />
<img width="1919" height="896" alt="skoolsync-5-settings" src="https://github.com/user-attachments/assets/692d9887-74fd-4693-8a6a-790e10c3bec9" />


## Features

| Section | What it does |
| --- | --- |
| **Overview** | Key figures for the term: enrolment, school average, latest attendance, fee collection, alerts and top students. |
| **Students** | Enrol, edit and remove students. Index numbers are generated automatically (`ACA-SCI-2609-001`). |
| **Scores & Grades** | Create assessments (assignments, quizzes, projects, presentations, mocks, final exams) and enter marks. |
| **Attendance** | Daily register with Present / Late / Excused / Absent, plus a list of students below the attendance warning level. |
| **Reports & Slips** | Printable terminal report cards and course registration slips. |
| **League Table** | Rank students by term, programme or subject. |
| **Finance & Fees** | Base fees and programme levies, student balances, and payments by Mobile Money, bank transfer or cash. |
| **Timetable** | Monday–Friday class schedule with teacher and room. |
| **Settings** | School profile, grading rules, programmes, theme, and data backup / restore. |

## How grading works

- **Final score** = CA × CA weight + Exam × Exam weight (default 40% / 60%). Each term can override the split or be set to exam-only or CA-only.
- **CA** is a weighted average of the assessment categories: Assignments 20, Quizzes 30, Projects 20, Presentations 10, Mock Examinations 20. Categories with no marks yet are left out.
- **Exam** uses the most recent final exam for that subject and term.
- **Grades** follow the WASSCE scale: A1 (75+), B2 (70+), B3 (65+), C4 (60+), C5 (55+), C6 (50+), D7 (45+), E8 (40+), F9 (below 40).

## Getting started

You need [Node.js](https://nodejs.org) 22.12 or newer (required by Vite 8 and the Supabase library). Check with `node -v`.

```bash
npm install
npm run dev
```

Then open http://localhost:3000. Other devices on the same network can use the "Network" address Vite prints.

The first time it opens, SkoolSync loads a sample school (Acacia Senior High, 24 students) so you can try every feature. **Settings → Reset to sample school data** brings it back.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the development server on port 3000. |
| `npm run build` | Build the production site into `dist/`. |
| `npm run preview` | Serve the production build locally. |
| `npm run lint` | Type-check the project. |
| `npm test` | Run the grading, attendance and finance tests. (Database permission tests: `supabase/tests/permissions.sql`, run in Supabase.) |

## Where data is stored

SkoolSync runs in one of two modes:

- **Shared mode (recommended for a school):** data lives in a [Supabase](https://supabase.com) database. Staff sign in with their own accounts and everyone sees the same, up-to-date records.
- **Local mode:** used automatically when no Supabase details are configured. Data stays in the browser on one device. Use **Settings → Export JSON backup** regularly.

### Schools, accounts and permissions (shared mode)

SkoolSync is a platform that many schools share. Each school's data is completely separate: the database itself only ever returns rows from the signed-in person's own school.

| Who | Can do |
| --- | --- |
| **Platform owner** | Approve, suspend and reactivate schools (Settings → SkoolSync Schools). |
| **School admin** | Everything in their school: fees and payments, timetable, settings, programmes, approving staff, deleting records, importing / resetting data. |
| **Teacher** | View their school; enrol and edit students; create assessments and enter scores; take attendance. |
| **Pending** | Nothing until their school's admin approves them. |

How people get in:

1. **Registering a school:** create an account, choose **Register a new school**. You become its admin. The school stays under review until a platform owner approves it.
2. **Joining a school:** create an account, choose **Join my school** and enter the join code (e.g. `ACA-7K2PQ9`). The school's admin finds it under **Settings → Staff Accounts** and approves you there.

Each account belongs to one school.

### Setting up Supabase

1. Create a free project at [supabase.com](https://supabase.com).
2. In the dashboard, open **SQL Editor → New query**, paste the contents of [`supabase/schema.sql`](supabase/schema.sql) and click **Run**.
3. Under **Authentication → Sign In / Providers → Email**, decide on **Confirm email** (see *Before launch* below). While testing it can be off, because Supabase's built-in email sender only sends a few emails per hour.
4. Copy `.env.example` to `.env.local` and fill in `VITE_SUPABASE_URL` and `VITE_SUPABASE_KEY` from **Project Settings → API Keys**. Use the publishable key, **never** the secret / service_role key.
5. Restart `npm run dev` and create your own account.
6. Make yourself the platform owner: in the SQL Editor run (with your email)

   ```sql
   insert into public.platform_admins (user_id)
   select id from auth.users where email = 'you@example.com';
   ```

7. Sign in again. Schools you register are approved automatically; other schools appear under **Settings → SkoolSync Schools** (or on the welcome screen) for you to approve.

8. Optional but recommended: check the permission rules. Paste [`supabase/tests/permissions.sql`](supabase/tests/permissions.sql) into a new SQL Editor query and click **Run**. It creates throwaway users and schools, checks what each role can and cannot do, and removes everything again. A correct setup shows **"PASS: all 42 permission checks passed (test data removed)"** (shown as an error message, because the script ends that way to undo its changes). Re-run it after any change to `schema.sql`.

Re-running `schema.sql` later is safe: it never deletes school data, and it adds any safety checks an older setup is missing.

To move data from local mode, export a JSON backup in the old setup first, then import it on your school's setup screen.

### Before launch

- **Turn email confirmation on.** With **Confirm email** off, anyone can sign up with any email address without proving it is theirs, so someone could ask to join a school using a real teacher's address, and the school admin would see that unverified address when approving. Before real schools use SkoolSync, connect an email service (Authentication → Emails → SMTP, e.g. Resend or Brevo), then switch **Confirm email** on. The sign-in screens already handle confirmation.
- **Turn on bot protection** (Authentication → Attack Protection → CAPTCHA) and review the rate limits, so one person can't create large numbers of accounts.
- **Set the Site URL** (Authentication → URL Configuration) to the live address of the site.

### Data safety rules

- A student who has fee payment records cannot be deleted (payments are financial records); change their status to Graduated or Suspended instead.
- **Clear all student records** removes students, scores, attendance and payments but keeps the school's profile, programmes, terms, fees and timetable.
- Marks are saved per change, so two teachers entering marks for the same assessment at the same time keep each other's work.
- Dates must be in `YYYY-MM-DD` format; the database refuses anything else.
- A school's join code is visible only to its admins. After 10 wrong join codes in an hour, an account must wait before trying again. Admins can change only a staff member's role, not their name or email.
- Grading rules and each standard term's CA/exam split are saved together in one step.
- Permission checks are evaluated once per query (not per row), so large tables such as attendance stay fast.
- Platform-owner actions (approving, suspending, deleting schools) are recorded in the `platform_events` table.

## Project layout

```
src/
  App.tsx                 Page switcher
  context/AuthContext     Sign-in, staff profile and role
  context/SchoolContext   App state and all data changes
  lib/                    Grading, attendance, finance, storage, Supabase access and sample data
  features/auth/          Sign-in, join/register school, approval and setup screens
  features/platform/      Platform owner's school approval panel
  features/<section>/     One folder per page
  components/layout/      App shell, modal, confirmation dialog, notifications
  types/school.ts         Data types
supabase/schema.sql       Multi-school database: tables, permissions and helper functions
supabase/tests/           Permission tests to run in the Supabase SQL Editor
```
