import { relations } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

// --- ENUMS ---
export const userStatusEnum = pgEnum("user_status", [
  "ACTIVE",
  "INACTIVE",
  "SUSPENDED",
]);

export const organizationStatusEnum = pgEnum("organization_status", [
  "ACTIVE",
  "SUSPENDED",
  "INACTIVE",
]);

export const membershipRoleEnum = pgEnum("membership_role", [
  "PLATFORM_ADMIN",
  "ORGANIZATION_ADMIN",
  "OPERATIONS_MANAGER",
  "WAREHOUSE_MANAGER",
  "FLEET_MANAGER",
  "MERCHANT",
  "DRIVER",
  "CUSTOMER",
]);

export const membershipStatusEnum = pgEnum("membership_status", [
  "ACTIVE",
  "INVITED",
  "SUSPENDED",
]);

export const invitationStatusEnum = pgEnum("invitation_status", [
  "PENDING",
  "ACCEPTED",
  "REVOKED",
  "EXPIRED",
]);

export const warehouseStatusEnum = pgEnum("warehouse_status", [
  "ACTIVE",
  "INACTIVE",
  "MAINTENANCE",
]);

export const productStatusEnum = pgEnum("product_status", [
  "ACTIVE",
  "INACTIVE",
  "DISCONTINUED",
]);

export interface ProductDimensions {
  length?: number;
  width?: number;
  height?: number;
  unit?: string;
}

// --- TABLES ---
export const organizations = pgTable("organizations", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: varchar("name", { length: 200 }).notNull(),
  slug: varchar("slug", { length: 150 }).notNull().unique(),
  status: organizationStatusEnum("status").default("ACTIVE").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: varchar("name", { length: 150 }).notNull(),
  email: varchar("email", { length: 255 }).notNull().unique(),
  passwordHash: text("password_hash"),
  status: userStatusEnum("status").default("ACTIVE").notNull(),
  isPlatformAdmin: boolean("is_platform_admin").default(false).notNull(),
  activeOrganizationId: uuid("active_organization_id").references(
    () => organizations.id,
    { onDelete: "set null" },
  ),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const organizationMemberships = pgTable(
  "organization_memberships",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: membershipRoleEnum("role").notNull(),
    status: membershipStatusEnum("status").default("ACTIVE").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => ({
    userOrgUnique: unique("uq_memberships_user_org").on(
      table.userId,
      table.organizationId,
    ),
  }),
);

export const authSessions = pgTable(
  "auth_sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => ({
    userIdIdx: index("idx_auth_sessions_user_id").on(table.userId),
  }),
);

export const organizationInvitations = pgTable(
  "organization_invitations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    email: varchar("email", { length: 255 }).notNull(),
    role: membershipRoleEnum("role").notNull(),
    tokenHash: text("token_hash").notNull().unique(),
    invitedByUserId: uuid("invited_by_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    status: invitationStatusEnum("status").default("PENDING").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => ({
    orgEmailIdx: index("idx_org_invitations_org_email").on(
      table.organizationId,
      table.email,
    ),
  }),
);

export const activityEvents = pgTable(
  "activity_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    actorId: uuid("actor_id").references(() => users.id, {
      onDelete: "set null",
    }),
    eventType: varchar("event_type", { length: 64 }).notNull(),
    title: varchar("title", { length: 255 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => ({
    orgCreatedIdx: index("idx_activity_events_org_created").on(
      table.organizationId,
      table.createdAt,
    ),
  }),
);

export const warehouses = pgTable(
  "warehouses",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    code: varchar("code", { length: 64 }).notNull(),
    name: varchar("name", { length: 200 }).notNull(),
    description: text("description"),
    address: text("address").notNull(),
    city: varchar("city", { length: 120 }).notNull(),
    state: varchar("state", { length: 120 }),
    country: varchar("country", { length: 120 }).notNull(),
    postalCode: varchar("postal_code", { length: 32 }),
    latitude: numeric("latitude", { precision: 9, scale: 6 }),
    longitude: numeric("longitude", { precision: 9, scale: 6 }),
    capacity: integer("capacity"),
    capacityUnit: varchar("capacity_unit", { length: 32 }),
    status: warehouseStatusEnum("status").default("ACTIVE").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => ({
    orgCodeUnique: unique("uq_warehouses_org_code").on(
      table.organizationId,
      table.code,
    ),
    orgStatusIdx: index("idx_warehouses_org_status").on(
      table.organizationId,
      table.status,
    ),
  }),
);

export const warehouseAssignments = pgTable(
  "warehouse_assignments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    warehouseId: uuid("warehouse_id")
      .notNull()
      .references(() => warehouses.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => ({
    warehouseUserUnique: unique("uq_warehouse_assignments_wh_user").on(
      table.warehouseId,
      table.userId,
    ),
    orgUserIdx: index("idx_warehouse_assignments_org_user").on(
      table.organizationId,
      table.userId,
    ),
  }),
);

export const products = pgTable(
  "products",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    ownerUserId: uuid("owner_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    sku: varchar("sku", { length: 64 }).notNull(),
    name: varchar("name", { length: 200 }).notNull(),
    description: text("description"),
    category: varchar("category", { length: 100 }).notNull(),
    brand: varchar("brand", { length: 120 }),
    unitPrice: numeric("unit_price", { precision: 12, scale: 2 }),
    currency: varchar("currency", { length: 3 }).default("INR").notNull(),
    weight: numeric("weight", { precision: 10, scale: 3 }),
    dimensions: jsonb("dimensions").$type<ProductDimensions>(),
    status: productStatusEnum("status").default("ACTIVE").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => ({
    orgSkuUnique: unique("uq_products_org_sku").on(
      table.organizationId,
      table.sku,
    ),
    orgStatusCatIdx: index("idx_products_org_status_cat").on(
      table.organizationId,
      table.status,
      table.category,
    ),
    orgOwnerIdx: index("idx_products_org_owner").on(
      table.organizationId,
      table.ownerUserId,
    ),
  }),
);

export const warehouseProducts = pgTable(
  "warehouse_products",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    warehouseId: uuid("warehouse_id")
      .notNull()
      .references(() => warehouses.id, { onDelete: "cascade" }),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => ({
    warehouseProductUnique: unique("uq_warehouse_products_wh_prod").on(
      table.warehouseId,
      table.productId,
    ),
    orgIdx: index("idx_warehouse_products_org").on(table.organizationId),
  }),
);

// --- RELATIONS ---
export const usersRelations = relations(users, ({ one, many }) => ({
  activeOrganization: one(organizations, {
    fields: [users.activeOrganizationId],
    references: [organizations.id],
  }),
  memberships: many(organizationMemberships),
  sessions: many(authSessions),
  warehouseAssignments: many(warehouseAssignments),
  ownedProducts: many(products),
}));

export const organizationsRelations = relations(organizations, ({ many }) => ({
  memberships: many(organizationMemberships),
  invitations: many(organizationInvitations),
  activityEvents: many(activityEvents),
  warehouses: many(warehouses),
  products: many(products),
}));

export const organizationMembershipsRelations = relations(
  organizationMemberships,
  ({ one }) => ({
    user: one(users, {
      fields: [organizationMemberships.userId],
      references: [users.id],
    }),
    organization: one(organizations, {
      fields: [organizationMemberships.organizationId],
      references: [organizations.id],
    }),
  }),
);

export const authSessionsRelations = relations(authSessions, ({ one }) => ({
  user: one(users, {
    fields: [authSessions.userId],
    references: [users.id],
  }),
}));

export const organizationInvitationsRelations = relations(
  organizationInvitations,
  ({ one }) => ({
    organization: one(organizations, {
      fields: [organizationInvitations.organizationId],
      references: [organizations.id],
    }),
    invitedBy: one(users, {
      fields: [organizationInvitations.invitedByUserId],
      references: [users.id],
    }),
  }),
);

export const activityEventsRelations = relations(activityEvents, ({ one }) => ({
  organization: one(organizations, {
    fields: [activityEvents.organizationId],
    references: [organizations.id],
  }),
  actor: one(users, {
    fields: [activityEvents.actorId],
    references: [users.id],
  }),
}));

export const warehousesRelations = relations(warehouses, ({ one, many }) => ({
  organization: one(organizations, {
    fields: [warehouses.organizationId],
    references: [organizations.id],
  }),
  assignments: many(warehouseAssignments),
  warehouseProducts: many(warehouseProducts),
}));

export const warehouseAssignmentsRelations = relations(
  warehouseAssignments,
  ({ one }) => ({
    organization: one(organizations, {
      fields: [warehouseAssignments.organizationId],
      references: [organizations.id],
    }),
    warehouse: one(warehouses, {
      fields: [warehouseAssignments.warehouseId],
      references: [warehouses.id],
    }),
    user: one(users, {
      fields: [warehouseAssignments.userId],
      references: [users.id],
    }),
  }),
);

export const productsRelations = relations(products, ({ one, many }) => ({
  organization: one(organizations, {
    fields: [products.organizationId],
    references: [organizations.id],
  }),
  owner: one(users, {
    fields: [products.ownerUserId],
    references: [users.id],
  }),
  warehouseProducts: many(warehouseProducts),
}));

export const warehouseProductsRelations = relations(
  warehouseProducts,
  ({ one }) => ({
    organization: one(organizations, {
      fields: [warehouseProducts.organizationId],
      references: [organizations.id],
    }),
    warehouse: one(warehouses, {
      fields: [warehouseProducts.warehouseId],
      references: [warehouses.id],
    }),
    product: one(products, {
      fields: [warehouseProducts.productId],
      references: [products.id],
    }),
  }),
);

// --- TYPE INFERENCES ---
export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type UserStatus = (typeof userStatusEnum.enumValues)[number];

export type Organization = typeof organizations.$inferSelect;
export type NewOrganization = typeof organizations.$inferInsert;
export type OrganizationStatus =
  (typeof organizationStatusEnum.enumValues)[number];

export type OrganizationMembership =
  typeof organizationMemberships.$inferSelect;
export type NewOrganizationMembership =
  typeof organizationMemberships.$inferInsert;
export type MembershipRole = (typeof membershipRoleEnum.enumValues)[number];
export type MembershipStatus = (typeof membershipStatusEnum.enumValues)[number];

export type AuthSession = typeof authSessions.$inferSelect;
export type OrganizationInvitation =
  typeof organizationInvitations.$inferSelect;
export type InvitationStatus = (typeof invitationStatusEnum.enumValues)[number];
export type ActivityEvent = typeof activityEvents.$inferSelect;

export type WarehouseRecord = typeof warehouses.$inferSelect;
export type NewWarehouseRecord = typeof warehouses.$inferInsert;
export type WarehouseStatusValue = (typeof warehouseStatusEnum.enumValues)[number];

export type WarehouseAssignment = typeof warehouseAssignments.$inferSelect;

export type ProductRecord = typeof products.$inferSelect;
export type NewProductRecord = typeof products.$inferInsert;
export type ProductStatusValue = (typeof productStatusEnum.enumValues)[number];

export type WarehouseProduct = typeof warehouseProducts.$inferSelect;
