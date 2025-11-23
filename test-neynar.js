require('dotenv').config();
const { getUser } = require('./neynar.js');

async function testNeynarGetUser() {
  console.log('🧪 Starting Neynar API Test...');
  
  // Test with dwr.eth (Neynar founder) FID.
  const testFid = 2; 

  console.log(`👤 Requesting user info (FID: ${testFid})...`);

  try {
    const user = await getUser(testFid);

    if (user) {
      console.log('✅ SUCCESS: Neynar API responded!');
      console.log('------------------------------------');
      console.log(`Username: ${user.username}`);
      console.log(`Display Name: ${user.display_name}`);
      console.log(`Follower Count: ${user.follower_count}`);
      console.log('------------------------------------');
      console.log('🎉 API connection is working correctly.');
    } else {
      console.error('❌ ERROR: User info could not be retrieved but no API error occurred.');
      console.error('This may be due to an invalid API key or network issues.');
    }
  } catch (error) {
    console.error('🔥 CRITICAL ERROR: An error occurred while connecting to Neynar API.', error);
  }
}

testNeynarGetUser();
