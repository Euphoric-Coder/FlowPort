import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentSessionContext } from "@/lib/auth";
import { db } from "@/lib/dbconfig";
import { users } from "@/lib/schema";

export const dynamic = "force-dynamic";

const switchSchema = z.object({
  organizationId: z.string().uuid().nullable(),
});

export async function POST(request: Request) {
  const ctx = await getCurrentSessionContext();
  if (!ctx) {
    return NextResponse.json(
      { success: false, error: "Unauthorized" },
      { status: 401 },
    );
  }

  try {
    const body = await request.json();
    const parsed = switchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Invalid organization ID" },
        { status: 400 },
      );
    }

    const { organizationId } = parsed.data;

    if (organizationId === null) {
      if (!ctx.user.isPlatformAdmin) {
        return NextResponse.json(
          { success: false, error: "Organization selection is required" },
          { status: 403 },
        );
      }

      await db
        .update(users)
        .set({ activeOrganizationId: null, updatedAt: new Date() })
        .where(eq(users.id, ctx.user.id));

      return NextResponse.json({
        success: true,
        activeOrganizationId: null,
      });
    }

    const membership = ctx.memberships.find(
      (m) => m.organizationId === organizationId,
    );
    if (!membership) {
      return NextResponse.json(
        {
          success: false,
          error: "Access denied: you are not an active member of this organization",
        },
        { status: 403 },
      );
    }

    await db
      .update(users)
      .set({ activeOrganizationId: membership.organizationId, updatedAt: new Date() })
      .where(eq(users.id, ctx.user.id));

    return NextResponse.json({
      success: true,
      activeOrganizationId: membership.organizationId,
    });
  } catch {
    return NextResponse.json(
      { success: false, error: "Unable to switch organization" },
      { status: 500 },
    );
  }
}
