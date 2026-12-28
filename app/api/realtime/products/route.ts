import { NextResponse } from "next/server";
import { getCurrentSessionContext } from "@/lib/auth";
import { sealOrganizationProductsFeed } from "@/lib/live-queries";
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
      { success: false, error: "Forbidden: active organization membership required" },
      { status: 403 },
    );
  }

  if (
    !hasPermission(
      targetMembership.role,
      "products:view",
      ctx.user.isPlatformAdmin,
    )
  ) {
    return NextResponse.json(
      { success: false, error: "Forbidden: product live access denied" },
      { status: 403 },
    );
  }

  const ownerUserId =
    targetMembership.role === "MERCHANT" ? ctx.user.id : null;

  try {
    const feed = await sealOrganizationProductsFeed(
      targetMembership.organizationId,
      ownerUserId,
    );

    return NextResponse.json({
      success: true,
      organizationId: targetMembership.organizationId,
      realtimeUrl: feed.realtimeUrl,
      sealedProductsQuery: feed.sealedProductsQuery,
      sealedAssociationsQuery: feed.sealedAssociationsQuery,
    });
  } catch {
    return NextResponse.json(
      { success: false, error: "Unable to initialize product live stream" },
      { status: 500 },
    );
  }
}
