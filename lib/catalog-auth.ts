import "server-only";
import { and, eq } from "drizzle-orm";
import type { SessionContext } from "./auth";
import { db } from "./dbconfig";
import { hasPermission } from "./permissions";
import {
  products,
  type ProductRecord,
  warehouseAssignments,
  warehouses,
  type WarehouseRecord,
} from "./schema";

export function isScopedWarehouseRole(role: SessionContext["effectiveRole"]): boolean {
  return role === "WAREHOUSE_MANAGER" || role === "DRIVER";
}

export async function getAssignedWarehouseIds(
  ctx: SessionContext,
): Promise<string[] | null> {
  if (!ctx.activeMembership) return [];

  if (!isScopedWarehouseRole(ctx.effectiveRole)) {
    return null; // Unscoped within active organization
  }

  const rows = await db
    .select({ warehouseId: warehouseAssignments.warehouseId })
    .from(warehouseAssignments)
    .where(
      and(
        eq(
          warehouseAssignments.organizationId,
          ctx.activeMembership.organizationId,
        ),
        eq(warehouseAssignments.userId, ctx.user.id),
      ),
    );

  return rows.map((r) => r.warehouseId);
}

export async function getAuthorizedWarehouse(
  ctx: SessionContext,
  warehouseId: string,
): Promise<
  | { allowed: true; warehouse: WarehouseRecord }
  | { allowed: false; status: 403 | 404; error: string }
> {
  if (!ctx.activeMembership) {
    return { allowed: false, status: 403, error: "No active organization selected" };
  }

  if (
    !hasPermission(
      ctx.effectiveRole,
      "warehouses:view",
      ctx.user.isPlatformAdmin,
    )
  ) {
    return { allowed: false, status: 403, error: "Warehouse access is restricted for your role" };
  }

  const [warehouse] = await db
    .select()
    .from(warehouses)
    .where(
      and(
        eq(warehouses.id, warehouseId),
        eq(warehouses.organizationId, ctx.activeMembership.organizationId),
      ),
    )
    .limit(1);

  if (!warehouse) {
    return { allowed: false, status: 404, error: "Warehouse not found" };
  }

  if (isScopedWarehouseRole(ctx.effectiveRole)) {
    const [assignment] = await db
      .select({ id: warehouseAssignments.id })
      .from(warehouseAssignments)
      .where(
        and(
          eq(warehouseAssignments.warehouseId, warehouse.id),
          eq(
            warehouseAssignments.organizationId,
            ctx.activeMembership.organizationId,
          ),
          eq(warehouseAssignments.userId, ctx.user.id),
        ),
      )
      .limit(1);

    if (!assignment) {
      return {
        allowed: false,
        status: 403,
        error: "You are not assigned to this warehouse",
      };
    }
  }

  return { allowed: true, warehouse };
}

export async function getAuthorizedProduct(
  ctx: SessionContext,
  productId: string,
): Promise<
  | { allowed: true; product: ProductRecord }
  | { allowed: false; status: 403 | 404; error: string }
> {
  if (!ctx.activeMembership) {
    return { allowed: false, status: 403, error: "No active organization selected" };
  }

  if (
    !hasPermission(
      ctx.effectiveRole,
      "products:view",
      ctx.user.isPlatformAdmin,
    )
  ) {
    return { allowed: false, status: 403, error: "Product catalog access is restricted for your role" };
  }

  const [product] = await db
    .select()
    .from(products)
    .where(
      and(
        eq(products.id, productId),
        eq(products.organizationId, ctx.activeMembership.organizationId),
      ),
    )
    .limit(1);

  if (!product) {
    return { allowed: false, status: 404, error: "Product not found" };
  }

  if (ctx.effectiveRole === "MERCHANT" && product.ownerUserId !== ctx.user.id) {
    return {
      allowed: false,
      status: 403,
      error: "You can only access products owned by your merchant account",
    };
  }

  return { allowed: true, product };
}

export function isPgUniqueViolation(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const code = (err as { code?: string; cause?: { code?: string } }).code ??
    (err as { cause?: { code?: string } }).cause?.code;
  if (code === "23505") return true;
  const message = (err as { message?: string }).message ?? "";
  return message.includes("duplicate key value violates unique constraint");
}
