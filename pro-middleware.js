const { sql } = require('@vercel/postgres');

/**
 * Middleware to check if user has Pro access
 * Usage: app.get('/api/pro-feature', requirePro, (req, res) => {...})
 */
async function requirePro(req, res, next) {
  try {
    // Get FID from request (can be in body, params, or query)
    const fid = req.body.fid || req.params.fid || req.query.fid;
    
    if (!fid) {
      return res.status(400).json({ 
        error: 'Pro feature requires authentication',
        message: 'FID required'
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
    // Try query first (most common for GET requests), then body, then params
    const fid = req.query.fid || req.body.fid || req.params.fid;
    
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
