import { PeopleRecommendPage } from '@/components/people/PeopleRecommendPage';
import { RequireAuth } from '@/components/auth/RequireAuth';
export default function Page() {
  return (
    <RequireAuth>
      <PeopleRecommendPage />
    </RequireAuth>
  );
}
