import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { mockExecute } = vi.hoisted(() => ({
  mockExecute: vi.fn(),
}));

vi.mock("@/lib/dbconfig", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/dbconfig")>();
  return {
    ...actual,
    db: {
      execute: mockExecute,
    },
  };
});

import { GET } from "@/app/api/health/route";

describe("GET /api/health", () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it("returns HTTP 200 with connected status when database query succeeds", async () => {
    mockExecute.mockResolvedValueOnce({ rows: [{ "?column?": 1 }] });

    const response = await GET();
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual({
      success: true,
      status: "connected",
      database: "Neon PostgreSQL",
    });
  });

  it("returns HTTP 503 with disconnected status when database query fails", async () => {
    mockExecute.mockRejectedValueOnce(new Error("DATABASE_URL is not configured"));

    const response = await GET();
    const body = await response.json();

    expect(response.status).toBe(503);
    expect(body).toEqual({
      success: false,
      status: "disconnected",
    });
  });
});
