import type { Express } from "express";
import express from "express";
import crypto from "crypto";
import { isAuthenticated } from "./replitAuth";

// Types for Etsy API responses
interface EtsyTokenResponse {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  token_type: string;
}

interface EtsyShop {
  shop_id: number;
  shop_name: string;
}

interface EtsyUser {
  user_id: number;
  primary_email: string;
  first_name: string;
  last_name: string;
  shops: EtsyShop[];
}

interface EtsyTaxonomyNode {
  id: number;
  level: number;
  name: string;
  parent_id?: number;
  path: string[];
}

interface EtsyShippingProfile {
  shipping_profile_id: number;
  title: string;
  user_id: number;
  min_processing_days: number;
  max_processing_days: number;
}

// In-memory session storage for tokens (in production, use Redis or database)
const etsyTokens = new Map<string, {
  access_token: string;
  refresh_token: string;
  expires_at: number;
  user_id: number;
  shop_id?: number;
}>();

// PKCE storage for OAuth flow
const pkceStorage = new Map<string, {
  verifier: string;
  state: string;
  userId: string;
}>();

// Helper function to generate PKCE challenge
function generatePKCE() {
  const verifier = crypto.randomBytes(32).toString('base64url');
  const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
  return { verifier, challenge };
}

// Helper function to make authenticated Etsy API calls
async function makeEtsyRequest(url: string, options: RequestInit, userId: string): Promise<any> {
  const tokenData = etsyTokens.get(userId);
  if (!tokenData) {
    throw new Error('No Etsy authentication found');
  }

  // Check if token is expired
  if (Date.now() >= tokenData.expires_at) {
    await refreshEtsyToken(userId);
  }

  const updatedTokenData = etsyTokens.get(userId);
  if (!updatedTokenData) {
    throw new Error('Token refresh failed');
  }

  const headers = {
    'x-api-key': process.env.ETSY_CLIENT_ID!,
    'Authorization': `Bearer ${updatedTokenData.user_id}.${updatedTokenData.access_token}`,
    'Content-Type': 'application/json',
    ...options.headers,
  };

  const response = await fetch(url, { ...options, headers });
  
  if (!response.ok) {
    if (response.status === 401) {
      // Try refreshing token once
      await refreshEtsyToken(userId);
      const retryTokenData = etsyTokens.get(userId);
      if (retryTokenData) {
        headers['Authorization'] = `Bearer ${retryTokenData.user_id}.${retryTokenData.access_token}`;
        const retryResponse = await fetch(url, { ...options, headers });
        if (!retryResponse.ok) {
          throw new Error(`Etsy API error: ${retryResponse.status} ${retryResponse.statusText}`);
        }
        return await retryResponse.json();
      }
    }
    throw new Error(`Etsy API error: ${response.status} ${response.statusText}`);
  }

  return await response.json();
}

// Helper function to refresh Etsy token
async function refreshEtsyToken(userId: string) {
  const tokenData = etsyTokens.get(userId);
  if (!tokenData) {
    throw new Error('No token data found for refresh');
  }

  const response = await fetch('https://api.etsy.com/v3/public/oauth/token', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'x-api-key': process.env.ETSY_CLIENT_ID!,
    },
    body: new URLSearchParams({
      grant_type: 'refresh_token',
      client_id: process.env.ETSY_CLIENT_ID!,
      refresh_token: tokenData.refresh_token,
    }),
  });

  if (!response.ok) {
    throw new Error('Token refresh failed');
  }

  const tokenResponse: EtsyTokenResponse = await response.json();
  
  // Update stored tokens
  etsyTokens.set(userId, {
    access_token: tokenResponse.access_token,
    refresh_token: tokenResponse.refresh_token,
    expires_at: Date.now() + (tokenResponse.expires_in * 1000),
    user_id: tokenData.user_id,
    shop_id: tokenData.shop_id,
  });
}

export function registerEtsyRoutes(app: Express) {
  // 1. OAuth initialization - redirects to Etsy
  app.get('/etsy/auth', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const { verifier, challenge } = generatePKCE();
      const state = crypto.randomBytes(16).toString('hex');

      // Store PKCE data
      pkceStorage.set(state, { verifier, state, userId });

      const etsyAuthUrl = new URL('https://www.etsy.com/oauth/connect');
      etsyAuthUrl.searchParams.set('response_type', 'code');
      etsyAuthUrl.searchParams.set('redirect_uri', process.env.ETSY_REDIRECT_URI!);
      etsyAuthUrl.searchParams.set('scope', process.env.ETSY_SCOPES || 'listings_r listings_w');
      etsyAuthUrl.searchParams.set('client_id', process.env.ETSY_CLIENT_ID!);
      etsyAuthUrl.searchParams.set('state', state);
      etsyAuthUrl.searchParams.set('code_challenge', challenge);
      etsyAuthUrl.searchParams.set('code_challenge_method', 'S256');

      res.redirect(etsyAuthUrl.toString());
    } catch (error) {
      console.error('Etsy auth initialization error:', error);
      res.status(500).json({ error: 'Failed to initialize Etsy authentication' });
    }
  });

  // 2. OAuth callback - exchanges code for token
  app.get('/etsy/callback', async (req, res) => {
    try {
      const { code, state } = req.query;
      
      if (!code || !state) {
        return res.status(400).json({ error: 'Missing code or state parameter' });
      }

      const pkceData = pkceStorage.get(state as string);
      if (!pkceData) {
        return res.status(400).json({ error: 'Invalid state parameter' });
      }

      // Exchange code for token
      const tokenResponse = await fetch('https://api.etsy.com/v3/public/oauth/token', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'x-api-key': process.env.ETSY_CLIENT_ID!,
        },
        body: new URLSearchParams({
          grant_type: 'authorization_code',
          client_id: process.env.ETSY_CLIENT_ID!,
          redirect_uri: process.env.ETSY_REDIRECT_URI!,
          code: code as string,
          code_verifier: pkceData.verifier,
        }),
      });

      if (!tokenResponse.ok) {
        throw new Error(`Token exchange failed: ${tokenResponse.status}`);
      }

      const tokens: EtsyTokenResponse = await tokenResponse.json();

      // Get user info to extract user_id
      const userResponse = await fetch('https://openapi.etsy.com/v3/application/users/me', {
        headers: {
          'x-api-key': process.env.ETSY_CLIENT_ID!,
          'Authorization': `Bearer ${tokens.access_token}`,
        },
      });

      if (!userResponse.ok) {
        throw new Error('Failed to get user info');
      }

      const userData: EtsyUser = await userResponse.json();

      // Store tokens with user_id
      etsyTokens.set(pkceData.userId, {
        access_token: tokens.access_token,
        refresh_token: tokens.refresh_token,
        expires_at: Date.now() + (tokens.expires_in * 1000),
        user_id: userData.user_id,
        shop_id: userData.shops[0]?.shop_id, // Use first shop as default
      });

      // Clean up PKCE data
      pkceStorage.delete(state as string);

      // Redirect back to the app with success
      res.redirect('/process?etsy=connected');
    } catch (error) {
      console.error('Etsy OAuth callback error:', error);
      res.redirect('/process?etsy=error');
    }
  });

  // 3. Get user's Etsy shop information
  app.get('/etsy/me', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const userData = await makeEtsyRequest(
        'https://openapi.etsy.com/v3/application/users/me',
        { method: 'GET' },
        userId
      );

      res.json({
        user_id: userData.user_id,
        shops: userData.shops,
        connected: true,
      });
    } catch (error) {
      console.error('Error fetching Etsy user info:', error);
      res.status(400).json({ error: (error as Error).message, connected: false });
    }
  });

  // 4. Get bootstrap data (taxonomy and shipping profiles)
  app.get('/etsy/bootstrap/:shop_id', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const shopId = req.params.shop_id;

      // Get seller taxonomy nodes
      const taxonomyResponse = await makeEtsyRequest(
        'https://openapi.etsy.com/v3/application/seller-taxonomy/nodes',
        { method: 'GET' },
        userId
      );

      // Get shop shipping profiles
      const shippingResponse = await makeEtsyRequest(
        `https://openapi.etsy.com/v3/application/shops/${shopId}/shipping-profiles`,
        { method: 'GET' },
        userId
      );

      res.json({
        taxonomy: taxonomyResponse.results || [],
        shipping_profiles: shippingResponse.results || [],
      });
    } catch (error) {
      console.error('Error fetching bootstrap data:', error);
      res.status(400).json({ error: (error as Error).message });
    }
  });

  // 5. Create draft listing
  app.post('/etsy/listings/draft', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const tokenData = etsyTokens.get(userId);
      
      if (!tokenData?.shop_id) {
        return res.status(400).json({ error: 'No shop connected' });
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
        shipping_profile_id
      } = req.body;

      // Validate required fields
      if (!title || !description || !price || !quantity || !who_made || !when_made || 
          is_supply === undefined || !taxonomy_id || !shipping_profile_id) {
        return res.status(400).json({ error: 'Missing required fields' });
      }

      const listingData = {
        quantity: parseInt(quantity),
        title: title.slice(0, 140), // Ensure max 140 chars
        description,
        price: price.toString(),
        who_made,
        when_made,
        is_supply: Boolean(is_supply),
        taxonomy_id: parseInt(taxonomy_id),
        shipping_profile_id: parseInt(shipping_profile_id),
      };

      const response = await makeEtsyRequest(
        `https://openapi.etsy.com/v3/application/shops/${tokenData.shop_id}/listings?legacy=false`,
        {
          method: 'POST',
          body: JSON.stringify(listingData),
        },
        userId
      );

      res.json({
        listing_id: response.listing_id,
        shop_id: tokenData.shop_id,
        title: response.title,
        url: response.url,
        state: response.state,
      });
    } catch (error) {
      console.error('Error creating draft listing:', error);
      res.status(400).json({ error: (error as Error).message });
    }
  });

  // 6. Upload images to listing
  app.post('/etsy/listings/:listing_id/images', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const listingId = req.params.listing_id;
      const tokenData = etsyTokens.get(userId);
      
      if (!tokenData?.shop_id) {
        return res.status(400).json({ error: 'No shop connected' });
      }

      const { images } = req.body; // Array of base64 image data

      if (!images || !Array.isArray(images) || images.length === 0) {
        return res.status(400).json({ error: 'No images provided' });
      }

      const uploadResults = [];

      for (let i = 0; i < Math.min(images.length, 10); i++) {
        try {
          const imageData = images[i];
          // Convert base64 to buffer
          const buffer = Buffer.from(imageData.replace(/^data:image\/[a-z]+;base64,/, ''), 'base64');
          
          // Create form data
          const formData = new FormData();
          const blob = new Blob([buffer], { type: 'image/jpeg' });
          formData.append('image', blob, `image-${i + 1}.jpg`);

          const uploadResponse = await fetch(
            `https://openapi.etsy.com/v3/application/shops/${tokenData.shop_id}/listings/${listingId}/images`,
            {
              method: 'POST',
              headers: {
                'x-api-key': process.env.ETSY_CLIENT_ID!,
                'Authorization': `Bearer ${tokenData.user_id}.${tokenData.access_token}`,
              },
              body: formData,
            }
          );

          if (uploadResponse.ok) {
            const result = await uploadResponse.json();
            uploadResults.push({
              success: true,
              image_id: result.listing_image_id,
              rank: result.rank,
            });
          } else {
            uploadResults.push({
              success: false,
              error: `Upload failed: ${uploadResponse.status}`,
            });
          }
        } catch (error) {
          uploadResults.push({
            success: false,
            error: (error as Error).message,
          });
        }
      }

      res.json({
        uploaded: uploadResults.filter(r => r.success).length,
        total: images.length,
        results: uploadResults,
      });
    } catch (error) {
      console.error('Error uploading images:', error);
      res.status(400).json({ error: (error as Error).message });
    }
  });

  // 7. Publish listing (make it active)
  app.patch('/etsy/listings/:listing_id/publish', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const listingId = req.params.listing_id;
      const tokenData = etsyTokens.get(userId);
      
      if (!tokenData?.shop_id) {
        return res.status(400).json({ error: 'No shop connected' });
      }

      const response = await makeEtsyRequest(
        `https://openapi.etsy.com/v3/application/shops/${tokenData.shop_id}/listings/${listingId}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ state: 'active' }),
        },
        userId
      );

      res.json({
        listing_id: response.listing_id,
        state: response.state,
        url: response.url,
        message: 'Listing published successfully',
      });
    } catch (error) {
      console.error('Error publishing listing:', error);
      res.status(400).json({ error: (error as Error).message });
    }
  });

  // 8. Check connection status
  app.get('/etsy/status', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const tokenData = etsyTokens.get(userId);
      
      if (!tokenData) {
        return res.json({ connected: false });
      }

      // Check if token is still valid by making a simple API call
      try {
        await makeEtsyRequest(
          'https://openapi.etsy.com/v3/application/users/me',
          { method: 'GET' },
          userId
        );
        
        res.json({ 
          connected: true,
          shop_id: tokenData.shop_id,
          expires_at: tokenData.expires_at,
        });
      } catch {
        // Token invalid, remove it
        etsyTokens.delete(userId);
        res.json({ connected: false });
      }
    } catch (error) {
      console.error('Error checking Etsy status:', error);
      res.json({ connected: false });
    }
  });
}