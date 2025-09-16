import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { setupAuth, isAuthenticated } from "./replitAuth";
import multer from "multer";
import { processImageWithGemini, enhanceImageWithGemini } from "./gemini-image";
import { insertImageProcessingJobSchema, PRICING_TIERS } from "@shared/schema";
import path from "path";
import fs from "fs";
import Stripe from "stripe";

// Initialize Stripe only if key is available
const stripe = process.env.STRIPE_SECRET_KEY 
  ? new Stripe(process.env.STRIPE_SECRET_KEY, {
      apiVersion: '2022-11-15',
    })
  : null;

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

  // Stripe subscription routes
  app.post('/api/create-subscription', isAuthenticated, async (req: any, res) => {
    try {
      // Check if Stripe is configured
      if (!stripe) {
        console.error('Stripe not configured: STRIPE_SECRET_KEY missing');
        return res.status(503).json({ 
          error: 'Payment processing service is currently unavailable. Please contact support.',
          type: 'service_unavailable'
        });
      }

      const userId = req.user.claims.sub;
      const { plan } = req.body;

      if (!plan || !['starter', 'pro'].includes(plan)) {
        return res.status(400).json({ error: 'Invalid plan specified' });
      }

      let user = await storage.getUser(userId);
      if (!user) {
        return res.status(404).json({ error: 'User not found' });
      }

      // If user already has a subscription, return existing subscription
      if (user.stripeSubscriptionId) {
        const subscription = await stripe.subscriptions.retrieve(user.stripeSubscriptionId, {
          expand: ['latest_invoice.payment_intent']
        });
        
        if (subscription.latest_invoice && typeof subscription.latest_invoice === 'object') {
          const invoice = subscription.latest_invoice as Stripe.Invoice;
          const paymentIntent = (invoice as any).payment_intent;
          if (paymentIntent && typeof paymentIntent === 'object') {
            return res.json({
              subscriptionId: subscription.id,
              clientSecret: paymentIntent.client_secret,
            });
          }
        }
      }

      if (!user.email || !user.firstName) {
        return res.status(400).json({ error: 'User profile incomplete. Please update your profile.' });
      }

      try {
        let customer;
        
        // Create or get Stripe customer
        if (user.stripeCustomerId) {
          customer = await stripe.customers.retrieve(user.stripeCustomerId);
        } else {
          customer = await stripe.customers.create({
            email: user.email,
            name: `${user.firstName} ${user.lastName || ''}`.trim(),
          });

          // Update user with Stripe customer ID
          user = await storage.updateUserStripeInfo(userId, customer.id, '') || user;
        }

        // Validate required Stripe price IDs
        if (!process.env.STRIPE_STARTER_PRICE_ID || !process.env.STRIPE_PRO_PRICE_ID) {
          return res.status(500).json({ 
            error: 'Subscription service not properly configured. Please contact support.',
            type: 'service_configuration_error'
          });
        }

        // Map plan to price IDs from environment
        const priceMap = {
          starter: process.env.STRIPE_STARTER_PRICE_ID,
          pro: process.env.STRIPE_PRO_PRICE_ID
        };

        // Create subscription
        const subscription = await stripe.subscriptions.create({
          customer: customer.id,
          items: [{
            price: priceMap[plan as keyof typeof priceMap],
          }],
          payment_behavior: 'default_incomplete',
          expand: ['latest_invoice.payment_intent'],
        });

        // Update user with subscription info
        await storage.updateUserStripeInfo(userId, customer.id, subscription.id);
        await storage.updateUserPlan(userId, plan);

        const invoice = subscription.latest_invoice as Stripe.Invoice;
        const paymentIntent = (invoice as any).payment_intent;

        res.json({
          subscriptionId: subscription.id,
          clientSecret: paymentIntent.client_secret,
        });
      } catch (stripeError: any) {
        console.error('Stripe error:', stripeError);
        return res.status(400).json({ error: stripeError.message });
      }
    } catch (error: any) {
      console.error('Subscription creation error:', error);
      return res.status(500).json({ error: 'Failed to create subscription' });
    }
  });

  // Image processing endpoint
  app.post('/api/process-image', upload.single('image'), isAuthenticated, async (req: any, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: 'No image file provided' });
      }

      if (!req.body.prompt) {
        return res.status(400).json({ error: 'No prompt provided' });
      }

      const { prompt } = req.body;
      const imageBuffer = req.file.buffer;
      const userId = req.user.claims.sub;

      // Check usage limits
      // Try to increment usage atomically - this checks limits and increments in one transaction
      const usageResult = await storage.tryIncrementUsage(userId);
      if (!usageResult.success) {
        const user = await storage.getUser(userId);
        const planName = user?.plan || 'free';
        const tierKey = planName.toUpperCase() as keyof typeof PRICING_TIERS;
        const tier = PRICING_TIERS[tierKey] || PRICING_TIERS.FREE;
        
        return res.status(429).json({ 
          error: usageResult.error || `You've reached your monthly limit of ${tier.monthlyCredits} images. Upgrade your plan to process more images.`,
          type: 'usage_limit_exceeded',
          currentPlan: planName,
          upgradeUrl: `/subscribe?plan=${planName === 'free' ? 'starter' : 'pro'}`
        });
      }

      // Create initial job record
      const job = await storage.createImageProcessingJob({
        originalImageUrl: `data:${req.file.mimetype};base64,${imageBuffer.toString('base64')}`,
        prompt,
        status: 'processing',
        userId: userId,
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

        // Increment user usage count
        // Usage was already incremented atomically above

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
