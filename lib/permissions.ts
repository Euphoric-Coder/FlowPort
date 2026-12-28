import type { MembershipRole } from "./schema";

export type AppRole = MembershipRole;

export const ASSIGNABLE_ORG_ROLES: readonly Exclude<AppRole, "PLATFORM_ADMIN">[] = [
  "ORGANIZATION_ADMIN",
  "OPERATIONS_MANAGER",
  "WAREHOUSE_MANAGER",
  "FLEET_MANAGER",
  "MERCHANT",
  "DRIVER",
  "CUSTOMER",
] as const;

export type Permission =
  | "platform:manage"
  | "org:view_members"
  | "org:manage_members"
  | "org:invite_members"
  | "org:view_activity"
  | "orders:view"
  | "shipments:view"
  | "warehouses:view"
  | "warehouses:create"
  | "warehouses:update"
  | "warehouses:deactivate"
  | "warehouses:assign_managers"
  | "products:view"
  | "products:create"
  | "products:update"
  | "products:deactivate"
  | "warehouse_products:manage"
  | "inventory:view"
  | "fleet:view"
  | "routes:view"
  | "analytics:view"
  | "ai:view";

export const ROLE_LABELS: Record<AppRole, string> = {
  PLATFORM_ADMIN: "Platform Admin",
  ORGANIZATION_ADMIN: "Organization Admin",
  OPERATIONS_MANAGER: "Operations Manager",
  WAREHOUSE_MANAGER: "Warehouse Manager",
  FLEET_MANAGER: "Fleet Manager",
  MERCHANT: "Merchant",
  DRIVER: "Driver",
  CUSTOMER: "Customer",
};

const ROLE_PERMISSIONS: Record<AppRole, readonly Permission[]> = {
  PLATFORM_ADMIN: ["platform:manage", "analytics:view"],
  ORGANIZATION_ADMIN: [
    "org:view_members",
    "org:manage_members",
    "org:invite_members",
    "org:view_activity",
    "orders:view",
    "shipments:view",
    "warehouses:view",
    "warehouses:create",
    "warehouses:update",
    "warehouses:deactivate",
    "warehouses:assign_managers",
    "products:view",
    "products:create",
    "products:update",
    "products:deactivate",
    "warehouse_products:manage",
    "inventory:view",
    "fleet:view",
    "routes:view",
    "analytics:view",
    "ai:view",
  ],
  OPERATIONS_MANAGER: [
    "org:view_activity",
    "orders:view",
    "shipments:view",
    "warehouses:view",
    "warehouses:update",
    "products:view",
    "products:create",
    "products:update",
    "warehouse_products:manage",
    "analytics:view",
    "ai:view",
  ],
  WAREHOUSE_MANAGER: [
    "org:view_activity",
    "warehouses:view",
    "products:view",
    "warehouse_products:manage",
    "inventory:view",
  ],
  FLEET_MANAGER: [
    "org:view_activity",
    "warehouses:view",
    "fleet:view",
    "routes:view",
    "shipments:view",
  ],
  MERCHANT: [
    "org:view_activity",
    "orders:view",
    "products:view",
    "products:create",
    "products:update",
    "products:deactivate",
    "inventory:view",
  ],
  DRIVER: [
    "org:view_activity",
    "warehouses:view",
    "shipments:view",
    "routes:view",
  ],
  CUSTOMER: [
    "org:view_activity",
    "orders:view",
    "shipments:view",
  ],
};

const ROLE_ALLOWED_ROUTES: Record<AppRole, readonly string[]> = {
  PLATFORM_ADMIN: [
    "/dashboard",
    "/dashboard/organizations",
    "/dashboard/analytics",
    "/dashboard/notifications",
    "/dashboard/settings",
    "/dashboard/onboarding",
  ],
  ORGANIZATION_ADMIN: [
    "/dashboard",
    "/dashboard/members",
    "/dashboard/orders",
    "/dashboard/shipments",
    "/dashboard/warehouses",
    "/dashboard/products",
    "/dashboard/inventory",
    "/dashboard/fleet",
    "/dashboard/routes",
    "/dashboard/analytics",
    "/dashboard/ai-control-tower",
    "/dashboard/notifications",
    "/dashboard/settings",
    "/dashboard/onboarding",
  ],
  OPERATIONS_MANAGER: [
    "/dashboard",
    "/dashboard/orders",
    "/dashboard/shipments",
    "/dashboard/warehouses",
    "/dashboard/products",
    "/dashboard/analytics",
    "/dashboard/ai-control-tower",
    "/dashboard/notifications",
    "/dashboard/settings",
    "/dashboard/onboarding",
  ],
  WAREHOUSE_MANAGER: [
    "/dashboard",
    "/dashboard/warehouses",
    "/dashboard/products",
    "/dashboard/inventory",
    "/dashboard/notifications",
    "/dashboard/settings",
    "/dashboard/onboarding",
  ],
  FLEET_MANAGER: [
    "/dashboard",
    "/dashboard/warehouses",
    "/dashboard/fleet",
    "/dashboard/routes",
    "/dashboard/shipments",
    "/dashboard/notifications",
    "/dashboard/settings",
    "/dashboard/onboarding",
  ],
  MERCHANT: [
    "/dashboard",
    "/dashboard/orders",
    "/dashboard/products",
    "/dashboard/inventory",
    "/dashboard/notifications",
    "/dashboard/settings",
    "/dashboard/onboarding",
  ],
  DRIVER: [
    "/dashboard",
    "/dashboard/warehouses",
    "/dashboard/shipments",
    "/dashboard/routes",
    "/dashboard/notifications",
    "/dashboard/settings",
    "/dashboard/onboarding",
  ],
  CUSTOMER: [
    "/dashboard",
    "/dashboard/orders",
    "/dashboard/shipments",
    "/dashboard/notifications",
    "/dashboard/settings",
    "/dashboard/onboarding",
  ],
};

export function hasPermission(
  role: AppRole | null,
  permission: Permission,
  isPlatformAdmin = false,
): boolean {
  if (permission === "platform:manage") {
    return isPlatformAdmin === true;
  }
  if (!role) return false;
  if (role === "PLATFORM_ADMIN" && !isPlatformAdmin) {
    return false;
  }
  return ROLE_PERMISSIONS[role].includes(permission);
}

export function canAccessDashboardPath(
  role: AppRole | null,
  pathname: string,
  isPlatformAdmin = false,
): boolean {
  if (pathname === "/dashboard/onboarding") return true;
  if (isPlatformAdmin && pathname.startsWith("/dashboard/organizations")) {
    return true;
  }
  if (!role) return false;
  if (role === "PLATFORM_ADMIN" && !isPlatformAdmin) return false;

  const allowed = ROLE_ALLOWED_ROUTES[role];
  return allowed.some((route) =>
    route === "/dashboard"
      ? pathname === "/dashboard"
      : pathname === route || pathname.startsWith(`${route}/`),
  );
}

export function isAssignableOrgRole(
  role: string,
): role is Exclude<AppRole, "PLATFORM_ADMIN"> {
  return (ASSIGNABLE_ORG_ROLES as readonly string[]).includes(role);
}
