import type { Express } from "express";
import express from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { setupAuth, isAuthenticated } from "./replitAuth";
import multer from "multer";
import { processImageWithGemini, enhanceImageWithGemini } from "./gemini-image";
import { insertImageProcessingJobSchema, PRICING_TIERS } from "@shared/schema";
import path from "path";
import fs from "fs";
import Stripe from "stripe";
import sharp from "sharp";

// Initialize Stripe only if key is available
const stripe = process.env.STRIPE_SECRET_KEY 
  ? new Stripe(process.env.STRIPE_SECRET_KEY)
  : null;

// Validate and resolve Stripe price IDs at startup
let resolvedPrices: { starter: string | null, pro: string | null } = { starter: null, pro: null };
let billingEnabled = false;

// Create reverse mapping for webhook price ID lookup
const priceIdToPlans = new Map<string, string>();

async function validateStripeConfig() {
  if (!stripe) {
    console.log('Stripe not configured - billing features disabled');
    return;
  }

  try {
    const starterEnv = process.env.STRIPE_STARTER_PRICE_ID;
    const proEnv = process.env.STRIPE_PRO_PRICE_ID;

    if (!starterEnv || !proEnv) {
      console.error('Missing Stripe price IDs - billing features disabled');
      return;
    }

    // Resolve starter price ID
    if (starterEnv.startsWith('price_')) {
      try {
        await stripe.prices.retrieve(starterEnv);
        resolvedPrices.starter = starterEnv;
        console.log('✓ Starter price ID validated');
      } catch (error) {
        console.error(`✗ Invalid starter price ID ${starterEnv}`);
      }
    } else if (starterEnv.startsWith('prod_')) {
      console.log(`Resolving starter product ID ${starterEnv} to price ID...`);
      try {
        const prices = await stripe.prices.list({
          product: starterEnv,
          active: true,
          type: 'recurring',
          limit: 10
        });
        const monthlyPrice = prices.data.find(p => 
          p.recurring?.interval === 'month' && 
          p.currency === 'usd'
        );
        if (monthlyPrice) {
          resolvedPrices.starter = monthlyPrice.id;
          console.log(`✓ Starter price resolved to ${monthlyPrice.id}`);
        } else {
          console.error(`✗ No monthly USD price found for product ${starterEnv}`);
        }
      } catch (error) {
        console.error(`✗ Failed to resolve starter product ID: ${error}`);
      }
    }

    // Resolve pro price ID
    if (proEnv.startsWith('price_')) {
      try {
        await stripe.prices.retrieve(proEnv);
        resolvedPrices.pro = proEnv;
        console.log('✓ Pro price ID validated');
      } catch (error) {
        console.error(`✗ Invalid pro price ID ${proEnv}`);
      }
    } else if (proEnv.startsWith('prod_')) {
      console.log(`Resolving pro product ID ${proEnv} to price ID...`);
      try {
        const prices = await stripe.prices.list({
          product: proEnv,
          active: true,
          type: 'recurring',
          limit: 10
        });
        const monthlyPrice = prices.data.find(p => 
          p.recurring?.interval === 'month' && 
          p.currency === 'usd'
        );
        if (monthlyPrice) {
          resolvedPrices.pro = monthlyPrice.id;
          console.log(`✓ Pro price resolved to ${monthlyPrice.id}`);
        } else {
          console.error(`✗ No monthly USD price found for product ${proEnv}`);
        }
      } catch (error) {
        console.error(`✗ Failed to resolve pro product ID: ${error}`);
      }
    }

    billingEnabled = !!(resolvedPrices.starter && resolvedPrices.pro);
    
    // Build reverse mapping for webhook
    priceIdToPlans.clear();
    if (resolvedPrices.starter) {
      priceIdToPlans.set(resolvedPrices.starter, 'starter');
    }
    if (resolvedPrices.pro) {
      priceIdToPlans.set(resolvedPrices.pro, 'pro');
    }
    
    if (billingEnabled) {
      console.log('✓ Stripe configuration valid - billing enabled');
    } else {
      console.error('✗ Stripe configuration invalid - billing disabled');
      console.error('Please provide valid Stripe price IDs (starting with price_) for STRIPE_STARTER_PRICE_ID and STRIPE_PRO_PRICE_ID');
    }

  } catch (error) {
    console.error('Failed to validate Stripe configuration:', error);
    billingEnabled = false;
  }
}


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

// Premium-only server-side image optimizations
async function applyPremiumOptimizations(imageBuffer: Buffer, feature: string): Promise<{ buffer: Buffer, mimeType: string }> {
  const image = sharp(imageBuffer);
  
  switch (feature) {
    case 'platform_template_amazon':
      // Amazon: Exact 2000x2000px with white background, optimized for marketplace
      return {
        buffer: await image
          .resize(2000, 2000, { 
            fit: 'contain',
            background: { r: 255, g: 255, b: 255, alpha: 1 }
          })
          .png({ quality: 95, compressionLevel: 6 })
          .toBuffer(),
        mimeType: 'png'
      };
        
    case 'platform_template_etsy':
      // Etsy: 2000x2000px lifestyle optimization with subtle enhancements
      return {
        buffer: await image
          .resize(2000, 2000, { 
            fit: 'contain',
            background: { r: 250, g: 248, b: 246, alpha: 1 } // Warm white
          })
          .modulate({ saturation: 1.1, brightness: 1.05 }) // Enhance warmth
          .png({ quality: 92, compressionLevel: 7 })
          .toBuffer(),
        mimeType: 'png'
      };
        
    case 'platform_template_instagram':
      // Instagram: Perfect 1080x1080px square with enhanced vibrancy
      return {
        buffer: await image
          .resize(1080, 1080, { 
            fit: 'cover',
            position: 'center'
          })
          .modulate({ saturation: 1.15, brightness: 1.02 }) // Instagram vibrancy
          .sharpen({ sigma: 1.2 }) // Better mobile visibility
          .jpeg({ quality: 85, mozjpeg: true })
          .toBuffer(),
        mimeType: 'jpeg'
      };
        
    default:
      return { buffer: imageBuffer, mimeType: 'png' }; // No optimization for unknown features
  }
}

// Register webhook route separately before body parsers
async function registerWebhookRoute(app: Express): Promise<void> {
  // Stripe webhook handler for subscription lifecycle events (requires raw body)
  app.post('/api/stripe-webhook', express.raw({ type: 'application/json' }), async (req, res) => {
    if (!stripe) {
      return res.status(503).json({ error: 'Stripe not configured' });
    }

    const sig = req.headers['stripe-signature'];
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

    if (!webhookSecret) {
      console.error('STRIPE_WEBHOOK_SECRET not configured');
      return res.status(400).json({ error: 'Webhook secret not configured' });
    }

    if (!sig) {
      return res.status(400).json({ error: 'Missing Stripe signature' });
    }

    let event;
    try {
      event = stripe.webhooks.constructEvent(req.body, sig, webhookSecret);
    } catch (err: any) {
      console.error('Webhook signature verification failed:', err.message);
      return res.status(400).json({ error: 'Invalid signature' });
    }

    try {
      // Handle the event
      switch (event.type) {
        case 'customer.subscription.created':
        case 'customer.subscription.updated':
          const subscription = event.data.object;
          if (subscription.status === 'active') {
            // Find user by customer ID instead of metadata
            const customerId = typeof subscription.customer === 'string' ? subscription.customer : subscription.customer.id;
            const user = await storage.getUserByStripeCustomerId(customerId);
            if (user) {
              // Determine plan from price ID using resolved price map
              const priceId = subscription.items.data[0]?.price?.id;
              
              // Guard against billing disabled or unknown price IDs to prevent unintentional downgrades
              if (!billingEnabled || !priceId || !priceIdToPlans.has(priceId)) {
                console.log(`Skipping plan update - billing disabled or unknown price ID: ${priceId}`);
                break;
              }
              
              const plan = priceIdToPlans.get(priceId)!;
              await storage.updateUserPlan(user.id, plan);
              console.log(`Updated user ${user.id} to plan ${plan}`);
            }
          }
          break;
          
        case 'customer.subscription.deleted':
          const deletedSubscription = event.data.object;
          const deletedCustomerId = typeof deletedSubscription.customer === 'string' ? deletedSubscription.customer : deletedSubscription.customer.id;
          const deletedUser = await storage.getUserByStripeCustomerId(deletedCustomerId);
          if (deletedUser) {
            await storage.updateUserPlan(deletedUser.id, 'free');
            console.log(`Downgraded user ${deletedUser.id} to free plan`);
          }
          break;
          
        case 'invoice.payment_succeeded':
          const invoice = event.data.object as any; // Use type assertion for webhook context
          if (invoice.subscription && invoice.customer_email) {
            console.log(`Payment succeeded for subscription ${invoice.subscription}`);
          }
          break;
          
        case 'invoice.payment_failed':
          const failedInvoice = event.data.object as any; // Use type assertion for webhook context
          if (failedInvoice.subscription) {
            console.log(`Payment failed for subscription ${failedInvoice.subscription}`);
            // Optionally handle failed payments (e.g., notify user, downgrade after grace period)
          }
          break;
          
        default:
          console.log(`Unhandled event type ${event.type}`);
      }

      res.json({ received: true });
    } catch (error) {
      console.error('Webhook error:', error);
      res.status(400).json({ error: 'Webhook handler failed' });
    }
  });
}

export async function registerRoutes(app: Express): Promise<Server> {
  // Validate Stripe configuration at startup
  if (stripe) {
    await validateStripeConfig();
  }

  // Register webhook route BEFORE body parsers to preserve raw body for signature verification
  await registerWebhookRoute(app);
  
  // Apply body parsers after webhook route
  app.use(express.json());
  app.use(express.urlencoded({ extended: false }));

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

      // Check if billing is properly configured
      if (!billingEnabled || !resolvedPrices.starter || !resolvedPrices.pro) {
        return res.status(503).json({ 
          error: 'Payment processing is temporarily unavailable. Please contact support.',
          type: 'service_configuration_error'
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
          if (paymentIntent && typeof paymentIntent === 'object' && paymentIntent.client_secret) {
            return res.json({
              subscriptionId: subscription.id,
              clientSecret: paymentIntent.client_secret,
            });
          }
        }
        
        // If we reach here, the subscription exists but has no valid payment intent
        console.error('Existing subscription found but missing payment intent or client_secret');
        return res.status(503).json({
          error: 'Payment processing is temporarily unavailable. Please contact support.',
          type: 'service_configuration_error'
        });
      }

      if (!user.email || !user.firstName) {
        return res.status(400).json({ error: 'User profile incomplete. Please update your profile.' });
      }

      try {
        let customer;
        
        // Create or get Stripe customer
        if (user.stripeCustomerId) {
          try {
            customer = await stripe.customers.retrieve(user.stripeCustomerId);
          } catch (error: any) {
            // If customer doesn't exist, create a new one
            if (error.type === 'StripeInvalidRequestError' && error.code === 'resource_missing') {
              console.log(`Stripe customer ${user.stripeCustomerId} not found, creating new customer`);
              customer = await stripe.customers.create({
                email: user.email,
                name: `${user.firstName} ${user.lastName || ''}`.trim(),
              });

              // Update user with new Stripe customer ID
              user = await storage.updateUserStripeInfo(userId, customer.id, '') || user;
            } else {
              throw error; // Re-throw other errors
            }
          }
        } else {
          customer = await stripe.customers.create({
            email: user.email,
            name: `${user.firstName} ${user.lastName || ''}`.trim(),
          });

          // Update user with Stripe customer ID
          user = await storage.updateUserStripeInfo(userId, customer.id, '') || user;
        }


        // Map plan to resolved price IDs
        const priceMap = {
          starter: resolvedPrices.starter,
          pro: resolvedPrices.pro
        };

        // Final defensive check: ensure we have a valid price ID
        if (!priceMap[plan as keyof typeof priceMap]) {
          return res.status(503).json({
            error: 'Payment processing is temporarily unavailable. Please contact support.',
            type: 'service_configuration_error'
          });
        }

        // Create subscription
        const subscription = await stripe.subscriptions.create({
          customer: customer.id,
          items: [{
            price: priceMap[plan as keyof typeof priceMap],
          }],
          payment_behavior: 'default_incomplete',
          expand: ['latest_invoice.payment_intent'],
        });

        // Update user with subscription info (but NOT plan - wait for payment confirmation via webhook)
        await storage.updateUserStripeInfo(userId, customer.id, subscription.id);
        // Note: Plan will be updated after successful payment via Stripe webhook

        const invoice = subscription.latest_invoice as Stripe.Invoice;
        const paymentIntent = (invoice as any).payment_intent;

        // Defensive check: ensure PaymentIntent exists and has client_secret
        if (!paymentIntent || !paymentIntent.client_secret) {
          console.error('Subscription created but missing payment intent or client_secret');
          return res.status(503).json({
            error: 'Payment processing is temporarily unavailable. Please contact support.',
            type: 'service_configuration_error'
          });
        }

        res.json({
          subscriptionId: subscription.id,
          clientSecret: paymentIntent.client_secret,
        });
      } catch (stripeError: any) {
        console.error('Stripe error:', stripeError);
        
        // Handle TypeErrors related to client_secret access
        if (stripeError instanceof TypeError && stripeError.message.includes('client_secret')) {
          return res.status(503).json({
            error: 'Payment processing is temporarily unavailable. Please contact support.',
            type: 'service_configuration_error'
          });
        }
        
        // Handle specific Stripe errors with helpful messages
        if (stripeError.type === 'StripeInvalidRequestError') {
          if (stripeError.code === 'resource_missing' && stripeError.param?.includes('price')) {
            return res.status(503).json({ 
              error: 'Payment processing is temporarily unavailable. Please contact support.',
              type: 'service_configuration_error'
            });
          }
        }
        
        // Generic error handling - don't expose internal Stripe error messages
        return res.status(502).json({ 
          error: 'Payment processing service is temporarily unavailable. Please contact support.',
          type: 'external_service_error'
        });
      }
    } catch (error: any) {
      console.error('Subscription creation error:', error);
      return res.status(500).json({ error: 'Failed to create subscription' });
    }
  });


  // Subscription details (Protected)
  app.get('/api/subscription/details', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const user = await storage.getUser(userId);
      
      if (!user) {
        return res.status(404).json({ error: 'User not found' });
      }

      let subscription = null;
      if (stripe && user.stripeCustomerId) {
        try {
          const subscriptions = await stripe.subscriptions.list({
            customer: user.stripeCustomerId,
            status: 'all',
            limit: 1,
          });
          subscription = subscriptions.data[0] || null;
        } catch (error) {
          console.error('Error fetching subscription:', error);
        }
      }

      // Get usage data
      const currentDate = new Date();
      const periodStart = new Date(currentDate.getFullYear(), currentDate.getMonth(), 1);
      const periodEnd = new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 0);
      
      const planKey = (user.plan?.toUpperCase() || 'FREE') as keyof typeof PRICING_TIERS;
      const currentTier = PRICING_TIERS[planKey] || PRICING_TIERS.FREE;
      
      res.json({
        subscription,
        usage: {
          count: user.usageCount || 0,
          limit: currentTier.monthlyCredits,
          periodStart: periodStart.toISOString(),
          periodEnd: periodEnd.toISOString()
        }
      });
    } catch (error) {
      console.error('Error fetching subscription details:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // Create Stripe billing portal session (Protected)
  app.post('/api/create-billing-portal-session', isAuthenticated, async (req: any, res) => {
    if (!stripe) {
      return res.status(503).json({ error: 'Stripe not configured' });
    }

    try {
      const userId = req.user.claims.sub;
      const user = await storage.getUser(userId);
      
      if (!user || !user.stripeCustomerId) {
        return res.status(400).json({ error: 'No billing information found. Please create a subscription first.' });
      }

      let customer;
      try {
        // First, try to retrieve the existing customer
        customer = await stripe.customers.retrieve(user.stripeCustomerId);
      } catch (error: any) {
        // If customer doesn't exist, create a new one
        if (error.type === 'StripeInvalidRequestError' && error.code === 'resource_missing') {
          console.log(`Stripe customer ${user.stripeCustomerId} not found for billing portal, creating new customer`);
          
          if (!user.email || !user.firstName) {
            return res.status(400).json({ error: 'User profile incomplete. Please update your profile to access billing.' });
          }
          
          customer = await stripe.customers.create({
            email: user.email,
            name: `${user.firstName} ${user.lastName || ''}`.trim(),
          });
          
          // Update user with new Stripe customer ID
          await storage.updateUserStripeInfo(userId, customer.id, '');
        } else {
          throw error; // Re-throw other errors
        }
      }
      
      const portalSession = await stripe.billingPortal.sessions.create({
        customer: customer.id,
        return_url: `${req.protocol}://${req.get('host')}/subscription-billing`,
      });

      res.json({ url: portalSession.url });

    } catch (error) {
      console.error('Error creating billing portal session:', error);
      res.status(500).json({ error: 'Failed to create billing portal session' });
    }
  });

  // Update subscription (Protected)
  app.post('/api/update-subscription', isAuthenticated, async (req: any, res) => {
    if (!stripe) {
      return res.status(503).json({ error: 'Stripe not configured' });
    }

    try {
      const userId = req.user.claims.sub;
      const { plan } = req.body;
      
      if (!plan || !['free', 'starter', 'pro'].includes(plan)) {
        return res.status(400).json({ error: 'Invalid plan' });
      }

      const user = await storage.getUser(userId);
      if (!user) {
        return res.status(404).json({ error: 'User not found' });
      }

      // If downgrading to free, cancel existing subscription
      if (plan === 'free') {
        if (user.stripeCustomerId) {
          const subscriptions = await stripe.subscriptions.list({
            customer: user.stripeCustomerId,
            status: 'active',
          });

          for (const subscription of subscriptions.data) {
            await stripe.subscriptions.update(subscription.id, {
              cancel_at_period_end: true,
            });
          }
        }

        // Update user plan to free
        await storage.updateUserPlan(userId, 'free');
        return res.json({ success: true, message: 'Scheduled downgrade to free plan at period end' });
      }

      // For paid plans, redirect to subscription creation
      res.json({ 
        success: false, 
        redirectToCheckout: true,
        message: 'Please use the subscription creation flow for upgrades' 
      });
      
    } catch (error) {
      console.error('Error updating subscription:', error);
      res.status(500).json({ error: 'Failed to update subscription' });
    }
  });

  // Image processing endpoint
  app.post('/api/process-image', upload.single('image'), isAuthenticated, async (req: any, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: 'No image file provided' });
      }

      // Define premium templates server-side (hidden from client)
      const premiumTemplates = {
        'platform_template_amazon': "Transform this product image for Amazon marketplace. Create a professional, clean product photo optimized for Amazon's requirements: 1) Remove background completely and replace with pure white (#FFFFFF). 2) Ensure product fills 80-85% of frame with centered positioning. 3) Enhance product lighting to show clear details and textures. 4) Optimize image to be exactly 2000x2000 pixels (Amazon's recommended main image size). 5) Ensure high contrast and sharpness for thumbnail visibility. 6) Remove any text, logos, or watermarks. 7) Make sure product edges are crisp and well-defined. Output should be marketplace-ready for Amazon listing.",
        'platform_template_etsy': "Optimize this product image for Etsy marketplace with a lifestyle aesthetic. Create an artisanal, handcrafted feel: 1) Use a warm, lifestyle background (wood, fabric, natural textures) or clean white. 2) Resize to 2000x2000px for main listing image. 3) Enhance colors to appear warm and inviting. 4) Add subtle shadows or depth for handmade appeal. 5) Ensure product looks authentic and artisanal. 6) Optimize for Etsy's creative, personal marketplace style. 7) Maintain high quality for both desktop and mobile viewing. Perfect for handmade, vintage, or craft items.",
        'platform_template_instagram': "Create an Instagram-optimized product image with social media appeal. Design for maximum engagement: 1) Format as perfect square 1080x1080px for Instagram feed. 2) Use trendy, Instagram-worthy background (minimalist, aesthetic, on-brand). 3) Enhance colors to be vibrant and eye-catching for mobile screens. 4) Add subtle lifestyle elements or props for context. 5) Ensure product stands out in small feed thumbnails. 6) Optimize contrast and brightness for mobile viewing. 7) Create a scroll-stopping visual that drives engagement. Perfect for Instagram posts, stories, and shopping features."
      };

      const { feature } = req.body;
      let prompt = req.body.prompt;
      
      // Handle premium features or validate prompt requirement
      const isPremium = feature && premiumTemplates[feature as keyof typeof premiumTemplates];
      if (isPremium) {
        // Premium requests don't need client prompt - server provides it
        prompt = premiumTemplates[feature as keyof typeof premiumTemplates];
      } else if (!prompt) {
        return res.status(400).json({ error: 'No prompt provided' });
      }
      
      const imageBuffer = req.file.buffer;
      const userId = req.user.claims.sub;

      // Check if using premium template and enforce authorization
      if (isPremium) {
        const user = await storage.getUser(userId);
        if (!user || !user.plan || !['starter', 'pro'].includes(user.plan)) {
          return res.status(403).json({ 
            error: 'Premium feature requires Starter or Pro plan.',
            type: 'premium_required',
            feature: feature,
            upgradeUrl: '/subscribe?plan=starter'
          });
        }
      }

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
        let processedImageBuffer = await processImageWithGemini(imageBuffer, prompt);
        let mimeType = 'png'; // Default for basic processing
        
        // Apply premium-only server-side optimizations
        if (feature && premiumTemplates[feature as keyof typeof premiumTemplates]) {
          const result = await applyPremiumOptimizations(processedImageBuffer, feature);
          processedImageBuffer = result.buffer;
          mimeType = result.mimeType;
        } else {
          // Apply free tier limitations and ensure consistent format
          const image = sharp(processedImageBuffer);
          const metadata = await image.metadata();
          
          // Always re-encode to PNG for consistent MIME type on free tier
          if (metadata.width && metadata.height && (metadata.width > 1024 || metadata.height > 1024)) {
            // Resize and re-encode if too large
            processedImageBuffer = await image
              .resize(1024, 1024, { fit: 'inside', withoutEnlargement: true })
              .png({ quality: 80 })
              .toBuffer();
          } else {
            // Re-encode to PNG even if size is OK to ensure MIME consistency
            processedImageBuffer = await image
              .png({ quality: 85 })
              .toBuffer();
          }
          mimeType = 'png'; // Explicitly set MIME type for free tier
        }
        
        const processedImageUrl = `data:image/${mimeType};base64,${processedImageBuffer.toString('base64')}`;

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
