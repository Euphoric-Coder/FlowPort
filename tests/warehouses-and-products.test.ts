import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const {
  mockGetSessionContext,
  mockSelect,
  mockInsert,
  mockUpdate,
  mockDelete,
  mockGetAssignedWarehouseIds,
  mockGetAuthorizedWarehouse,
  mockGetAuthorizedProduct,
  mockSealWarehousesFeed,
  mockSealProductsFeed,
} = vi.hoisted(() => ({
  mockGetSessionContext: vi.fn(),
  mockSelect: vi.fn(),
  mockInsert: vi.fn(),
  mockUpdate: vi.fn(),
  mockDelete: vi.fn(),
  mockGetAssignedWarehouseIds: vi.fn(),
  mockGetAuthorizedWarehouse: vi.fn(),
  mockGetAuthorizedProduct: vi.fn(),
  mockSealWarehousesFeed: vi.fn(),
  mockSealProductsFeed: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({
  getCurrentSessionContext: mockGetSessionContext,
}));

vi.mock("@/lib/dbconfig", () => ({
  db: {
    select: mockSelect,
    insert: mockInsert,
    update: mockUpdate,
    delete: mockDelete,
  },
}));

vi.mock("@/lib/catalog-auth", async () => {
  const actual =
    await vi.importActual<typeof import("@/lib/catalog-auth")>(
      "@/lib/catalog-auth",
    );
  return {
    ...actual,
    getAssignedWarehouseIds: mockGetAssignedWarehouseIds,
    getAuthorizedWarehouse: mockGetAuthorizedWarehouse,
    getAuthorizedProduct: mockGetAuthorizedProduct,
  };
});

vi.mock("@/lib/live-queries", () => ({
  recordActivityEvent: vi.fn(),
  sealOrganizationWarehousesFeed: mockSealWarehousesFeed,
  sealOrganizationProductsFeed: mockSealProductsFeed,
}));

import {
  GET as getWarehousesHandler,
  POST as createWarehouseHandler,
} from "@/app/api/warehouses/route";
import {
  DELETE as deactivateWarehouseHandler,
  GET as getWarehouseByIdHandler,
  PATCH as updateWarehouseHandler,
} from "@/app/api/warehouses/[id]/route";
import {
  DELETE as unassignProductHandler,
  POST as assignProductHandler,
} from "@/app/api/warehouses/[id]/products/route";
import {
  GET as getProductsHandler,
  POST as createProductHandler,
} from "@/app/api/products/route";
import {
  DELETE as deactivateProductHandler,
  PATCH as updateProductHandler,
} from "@/app/api/products/[id]/route";
import { GET as realtimeWarehousesHandler } from "@/app/api/realtime/warehouses/route";
import { GET as realtimeProductsHandler } from "@/app/api/realtime/products/route";

const ORG_A = "11111111-1111-4111-8111-111111111111";
const ORG_B = "22222222-2222-4222-8222-222222222222";
const USER_ADMIN = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const USER_WM = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const USER_MERCHANT = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const USER_CUSTOMER = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const WH_1 = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const PROD_1 = "ffffffff-ffff-4fff-8fff-ffffffffffff";

function makeSession(
  userId: string,
  role:
    | "ORGANIZATION_ADMIN"
    | "OPERATIONS_MANAGER"
    | "WAREHOUSE_MANAGER"
    | "FLEET_MANAGER"
    | "MERCHANT"
    | "DRIVER"
    | "CUSTOMER",
  organizationId = ORG_A,
) {
  const membership = {
    membershipId: "mem-1",
    organizationId,
    organizationName: "Org Alpha",
    organizationSlug: "org-alpha",
    organizationStatus: "ACTIVE",
    role,
    status: "ACTIVE",
  };
  return {
    user: {
      id: userId,
      name: "Test User",
      email: "user@example.com",
      status: "ACTIVE",
      isPlatformAdmin: false,
      activeOrganizationId: organizationId,
    },
    sessionId: "sess-1",
    memberships: [membership],
    activeMembership: membership,
    effectiveRole: role,
  };
}

describe("Version 3.0 Warehouses, Products & Realtime APIs", () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  describe("Warehouses API authorization & persistence behavior", () => {
    it("allows ORGANIZATION_ADMIN to create a warehouse and rejects duplicates with 409", async () => {
      mockGetSessionContext.mockResolvedValue(makeSession(USER_ADMIN, "ORGANIZATION_ADMIN"));

      mockInsert.mockReturnValueOnce({
        values: (vals: Record<string, unknown>) => ({
          returning: async () => [
            {
              id: WH_1,
              ...vals,
              createdAt: new Date("2026-01-01T00:00:00Z"),
              updatedAt: new Date("2026-01-01T00:00:00Z"),
            },
          ],
        }),
      });

      const res1 = await createWarehouseHandler(
        new Request("http://localhost:3000/api/warehouses", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            code: "blr-01",
            name: "Bengaluru Central Hub",
            address: "Plot 14, Bommasandra",
            city: "Bengaluru",
            country: "India",
            capacity: 2500,
            capacityUnit: "pallets",
          }),
        }),
      );
      expect(res1.status).toBe(201);
      const body1 = await res1.json();
      expect(body1.success).toBe(true);
      expect(body1.warehouse.code).toBe("BLR-01");
      expect(body1.warehouse.organizationId).toBe(ORG_A);

      // Duplicate warehouse code simulation (pg 23505)
      mockInsert.mockReturnValueOnce({
        values: () => ({
          returning: async () => {
            const err = new Error("duplicate key") as Error & { code: string };
            err.code = "23505";
            throw err;
          },
        }),
      });

      const res2 = await createWarehouseHandler(
        new Request("http://localhost:3000/api/warehouses", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            code: "BLR-01",
            name: "Duplicate Hub",
            address: "Plot 15",
            city: "Bengaluru",
            country: "India",
          }),
        }),
      );
      expect(res2.status).toBe(409);
    });

    it("rejects unauthorized warehouse creation for WAREHOUSE_MANAGER, MERCHANT, and CUSTOMER", async () => {
      for (const role of ["WAREHOUSE_MANAGER", "MERCHANT", "CUSTOMER"] as const) {
        mockGetSessionContext.mockResolvedValueOnce(makeSession(USER_WM, role));
        const res = await createWarehouseHandler(
          new Request("http://localhost:3000/api/warehouses", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              code: "DEL-01",
              name: "Delhi Hub",
              address: "Sector 18",
              city: "Gurugram",
              country: "India",
            }),
          }),
        );
        expect(res.status).toBe(403);
      }
    });

    it("supports warehouse listing with pagination, search, and scoping", async () => {
      mockGetSessionContext.mockResolvedValue(makeSession(USER_ADMIN, "ORGANIZATION_ADMIN"));
      mockGetAssignedWarehouseIds.mockResolvedValue(null);

      // 1. Summary query
      mockSelect.mockReturnValueOnce({
        from: () => ({
          where: () => ({
            groupBy: async () => [{ status: "ACTIVE", count: 1 }],
          }),
        }),
      });
      // 2. Total filtered count query
      mockSelect.mockReturnValueOnce({
        from: () => ({
          where: async () => [{ totalCount: 1 }],
        }),
      });
      // 3. Warehouse rows query
      mockSelect.mockReturnValueOnce({
        from: () => ({
          where: () => ({
            orderBy: () => ({
              limit: () => ({
                offset: async () => [
                  {
                    id: WH_1,
                    organizationId: ORG_A,
                    code: "BLR-01",
                    name: "Bengaluru Hub",
                    address: "Outer Ring Rd",
                    city: "Bengaluru",
                    country: "India",
                    status: "ACTIVE",
                  },
                ],
              }),
            }),
          }),
        }),
      });
      // 4. Product count query
      mockSelect.mockReturnValueOnce({
        from: () => ({
          where: () => ({
            groupBy: async () => [{ warehouseId: WH_1, count: 3 }],
          }),
        }),
      });
      // 5. Assignments query
      mockSelect.mockReturnValueOnce({
        from: () => ({
          where: async () => [],
        }),
      });
      // 6. Assignable members query (for ORG_ADMIN)
      mockSelect.mockReturnValueOnce({
        from: () => ({
          innerJoin: () => ({
            where: async () => [],
          }),
        }),
      });

      const res = await getWarehousesHandler(
        new Request("http://localhost:3000/api/warehouses?search=BLR&page=1&limit=10"),
      );
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.warehouses).toHaveLength(1);
      expect(data.warehouses[0].productCount).toBe(3);
      expect(data.pagination.totalCount).toBe(1);
    });

    it("returns 404 for missing or cross-org warehouse and soft-deactivates on DELETE", async () => {
      mockGetSessionContext.mockResolvedValue(makeSession(USER_ADMIN, "ORGANIZATION_ADMIN"));
      mockGetAuthorizedWarehouse.mockResolvedValueOnce({
        allowed: false,
        error: "Warehouse not found",
        status: 404,
      });

      const res404 = await getWarehouseByIdHandler(
        new Request(`http://localhost:3000/api/warehouses/${WH_1}`),
        { params: { id: WH_1 } },
      );
      expect(res404.status).toBe(404);

      mockGetAuthorizedWarehouse.mockResolvedValueOnce({
        allowed: true,
        warehouse: {
          id: WH_1,
          organizationId: ORG_A,
          code: "BLR-01",
          name: "Bengaluru Hub",
          status: "ACTIVE",
        },
      });
      mockUpdate.mockReturnValueOnce({
        set: () => ({
          where: () => ({
            returning: async () => [
              {
                id: WH_1,
                organizationId: ORG_A,
                code: "BLR-01",
                name: "Bengaluru Hub",
                status: "INACTIVE",
              },
            ],
          }),
        }),
      });

      const resDel = await deactivateWarehouseHandler(
        new Request(`http://localhost:3000/api/warehouses/${WH_1}`, {
          method: "DELETE",
        }),
        { params: { id: WH_1 } },
      );
      expect(resDel.status).toBe(200);
      const delJson = await resDel.json();
      expect(delJson.warehouse.status).toBe("INACTIVE");

      // Operations manager can PATCH allowed fields
      mockGetSessionContext.mockResolvedValueOnce(makeSession(USER_WM, "OPERATIONS_MANAGER"));
      mockGetAuthorizedWarehouse.mockResolvedValueOnce({
        allowed: true,
        warehouse: {
          id: WH_1,
          organizationId: ORG_A,
          code: "BLR-01",
          name: "Bengaluru Hub",
          status: "ACTIVE",
        },
      });
      mockUpdate.mockReturnValueOnce({
        set: () => ({
          where: () => ({
            returning: async () => [
              {
                id: WH_1,
                organizationId: ORG_A,
                code: "BLR-01",
                name: "Bengaluru Hub",
                status: "MAINTENANCE",
              },
            ],
          }),
        }),
      });
      const resPatch = await updateWarehouseHandler(
        new Request(`http://localhost:3000/api/warehouses/${WH_1}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: "MAINTENANCE" }),
        }),
        { params: { id: WH_1 } },
      );
      expect(resPatch.status).toBe(200);
    });
  });

  describe("Products & Warehouse-Product Associations APIs", () => {
    it("sets ownerUserId when MERCHANT creates a product and rejects duplicate SKU with 409", async () => {
      mockGetSessionContext.mockResolvedValue(makeSession(USER_MERCHANT, "MERCHANT"));

      let insertedOwner: unknown;
      mockInsert.mockReturnValueOnce({
        values: (vals: Record<string, unknown>) => {
          insertedOwner = vals.ownerUserId;
          return {
            returning: async () => [
              {
                id: PROD_1,
                ...vals,
              },
            ],
          };
        },
      });

      const res = await createProductHandler(
        new Request("http://localhost:3000/api/products", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sku: "fp-el-01",
            name: "Smart Relay",
            category: "Electronics",
            unitPrice: 499.99,
            currency: "INR",
          }),
        }),
      );
      expect(res.status).toBe(201);
      expect(insertedOwner).toBe(USER_MERCHANT);

      // Duplicate SKU -> 409
      mockInsert.mockReturnValueOnce({
        values: () => ({
          returning: async () => {
            const err = new Error("duplicate sku") as Error & { code: string };
            err.code = "23505";
            throw err;
          },
        }),
      });

      const resDup = await createProductHandler(
        new Request("http://localhost:3000/api/products", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sku: "FP-EL-01",
            name: "Smart Relay Clone",
            category: "Electronics",
          }),
        }),
      );
      expect(resDup.status).toBe(409);
    });

    it("enforces merchant ownership on product update and soft-deactivates on DELETE", async () => {
      mockGetSessionContext.mockResolvedValue(makeSession(USER_MERCHANT, "MERCHANT"));
      mockGetAuthorizedProduct.mockResolvedValueOnce({
        allowed: false,
        error: "Forbidden: merchants can only access their own products",
        status: 403,
      });

      const resForbidden = await updateProductHandler(
        new Request(`http://localhost:3000/api/products/${PROD_1}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: "Hijack Name" }),
        }),
        { params: { id: PROD_1 } },
      );
      expect(resForbidden.status).toBe(403);

      mockGetAuthorizedProduct.mockResolvedValueOnce({
        allowed: true,
        product: {
          id: PROD_1,
          organizationId: ORG_A,
          ownerUserId: USER_MERCHANT,
          sku: "FP-EL-01",
          name: "Smart Relay",
          status: "ACTIVE",
        },
      });
      mockUpdate.mockReturnValueOnce({
        set: () => ({
          where: () => ({
            returning: async () => [
              {
                id: PROD_1,
                sku: "FP-EL-01",
                name: "Smart Relay",
                status: "INACTIVE",
              },
            ],
          }),
        }),
      });
      const resDeactivate = await deactivateProductHandler(
        new Request(`http://localhost:3000/api/products/${PROD_1}`, {
          method: "DELETE",
        }),
        { params: { id: PROD_1 } },
      );
      expect(resDeactivate.status).toBe(200);
      expect((await resDeactivate.json()).product.status).toBe("INACTIVE");
    });

    it("enforces warehouse assignment scope & prevents duplicate warehouse-product associations", async () => {
      // Unassigned warehouse blocked for WAREHOUSE_MANAGER
      mockGetSessionContext.mockResolvedValue(makeSession(USER_WM, "WAREHOUSE_MANAGER"));
      mockGetAuthorizedWarehouse.mockResolvedValueOnce({
        allowed: false,
        error: "Forbidden: warehouse is not assigned to you",
        status: 403,
      });

      const resBlocked = await assignProductHandler(
        new Request(`http://localhost:3000/api/warehouses/${WH_1}/products`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ productId: PROD_1 }),
        }),
        { params: { id: WH_1 } },
      );
      expect(resBlocked.status).toBe(403);

      // Assigned warehouse duplicate association returns 409
      mockGetAuthorizedWarehouse.mockResolvedValueOnce({
        allowed: true,
        warehouse: { id: WH_1, organizationId: ORG_A, code: "BLR-01", name: "BLR" },
      });
      mockSelect.mockReturnValueOnce({
        from: () => ({
          where: () => ({
            limit: async () => [{ id: PROD_1, sku: "FP-1", name: "Prod" }],
          }),
        }),
      });
      mockInsert.mockReturnValueOnce({
        values: () => ({
          returning: async () => {
            const err = new Error("duplicate association") as Error & { code: string };
            err.code = "23505";
            throw err;
          },
        }),
      });

      const resDupAssoc = await assignProductHandler(
        new Request(`http://localhost:3000/api/warehouses/${WH_1}/products`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ productId: PROD_1 }),
        }),
        { params: { id: WH_1 } },
      );
      expect(resDupAssoc.status).toBe(409);

      // Delete association succeeds
      mockGetAuthorizedWarehouse.mockResolvedValueOnce({
        allowed: true,
        warehouse: { id: WH_1, organizationId: ORG_A, code: "BLR-01", name: "BLR" },
      });
      mockDelete.mockReturnValueOnce({
        where: () => ({
          returning: async () => [{ id: "assoc-1" }],
        }),
      });

      const resUnassign = await unassignProductHandler(
        new Request(`http://localhost:3000/api/warehouses/${WH_1}/products`, {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ productId: PROD_1 }),
        }),
        { params: { id: WH_1 } },
      );
      expect(resUnassign.status).toBe(200);
    });

    it("blocks CUSTOMER from viewing product catalog", async () => {
      mockGetSessionContext.mockResolvedValue(makeSession(USER_CUSTOMER, "CUSTOMER"));
      const res = await getProductsHandler(new Request("http://localhost:3000/api/products"));
      expect(res.status).toBe(403);
    });
  });

  describe("V3 Neon Realtime authorization & isolation", () => {
    it("denies unauthenticated, cross-org, and CUSTOMER access to warehouse/product live feeds", async () => {
      mockGetSessionContext.mockResolvedValueOnce(null);
      const r1 = await realtimeWarehousesHandler(
        new Request(`http://localhost:3000/api/realtime/warehouses?organizationId=${ORG_A}`),
      );
      expect(r1.status).toBe(401);

      mockGetSessionContext.mockResolvedValueOnce(makeSession(USER_ADMIN, "ORGANIZATION_ADMIN", ORG_A));
      const r2 = await realtimeWarehousesHandler(
        new Request(`http://localhost:3000/api/realtime/warehouses?organizationId=${ORG_B}`),
      );
      expect(r2.status).toBe(403);

      mockGetSessionContext.mockResolvedValueOnce(makeSession(USER_CUSTOMER, "CUSTOMER", ORG_A));
      const r3 = await realtimeProductsHandler(
        new Request(`http://localhost:3000/api/realtime/products?organizationId=${ORG_A}`),
      );
      expect(r3.status).toBe(403);
    });

    it("issues tenant- and role-scoped sealed queries without leaking NEON_REALTIME_SECRET", async () => {
      mockGetSessionContext.mockResolvedValueOnce(makeSession(USER_MERCHANT, "MERCHANT", ORG_A));
      mockSealProductsFeed.mockResolvedValueOnce({
        realtimeUrl: "wss://realtime.example.neon.tech",
        sealedProductsQuery: { token: "sealed-products-orgA-merchant" },
        sealedAssociationsQuery: { token: "sealed-assoc-orgA" },
      });

      const res = await realtimeProductsHandler(
        new Request(`http://localhost:3000/api/realtime/products?organizationId=${ORG_A}`),
      );
      expect(res.status).toBe(200);
      expect(mockSealProductsFeed).toHaveBeenCalledWith(ORG_A, USER_MERCHANT);

      const json = await res.json();
      expect(json.success).toBe(true);
      expect(json.realtimeUrl).toBe("wss://realtime.example.neon.tech");
      expect(JSON.stringify(json)).not.toContain("NEON_REALTIME_SECRET");
    });
  });
});
