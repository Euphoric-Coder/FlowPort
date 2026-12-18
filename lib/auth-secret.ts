export function getAuthSecret(): string {
  const configured = process.env.NEXTAUTH_SECRET || process.env.AUTH_SECRET;
  if (configured) {
    return configured;
  }

  if (
    process.env.NODE_ENV === "production" &&
    process.env.NEXT_PHASE !== "phase-production-build"
  ) {
    throw new Error("NEXTAUTH_SECRET must be configured in production");
  }

  return "flowport-dev-session-secret-configure-nextauth-secret-in-prod";
}
