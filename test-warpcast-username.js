
const axios = require('axios');

async function checkWarpcastUsername(username) {
  try {
    console.log(`Checking Warpcast Username API for ${username}...`);
    const response = await axios.get(`https://client.warpcast.com/v2/user-by-username?username=${username}`);
    console.log('Status:', response.status);
    // console.log('Data:', JSON.stringify(response.data, null, 2));
    const user = response.data.result.user;
    console.log('Keys:', Object.keys(user));
  } catch (error) {
    console.log(`❌ Failed: ${error.message}`);
  }
}

checkWarpcastUsername('dwr');
