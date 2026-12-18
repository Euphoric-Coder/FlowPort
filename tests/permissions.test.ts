import { describe, expect, it } from "vitest";
import {
  ASSIGNABLE_ORG_ROLES,
  canAccessDashboardPath,
  hasPermission,
  isAssignableOrgRole,
} from "@/lib/permissions";

describe("Role Permissions & Privilege Boundaries", () => {
  it("never allows PLATFORM_ADMIN as an assignable organization role", () => {
    expect(isAssignableOrgRole("PLATFORM_ADMIN")).toBe(false);
    expect(ASSIGNABLE_ORG_ROLES).not.toContain("PLATFORM_ADMIN");
    expect(isAssignableOrgRole("ORGANIZATION_ADMIN")).toBe(true);
    expect(isAssignableOrgRole("WAREHOUSE_MANAGER")).toBe(true);
  });

  it("never grants platform:manage through organization membership roles", () => {
    expect(hasPermission("ORGANIZATION_ADMIN", "platform:manage", false)).toBe(false);
    expect(hasPermission("PLATFORM_ADMIN", "platform:manage", false)).toBe(false);
    expect(hasPermission("PLATFORM_ADMIN", "platform:manage", true)).toBe(true);
  });

  it("enforces member management strictly for ORGANIZATION_ADMIN", () => {
    expect(hasPermission("ORGANIZATION_ADMIN", "org:manage_members")).toBe(true);
    expect(hasPermission("OPERATIONS_MANAGER", "org:manage_members")).toBe(false);
    expect(hasPermission("WAREHOUSE_MANAGER", "org:manage_members")).toBe(false);
    expect(hasPermission("DRIVER", "org:manage_members")).toBe(false);
    expect(hasPermission("CUSTOMER", "org:manage_members")).toBe(false);
  });

  it("enforces role-specific dashboard route access", () => {
    expect(canAccessDashboardPath("WAREHOUSE_MANAGER", "/dashboard/warehouses")).toBe(true);
    expect(canAccessDashboardPath("WAREHOUSE_MANAGER", "/dashboard/fleet")).toBe(false);
    expect(canAccessDashboardPath("WAREHOUSE_MANAGER", "/dashboard/members")).toBe(false);

    expect(canAccessDashboardPath("FLEET_MANAGER", "/dashboard/fleet")).toBe(true);
    expect(canAccessDashboardPath("FLEET_MANAGER", "/dashboard/routes")).toBe(true);
    expect(canAccessDashboardPath("FLEET_MANAGER", "/dashboard/warehouses")).toBe(false);

    expect(canAccessDashboardPath("CUSTOMER", "/dashboard/orders")).toBe(true);
    expect(canAccessDashboardPath("CUSTOMER", "/dashboard/shipments")).toBe(true);
    expect(canAccessDashboardPath("CUSTOMER", "/dashboard/organizations")).toBe(false);

    expect(canAccessDashboardPath("ORGANIZATION_ADMIN", "/dashboard/organizations", false)).toBe(false);
    expect(canAccessDashboardPath("PLATFORM_ADMIN", "/dashboard/organizations", true)).toBe(true);
  });
});
