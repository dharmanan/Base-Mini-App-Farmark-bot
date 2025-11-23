const { sql } = require('@vercel/postgres');

async function addAiSummaryColumn() {
  try {
    console.log('Adding ai_summary column to bookmarks table...');
    
    await sql`
      ALTER TABLE bookmarks 
      ADD COLUMN IF NOT EXISTS ai_summary TEXT;
    `;
    
    console.log('✅ Successfully added ai_summary column');
    
    // Verify column exists
    const result = await sql`
      SELECT column_name 
      FROM information_schema.columns 
      WHERE table_name = 'bookmarks' AND column_name = 'ai_summary';
    `;
    
    if (result.rows.length > 0) {
      console.log('✅ Column verified in database');
    } else {
      console.log('❌ Column not found after migration');
    }
    
  } catch (error) {
    console.error('❌ Error:', error.message);
  }
}

addAiSummaryColumn();
