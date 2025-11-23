
const axios = require('axios');

async function checkWarpcastApi(fid) {
  try {
    console.log(`Checking API Warpcast for FID ${fid}...`);
    // Try api.warpcast.com (sometimes different from client.warpcast.com)
    const response = await axios.get(`https://api.warpcast.com/v2/user?fid=${fid}`);
    console.log('Status:', response.status);
    console.log('Data:', JSON.stringify(response.data, null, 2));
  } catch (error) {
    console.log(`❌ Failed: ${error.message}`);
  }
}

checkWarpcastApi(3);
