const axios = require('axios');

const INFURA_API_KEY = process.env.INFURA_API_KEY;
const INFURA_API_SECRET = process.env.INFURA_API_SECRET; // Optional
const CONTRACT_ADDRESS = '0x08944d1bdA93dA6157784ca40A7F45DAe832Dc5b';
const WEBHOOK_URL = 'https://farmark.vercel.app/api/nft/webhook';
const EVENT_TOPIC = '0xc191d4a8fcecb3e191d546e456348350fdbed74fec3f610d9192dcaf955b02c9'; // ProAccessMinted

async function setupWebhook() {
  if (!INFURA_API_KEY) {
    console.log('❌ INFURA_API_KEY environment variable is missing.');
    console.log('Usage: INFURA_API_KEY=your_key node setup-infura-webhook.js');
    console.log('\nOr set it up manually in the Infura Dashboard:');
    console.log(`- Contract Address: ${CONTRACT_ADDRESS}`);
    console.log(`- Event Topic: ${EVENT_TOPIC}`);
    console.log(`- Webhook URL: ${WEBHOOK_URL}`);
    return;
  }

  try {
    console.log('Setting up Infura webhook...');
    
    // Infura V2 API for Webhooks (Notify)
    // Note: This endpoint might vary based on your Infura plan/version.
    // Using the standard V2 structure.
    
    const payload = {
      eventType: "LOGS",
      filters: {
        address: CONTRACT_ADDRESS,
        topics: [EVENT_TOPIC]
      },
      webhookUrl: WEBHOOK_URL
    };

    // Basic Auth if secret is provided, otherwise just API key in URL
    const auth = INFURA_API_SECRET ? {
      username: INFURA_API_KEY,
      password: INFURA_API_SECRET
    } : undefined;

    const url = `https://api.infura.io/v2/${INFURA_API_KEY}/subscriptions`;

    console.log(`Sending request to ${url}...`);
    
    const response = await axios.post(url, payload, { auth });

    console.log('✅ Webhook setup successful!');
    console.log('Response:', response.data);
    
  } catch (error) {
    console.error('❌ Error setting up webhook:');
    if (error.response) {
      console.error(`Status: ${error.response.status}`);
      console.error('Data:', error.response.data);
    } else {
      console.error(error.message);
    }
    console.log('\nPlease try setting it up manually in the Infura Dashboard.');
  }
}

setupWebhook();
