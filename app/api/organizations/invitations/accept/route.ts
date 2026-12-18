import crypto from "crypto";
import { and, eq, gt } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentSessionContext } from "@/lib/auth";
import { db } from "@/lib/dbconfig";
import { recordActivityEvent } from "@/lib/live-queries";
import { isAssignableOrgRole, ROLE_LABELS } from "@/lib/permissions";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  organizationInvitations,
  organizationMemberships,
  organizations,
  users,
} from "@/lib/schema";

export const dynamic = "force-dynamic";

const acceptSchema = z.object({
  token: z.string().trim().min(10, "Invalid invitation token").max(200),
});

export async function POST(request: Request) {
  const ctx = await getCurrentSessionContext();
  if (!ctx) {
    return NextResponse.json(
      { success: false, error: "Unauthorized" },
      { status: 401 },
    );
  }

  const rate = checkRateLimit(`accept-invite:${ctx.user.id}`, 10, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { success: false, error: "Too many attempts. Please wait and try again." },
      { status: 429 },
    );
  }

  try {
    const body = await request.json();
    const parsed = acceptSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: parsed.error.issues[0]?.message || "Invalid invitation token",
        },
        { status: 400 },
      );
    }

    const tokenHash = crypto
      .createHash("sha256")
      .update(parsed.data.token)
      .digest("hex");

    const now = new Date();
    const [invitation] = await db
      .select({
        id: organizationInvitations.id,
        organizationId: organizationInvitations.organizationId,
        email: organizationInvitations.email,
        role: organizationInvitations.role,
        organizationName: organizations.name,
        organizationStatus: organizations.status,
      })
      .from(organizationInvitations)
      .innerJoin(
        organizations,
        eq(organizationInvitations.organizationId, organizations.id),
      )
      .where(
        and(
          eq(organizationInvitations.tokenHash, tokenHash),
          eq(organizationInvitations.status, "PENDING"),
          gt(organizationInvitations.expiresAt, now),
        ),
      )
      .limit(1);

    if (!invitation || invitation.organizationStatus !== "ACTIVE") {
      return NextResponse.json(
        {
          success: false,
          error: "Invitation is invalid or has expired",
        },
        { status: 404 },
      );
    }

    if (invitation.email.toLowerCase() !== ctx.user.email.toLowerCase()) {
      return NextResponse.json(
        {
          success: false,
          error: "This invitation was issued to a different email address",
        },
        { status: 403 },
      );
    }

    if (!isAssignableOrgRole(invitation.role)) {
      return NextResponse.json(
        { success: false, error: "Invalid invitation role" },
        { status: 403 },
      );
    }

    const existingMembership = await db
      .select({ id: organizationMemberships.id })
      .from(organizationMemberships)
      .where(
        and(
          eq(organizationMemberships.organizationId, invitation.organizationId),
          eq(organizationMemberships.userId, ctx.user.id),
        ),
      )
      .limit(1);

    if (existingMembership.length === 0) {
      await db.insert(organizationMemberships).values({
        organizationId: invitation.organizationId,
        userId: ctx.user.id,
        role: invitation.role,
        status: "ACTIVE",
      });
    } else {
      await db
        .update(organizationMemberships)
        .set({
          role: invitation.role,
          status: "ACTIVE",
          updatedAt: now,
        })
        .where(eq(organizationMemberships.id, existingMembership[0].id));
    }

    await db
      .update(organizationInvitations)
      .set({ status: "ACCEPTED", acceptedAt: now })
      .where(eq(organizationInvitations.id, invitation.id));

    await db
      .update(users)
      .set({
        activeOrganizationId: invitation.organizationId,
        updatedAt: now,
      })
      .where(eq(users.id, ctx.user.id));

    await recordActivityEvent({
      organizationId: invitation.organizationId,
      actorId: ctx.user.id,
      eventType: "MEMBER_JOINED",
      title: `${ctx.user.name} joined as ${ROLE_LABELS[invitation.role]}`,
    });

    return NextResponse.json({
      success: true,
      organizationId: invitation.organizationId,
      organizationName: invitation.organizationName,
    });
  } catch {
    return NextResponse.json(
      { success: false, error: "Failed to accept invitation" },
      { status: 500 },
    );
  }
}
