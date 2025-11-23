require('dotenv').config();
const axios = require('axios');

const NEYNAR_API_KEY = process.env.NEYNAR_API_KEY 
  ? process.env.NEYNAR_API_KEY.trim().replace(/^["']|["']$/g, '') 
  : '';

async function debugUser() {
  try {
    const fid = 3; // dwr.eth
    console.log(`Fetching user info for FID ${fid}...`);
    
    const response = await axios.get(`https://api.neynar.com/v2/farcaster/user/bulk`, {
      params: { 
        fids: fid,
        viewer_fid: 3 
      },
      headers: { 'x-api-key': NEYNAR_API_KEY }
    });
    
    const user = response.data.users[0];
    console.log(JSON.stringify(user, null, 2));
    
  } catch (error) {
    console.error('Error:', error.response?.data || error.message);
  }
}

debugUser();