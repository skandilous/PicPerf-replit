import { type User, type UpsertUser, type ImageProcessingJob, type InsertImageProcessingJob } from "@shared/schema";
import { users } from "@shared/schema";
import { randomUUID } from "crypto";
import { db } from "./db";
import { eq } from "drizzle-orm";

// modify the interface with any CRUD methods
// you might need

export interface IStorage {
  // User operations for Replit Auth
  getUser(id: string): Promise<User | undefined>;
  upsertUser(user: UpsertUser): Promise<User>;
  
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
