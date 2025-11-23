
const axios = require('axios');

async function checkHub(fid) {
  const hubs = [
    'https://hub.pinata.cloud',
    'https://nemes.farcaster.xyz:2281',
    'https://hoyt.farcaster.xyz:2281'
  ];

  for (const hub of hubs) {
    try {
      console.log(`\nChecking Hub: ${hub}`);
      const url = `${hub}/v1/onChainEvent?fid=${fid}&event_type=EVENT_TYPE_ID_REGISTER`;
      console.log(`URL: ${url}`);
      
      const response = await axios.get(url, { timeout: 3000 });
      console.log('✅ Success!');
      console.log('Data:', JSON.stringify(response.data, null, 2));
      
      const timestamp = response.data.events[0].blockTimestamp;
      // Farcaster Epoch is Jan 1, 2021 00:00:00 UTC (1609459200)
      // Wait, onChainEvent blockTimestamp is usually Unix timestamp (seconds)
      
      console.log('Timestamp:', timestamp);
      const date = new Date(timestamp * 1000);
      console.log('Date:', date.toISOString());
      return;
      
    } catch (error) {
      console.log(`❌ Failed: ${error.message}`);
    }
  }
}

checkHub(3);
