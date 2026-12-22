import { Alert, Button, Stack } from '@mui/material';
import { Link as RouterLink } from 'react-router-dom';
import { useGetBudgetSummaryQuery } from '../store/expenseApi';

const NEAR_LIMIT = 80; // same threshold as the "Near limit" filter on the Budgets page

// A heads-up on the dashboard for budgets that are over or close to their limit in the current period. Renders nothing when all is well.
export function BudgetAlerts({ accountIds }: { accountIds?: string }) {
  const { data } = useGetBudgetSummaryQuery(accountIds ? { accountIds } : undefined);
  if (!data) return null;

  const over = data.filter((b) => b.percentage >= 100);
  const near = data.filter((b) => b.percentage >= NEAR_LIMIT && b.percentage < 100);
  if (over.length === 0 && near.length === 0) return null;

  const names = (items: typeof data) => items.map((b) => `${b.categoryName} (${b.percentage}%)`).join(', ');
  return (
    <Stack spacing={1} sx={{ mb: 2 }} data-testid="budget-alerts">
      {over.length > 0 && (
        <Alert severity="error" action={<Button color="inherit" size="small" component={RouterLink} to="/expenses/budgets">Budgets</Button>}>
          Over budget this period: {names(over)}
        </Alert>
      )}
      {near.length > 0 && (
        <Alert severity="warning" action={over.length === 0 ? <Button color="inherit" size="small" component={RouterLink} to="/expenses/budgets">Budgets</Button> : undefined}>
          Close to the limit: {names(near)}
        </Alert>
      )}
    </Stack>
  );
}
