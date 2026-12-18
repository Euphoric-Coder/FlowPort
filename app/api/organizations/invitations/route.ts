import crypto from "crypto";
import { and, eq } from "drizzle-orm";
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

const inviteSchema = z.object({
  email: z.string().trim().email("Enter a valid email address").max(255),
  role: z.string().min(1),
});

export async function POST(request: Request) {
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
      "org:invite_members",
      ctx.user.isPlatformAdmin,
    )
  ) {
    return NextResponse.json(
      { success: false, error: "Only organization admins can invite members" },
      { status: 403 },
    );
  }

  try {
    const body = await request.json();
    const parsed = inviteSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: parsed.error.issues[0]?.message || "Invalid invitation details",
        },
        { status: 400 },
      );
    }

    if (!isAssignableOrgRole(parsed.data.role)) {
      return NextResponse.json(
        { success: false, error: "Invalid or restricted role selection" },
        { status: 403 },
      );
    }

    const email = parsed.data.email.toLowerCase();
    const orgId = ctx.activeMembership.organizationId;

    // Check if user already holds an active membership in this organization
    const existingMember = await db
      .select({ id: organizationMemberships.id })
      .from(organizationMemberships)
      .innerJoin(users, eq(organizationMemberships.userId, users.id))
      .where(
        and(
          eq(organizationMemberships.organizationId, orgId),
          eq(users.email, email),
          eq(organizationMemberships.status, "ACTIVE"),
        ),
      )
      .limit(1);

    if (existingMember.length > 0) {
      return NextResponse.json(
        {
          success: false,
          error: "This user is already an active member of the organization",
        },
        { status: 409 },
      );
    }

    const rawToken = crypto.randomBytes(24).toString("hex");
    const tokenHash = crypto
      .createHash("sha256")
      .update(rawToken)
      .digest("hex");
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    const [invitation] = await db
      .insert(organizationInvitations)
      .values({
        organizationId: orgId,
        email,
        role: parsed.data.role,
        tokenHash,
        invitedByUserId: ctx.user.id,
        status: "PENDING",
        expiresAt,
      })
      .returning({
        id: organizationInvitations.id,
        email: organizationInvitations.email,
        role: organizationInvitations.role,
        status: organizationInvitations.status,
        expiresAt: organizationInvitations.expiresAt,
      });

    await recordActivityEvent({
      organizationId: orgId,
      actorId: ctx.user.id,
      eventType: "MEMBER_INVITED",
      title: `Invited a new ${ROLE_LABELS[parsed.data.role]}`,
    });

    return NextResponse.json(
      {
        success: true,
        invitation,
        inviteToken: rawToken,
      },
      { status: 201 },
    );
  } catch {
    return NextResponse.json(
      { success: false, error: "Failed to create invitation" },
      { status: 500 },
    );
  }
}
