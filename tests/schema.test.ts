import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { db } from "@/lib/dbconfig";
import {
  activityEvents,
  authSessions,
  invitationStatusEnum,
  membershipRoleEnum,
  membershipStatusEnum,
  organizationInvitations,
  organizationMemberships,
  organizations,
  organizationStatusEnum,
  products,
  productStatusEnum,
  users,
  userStatusEnum,
  warehouseAssignments,
  warehouseProducts,
  warehouses,
  warehouseStatusEnum,
} from "@/lib/schema";
import {
  productCreateSchema,
  warehouseCreateSchema,
} from "@/lib/validations";

describe("Drizzle Schema & DB Config", () => {
  const originalDbUrl = process.env.DATABASE_URL;

  afterEach(() => {
    process.env.DATABASE_URL = originalDbUrl;
  });

  it("throws when db is accessed without DATABASE_URL", () => {
    delete process.env.DATABASE_URL;
    expect(() => db.select).toThrow("DATABASE_URL is not configured");
  });

  it("defines users table with V2 fields and user_status enum", () => {
    expect(users).toBeDefined();
    expect(users.id).toBeDefined();
    expect(users.name).toBeDefined();
    expect(users.email).toBeDefined();
    expect(users.passwordHash).toBeDefined();
    expect(users.status).toBeDefined();
    expect(users.isPlatformAdmin).toBeDefined();
    expect(users.activeOrganizationId).toBeDefined();
    expect(users.createdAt).toBeDefined();
    expect(users.updatedAt).toBeDefined();
    expect(userStatusEnum.enumValues).toEqual(["ACTIVE", "INACTIVE", "SUSPENDED"]);
  });

  it("defines organizations and organization_memberships tables", () => {
    expect(organizations).toBeDefined();
    expect(organizationStatusEnum.enumValues).toEqual(["ACTIVE", "SUSPENDED", "INACTIVE"]);

    expect(organizationMemberships).toBeDefined();
    expect(membershipRoleEnum.enumValues).toEqual([
      "PLATFORM_ADMIN",
      "ORGANIZATION_ADMIN",
      "OPERATIONS_MANAGER",
      "WAREHOUSE_MANAGER",
      "FLEET_MANAGER",
      "MERCHANT",
      "DRIVER",
      "CUSTOMER",
    ]);
    expect(membershipStatusEnum.enumValues).toEqual(["ACTIVE", "INVITED", "SUSPENDED"]);
  });

  it("defines V2 auth_sessions, organization_invitations, and activity_events tables", () => {
    expect(authSessions).toBeDefined();
    expect(authSessions.userId).toBeDefined();
    expect(authSessions.expiresAt).toBeDefined();
    expect(authSessions.revokedAt).toBeDefined();

    expect(organizationInvitations).toBeDefined();
    expect(organizationInvitations.tokenHash).toBeDefined();
    expect(organizationInvitations.role).toBeDefined();
    expect(invitationStatusEnum.enumValues).toEqual([
      "PENDING",
      "ACCEPTED",
      "REVOKED",
      "EXPIRED",
    ]);

    expect(activityEvents).toBeDefined();
    expect(activityEvents.organizationId).toBeDefined();
    expect(activityEvents.eventType).toBeDefined();
    expect(activityEvents.title).toBeDefined();
    expect(activityEvents.createdAt).toBeDefined();
  });

  it("defines V3 warehouses, warehouse_assignments, products, and warehouse_products tables", () => {
    expect(warehouses).toBeDefined();
    expect(warehouses.organizationId).toBeDefined();
    expect(warehouses.code).toBeDefined();
    expect(warehouses.latitude).toBeDefined();
    expect(warehouses.longitude).toBeDefined();
    expect(warehouses.capacity).toBeDefined();
    expect(warehouses.capacityUnit).toBeDefined();
    expect(warehouseStatusEnum.enumValues).toEqual(["ACTIVE", "INACTIVE", "MAINTENANCE"]);

    expect(warehouseAssignments).toBeDefined();
    expect(warehouseAssignments.organizationId).toBeDefined();
    expect(warehouseAssignments.warehouseId).toBeDefined();
    expect(warehouseAssignments.userId).toBeDefined();

    expect(products).toBeDefined();
    expect(products.organizationId).toBeDefined();
    expect(products.ownerUserId).toBeDefined();
    expect(products.sku).toBeDefined();
    expect(products.unitPrice).toBeDefined();
    expect(products.currency).toBeDefined();
    expect(productStatusEnum.enumValues).toEqual(["ACTIVE", "INACTIVE", "DISCONTINUED"]);

    expect(warehouseProducts).toBeDefined();
    expect(warehouseProducts.organizationId).toBeDefined();
    expect(warehouseProducts.warehouseId).toBeDefined();
    expect(warehouseProducts.productId).toBeDefined();
  });

  it("validates warehouse and product Zod constraints safely", () => {
    const validWh = warehouseCreateSchema.parse({
      code: "blr-01",
      name: "Bengaluru Central Hub",
      address: "100 Outer Ring Road",
      city: "Bengaluru",
      country: "India",
      latitude: 12.9716,
      longitude: 77.5946,
      capacity: 1500,
      capacityUnit: "pallets",
    });
    expect(validWh.code).toBe("BLR-01");
    expect(validWh.status).toBe("ACTIVE");

    expect(() =>
      warehouseCreateSchema.parse({
        code: "BAD",
        name: "Bad Coords",
        address: "1 Main St",
        city: "City",
        country: "Country",
        latitude: 120,
      }),
    ).toThrow();

    expect(() =>
      warehouseCreateSchema.parse({
        code: "NEG",
        name: "Negative Capacity",
        address: "1 Main St",
        city: "City",
        country: "Country",
        capacity: -5,
      }),
    ).toThrow();

    const validProd = productCreateSchema.parse({
      sku: "fp-el-100",
      name: "Telemetry Gateway",
      category: "Electronics",
      unitPrice: 1250.5,
      currency: "INR",
    });
    expect(validProd.sku).toBe("FP-EL-100");

    expect(() =>
      productCreateSchema.parse({
        sku: "NEG-1",
        name: "Negative Price",
        category: "Electronics",
        unitPrice: -10,
      }),
    ).toThrow();
  });
});
