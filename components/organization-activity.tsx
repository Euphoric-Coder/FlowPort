'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { SealedLiveQuery } from '@neon/realtime/client';
import { useLiveQuery } from '@neon/realtime-react';
import { Activity, Building2, RefreshCw, ShieldCheck, UserPlus, Users } from 'lucide-react';
import { FlowPortRealtimeProvider } from '@/components/realtime-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

export interface LiveActivityRow {
  id: string;
  organization_id: string;
  event_type: string;
  title: string;
  created_at: Date;
}

interface SerializedActivityRow {
  id: string;
  organization_id: string;
  event_type: string;
  title: string;
  created_at: string;
}

interface ActivityApiPayload {
  success: boolean;
  organizationId: string;
  realtimeUrl: string | null;
  sealedQuery: SealedLiveQuery<LiveActivityRow> | null;
  initialEvents: SerializedActivityRow[];
  error?: string;
}

function hydrateRows(rows: SerializedActivityRow[]): LiveActivityRow[] {
  return rows.map((row) => ({
    ...row,
    created_at: new Date(row.created_at),
  }));
}

const EVENT_ICON: Record<string, React.ElementType> = {
  ORGANIZATION_CREATED: Building2,
  MEMBER_INVITED: UserPlus,
  MEMBER_JOINED: Users,
  MEMBER_ROLE_UPDATED: ShieldCheck,
};

function StatusIndicator({ label, tone }: { label: string; tone: 'live' | 'warn' | 'err' }) {
  return (
    <Badge
      variant="outline"
      className={cn(
        'gap-1.5 text-[11px] font-medium',
        tone === 'live' && 'border-emerald-500/30 bg-emerald-500/10 text-emerald-500',
        tone === 'warn' && 'border-amber-500/30 bg-amber-500/10 text-amber-500',
        tone === 'err' && 'border-red-500/30 bg-red-500/10 text-red-500',
      )}
    >
      <span
        className={cn(
          'h-1.5 w-1.5 rounded-full',
          tone === 'live' && 'animate-pulse-dot bg-emerald-500',
          tone === 'warn' && 'bg-amber-500',
          tone === 'err' && 'bg-red-500',
        )}
      />
      {label}
    </Badge>
  );
}

function ActivityRowsList({ rows }: { rows: readonly LiveActivityRow[] }) {
  if (rows.length === 0) {
    return (
      <p className="py-6 text-center text-sm text-muted-foreground">
        No organization activity recorded yet. Create an invite or add a member to see live updates.
      </p>
    );
  }

  return (
    <ol className="relative space-y-4 before:absolute before:left-[15px] before:top-2 before:h-[calc(100%-8px)] before:w-px before:bg-border">
      {rows.map((ev) => {
        const Icon = EVENT_ICON[ev.event_type] ?? Activity;
        const ts =
          ev.created_at instanceof Date
            ? ev.created_at.toLocaleString()
            : new Date(ev.created_at).toLocaleString();
        return (
          <li key={ev.id} className="relative flex items-start gap-3">
            <div className="z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Icon className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-medium">{ev.title}</p>
                <Badge variant="outline" className="text-[10px] font-normal uppercase">
                  {ev.event_type.replace(/_/g, ' ')}
                </Badge>
              </div>
              <p className="mt-0.5 text-[11px] text-muted-foreground">{ts}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function LiveActivityStream({
  organizationId,
  organizationName,
  sealedQuery,
  initialData,
  onManualRefresh,
  refreshing,
}: {
  organizationId: string;
  organizationName: string;
  sealedQuery: SealedLiveQuery<LiveActivityRow>;
  initialData: LiveActivityRow[];
  onManualRefresh: () => Promise<void>;
  refreshing: boolean;
}) {
  const hasBeenLiveRef = useRef(false);

  const refreshQuery = useCallback(async () => {
    const res = await fetch(
      `/api/realtime/activity?organizationId=${encodeURIComponent(organizationId)}`,
      { cache: 'no-store' },
    );
    if (!res.ok) {
      throw new Error('Subscription authorization expired');
    }
    const payload = (await res.json()) as ActivityApiPayload;
    if (!payload.sealedQuery) {
      throw new Error('Realtime capability unavailable');
    }
    return payload.sealedQuery;
  }, [organizationId]);

  const { data, status } = useLiveQuery(sealedQuery, {
    initialData,
    refreshQuery,
  });

  if (status === 'live') {
    hasBeenLiveRef.current = true;
  }

  let statusLabel = 'Connecting';
  let statusTone: 'live' | 'warn' | 'err' = 'warn';
  if (status === 'live') {
    statusLabel = 'Live';
    statusTone = 'live';
  } else if (status === 'stale' || (status === 'connecting' && hasBeenLiveRef.current)) {
    statusLabel = 'Reconnecting';
    statusTone = 'warn';
  } else if (status === 'error' || status === 'closed') {
    statusLabel = 'Connection unavailable';
    statusTone = 'err';
  }

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0">
        <div>
          <CardTitle className="flex items-center gap-2 text-base">
            <Activity className="h-4 w-4 text-primary" />
            Organization Activity Feed
          </CardTitle>
          <CardDescription>
            Live Neon Realtime stream scoped to {organizationName}
          </CardDescription>
        </div>
        <div className="flex items-center gap-2">
          <StatusIndicator label={statusLabel} tone={statusTone} />
          <Button
            variant="outline"
            size="sm"
            onClick={() => void onManualRefresh()}
            disabled={refreshing}
            title="Manual refresh fallback"
          >
            <RefreshCw className={cn('mr-1.5 h-3.5 w-3.5', refreshing && 'animate-spin')} />
            Refresh
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        <ActivityRowsList rows={data ?? initialData} />
      </CardContent>
    </Card>
  );
}

export function OrganizationActivityFeed({
  organizationId,
  organizationName,
}: {
  organizationId: string;
  organizationName: string;
}) {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [realtimeUrl, setRealtimeUrl] = useState<string | null>(null);
  const [sealedQuery, setSealedQuery] = useState<SealedLiveQuery<LiveActivityRow> | null>(null);
  const [initialEvents, setInitialEvents] = useState<LiveActivityRow[]>([]);

  const loadFeed = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await fetch(
        `/api/realtime/activity?organizationId=${encodeURIComponent(organizationId)}`,
        { cache: 'no-store' },
      );
      const payload = (await res.json()) as ActivityApiPayload;

      if (!res.ok || !payload.success) {
        setError(payload.error || 'Unable to load organization activity');
        setSealedQuery(null);
        setRealtimeUrl(null);
        return;
      }

      setError(null);
      setRealtimeUrl(payload.realtimeUrl);
      setSealedQuery(payload.sealedQuery);
      setInitialEvents(hydrateRows(payload.initialEvents ?? []));
    } catch {
      setError('Connection unavailable');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [organizationId]);

  useEffect(() => {
    setLoading(true);
    setSealedQuery(null);
    setInitialEvents([]);
    void loadFeed();
  }, [loadFeed]);

  const hydratedInitial = useMemo(() => initialEvents, [initialEvents]);

  if (loading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Organization Activity Feed</CardTitle>
          <CardDescription>Connecting to {organizationName}…</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </CardContent>
      </Card>
    );
  }

  if (realtimeUrl && sealedQuery && !error) {
    return (
      <FlowPortRealtimeProvider realtimeUrl={realtimeUrl}>
        <LiveActivityStream
          key={organizationId}
          organizationId={organizationId}
          organizationName={organizationName}
          sealedQuery={sealedQuery}
          initialData={hydratedInitial}
          onManualRefresh={loadFeed}
          refreshing={refreshing}
        />
      </FlowPortRealtimeProvider>
    );
  }

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0">
        <div>
          <CardTitle className="flex items-center gap-2 text-base">
            <Activity className="h-4 w-4 text-primary" />
            Organization Activity Feed
          </CardTitle>
          <CardDescription>
            {error ? error : `Recent activity for ${organizationName}`}
          </CardDescription>
        </div>
        <div className="flex items-center gap-2">
          <StatusIndicator label="Connection unavailable" tone="err" />
          <Button
            variant="outline"
            size="sm"
            onClick={() => void loadFeed()}
            disabled={refreshing}
          >
            <RefreshCw className={cn('mr-1.5 h-3.5 w-3.5', refreshing && 'animate-spin')} />
            Refresh
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        <ActivityRowsList rows={hydratedInitial} />
      </CardContent>
    </Card>
  );
}
