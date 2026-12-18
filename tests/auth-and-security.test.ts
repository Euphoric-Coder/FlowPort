import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const {
  mockGetSessionContext,
  mockSelect,
  mockInsert,
  mockUpdate,
  mockSealFeed,
} = vi.hoisted(() => ({
  mockGetSessionContext: vi.fn(),
  mockSelect: vi.fn(),
  mockInsert: vi.fn(),
  mockUpdate: vi.fn(),
  mockSealFeed: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({
  getCurrentSessionContext: mockGetSessionContext,
  revokeSession: vi.fn(),
}));

vi.mock("@/lib/dbconfig", () => ({
  db: {
    select: mockSelect,
    insert: mockInsert,
    update: mockUpdate,
  },
}));

vi.mock("@/lib/live-queries", () => ({
  sealOrganizationActivityFeed: mockSealFeed,
  recordActivityEvent: vi.fn(),
}));

import { POST as registerHandler } from "@/app/api/auth/register/route";
import { POST as inviteHandler } from "@/app/api/organizations/invitations/route";
import { POST as switchOrgHandler } from "@/app/api/organizations/switch/route";
import { GET as realtimeActivityHandler } from "@/app/api/realtime/activity/route";
import { hashPassword, verifyPassword } from "@/lib/password";
import { resetRateLimitsForTest } from "@/lib/rate-limit";

describe("Authentication, Multi-Tenancy & Realtime Security", () => {
  afterEach(() => {
    vi.clearAllMocks();
    resetRateLimitsForTest();
  });

  it("hashes and verifies passwords with Argon2id", async () => {
    const hashed = await hashPassword("StrongPass123");
    expect(hashed.startsWith("$argon2id$")).toBe(true);
    await expect(verifyPassword(hashed, "StrongPass123")).resolves.toBe(true);
    await expect(verifyPassword(hashed, "WrongPassword1")).resolves.toBe(false);
  });

  it("creates non-privileged user on registration and rejects duplicates", async () => {
    // 1. No existing user
    mockSelect.mockReturnValueOnce({
      from: () => ({
        where: () => ({
          limit: async () => [],
        }),
      }),
    });

    let insertedValues: Record<string, unknown> | undefined;
    mockInsert.mockReturnValueOnce({
      values: (vals: Record<string, unknown>) => {
        insertedValues = vals;
        return {
          returning: async () => [
            { id: "user-1", name: "Jane Doe", email: "jane@example.com" },
          ],
        };
      },
    });

    const req1 = new Request("http://localhost:3000/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Jane Doe",
        email: "Jane@Example.com",
        password: "Password123",
        isPlatformAdmin: true,
        role: "PLATFORM_ADMIN",
      }),
    });

    const res1 = await registerHandler(req1);
    const body1 = await res1.json();

    expect(res1.status).toBe(201);
    expect(body1.success).toBe(true);
    expect(insertedValues?.isPlatformAdmin).toBe(false);
    expect(String(insertedValues?.passwordHash)).toContain("$argon2id$");

    // 2. Duplicate registration returns 409
    mockSelect.mockReturnValueOnce({
      from: () => ({
        where: () => ({
          limit: async () => [{ id: "user-1" }],
        }),
      }),
    });

    const req2 = new Request("http://localhost:3000/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Jane Doe",
        email: "jane@example.com",
        password: "Password123",
      }),
    });

    const res2 = await registerHandler(req2);
    expect(res2.status).toBe(409);
  });

  it("denies Realtime sealed query to unauthenticated users (401)", async () => {
    mockGetSessionContext.mockResolvedValueOnce(null);

    const res = await realtimeActivityHandler(
      new Request("http://localhost:3000/api/realtime/activity"),
    );

    expect(res.status).toBe(401);
    expect(mockSealFeed).not.toHaveBeenCalled();
  });

  it("prevents cross-organization Realtime access (Org A cannot read Org B)", async () => {
    mockGetSessionContext.mockResolvedValueOnce({
      sessionId: "sess-1",
      user: {
        id: "user-1",
        name: "Warehouse Lead",
        email: "wh@example.com",
        isPlatformAdmin: false,
        activeOrganizationId: "11111111-1111-4111-8111-111111111111",
      },
      memberships: [
        {
          id: "mem-1",
          organizationId: "11111111-1111-4111-8111-111111111111",
          organizationName: "Org A",
          organizationSlug: "org-a",
          role: "WAREHOUSE_MANAGER",
          status: "ACTIVE",
        },
      ],
      activeMembership: {
        id: "mem-1",
        organizationId: "11111111-1111-4111-8111-111111111111",
        organizationName: "Org A",
        organizationSlug: "org-a",
        role: "WAREHOUSE_MANAGER",
        status: "ACTIVE",
      },
      effectiveRole: "WAREHOUSE_MANAGER",
    });

    const res = await realtimeActivityHandler(
      new Request(
        "http://localhost:3000/api/realtime/activity?organizationId=22222222-2222-4222-8222-222222222222",
      ),
    );

    expect(res.status).toBe(403);
    expect(mockSealFeed).not.toHaveBeenCalled();
  });

  it("issues sealed query only for verified active organization without exposing secret", async () => {
    const orgA = "11111111-1111-4111-8111-111111111111";
    mockGetSessionContext.mockResolvedValueOnce({
      sessionId: "sess-1",
      user: {
        id: "user-1",
        name: "Org Admin",
        email: "admin@example.com",
        isPlatformAdmin: false,
        activeOrganizationId: orgA,
      },
      memberships: [
        {
          id: "mem-1",
          organizationId: orgA,
          organizationName: "Org A",
          organizationSlug: "org-a",
          role: "ORGANIZATION_ADMIN",
          status: "ACTIVE",
        },
      ],
      activeMembership: {
        id: "mem-1",
        organizationId: orgA,
        organizationName: "Org A",
        organizationSlug: "org-a",
        role: "ORGANIZATION_ADMIN",
        status: "ACTIVE",
      },
      effectiveRole: "ORGANIZATION_ADMIN",
    });

    mockSealFeed.mockResolvedValueOnce({
      realtimeUrl: "wss://example.rt.neon.tech",
      sealedQuery: { capability: "sealed-jwe", queryFingerprint: "abc", expiresAt: Date.now() + 60000 },
      initialEvents: [],
    });

    const res = await realtimeActivityHandler(
      new Request("http://localhost:3000/api/realtime/activity"),
    );
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.organizationId).toBe(orgA);
    expect(body.sealedQuery.capability).toBe("sealed-jwe");
    expect(JSON.stringify(body)).not.toContain("nrt_live_");
  });

  it("blocks non-admin invitations and blocks PLATFORM_ADMIN invite attempts", async () => {
    mockGetSessionContext.mockResolvedValueOnce({
      sessionId: "sess-1",
      user: {
        id: "user-1",
        name: "Driver",
        email: "driver@example.com",
        isPlatformAdmin: false,
        activeOrganizationId: "11111111-1111-4111-8111-111111111111",
      },
      memberships: [],
      activeMembership: {
        id: "mem-1",
        organizationId: "11111111-1111-4111-8111-111111111111",
        organizationName: "Org A",
        organizationSlug: "org-a",
        role: "DRIVER",
        status: "ACTIVE",
      },
      effectiveRole: "DRIVER",
    });

    const resNonAdmin = await inviteHandler(
      new Request("http://localhost:3000/api/organizations/invitations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "new@example.com", role: "DRIVER" }),
      }),
    );
    expect(resNonAdmin.status).toBe(403);

    // Org Admin attempting to invite PLATFORM_ADMIN is also denied
    mockGetSessionContext.mockResolvedValueOnce({
      sessionId: "sess-2",
      user: {
        id: "user-2",
        name: "Admin",
        email: "admin@example.com",
        isPlatformAdmin: false,
        activeOrganizationId: "11111111-1111-4111-8111-111111111111",
      },
      memberships: [],
      activeMembership: {
        id: "mem-2",
        organizationId: "11111111-1111-4111-8111-111111111111",
        organizationName: "Org A",
        organizationSlug: "org-a",
        role: "ORGANIZATION_ADMIN",
        status: "ACTIVE",
      },
      effectiveRole: "ORGANIZATION_ADMIN",
    });

    const resPrivEscalation = await inviteHandler(
      new Request("http://localhost:3000/api/organizations/invitations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "new@example.com", role: "PLATFORM_ADMIN" }),
      }),
    );
    expect(resPrivEscalation.status).toBe(403);
  });

  it("blocks switching into an organization the user is not a member of", async () => {
    mockGetSessionContext.mockResolvedValueOnce({
      sessionId: "sess-1",
      user: {
        id: "user-1",
        name: "Member",
        email: "m@example.com",
        isPlatformAdmin: false,
        activeOrganizationId: "11111111-1111-4111-8111-111111111111",
      },
      memberships: [
        {
          id: "mem-1",
          organizationId: "11111111-1111-4111-8111-111111111111",
          organizationName: "Org A",
          organizationSlug: "org-a",
          role: "MERCHANT",
          status: "ACTIVE",
        },
      ],
      activeMembership: null,
      effectiveRole: "MERCHANT",
    });

    const res = await switchOrgHandler(
      new Request("http://localhost:3000/api/organizations/switch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organizationId: "22222222-2222-4222-8222-222222222222",
        }),
      }),
    );
    expect(res.status).toBe(403);
  });
});
