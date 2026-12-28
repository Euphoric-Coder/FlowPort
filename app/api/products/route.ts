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
  products,
  warehouseProducts,
  warehouses,
} from "@/lib/schema";
import {
  PRODUCT_CATEGORIES,
  PRODUCT_STATUSES,
  productCreateSchema,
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
      "products:view",
      ctx.user.isPlatformAdmin,
    )
  ) {
    return NextResponse.json(
      { success: false, error: "Forbidden: product catalog access denied" },
      { status: 403 },
    );
  }

  const orgId = ctx.activeMembership.organizationId;
  const { searchParams } = new URL(request.url);
  const search = (searchParams.get("search") || "").trim();
  const categoryParam = (searchParams.get("category") || "").trim();
  const statusParam = (searchParams.get("status") || "").trim();
  const page = Math.max(1, Number.parseInt(searchParams.get("page") || "1", 10) || 1);
  const limit = Math.min(
    100,
    Math.max(1, Number.parseInt(searchParams.get("limit") || "20", 10) || 20),
  );
  const offset = (page - 1) * limit;

  // Scope products: merchants see only their own products
  const scopeConditions = [eq(products.organizationId, orgId)];
  if (ctx.effectiveRole === "MERCHANT") {
    scopeConditions.push(eq(products.ownerUserId, ctx.user.id));
  }

  const summaryRows = await db
    .select({
      status: products.status,
      count: sql<number>`count(*)::int`,
    })
    .from(products)
    .where(and(...scopeConditions))
    .groupBy(products.status);

  const summary = { total: 0, active: 0, inactive: 0, discontinued: 0 };
  for (const row of summaryRows) {
    summary.total += row.count;
    if (row.status === "ACTIVE") summary.active = row.count;
    if (row.status === "INACTIVE") summary.inactive = row.count;
    if (row.status === "DISCONTINUED") summary.discontinued = row.count;
  }

  const filterConditions = [...scopeConditions];
  if (search) {
    const pattern = `%${search}%`;
    filterConditions.push(
      or(ilike(products.name, pattern), ilike(products.sku, pattern))!,
    );
  }
  if (
    categoryParam &&
    (PRODUCT_CATEGORIES as readonly string[]).includes(categoryParam)
  ) {
    filterConditions.push(eq(products.category, categoryParam));
  }
  if (
    statusParam &&
    (PRODUCT_STATUSES as readonly string[]).includes(statusParam)
  ) {
    filterConditions.push(
      eq(products.status, statusParam as (typeof PRODUCT_STATUSES)[number]),
    );
  }

  const [{ totalCount }] = await db
    .select({ totalCount: sql<number>`count(*)::int` })
    .from(products)
    .where(and(...filterConditions));

  const rows = await db
    .select()
    .from(products)
    .where(and(...filterConditions))
    .orderBy(desc(products.createdAt))
    .limit(limit)
    .offset(offset);

  const prodIds = rows.map((p) => p.id);
  const warehousesByProduct = new Map<
    string,
    Array<{ id: string; code: string; name: string }>
  >();

  if (prodIds.length > 0) {
    const assocRows = await db
      .select({
        productId: warehouseProducts.productId,
        warehouseId: warehouses.id,
        code: warehouses.code,
        name: warehouses.name,
      })
      .from(warehouseProducts)
      .innerJoin(warehouses, eq(warehouseProducts.warehouseId, warehouses.id))
      .where(
        and(
          eq(warehouseProducts.organizationId, orgId),
          inArray(warehouseProducts.productId, prodIds),
        ),
      );

    for (const a of assocRows) {
      const list = warehousesByProduct.get(a.productId) ?? [];
      list.push({ id: a.warehouseId, code: a.code, name: a.name });
      warehousesByProduct.set(a.productId, list);
    }
  }

  // Authorized warehouses list for association UI controls
  let availableWarehouses: Array<{
    id: string;
    code: string;
    name: string;
    status: string;
  }> = [];

  if (
    hasPermission(
      ctx.effectiveRole,
      "warehouse_products:manage",
      ctx.user.isPlatformAdmin,
    )
  ) {
    const assignedIds = await getAssignedWarehouseIds(ctx);
    if (assignedIds === null) {
      availableWarehouses = await db
        .select({
          id: warehouses.id,
          code: warehouses.code,
          name: warehouses.name,
          status: warehouses.status,
        })
        .from(warehouses)
        .where(eq(warehouses.organizationId, orgId))
        .orderBy(warehouses.code);
    } else if (assignedIds.length > 0) {
      availableWarehouses = await db
        .select({
          id: warehouses.id,
          code: warehouses.code,
          name: warehouses.name,
          status: warehouses.status,
        })
        .from(warehouses)
        .where(
          and(
            eq(warehouses.organizationId, orgId),
            inArray(warehouses.id, assignedIds),
          ),
        )
        .orderBy(warehouses.code);
    }
  }

  const enriched = rows.map((p) => ({
    ...p,
    associatedWarehouses: warehousesByProduct.get(p.id) ?? [],
  }));

  return NextResponse.json({
    success: true,
    products: enriched,
    summary,
    pagination: {
      page,
      limit,
      totalCount,
      totalPages: Math.max(1, Math.ceil(totalCount / limit)),
    },
    availableWarehouses,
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
      "products:create",
      ctx.user.isPlatformAdmin,
    )
  ) {
    return NextResponse.json(
      { success: false, error: "Forbidden: cannot create products" },
      { status: 403 },
    );
  }

  try {
    const body = await request.json();
    const parsed = productCreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: parsed.error.issues[0]?.message || "Invalid product input",
        },
        { status: 400 },
      );
    }

    const orgId = ctx.activeMembership.organizationId;
    const data = parsed.data;
    const warehouseIds = data.warehouseIds
      ? Array.from(new Set(data.warehouseIds))
      : [];

    if (warehouseIds.length > 0) {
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
            error: "Your role cannot assign products to warehouses",
          },
          { status: 403 },
        );
      }

      const validWh = await db
        .select({ id: warehouses.id })
        .from(warehouses)
        .where(
          and(
            eq(warehouses.organizationId, orgId),
            inArray(warehouses.id, warehouseIds),
          ),
        );

      if (validWh.length !== warehouseIds.length) {
        return NextResponse.json(
          {
            success: false,
            error: "One or more selected warehouses do not belong to your organization",
          },
          { status: 400 },
        );
      }
    }

    // Merchant ownership enforced server-side
    const ownerUserId =
      ctx.effectiveRole === "MERCHANT"
        ? ctx.user.id
        : data.ownerUserId ?? null;

    const [created] = await db
      .insert(products)
      .values({
        organizationId: orgId,
        ownerUserId,
        sku: data.sku,
        name: data.name,
        description: data.description,
        category: data.category,
        brand: data.brand,
        unitPrice:
          data.unitPrice !== null ? data.unitPrice.toFixed(2) : null,
        currency: data.currency,
        weight: data.weight !== null ? data.weight.toFixed(3) : null,
        dimensions: data.dimensions ?? null,
        status: data.status,
      })
      .returning();

    if (warehouseIds.length > 0) {
      await db.insert(warehouseProducts).values(
        warehouseIds.map((warehouseId) => ({
          organizationId: orgId,
          warehouseId,
          productId: created.id,
        })),
      );
    }

    await recordActivityEvent({
      organizationId: orgId,
      actorId: ctx.user.id,
      eventType: "PRODUCT_CREATED",
      title: `Product ${created.sku} (${created.name}) created`,
    });

    return NextResponse.json(
      {
        success: true,
        product: {
          ...created,
          associatedWarehouses: [],
        },
      },
      { status: 201 },
    );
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
      { success: false, error: "Unable to create product" },
      { status: 500 },
    );
  }
}
