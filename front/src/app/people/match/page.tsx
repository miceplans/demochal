import { PeopleMatchPage } from '@/components/people/PeopleMatchPage';
import { RequireAuth } from '@/components/auth/RequireAuth';
export default function Page() {
  return (
    <RequireAuth>
      <PeopleMatchPage />
    </RequireAuth>
  );
}
