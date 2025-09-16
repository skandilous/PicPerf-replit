import { sql } from "drizzle-orm";
import { pgTable, text, varchar, timestamp, jsonb, index, integer } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// Session storage table for Replit Auth
export const sessions = pgTable(
  "sessions",
  {
    sid: varchar("sid").primaryKey(),
    sess: jsonb("sess").notNull(),
    expire: timestamp("expire").notNull(),
  },
  (table) => [index("IDX_session_expire").on(table.expire)],
);

// User storage table for Replit Auth
export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  email: varchar("email").unique(),
  firstName: varchar("first_name"),
  lastName: varchar("last_name"),
  profileImageUrl: varchar("profile_image_url"),
  // Stripe subscription fields
  stripeCustomerId: varchar("stripe_customer_id"),
  stripeSubscriptionId: varchar("stripe_subscription_id"),
  plan: varchar("plan", { length: 20 }).notNull().default("free"), // free, starter, pro
  usageCount: integer("usage_count").notNull().default(0),
  usageResetDate: timestamp("usage_reset_date").defaultNow(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export type UpsertUser = typeof users.$inferInsert;
export type User = typeof users.$inferSelect;

// Pricing tier definitions
export const PRICING_TIERS = {
  FREE: {
    id: "free",
    name: "Free",
    price: 0,
    monthlyCredits: 5,
    features: ["3-5 free edits per month", "Watermarked export", "Basic enhancement tools"]
  },
  STARTER: {
    id: "starter", 
    name: "Starter",
    price: 15,
    monthlyCredits: 100,
    features: ["50-100 image edits/month", "Background replacement & enhancement", "Designed for small Etsy/Shopify sellers"]
  },
  PRO: {
    id: "pro",
    name: "Pro", 
    price: 49,
    monthlyCredits: 1000,
    features: ["500-1,000 images/month", "Batch editing", "Custom backgrounds, brand presets", "Target Amazon sellers, small agencies"]
  }
} as const;

export type PlanType = keyof typeof PRICING_TIERS;

// Image processing entities
export const imageProcessingJobs = pgTable("image_processing_jobs", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  originalImageUrl: text("original_image_url").notNull(),
  processedImageUrl: text("processed_image_url"),
  prompt: text("prompt").notNull(),
  status: varchar("status", { length: 20 }).notNull().default("pending"), // pending, processing, completed, failed
  userId: varchar("user_id"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
  metadata: jsonb("metadata"), // Store additional processing options
});

export const insertImageProcessingJobSchema = createInsertSchema(imageProcessingJobs).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertImageProcessingJob = z.infer<typeof insertImageProcessingJobSchema>;
export type ImageProcessingJob = typeof imageProcessingJobs.$inferSelect;
