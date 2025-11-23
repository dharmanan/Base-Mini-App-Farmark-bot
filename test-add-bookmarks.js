const { sql } = require('@vercel/postgres');

async function addTestBookmarks() {
  try {
    console.log('Adding test bookmarks...');
    
    const result = await sql`
      INSERT INTO bookmarks (user_fid, cast_hash, cast_text, tags, saved_at)
      VALUES 
        (455470, '0xtest001', 'Farcaster frames are interactive components that can be embedded in casts. They allow users to interact with applications directly from their feed without leaving the app. This is a revolutionary way to build social applications.', ARRAY['farcaster', 'frames'], NOW()),
        (455470, '0xtest002', 'Mini apps in Farcaster provide even more functionality than frames. They can have multiple pages, persist state, and offer complex interactions. Perfect for building full applications within the Farcaster ecosystem.', ARRAY['farcaster', 'miniapps'], NOW()),
        (455470, '0xtest003', 'Web3 social networks like Farcaster are changing how we think about online communities. By giving users ownership of their data and identity, they create more resilient and user-controlled platforms.', ARRAY['web3', 'social'], NOW())
      RETURNING *;
    `;
    
    console.log('✅ Successfully added', result.rowCount, 'bookmarks');
    console.log(result.rows);
    
  } catch (error) {
    console.error('❌ Error:', error.message);
  }
}

addTestBookmarks();
