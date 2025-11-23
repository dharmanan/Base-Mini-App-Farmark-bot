#!/usr/bin/env node

/**
 * Rate Limit Test Utility
 * Tests Gemini API rate limits and backend error handling
 * 
 * Usage:
 *   node test-rate-limits.js <api_url> <fid> [num_requests]
 * 
 * Example:
 *   node test-rate-limits.js https://your-app.vercel.app 1234 5
 */

const axios = require('axios');

const API_URL = process.argv[2];
const USER_FID = process.argv[3];
const NUM_REQUESTS = parseInt(process.argv[4] || 5);

if (!API_URL || !USER_FID) {
  console.error('Usage: node test-rate-limits.js <api_url> <fid> [num_requests]');
  console.error('Example: node test-rate-limits.js https://your-app.vercel.app 1234 5');
  process.exit(1);
}

const apiClient = axios.create({
  timeout: 15000,
  headers: { 'Content-Type': 'application/json' }
});

async function testRateLimit() {
  console.log(`\n🧪 Rate Limit Test`);
  console.log(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
  console.log(`API URL: ${API_URL}`);
  console.log(`User FID: ${USER_FID}`);
  console.log(`Requests: ${NUM_REQUESTS}`);
  console.log(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n`);

  const results = [];
  let successCount = 0;
  let rateLimitCount = 0;
  let errorCount = 0;

  for (let i = 1; i <= NUM_REQUESTS; i++) {
    try {
      const startTime = Date.now();
      
      console.log(`Request ${i}/${NUM_REQUESTS}...`, { flush: true });

      const response = await apiClient.post(`${API_URL}/api/pro-command`, {
        userFid: USER_FID,
        castHash: null,
        command: 'summarize'
      });

      const duration = Date.now() - startTime;

      results.push({
        request: i,
        status: response.status,
        duration,
        success: true,
        message: response.data.message
      });

      console.log(`✅ Success - Status: ${response.status}, Duration: ${duration}ms`);
      successCount++;

    } catch (error) {
      const duration = error.config?.time ? Date.now() - error.config.time : 'N/A';
      const status = error.response?.status;
      const errorMessage = error.response?.data?.error || error.message;

      const isRateLimit = status === 429 || status === 503 || status === 504;

      if (isRateLimit) {
        const retryAfter = error.response?.data?.retryAfter;
        console.log(`⚠️  Rate Limit - Status: ${status}, RetryAfter: ${retryAfter}s`);
        rateLimitCount++;
      } else {
        console.log(`❌ Error - Status: ${status}, Message: ${errorMessage}`);
        errorCount++;
      }

      results.push({
        request: i,
        status,
        duration,
        success: false,
        message: errorMessage,
        isRateLimit,
        retryAfter: error.response?.data?.retryAfter
      });

      // If rate limited, stop testing
      if (isRateLimit) {
        console.log(`\n🛑 Rate limit hit. Stopping tests.`);
        break;
      }
    }

    // Wait 1 second between requests
    if (i < NUM_REQUESTS) {
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
  }

  // Print summary
  console.log(`\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
  console.log(`📊 Test Summary`);
  console.log(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
  console.log(`✅ Successful: ${successCount}`);
  console.log(`⚠️  Rate Limited: ${rateLimitCount}`);
  console.log(`❌ Errors: ${errorCount}`);
  console.log(`📈 Total Requests: ${results.length}`);

  if (results.length > 0) {
    const durations = results
      .filter(r => r.duration !== 'N/A')
      .map(r => r.duration);
    
    const avgDuration = durations.length > 0 
      ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length)
      : 'N/A';

    console.log(`⏱️  Average Duration: ${avgDuration}ms`);
  }

  console.log(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n`);

  // Print detailed results
  console.log(`📋 Detailed Results:\n`);
  results.forEach(result => {
    console.log(`Request ${result.request}:`);
    console.log(`  Status: ${result.status}`);
    console.log(`  Duration: ${result.duration}ms`);
    console.log(`  Success: ${result.success}`);
    if (result.message) console.log(`  Message: ${result.message}`);
    if (result.retryAfter) console.log(`  Retry After: ${result.retryAfter}s`);
    console.log();
  });

  // Recommendations
  console.log(`💡 Recommendations:\n`);
  
  if (rateLimitCount === 0 && successCount > 0) {
    console.log(`✅ No rate limits detected in this test.`);
    console.log(`   Your current usage is within free tier limits.`);
  } else if (rateLimitCount > 0) {
    console.log(`⚠️  Rate limit detected!`);
    console.log(`   Free tier: 60 requests per day`);
    console.log(`   Consider:`);
    console.log(`   1. Upgrading to paid tier ($0.75/month for 500 req/day)`);
    console.log(`   2. Implementing caching to reduce requests`);
    console.log(`   3. Limiting Pro feature to certain users`);
    console.log(`   4. Batching requests during off-peak hours`);
  }

  if (errorCount > 0 && rateLimitCount === 0) {
    console.log(`❌ Errors detected (non-rate-limit).`);
    console.log(`   Check logs: vercel logs [PROJECT_NAME]`);
  }

  console.log();
}

testRateLimit();
