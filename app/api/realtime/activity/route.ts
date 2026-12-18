import { NextResponse } from "next/server";
import { getCurrentSessionContext } from "@/lib/auth";
import { sealOrganizationActivityFeed } from "@/lib/live-queries";
import { hasPermission } from "@/lib/permissions";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const ctx = await getCurrentSessionContext();
  if (!ctx) {
    return NextResponse.json(
      { success: false, error: "Unauthorized" },
      { status: 401 },
    );
  }

  const { searchParams } = new URL(request.url);
  const requestedOrgId = searchParams.get("organizationId");

  const targetMembership = requestedOrgId
    ? ctx.memberships.find((m) => m.organizationId === requestedOrgId)
    : ctx.activeMembership;

  if (!targetMembership) {
    return NextResponse.json(
      {
        success: false,
        error: "Forbidden: active organization membership is required",
      },
      { status: 403 },
    );
  }

  if (
    !hasPermission(
      targetMembership.role,
      "org:view_activity",
      ctx.user.isPlatformAdmin,
    )
  ) {
    return NextResponse.json(
      { success: false, error: "Forbidden" },
      { status: 403 },
    );
  }

  try {
    const feed = await sealOrganizationActivityFeed(
      targetMembership.organizationId,
    );

    return NextResponse.json({
      success: true,
      organizationId: targetMembership.organizationId,
      realtimeUrl: feed.realtimeUrl,
      sealedQuery: feed.sealedQuery,
      initialEvents: feed.initialEvents,
    });
  } catch {
    return NextResponse.json(
      {
        success: false,
        error: "Unable to initialize live organization activity feed",
      },
      { status: 500 },
    );
  }
}
