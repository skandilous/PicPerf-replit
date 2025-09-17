import type { Express } from "express";
import express from "express";
import crypto from "crypto";
import multer from "multer";
import { isAuthenticated } from "./replitAuth";

// Configure multer for file uploads (up to 10MB per image)
const upload = multer({ 
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB limit per image
  },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed'));
    }
  }
});

// In-memory storage for OAuth state and tokens (per session)
const oauthStates = new Map<string, {
  codeVerifier: string;
  state: string;
  timestamp: number;
}>();

const userTokens = new Map<string, {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  userId: string;
  shopId: number;
}>();

// Helper functions
function generateRandomString(length: number): string {
  return crypto.randomBytes(length).toString('base64url');
}

function generateCodeChallenge(verifier: string): string {
  return crypto.createHash('sha256').update(verifier).digest('base64url');
}

function getSessionKey(req: any): string {
  return req.user?.claims?.sub || req.sessionID || 'anonymous';
}

async function refreshEtsyToken(sessionKey: string): Promise<boolean> {
  const tokenData = userTokens.get(sessionKey);
  if (!tokenData || !tokenData.refreshToken) {
    return false;
  }

  try {
    const response = await fetch('https://api.etsy.com/v3/public/oauth/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'x-api-key': process.env.ETSY_CLIENT_ID!,
      },
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: tokenData.refreshToken,
      }),
    });

    if (response.ok) {
      const data = await response.json();
      userTokens.set(sessionKey, {
        ...tokenData,
        accessToken: data.access_token,
        refreshToken: data.refresh_token || tokenData.refreshToken,
        expiresAt: Date.now() + (data.expires_in * 1000),
      });
      return true;
    }
  } catch (error) {
    console.error('Error refreshing Etsy token:', error);
  }

  return false;
}

async function makeEtsyRequest(sessionKey: string, url: string, options: RequestInit = {}): Promise<Response> {
  const tokenData = userTokens.get(sessionKey);
  if (!tokenData) {
    throw new Error('No Etsy token found');
  }

  // Check if token needs refresh
  if (Date.now() >= tokenData.expiresAt - 60000) { // Refresh 1 minute before expiry
    const refreshed = await refreshEtsyToken(sessionKey);
    if (!refreshed) {
      throw new Error('Failed to refresh Etsy token');
    }
  }

  const updatedTokenData = userTokens.get(sessionKey)!;

  const response = await fetch(url, {
    ...options,
    headers: {
      ...options.headers,
      'x-api-key': process.env.ETSY_CLIENT_ID!,
      'Authorization': `Bearer ${updatedTokenData.userId}.${updatedTokenData.accessToken}`,
    },
  });

  // If we get 401, try refreshing token once
  if (response.status === 401) {
    const refreshed = await refreshEtsyToken(sessionKey);
    if (refreshed) {
      const finalTokenData = userTokens.get(sessionKey)!;
      return fetch(url, {
        ...options,
        headers: {
          ...options.headers,
          'x-api-key': process.env.ETSY_CLIENT_ID!,
          'Authorization': `Bearer ${finalTokenData.userId}.${finalTokenData.accessToken}`,
        },
      });
    }
  }

  return response;
}

export function registerEtsyRoutes(app: Express): void {
  // Cleanup expired OAuth states every hour
  setInterval(() => {
    const now = Date.now();
    const entries = Array.from(oauthStates.entries());
    for (const [key, value] of entries) {
      if (now - value.timestamp > 3600000) { // 1 hour
        oauthStates.delete(key);
      }
    }
  }, 3600000);

  // GET /etsy/auth - Start OAuth flow
  app.get('/etsy/auth', isAuthenticated, (req: any, res) => {
    try {
      const sessionKey = getSessionKey(req);
      const codeVerifier = generateRandomString(32);
      const codeChallenge = generateCodeChallenge(codeVerifier);
      const state = generateRandomString(16);

      // Store OAuth state
      oauthStates.set(sessionKey, {
        codeVerifier,
        state,
        timestamp: Date.now(),
      });

      const authUrl = new URL('https://www.etsy.com/oauth/connect');
      authUrl.searchParams.set('response_type', 'code');
      authUrl.searchParams.set('client_id', process.env.ETSY_CLIENT_ID!);
      authUrl.searchParams.set('redirect_uri', process.env.ETSY_REDIRECT_URI!);
      authUrl.searchParams.set('scope', process.env.ETSY_SCOPES || 'listings_r listings_w');
      authUrl.searchParams.set('state', state);
      authUrl.searchParams.set('code_challenge', codeChallenge);
      authUrl.searchParams.set('code_challenge_method', 'S256');

      res.redirect(authUrl.toString());
    } catch (error) {
      console.error('Error starting Etsy OAuth:', error);
      res.status(500).json({ error: 'Failed to start OAuth flow' });
    }
  });

  // GET /etsy/callback - Handle OAuth callback
  app.get('/etsy/callback', isAuthenticated, async (req: any, res) => {
    try {
      const { code, state } = req.query;
      const sessionKey = getSessionKey(req);
      const oauthState = oauthStates.get(sessionKey);

      if (!oauthState || oauthState.state !== state) {
        return res.status(400).json({ error: 'Invalid OAuth state' });
      }

      if (!code) {
        return res.status(400).json({ error: 'No authorization code received' });
      }

      // Exchange code for tokens
      const tokenResponse = await fetch('https://api.etsy.com/v3/public/oauth/token', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'x-api-key': process.env.ETSY_CLIENT_ID!,
        },
        body: new URLSearchParams({
          grant_type: 'authorization_code',
          client_id: process.env.ETSY_CLIENT_ID!,
          code: code as string,
          code_verifier: oauthState.codeVerifier,
          redirect_uri: process.env.ETSY_REDIRECT_URI!,
        }),
      });

      if (!tokenResponse.ok) {
        const error = await tokenResponse.text();
        console.error('Token exchange failed:', error);
        return res.status(400).json({ error: 'Token exchange failed' });
      }

      const tokenData = await tokenResponse.json();

      // Get user info to get shop_id
      const userResponse = await fetch('https://api.etsy.com/v3/application/users/me', {
        headers: {
          'x-api-key': process.env.ETSY_CLIENT_ID!,
          'Authorization': `Bearer ${tokenData.user_id}.${tokenData.access_token}`,
        },
      });

      if (!userResponse.ok) {
        return res.status(400).json({ error: 'Failed to get user info' });
      }

      const userData = await userResponse.json();
      const shopId = userData.primary_shop_id || userData.shops?.[0]?.shop_id;

      if (!shopId) {
        return res.status(400).json({ error: 'No shop found for user' });
      }

      // Store tokens
      userTokens.set(sessionKey, {
        accessToken: tokenData.access_token,
        refreshToken: tokenData.refresh_token,
        expiresAt: Date.now() + (tokenData.expires_in * 1000),
        userId: tokenData.user_id,
        shopId: shopId,
      });

      // Clean up OAuth state
      oauthStates.delete(sessionKey);

      // Redirect back to the app with success
      res.redirect('/process?etsy=connected');
    } catch (error) {
      console.error('Error in Etsy callback:', error);
      res.status(500).json({ error: 'OAuth callback failed' });
    }
  });

  // GET /etsy/me - Get current user and shop info
  app.get('/etsy/me', isAuthenticated, async (req: any, res) => {
    try {
      const sessionKey = getSessionKey(req);
      const tokenData = userTokens.get(sessionKey);

      if (!tokenData) {
        return res.status(401).json({ error: 'Not connected to Etsy' });
      }

      const response = await makeEtsyRequest(sessionKey, 'https://api.etsy.com/v3/application/users/me');
      
      if (!response.ok) {
        return res.status(response.status).json({ error: 'Failed to get user info' });
      }

      const userData = await response.json();
      res.json({
        user: userData,
        shopId: tokenData.shopId,
        connected: true,
      });
    } catch (error) {
      console.error('Error getting Etsy user info:', error);
      res.status(500).json({ error: 'Failed to get user info' });
    }
  });

  // GET /etsy/bootstrap - Get taxonomy and shipping profiles
  app.get('/etsy/bootstrap', isAuthenticated, async (req: any, res) => {
    try {
      const sessionKey = getSessionKey(req);
      const tokenData = userTokens.get(sessionKey);

      if (!tokenData) {
        return res.status(401).json({ error: 'Not connected to Etsy' });
      }

      // Get seller taxonomy
      const taxonomyResponse = await makeEtsyRequest(
        sessionKey, 
        'https://api.etsy.com/v3/application/seller-taxonomy/nodes'
      );

      // Get shipping profiles
      const shippingResponse = await makeEtsyRequest(
        sessionKey,
        `https://api.etsy.com/v3/application/shops/${tokenData.shopId}/shipping-profiles`
      );

      if (!taxonomyResponse.ok || !shippingResponse.ok) {
        return res.status(500).json({ error: 'Failed to get bootstrap data' });
      }

      const [taxonomyData, shippingData] = await Promise.all([
        taxonomyResponse.json(),
        shippingResponse.json(),
      ]);

      res.json({
        taxonomy: taxonomyData.results || [],
        shippingProfiles: shippingData.results || [],
      });
    } catch (error) {
      console.error('Error getting bootstrap data:', error);
      res.status(500).json({ error: 'Failed to get bootstrap data' });
    }
  });

  // POST /etsy/listings/draft - Create draft listing
  app.post('/etsy/listings/draft', isAuthenticated, async (req: any, res) => {
    try {
      const sessionKey = getSessionKey(req);
      const tokenData = userTokens.get(sessionKey);

      if (!tokenData) {
        return res.status(401).json({ error: 'Not connected to Etsy' });
      }

      const {
        title,
        description,
        price,
        quantity,
        who_made,
        when_made,
        is_supply,
        taxonomy_id,
        shipping_profile_id,
      } = req.body;

      // Validation
      if (!title || title.length > 140) {
        return res.status(400).json({ error: 'Title is required and must be ≤140 characters' });
      }

      if (!description) {
        return res.status(400).json({ error: 'Description is required' });
      }

      if (!price || parseFloat(price) <= 0) {
        return res.status(400).json({ error: 'Price must be greater than 0' });
      }

      if (!quantity || parseInt(quantity) < 1) {
        return res.status(400).json({ error: 'Quantity must be at least 1' });
      }

      // Create draft listing
      const listingData = {
        quantity: parseInt(quantity),
        title,
        description,
        price: parseFloat(price).toFixed(2),
        who_made,
        when_made,
        is_supply: Boolean(is_supply),
        taxonomy_id: parseInt(taxonomy_id),
        shipping_profile_id: parseInt(shipping_profile_id),
      };

      const response = await makeEtsyRequest(
        sessionKey,
        `https://api.etsy.com/v3/application/shops/${tokenData.shopId}/listings?legacy=false`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(listingData),
        }
      );

      if (!response.ok) {
        const error = await response.text();
        console.error('Listing creation failed:', error);
        return res.status(response.status).json({ error: 'Failed to create listing' });
      }

      const listing = await response.json();
      res.json({
        listingId: listing.listing_id,
        listing: listing,
        shopManagerUrl: `https://www.etsy.com/your/shops/${tokenData.shopId}/tools/listings/${listing.listing_id}`,
      });
    } catch (error) {
      console.error('Error creating draft listing:', error);
      res.status(500).json({ error: 'Failed to create draft listing' });
    }
  });

  // POST /etsy/listings/:listingId/images - Upload images to listing
  app.post('/etsy/listings/:listingId/images', isAuthenticated, upload.array('images', 10), async (req: any, res) => {
    try {
      const sessionKey = getSessionKey(req);
      const tokenData = userTokens.get(sessionKey);
      const { listingId } = req.params;

      if (!tokenData) {
        return res.status(401).json({ error: 'Not connected to Etsy' });
      }

      if (!req.files || req.files.length === 0) {
        return res.status(400).json({ error: 'No images provided' });
      }

      const uploadResults = [];

      // Upload images one by one to preserve order
      for (let i = 0; i < req.files.length; i++) {
        const file = req.files[i];
        
        const formData = new FormData();
        formData.append('image', new Blob([file.buffer], { type: file.mimetype }), file.originalname);

        try {
          const uploadResponse = await makeEtsyRequest(
            sessionKey,
            `https://api.etsy.com/v3/application/shops/${tokenData.shopId}/listings/${listingId}/images`,
            {
              method: 'POST',
              body: formData as any,
            }
          );

          if (uploadResponse.ok) {
            const result = await uploadResponse.json();
            uploadResults.push({ success: true, imageId: result.listing_image_id, rank: i + 1 });
          } else {
            const error = await uploadResponse.text();
            uploadResults.push({ success: false, error, rank: i + 1 });
          }
        } catch (error) {
          uploadResults.push({ success: false, error: error.message, rank: i + 1 });
        }
      }

      const successCount = uploadResults.filter(r => r.success).length;
      res.json({
        success: successCount > 0,
        uploadedCount: successCount,
        totalCount: req.files.length,
        results: uploadResults,
      });
    } catch (error) {
      console.error('Error uploading images:', error);
      res.status(500).json({ error: 'Failed to upload images' });
    }
  });

  // PATCH /etsy/listings/:listingId/publish - Publish listing
  app.patch('/etsy/listings/:listingId/publish', isAuthenticated, async (req: any, res) => {
    try {
      const sessionKey = getSessionKey(req);
      const tokenData = userTokens.get(sessionKey);
      const { listingId } = req.params;

      if (!tokenData) {
        return res.status(401).json({ error: 'Not connected to Etsy' });
      }

      const response = await makeEtsyRequest(
        sessionKey,
        `https://api.etsy.com/v3/application/shops/${tokenData.shopId}/listings/${listingId}`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ state: 'active' }),
        }
      );

      if (!response.ok) {
        const error = await response.text();
        console.error('Listing publish failed:', error);
        return res.status(response.status).json({ error: 'Failed to publish listing' });
      }

      const listing = await response.json();
      res.json({
        success: true,
        listing: listing,
        shopManagerUrl: `https://www.etsy.com/your/shops/${tokenData.shopId}/tools/listings/${listingId}`,
        publicUrl: `https://www.etsy.com/listing/${listingId}`,
      });
    } catch (error) {
      console.error('Error publishing listing:', error);
      res.status(500).json({ error: 'Failed to publish listing' });
    }
  });

  // GET /etsy/status - Check connection status
  app.get('/etsy/status', isAuthenticated, (req: any, res) => {
    const sessionKey = getSessionKey(req);
    const tokenData = userTokens.get(sessionKey);
    
    res.json({
      connected: !!tokenData,
      shopId: tokenData?.shopId || null,
      expiresAt: tokenData?.expiresAt || null,
    });
  });
}