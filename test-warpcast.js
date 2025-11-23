
const axios = require('axios');

async function checkWarpcast(fid) {
  try {
    console.log(`Checking Warpcast API for FID ${fid}...`);
    const response = await axios.get(`https://client.warpcast.com/v2/user?fid=${fid}`);
    console.log('Status:', response.status);
    // console.log('Data:', JSON.stringify(response.data, null, 2));
    
    const user = response.data.result.user;
    console.log('User found:', user.username);
    console.log('Registered At:', user.registeredAt); // Check if this field exists
    console.log('Keys:', Object.keys(user));
    
  } catch (error) {
    console.error('Error:', error.message);
    if (error.response) {
      console.error('Response data:', error.response.data);
    }
  }
}

checkWarpcast(3);
