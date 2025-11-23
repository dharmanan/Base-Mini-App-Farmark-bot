const axios = require('axios');

// Configuration
const WEBHOOK_URL = 'https://farmark.vercel.app/api/nft/webhook';
const FID = 455470; // Your FID
const CONTRACT_ADDRESS = '0xcb7F175423B249024f6E87D641176b4b03458061';

// Mock Infura Webhook Payload
const mockPayload = {
  jsonrpc: '2.0',
  method: 'eth_subscription',
  params: {
    subscription: '0x...',
    result: {
      address: CONTRACT_ADDRESS,
      topics: [
        '0xc191d4a8fcecb3e191d546e456348350fdbed74fec3f610d9192dcaf955b02c9', // ProAccessMinted signature
        '0x0000000000000000000000001234567890123456789012345678901234567890', // Minter (fake)
        '0x000000000000000000000000000000000000000000000000000000000006f32e'  // FID 455470 in hex
      ],
      data: '0x0000000000000000000000000000000000000000000000000000000000000001', // Token ID 1
      transactionHash: '0xsimulated_transaction_hash_' + Date.now()
    }
  }
};

// Also support the "logs" format which some versions send
const mockPayloadLogs = {
  logs: [
    {
      address: CONTRACT_ADDRESS,
      topics: [
        '0xc191d4a8fcecb3e191d546e456348350fdbed74fec3f610d9192dcaf955b02c9',
        '0x0000000000000000000000001234567890123456789012345678901234567890',
        '0x000000000000000000000000000000000000000000000000000000000006f32e' // FID 455470
      ],
      data: '0x0000000000000000000000000000000000000000000000000000000000000001',
      transactionHash: '0xsimulated_tx_' + Date.now()
    }
  ]
};

async function testWebhook() {
  try {
    console.log(`🚀 Sending simulated webhook to ${WEBHOOK_URL}...`);
    console.log(`Target FID: ${FID}`);
    
    const response = await axios.post(WEBHOOK_URL, mockPayloadLogs);
    
    console.log('✅ Response:', response.data);
    console.log('\nNow checking if user is Pro...');
    
    // Check status
    const checkRes = await axios.get(`https://farmark.vercel.app/api/debug/check-pro/${FID}`);
    console.log('👤 User Status:', checkRes.data);
    
  } catch (error) {
    console.error('❌ Error:', error.message);
    if (error.response) {
      console.log('Data:', error.response.data);
    }
  }
}

testWebhook();
