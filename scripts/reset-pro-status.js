require('dotenv').config();
const { sql } = require('@vercel/postgres');

async function main() {
  const fid = 455470;

  console.log(`Resetting Pro status for FID: ${fid} to test auto-recovery...`);

  try {
    // 1. Remove from pro_users table
    await sql`
      DELETE FROM pro_users WHERE fid = ${fid}
    `;
    console.log('✅ Removed from pro_users table');

    // 2. Set is_pro_user to false in users table
    await sql`
      UPDATE users SET is_pro_user = false WHERE fid = ${fid}
    `;
    console.log('✅ Set is_pro_user = false in users table');

    console.log('---');
    console.log('User is now a "Free" user in the database.');
    console.log('Go to the Pro page and click "Already minted? Check Status" to test recovery.');

  } catch (error) {
    console.error('Error:', error);
  }
}

main();
