import { and, eq, inArray } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentSessionContext } from "@/lib/auth";
import {
  getAssignedWarehouseIds,
  getAuthorizedProduct,
  isPgUniqueViolation,
} from "@/lib/catalog-auth";
import { db } from "@/lib/dbconfig";
import { recordActivityEvent } from "@/lib/live-queries";
import { hasPermission } from "@/lib/permissions";
import { products, warehouseProducts, warehouses } from "@/lib/schema";
import { productUpdateSchema } from "@/lib/validations";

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
      { success: false, error: "Invalid product ID" },
      { status: 400 },
    );
  }

  const access = await getAuthorizedProduct(ctx, params.id);
  if (!access.allowed) {
    return NextResponse.json(
      { success: false, error: access.error },
      { status: access.status },
    );
  }

  const associatedWarehouses = await db
    .select({
      id: warehouses.id,
      code: warehouses.code,
      name: warehouses.name,
      city: warehouses.city,
      status: warehouses.status,
    })
    .from(warehouseProducts)
    .innerJoin(warehouses, eq(warehouseProducts.warehouseId, warehouses.id))
    .where(
      and(
        eq(warehouseProducts.organizationId, access.product.organizationId),
        eq(warehouseProducts.productId, access.product.id),
      ),
    );

  return NextResponse.json({
    success: true,
    product: access.product,
    associatedWarehouses,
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
      { success: false, error: "Invalid product ID" },
      { status: 400 },
    );
  }

  if (
    !hasPermission(
      ctx.effectiveRole,
      "products:update",
      ctx.user.isPlatformAdmin,
    )
  ) {
    return NextResponse.json(
      { success: false, error: "Forbidden: cannot update products" },
      { status: 403 },
    );
  }

  const access = await getAuthorizedProduct(ctx, params.id);
  if (!access.allowed) {
    return NextResponse.json(
      { success: false, error: access.error },
      { status: access.status },
    );
  }

  try {
    const body = await request.json();
    const parsed = productUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: parsed.error.issues[0]?.message || "Invalid product update payload",
        },
        { status: 400 },
      );
    }

    const data = parsed.data;
    const orgId = access.product.organizationId;

    if (data.warehouseIds !== undefined) {
      if (
        !hasPermission(
          ctx.effectiveRole,
          "warehouse_products:manage",
          ctx.user.isPlatformAdmin,
        )
      ) {
        return NextResponse.json(
          {
            success: false,
            error: "Your role cannot modify warehouse associations",
          },
          { status: 403 },
        );
      }

      const uniqueWhIds = Array.from(new Set(data.warehouseIds));
      const assignedIds = await getAssignedWarehouseIds(ctx);

      if (uniqueWhIds.length > 0) {
        if (assignedIds !== null) {
          const allAssigned = uniqueWhIds.every((id) => assignedIds.includes(id));
          if (!allAssigned) {
            return NextResponse.json(
              {
                success: false,
                error: "You can only associate products with warehouses assigned to you",
              },
              { status: 403 },
            );
          }
        }

        const validWh = await db
          .select({ id: warehouses.id })
          .from(warehouses)
          .where(
            and(
              eq(warehouses.organizationId, orgId),
              inArray(warehouses.id, uniqueWhIds),
            ),
          );

        if (validWh.length !== uniqueWhIds.length) {
          return NextResponse.json(
            {
              success: false,
              error: "One or more warehouses do not belong to this organization",
            },
            { status: 400 },
          );
        }
      }

      await db
        .delete(warehouseProducts)
        .where(
          and(
            eq(warehouseProducts.organizationId, orgId),
            eq(warehouseProducts.productId, access.product.id),
          ),
        );

      if (uniqueWhIds.length > 0) {
        await db.insert(warehouseProducts).values(
          uniqueWhIds.map((warehouseId) => ({
            organizationId: orgId,
            warehouseId,
            productId: access.product.id,
          })),
        );
      }
    }

    const updateValues: Partial<typeof products.$inferInsert> = {
      updatedAt: new Date(),
    };
    if (data.sku !== undefined) updateValues.sku = data.sku;
    if (data.name !== undefined) updateValues.name = data.name;
    if (data.description !== undefined) updateValues.description = data.description;
    if (data.category !== undefined) updateValues.category = data.category;
    if (data.brand !== undefined) updateValues.brand = data.brand;
    if (data.unitPrice !== undefined) {
      updateValues.unitPrice =
        data.unitPrice !== null ? data.unitPrice.toFixed(2) : null;
    }
    if (data.currency !== undefined) updateValues.currency = data.currency;
    if (data.weight !== undefined) {
      updateValues.weight =
        data.weight !== null ? data.weight.toFixed(3) : null;
    }
    if (data.dimensions !== undefined) updateValues.dimensions = data.dimensions;
    if (data.status !== undefined) updateValues.status = data.status;

    const [updated] = await db
      .update(products)
      .set(updateValues)
      .where(
        and(
          eq(products.id, access.product.id),
          eq(products.organizationId, orgId),
        ),
      )
      .returning();

    await recordActivityEvent({
      organizationId: orgId,
      actorId: ctx.user.id,
      eventType: "PRODUCT_UPDATED",
      title: `Product ${updated.sku} (${updated.name}) updated`,
    });

    return NextResponse.json({ success: true, product: updated });
  } catch (err) {
    if (isPgUniqueViolation(err)) {
      return NextResponse.json(
        {
          success: false,
          error: "A product with this SKU already exists in your organization",
        },
        { status: 409 },
      );
    }
    return NextResponse.json(
      { success: false, error: "Unable to update product" },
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
      { success: false, error: "Invalid product ID" },
      { status: 400 },
    );
  }

  if (
    !hasPermission(
      ctx.effectiveRole,
      "products:deactivate",
      ctx.user.isPlatformAdmin,
    )
  ) {
    return NextResponse.json(
      { success: false, error: "Forbidden: cannot deactivate products" },
      { status: 403 },
    );
  }

  const access = await getAuthorizedProduct(ctx, params.id);
  if (!access.allowed) {
    return NextResponse.json(
      { success: false, error: access.error },
      { status: access.status },
    );
  }

  const orgId = access.product.organizationId;

  const [deactivated] = await db
    .update(products)
    .set({ status: "INACTIVE", updatedAt: new Date() })
    .where(
      and(
        eq(products.id, access.product.id),
        eq(products.organizationId, orgId),
      ),
    )
    .returning();

  await recordActivityEvent({
    organizationId: orgId,
    actorId: ctx.user.id,
    eventType: "PRODUCT_DEACTIVATED",
    title: `Product ${deactivated.sku} deactivated`,
  });

  return NextResponse.json({ success: true, product: deactivated });
}
