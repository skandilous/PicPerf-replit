import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { setupAuth, isAuthenticated } from "./replitAuth";
import multer from "multer";
import { processImageWithGemini, enhanceImageWithGemini } from "./gemini-image";
import { insertImageProcessingJobSchema } from "@shared/schema";
import path from "path";
import fs from "fs";

// Configure multer for file uploads
const upload = multer({ 
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB limit
  },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed'));
    }
  }
});

export async function registerRoutes(app: Express): Promise<Server> {
  // Set up authentication
  await setupAuth(app);

  // Auth routes
  app.get('/api/auth/user', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const user = await storage.getUser(userId);
      res.json(user);
    } catch (error) {
      console.error("Error fetching user:", error);
      res.status(500).json({ message: "Failed to fetch user" });
    }
  });

  // Image processing endpoint
  app.post('/api/process-image', upload.single('image'), async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: 'No image file provided' });
      }

      if (!req.body.prompt) {
        return res.status(400).json({ error: 'No prompt provided' });
      }

      const { prompt } = req.body;
      const imageBuffer = req.file.buffer;

      // Create initial job record
      const job = await storage.createImageProcessingJob({
        originalImageUrl: `data:${req.file.mimetype};base64,${imageBuffer.toString('base64')}`,
        prompt,
        status: 'processing',
        userId: null, // TODO: Add user authentication
        processedImageUrl: null,
        metadata: {
          originalFilename: req.file.originalname,
          mimeType: req.file.mimetype,
          size: req.file.size,
        },
      });

      // Process the image in the background
      try {
        const processedImageBuffer = await processImageWithGemini(imageBuffer, prompt);
        const processedImageUrl = `data:image/png;base64,${processedImageBuffer.toString('base64')}`;

        // Update job with result
        await storage.updateImageProcessingJob(job.id, {
          status: 'completed',
          processedImageUrl,
        });

        res.json({
          success: true,
          jobId: job.id,
          processedImageUrl,
        });
      } catch (processingError: any) {
        console.error('Image processing failed:', processingError);
        
        await storage.updateImageProcessingJob(job.id, {
          status: 'failed',
        });

        // Handle specific Gemini API errors
        if (processingError.status === 429) {
          return res.status(429).json({ 
            error: 'API quota exceeded. The free tier of Gemini has daily and per-minute limits. Please try again later or upgrade your API plan.',
            type: 'quota_exceeded',
            jobId: job.id,
            retryAfter: '60' // seconds
          });
        }

        if (processingError.message?.includes('GEMINI_API_KEY')) {
          return res.status(503).json({ 
            error: 'Image processing service is not configured properly. Please check API key configuration.',
            type: 'service_unavailable',
            jobId: job.id 
          });
        }

        res.status(500).json({ 
          error: 'Failed to process image. Please try again.',
          type: 'processing_error',
          jobId: job.id 
        });
      }
    } catch (error) {
      console.error('Image upload error:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // Get processing job status
  app.get('/api/processing-jobs/:id', async (req, res) => {
    try {
      const job = await storage.getImageProcessingJob(req.params.id);
      if (!job) {
        return res.status(404).json({ error: 'Job not found' });
      }
      res.json(job);
    } catch (error) {
      console.error('Error fetching job:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // Get recent processing jobs
  app.get('/api/processing-jobs', async (req, res) => {
    try {
      const limit = parseInt(req.query.limit as string) || 10;
      const jobs = await storage.getRecentImageProcessingJobs(limit);
      res.json(jobs);
    } catch (error) {
      console.error('Error fetching jobs:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  const httpServer = createServer(app);

  return httpServer;
}
