import { NextResponse } from "next/server";
import { getCurrentSessionContext, revokeSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST() {
  const ctx = await getCurrentSessionContext();
  if (ctx) {
    await revokeSession(ctx.sessionId);
  }
  return NextResponse.json({ success: true });
}
