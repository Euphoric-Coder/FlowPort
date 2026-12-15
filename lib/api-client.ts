/**
 * FlowPort Typed API Client Configuration - Version 1.2
 * Uses Next.js same-origin API routes (or NEXT_PUBLIC_API_URL when overridden).
 */

export const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "";

export interface HealthResponse {
  success: boolean;
  status: "connected" | "disconnected";
  database?: string;
}

export async function apiFetch<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const base = API_BASE_URL.replace(/\/+$/, "");
  const path = `/${endpoint.replace(/^\/+/, "")}`;
  const url = `${base}${path}`;

  const response = await fetch(url, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers as Record<string, string>),
    },
  });

  const body = await response.json();

  if (!response.ok) {
    throw new Error(body?.error?.message || "API request failed");
  }

  return body as T;
}

export async function checkBackendHealth(): Promise<HealthResponse> {
  return apiFetch<HealthResponse>("/api/health");
}
