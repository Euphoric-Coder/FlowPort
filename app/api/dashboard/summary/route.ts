import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getCurrentSessionContext } from "@/lib/auth";
import { getAssignedWarehouseIds } from "@/lib/catalog-auth";
import { db } from "@/lib/dbconfig";
import { hasPermission } from "@/lib/permissions";
import { products, warehouseProducts, warehouses } from "@/lib/schema";

export const dynamic = "force-dynamic";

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

  const orgId = ctx.activeMembership.organizationId;

  // Warehouses summary (only if permitted)
  const warehouseSummary = { total: 0, active: 0, inactive: 0, maintenance: 0 };
  let warehousesPreview: Array<{
    id: string;
    code: string;
    name: string;
    city: string;
    country: string;
    capacity: number | null;
    capacityUnit: string | null;
    status: string;
    productCount: number;
  }> = [];

  if (
    hasPermission(
      ctx.effectiveRole,
      "warehouses:view",
      ctx.user.isPlatformAdmin,
    )
  ) {
    const assignedIds = await getAssignedWarehouseIds(ctx);
    const whConditions = [eq(warehouses.organizationId, orgId)];
    if (assignedIds !== null) {
      if (assignedIds.length > 0) {
        whConditions.push(inArray(warehouses.id, assignedIds));
      } else {
        whConditions.push(sql`false`);
      }
    }

    const whStatusRows = await db
      .select({
        status: warehouses.status,
        count: sql<number>`count(*)::int`,
      })
      .from(warehouses)
      .where(and(...whConditions))
      .groupBy(warehouses.status);

    for (const r of whStatusRows) {
      warehouseSummary.total += r.count;
      if (r.status === "ACTIVE") warehouseSummary.active = r.count;
      if (r.status === "INACTIVE") warehouseSummary.inactive = r.count;
      if (r.status === "MAINTENANCE") warehouseSummary.maintenance = r.count;
    }

    const previewRows = await db
      .select({
        id: warehouses.id,
        code: warehouses.code,
        name: warehouses.name,
        city: warehouses.city,
        country: warehouses.country,
        capacity: warehouses.capacity,
        capacityUnit: warehouses.capacityUnit,
        status: warehouses.status,
      })
      .from(warehouses)
      .where(and(...whConditions))
      .orderBy(desc(warehouses.createdAt))
      .limit(5);

    const previewIds = previewRows.map((w) => w.id);
    const prodCounts = new Map<string, number>();
    if (previewIds.length > 0) {
      const counts = await db
        .select({
          warehouseId: warehouseProducts.warehouseId,
          count: sql<number>`count(*)::int`,
        })
        .from(warehouseProducts)
        .where(
          and(
            eq(warehouseProducts.organizationId, orgId),
            inArray(warehouseProducts.warehouseId, previewIds),
          ),
        )
        .groupBy(warehouseProducts.warehouseId);
      for (const c of counts) prodCounts.set(c.warehouseId, c.count);
    }

    warehousesPreview = previewRows.map((w) => ({
      ...w,
      productCount: prodCounts.get(w.id) ?? 0,
    }));
  }

  // Products summary (only if permitted)
  const productSummary = {
    total: 0,
    active: 0,
    inactive: 0,
    discontinued: 0,
  };
  let productsPreview: Array<{
    id: string;
    sku: string;
    name: string;
    category: string;
    unitPrice: string | null;
    currency: string;
    status: string;
  }> = [];

  if (
    hasPermission(
      ctx.effectiveRole,
      "products:view",
      ctx.user.isPlatformAdmin,
    )
  ) {
    const prodConditions = [eq(products.organizationId, orgId)];
    if (ctx.effectiveRole === "MERCHANT") {
      prodConditions.push(eq(products.ownerUserId, ctx.user.id));
    }

    const prodStatusRows = await db
      .select({
        status: products.status,
        count: sql<number>`count(*)::int`,
      })
      .from(products)
      .where(and(...prodConditions))
      .groupBy(products.status);

    for (const r of prodStatusRows) {
      productSummary.total += r.count;
      if (r.status === "ACTIVE") productSummary.active = r.count;
      if (r.status === "INACTIVE") productSummary.inactive = r.count;
      if (r.status === "DISCONTINUED") productSummary.discontinued = r.count;
    }

    productsPreview = await db
      .select({
        id: products.id,
        sku: products.sku,
        name: products.name,
        category: products.category,
        unitPrice: products.unitPrice,
        currency: products.currency,
        status: products.status,
      })
      .from(products)
      .where(and(...prodConditions))
      .orderBy(desc(products.createdAt))
      .limit(6);
  }

  const [{ associationCount }] = await db
    .select({ associationCount: sql<number>`count(*)::int` })
    .from(warehouseProducts)
    .where(eq(warehouseProducts.organizationId, orgId));

  return NextResponse.json({
    success: true,
    warehouses: warehouseSummary,
    products: productSummary,
    associationCount,
    warehousesPreview,
    productsPreview,
  });
}
