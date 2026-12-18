import "server-only";
import { and, eq, gt, isNull } from "drizzle-orm";
import type { NextAuthOptions } from "next-auth";
import { getServerSession } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { z } from "zod";
import { getAuthSecret } from "./auth-secret";
import { db } from "./dbconfig";
import { verifyPassword } from "./password";
import { checkRateLimit } from "./rate-limit";
import {
  authSessions,
  type MembershipRole,
  type MembershipStatus,
  organizationMemberships,
  organizations,
  users,
} from "./schema";

const SESSION_DURATION_SECONDS = 7 * 24 * 60 * 60; // 7 days

const credentialsSchema = z.object({
  email: z.string().trim().email().max(255),
  password: z.string().min(1).max(200),
});

export interface OrganizationMembershipSummary {
  id: string;
  organizationId: string;
  organizationName: string;
  organizationSlug: string;
  role: MembershipRole;
  status: MembershipStatus;
}

export interface SessionContext {
  sessionId: string;
  user: {
    id: string;
    name: string;
    email: string;
    isPlatformAdmin: boolean;
    activeOrganizationId: string | null;
  };
  memberships: OrganizationMembershipSummary[];
  activeMembership: OrganizationMembershipSummary | null;
  effectiveRole: MembershipRole | null;
}

export async function revokeSession(sessionId: string): Promise<void> {
  await db
    .update(authSessions)
    .set({ revokedAt: new Date() })
    .where(and(eq(authSessions.id, sessionId), isNull(authSessions.revokedAt)));
}

export const authOptions: NextAuthOptions = {
  secret: getAuthSecret(),
  session: {
    strategy: "jwt",
    maxAge: SESSION_DURATION_SECONDS,
  },
  pages: {
    signIn: "/login",
  },
  providers: [
    CredentialsProvider({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials, req) {
        const parsed = credentialsSchema.safeParse(credentials);
        if (!parsed.success) {
          return null;
        }

        const normalizedEmail = parsed.data.email.toLowerCase();
        const forwarded = req?.headers?.["x-forwarded-for"];
        const ip =
          typeof forwarded === "string"
            ? forwarded.split(",")[0].trim()
            : "local";

        const rate = checkRateLimit(`login:${ip}:${normalizedEmail}`, 10, 60_000);
        if (!rate.allowed) {
          throw new Error("Too many login attempts. Please wait a minute and try again.");
        }

        const [user] = await db
          .select({
            id: users.id,
            name: users.name,
            email: users.email,
            passwordHash: users.passwordHash,
            status: users.status,
          })
          .from(users)
          .where(eq(users.email, normalizedEmail))
          .limit(1);

        if (!user || user.status !== "ACTIVE" || !user.passwordHash) {
          return null;
        }

        const valid = await verifyPassword(user.passwordHash, parsed.data.password);
        if (!valid) {
          return null;
        }

        const expiresAt = new Date(Date.now() + SESSION_DURATION_SECONDS * 1000);
        const [session] = await db
          .insert(authSessions)
          .values({
            userId: user.id,
            expiresAt,
          })
          .returning({ id: authSessions.id });

        return {
          id: user.id,
          name: user.name,
          email: user.email,
          sessionId: session.id,
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.userId = user.id;
        token.sessionId = user.sessionId;
      }
      return token;
    },
    async session({ session, token }) {
      if (token.userId && token.sessionId) {
        session.user = {
          ...session.user,
          id: token.userId,
          sessionId: token.sessionId,
        };
      }
      return session;
    },
  },
  events: {
    async signOut({ token }) {
      if (token?.sessionId && typeof token.sessionId === "string") {
        try {
          await revokeSession(token.sessionId);
        } catch {
          // Best-effort revocation if DB is temporarily unreachable
        }
      }
    },
  },
};

export async function getCurrentSessionContext(): Promise<SessionContext | null> {
  const session = await getServerSession(authOptions);
  const userId = session?.user?.id;
  const sessionId = session?.user?.sessionId;

  if (!userId || !sessionId) {
    return null;
  }

  const now = new Date();

  // Verify active, unrevoked session in PostgreSQL
  const [dbSession] = await db
    .select({ id: authSessions.id })
    .from(authSessions)
    .where(
      and(
        eq(authSessions.id, sessionId),
        eq(authSessions.userId, userId),
        isNull(authSessions.revokedAt),
        gt(authSessions.expiresAt, now),
      ),
    )
    .limit(1);

  if (!dbSession) {
    return null;
  }

  // Verify user is still active
  const [user] = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      status: users.status,
      isPlatformAdmin: users.isPlatformAdmin,
      activeOrganizationId: users.activeOrganizationId,
    })
    .from(users)
    .where(and(eq(users.id, userId), eq(users.status, "ACTIVE")))
    .limit(1);

  if (!user) {
    return null;
  }

  // Fetch active organization memberships in active organizations
  const membershipRows = await db
    .select({
      id: organizationMemberships.id,
      organizationId: organizationMemberships.organizationId,
      organizationName: organizations.name,
      organizationSlug: organizations.slug,
      role: organizationMemberships.role,
      status: organizationMemberships.status,
    })
    .from(organizationMemberships)
    .innerJoin(
      organizations,
      eq(organizationMemberships.organizationId, organizations.id),
    )
    .where(
      and(
        eq(organizationMemberships.userId, user.id),
        eq(organizationMemberships.status, "ACTIVE"),
        eq(organizations.status, "ACTIVE"),
      ),
    );

  // Never let membership records grant PLATFORM_ADMIN
  const memberships: OrganizationMembershipSummary[] = membershipRows.map((m) => ({
    ...m,
    role: m.role === "PLATFORM_ADMIN" && !user.isPlatformAdmin ? "CUSTOMER" : m.role,
  }));

  let activeMembership: OrganizationMembershipSummary | null = null;
  if (user.activeOrganizationId) {
    activeMembership =
      memberships.find((m) => m.organizationId === user.activeOrganizationId) ??
      null;
  }
  if (!activeMembership && memberships.length > 0 && !user.isPlatformAdmin) {
    activeMembership = memberships[0];
  }

  const effectiveRole: MembershipRole | null =
    user.isPlatformAdmin && !activeMembership
      ? "PLATFORM_ADMIN"
      : activeMembership?.role ?? (user.isPlatformAdmin ? "PLATFORM_ADMIN" : null);

  return {
    sessionId: dbSession.id,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      isPlatformAdmin: user.isPlatformAdmin,
      activeOrganizationId: activeMembership?.organizationId ?? null,
    },
    memberships,
    activeMembership,
    effectiveRole,
  };
}
