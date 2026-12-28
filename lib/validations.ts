import { z } from "zod";

export const WAREHOUSE_STATUSES = ["ACTIVE", "INACTIVE", "MAINTENANCE"] as const;
export const PRODUCT_STATUSES = ["ACTIVE", "INACTIVE", "DISCONTINUED"] as const;
export const CAPACITY_UNITS = ["pallets", "sqft", "cbm", "units"] as const;
export const PRODUCT_CATEGORIES = [
  "Electronics",
  "Lighting",
  "Apparel",
  "Building",
  "Pharma",
  "Tools",
  "Grocery",
  "Auto Parts",
  "Fitness",
  "Industrial",
  "Other",
] as const;
export const CURRENCIES = ["INR", "USD", "EUR", "GBP"] as const;

const optionalTrimmedString = (max: number) =>
  z
    .union([z.string().trim().max(max), z.literal(""), z.null(), z.undefined()])
    .transform((val) => {
      if (typeof val !== "string") return null;
      const trimmed = val.trim();
      return trimmed.length > 0 ? trimmed : null;
    });

const optionalNumberInRange = (min: number, max: number, label: string) =>
  z
    .union([z.number(), z.string(), z.null(), z.undefined()])
    .transform((val, ctx) => {
      if (val === null || val === undefined || val === "") return null;
      const num = typeof val === "number" ? val : Number(val);
      if (!Number.isFinite(num) || num < min || num > max) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `${label} must be between ${min} and ${max}`,
        });
        return z.NEVER;
      }
      return num;
    });

export const warehouseCreateSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, "Warehouse code must be at least 2 characters")
    .max(64, "Warehouse code must be at most 64 characters")
    .regex(
      /^[A-Za-z0-9_-]+$/,
      "Warehouse code can only contain letters, numbers, hyphens, and underscores",
    )
    .transform((v) => v.toUpperCase()),
  name: z.string().trim().min(2, "Warehouse name is required").max(200),
  description: optionalTrimmedString(2000),
  address: z.string().trim().min(3, "Address is required").max(500),
  city: z.string().trim().min(2, "City is required").max(120),
  state: optionalTrimmedString(120),
  country: z.string().trim().min(2, "Country is required").max(120),
  postalCode: optionalTrimmedString(32),
  latitude: optionalNumberInRange(-90, 90, "Latitude"),
  longitude: optionalNumberInRange(-180, 180, "Longitude"),
  capacity: z
    .union([z.number(), z.string(), z.null(), z.undefined()])
    .transform((val, ctx) => {
      if (val === null || val === undefined || val === "") return null;
      const num = typeof val === "number" ? val : Number(val);
      if (!Number.isInteger(num) || num < 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Capacity must be a non-negative whole number",
        });
        return z.NEVER;
      }
      return num;
    }),
  capacityUnit: optionalTrimmedString(32),
  status: z.enum(WAREHOUSE_STATUSES).default("ACTIVE"),
  assignedManagerIds: z.array(z.string().uuid()).optional(),
});

export const warehouseUpdateSchema = warehouseCreateSchema.partial();

const dimensionsSchema = z
  .object({
    length: z.coerce.number().min(0, "Length cannot be negative").optional(),
    width: z.coerce.number().min(0, "Width cannot be negative").optional(),
    height: z.coerce.number().min(0, "Height cannot be negative").optional(),
    unit: z.enum(["cm", "m", "in"]).default("cm"),
  })
  .nullable()
  .optional();

export const productCreateSchema = z.object({
  sku: z
    .string()
    .trim()
    .min(2, "SKU must be at least 2 characters")
    .max(64, "SKU must be at most 64 characters")
    .regex(
      /^[A-Za-z0-9_-]+$/,
      "SKU can only contain letters, numbers, hyphens, and underscores",
    )
    .transform((v) => v.toUpperCase()),
  name: z.string().trim().min(2, "Product name is required").max(200),
  description: optionalTrimmedString(2000),
  category: z.enum(PRODUCT_CATEGORIES, {
    errorMap: () => ({ message: "Select a valid product category" }),
  }),
  brand: optionalTrimmedString(120),
  unitPrice: optionalNumberInRange(0, 9_999_999_999.99, "Unit price"),
  currency: z.enum(CURRENCIES).default("INR"),
  weight: optionalNumberInRange(0, 1_000_000, "Weight"),
  dimensions: dimensionsSchema,
  status: z.enum(PRODUCT_STATUSES).default("ACTIVE"),
  ownerUserId: z.string().uuid().nullable().optional(),
  warehouseIds: z.array(z.string().uuid()).optional(),
});

export const productUpdateSchema = productCreateSchema.partial();

export const warehouseProductAssignSchema = z.object({
  productId: z.string().uuid("Valid product ID is required"),
});
