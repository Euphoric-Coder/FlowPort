import { and, eq, inArray } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentSessionContext } from "@/lib/auth";
import {
  getAuthorizedWarehouse,
  isPgUniqueViolation,
} from "@/lib/catalog-auth";
import { db } from "@/lib/dbconfig";
import { recordActivityEvent } from "@/lib/live-queries";
import { hasPermission } from "@/lib/permissions";
import {
  organizationMemberships,
  products,
  users,
  warehouseAssignments,
  warehouseProducts,
  warehouses,
} from "@/lib/schema";
import { warehouseUpdateSchema } from "@/lib/validations";

export const dynamic = "force-dynamic";

const uuidSchema = z.string().uuid();

export async function GET(
  _request: Request,
  { params }: { params: { id: string } },
) {
  const ctx = await getCurrentSessionContext();
  if (!ctx) {
    return NextResponse.json(
      { success: false, error: "Unauthorized" },
      { status: 401 },
    );
  }

  if (!uuidSchema.safeParse(params.id).success) {
    return NextResponse.json(
      { success: false, error: "Invalid warehouse ID" },
      { status: 400 },
    );
  }

  const access = await getAuthorizedWarehouse(ctx, params.id);
  if (!access.allowed) {
    return NextResponse.json(
      { success: false, error: access.error },
      { status: access.status },
    );
  }

  const orgId = access.warehouse.organizationId;

  const associatedProducts = await db
    .select({
      associationId: warehouseProducts.id,
      id: products.id,
      sku: products.sku,
      name: products.name,
      category: products.category,
      brand: products.brand,
      unitPrice: products.unitPrice,
      currency: products.currency,
      status: products.status,
      assignedAt: warehouseProducts.createdAt,
    })
    .from(warehouseProducts)
    .innerJoin(products, eq(warehouseProducts.productId, products.id))
    .where(
      and(
        eq(warehouseProducts.organizationId, orgId),
        eq(warehouseProducts.warehouseId, access.warehouse.id),
      ),
    );

  const assignments = await db
    .select({
      userId: users.id,
      name: users.name,
      email: users.email,
    })
    .from(warehouseAssignments)
    .innerJoin(users, eq(warehouseAssignments.userId, users.id))
    .where(
      and(
        eq(warehouseAssignments.organizationId, orgId),
        eq(warehouseAssignments.warehouseId, access.warehouse.id),
      ),
    );

  return NextResponse.json({
    success: true,
    warehouse: access.warehouse,
    associatedProducts,
    assignedManagers: assignments,
  });
}

export async function PATCH(
  request: Request,
  { params }: { params: { id: string } },
) {
  const ctx = await getCurrentSessionContext();
  if (!ctx) {
    return NextResponse.json(
      { success: false, error: "Unauthorized" },
      { status: 401 },
    );
  }

  if (!uuidSchema.safeParse(params.id).success) {
    return NextResponse.json(
      { success: false, error: "Invalid warehouse ID" },
      { status: 400 },
    );
  }

  if (
    !hasPermission(
      ctx.effectiveRole,
      "warehouses:update",
      ctx.user.isPlatformAdmin,
    )
  ) {
    return NextResponse.json(
      { success: false, error: "Forbidden: insufficient permissions to update warehouses" },
      { status: 403 },
    );
  }

  const access = await getAuthorizedWarehouse(ctx, params.id);
  if (!access.allowed) {
    return NextResponse.json(
      { success: false, error: access.error },
      { status: access.status },
    );
  }

  try {
    const body = await request.json();
    const parsed = warehouseUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: parsed.error.issues[0]?.message || "Invalid warehouse update payload",
        },
        { status: 400 },
      );
    }

    const data = parsed.data;
    const orgId = access.warehouse.organizationId;

    if (data.assignedManagerIds !== undefined) {
      if (
        !hasPermission(
          ctx.effectiveRole,
          "warehouses:assign_managers",
          ctx.user.isPlatformAdmin,
        )
      ) {
        return NextResponse.json(
          { success: false, error: "Only organization admins can assign warehouse managers" },
          { status: 403 },
        );
      }

      const uniqueIds = Array.from(new Set(data.assignedManagerIds));
      if (uniqueIds.length > 0) {
        const valid = await db
          .select({ userId: organizationMemberships.userId })
          .from(organizationMemberships)
          .where(
            and(
              eq(organizationMemberships.organizationId, orgId),
              eq(organizationMemberships.status, "ACTIVE"),
              inArray(organizationMemberships.userId, uniqueIds),
            ),
          );

        if (valid.length !== uniqueIds.length) {
          return NextResponse.json(
            { success: false, error: "Assigned users must be active members of this organization" },
            { status: 400 },
          );
        }
      }

      await db
        .delete(warehouseAssignments)
        .where(
          and(
            eq(warehouseAssignments.organizationId, orgId),
            eq(warehouseAssignments.warehouseId, access.warehouse.id),
          ),
        );

      if (uniqueIds.length > 0) {
        await db.insert(warehouseAssignments).values(
          uniqueIds.map((userId) => ({
            organizationId: orgId,
            warehouseId: access.warehouse.id,
            userId,
          })),
        );
      }
    }

    const updateValues: Partial<typeof warehouses.$inferInsert> = {
      updatedAt: new Date(),
    };
    if (data.code !== undefined) updateValues.code = data.code;
    if (data.name !== undefined) updateValues.name = data.name;
    if (data.description !== undefined) updateValues.description = data.description;
    if (data.address !== undefined) updateValues.address = data.address;
    if (data.city !== undefined) updateValues.city = data.city;
    if (data.state !== undefined) updateValues.state = data.state;
    if (data.country !== undefined) updateValues.country = data.country;
    if (data.postalCode !== undefined) updateValues.postalCode = data.postalCode;
    if (data.latitude !== undefined) {
      updateValues.latitude =
        data.latitude !== null ? data.latitude.toFixed(6) : null;
    }
    if (data.longitude !== undefined) {
      updateValues.longitude =
        data.longitude !== null ? data.longitude.toFixed(6) : null;
    }
    if (data.capacity !== undefined) updateValues.capacity = data.capacity;
    if (data.capacityUnit !== undefined) updateValues.capacityUnit = data.capacityUnit;
    if (data.status !== undefined) updateValues.status = data.status;

    const [updated] = await db
      .update(warehouses)
      .set(updateValues)
      .where(
        and(
          eq(warehouses.id, access.warehouse.id),
          eq(warehouses.organizationId, orgId),
        ),
      )
      .returning();

    await recordActivityEvent({
      organizationId: orgId,
      actorId: ctx.user.id,
      eventType: "WAREHOUSE_UPDATED",
      title: `Warehouse ${updated.code} (${updated.name}) updated`,
    });

    return NextResponse.json({ success: true, warehouse: updated });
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
      { success: false, error: "Unable to update warehouse" },
      { status: 500 },
    );
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: { id: string } },
) {
  const ctx = await getCurrentSessionContext();
  if (!ctx) {
    return NextResponse.json(
      { success: false, error: "Unauthorized" },
      { status: 401 },
    );
  }

  if (!uuidSchema.safeParse(params.id).success) {
    return NextResponse.json(
      { success: false, error: "Invalid warehouse ID" },
      { status: 400 },
    );
  }

  if (
    !hasPermission(
      ctx.effectiveRole,
      "warehouses:deactivate",
      ctx.user.isPlatformAdmin,
    )
  ) {
    return NextResponse.json(
      { success: false, error: "Only organization admins can deactivate warehouses" },
      { status: 403 },
    );
  }

  const access = await getAuthorizedWarehouse(ctx, params.id);
  if (!access.allowed) {
    return NextResponse.json(
      { success: false, error: access.error },
      { status: access.status },
    );
  }

  const orgId = access.warehouse.organizationId;

  const [deactivated] = await db
    .update(warehouses)
    .set({ status: "INACTIVE", updatedAt: new Date() })
    .where(
      and(
        eq(warehouses.id, access.warehouse.id),
        eq(warehouses.organizationId, orgId),
      ),
    )
    .returning();

  await recordActivityEvent({
    organizationId: orgId,
    actorId: ctx.user.id,
    eventType: "WAREHOUSE_DEACTIVATED",
    title: `Warehouse ${deactivated.code} deactivated`,
  });

  return NextResponse.json({ success: true, warehouse: deactivated });
}
