import { Routes, Route } from 'react-router-dom';
import { AppLayout } from './shared/components/AppLayout';
import { HomePage } from './pages/HomePage';
import { ExpenseDashboard } from './modules/expenses/pages/ExpenseDashboard';
import { ExpenseCalendarPage } from './modules/expenses/pages/ExpenseCalendarPage';
import { ExpenseAnalyticsPage } from './modules/expenses/pages/ExpenseAnalyticsPage';
import { TransactionsPage } from './modules/expenses/pages/TransactionsPage';
import { ManageFinancePage } from './modules/expenses/pages/ManageFinancePage';
import { BudgetPage } from './modules/expenses/pages/BudgetPage';
import { RecurringPage } from './modules/expenses/pages/RecurringPage';
import { TodoPage } from './modules/todos/pages/TodoPage';
import { WorklogPage } from './modules/worklog/pages/WorklogPage';
import { WorklogDashboardPage } from './modules/worklog/pages/WorklogDashboardPage';
import { WorklogAchievementsPage } from './modules/worklog/pages/WorklogAchievementsPage';
import { WorklogListsPage } from './modules/worklog/pages/WorklogListsPage';
import { StreaksTodayPage } from './modules/streaks/pages/StreaksTodayPage';
import { StreaksTrackerPage } from './modules/streaks/pages/StreaksTrackerPage';
import { StreaksWeeklyPage } from './modules/streaks/pages/StreaksWeeklyPage';
import { HabitDetailPage } from './modules/streaks/pages/HabitDetailPage';
import { StreaksTrendsPage } from './modules/streaks/pages/StreaksTrendsPage';
import { LeetCodePage } from './modules/streaks/pages/LeetCodePage';
import { StreaksSettingsPage } from './modules/streaks/pages/StreaksSettingsPage';
import { IbsTodayPage } from './modules/ibs/pages/IbsTodayPage';
import { IbsCalendarPage } from './modules/ibs/pages/IbsCalendarPage';
import { IbsTrendsPage } from './modules/ibs/pages/IbsTrendsPage';
import { IbsSettingsPage } from './modules/ibs/pages/IbsSettingsPage';
import { IbsReportPage } from './modules/ibs/pages/IbsReportPage';

function App() {
  return (
    <AppLayout>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/expenses" element={<ExpenseDashboard />} />
        <Route path="/expenses/transactions" element={<TransactionsPage />} />
        <Route path="/expenses/manage" element={<ManageFinancePage />} />
        <Route path="/expenses/calendar" element={<ExpenseCalendarPage />} />
        <Route path="/expenses/analytics" element={<ExpenseAnalyticsPage />} />
        <Route path="/expenses/budgets" element={<BudgetPage />} />
        <Route path="/expenses/recurring" element={<RecurringPage />} />
        <Route path="/todos" element={<TodoPage />} />
        <Route path="/worklog" element={<WorklogPage />} />
        <Route path="/worklog/dashboard" element={<WorklogDashboardPage />} />
        <Route path="/worklog/achievements" element={<WorklogAchievementsPage />} />
        <Route path="/worklog/lists" element={<WorklogListsPage />} />
        <Route path="/streaks" element={<StreaksTodayPage />} />
        <Route path="/streaks/tracker" element={<StreaksTrackerPage />} />
        <Route path="/streaks/weekly" element={<StreaksWeeklyPage />} />
        <Route path="/streaks/trends" element={<StreaksTrendsPage />} />
        <Route path="/streaks/habit/:id" element={<HabitDetailPage />} />
        <Route path="/streaks/leetcode" element={<LeetCodePage />} />
        <Route path="/streaks/settings" element={<StreaksSettingsPage />} />
        <Route path="/ibs" element={<IbsTodayPage />} />
        <Route path="/ibs/calendar" element={<IbsCalendarPage />} />
        <Route path="/ibs/trends" element={<IbsTrendsPage />} />
        <Route path="/ibs/report" element={<IbsReportPage />} />
        <Route path="/ibs/settings" element={<IbsSettingsPage />} />
      </Routes>
    </AppLayout>
  );
}

export default App;
