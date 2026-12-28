import "server-only";
import type { SealedLiveQuery } from "@neon/realtime/server";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { db } from "./dbconfig";
import { getRealtimeClientUrl, getRealtimeServer } from "./realtime";
import {
  activityEvents,
  products,
  type ProductDimensions,
  warehouseProducts,
  warehouses,
} from "./schema";

export interface OrganizationActivityRow {
  id: string;
  organization_id: string;
  event_type: string;
  title: string;
  created_at: Date;
}

export interface LiveWarehouseRow {
  id: string;
  organization_id: string;
  code: string;
  name: string;
  description: string | null;
  address: string;
  city: string;
  state: string | null;
  country: string;
  postal_code: string | null;
  latitude: string | null;
  longitude: string | null;
  capacity: number | null;
  capacity_unit: string | null;
  status: string;
  created_at: Date;
  updated_at: Date;
}

export interface LiveProductRow {
  id: string;
  organization_id: string;
  owner_user_id: string | null;
  sku: string;
  name: string;
  description: string | null;
  category: string;
  brand: string | null;
  unit_price: string | null;
  currency: string;
  weight: string | null;
  dimensions: ProductDimensions | null;
  status: string;
  created_at: Date;
  updated_at: Date;
}

export interface LiveWarehouseProductRow {
  id: string;
  organization_id: string;
  warehouse_id: string;
  product_id: string;
  created_at: Date;
}

export function buildOrganizationActivityQuery(organizationId: string) {
  return db
    .select({
      id: activityEvents.id,
      organization_id: activityEvents.organizationId,
      event_type: activityEvents.eventType,
      title: activityEvents.title,
      created_at: activityEvents.createdAt,
    })
    .from(activityEvents)
    .where(eq(activityEvents.organizationId, organizationId))
    .orderBy(desc(activityEvents.createdAt))
    .limit(25);
}

export function buildOrganizationWarehousesQuery(
  organizationId: string,
  assignedWarehouseIds: string[] | null,
) {
  const condition =
    assignedWarehouseIds === null
      ? eq(warehouses.organizationId, organizationId)
      : assignedWarehouseIds.length === 0
      ? and(eq(warehouses.organizationId, organizationId), sql`false`)
      : and(
          eq(warehouses.organizationId, organizationId),
          inArray(warehouses.id, assignedWarehouseIds),
        );

  return db
    .select({
      id: warehouses.id,
      organization_id: warehouses.organizationId,
      code: warehouses.code,
      name: warehouses.name,
      description: warehouses.description,
      address: warehouses.address,
      city: warehouses.city,
      state: warehouses.state,
      country: warehouses.country,
      postal_code: warehouses.postalCode,
      latitude: warehouses.latitude,
      longitude: warehouses.longitude,
      capacity: warehouses.capacity,
      capacity_unit: warehouses.capacityUnit,
      status: warehouses.status,
      created_at: warehouses.createdAt,
      updated_at: warehouses.updatedAt,
    })
    .from(warehouses)
    .where(condition)
    .orderBy(desc(warehouses.createdAt));
}

export function buildOrganizationProductsQuery(
  organizationId: string,
  ownerUserId: string | null,
) {
  const condition =
    ownerUserId === null
      ? eq(products.organizationId, organizationId)
      : and(
          eq(products.organizationId, organizationId),
          eq(products.ownerUserId, ownerUserId),
        );

  return db
    .select({
      id: products.id,
      organization_id: products.organizationId,
      owner_user_id: products.ownerUserId,
      sku: products.sku,
      name: products.name,
      description: products.description,
      category: products.category,
      brand: products.brand,
      unit_price: products.unitPrice,
      currency: products.currency,
      weight: products.weight,
      dimensions: products.dimensions,
      status: products.status,
      created_at: products.createdAt,
      updated_at: products.updatedAt,
    })
    .from(products)
    .where(condition)
    .orderBy(desc(products.createdAt));
}

export function buildOrganizationWarehouseProductsQuery(organizationId: string) {
  return db
    .select({
      id: warehouseProducts.id,
      organization_id: warehouseProducts.organizationId,
      warehouse_id: warehouseProducts.warehouseId,
      product_id: warehouseProducts.productId,
      created_at: warehouseProducts.createdAt,
    })
    .from(warehouseProducts)
    .where(eq(warehouseProducts.organizationId, organizationId));
}

export async function fetchOrganizationActivityEvents(
  organizationId: string,
): Promise<OrganizationActivityRow[]> {
  return buildOrganizationActivityQuery(organizationId);
}

export async function sealOrganizationActivityFeed(organizationId: string): Promise<{
  realtimeUrl: string | null;
  sealedQuery: SealedLiveQuery<OrganizationActivityRow> | null;
  initialEvents: OrganizationActivityRow[];
}> {
  const initialEvents = await fetchOrganizationActivityEvents(organizationId);
  const realtimeUrl = getRealtimeClientUrl();

  if (!realtimeUrl || !process.env.NEON_REALTIME_SECRET) {
    return {
      realtimeUrl: null,
      sealedQuery: null,
      initialEvents,
    };
  }

  const realtime = getRealtimeServer();
  const query = buildOrganizationActivityQuery(organizationId);
  const sealedQuery = await realtime.seal({ query });

  return {
    realtimeUrl,
    sealedQuery,
    initialEvents,
  };
}

export async function sealOrganizationWarehousesFeed(
  organizationId: string,
  assignedWarehouseIds: string[] | null,
): Promise<{
  realtimeUrl: string | null;
  sealedWarehousesQuery: SealedLiveQuery<LiveWarehouseRow> | null;
  sealedAssociationsQuery: SealedLiveQuery<LiveWarehouseProductRow> | null;
}> {
  const realtimeUrl = getRealtimeClientUrl();
  if (!realtimeUrl || !process.env.NEON_REALTIME_SECRET) {
    return {
      realtimeUrl: null,
      sealedWarehousesQuery: null,
      sealedAssociationsQuery: null,
    };
  }

  const realtime = getRealtimeServer();
  const [sealedWarehousesQuery, sealedAssociationsQuery] = await Promise.all([
    realtime.seal({
      query: buildOrganizationWarehousesQuery(organizationId, assignedWarehouseIds),
    }),
    realtime.seal({
      query: buildOrganizationWarehouseProductsQuery(organizationId),
    }),
  ]);

  return {
    realtimeUrl,
    sealedWarehousesQuery,
    sealedAssociationsQuery,
  };
}

export async function sealOrganizationProductsFeed(
  organizationId: string,
  ownerUserId: string | null,
): Promise<{
  realtimeUrl: string | null;
  sealedProductsQuery: SealedLiveQuery<LiveProductRow> | null;
  sealedAssociationsQuery: SealedLiveQuery<LiveWarehouseProductRow> | null;
}> {
  const realtimeUrl = getRealtimeClientUrl();
  if (!realtimeUrl || !process.env.NEON_REALTIME_SECRET) {
    return {
      realtimeUrl: null,
      sealedProductsQuery: null,
      sealedAssociationsQuery: null,
    };
  }

  const realtime = getRealtimeServer();
  const [sealedProductsQuery, sealedAssociationsQuery] = await Promise.all([
    realtime.seal({
      query: buildOrganizationProductsQuery(organizationId, ownerUserId),
    }),
    realtime.seal({
      query: buildOrganizationWarehouseProductsQuery(organizationId),
    }),
  ]);

  return {
    realtimeUrl,
    sealedProductsQuery,
    sealedAssociationsQuery,
  };
}

export async function recordActivityEvent(input: {
  organizationId: string;
  actorId?: string | null;
  eventType:
    | "ORGANIZATION_CREATED"
    | "MEMBER_JOINED"
    | "MEMBER_INVITED"
    | "MEMBER_ROLE_UPDATED"
    | "ORGANIZATION_SWITCHED"
    | "WAREHOUSE_CREATED"
    | "WAREHOUSE_UPDATED"
    | "WAREHOUSE_DEACTIVATED"
    | "PRODUCT_CREATED"
    | "PRODUCT_UPDATED"
    | "PRODUCT_DEACTIVATED"
    | "WAREHOUSE_PRODUCT_ASSIGNED"
    | "WAREHOUSE_PRODUCT_UNASSIGNED";
  title: string;
}): Promise<void> {
  await db.insert(activityEvents).values({
    organizationId: input.organizationId,
    actorId: input.actorId ?? null,
    eventType: input.eventType,
    title: input.title.slice(0, 255),
  });
}
