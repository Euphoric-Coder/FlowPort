'use client';

import { useMemo } from 'react';
import { createRealtimeClient, type RealtimeClient } from '@neon/realtime/client';
import { drizzleParsers } from '@neon/realtime-drizzle/client';
import { RealtimeProvider } from '@neon/realtime-react';

const clientCache = new Map<string, RealtimeClient>();

function getSharedRealtimeClient(url: string): RealtimeClient {
  const existing = clientCache.get(url);
  if (existing) {
    return existing;
  }

  const client = createRealtimeClient({
    url,
    parsers: drizzleParsers,
  });
  clientCache.set(url, client);
  return client;
}

export function FlowPortRealtimeProvider({
  realtimeUrl,
  children,
}: {
  realtimeUrl: string;
  children: React.ReactNode;
}) {
  const client = useMemo(() => getSharedRealtimeClient(realtimeUrl), [realtimeUrl]);

  return <RealtimeProvider client={client}>{children}</RealtimeProvider>;
}
