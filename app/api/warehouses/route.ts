import { and, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getCurrentSessionContext } from "@/lib/auth";
import {
  getAssignedWarehouseIds,
  isPgUniqueViolation,
} from "@/lib/catalog-auth";
import { db } from "@/lib/dbconfig";
import { recordActivityEvent } from "@/lib/live-queries";
import { hasPermission } from "@/lib/permissions";
import {
  organizationMemberships,
  users,
  warehouseAssignments,
  warehouseProducts,
  warehouses,
} from "@/lib/schema";
import {
  WAREHOUSE_STATUSES,
  warehouseCreateSchema,
} from "@/lib/validations";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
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
      "warehouses:view",
      ctx.user.isPlatformAdmin,
    )
  ) {
    return NextResponse.json(
      { success: false, error: "Forbidden: warehouse access denied" },
      { status: 403 },
    );
  }

  const orgId = ctx.activeMembership.organizationId;
  const assignedIds = await getAssignedWarehouseIds(ctx);

  const { searchParams } = new URL(request.url);
  const search = (searchParams.get("search") || "").trim();
  const statusParam = (searchParams.get("status") || "").trim();
  const page = Math.max(1, Number.parseInt(searchParams.get("page") || "1", 10) || 1);
  const limit = Math.min(
    100,
    Math.max(1, Number.parseInt(searchParams.get("limit") || "20", 10) || 20),
  );
  const offset = (page - 1) * limit;

  // Base tenant + assignment scope
  const scopeConditions = [eq(warehouses.organizationId, orgId)];
  if (assignedIds !== null) {
    if (assignedIds.length === 0) {
      return NextResponse.json({
        success: true,
        warehouses: [],
        summary: { total: 0, active: 0, inactive: 0, maintenance: 0 },
        pagination: { page, limit, totalCount: 0, totalPages: 1 },
        assignableMembers: [],
      });
    }
    scopeConditions.push(inArray(warehouses.id, assignedIds));
  }

  // Summary counts across authorized warehouses
  const summaryRows = await db
    .select({
      status: warehouses.status,
      count: sql<number>`count(*)::int`,
    })
    .from(warehouses)
    .where(and(...scopeConditions))
    .groupBy(warehouses.status);

  const summary = { total: 0, active: 0, inactive: 0, maintenance: 0 };
  for (const row of summaryRows) {
    summary.total += row.count;
    if (row.status === "ACTIVE") summary.active = row.count;
    if (row.status === "INACTIVE") summary.inactive = row.count;
    if (row.status === "MAINTENANCE") summary.maintenance = row.count;
  }

  // Filtered query
  const filterConditions = [...scopeConditions];
  if (search) {
    const pattern = `%${search}%`;
    filterConditions.push(
      or(
        ilike(warehouses.name, pattern),
        ilike(warehouses.code, pattern),
        ilike(warehouses.city, pattern),
      )!,
    );
  }
  if (
    statusParam &&
    (WAREHOUSE_STATUSES as readonly string[]).includes(statusParam)
  ) {
    filterConditions.push(
      eq(
        warehouses.status,
        statusParam as (typeof WAREHOUSE_STATUSES)[number],
      ),
    );
  }

  const [{ totalCount }] = await db
    .select({ totalCount: sql<number>`count(*)::int` })
    .from(warehouses)
    .where(and(...filterConditions));

  const rows = await db
    .select()
    .from(warehouses)
    .where(and(...filterConditions))
    .orderBy(desc(warehouses.createdAt))
    .limit(limit)
    .offset(offset);

  const whIds = rows.map((r) => r.id);

  // Associated product counts + assigned managers
  const productCountsMap = new Map<string, number>();
  const managersMap = new Map<string, string[]>();

  if (whIds.length > 0) {
    const countRows = await db
      .select({
        warehouseId: warehouseProducts.warehouseId,
        count: sql<number>`count(*)::int`,
      })
      .from(warehouseProducts)
      .where(
        and(
          eq(warehouseProducts.organizationId, orgId),
          inArray(warehouseProducts.warehouseId, whIds),
        ),
      )
      .groupBy(warehouseProducts.warehouseId);

    for (const c of countRows) {
      productCountsMap.set(c.warehouseId, c.count);
    }

    const assignmentRows = await db
      .select({
        warehouseId: warehouseAssignments.warehouseId,
        userId: warehouseAssignments.userId,
      })
      .from(warehouseAssignments)
      .where(
        and(
          eq(warehouseAssignments.organizationId, orgId),
          inArray(warehouseAssignments.warehouseId, whIds),
        ),
      );

    for (const a of assignmentRows) {
      const list = managersMap.get(a.warehouseId) ?? [];
      list.push(a.userId);
      managersMap.set(a.warehouseId, list);
    }
  }

  let assignableMembers: Array<{
    userId: string;
    name: string;
    email: string;
    role: string;
  }> = [];

  if (
    hasPermission(
      ctx.effectiveRole,
      "warehouses:assign_managers",
      ctx.user.isPlatformAdmin,
    )
  ) {
    assignableMembers = await db
      .select({
        userId: users.id,
        name: users.name,
        email: users.email,
        role: organizationMemberships.role,
      })
      .from(organizationMemberships)
      .innerJoin(users, eq(organizationMemberships.userId, users.id))
      .where(
        and(
          eq(organizationMemberships.organizationId, orgId),
          eq(organizationMemberships.status, "ACTIVE"),
          inArray(organizationMemberships.role, ["WAREHOUSE_MANAGER", "DRIVER"]),
        ),
      );
  }

  const enriched = rows.map((w) => ({
    ...w,
    productCount: productCountsMap.get(w.id) ?? 0,
    assignedManagerIds: managersMap.get(w.id) ?? [],
  }));

  return NextResponse.json({
    success: true,
    warehouses: enriched,
    summary,
    pagination: {
      page,
      limit,
      totalCount,
      totalPages: Math.max(1, Math.ceil(totalCount / limit)),
    },
    assignableMembers,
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

  if (!ctx.activeMembership) {
    return NextResponse.json(
      { success: false, error: "No active organization selected" },
      { status: 403 },
    );
  }

  if (
    !hasPermission(
      ctx.effectiveRole,
      "warehouses:create",
      ctx.user.isPlatformAdmin,
    )
  ) {
    return NextResponse.json(
      { success: false, error: "Only organization admins can create warehouses" },
      { status: 403 },
    );
  }

  try {
    const body = await request.json();
    const parsed = warehouseCreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: parsed.error.issues[0]?.message || "Invalid warehouse input",
        },
        { status: 400 },
      );
    }

    const orgId = ctx.activeMembership.organizationId;
    const data = parsed.data;

    // Validate assignedManagerIds belong to this organization
    const managerIds = data.assignedManagerIds
      ? Array.from(new Set(data.assignedManagerIds))
      : [];

    if (managerIds.length > 0) {
      const validMembers = await db
        .select({ userId: organizationMemberships.userId })
        .from(organizationMemberships)
        .where(
          and(
            eq(organizationMemberships.organizationId, orgId),
            eq(organizationMemberships.status, "ACTIVE"),
            inArray(organizationMemberships.userId, managerIds),
          ),
        );

      if (validMembers.length !== managerIds.length) {
        return NextResponse.json(
          {
            success: false,
            error: "One or more assigned managers do not belong to this organization",
          },
          { status: 400 },
        );
      }
    }

    const [created] = await db
      .insert(warehouses)
      .values({
        organizationId: orgId,
        code: data.code,
        name: data.name,
        description: data.description,
        address: data.address,
        city: data.city,
        state: data.state,
        country: data.country,
        postalCode: data.postalCode,
        latitude: data.latitude !== null ? data.latitude.toFixed(6) : null,
        longitude: data.longitude !== null ? data.longitude.toFixed(6) : null,
        capacity: data.capacity,
        capacityUnit: data.capacity !== null ? data.capacityUnit ?? "pallets" : data.capacityUnit,
        status: data.status,
      })
      .returning();

    if (managerIds.length > 0) {
      await db.insert(warehouseAssignments).values(
        managerIds.map((userId) => ({
          organizationId: orgId,
          warehouseId: created.id,
          userId,
        })),
      );
    }

    await recordActivityEvent({
      organizationId: orgId,
      actorId: ctx.user.id,
      eventType: "WAREHOUSE_CREATED",
      title: `Warehouse ${created.code} (${created.name}) created`,
    });

    return NextResponse.json(
      {
        success: true,
        warehouse: {
          ...created,
          productCount: 0,
          assignedManagerIds: managerIds,
        },
      },
      { status: 201 },
    );
  } catch (err) {
    if (isPgUniqueViolation(err)) {
      return NextResponse.json(
        {
          success: false,
          error: "A warehouse with this code already exists in your organization",
        },
        { status: 409 },
      );
    }
    return NextResponse.json(
      { success: false, error: "Unable to create warehouse" },
      { status: 500 },
    );
  }
}
