import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { type ReactElement, useState } from 'react';
import { Link, Route, Routes } from 'react-router';

import { AppLayout } from './components/AppLayout';
import { EmptyState } from './components/Status';
import { NightPage } from './pages/NightPage';
import { OverviewPage } from './pages/OverviewPage';

function NotFound(): ReactElement {
  return (
    <EmptyState title="Page not found">
      <Link to="/">Go to the overview</Link>
    </EmptyState>
  );
}

export function App(): ReactElement {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { refetchOnWindowFocus: false } },
      }),
  );
  return (
    <QueryClientProvider client={queryClient}>
      <Routes>
        <Route element={<AppLayout />}>
          <Route index element={<OverviewPage />} />
          <Route path="night/:date" element={<NightPage />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </QueryClientProvider>
  );
}
