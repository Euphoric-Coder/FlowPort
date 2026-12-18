'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import { OnboardingView } from '@/components/dashboard/onboarding-view';
import { DashboardHeader } from '@/components/layout/header';
import { DashboardSidebar, MobileSidebar } from '@/components/layout/sidebar';
import { AuthSessionProvider } from '@/components/shared/session-context';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import type { SessionContext } from '@/lib/auth';
import { canAccessDashboardPath, ROLE_LABELS } from '@/lib/permissions';

export function DashboardShell({
  sessionContext,
  children,
}: {
  sessionContext: SessionContext;
  children: React.ReactNode;
}) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const pathname = usePathname();

  const needsOnboarding =
    !sessionContext.activeMembership &&
    !sessionContext.user.isPlatformAdmin &&
    pathname !== '/dashboard/onboarding' &&
    pathname !== '/dashboard/settings';

  const isAuthorized = canAccessDashboardPath(
    sessionContext.effectiveRole,
    pathname,
    sessionContext.user.isPlatformAdmin,
  );

  let content = children;
  if (needsOnboarding) {
    content = <OnboardingView />;
  } else if (!isAuthorized) {
    content = (
      <Card className="mx-auto max-w-lg">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 text-amber-500" />
            Access Restricted
          </CardTitle>
          <CardDescription>
            Your active role (
            {sessionContext.effectiveRole
              ? ROLE_LABELS[sessionContext.effectiveRole]
              : 'Unassigned'}
            ) does not have permission to access this module.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild>
            <Link href="/dashboard">Return to Dashboard</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <AuthSessionProvider value={sessionContext}>
      <div className="flex min-h-screen">
        <DashboardSidebar />
        <MobileSidebar open={mobileNavOpen} onOpenChange={setMobileNavOpen} />
        <div className="flex min-w-0 flex-1 flex-col">
          <DashboardHeader onOpenMobileNav={() => setMobileNavOpen(true)} />
          <main className="flex-1 p-4 sm:p-6">{content}</main>
        </div>
      </div>
    </AuthSessionProvider>
  );
}
