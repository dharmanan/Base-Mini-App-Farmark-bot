const axios = require('axios');

// Clean API key (remove quotes and whitespace)
const NEYNAR_API_KEY = process.env.NEYNAR_API_KEY 
  ? process.env.NEYNAR_API_KEY.trim().replace(/^["']|["']$/g, '') 
  : '';

const NEYNAR_BASE_URL = 'https://api.neynar.com/v2';

// Helper: Log detailed error info
function logApiError(functionName, error) {
  const statusCode = error.response?.status;
  const message = error.response?.data?.message || error.message;
  const rateLimitRemaining = error.response?.headers?.['x-ratelimit-remaining'];
  const rateLimitReset = error.response?.headers?.['x-ratelimit-reset'];

  console.error(`[${functionName}] Status: ${statusCode}, Message: ${message}`);
  if (rateLimitRemaining !== undefined) {
    console.warn(`[${functionName}] Rate limit remaining: ${rateLimitRemaining}`);
  }
  if (rateLimitReset !== undefined) {
    const resetTime = new Date(rateLimitReset * 1000).toISOString();
    console.warn(`[${functionName}] Rate limit resets at: ${resetTime}`);
  }
}

// Get user information
async function getUser(fid) {
  try {
    // Use bulk endpoint which is available on Free tier
    const response = await axios.get(`${NEYNAR_BASE_URL}/farcaster/user/bulk`, {
      params: { fids: fid },
      headers: { 'x-api-key': NEYNAR_API_KEY },
      timeout: 5000 // 5 second timeout
    });
    return response.data.users?.[0] || null;
  } catch (error) {
    logApiError('getUser', error);
    return null;
  }
}

// Get cast information
async function getCast(castHash) {
  try {
    console.log('[getCast] Input:', castHash);

    // If castHash looks like a full URL, use it directly
    if (castHash && castHash.startsWith('http')) {
      console.log('[getCast] Using URL type for:', castHash.substring(0, 50));

      const url = `${NEYNAR_BASE_URL}/farcaster/cast?identifier=${encodeURIComponent(castHash)}&type=url`;
      console.log('[getCast] Fetching:', url.substring(0, 100));

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5000);

      try {
        const response = await fetch(url, {
          headers: { 'x-api-key': NEYNAR_API_KEY },
          signal: controller.signal
        });
        clearTimeout(timeoutId);

        console.log('[getCast] Response status:', response.status);
        if (!response.ok) {
          console.warn('[getCast] HTTP error:', response.status);
          return null;
        }

        const data = await response.json();
        const cast = data?.cast;

        if (cast) {
          console.log('[getCast] ✅ Got cast:', cast.hash);
          return cast;
        }

        console.warn('[getCast] ⚠️ Response has no cast field');
        return null;
      } catch (fetchError) {
        clearTimeout(timeoutId);
        console.error('[getCast] Fetch error:', fetchError.message);
        return null;
      }
    }

    // Try with hash type for full hashes
    console.log('[getCast] Using hash type for:', castHash);

    const url = `${NEYNAR_BASE_URL}/farcaster/cast?identifier=${encodeURIComponent(castHash)}&type=hash`;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);

    try {
      const response = await fetch(url, {
        headers: { 'x-api-key': NEYNAR_API_KEY },
        signal: controller.signal
      });
      clearTimeout(timeoutId);

      if (!response.ok) {
        console.warn('[getCast] Hash lookup failed, status:', response.status);
        return null;
      }

      const data = await response.json();
      const cast = data?.cast;

      if (cast) {
        console.log('[getCast] ✅ Hash lookup success');
        return cast;
      }

      console.warn('[getCast] ⚠️ Hash response missing cast data');
      return null;
    } catch (fetchError) {
      clearTimeout(timeoutId);
      console.error('[getCast] Hash fetch error:', fetchError.message);
      return null;
    }
  } catch (error) {
    console.error('[getCast] Error:', error.response?.status, error.response?.data?.message || error.message);
    logApiError('getCast', error);
    return null;
  }
}

// Fetch bulk cast information
async function fetchBulkCasts(castHashes) {
  try {
    // CRITICAL CHECK: Don't call API if list is empty
    if (!castHashes || castHashes.length === 0) {
      console.log('[fetchBulkCasts] Empty cast list provided, returning empty array');
      return [];
    }

    const response = await axios.post(`${NEYNAR_BASE_URL}/farcaster/casts`, {
      casts: castHashes.map(hash => ({ hash, type: 'hash' }))
    }, {
      headers: { 'x-api-key': NEYNAR_API_KEY },
      timeout: 10000 // 10 second timeout for bulk operations
    });

    // Neynar v2 returns data in response.data.result.casts
    if (response.data.result && response.data.result.casts) {
      return response.data.result.casts;
    }

    // Fallback for other response formats
    return response.data.casts || [];
  } catch (error) {
    logApiError('fetchBulkCasts', error);
    return [];
  }
}

// Send direct message
async function sendDirectMessage(recipientFid, message) {
  try {
    const response = await axios.post(`${NEYNAR_BASE_URL}/farcaster/dm`, {
      recipient_fid: recipientFid,
      message
    }, {
      headers: { 'x-api-key': NEYNAR_API_KEY },
      timeout: 5000
    });
    return response.data;
  } catch (error) {
    logApiError('sendDirectMessage', error);
    return null;
  }
}

// Publish a cast
async function publishCast(text, replyTo = null) {
  try {
    const payload = { text };
    if (replyTo) {
      payload.reply = { parent: replyTo };
    }

    const response = await axios.post(`${NEYNAR_BASE_URL}/farcaster/cast`, payload, {
      headers: { 'x-api-key': NEYNAR_API_KEY },
      timeout: 5000
    });
    return response.data.cast;
  } catch (error) {
    logApiError('publishCast', error);
    return null;
  }
}

module.exports = {
  getUser,
  getCast,
  fetchBulkCasts,
  sendDirectMessage,
  publishCast
};
