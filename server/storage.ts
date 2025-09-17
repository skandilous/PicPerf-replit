import { type User, type UpsertUser, type ImageProcessingJob, type InsertImageProcessingJob, PRICING_TIERS } from "@shared/schema";
import { users } from "@shared/schema";
import { randomUUID } from "crypto";
import { db } from "./db";
import { eq, sql, and, lt } from "drizzle-orm";

// modify the interface with any CRUD methods
// you might need

export interface IStorage {
  // User operations for Replit Auth
  getUser(id: string): Promise<User | undefined>;
  getUserByStripeCustomerId(stripeCustomerId: string): Promise<User | undefined>;
  upsertUser(user: UpsertUser): Promise<User>;
  
  // Subscription management
  updateUserStripeInfo(userId: string, stripeCustomerId: string, stripeSubscriptionId: string): Promise<User | undefined>;
  updateUserPlan(userId: string, plan: string): Promise<User | undefined>;
  incrementUserUsage(userId: string): Promise<User | undefined>;
  resetUserUsageIfNeeded(userId: string): Promise<User | undefined>;
  canUserPerformAction(userId: string): Promise<boolean>;
  tryIncrementUsage(userId: string): Promise<{ success: boolean; user?: User; error?: string }>;
  
  // Image processing methods
  createImageProcessingJob(job: InsertImageProcessingJob): Promise<ImageProcessingJob>;
  getImageProcessingJob(id: string): Promise<ImageProcessingJob | undefined>;
  updateImageProcessingJob(id: string, updates: Partial<ImageProcessingJob>): Promise<ImageProcessingJob | undefined>;
  getRecentImageProcessingJobs(limit?: number): Promise<ImageProcessingJob[]>;
}

export class DatabaseStorage implements IStorage {
  private imageJobs: Map<string, ImageProcessingJob>;

  constructor() {
    this.imageJobs = new Map();
  }

  async getUser(id: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user;
  }

  async getUserByStripeCustomerId(stripeCustomerId: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.stripeCustomerId, stripeCustomerId));
    return user;
  }

  async upsertUser(userData: UpsertUser): Promise<User> {
    const [user] = await db
      .insert(users)
      .values(userData)
      .onConflictDoUpdate({
        target: users.id,
        set: {
          ...userData,
          updatedAt: new Date(),
        },
      })
      .returning();
    return user;
  }

  async updateUserStripeInfo(userId: string, stripeCustomerId: string, stripeSubscriptionId: string): Promise<User | undefined> {
    const [user] = await db
      .update(users)
      .set({
        stripeCustomerId,
        stripeSubscriptionId,
        updatedAt: new Date(),
      })
      .where(eq(users.id, userId))
      .returning();
    return user;
  }

  async updateUserPlan(userId: string, plan: string): Promise<User | undefined> {
    const [user] = await db
      .update(users)
      .set({
        plan: plan as "free" | "starter" | "pro",
        updatedAt: new Date(),
      })
      .where(eq(users.id, userId))
      .returning();
    return user;
  }

  async incrementUserUsage(userId: string): Promise<User | undefined> {
    const [user] = await db
      .update(users)
      .set({
        usageCount: sql`${users.usageCount} + 1`,
        updatedAt: new Date(),
      })
      .where(eq(users.id, userId))
      .returning();
    return user;
  }

  async resetUserUsageIfNeeded(userId: string): Promise<User | undefined> {
    if (!userId) {
      console.error('resetUserUsageIfNeeded called with undefined userId');
      return undefined;
    }

    const user = await this.getUser(userId);
    if (!user) {
      console.warn(`User not found for resetUserUsageIfNeeded: ${userId}`);
      return undefined;
    }

    const now = new Date();
    const resetDate = user.usageResetDate || new Date();
    const monthsDiff = (now.getFullYear() - resetDate.getFullYear()) * 12 + now.getMonth() - resetDate.getMonth();

    if (monthsDiff >= 1) {
      try {
        const [updatedUser] = await db
          .update(users)
          .set({
            usageCount: 0,
            usageResetDate: now,
            updatedAt: now,
          })
          .where(eq(users.id, userId))
          .returning();
        return updatedUser;
      } catch (error) {
        console.error('Error resetting user usage:', error);
        return user; // Return original user if reset fails
      }
    }

    return user;
  }

  async canUserPerformAction(userId: string): Promise<boolean> {
    if (!userId) {
      console.error('canUserPerformAction called with undefined userId');
      return false;
    }

    const user = await this.resetUserUsageIfNeeded(userId);
    if (!user) {
      console.warn(`User not found for canUserPerformAction: ${userId}`);
      return false;
    }

    // Ensure usageCount is valid
    const currentUsage = user.usageCount || 0;

    // Guard against invalid plan types
    const planKey = user.plan?.toUpperCase() as keyof typeof PRICING_TIERS;
    if (!planKey || !PRICING_TIERS[planKey]) {
      console.warn(`Invalid plan type: ${user.plan} for user ${userId}, defaulting to FREE`);
      return currentUsage < PRICING_TIERS.FREE.monthlyCredits;
    }

    const tier = PRICING_TIERS[planKey];
    const canPerform = currentUsage < tier.monthlyCredits;
    
    console.log(`User ${userId} (plan: ${user.plan}) usage: ${currentUsage}/${tier.monthlyCredits} - Can perform action: ${canPerform}`);
    return canPerform;
  }

  async tryIncrementUsage(userId: string): Promise<{ success: boolean; user?: User; error?: string }> {
    if (!userId) {
      console.error('tryIncrementUsage called with undefined userId');
      return { success: false, error: 'Invalid user ID' };
    }

    // Reset usage if needed first
    const user = await this.resetUserUsageIfNeeded(userId);
    if (!user) {
      console.warn(`User not found for tryIncrementUsage: ${userId}`);
      return { success: false, error: 'User not found' };
    }

    // Guard against invalid plan types
    const planKey = user.plan?.toUpperCase() as keyof typeof PRICING_TIERS;
    const tier = planKey && PRICING_TIERS[planKey] ? PRICING_TIERS[planKey] : PRICING_TIERS.FREE;

    const currentUsage = user.usageCount || 0;
    console.log(`Attempting to increment usage for user ${userId} (plan: ${user.plan}) - Current: ${currentUsage}/${tier.monthlyCredits}`);

    try {
      // Atomic check and increment - only increment if under limit
      const [updatedUser] = await db
        .update(users)
        .set({
          usageCount: sql`${users.usageCount} + 1`,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(users.id, userId),
            lt(users.usageCount, tier.monthlyCredits)
          )
        )
        .returning();

      if (!updatedUser) {
        console.warn(`Usage limit reached for user ${userId}: ${currentUsage}/${tier.monthlyCredits}`);
        return { success: false, error: `Monthly limit of ${tier.monthlyCredits} images reached for ${tier.name} plan` };
      }

      console.log(`Usage incremented successfully for user ${userId}: ${updatedUser.usageCount}/${tier.monthlyCredits}`);
      return { success: true, user: updatedUser };
    } catch (error) {
      console.error('Error incrementing usage:', error);
      return { success: false, error: 'Failed to update usage count' };
    }
  }

  async createImageProcessingJob(insertJob: InsertImageProcessingJob): Promise<ImageProcessingJob> {
    const id = randomUUID();
    const now = new Date();
    const job: ImageProcessingJob = {
      id,
      originalImageUrl: insertJob.originalImageUrl,
      processedImageUrl: insertJob.processedImageUrl || null,
      prompt: insertJob.prompt,
      status: insertJob.status || "pending",
      userId: insertJob.userId || null,
      metadata: insertJob.metadata || null,
      createdAt: now,
      updatedAt: now,
    };
    this.imageJobs.set(id, job);
    return job;
  }

  async getImageProcessingJob(id: string): Promise<ImageProcessingJob | undefined> {
    return this.imageJobs.get(id);
  }

  async updateImageProcessingJob(id: string, updates: Partial<ImageProcessingJob>): Promise<ImageProcessingJob | undefined> {
    const job = this.imageJobs.get(id);
    if (!job) return undefined;
    
    const updatedJob = {
      ...job,
      ...updates,
      updatedAt: new Date(),
    };
    this.imageJobs.set(id, updatedJob);
    return updatedJob;
  }

  async getRecentImageProcessingJobs(limit = 10): Promise<ImageProcessingJob[]> {
    const jobs = Array.from(this.imageJobs.values());
    return jobs
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, limit);
  }
}

export const storage = new DatabaseStorage();
