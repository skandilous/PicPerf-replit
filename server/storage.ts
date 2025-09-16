import { type User, type InsertUser, type ImageProcessingJob, type InsertImageProcessingJob } from "@shared/schema";
import { randomUUID } from "crypto";

// modify the interface with any CRUD methods
// you might need

export interface IStorage {
  getUser(id: string): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;
  
  // Image processing methods
  createImageProcessingJob(job: InsertImageProcessingJob): Promise<ImageProcessingJob>;
  getImageProcessingJob(id: string): Promise<ImageProcessingJob | undefined>;
  updateImageProcessingJob(id: string, updates: Partial<ImageProcessingJob>): Promise<ImageProcessingJob | undefined>;
  getRecentImageProcessingJobs(limit?: number): Promise<ImageProcessingJob[]>;
}

export class MemStorage implements IStorage {
  private users: Map<string, User>;
  private imageJobs: Map<string, ImageProcessingJob>;

  constructor() {
    this.users = new Map();
    this.imageJobs = new Map();
  }

  async getUser(id: string): Promise<User | undefined> {
    return this.users.get(id);
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    return Array.from(this.users.values()).find(
      (user) => user.username === username,
    );
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const id = randomUUID();
    const user: User = { ...insertUser, id };
    this.users.set(id, user);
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

export const storage = new MemStorage();
