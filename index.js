require('dotenv').config();
const express = require('express');
const cors = require('cors');
const axios = require('axios');
const fs = require('fs');
const path = require('path');
const { Actions, decodeJwt } = require('@farcaster/quick-auth');
const { sql } = require('./postgres');
const { initializeDatabase } = require('./db');
const { getCastsMentioningFid, getCastById: getHubCastById, getUsernameByFid } = require('./hub');
const { getUser, getCast, fetchBulkCasts, sendDirectMessage, publishCast } = require('./neynar');
const { generateSummary, translateToTurkish } = require('./ai');
const summaryCache = require('./cache');
const alertSystem = require('./alerts');
const { hasProNFT, getFidFromWallet, getMintPrice, verifyMintTransaction, checkProStatusOnChain } = require('./nft');
const { requirePro, checkPro } = require('./pro-middleware');
const { getJoinDate, formatDate, getRelativeTime, MAX_FID_ESTIMATE } = require('./fid-mapper');

const app = express();
app.disable('x-powered-by');

const { verifyJwt, verifyJwtWithEndpoint } = Actions;

let QUICK_AUTH_SERVER_ORIGIN = 'https://auth.farcaster.xyz';

try {
  QUICK_AUTH_SERVER_ORIGIN = new URL(
    process.env.FARCASTER_QUICK_AUTH_URL || QUICK_AUTH_SERVER_ORIGIN
  ).origin;
} catch (error) {
  console.warn('Invalid FARCASTER_QUICK_AUTH_URL, using default Quick Auth origin');
}

const trustedOrigins = [
  'https://farmark.vercel.app',
  'https://warpcast.com',
  'https://client.warpcast.com',
  'https://farcaster.xyz',
  'https://client.farcaster.xyz',
  'http://localhost:3000',
  'http://127.0.0.1:3000'
];

function isTrustedOrigin(origin = '') {
  return trustedOrigins.includes(origin);
}

function buildContentSecurityPolicy() {
  return [
    "default-src 'self' https://farmark.vercel.app",
    "base-uri 'self'",
    "object-src 'none'",
    "form-action 'self'",
    "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://cdn.jsdelivr.net https://unpkg.com https://esm.sh",
    `connect-src 'self' https://farmark.vercel.app https://hub.pinata.cloud https://api.neynar.com https://warpcast.com https://client.warpcast.com https://relay.walletconnect.com https://api.walletconnect.com https://explorer-api.walletconnect.com wss://relay.walletconnect.com https://farcaster.xyz https://client.farcaster.xyz https://wrpcd.net https://*.wrpcd.net https://esm.sh https://*.esm.sh ${QUICK_AUTH_SERVER_ORIGIN}`,
    "img-src 'self' data: https: http:",
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self' data: https:",
    "frame-src 'self' https://warpcast.com https://client.warpcast.com https://farcaster.xyz https://client.farcaster.xyz",
    "frame-ancestors 'self' https://warpcast.com https://*.warpcast.com https://farcaster.xyz https://*.farcaster.xyz",
    "manifest-src 'self'",
    "media-src 'self' data: https:"
  ].join('; ');
}

// Keep API CORS narrow by default. The bookmarklet endpoint below remains open
// because it is intentionally called from arbitrary Farcaster pages.
const apiCorsOptions = {
  origin(origin, callback) {
    if (!origin || isTrustedOrigin(origin)) {
      callback(null, true);
      return;
    }

    callback(new Error('Not allowed by CORS'));
  },
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS', 'PATCH'],
  allowedHeaders: [
    'Content-Type',
    'Authorization',
    'X-Requested-With',
    'Accept',
    'Accept-Version',
    'Content-Length',
    'Content-MD5',
    'Date',
    'X-Api-Version',
    'X-CSRF-Token'
  ],
  credentials: false,
  optionsSuccessStatus: 200
};

const MINI_APP_AUTH_MODULE = `// Served inline to avoid Vercel bundling this browser module as CommonJS.
import { sdk } from 'https://esm.sh/@farcaster/miniapp-sdk';

let readyPromise;

async function ensureMiniAppReady() {
  if (!readyPromise) {
    readyPromise = (async () => {
      try {
        await sdk.actions.ready();
      } catch (_) {
        // Some hosts may resolve context/auth without a separate ready acknowledgement.
      }

      return sdk.context;
    })();
  }

  return readyPromise;
}

export async function miniAppAuthFetch(input, init) {
  await ensureMiniAppReady();

  if (!sdk.quickAuth || typeof sdk.quickAuth.getToken !== 'function') {
    throw new Error('Mini App authentication is unavailable in this context');
  }

  const fetchWithToken = async (force = false) => {
    const { token } = await sdk.quickAuth.getToken({ force });
    const headers = new Headers(init?.headers);
    headers.set('Authorization', 'Bearer ' + token);

    return fetch(input, {
      ...init,
      headers
    });
  };

  const response = await fetchWithToken();

  if (response.status !== 401) {
    return response;
  }

  return fetchWithToken(true);
}

export async function ensureMiniAppAuthToken(force = false) {
  await ensureMiniAppReady();

  if (!sdk.quickAuth || typeof sdk.quickAuth.getToken !== 'function') {
    throw new Error('Mini App authentication is unavailable in this context');
  }

  return sdk.quickAuth.getToken({ force });
}
`;

app.use((req, res, next) => {
  res.setHeader('Content-Security-Policy', buildContentSecurityPolicy());
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});

app.use(express.json());
app.use('/api', (req, res, next) => {
  if (req.path === '/add-bookmark') {
    next();
    return;
  }

  cors(apiCorsOptions)(req, res, next);
});

app.get('/miniapp-auth.js', (req, res) => {
  res.type('application/javascript; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=0');
  res.send(MINI_APP_AUTH_MODULE);
});

// Serve static files from public directory
app.use(express.static(path.join(__dirname, 'public')));
// Serve static files from dist directory (React builds)
app.use(express.static(path.join(__dirname, 'dist')));

const PORT = process.env.PORT || 3000;

function getBearerToken(req) {
  const authHeader = req.headers.authorization || '';

  if (!authHeader.startsWith('Bearer ')) {
    return null;
  }

  return authHeader.slice(7).trim() || null;
}

function getRequestHost(req) {
  return String(req.headers['x-forwarded-host'] || req.headers.host || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
}

async function verifyMiniAppBearerToken(req) {
  const token = getBearerToken(req);

  if (!token) {
    const error = new Error('Missing Mini App bearer token');
    error.statusCode = 401;
    throw error;
  }

  const expectedDomain = getRequestHost(req);

  if (!expectedDomain) {
    const error = new Error('Could not determine request domain');
    error.statusCode = 400;
    throw error;
  }

  let decoded;

  try {
    decoded = decodeJwt(token);
  } catch (error) {
    const invalidTokenError = new Error('Invalid Mini App bearer token');
    invalidTokenError.statusCode = 401;
    invalidTokenError.cause = error;
    throw invalidTokenError;
  }

  if (decoded.aud !== expectedDomain) {
    const error = new Error('Mini App bearer token audience mismatch');
    error.statusCode = 401;
    throw error;
  }

  let endpointError;

  try {
    return await verifyJwtWithEndpoint(
      { origin: QUICK_AUTH_SERVER_ORIGIN },
      { token, domain: expectedDomain }
    );
  } catch (error) {
    endpointError = error;
  }

  try {
    return await verifyJwt(
      { origin: QUICK_AUTH_SERVER_ORIGIN },
      { token, domain: expectedDomain }
    );
  } catch (jwksError) {
    console.error('Mini App bearer token verification failed', {
      expectedDomain,
      tokenAudience: decoded.aud,
      tokenIssuer: decoded.iss,
      tokenSubject: decoded.sub,
      endpointError: endpointError?.message || null,
      jwksError: jwksError?.message || null
    });

    const failureReason = endpointError?.message || jwksError?.message || 'unknown verification error';
    const invalidTokenError = new Error(`Mini App bearer token verification failed: ${failureReason}`);
    invalidTokenError.statusCode = 401;
    invalidTokenError.cause = jwksError;
    throw invalidTokenError;
  }
}

async function requireMiniAppAuth(req, res, next) {
  try {
    const payload = await verifyMiniAppBearerToken(req);
    const authenticatedFid = Number.parseInt(String(payload.sub), 10);

    if (!Number.isInteger(authenticatedFid) || authenticatedFid <= 0) {
      return res.status(401).json({ error: 'Invalid Mini App user identity' });
    }

    req.authTokenPayload = payload;
    req.authenticatedFid = authenticatedFid;
    next();
  } catch (error) {
    const statusCode = error.statusCode || 401;
    res.status(statusCode).json({ error: error.message || 'Mini App authentication failed' });
  }
}

function getAuthenticatedFid(req) {
  const fid = Number.parseInt(String(req.authenticatedFid || ''), 10);
  return Number.isInteger(fid) && fid > 0 ? fid : null;
}

function ensureAuthorizedFid(req, res, requestedFid, fieldName = 'fid') {
  const authenticatedFid = getAuthenticatedFid(req);
  const hasRequestedFid = requestedFid !== undefined && requestedFid !== null && requestedFid !== '';
  const parsedRequestedFid = hasRequestedFid ? Number.parseInt(String(requestedFid), 10) : null;

  if (!authenticatedFid) {
    res.status(401).json({ error: 'Mini App authentication required' });
    return null;
  }

  if (!hasRequestedFid) {
    return authenticatedFid;
  }

  if (!Number.isInteger(parsedRequestedFid) || parsedRequestedFid <= 0) {
    res.status(400).json({ error: `${fieldName} must be a positive integer` });
    return null;
  }

  if (parsedRequestedFid !== authenticatedFid) {
    res.status(403).json({ error: `${fieldName} does not match authenticated user` });
    return null;
  }

  return authenticatedFid;
}

async function upsertProUserRecord(fid, tokenId, mintTxHash, walletAddress) {
  await sql`
    INSERT INTO pro_users (fid, nft_token_id, mint_tx_hash, wallet_address, created_at)
    VALUES (
      ${fid},
      ${tokenId},
      ${mintTxHash},
      ${walletAddress},
      NOW()
    )
    ON CONFLICT (fid) DO UPDATE SET
      nft_token_id = CASE
        WHEN EXCLUDED.mint_tx_hash NOT LIKE 'onchain-recovery-token-%'
          AND EXCLUDED.nft_token_id >= pro_users.nft_token_id
        THEN EXCLUDED.nft_token_id
        WHEN (pro_users.mint_tx_hash IS NULL OR pro_users.mint_tx_hash = '' OR pro_users.mint_tx_hash LIKE 'onchain-recovery-token-%')
          AND EXCLUDED.nft_token_id >= pro_users.nft_token_id
        THEN EXCLUDED.nft_token_id
        ELSE pro_users.nft_token_id
      END,
      mint_tx_hash = CASE
        WHEN EXCLUDED.mint_tx_hash NOT LIKE 'onchain-recovery-token-%'
          AND EXCLUDED.nft_token_id >= pro_users.nft_token_id
        THEN EXCLUDED.mint_tx_hash
        WHEN (pro_users.mint_tx_hash IS NULL OR pro_users.mint_tx_hash = '' OR pro_users.mint_tx_hash LIKE 'onchain-recovery-token-%')
          AND EXCLUDED.nft_token_id >= pro_users.nft_token_id
        THEN EXCLUDED.mint_tx_hash
        ELSE pro_users.mint_tx_hash
      END,
      wallet_address = CASE
        WHEN EXCLUDED.mint_tx_hash NOT LIKE 'onchain-recovery-token-%'
          AND EXCLUDED.nft_token_id >= pro_users.nft_token_id
        THEN EXCLUDED.wallet_address
        WHEN (pro_users.mint_tx_hash IS NULL OR pro_users.mint_tx_hash = '' OR pro_users.mint_tx_hash LIKE 'onchain-recovery-token-%')
          AND EXCLUDED.nft_token_id >= pro_users.nft_token_id
        THEN EXCLUDED.wallet_address
        ELSE pro_users.wallet_address
      END
  `;
}

function requireSecretToken(expectedSecret, errorLabel) {
  return function secretTokenMiddleware(req, res, next) {
    if (!expectedSecret) {
      return res.status(503).json({ error: `${errorLabel} is not configured` });
    }

    if (getBearerToken(req) !== expectedSecret) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    next();
  };
}

const requireAdminKey = requireSecretToken(process.env.ADMIN_KEY, 'ADMIN_KEY');
const requireWebhookSecret = requireSecretToken(
  process.env.WEBHOOK_SECRET || process.env.ADMIN_KEY,
  'WEBHOOK_SECRET'
);

function requireCronAuth(req, res, next) {
  const configuredSecret = process.env.CRON_SECRET;

  if (configuredSecret) {
    return requireSecretToken(configuredSecret, 'CRON_SECRET')(req, res, next);
  }

  const vercelCronHeader = String(req.headers['x-vercel-cron'] || '');
  const userAgent = String(req.headers['user-agent'] || '').toLowerCase();

  if (vercelCronHeader === '1' || userAgent.includes('vercel-cron')) {
    return next();
  }

  return res.status(401).json({ error: 'Unauthorized' });
}

function decodeBase64UrlJson(value) {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
  const padding = '='.repeat((4 - (normalized.length % 4)) % 4);
  return JSON.parse(Buffer.from(`${normalized}${padding}`, 'base64').toString('utf8'));
}

function getAppFid() {
  const envFid = Number.parseInt(process.env.FARCASTER_APP_FID || '', 10);

  if (Number.isInteger(envFid) && envFid > 0) {
    return envFid;
  }

  try {
    const manifestPath = path.join(__dirname, 'public', 'farcaster.json');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    const decodedHeader = decodeBase64UrlJson(manifest.accountAssociation.header);
    const manifestFid = Number.parseInt(decodedHeader.fid, 10);
    return Number.isInteger(manifestFid) && manifestFid > 0 ? manifestFid : null;
  } catch (error) {
    console.warn('Could not resolve app FID from Farcaster manifest:', error.message);
    return null;
  }
}

const APP_FID = getAppFid();
const MENTION_TARGET_FID = Number.parseInt(process.env.SAVE_MENTION_TARGET_FID || '', 10) || APP_FID;

function extractHashtags(text = '') {
  return text.match(/#\w+/g) || [];
}

async function ensureUserExists(userFid) {
  await sql`
    INSERT INTO users (fid, created_at)
    VALUES (${userFid}, NOW())
    ON CONFLICT (fid) DO NOTHING
  `;
}

async function saveBookmarkForUser({ userFid, castHash, castText, authorFid, authorUsername, tags }) {
  await ensureUserExists(userFid);

  const result = await sql`
    INSERT INTO bookmarks (user_fid, cast_hash, cast_text, author_fid, author_username, tags, saved_at)
    VALUES (
      ${userFid},
      ${castHash},
      ${castText || 'Cast'},
      ${authorFid || 0},
      ${authorUsername || 'unknown'},
      ${tags || []},
      NOW()
    )
    ON CONFLICT (user_fid, cast_hash)
    DO UPDATE SET saved_at = NOW()
    RETURNING *
  `;

  summaryCache.invalidate(userFid);
  return result.rows[0] || null;
}

async function isMentionProcessed(mentionHash) {
  const result = await sql`
    SELECT 1
    FROM processed_mentions
    WHERE mention_hash = ${mentionHash}
    LIMIT 1
  `;

  return result.rows.length > 0;
}

async function recordProcessedMention({ mentionHash, mentionAuthorFid, userFid, parentCastHash }) {
  await sql`
    INSERT INTO processed_mentions (mention_hash, mention_author_fid, user_fid, parent_cast_hash, processed_at)
    VALUES (${mentionHash}, ${mentionAuthorFid}, ${userFid}, ${parentCastHash}, NOW())
    ON CONFLICT (mention_hash) DO NOTHING
  `;
}

async function processMentionSave(mentionMessage) {
  const mention = mentionMessage?.data?.castAddBody ? {
    hash: mentionMessage.hash,
    fid: mentionMessage.data.fid,
    text: mentionMessage.data.castAddBody.text || '',
    parentCastId: mentionMessage.data.castAddBody.parentCastId || null
  } : null;

  if (!mention) {
    return { status: 'skipped', reason: 'invalid-message' };
  }

  if (!/\bsave\b/i.test(mention.text)) {
    return { status: 'skipped', reason: 'no-save-command' };
  }

  if (!mention.parentCastId?.fid || !mention.parentCastId?.hash) {
    return { status: 'skipped', reason: 'no-parent-cast' };
  }

  if (await isMentionProcessed(mention.hash)) {
    return { status: 'skipped', reason: 'already-processed' };
  }

  const parentCast = await getHubCastById(mention.parentCastId.fid, mention.parentCastId.hash);

  if (!parentCast) {
    return { status: 'skipped', reason: 'parent-not-found' };
  }

  const parentUsername = await getUsernameByFid(parentCast.fid);
  const bookmark = await saveBookmarkForUser({
    userFid: mention.fid,
    castHash: parentCast.hash,
    castText: parentCast.text,
    authorFid: parentCast.fid,
    authorUsername: parentUsername || 'unknown',
    tags: extractHashtags(parentCast.text)
  });

  await recordProcessedMention({
    mentionHash: mention.hash,
    mentionAuthorFid: mention.fid,
    userFid: mention.fid,
    parentCastHash: parentCast.hash
  });

  return {
    status: 'saved',
    bookmark,
    mentionHash: mention.hash,
    parentCastHash: parentCast.hash,
    userFid: mention.fid
  };
}

async function processMentionSaves({ userFid = null, pageSize = 50, maxPages = 2 } = {}) {
  if (!MENTION_TARGET_FID) {
    throw new Error('Mention target FID could not be resolved from SAVE_MENTION_TARGET_FID or the Farcaster manifest');
  }

  let pageToken = null;
  let scanned = 0;
  let saved = 0;
  let skipped = 0;
  const failures = [];

  for (let page = 0; page < maxPages; page += 1) {
    const { messages, nextPageToken } = await getCastsMentioningFid(MENTION_TARGET_FID, { pageSize, pageToken });

    if (!messages.length) {
      break;
    }

    for (const message of messages) {
      scanned += 1;

      if (userFid && message?.data?.fid !== userFid) {
        skipped += 1;
        continue;
      }

      try {
        const result = await processMentionSave(message);
        if (result.status === 'saved') {
          saved += 1;
        } else {
          skipped += 1;
        }
      } catch (error) {
        failures.push({
          mentionHash: message.hash,
          error: error.message
        });
      }
    }

    if (!nextPageToken) {
      break;
    }

    pageToken = nextPageToken;
  }

  return {
    targetFid: MENTION_TARGET_FID,
    userFid,
    scanned,
    saved,
    skipped,
    failures
  };
}

app.get('/.well-known/farcaster.json', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'farcaster.json'));
});

app.get('/.well-known/security.txt', (req, res) => {
  res.type('text/plain');
  res.sendFile(path.join(__dirname, 'public', '.well-known', 'security.txt'), {
    dotfiles: 'allow'
  });
});

// ============================================
// INSTALL ACTION FRAME
// ============================================
// ROOT - Serve Mini App
// ============================================
// ROOT - Serve Mini App
// ============================================
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// ============================================
// LIBRARY - User's saved bookmarks
// ============================================
app.get('/library', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'library.html'));
});

// ============================================
// ANALYTICS - Pro analytics dashboard
// ============================================
app.get('/analytics', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'analytics.html'));
});

// ============================================
// SAVE CAST - Manual cast saving page
// ============================================
app.get('/save-cast', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'save-cast.html'));
});

// ============================================
// SHARE EXTENSION - castShareUrl handler
// ============================================
app.get('/share', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'share.html'));
});

// ============================================
// BOOKMARKLET - One-click save bookmarklet installation
// ============================================
app.get('/bookmarklet', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'bookmarklet.html'));
});

// ============================================
// PRO - Get Pro membership page (Simple vanilla JS)
// ============================================
app.get('/pro', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'pro-simple.html'));
});

// ============================================
// FRAME - Farcaster Frame for saving bookmarks
// ============================================
app.get('/frame', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'frame.html'));
});

// Frame image endpoint
app.get('/api/frame-image', (req, res) => {
  // Return SVG image for frame
  const svg = `
    <svg width="1200" height="630" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="grad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" style="stop-color:#667eea;stop-opacity:1" />
          <stop offset="100%" style="stop-color:#764ba2;stop-opacity:1" />
        </linearGradient>
      </defs>
      <rect width="1200" height="630" fill="url(#grad)"/>
      <text x="600" y="280" font-family="Arial, sans-serif" font-size="80" fill="white" text-anchor="middle" font-weight="bold">
        💾 Farcaster Assistant
      </text>
      <text x="600" y="380" font-family="Arial, sans-serif" font-size="40" fill="white" text-anchor="middle" opacity="0.9">
        Save this cast to your bookmarks
      </text>
      <text x="600" y="480" font-family="Arial, sans-serif" font-size="30" fill="white" text-anchor="middle" opacity="0.7">
        Click below to save • Pro members get AI summaries
      </text>
    </svg>
  `;

  res.setHeader('Content-Type', 'image/svg+xml');
  res.send(svg);
});

// Frame save action endpoint
app.post('/api/frame/save', async (req, res) => {
  try {
    // console.log('[FRAME] Request received:', JSON.stringify(req.body, null, 2));

    const { untrustedData, trustedData } = req.body;

    if (!trustedData?.messageBytes) {
      return res.status(400).json({ message: 'Invalid frame request' });
    }

    const HUB_BASE = process.env.FARCASTER_HUB_URL || 'https://hub.pinata.cloud/v1';
    const rawBytes = Buffer.from(trustedData.messageBytes, 'hex');

    let userFid;
    let castHash;

    try {
      const validationResp = await axios.post(
        `${HUB_BASE}/validateMessage`,
        rawBytes,
        { headers: { 'Content-Type': 'application/octet-stream' }, timeout: 8000 }
      );
      const msg = validationResp.data?.message;

      if (!validationResp.data?.valid || !msg) {
        return res.status(400).json({ message: 'Invalid Farcaster message' });
      }

      userFid = msg.data?.fid;
      castHash = msg.data?.frameActionBody?.castId?.hash;
    } catch (validationErr) {
      console.warn('[FRAME] Hub validation failed:', validationErr.message);
      return res.status(400).json({ message: 'Invalid Farcaster message' });
    }

    if (!userFid) {
      // console.log('[FRAME] ❌ Missing FID');
      return res.status(400).json({
        message: 'Invalid frame request'
      });
    }

    // console.log('[FRAME] FID:', userFid);
    // console.log('[FRAME] Cast ID (raw):', untrustedData?.castId);
    // console.log('[FRAME] Cast Hash (extracted):', castHash);

    if (!castHash) {
      // console.log('[FRAME] ❌ No cast hash found');
      return res.status(400).json({
        message: 'No cast to save'
      });
    }

    // console.log('[FRAME] 📡 Fetching cast from Neynar...');

    // Fetch cast details
    const cast = await getCast(castHash);

    if (!cast || !cast.text) {
      // console.log('[FRAME] Cannot fetch cast from Neynar');
      // Return frame with error message
      return res.status(200).json({
        image: 'https://farmark.vercel.app/api/frame-error',
        buttons: [
          { label: '🔄 Try Again', action: 'post' }
        ]
      });
    }

    // console.log('[FRAME] Cast text:', cast.text.substring(0, 50) + '...');
    // console.log('[FRAME] Author:', cast.author?.username);

    // Extract hashtags
    const hashtags = cast.text.match(/#\w+/g) || [];

    // Ensure user exists
    await sql`
      INSERT INTO users (fid, created_at)
      VALUES (${userFid}, NOW())
      ON CONFLICT (fid) DO NOTHING
    `;

    // Save bookmark with FULL hash from Neynar
    const fullHash = cast.hash || castHash;

    await sql`
      INSERT INTO bookmarks (user_fid, cast_hash, cast_text, author_fid, author_username, tags, saved_at)
      VALUES (
        ${userFid},
        ${fullHash},
        ${cast.text},
        ${cast.author?.fid || 0},
        ${cast.author?.username || 'unknown'},
        ${hashtags},
        NOW()
      )
      ON CONFLICT (user_fid, cast_hash) 
      DO UPDATE SET saved_at = NOW()
    `;

    // console.log('[FRAME] Saved cast ' + fullHash + ' for user ' + userFid);

    // Check if Pro user
    const proCheck = await sql`
      SELECT fid FROM pro_users WHERE fid = ${userFid} LIMIT 1
    `;
    const isPro = proCheck.rows.length > 0;

    // Return success frame
    return res.status(200).json({
      image: isPro
        ? 'https://farmark.vercel.app/api/frame-success-pro'
        : 'https://farmark.vercel.app/api/frame-success',
      buttons: [
        { label: '📚 View Library', action: 'link', target: 'https://farmark.vercel.app/library' },
        { label: isPro ? '📊 Analytics' : '👑 Get Pro', action: 'link', target: isPro ? 'https://farmark.vercel.app/analytics' : 'https://farmark.vercel.app/pro' }
      ]
    });

  } catch (error) {
    console.error('[FRAME] Error:', error.message);
    console.error('[FRAME] Stack:', error.stack);

    // Return error frame
    return res.status(200).json({
      image: 'https://farmark.vercel.app/api/frame-error',
      buttons: [
        { label: '🔄 Try Again', action: 'post' }
      ]
    });
  }
});

// Frame success image
app.get('/api/frame-success', (req, res) => {
  const svg = `
    <svg width="1200" height="630" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="grad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" style="stop-color:#10b981;stop-opacity:1" />
          <stop offset="100%" style="stop-color:#059669;stop-opacity:1" />
        </linearGradient>
      </defs>
      <rect width="1200" height="630" fill="url(#grad)"/>
      <text x="600" y="250" font-family="Arial, sans-serif" font-size="120" fill="white" text-anchor="middle">
        ✅
      </text>
      <text x="600" y="380" font-family="Arial, sans-serif" font-size="60" fill="white" text-anchor="middle" font-weight="bold">
        Saved to Bookmarks!
      </text>
      <text x="600" y="480" font-family="Arial, sans-serif" font-size="35" fill="white" text-anchor="middle" opacity="0.9">
        View your library or get Pro for AI summaries
      </text>
    </svg>
  `;

  res.setHeader('Content-Type', 'image/svg+xml');
  res.send(svg);
});

// Frame success image for Pro users
app.get('/api/frame-success-pro', (req, res) => {
  const svg = `
    <svg width="1200" height="630" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="grad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" style="stop-color:#fbbf24;stop-opacity:1" />
          <stop offset="100%" style="stop-color:#f59e0b;stop-opacity:1" />
        </linearGradient>
      </defs>
      <rect width="1200" height="630" fill="url(#grad)"/>
      <text x="600" y="220" font-family="Arial, sans-serif" font-size="100" fill="white" text-anchor="middle">
        ✅ 👑
      </text>
      <text x="600" y="350" font-family="Arial, sans-serif" font-size="60" fill="white" text-anchor="middle" font-weight="bold">
        Saved with Pro Features!
      </text>
      <text x="600" y="450" font-family="Arial, sans-serif" font-size="35" fill="white" text-anchor="middle" opacity="0.9">
        AI summary will be generated automatically
      </text>
      <text x="600" y="520" font-family="Arial, sans-serif" font-size="30" fill="white" text-anchor="middle" opacity="0.8">
        Check your analytics dashboard for insights
      </text>
    </svg>
  `;

  res.setHeader('Content-Type', 'image/svg+xml');
  res.send(svg);
});

// Frame error image
app.get('/api/frame-error', (req, res) => {
  const svg = `
    <svg width="1200" height="630" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="grad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" style="stop-color:#ef4444;stop-opacity:1" />
          <stop offset="100%" style="stop-color:#dc2626;stop-opacity:1" />
        </linearGradient>
      </defs>
      <rect width="1200" height="630" fill="url(#grad)"/>
      <text x="600" y="250" font-family="Arial, sans-serif" font-size="120" fill="white" text-anchor="middle">
        ❌
      </text>
      <text x="600" y="380" font-family="Arial, sans-serif" font-size="60" fill="white" text-anchor="middle" font-weight="bold">
        Oops! Something went wrong
      </text>
      <text x="600" y="480" font-family="Arial, sans-serif" font-size="35" fill="white" text-anchor="middle" opacity="0.9">
        Please try again
      </text>
    </svg>
  `;

  res.setHeader('Content-Type', 'image/svg+xml');
  res.send(svg);
});

// Fallback to other versions
app.get('/pro-wagmi', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'pro-wagmi.html'));
});

app.get('/pro-react', (req, res) => {
  res.redirect('/pro');
});

app.get('/pro-old', (req, res) => {
  res.redirect('/pro');
});

// ============================================
// FARCASTER MANIFEST
// ============================================
app.get('/farcaster.json', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'farcaster.json'));
});

// ============================================
// DYNAMIC ACTION DEFINITION - REMOVED
// ============================================
// app.get('/farmark-action.json', (req, res) => { ... });

// ============================================
// CAST ACTION JSON - Explicit Route - REMOVED
// ============================================
// app.get('/farmark-action.json', (req, res) => { ... });
// ...existing code...
// Removed duplicate route
// ...existing code...

// ============================================
// API INFO ENDPOINT
// ============================================
app.get('/api', (req, res) => {
  res.json({
    status: 'ok',
    message: 'Farcaster Bot Assistant API',
    version: '1.0.1',
    deployedAt: new Date().toISOString(),
    endpoints: {
      health: 'GET /health',
      webhooks: 'POST /api/webhooks/mentions',
      bookmarks: 'GET /api/get-bookmarks',
      addBookmark: 'POST /api/add-bookmark',
      mentions: 'GET /api/mentions/process?userFid=:fid',
      processMentions: 'GET /api/cron/process-mentions',
      summaries: 'POST /api/pro-command',
      analytics: 'GET /api/analytics',
      cache: {
        stats: 'GET /api/cache/stats',
        clear: 'POST /api/cache/clear'
      },
      alerts: {
        history: 'GET /api/alerts/history',
        quota: 'GET /api/alerts/quota/:userFid'
      },
      cron: 'POST /api/cron/send-summaries'
    }
  });
});

// ============================================
// 1. /api/webhooks/mentions
// ============================================
app.post('/api/webhooks/mentions', requireWebhookSecret, async (req, res) => {
  try {
    const { data } = req.body;

    // console.log('Webhook received:', JSON.stringify(req.body, null, 2));

    // Neynar webhook format
    if (!data || !data.author || !data.author.fid) {
      return res.status(400).json({ error: 'Invalid webhook data format' });
    }

    const userFid = data.author.fid; // Person who mentioned us
    const mentionText = data.text || '';

    // Check if this is a "save" command
    if (!mentionText.toLowerCase().includes('save')) {
      return res.json({ success: true, message: 'Not a save command' });
    }

    // Get the parent cast (the cast being replied to)
    const parentCastHash = data.parent_hash;

    if (!parentCastHash) {
      return res.status(400).json({ error: 'No parent cast to save' });
    }

    // console.log(`User ${userFid} wants to save cast ${parentCastHash}`);

    // Fetch parent cast details
    const parentCast = await getCast(parentCastHash);

    if (!parentCast) {
      return res.status(404).json({ error: 'Parent cast not found' });
    }

    await saveBookmarkForUser({
      userFid,
      castHash: parentCastHash,
      castText: parentCast.text,
      authorFid: parentCast.author?.fid || 0,
      authorUsername: parentCast.author?.username || 'unknown',
      tags: extractHashtags(parentCast.text)
    });

    res.json({
      success: true,
      message: 'Cast saved to your library!',
      castHash: parentCastHash
    });
  } catch (error) {
    console.error('Webhook error:', error);
    res.status(500).json({ error: error.message });
  }
});

// ============================================
// 2. /api/cron/send-summaries
// ============================================
app.all('/api/cron/send-summaries', requireCronAuth, async (req, res) => {
  try {
    // Get unsent notifications
    const result = await sql`
      SELECT DISTINCT author_fid, COUNT(*) as count
      FROM notification_queue
      WHERE status = 'pending'
      GROUP BY author_fid
      LIMIT 100
    `;

    const notifications = result.rows;

    for (const notification of notifications) {
      const { author_fid, count } = notification;

      // Build bulk message
      const message = `🎉 ${count} of your posts have been saved! Check them in @farmark library.`;

      // Send DM
      await sendDirectMessage(author_fid, message);

      // Update status
      await sql`
        UPDATE notification_queue
        SET status = 'sent', sent_at = now()
        WHERE author_fid = ${author_fid} AND status = 'pending'
      `;
    }

    res.json({ success: true, sent: notifications.length });
  } catch (error) {
    console.error('Cron error:', error);
    res.status(500).json({ error: error.message });
  }
});

app.all('/api/cron/process-mentions', requireCronAuth, async (req, res) => {
  try {
    const result = await processMentionSaves();
    res.json({ success: true, ...result });
  } catch (error) {
    console.error('Mention processing error:', error);
    res.status(500).json({ error: error.message });
  }
});

// ============================================
// Cast Action – "Save to Farmark" native button
// ============================================

// GET: Action metadata (Farcaster reads this to show button label/icon)
app.get('/api/cast-action', (req, res) => {
  res.json({
    name: 'Save to Farmark',
    icon: 'bookmark',
    description: 'Save this cast to your Farmark library',
    aboutUrl: 'https://farmark.vercel.app',
    action: { type: 'post' }
  });
});

// POST: Farcaster calls this when user taps "Save to Farmark" on a cast
app.post('/api/cast-action', async (req, res) => {
  try {
    const { trustedData, untrustedData } = req.body || {};

    if (!trustedData?.messageBytes) {
      return res.status(400).json({ message: 'Missing messageBytes' });
    }

    // Validate the Frame message via public Farcaster Hub
    const HUB_BASE = process.env.FARCASTER_HUB_URL || 'https://hub.pinata.cloud/v1';
    const rawBytes = Buffer.from(trustedData.messageBytes, 'hex');

    let validatedFid, castFid, castHash;

    try {
      const validationResp = await axios.post(
        `${HUB_BASE}/validateMessage`,
        rawBytes,
        { headers: { 'Content-Type': 'application/octet-stream' }, timeout: 8000 }
      );
      const msg = validationResp.data?.message;
      if (!validationResp.data?.valid || !msg) {
        return res.status(400).json({ message: 'Invalid Farcaster message' });
      }
      validatedFid = msg.data?.fid;
      castFid = msg.data?.frameActionBody?.castId?.fid;
      castHash = msg.data?.frameActionBody?.castId?.hash;
    } catch (validationErr) {
      console.warn('Hub validation failed for cast-action:', validationErr.message);
      return res.status(400).json({ message: 'Invalid Farcaster message' });
    }

    if (!validatedFid || !castHash || !castFid) {
      return res.status(400).json({ message: 'Could not identify user or cast' });
    }

    // Fetch cast content from Hub
    let castData;
    try {
      castData = await getHubCastById(castFid, castHash);
    } catch (fetchErr) {
      console.warn('Could not fetch cast from hub:', fetchErr.message);
    }

    // Resolve username of cast author
    let authorUsername = 'unknown';
    try {
      authorUsername = (await getUsernameByFid(castFid)) || 'unknown';
    } catch (_) {}

    // Save to bookmarks
    const existing = await sql`
      SELECT id FROM bookmarks
      WHERE user_fid = ${validatedFid} AND cast_hash = ${castHash}
      LIMIT 1
    `;

    if (existing.rows.length > 0) {
      return res.json({ message: 'Already in your library ✓' });
    }

    const castText = castData?.text || '';
    const tags = extractHashtags(castText);

    await saveBookmarkForUser({
      userFid: validatedFid,
      castHash,
      castText,
      authorFid: castFid,
      authorUsername,
      tags
    });

    res.json({ message: 'Saved to Farmark ✓' });
  } catch (error) {
    console.error('Cast action error:', error);
    res.status(500).json({ message: 'Save failed, try again' });
  }
});

app.get('/api/mentions/process', requireMiniAppAuth, async (req, res) => {
  try {
    const userFid = ensureAuthorizedFid(req, res, req.query.userFid, 'userFid');

    if (!userFid) {
      return;
    }

    const result = await processMentionSaves({
      userFid,
      pageSize: 100,
      maxPages: 5
    });

    res.json({ success: true, ...result });
  } catch (error) {
    console.error('User mention processing error:', error);
    res.status(500).json({ error: error.message });
  }
});

// ============================================
// Database Migration Endpoint (Admin Only)
// ============================================
app.post('/api/admin/add-ai-summary-column', requireAdminKey, async (req, res) => {
  try {
    await sql`
      ALTER TABLE bookmarks 
      ADD COLUMN IF NOT EXISTS ai_summary TEXT;
    `;

    // Verify
    const result = await sql`
      SELECT column_name 
      FROM information_schema.columns 
      WHERE table_name = 'bookmarks' AND column_name = 'ai_summary';
    `;

    res.json({
      success: true,
      columnExists: result.rows.length > 0
    });
  } catch (error) {
    console.error('Migration error:', error);
    res.status(500).json({ error: error.message });
  }
});

// ============================================
// 2.5 /api/add-bookmark (for testing)
// ============================================
app.options('/api/add-bookmark', cors(apiCorsOptions));

app.post('/api/add-bookmark', requireMiniAppAuth, async (req, res) => {
  try {
    // v7: Backend akıllı - Neynar'a URL ile sor, Neynar hash'i döndürecek
    const { userFid, url, castHash, castText, authorFid, authorUsername, tags } = req.body;
    const effectiveUserFid = ensureAuthorizedFid(req, res, userFid, 'userFid');

    if (!effectiveUserFid) {
      return;
    }

    if (!url && !castHash) {
      return res.status(400).json({ error: 'url or castHash required' });
    }

    let finalCastHash = castHash || '';
    let finalCastText = castText || 'Cast';
    let finalAuthorFid = authorFid || 0;
    let finalAuthorUsername = authorUsername || 'unknown';

    // console.log('[add-bookmark] Request received');
    // console.log('[add-bookmark] FID:', userFid);
    // console.log('[add-bookmark] URL:', url);
    // console.log('[add-bookmark] Hash:', castHash);
    // console.log('[add-bookmark] Tags received:', tags, 'Type:', typeof tags, 'Is Array:', Array.isArray(tags));

    // STEP 1: Fetch cast from Neynar (with URL or Hash!)
    if (!castText && (url || castHash)) {
      const lookupValue = url || castHash;
      // console.log('[add-bookmark] 📡 Fetching cast from Neynar with:', lookupValue);

      try {
        const cast = await getCast(lookupValue);

        if (cast && cast.text) {
          // console.log('[add-bookmark] ✅ Got cast from Neynar');
          finalCastText = cast.text;
          finalCastHash = cast.hash || finalCastHash;
          finalAuthorFid = cast.author?.fid || 0;
          finalAuthorUsername = cast.author?.username || 'unknown';
          // console.log('[add-bookmark] Cast hash from Neynar:', finalCastHash);
          // console.log('[add-bookmark] Author:', finalAuthorUsername);
        } else {
          console.warn('[add-bookmark] ⚠️  Neynar returned no cast');
          finalCastText = 'Cast content not available';
        }
      } catch (neynarError) {
        console.error('[add-bookmark] ⚠️  Neynar error:', neynarError.message);
        finalCastText = 'Cast content not available';
      }
    }

    // If hash is still missing, try to extract manually from URL (fallback)
    if (!finalCastHash && url) {
      const match = url.match(/(0x[a-f0-9]+)/i);
      if (match) {
        finalCastHash = match[1];
        // console.log('[add-bookmark] Extracted hash from URL:', finalCastHash);
      }
    }

    if (!finalCastHash) {
      return res.status(400).json({ error: 'Could not determine cast hash' });
    }

    // STEP 2: Extract hashtags
    const castTags = tags && tags.length > 0 ? tags : (finalCastText.match(/#\w+/g) || []);
    console.log('[add-bookmark] Final tags to save:', castTags);

    const bookmark = await saveBookmarkForUser({
      userFid: effectiveUserFid,
      castHash: finalCastHash,
      castText: finalCastText,
      authorFid: finalAuthorFid,
      authorUsername: finalAuthorUsername,
      tags: castTags
    });

    console.log('[add-bookmark] ✅ Bookmark saved:', finalCastHash);
    res.json({
      success: true,
      bookmark,
      message: 'Cast saved successfully!'
    });
  } catch (error) {
    console.error('[add-bookmark] ❌ Error:', error.message);
    res.status(500).json({ error: error.message });
  }
});

// ============================================
// USER INFO ENDPOINT
// ============================================
app.get('/api/user-info/:fid', async (req, res) => {
  try {
    const { fid } = req.params;
    const fidNum = parseInt(fid);
    const user = await getUser(fid);
    
    // Fetch extra data from Warpcast (specifically for publicSpamLabel)
    let warpcastExtras = {};
    try {
      const warpResponse = await axios.get(`https://api.warpcast.com/v2/user?fid=${fid}`);
      if (warpResponse.data?.result?.extras) {
        warpcastExtras = warpResponse.data.result.extras;
      }
    } catch (wError) {
      console.warn(`Warpcast API fetch failed for FID ${fid}:`, wError.message);
    }
    
    // Calculate join date and relative time
    const joinDate = getJoinDate(fidNum);
    const joinedDateStr = formatDate(joinDate);
    const relativeTime = getRelativeTime(joinDate);
    
    // Calculate percentage of users joined after
    // Formula: (MAX_FID - UserFID) / MAX_FID * 100
    const percentageAfter = Math.max(0, Math.min(100, ((MAX_FID_ESTIMATE - fidNum) / MAX_FID_ESTIMATE) * 100)).toFixed(1);

    // Extract Spam Label
    // Priority: Warpcast > Neynar
    let spamLabel = null;
    
    // Check Warpcast first (format: "2 (unlikely to engage in spammy behavior)")
    if (warpcastExtras.publicSpamLabel) {
      const match = warpcastExtras.publicSpamLabel.match(/^(\d)/);
      if (match) {
        spamLabel = parseInt(match[1]);
      }
    }
    
    // Fallback to Neynar if not found
    if (spamLabel === null && user) {
      spamLabel = user.publicSpamLabel || user.experimental?.publicSpamLabel || null;
    }

    if (!user) {
      console.warn(`Could not fetch user info for ${fid}`);
      return res.json({
        fid: fidNum,
        username: 'user',
        displayName: 'User',
        pfpUrl: null,
        followerCount: '-',
        followingCount: '-',
        activeStatus: 'unknown',
        joinedDate: joinedDateStr,
        relativeTime: relativeTime,
        percentageAfter: percentageAfter
      });
    }

    res.json({
      fid: user.fid,
      username: user.username,
      displayName: user.display_name,
      pfpUrl: user.pfp_url,
      followerCount: user.follower_count,
      followingCount: user.following_count,
      score: user.score || user.experimental?.neynar_user_score || 0,
      activeStatus: user.active_status,
      verifications: user.verifications,
      profile: user.profile,
      joinedDate: joinedDateStr,
      relativeTime: relativeTime,
      percentageAfter: percentageAfter,
      spamLabel: spamLabel
    });
  } catch (error) {
    console.error('User info error:', error);
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/user-avatar', async (req, res) => {
  try {
    const avatarUrl = typeof req.query.url === 'string' ? req.query.url : null;

    if (!avatarUrl || !/^https?:\/\//i.test(avatarUrl)) {
      return res.sendFile(path.join(__dirname, 'public', 'icon.svg'));
    }

    const avatarResponse = await axios.get(avatarUrl, {
      responseType: 'arraybuffer',
      timeout: 10000,
      maxRedirects: 5,
      headers: {
        'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36',
        'Accept': 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8',
        'Referer': 'https://farmark.vercel.app/'
      }
    });

    res.setHeader('Content-Type', avatarResponse.headers['content-type'] || 'image/jpeg');
    res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=3600');
    res.send(Buffer.from(avatarResponse.data));
  } catch (error) {
    console.warn('Avatar proxy failed:', error.message);
    res.sendFile(path.join(__dirname, 'public', 'icon.svg'));
  }
});

// ============================================
// 3. /api/get-bookmarks
// ============================================
app.get('/api/get-bookmarks', requireMiniAppAuth, async (req, res) => {
  try {
    const { fid, query, tag } = req.query;
    const effectiveFid = ensureAuthorizedFid(req, res, fid, 'fid');

    if (!effectiveFid) {
      return;
    }

    let bookmarks;

    try {
      if (query) {
        // Full-text search
        bookmarks = await sql`
          SELECT * FROM bookmarks
          WHERE user_fid = ${effectiveFid} 
            AND cast_text ILIKE ${'%' + query + '%'}
            AND cast_text IS NOT NULL 
            AND cast_text != '' 
            AND cast_text NOT ILIKE '%not available%'
            AND cast_text NOT LIKE 'Cast'
            AND cast_text NOT LIKE 'Cast...'
            AND author_username IS NOT NULL
            AND author_username != 'unknown'
          ORDER BY saved_at DESC
        `;
      } else if (tag) {
        // Tag filtering
        bookmarks = await sql`
          SELECT * FROM bookmarks
          WHERE user_fid = ${effectiveFid} 
            AND ${tag} = ANY(tags)
            AND cast_text IS NOT NULL 
            AND cast_text != '' 
            AND cast_text NOT ILIKE '%not available%'
            AND cast_text NOT LIKE 'Cast'
            AND cast_text NOT LIKE 'Cast...'
            AND author_username IS NOT NULL
            AND author_username != 'unknown'
          ORDER BY saved_at DESC
        `;
      } else {
        // All bookmarks
        bookmarks = await sql`
          SELECT * FROM bookmarks
          WHERE user_fid = ${effectiveFid}
            AND cast_text IS NOT NULL 
            AND cast_text != '' 
            AND cast_text NOT ILIKE '%not available%'
            AND cast_text NOT LIKE 'Cast'
            AND cast_text NOT LIKE 'Cast...'
            AND author_username IS NOT NULL
            AND author_username != 'unknown'
          ORDER BY saved_at DESC
        `;
      }

      // CRITICAL CHECK: If no bookmarks exist, return empty array
      if (bookmarks.rows.length === 0) {
        console.log(`ℹ️ FID ${effectiveFid} için kayıtlı cast bulunamadı.`);
        return res.json({ bookmarks: [] });
      }

      // ========== DATA FORMAT MAPPING ==========
      // Frontend ve Backend arasında veri formatını uyumlaştır
      // Database columns -> Frontend expected format
      const formattedBookmarks = bookmarks.rows
        .filter((bookmark) => {
          // Completely corrupted bookmarks'ı filtrele
          if (bookmark.author_username === 'unknown' &&
            (!bookmark.cast_hash || bookmark.cast_hash === '0x0' || bookmark.cast_hash === '0x')) {
            console.log(`[get-bookmarks] ❌ Corrupted bookmark filtered: ID ${bookmark.id}`);
            return false;
          }
          return true;
        })
        .map((row) => ({
          // Frontend expected format
          id: row.id,
          hash: row.cast_hash,

          // TEXT MAPPING: Database 'cast_text' -> Frontend 'text'
          text: row.cast_text || 'Content could not be loaded',

          // AUTHOR MAPPING: Database columns -> Frontend 'author' object
          author: {
            username: row.author_username || 'unknown',
            fid: row.author_fid,
            pfp_url: row.author_fid ? `https://client.warpcast.com/v2/avatar?fid=${row.author_fid}` : null,
            display_name: row.author_username || 'Unknown User'
          },

          // Other fields
          timestamp: row.saved_at || row.created_at,
          ai_summary: row.ai_summary,
          tags: row.tags || []
        }));

      console.log(`✅ Sending ${formattedBookmarks.length} bookmarks for ${effectiveFid}.`);

      // Return formatted bookmarks
      res.json({ bookmarks: formattedBookmarks });
    } catch (dbError) {
      console.warn('Database not available:', dbError.message);
      res.json({ bookmarks: [] });
    }
  } catch (error) {
    console.error('Get bookmarks error:', error);
    res.status(500).json({ error: error.message });
  }
});

// ============================================
// 4. /api/pro-command
// ============================================
app.post('/api/pro-command', requireMiniAppAuth, async (req, res) => {
  try {
    const { userFid, castHash, command } = req.body;
    const effectiveUserFid = ensureAuthorizedFid(req, res, userFid, 'userFid');

    if (!effectiveUserFid) {
      return;
    }

    if (!castHash || !command) {
      return res.status(400).json({ error: 'Invalid data' });
    }

    // Check if user is pro
    const userResult = await sql`
      SELECT is_pro_user FROM users WHERE fid = ${effectiveUserFid}
    `;
    const isPro = userResult.rows.length > 0 && userResult.rows[0].is_pro_user;

    // TEMPORARY: Allow 'translate' for everyone, but restrict 'add-summary' to Pro users
    if (command === 'add-summary' && !isPro) {
      return res.status(403).json({ error: 'Not a pro user' });
    }

    if (command === 'add-summary') {
      // Generate AI summary for a single bookmark
      try {
        const bookmark = await sql`
          SELECT * FROM bookmarks
          WHERE user_fid = ${effectiveUserFid} AND cast_hash = ${castHash}
          LIMIT 1
        `;

        if (!bookmark.rows.length) {
          return res.status(404).json({ error: 'Bookmark not found' });
        }

        const castText = bookmark.rows[0].cast_text;
        const startTime = Date.now();

        let summary;
        try {
          summary = await generateSummary([castText]);
        } catch (aiError) {
          console.error('AI generation failed, using fallback:', aiError.message);
          // Fallback: create simple summary
          summary = castText.length > 150
            ? castText.substring(0, 147) + '...'
            : castText;
        }

        const duration = Date.now() - startTime;

        if (summary) {
          // Update bookmark with AI summary
          await sql`
            UPDATE bookmarks
            SET ai_summary = ${summary}
            WHERE user_fid = ${effectiveUserFid} AND cast_hash = ${castHash}
          `;

          // Log command
          await sql`
            INSERT INTO pro_commands (user_fid, command, success, duration_ms)
            VALUES (${effectiveUserFid}, 'add-summary', true, ${duration})
          `;

          return res.json({
            success: true,
            summary,
            message: 'AI summary added to bookmark'
          });
        } else {
          return res.status(503).json({
            error: 'AI service temporarily unavailable',
            retryAfter: 300
          });
        }
      } catch (aiError) {
        console.error('AI summary error:', aiError);
        return res.status(500).json({
          error: 'Failed to generate summary',
          details: aiError.message
        });
      }
    } else if (command === 'translate') {
      // Translate bookmark text to Turkish
      try {
        const bookmark = await sql`
          SELECT * FROM bookmarks
          WHERE user_fid = ${effectiveUserFid} AND cast_hash = ${castHash}
          LIMIT 1
        `;

        if (!bookmark.rows.length) {
          return res.status(404).json({ error: 'Bookmark not found' });
        }

        const castText = bookmark.rows[0].cast_text;
        const startTime = Date.now();

        let translation;
        try {
          translation = await translateToTurkish(castText);
        } catch (translateError) {
          console.error('Translation failed:', translateError.message);
          return res.status(503).json({
            error: 'Translation service temporarily unavailable',
            retryAfter: 300
          });
        }

        const duration = Date.now() - startTime;

        if (translation) {
          // Store translation in a separate field or column
          // For now, we'll create a new field called "turkish_translation"
          // First check if column exists, if not we'll just return the translation
          
          try {
            // Try to update if column exists
            await sql`
              UPDATE bookmarks
              SET turkish_translation = ${translation}
              WHERE user_fid = ${effectiveUserFid} AND cast_hash = ${castHash}
            `;
          } catch (colError) {
            // Column might not exist yet, that's ok - we still return the translation
            console.warn('Turkish translation column update failed (column may not exist yet):', colError.message);
          }

          // Log command
          await sql`
            INSERT INTO pro_commands (user_fid, command, success, duration_ms)
            VALUES (${effectiveUserFid}, 'translate', true, ${duration})
          `;

          return res.json({
            success: true,
            translation,
            message: 'Text translated to Turkish'
          });
        } else {
          return res.status(503).json({
            error: 'Translation service temporarily unavailable',
            retryAfter: 300
          });
        }
      } catch (translateError) {
        console.error('Translation error:', translateError);
        return res.status(500).json({
          error: 'Failed to translate text',
          details: translateError.message
        });
      }
    } else if (command === 'summarize') {
      // Check rate limit first
      const todaysSummaries = await sql`
        SELECT COUNT(*) as count
        FROM pro_commands
        WHERE command = 'summarize'
        AND created_at > NOW() - INTERVAL '24 hours'
      `;

      const used = todaysSummaries.rows[0]?.count || 0;
      const alert = await alertSystem.checkRateLimit(used, 60);

      // If at hard limit, deny request
      if (alert?.level === 'CRITICAL' && alert?.threshold === 100) {
        return res.status(429).json({
          error: 'Daily rate limit exceeded. Limit resets at 00:00 UTC.',
          retryAfter: 86400,
          retry: true,
          gemini_limit_info: `${used}/60 requests used today`
        });
      }

      // Check cache first
      const cachedSummary = summaryCache.get(effectiveUserFid);
      if (cachedSummary) {
        console.log(`[CACHE HIT] Returning cached summary for user ${effectiveUserFid}`);
        return res.json({
          success: true,
          summary: cachedSummary.summary,
          message: 'Summary (from cache)',
          cached: true,
          cached_at: cachedSummary.cached_at
        });
      }

      // Get all casts from library and summarize
      const bookmarks = await sql`
        SELECT cast_text FROM bookmarks
        WHERE user_fid = ${effectiveUserFid}
        LIMIT 10
      `;

      const texts = bookmarks.rows.map(b => b.cast_text);
      const startTime = Date.now();
      let success = false;

      try {
        // generateSummary now handles retries internally
        const summary = await generateSummary(texts);
        const duration = Date.now() - startTime;

        if (summary) {
          // Cache the summary
          summaryCache.set(effectiveUserFid, {
            summary,
            castCount: texts.length,
            cached_at: new Date().toISOString()
          });

          // Publish summary cast
          await publishCast(`📚 Library Summary:\n\n${summary}`);

          // Log successful command
          await sql`
            INSERT INTO pro_commands (user_fid, command, success, duration_ms)
            VALUES (${effectiveUserFid}, 'summarize', true, ${duration})
          `;

          success = true;
          res.json({
            success: true,
            summary,
            message: 'Summary published successfully',
            cached: false
          });
        } else {
          // Summary generation failed after retries
          const duration = Date.now() - startTime;
          await sql`
            INSERT INTO pro_commands (user_fid, command, success, duration_ms)
            VALUES (${effectiveUserFid}, 'summarize', false, ${duration})
          `;

          res.status(503).json({
            error: 'AI service temporarily unavailable. Please try again in a few minutes.',
            retryAfter: 300,
            retry: true
          });
        }
      } catch (aiError) {
        // Handle unexpected AI errors
        const duration = Date.now() - startTime;
        await sql`
          INSERT INTO pro_commands (user_fid, command, success, duration_ms)
          VALUES (${effectiveUserFid}, 'summarize', false, ${duration})
        `;

        console.error('AI error in pro-command:', aiError.message);

        if (aiError.message.includes('timeout')) {
          res.status(504).json({
            error: 'Summary generation timed out. Please try again.',
            retryAfter: 60,
            retry: true
          });
        } else {
          res.status(500).json({
            error: 'Failed to generate summary',
            details: aiError.message
          });
        }
      }
    } else {
      res.status(400).json({ error: 'Unknown command' });
    }
  } catch (error) {
    console.error('Pro command error:', error);
    res.status(500).json({ error: error.message });
  }
});

// ============================================
// Analytics endpoint (for monitoring)
// ============================================
app.get('/api/analytics', requireAdminKey, async (req, res) => {
  try {
    // Get cache stats
    const cacheStats = summaryCache.getStats();

    // Get bookmark stats
    const bookmarkStats = await sql`
      SELECT 
        COUNT(*) as total_bookmarks,
        COUNT(DISTINCT user_fid) as total_users,
        COUNT(DISTINCT tags) as total_tags
      FROM bookmarks
    `;

    // Get Pro feature usage (summaries)
    const proStats = await sql`
      SELECT 
        COUNT(*) as total_summaries,
        COUNT(DISTINCT user_fid) as pro_users
      FROM pro_commands
      WHERE command = 'summarize'
      AND created_at > NOW() - INTERVAL '24 hours'
    `;

    // Get notification queue status
    const queueStats = await sql`
      SELECT 
        COUNT(*) FILTER (WHERE status = 'pending') as pending,
        COUNT(*) FILTER (WHERE status = 'sent') as sent,
        COUNT(*) as total
      FROM notification_queue
    `;

    // Get daily active users (last 7 days)
    const dailyActive = await sql`
      SELECT 
        DATE(saved_at) as day,
        COUNT(DISTINCT user_fid) as active_users,
        COUNT(*) as bookmarks_count
      FROM bookmarks
      WHERE saved_at > NOW() - INTERVAL '7 days'
      GROUP BY DATE(saved_at)
      ORDER BY day DESC
    `;

    res.json({
      timestamp: new Date().toISOString(),
      cache: cacheStats,
      bookmarks: bookmarkStats[0] || {},
      pro_usage: proStats[0] || { total_summaries: 0, pro_users: 0 },
      queue: queueStats[0] || {},
      daily_active: dailyActive || [],
      limits: {
        gemini_free_daily: 60,
        gemini_rpm: 2,
        cache_ttl_hours: 24,
        neynar_monthly: 'check docs'
      }
    });
  } catch (error) {
    console.error('Analytics error:', error);
    res.status(500).json({ error: error.message });
  }
});

// ============================================
// Cache status endpoint
// ============================================
app.get('/api/cache/stats', requireAdminKey, async (req, res) => {
  try {
    res.json({
      timestamp: new Date().toISOString(),
      cache: summaryCache.getStats()
    });
  } catch (error) {
    console.error('Cache stats error:', error);
    res.status(500).json({ error: error.message });
  }
});

// ============================================
// Cache control endpoint
// ============================================
app.post('/api/cache/clear', requireAdminKey, async (req, res) => {
  try {
    const action = req.body.action || 'clear';

    if (action === 'clear') {
      summaryCache.clear();
      res.json({ success: true, message: 'Cache cleared' });
    } else if (action === 'clearExpired') {
      summaryCache.clearExpired();
      res.json({ success: true, message: 'Expired entries cleared' });
    } else {
      res.status(400).json({ error: 'Unknown action' });
    }
  } catch (error) {
    console.error('Cache control error:', error);
    res.status(500).json({ error: error.message });
  }
});

// ============================================
// Alert endpoints
// ============================================
app.get('/api/alerts/history', requireAdminKey, async (req, res) => {
  try {
    const hours = parseInt(req.query.hours) || 24;

    const history = await alertSystem.getAlertHistory(hours);
    res.json({
      timestamp: new Date().toISOString(),
      period_hours: hours,
      alerts: history
    });
  } catch (error) {
    console.error('Alert history error:', error);
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/alerts/quota/:userFid', requireAdminKey, async (req, res) => {
  try {
    const userFid = parseInt(req.params.userFid);
    const quota = parseInt(req.query.quota) || 30; // Monthly quota

    const quotaStatus = await alertSystem.checkUserQuota(userFid, quota);
    res.json(quotaStatus);
  } catch (error) {
    console.error('Quota check error:', error);
    res.status(500).json({ error: error.message });
  }
});

// ============================================
// Health check
// ============================================
app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

// ============================================
// PRO NFT ENDPOINTS
// ============================================

/**
 * Get NFT mint info
 */
app.get('/api/nft/mint-info', async (req, res) => {
  try {
    const price = await getMintPrice();

    res.json({
      contractAddress: process.env.PRO_NFT_CONTRACT_ADDRESS,
      network: 'Base Mainnet',
      chainId: 8453,
      mintPrice: price,
      explorerUrl: `https://basescan.org/address/${process.env.PRO_NFT_CONTRACT_ADDRESS}`
    });
  } catch (error) {
    console.error('Error getting mint info:', error);
    res.status(500).json({ error: 'Failed to get mint info' });
  }
});

/**
 * Verify mint transaction and update user's Pro status
 */
app.post('/api/nft/verify-mint', requireMiniAppAuth, async (req, res) => {
  try {
    const { txHash, fid } = req.body;
    const effectiveFid = ensureAuthorizedFid(req, res, fid, 'fid');

    if (!effectiveFid) {
      return;
    }

    if (!txHash) {
      return res.status(400).json({ error: 'txHash required' });
    }

    // Verify the transaction
    const verification = await verifyMintTransaction(txHash);

    if (!verification.success) {
      return res.status(400).json({ error: 'Transaction verification failed' });
    }

    // Check if the FID matches
    if (verification.fid !== effectiveFid) {
      return res.status(400).json({ error: 'FID mismatch' });
    }

    // Update user's Pro status in database
    await sql`
      INSERT INTO users (fid, is_pro_user, created_at)
      VALUES (${effectiveFid}, true, NOW())
      ON CONFLICT (fid) 
      DO UPDATE SET is_pro_user = true
    `;

    // Record the mint in pro_users table
    await upsertProUserRecord(
      effectiveFid,
      verification.tokenId,
      txHash,
      verification.minter
    );

    console.log(`✅ Pro NFT verified for FID ${effectiveFid}, Token ID ${verification.tokenId}`);

    res.json({
      success: true,
      message: 'Pro membership activated!',
      tokenId: verification.tokenId,
      minter: verification.minter
    });
  } catch (error) {
    console.error('Error verifying mint:', error);
    res.status(500).json({
      error: 'Failed to verify mint',
      details: error.message,
      stack: process.env.NODE_ENV === 'development' ? error.stack : undefined
    });
  }
});

/**
 * Check if a user has Pro access
 */
app.get('/api/nft/check-pro/:fid', async (req, res) => {
  try {
    const { fid } = req.params;

    // Check database first (faster)
    const userResult = await sql`
      SELECT is_pro_user FROM users WHERE fid = ${fid}
    `;

    let isPro = userResult.rows.length > 0 && userResult.rows[0].is_pro_user;
    let source = 'database';

    // If not Pro in database, check if they own the NFT (Lazy Sync)
    if (!isPro) {
      // console.log(`📋 FID ${fid} not Pro in database, checking on-chain...`);
      
      const onChainStatus = await checkProStatusOnChain(fid);
      
      if (onChainStatus.isPro) {
        console.log(`✅ Found on-chain Pro status for FID ${fid}. Syncing database...`);
        const recoveredTxHash = onChainStatus.txHash || `onchain-recovery-token-${onChainStatus.tokenId}`;
        
        // Update user's Pro status
        await sql`
          INSERT INTO users (fid, is_pro_user, created_at)
          VALUES (${fid}, true, NOW())
          ON CONFLICT (fid) 
          DO UPDATE SET is_pro_user = true
        `;

        // Record in pro_users table
        await upsertProUserRecord(
          fid,
          onChainStatus.tokenId,
          recoveredTxHash,
          onChainStatus.minter
        );
        
        isPro = true;
        source = 'blockchain_sync';
      }
    }

    res.json({
      fid: parseInt(fid),
      isPro,
      source
    });
  } catch (error) {
    console.error('Error checking Pro status:', error);
    res.status(500).json({ error: 'Failed to check Pro status' });
  }
});

/**
 * Check Pro status by wallet address
 */
app.get('/api/nft/check-wallet/:address', async (req, res) => {
  try {
    const { address } = req.params;

    const hasPro = await hasProNFT(address);
    const fid = hasPro ? await getFidFromWallet(address) : null;

    res.json({
      walletAddress: address,
      hasProNFT: hasPro,
      fid
    });
  } catch (error) {
    console.error('Error checking wallet:', error);
    res.status(500).json({ error: 'Failed to check wallet' });
  }
});

/**
 * Webhook listener for NFT mint events
 * This endpoint receives blockchain events from Alchemy/Infura
 * and automatically activates Pro membership
 */
app.post('/api/nft/webhook', requireWebhookSecret, async (req, res) => {
  try {
    console.log('🔔 NFT Webhook received:', JSON.stringify(req.body, null, 2));

    const { event } = req.body;
    const MINT_EVENT_SIG = '0xc191d4a8fcecb3e191d546e456348350fdbed74fec3f610d9192dcaf955b02c9';

    // Alchemy webhook format
    if (event && event.activity) {
      const activities = Array.isArray(event.activity) ? event.activity : [event.activity];

      for (const activity of activities) {
        // Check if this is a ProAccessMinted event
        if (activity.log && activity.log.topics && activity.log.topics[0]) {
          const eventSignature = activity.log.topics[0];

          if (eventSignature !== MINT_EVENT_SIG) {
            continue;
          }

          // Parse the event data
          let minter, fid, tokenId;

          if (activity.log.decoded) {
            // If Alchemy decoded it for us
            ({ minter, fid, tokenId } = activity.log.decoded);
          } else if (activity.log.topics && activity.log.topics.length >= 3) {
            // Manual parsing if not decoded
            // topics[0] = signature
            // topics[1] = minter (address)
            // topics[2] = fid (uint256)
            // data = tokenId (uint256)
            
            minter = '0x' + activity.log.topics[1].slice(26);
            fid = parseInt(activity.log.topics[2], 16);
            tokenId = parseInt(activity.log.data, 16);
          }

          if (fid) {
            console.log(`✅ NFT Mint detected: FID ${fid}, Token ${tokenId}, Minter ${minter}`);

            // Update user's Pro status
            await sql`
              INSERT INTO users (fid, is_pro_user, created_at)
              VALUES (${fid}, true, NOW())
              ON CONFLICT (fid) 
              DO UPDATE SET is_pro_user = true
            `;

            // Record in pro_users table
            await upsertProUserRecord(
              fid,
              tokenId,
              activity.hash,
              minter
            );

            console.log(`🎉 Pro membership auto-activated for FID ${fid}`);
          }
        }
      }
    }

    // Infura webhook format
    else if (req.body.logs) {
      for (const log of req.body.logs) {
        // Parse ProAccessMinted event
        if (log.topics && log.topics.length >= 3 && log.topics[0] === MINT_EVENT_SIG) {
          // topics[0] = event signature
          // topics[1] = indexed minter address
          // topics[2] = indexed fid
          // data = tokenId

          const minter = '0x' + log.topics[1].slice(26); // Remove padding
          const fid = parseInt(log.topics[2], 16);
          const tokenId = parseInt(log.data, 16);

          console.log(`✅ NFT Mint detected: FID ${fid}, Token ${tokenId}, Minter ${minter}`);

          // Update database
          await sql`
            INSERT INTO users (fid, is_pro_user, created_at)
            VALUES (${fid}, true, NOW())
            ON CONFLICT (fid) 
            DO UPDATE SET is_pro_user = true
          `;

          await upsertProUserRecord(
            fid,
            tokenId,
            log.transactionHash,
            minter
          );

          console.log(`🎉 Pro membership auto-activated for FID ${fid}`);
        }
      }
    }

    res.json({ success: true, message: 'Webhook processed' });
  } catch (error) {
    console.error('❌ Webhook error:', error);
    // Return 200 to prevent webhook retries
    res.status(200).json({ error: error.message });
  }
});

/**
 * Debug endpoint - check Pro status directly
 */
app.get('/api/debug/check-pro/:fid', requireAdminKey, async (req, res) => {
  try {
    const { fid } = req.params;
    
    const result = await sql`
      SELECT fid, is_pro_user FROM users WHERE fid = ${fid}
    `;
    
    const isPro = result.rows.length > 0 && result.rows[0].is_pro_user;
    
    res.json({
      fid: parseInt(fid),
      isPro,
      dbRows: result.rows,
      message: isPro ? 'User is Pro' : 'User is not Pro'
    });
  } catch (error) {
    console.error('Debug error:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * Manual Pro activation endpoint (for testing and initial setup)
 * POST /api/pro/activate?fid=123
 * 
 * This endpoint is used for:
 * 1. Testing Pro functionality without minting real NFT
 * 2. Manual activation if webhook fails
 * 3. Initial setup for existing NFT holders
 * 
 * Once Infura webhook is configured, this won't be needed for production.
 * 
 * INFURA WEBHOOK SETUP:
 * 1. Go to https://dashboard.infura.io/
 * 2. Create Infura API key for your project
 * 3. Set up webhook listener for contract: 0x{PRO_ACCESS_NFT_CONTRACT}
 * 4. Event: ProAccessMinted (or use all events)
 * 5. Post URL: https://farmark.vercel.app/api/nft/webhook
 * 6. The webhook will automatically activate Pro membership when NFT is minted
 */
app.post('/api/pro/activate', requireAdminKey, async (req, res) => {
  try {
    const fid = req.query.fid || req.body.fid;

    if (!fid) {
      return res.status(400).json({ error: 'FID required' });
    }

    // Activate Pro membership
    await sql`
      INSERT INTO users (fid, is_pro_user, created_at)
      VALUES (${fid}, true, NOW())
      ON CONFLICT (fid) 
      DO UPDATE SET is_pro_user = true
    `;

    console.log(`✅ Pro membership activated for FID ${fid} via manual endpoint`);

    res.json({
      success: true,
      message: `Pro membership activated for FID ${fid}`,
      isPro: true
    });
  } catch (error) {
    console.error('Error activating Pro:', error);
    res.status(500).json({ error: 'Failed to activate Pro membership' });
  }
});

/**
 * NFT Metadata endpoint (for OpenSea, etc.)
 */
app.get('/api/nft-metadata/:tokenId', async (req, res) => {
  try {
    const { tokenId } = req.params;

    res.json({
      name: `Farcaster Assistant Pro #${tokenId}`,
      description: 'Pro membership for Farcaster Assistant Bot. Unlock AI summaries, advanced search, and priority support.',
      image: `${req.protocol}://${req.get('host')}/api/nft-image/${tokenId}`,
      external_url: `${req.protocol}://${req.get('host')}`,
      attributes: [
        {
          trait_type: 'Membership',
          value: 'Pro'
        },
        {
          trait_type: 'Token ID',
          value: tokenId
        }
      ]
    });
  } catch (error) {
    console.error('Error generating metadata:', error);
    res.status(500).json({ error: 'Failed to generate metadata' });
  }
});

/**
 * NFT Image endpoint (returns SVG)
 */
app.get('/api/nft-image/:tokenId', (req, res) => {
  const { tokenId } = req.params;

  const svg = `
    <svg width="500" height="500" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="grad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" style="stop-color:#667eea;stop-opacity:1" />
          <stop offset="100%" style="stop-color:#764ba2;stop-opacity:1" />
        </linearGradient>
        <linearGradient id="shimmer" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" style="stop-color:rgba(255,255,255,0);stop-opacity:0" />
          <stop offset="50%" style="stop-color:rgba(255,255,255,0.3);stop-opacity:1" />
          <stop offset="100%" style="stop-color:rgba(255,255,255,0);stop-opacity:0" />
          <animate attributeName="x1" values="-100%;200%" dur="3s" repeatCount="indefinite" />
          <animate attributeName="x2" values="0%;300%" dur="3s" repeatCount="indefinite" />
        </linearGradient>
      </defs>
      
      <!-- Background -->
      <rect width="500" height="500" fill="url(#grad)"/>
      
      <!-- Pattern overlay -->
      <circle cx="100" cy="100" r="150" fill="rgba(255,255,255,0.05)"/>
      <circle cx="400" cy="400" r="180" fill="rgba(255,255,255,0.05)"/>
      
      <!-- Shimmer effect -->
      <rect width="500" height="500" fill="url(#shimmer)"/>
      
      <!-- Main icon -->
      <text x="50%" y="35%" text-anchor="middle" font-family="Arial, sans-serif" font-size="80" fill="white">
        📚
      </text>
      
      <!-- PRO badge -->
      <rect x="180" y="210" width="140" height="50" rx="25" fill="rgba(255,215,0,0.3)" stroke="#ffd700" stroke-width="2"/>
      <text x="50%" y="245" text-anchor="middle" font-family="Arial, sans-serif" font-size="32" fill="#ffd700" font-weight="bold">
        PRO
      </text>
      
      <!-- Title -->
      <text x="50%" y="310" text-anchor="middle" font-family="Arial, sans-serif" font-size="28" fill="white" font-weight="600">
        Farcaster Assistant
      </text>
      
      <!-- Features -->
      <text x="50%" y="350" text-anchor="middle" font-family="Arial, sans-serif" font-size="16" fill="white" opacity="0.8">
        ✨ AI Summaries • 📊 Analytics • 🔍 Search
      </text>
      
      <!-- Token ID -->
      <rect x="150" y="390" width="200" height="40" rx="20" fill="rgba(0,0,0,0.3)"/>
      <text x="50%" y="418" text-anchor="middle" font-family="Arial, sans-serif" font-size="20" fill="white" opacity="0.9">
        Token #${tokenId}
      </text>
      
      <!-- Border -->
      <rect x="10" y="10" width="480" height="480" rx="20" fill="none" stroke="rgba(255,255,255,0.2)" stroke-width="2"/>
    </svg>
  `;

  res.setHeader('Content-Type', 'image/svg+xml');
  res.send(svg);
});

// ============================================
// PRO FEATURES
// ============================================

/**
 * PRO: Generate AI summary of user's bookmarks
 */
app.post('/api/pro/summarize-bookmarks', requireMiniAppAuth, requirePro, async (req, res) => {
  try {
    const { period = 'week' } = req.body;
    const effectiveFid = req.userFid || req.authenticatedFid;

    // Get user's recent bookmarks
    let bookmarks;

    if (period === 'day') {
      bookmarks = await sql`
        SELECT cast_text, cast_hash, author_username, saved_at, tags
        FROM bookmarks
        WHERE user_fid = ${effectiveFid}
        AND saved_at >= NOW() - INTERVAL '1 day'
        ORDER BY saved_at DESC
        LIMIT 50
      `;
    } else if (period === 'month') {
      bookmarks = await sql`
        SELECT cast_text, cast_hash, author_username, saved_at, tags
        FROM bookmarks
        WHERE user_fid = ${effectiveFid}
        AND saved_at >= NOW() - INTERVAL '30 days'
        ORDER BY saved_at DESC
        LIMIT 50
      `;
    } else {
      bookmarks = await sql`
        SELECT cast_text, cast_hash, author_username, saved_at, tags
        FROM bookmarks
        WHERE user_fid = ${effectiveFid}
        AND saved_at >= NOW() - INTERVAL '7 days'
        ORDER BY saved_at DESC
        LIMIT 50
      `;
    }

    if (bookmarks.rows.length === 0) {
      return res.json({
        summary: 'No bookmarks found in this period.',
        period,
        count: 0
      });
    }

    // Generate AI summary
    const castsText = bookmarks.rows
      .map((b, i) => `${i + 1}. @${b.author_username}: ${b.cast_text}`)
      .join('\n\n');

    const prompt = `Summarize these ${period}ly bookmarked casts. Identify main themes, key insights, and trending topics:\n\n${castsText}`;

    const summary = await generateSummary(prompt);

    res.json({
      summary,
      period,
      count: bookmarks.rows.length,
      generatedAt: new Date().toISOString()
    });
  } catch (error) {
    console.error('Error generating bookmark summary:', error);
    res.status(500).json({ error: 'Failed to generate summary' });
  }
});

/**
 * PRO: Advanced search with AI-powered insights
 */
app.get('/api/pro/search-advanced', requireMiniAppAuth, requirePro, async (req, res) => {
  try {
    const { query, limit = 20 } = req.query;
    const effectiveFid = req.userFid || req.authenticatedFid;

    // Search bookmarks with full-text search
    const results = await sql`
      SELECT 
        cast_hash,
        cast_text,
        author_username,
        saved_at,
        tags,
        ts_rank(
          to_tsvector('english', cast_text),
          plainto_tsquery('english', ${query})
        ) as relevance
      FROM bookmarks
      WHERE user_fid = ${effectiveFid}
      AND to_tsvector('english', cast_text) @@ plainto_tsquery('english', ${query})
      ORDER BY relevance DESC, saved_at DESC
      LIMIT ${limit}
    `;

    res.json({
      query,
      results: results.rows,
      count: results.rows.length
    });
  } catch (error) {
    console.error('Error in advanced search:', error);
    // Fallback to simple LIKE search
    const results = await sql`
      SELECT cast_hash, cast_text, author_username, saved_at, tags
      FROM bookmarks
      WHERE user_fid = ${req.userFid || req.authenticatedFid}
      AND cast_text ILIKE ${'%' + req.query.query + '%'}
      ORDER BY saved_at DESC
      LIMIT ${req.query.limit || 20}
    `;

    res.json({
      query: req.query.query,
      results: results.rows,
      count: results.rows.length,
      fallback: true
    });
  }
});

/**
 * PRO: Export bookmarks as JSON/CSV
 */
/**
 * Test export endpoint (without middleware)
 */
app.get('/api/test-export/:fid', requireAdminKey, async (req, res) => {
  try {
    const { fid } = req.params;
    const { format = 'json' } = req.query;

    // Direct DB query WITHOUT middleware
    const userResult = await sql`
      SELECT is_pro_user FROM users WHERE fid = ${fid}
    `;
    
    const isPro = userResult.rows.length > 0 && userResult.rows[0].is_pro_user;
    
    console.log(`[test-export] FID ${fid}, isPro=${isPro}`);

    if (!isPro) {
      return res.status(403).json({ 
        error: 'Pro membership required',
        isPro: false,
        message: 'You must be Pro to export'
      });
    }

    // User is Pro, return bookmarks
    const bookmarks = await sql`
      SELECT 
        cast_hash,
        cast_text,
        author_username,
        author_fid,
        saved_at,
        tags
      FROM bookmarks
      WHERE user_fid = ${fid}
      ORDER BY saved_at DESC
    `;

    res.json({
      fid: parseInt(fid),
      isPro: true,
      count: bookmarks.rows.length,
      bookmarks: bookmarks.rows
    });
  } catch (error) {
    console.error('Test export error:', error);
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/pro/export-bookmarks', requireMiniAppAuth, checkPro, async (req, res) => {
  try {
    const { format = 'json' } = req.query;
    const effectiveFid = req.userFid || req.authenticatedFid;

    console.log(`[export] FID: ${effectiveFid}, req.isPro: ${req.isPro}, req.userFid: ${req.userFid}`);

    // Check Pro status (middleware already did this, just verify)
    if (!req.isPro) {
      console.log(`[export] FID ${effectiveFid} is NOT Pro, returning 403`);
      return res.status(403).json({ 
        error: 'Pro membership required',
        message: 'Export requires Pro membership. Mint a Pro NFT to unlock this feature.',
        isPro: false
      });
    }

    console.log(`[export] FID ${effectiveFid} IS Pro, proceeding with export`);

    const bookmarks = await sql`
      SELECT 
        cast_hash,
        cast_text,
        author_username,
        author_fid,
        saved_at,
        tags
      FROM bookmarks
      WHERE user_fid = ${effectiveFid}
      ORDER BY saved_at DESC
    `;

    if (format === 'csv') {
      // Generate CSV
      const csv = [
        'Cast Hash,Text,Author,Author FID,Saved At,Tags',
        ...bookmarks.rows.map(b =>
          `"${b.cast_hash}","${b.cast_text.replace(/"/g, '""')}","${b.author_username}",${b.author_fid},"${b.saved_at}","${(b.tags || []).join(', ')}"`
        )
      ].join('\n');

      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="bookmarks-${effectiveFid}-${Date.now()}.csv"`);
      res.send(csv);
    } else {
      // JSON format - Force download
      const jsonData = JSON.stringify({
        fid: parseInt(effectiveFid, 10),
        exportedAt: new Date().toISOString(),
        count: bookmarks.rows.length,
        bookmarks: bookmarks.rows
      }, null, 2);

      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Content-Disposition', `attachment; filename="bookmarks-${effectiveFid}-${Date.now()}.json"`);
      res.send(jsonData);
    }
  } catch (error) {
    console.error('Error exporting bookmarks:', error);
    res.status(500).json({ error: 'Failed to export bookmarks' });
  }
});

// ============================================
// UPDATE BOOKMARK TAGS
// ============================================
app.patch('/api/bookmark/:bookmarkId/tags', requireMiniAppAuth, async (req, res) => {
  try {
    const { bookmarkId } = req.params;
    const { tags } = req.body;
    const authenticatedFid = getAuthenticatedFid(req);

    if (!bookmarkId) return res.status(400).json({ error: 'Bookmark ID required' });
    if (!Array.isArray(tags)) return res.status(400).json({ error: 'tags must be an array' });
    if (!authenticatedFid) return res.status(401).json({ error: 'Mini App authentication required' });

    const cleanTags = tags.map(t => t.trim().replace(/^#+/, '')).filter(Boolean);

    const result = await sql`
      UPDATE bookmarks
      SET tags = ${cleanTags}
      WHERE id = ${bookmarkId} AND user_fid = ${authenticatedFid}
      RETURNING id, tags
    `;

    if (result.rows.length === 0) return res.status(404).json({ error: 'Bookmark not found' });

    res.json({ success: true, tags: result.rows[0].tags });
  } catch (error) {
    console.error('[update-tags] Error:', error.message);
    res.status(500).json({ error: error.message });
  }
});

// ============================================
// DELETE BOOKMARK
// ============================================
app.delete('/api/delete-bookmark/:bookmarkId', requireMiniAppAuth, async (req, res) => {
  try {
    const { bookmarkId } = req.params;
    const authenticatedFid = getAuthenticatedFid(req);

    if (!bookmarkId) {
      return res.status(400).json({ error: 'Bookmark ID required' });
    }

    if (!authenticatedFid) {
      return res.status(401).json({ error: 'Mini App authentication required' });
    }

    // Delete bookmark
    const result = await sql`
      DELETE FROM bookmarks
      WHERE id = ${bookmarkId} AND user_fid = ${authenticatedFid}
      RETURNING id
    `;

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Bookmark not found' });
    }

    console.log('[delete-bookmark] ✅ Bookmark deleted:', bookmarkId);
    res.json({ success: true, message: 'Bookmark deleted' });
  } catch (error) {
    console.error('[delete-bookmark] ❌ Error:', error.message);
    res.status(500).json({ error: error.message });
  }
});

/**
 * PRO: Get bookmark analytics/stats
 */
app.get('/api/pro/analytics', requireMiniAppAuth, requirePro, async (req, res) => {
  try {
    const fid = req.userFid || req.authenticatedFid;

    // Get various stats
    const [totalBookmarks, recentBookmarks, topAuthors, topTags] = await Promise.all([
      // Total bookmarks
      sql`SELECT COUNT(*) as count FROM bookmarks WHERE user_fid = ${fid}`,

      // Last 7 days
      sql`
        SELECT COUNT(*) as count 
        FROM bookmarks 
        WHERE user_fid = ${fid} 
        AND saved_at >= NOW() - INTERVAL '7 days'
      `,

      // Top authors
      sql`
        SELECT author_username, COUNT(*) as count
        FROM bookmarks
        WHERE user_fid = ${fid}
        GROUP BY author_username
        ORDER BY count DESC
        LIMIT 10
      `,

      // Top tags
      sql`
        SELECT unnest(tags) as tag, COUNT(*) as count
        FROM bookmarks
        WHERE user_fid = ${fid} AND tags IS NOT NULL
        GROUP BY tag
        ORDER BY count DESC
        LIMIT 10
      `
    ]);

    res.json({
      total: parseInt(totalBookmarks.rows[0].count),
      last7Days: parseInt(recentBookmarks.rows[0].count),
      topAuthors: topAuthors.rows,
      topTags: topTags.rows
    });
  } catch (error) {
    console.error('Error getting analytics:', error);
    res.status(500).json({ error: 'Failed to get analytics' });
  }
});

// ============================================
// Start server
// ============================================
async function startServer() {
   try {
    await initializeDatabase();
    // await alertSystem.initializeAlertTable();
    app.listen(PORT, () => {
      console.log(`🚀 Server running on port ${PORT}`);
    });
  } catch (error) {
    // ⚠️ Database unavailable - continue with mock data mode for testing
    console.warn('⚠️  Database initialization failed, running in mock data mode');
    console.warn('Error details:', error.message);

    app.listen(PORT, () => {
      console.log(`🚀 Server running on port ${PORT} (MOCK MODE - NO DATABASE)`);
    });
  }
}

startServer();

module.exports = app;
