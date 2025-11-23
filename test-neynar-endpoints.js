
require('dotenv').config();
const axios = require('axios');

const API_KEY = process.env.NEYNAR_API_KEY ? process.env.NEYNAR_API_KEY.trim().replace(/^["']|["']$/g, '') : '';
const FID = 3; // dwr

async function testEndpoint(name, url, params) {
  console.log(`\nTesting ${name}...`);
  console.log(`URL: ${url}`);
  try {
    const response = await axios.get(url, {
      params,
      headers: { 
        'x-api-key': API_KEY,
        'accept': 'application/json'
      }
    });
    console.log(`✅ Success! Status: ${response.status}`);
    // console.log('Data:', JSON.stringify(response.data, null, 2).substring(0, 200) + '...');
    return true;
  } catch (error) {
    console.log(`❌ Failed. Status: ${error.response?.status}`);
    console.log(`Message: ${error.response?.data?.message || error.message}`);
    return false;
  }
}

async function runTests() {
  if (!API_KEY) {
    console.error('No API Key found!');
    return;
  }

  // Test 1: v2 user/by_fid (The one we were using)
  await testEndpoint(
    'v2 user/by_fid', 
    'https://api.neynar.com/v2/farcaster/user/by_fid', 
    { fid: FID }
  );

  // Test 2: v2 user/bulk (Common alternative)
  await testEndpoint(
    'v2 user/bulk', 
    'https://api.neynar.com/v2/farcaster/user/bulk', 
    { fids: FID }
  );

  // Test 3: v1 user (Legacy)
  await testEndpoint(
    'v1 user', 
    'https://api.neynar.com/v1/farcaster/user', 
    { fid: FID }
  );
}

runTests();
