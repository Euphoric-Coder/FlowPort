import crypto from "crypto";
import { eq, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentSessionContext } from "@/lib/auth";
import { db } from "@/lib/dbconfig";
import { recordActivityEvent } from "@/lib/live-queries";
import {
  organizationMemberships,
  organizations,
  users,
} from "@/lib/schema";

export const dynamic = "force-dynamic";

const createOrgSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Organization name must be at least 2 characters")
    .max(200),
});

function toSlug(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120);
  return base || "organization";
}

export async function GET(request: Request) {
  const ctx = await getCurrentSessionContext();
  if (!ctx) {
    return NextResponse.json(
      { success: false, error: "Unauthorized" },
      { status: 401 },
    );
  }

  const { searchParams } = new URL(request.url);
  if (searchParams.get("scope") === "platform") {
    if (!ctx.user.isPlatformAdmin) {
      return NextResponse.json(
        { success: false, error: "Platform administrator access required" },
        { status: 403 },
      );
    }

    const allOrgs = await db
      .select({
        id: organizations.id,
        name: organizations.name,
        slug: organizations.slug,
        status: organizations.status,
        createdAt: organizations.createdAt,
        memberCount: sql<number>`count(${organizationMemberships.id})::int`,
      })
      .from(organizations)
      .leftJoin(
        organizationMemberships,
        eq(organizations.id, organizationMemberships.organizationId),
      )
      .groupBy(organizations.id);

    return NextResponse.json({ success: true, organizations: allOrgs });
  }

  return NextResponse.json({
    success: true,
    memberships: ctx.memberships,
    activeOrganizationId: ctx.activeMembership?.organizationId ?? null,
  });
}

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
    const parsed = createOrgSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: parsed.error.issues[0]?.message || "Invalid organization name",
        },
        { status: 400 },
      );
    }

    const baseSlug = toSlug(parsed.data.name);
    const existingSlug = await db
      .select({ id: organizations.id })
      .from(organizations)
      .where(eq(organizations.slug, baseSlug))
      .limit(1);

    const slug =
      existingSlug.length === 0
        ? baseSlug
        : `${baseSlug}-${crypto.randomBytes(3).toString("hex")}`;

    const [createdOrg] = await db
      .insert(organizations)
      .values({
        name: parsed.data.name,
        slug,
        status: "ACTIVE",
      })
      .returning({
        id: organizations.id,
        name: organizations.name,
        slug: organizations.slug,
        status: organizations.status,
      });

    // Creator becomes ORGANIZATION_ADMIN (never PLATFORM_ADMIN)
    await db.insert(organizationMemberships).values({
      organizationId: createdOrg.id,
      userId: ctx.user.id,
      role: "ORGANIZATION_ADMIN",
      status: "ACTIVE",
    });

    await db
      .update(users)
      .set({ activeOrganizationId: createdOrg.id, updatedAt: new Date() })
      .where(eq(users.id, ctx.user.id));

    await recordActivityEvent({
      organizationId: createdOrg.id,
      actorId: ctx.user.id,
      eventType: "ORGANIZATION_CREATED",
      title: `${createdOrg.name} workspace created`,
    });

    return NextResponse.json(
      {
        success: true,
        organization: createdOrg,
      },
      { status: 201 },
    );
  } catch {
    return NextResponse.json(
      { success: false, error: "Failed to create organization" },
      { status: 500 },
    );
  }
}
