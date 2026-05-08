const { sql } = require('./postgres');

// Initialize database tables
async function initializeDatabase() {
  try {
    // users table
    await sql`
      CREATE TABLE IF NOT EXISTS users (
        fid BIGINT PRIMARY KEY,
        is_pro_user BOOLEAN DEFAULT false,
        created_at TIMESTAMPTZ DEFAULT now()
      );
    `;

    // bookmarks table
    await sql`
      CREATE TABLE IF NOT EXISTS bookmarks (
        id SERIAL PRIMARY KEY,
        user_fid BIGINT NOT NULL REFERENCES users(fid) ON DELETE CASCADE,
        cast_hash TEXT NOT NULL,
        cast_text TEXT,
        ai_summary TEXT,
        tags TEXT[],
        saved_at TIMESTAMPTZ DEFAULT now()
      );
    `;
    
    // Add missing columns if they don't exist (migration)
    try {
      await sql`
        ALTER TABLE bookmarks 
        ADD COLUMN IF NOT EXISTS ai_summary TEXT,
        ADD COLUMN IF NOT EXISTS author_fid BIGINT,
        ADD COLUMN IF NOT EXISTS author_username TEXT;
      `;
      console.log('✅ All bookmark columns verified/added');
    } catch (err) {
      // Columns might already exist, ignore error
      console.log('ℹ️ Bookmark column migration:', err.message);
    }

    // Add unique constraint if it doesn't exist
    try {
      await sql`
        CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_bookmark 
        ON bookmarks (user_fid, cast_hash);
      `;
      console.log('✅ Unique index verified/added');
    } catch (err) {
      console.log('ℹ️ Unique index:', err.message);
    }

    // pro_users table for NFT tracking
    await sql`
      CREATE TABLE IF NOT EXISTS pro_users (
        id SERIAL PRIMARY KEY,
        fid BIGINT NOT NULL UNIQUE,
        nft_token_id INTEGER NOT NULL,
        mint_tx_hash TEXT NOT NULL,
        wallet_address TEXT NOT NULL,
        created_at TIMESTAMPTZ DEFAULT now()
      );
    `;

    // processed_mentions table for no-webhook mention polling
    await sql`
      CREATE TABLE IF NOT EXISTS processed_mentions (
        mention_hash TEXT PRIMARY KEY,
        mention_author_fid BIGINT NOT NULL,
        user_fid BIGINT NOT NULL REFERENCES users(fid) ON DELETE CASCADE,
        parent_cast_hash TEXT,
        processed_at TIMESTAMPTZ DEFAULT now()
      );
    `;

    // notification_queue table
    await sql`
      CREATE TABLE IF NOT EXISTS notification_queue (
        id SERIAL PRIMARY KEY,
        author_fid BIGINT NOT NULL,
        cast_hash TEXT NOT NULL,
        saved_by_fid BIGINT,
        status TEXT DEFAULT 'pending',
        created_at TIMESTAMPTZ DEFAULT now(),
        sent_at TIMESTAMPTZ
      );
    `;

    // pro_commands table for analytics
    await sql`
      CREATE TABLE IF NOT EXISTS pro_commands (
        id SERIAL PRIMARY KEY,
        user_fid BIGINT NOT NULL REFERENCES users(fid) ON DELETE CASCADE,
        command TEXT NOT NULL,
        success BOOLEAN,
        tokens_used INTEGER,
        duration_ms INTEGER,
        created_at TIMESTAMPTZ DEFAULT now()
      );
    `;

    // api_logs table for monitoring
    await sql`
      CREATE TABLE IF NOT EXISTS api_logs (
        id SERIAL PRIMARY KEY,
        endpoint TEXT NOT NULL,
        method TEXT NOT NULL,
        status_code INTEGER,
        duration_ms INTEGER,
        error_message TEXT,
        user_fid BIGINT,
        created_at TIMESTAMPTZ DEFAULT now()
      );
    `;

    // alerts table for monitoring
    await sql`
      CREATE TABLE IF NOT EXISTS alerts (
        id SERIAL PRIMARY KEY,
        level TEXT NOT NULL,
        message TEXT NOT NULL,
        action TEXT,
        created_at TIMESTAMPTZ DEFAULT now()
      );
    `;

    console.log('✅ Database tables initialized successfully');
  } catch (error) {
    console.error('❌ Database initialization error:', error);
  }
}

module.exports = { initializeDatabase };
