import { and, desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentSessionContext } from "@/lib/auth";
import { db } from "@/lib/dbconfig";
import { recordActivityEvent } from "@/lib/live-queries";
import {
  hasPermission,
  isAssignableOrgRole,
  ROLE_LABELS,
} from "@/lib/permissions";
import {
  organizationInvitations,
  organizationMemberships,
  users,
} from "@/lib/schema";

export const dynamic = "force-dynamic";

const updateMemberSchema = z.object({
  membershipId: z.string().uuid(),
  role: z.string().optional(),
  status: z.enum(["ACTIVE", "SUSPENDED"]).optional(),
});

export async function GET() {
  const ctx = await getCurrentSessionContext();
  if (!ctx) {
    return NextResponse.json(
      { success: false, error: "Unauthorized" },
      { status: 401 },
    );
  }

  if (!ctx.activeMembership) {
    return NextResponse.json(
      { success: false, error: "No active organization selected" },
      { status: 403 },
    );
  }

  if (
    !hasPermission(
      ctx.effectiveRole,
      "org:view_members",
      ctx.user.isPlatformAdmin,
    )
  ) {
    return NextResponse.json(
      { success: false, error: "Insufficient permissions to view members" },
      { status: 403 },
    );
  }

  const orgId = ctx.activeMembership.organizationId;

  const members = await db
    .select({
      id: organizationMemberships.id,
      userId: organizationMemberships.userId,
      name: users.name,
      email: users.email,
      role: organizationMemberships.role,
      status: organizationMemberships.status,
      createdAt: organizationMemberships.createdAt,
    })
    .from(organizationMemberships)
    .innerJoin(users, eq(organizationMemberships.userId, users.id))
    .where(eq(organizationMemberships.organizationId, orgId))
    .orderBy(organizationMemberships.createdAt);

  const invitations = await db
    .select({
      id: organizationInvitations.id,
      email: organizationInvitations.email,
      role: organizationInvitations.role,
      status: organizationInvitations.status,
      expiresAt: organizationInvitations.expiresAt,
      createdAt: organizationInvitations.createdAt,
    })
    .from(organizationInvitations)
    .where(eq(organizationInvitations.organizationId, orgId))
    .orderBy(desc(organizationInvitations.createdAt));

  return NextResponse.json({
    success: true,
    organizationId: orgId,
    members,
    invitations,
  });
}

export async function PATCH(request: Request) {
  const ctx = await getCurrentSessionContext();
  if (!ctx) {
    return NextResponse.json(
      { success: false, error: "Unauthorized" },
      { status: 401 },
    );
  }

  if (!ctx.activeMembership) {
    return NextResponse.json(
      { success: false, error: "No active organization selected" },
      { status: 403 },
    );
  }

  if (
    !hasPermission(
      ctx.effectiveRole,
      "org:manage_members",
      ctx.user.isPlatformAdmin,
    )
  ) {
    return NextResponse.json(
      { success: false, error: "Insufficient permissions to update members" },
      { status: 403 },
    );
  }

  try {
    const body = await request.json();
    const parsed = updateMemberSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Invalid member update payload" },
        { status: 400 },
      );
    }

    const { membershipId, role, status } = parsed.data;
    if (role !== undefined && !isAssignableOrgRole(role)) {
      return NextResponse.json(
        { success: false, error: "Cannot assign restricted or invalid role" },
        { status: 403 },
      );
    }

    const orgId = ctx.activeMembership.organizationId;

    const [target] = await db
      .select({
        id: organizationMemberships.id,
        userId: organizationMemberships.userId,
        role: organizationMemberships.role,
        status: organizationMemberships.status,
      })
      .from(organizationMemberships)
      .where(
        and(
          eq(organizationMemberships.id, membershipId),
          eq(organizationMemberships.organizationId, orgId),
        ),
      )
      .limit(1);

    if (!target) {
      return NextResponse.json(
        { success: false, error: "Member not found in active organization" },
        { status: 404 },
      );
    }

    // Prevent demoting or suspending the last active ORGANIZATION_ADMIN
    const removingAdmin =
      target.role === "ORGANIZATION_ADMIN" &&
      target.status === "ACTIVE" &&
      ((role !== undefined && role !== "ORGANIZATION_ADMIN") ||
        status === "SUSPENDED");

    if (removingAdmin) {
      const admins = await db
        .select({ id: organizationMemberships.id })
        .from(organizationMemberships)
        .where(
          and(
            eq(organizationMemberships.organizationId, orgId),
            eq(organizationMemberships.role, "ORGANIZATION_ADMIN"),
            eq(organizationMemberships.status, "ACTIVE"),
          ),
        );

      if (admins.length <= 1) {
        return NextResponse.json(
          {
            success: false,
            error: "Organization must retain at least one active administrator",
          },
          { status: 400 },
        );
      }
    }

    const nextRole =
      role && isAssignableOrgRole(role) ? role : target.role;
    const nextStatus = status ?? target.status;

    const [updated] = await db
      .update(organizationMemberships)
      .set({
        role: nextRole,
        status: nextStatus,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(organizationMemberships.id, membershipId),
          eq(organizationMemberships.organizationId, orgId),
        ),
      )
      .returning({
        id: organizationMemberships.id,
        role: organizationMemberships.role,
        status: organizationMemberships.status,
      });

    if (role && role !== target.role) {
      await recordActivityEvent({
        organizationId: orgId,
        actorId: ctx.user.id,
        eventType: "MEMBER_ROLE_UPDATED",
        title: `Member role updated to ${ROLE_LABELS[nextRole]}`,
      });
    }

    return NextResponse.json({ success: true, member: updated });
  } catch {
    return NextResponse.json(
      { success: false, error: "Failed to update member" },
      { status: 500 },
    );
  }
}
