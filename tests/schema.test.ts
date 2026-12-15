import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { db } from "@/lib/dbconfig";
import {
  membershipRoleEnum,
  membershipStatusEnum,
  organizationMemberships,
  organizations,
  organizationStatusEnum,
  users,
  userStatusEnum,
} from "@/lib/schema";

describe("Drizzle Schema & DB Config", () => {
  const originalDbUrl = process.env.DATABASE_URL;

  afterEach(() => {
    process.env.DATABASE_URL = originalDbUrl;
  });

  it("throws when db is accessed without DATABASE_URL", () => {
    delete process.env.DATABASE_URL;
    expect(() => db.select).toThrow("DATABASE_URL is not configured");
  });

  it("defines users table and user_status enum", () => {
    expect(users).toBeDefined();
    expect(users.id).toBeDefined();
    expect(users.name).toBeDefined();
    expect(users.email).toBeDefined();
    expect(users.passwordHash).toBeDefined();
    expect(users.status).toBeDefined();
    expect(users.createdAt).toBeDefined();
    expect(users.updatedAt).toBeDefined();
    expect(userStatusEnum.enumValues).toEqual(["ACTIVE", "INACTIVE", "SUSPENDED"]);
  });

  it("defines organizations table and organization_status enum", () => {
    expect(organizations).toBeDefined();
    expect(organizations.id).toBeDefined();
    expect(organizations.name).toBeDefined();
    expect(organizations.slug).toBeDefined();
    expect(organizations.status).toBeDefined();
    expect(organizations.createdAt).toBeDefined();
    expect(organizations.updatedAt).toBeDefined();
    expect(organizationStatusEnum.enumValues).toEqual(["ACTIVE", "SUSPENDED", "INACTIVE"]);
  });

  it("defines organization_memberships table and role/status enums", () => {
    expect(organizationMemberships).toBeDefined();
    expect(organizationMemberships.id).toBeDefined();
    expect(organizationMemberships.organizationId).toBeDefined();
    expect(organizationMemberships.userId).toBeDefined();
    expect(organizationMemberships.role).toBeDefined();
    expect(organizationMemberships.status).toBeDefined();
    expect(organizationMemberships.createdAt).toBeDefined();
    expect(organizationMemberships.updatedAt).toBeDefined();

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
});
