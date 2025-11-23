
const axios = require('axios');

async function getRegistrationDate(fid) {
  // List of public hubs
  const hubs = [
    'https://hub.pinata.cloud',
    'https://hub.farcaster.standardcrypto.vc:2281',
    'https://nemes.farcaster.xyz:2281'
  ];

  for (const hub of hubs) {
    try {
      console.log(`Trying Hub: ${hub}`);
      
      // Correct endpoint for ID Registry events
      // We want the Register event for this FID
      const url = `${hub}/v1/onChainEvents?fid=${fid}&event_type=EVENT_TYPE_ID_REGISTER`;
      
      const response = await axios.get(url, { timeout: 5000 });
      
      if (response.data && response.data.events && response.data.events.length > 0) {
        const event = response.data.events[0];
        const timestamp = event.blockTimestamp;
        const date = new Date(timestamp * 1000);
        
        console.log(`✅ Found registration!`);
        console.log(`Hub: ${hub}`);
        console.log(`Timestamp: ${timestamp}`);
        console.log(`Date: ${date.toISOString()}`);
        return date;
      }
    } catch (error) {
      console.log(`❌ ${hub} failed: ${error.message}`);
    }
  }
  return null;
}

async function getLatestFid() {
  // We can estimate latest FID by checking a very high number or using a specific endpoint
  // Neynar doesn't have a "stats" endpoint on free tier usually.
  // But we can try to fetch a recent cast feed if available.
  
  // Alternatively, we can use the Hub to ask for the latest FID if there's an endpoint.
  // Or just use a known recent value for 2025.
  console.log('Estimating latest FID...');
  return 800000; // Placeholder
}

getRegistrationDate(455470);
