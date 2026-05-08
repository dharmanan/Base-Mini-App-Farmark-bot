const { sql } = require('./postgres');

function getRequestFid(req) {
  const authenticatedFid = Number.parseInt(String(req.authenticatedFid || ''), 10);
  const requestedFid = req.query.fid || req.body.fid || req.body.userFid || req.params.fid;

  if (Number.isInteger(authenticatedFid) && authenticatedFid > 0) {
    if (requestedFid !== undefined && requestedFid !== null && requestedFid !== '') {
      const parsedRequestedFid = Number.parseInt(String(requestedFid), 10);

      if (!Number.isInteger(parsedRequestedFid) || parsedRequestedFid !== authenticatedFid) {
        return { error: 'FID does not match authenticated user' };
      }
    }

    return { fid: authenticatedFid };
  }

  const fallbackFid = Number.parseInt(String(requestedFid || ''), 10);

  if (Number.isInteger(fallbackFid) && fallbackFid > 0) {
    return { fid: fallbackFid };
  }

  return { error: 'FID required' };
}

/**
 * Middleware to check if user has Pro access
 * Usage: app.get('/api/pro-feature', requirePro, (req, res) => {...})
 */
async function requirePro(req, res, next) {
  try {
    const { fid, error } = getRequestFid(req);
    
    if (!fid) {
      return res.status(400).json({ 
        error: 'Pro feature requires authentication',
        message: error || 'FID required'
      });
    }
    
    // Check if user has Pro access
    const userResult = await sql`
      SELECT is_pro_user FROM users WHERE fid = ${fid}
    `;
    
    if (userResult.rows.length === 0 || !userResult.rows[0].is_pro_user) {
      return res.status(403).json({ 
        error: 'Pro membership required',
        message: 'This feature requires a Pro membership NFT',
        upgradeUrl: '/pro'
      });
    }
    
    // User has Pro access, attach to request and continue
    req.isPro = true;
    req.userFid = parseInt(fid);
    next();
  } catch (error) {
    console.error('Error in requirePro middleware:', error);
    res.status(500).json({ error: 'Failed to verify Pro status' });
  }
}

/**
 * Middleware to check Pro status (doesn't block, just adds isPro flag)
 */
async function checkPro(req, res, next) {
  try {
    const { fid } = getRequestFid(req);
    
    console.log(`[checkPro] Checking FID: ${fid}, Type: ${typeof fid}`);
    
    if (!fid) {
      req.isPro = false;
      console.log('[checkPro] No FID provided, isPro=false');
      return next();
    }
    
    // Convert to number for database query consistency
    const fidNumber = parseInt(fid);
    
    const userResult = await sql`
      SELECT is_pro_user FROM users WHERE fid = ${fidNumber}
    `;
    
    req.isPro = userResult.rows.length > 0 && userResult.rows[0].is_pro_user;
    req.userFid = fidNumber;
    
    console.log(`[checkPro] FID ${fidNumber} isPro=${req.isPro}, rows=${userResult.rows.length}`);
    
    next();
  } catch (error) {
    console.error('Error in checkPro middleware:', error);
    req.isPro = false;
    next();
  }
}

module.exports = { requirePro, checkPro };
