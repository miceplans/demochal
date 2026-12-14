import { RecentlyViewedPage } from '@/components/my/pages/RecentlyViewedPage';
import { RequireAuth } from '@/components/auth/RequireAuth';
export default function Page() {
  return (
    <RequireAuth>
      <RecentlyViewedPage />
    </RequireAuth>
  );
}
