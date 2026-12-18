'use client';

import { useEffect, useState } from 'react';
import { Building2, ShieldAlert } from 'lucide-react';
import { PageHeader } from '@/components/layout/page-header';
import { useAuthSession } from '@/components/shared/session-context';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

interface PlatformOrgRow {
  id: string;
  name: string;
  slug: string;
  status: string;
  createdAt: string;
  memberCount: number;
}

export default function PlatformOrganizationsPage() {
  const { user } = useAuthSession();
  const [orgs, setOrgs] = useState<PlatformOrgRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user.isPlatformAdmin) {
      setLoading(false);
      return;
    }

    fetch('/api/organizations?scope=platform', { cache: 'no-store' })
      .then((res) => res.json())
      .then((data) => {
        if (data.success && Array.isArray(data.organizations)) {
          setOrgs(data.organizations);
        }
      })
      .finally(() => setLoading(false));
  }, [user.isPlatformAdmin]);

  if (!user.isPlatformAdmin) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 text-red-500" />
            Platform Administrator Access Required
          </CardTitle>
          <CardDescription>
            Organization roles do not grant global platform administration access.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <>
      <PageHeader
        title="Platform Organizations"
        subtitle="Global tenant registry stored in Neon PostgreSQL."
      />
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Building2 className="h-4 w-4 text-primary" />
            Registered Organizations ({orgs.length})
          </CardTitle>
          <CardDescription>
            Live organization summary across the FlowPort platform.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <p className="text-sm text-muted-foreground">Loading organizations…</p>
          ) : orgs.length === 0 ? (
            <p className="text-sm text-muted-foreground">No organizations registered yet.</p>
          ) : (
            <div className="space-y-3">
              {orgs.map((org) => (
                <div
                  key={org.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border/60 p-3"
                >
                  <div>
                    <p className="text-sm font-medium">{org.name}</p>
                    <p className="text-xs text-muted-foreground">Slug: {org.slug}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline">{org.memberCount} members</Badge>
                    <Badge variant="outline" className="border-emerald-500/30 text-emerald-500">
                      {org.status}
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </>
  );
}
