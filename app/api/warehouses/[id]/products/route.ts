import { and, eq } from "drizzle-orm";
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
import { products, warehouseProducts } from "@/lib/schema";
import { warehouseProductAssignSchema } from "@/lib/validations";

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

  const rows = await db
    .select({
      associationId: warehouseProducts.id,
      id: products.id,
      sku: products.sku,
      name: products.name,
      category: products.category,
      brand: products.brand,
      status: products.status,
      assignedAt: warehouseProducts.createdAt,
    })
    .from(warehouseProducts)
    .innerJoin(products, eq(warehouseProducts.productId, products.id))
    .where(
      and(
        eq(warehouseProducts.organizationId, access.warehouse.organizationId),
        eq(warehouseProducts.warehouseId, access.warehouse.id),
      ),
    );

  return NextResponse.json({ success: true, products: rows });
}

export async function POST(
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
      "warehouse_products:manage",
      ctx.user.isPlatformAdmin,
    )
  ) {
    return NextResponse.json(
      { success: false, error: "Forbidden: cannot manage warehouse products" },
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
    const parsed = warehouseProductAssignSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || "Invalid product ID" },
        { status: 400 },
      );
    }

    const orgId = access.warehouse.organizationId;

    const [product] = await db
      .select({ id: products.id, sku: products.sku, name: products.name })
      .from(products)
      .where(
        and(
          eq(products.id, parsed.data.productId),
          eq(products.organizationId, orgId),
        ),
      )
      .limit(1);

    if (!product) {
      return NextResponse.json(
        { success: false, error: "Product not found in active organization" },
        { status: 404 },
      );
    }

    const [association] = await db
      .insert(warehouseProducts)
      .values({
        organizationId: orgId,
        warehouseId: access.warehouse.id,
        productId: product.id,
      })
      .returning();

    await recordActivityEvent({
      organizationId: orgId,
      actorId: ctx.user.id,
      eventType: "WAREHOUSE_PRODUCT_ASSIGNED",
      title: `Assigned ${product.sku} to warehouse ${access.warehouse.code}`,
    });

    return NextResponse.json({ success: true, association }, { status: 201 });
  } catch (err) {
    if (isPgUniqueViolation(err)) {
      return NextResponse.json(
        { success: false, error: "Product is already assigned to this warehouse" },
        { status: 409 },
      );
    }
    return NextResponse.json(
      { success: false, error: "Unable to assign product to warehouse" },
      { status: 500 },
    );
  }
}

export async function DELETE(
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
      "warehouse_products:manage",
      ctx.user.isPlatformAdmin,
    )
  ) {
    return NextResponse.json(
      { success: false, error: "Forbidden: cannot manage warehouse products" },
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

  const { searchParams } = new URL(request.url);
  let productId = searchParams.get("productId");
  if (!productId) {
    try {
      const body = await request.json();
      productId = body?.productId ?? null;
    } catch {
      productId = null;
    }
  }

  if (!productId || !uuidSchema.safeParse(productId).success) {
    return NextResponse.json(
      { success: false, error: "Valid productId is required" },
      { status: 400 },
    );
  }

  const orgId = access.warehouse.organizationId;

  const deleted = await db
    .delete(warehouseProducts)
    .where(
      and(
        eq(warehouseProducts.organizationId, orgId),
        eq(warehouseProducts.warehouseId, access.warehouse.id),
        eq(warehouseProducts.productId, productId),
      ),
    )
    .returning();

  if (deleted.length === 0) {
    return NextResponse.json(
      { success: false, error: "Association not found" },
      { status: 404 },
    );
  }

  await recordActivityEvent({
    organizationId: orgId,
    actorId: ctx.user.id,
    eventType: "WAREHOUSE_PRODUCT_UNASSIGNED",
    title: `Removed product assignment from warehouse ${access.warehouse.code}`,
  });

  return NextResponse.json({ success: true });
}
