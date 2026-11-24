/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { AppShell } from './components/layout/AppShell';
import { SchoolProvider, useSchool } from './context/SchoolContext';
import { AttendancePage } from './features/attendance/AttendancePage';
import { FinancePage } from './features/finance/FinancePage';
import { LeaguePage } from './features/league/LeaguePage';
import { OverviewPage } from './features/overview/OverviewPage';
import { ReportsPage } from './features/reports/ReportsPage';
import { ScoresPage } from './features/scores/ScoresPage';
import { SettingsPage } from './features/settings/SettingsPage';
import { StudentsPage } from './features/students/StudentsPage';
import { TimetablePage } from './features/timetable/TimetablePage';

function WorkspaceRouter() {
  const { activeNav } = useSchool();

  switch (activeNav) {
    case 'students':
      return <StudentsPage />;
    case 'scores':
      return <ScoresPage />;
    case 'attendance':
      return <AttendancePage />;
    case 'reports':
      return <ReportsPage />;
    case 'league':
      return <LeaguePage />;
    case 'finance':
      return <FinancePage />;
    case 'timetable':
      return <TimetablePage />;
    case 'settings':
      return <SettingsPage />;
    case 'overview':
    default:
      return <OverviewPage />;
  }
}

export default function App() {
  return (
    <SchoolProvider>
      <AppShell>
        <WorkspaceRouter />
      </AppShell>
    </SchoolProvider>
  );
}
