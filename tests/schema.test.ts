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
});
