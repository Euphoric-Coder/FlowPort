import "server-only";
import { drizzleAdapter } from "@neon/realtime-drizzle";
import { createRealtime, type RealtimeServer } from "@neon/realtime/server";

type DrizzleQuery = Parameters<ReturnType<typeof drizzleAdapter>["prepare"]>[0];

let cachedRealtime: RealtimeServer<DrizzleQuery> | undefined;

export function getRealtimeClientUrl(): string | null {
  const raw = process.env.NEON_REALTIME_URL;
  if (!raw) return null;
  return raw.replace(/^https:\/\//i, "wss://").replace(/^http:\/\//i, "ws://");
}

function getDatabaseName(): string {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is missing");
  }
  const parsed = new URL(databaseUrl);
  return parsed.pathname.replace(/^\//, "") || "neondb";
}

export function getRealtimeServer(): RealtimeServer<DrizzleQuery> {
  if (cachedRealtime) {
    return cachedRealtime;
  }

  const secret = process.env.NEON_REALTIME_SECRET;
  if (!secret) {
    throw new Error("NEON_REALTIME_SECRET is not configured");
  }

  cachedRealtime = createRealtime({
    adapter: drizzleAdapter(),
    db: getDatabaseName(),
    secret,
    debugMode: process.env.NODE_ENV === "development",
  });

  return cachedRealtime;
}
