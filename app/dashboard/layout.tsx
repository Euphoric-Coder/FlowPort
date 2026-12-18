import { redirect } from 'next/navigation';
import { DashboardShell } from '@/components/layout/dashboard-shell';
import { getCurrentSessionContext } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const sessionContext = await getCurrentSessionContext();

  if (!sessionContext) {
    redirect('/login');
  }

  return (
    <DashboardShell sessionContext={sessionContext}>
      {children}
    </DashboardShell>
  );
}
