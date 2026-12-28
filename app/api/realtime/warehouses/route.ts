import { NextResponse } from "next/server";
import { getCurrentSessionContext } from "@/lib/auth";
import { getAssignedWarehouseIds } from "@/lib/catalog-auth";
import { sealOrganizationWarehousesFeed } from "@/lib/live-queries";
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
      "warehouses:view",
      ctx.user.isPlatformAdmin,
    )
  ) {
    return NextResponse.json(
      { success: false, error: "Forbidden: warehouse live access denied" },
      { status: 403 },
    );
  }

  const scopedCtx = {
    ...ctx,
    activeMembership: targetMembership,
    effectiveRole: targetMembership.role,
  };
  const assignedWarehouseIds = await getAssignedWarehouseIds(scopedCtx);

  try {
    const feed = await sealOrganizationWarehousesFeed(
      targetMembership.organizationId,
      assignedWarehouseIds,
    );

    return NextResponse.json({
      success: true,
      organizationId: targetMembership.organizationId,
      realtimeUrl: feed.realtimeUrl,
      sealedWarehousesQuery: feed.sealedWarehousesQuery,
      sealedAssociationsQuery: feed.sealedAssociationsQuery,
    });
  } catch {
    return NextResponse.json(
      { success: false, error: "Unable to initialize warehouse live stream" },
      { status: 500 },
    );
  }
}
