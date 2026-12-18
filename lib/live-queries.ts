import "server-only";
import type { SealedLiveQuery } from "@neon/realtime/server";
import { desc, eq } from "drizzle-orm";
import { db } from "./dbconfig";
import { getRealtimeClientUrl, getRealtimeServer } from "./realtime";
import { activityEvents } from "./schema";

export interface OrganizationActivityRow {
  id: string;
  organization_id: string;
  event_type: string;
  title: string;
  created_at: Date;
}

export function buildOrganizationActivityQuery(organizationId: string) {
  return db
    .select({
      id: activityEvents.id,
      organization_id: activityEvents.organizationId,
      event_type: activityEvents.eventType,
      title: activityEvents.title,
      created_at: activityEvents.createdAt,
    })
    .from(activityEvents)
    .where(eq(activityEvents.organizationId, organizationId))
    .orderBy(desc(activityEvents.createdAt))
    .limit(25);
}

export async function fetchOrganizationActivityEvents(
  organizationId: string,
): Promise<OrganizationActivityRow[]> {
  return buildOrganizationActivityQuery(organizationId);
}

export async function sealOrganizationActivityFeed(organizationId: string): Promise<{
  realtimeUrl: string | null;
  sealedQuery: SealedLiveQuery<OrganizationActivityRow> | null;
  initialEvents: OrganizationActivityRow[];
}> {
  const initialEvents = await fetchOrganizationActivityEvents(organizationId);
  const realtimeUrl = getRealtimeClientUrl();

  if (!realtimeUrl || !process.env.NEON_REALTIME_SECRET) {
    return {
      realtimeUrl: null,
      sealedQuery: null,
      initialEvents,
    };
  }

  const realtime = getRealtimeServer();
  const query = buildOrganizationActivityQuery(organizationId);
  const sealedQuery = await realtime.seal({ query });

  return {
    realtimeUrl,
    sealedQuery,
    initialEvents,
  };
}

export async function recordActivityEvent(input: {
  organizationId: string;
  actorId?: string | null;
  eventType:
    | "ORGANIZATION_CREATED"
    | "MEMBER_JOINED"
    | "MEMBER_INVITED"
    | "MEMBER_ROLE_UPDATED"
    | "ORGANIZATION_SWITCHED";
  title: string;
}): Promise<void> {
  await db.insert(activityEvents).values({
    organizationId: input.organizationId,
    actorId: input.actorId ?? null,
    eventType: input.eventType,
    title: input.title.slice(0, 255),
  });
}
