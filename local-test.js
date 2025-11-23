#!/usr/bin/env node

/**
 * Local Integration Test
 * Tests API endpoints without needing real database connection
 */

const http = require('http');
const express = require('express');

console.log(`
╔══════════════════════════════════════════════════════════════╗
║        LOCAL INTEGRATION TEST - API ENDPOINTS TEST           ║
╚══════════════════════════════════════════════════════════════╝
`);

// Create a simple test app (mock)
const app = express();
app.use(express.json());

const PORT = 3002;  // Define PORT before using it in routes

// Root endpoint
app.get('/', (req, res) => {
  res.json({
    status: 'ok',
    message: 'Farcaster Bot Assistant - Test Server',
    version: '1.0.0',
    port: PORT,
    endpoints: {
      health: 'GET /health',
      webhooks: 'POST /api/webhooks/mentions',
      bookmarks: 'GET /api/get-bookmarks',
      summaries: 'POST /api/pro-command',
      analytics: 'GET /api/analytics',
      cache: 'GET /api/cache/stats',
      alerts: 'GET /api/alerts/history'
    }
  });
});

// Test endpoint 1: Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

// Test endpoint 2: Mock webhooks
app.post('/api/webhooks/mentions', (req, res) => {
  const { cast, user } = req.body;
  
  // Validate required fields
  if (!cast || !user) {
    return res.status(400).json({ error: 'Invalid webhook data: missing cast or user' });
  }
  
  if (!cast.hash || !cast.text || !cast.author || !cast.author.fid) {
    return res.status(400).json({ error: 'Invalid webhook data: missing cast fields' });
  }
  
  if (!user.fid) {
    return res.status(400).json({ error: 'Invalid webhook data: missing user.fid' });
  }
  
  res.json({ success: true, message: 'Cast saved successfully' });
});

// Test endpoint 3: Mock get-bookmarks
app.get('/api/get-bookmarks', (req, res) => {
  res.json({ 
    bookmarks: [
      { 
        id: 1, 
        cast_text: 'Test cast 1',
        tags: ['test', 'demo'],
        saved_at: new Date()
      }
    ]
  });
});

// Test endpoint 4: Mock pro-command
app.post('/api/pro-command', (req, res) => {
  res.json({ 
    success: true, 
    summary: 'Test summary generated',
    message: 'Summary published successfully'
  });
});

// Test endpoint 5: Mock analytics
app.get('/api/analytics', (req, res) => {
  const authHeader = req.headers.authorization;
  let adminKey = req.query.key;
  
  if (authHeader && authHeader.startsWith('Bearer ')) {
    adminKey = authHeader.substring(7);
  }
  
  if (adminKey !== 'test_admin_key_local') {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  res.json({
    timestamp: new Date().toISOString(),
    bookmarks: { total_bookmarks: 5, total_users: 2 },
    pro_usage: { total_summaries: 3, pro_users: 1 },
    queue: { pending: 0, sent: 5 }
  });
});

// Test endpoint 6: Mock cache stats
app.get('/api/cache/stats', (req, res) => {
  const authHeader = req.headers.authorization;
  let adminKey = req.query.key;
  
  if (authHeader && authHeader.startsWith('Bearer ')) {
    adminKey = authHeader.substring(7);
  }
  
  if (adminKey !== 'test_admin_key_local') {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  res.json({
    timestamp: new Date().toISOString(),
    cache: { size: 2, entries: [] }
  });
});

// Test endpoint 7: Mock alerts
app.get('/api/alerts/history', (req, res) => {
  const authHeader = req.headers.authorization;
  let adminKey = req.query.key;
  
  if (authHeader && authHeader.startsWith('Bearer ')) {
    adminKey = authHeader.substring(7);
  }
  
  if (adminKey !== 'test_admin_key_local') {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  res.json({
    timestamp: new Date().toISOString(),
    period_hours: 24,
    alerts: []
  });
});

const server = app.listen(PORT, () => {
  console.log(`\n🚀 Local test server running on http://localhost:${PORT}\n`);
  runTests();
});

// Test suite
function runTests() {
  let passed = 0;
  let failed = 0;
  let testCount = 0;

  function makeRequest(method, path, body = null) {
    return new Promise((resolve, reject) => {
      const options = {
        hostname: 'localhost',
        port: PORT,
        path: path,
        method: method,
        headers: {
          'Content-Type': 'application/json'
        }
      };

      const req = http.request(options, (res) => {
        let data = '';
        res.on('data', chunk => data += chunk);
        res.on('end', () => {
          try {
            resolve({
              status: res.statusCode,
              data: JSON.parse(data),
              headers: res.headers
            });
          } catch (e) {
            resolve({
              status: res.statusCode,
              data: data,
              headers: res.headers
            });
          }
        });
      });

      req.on('error', reject);
      if (body) req.write(JSON.stringify(body));
      req.end();
    });
  }

  async function test(name, fn) {
    testCount++;
    try {
      await fn();
      console.log(`✅ Test ${testCount}: ${name}`);
      passed++;
    } catch (error) {
      console.log(`❌ Test ${testCount}: ${name}`);
      console.log(`   Error: ${error.message}`);
      failed++;
    }
  }

  async function runAllTests() {
    console.log('📡 API Endpoint Tests\n');

    // Test 1: Health check
    await test('GET /health', async () => {
      const res = await makeRequest('GET', '/health');
      if (res.status !== 200 || res.data.status !== 'ok') {
        throw new Error(`Expected status 200, got ${res.status}`);
      }
    });

    // Test 2: Webhook mentions
    await test('POST /api/webhooks/mentions', async () => {
      const body = { 
        cast: { text: 'test', hash: 'abc123', author: { fid: 123 } },
        user: { fid: 456 }
      };
      const res = await makeRequest('POST', '/api/webhooks/mentions', body);
      if (res.status !== 200 || !res.data.success) {
        throw new Error(`Expected success response, got ${res.status}`);
      }
    });

    // Test 3: Get bookmarks
    await test('GET /api/get-bookmarks', async () => {
      const res = await makeRequest('GET', '/api/get-bookmarks?fid=123');
      if (res.status !== 200 || !Array.isArray(res.data.bookmarks)) {
        throw new Error('Expected bookmarks array');
      }
    });

    // Test 4: Pro command
    await test('POST /api/pro-command', async () => {
      const body = { userFid: 123, command: 'summarize' };
      const res = await makeRequest('POST', '/api/pro-command', body);
      if (res.status !== 200 || !res.data.success) {
        throw new Error('Expected success response');
      }
    });

    // Test 5: Analytics endpoint (unauthorized)
    await test('GET /api/analytics (unauthorized)', async () => {
      const res = await makeRequest('GET', '/api/analytics?key=wrong_key');
      if (res.status !== 401) {
        throw new Error(`Expected 401, got ${res.status}`);
      }
    });

    // Test 6: Analytics endpoint (authorized)
    await test('GET /api/analytics (authorized)', async () => {
      const res = await makeRequest('GET', '/api/analytics?key=test_admin_key_local');
      if (res.status !== 200 || !res.data.bookmarks) {
        throw new Error('Expected analytics data');
      }
    });

    // Test 7: Cache stats
    await test('GET /api/cache/stats', async () => {
      const res = await makeRequest('GET', '/api/cache/stats?key=test_admin_key_local');
      if (res.status !== 200 || !res.data.cache) {
        throw new Error('Expected cache stats');
      }
    });

    // Test 8: Alerts history
    await test('GET /api/alerts/history', async () => {
      const res = await makeRequest('GET', '/api/alerts/history?key=test_admin_key_local');
      if (res.status !== 200 || !res.data.alerts) {
        throw new Error('Expected alerts data');
      }
    });

    // Test 9: Request validation
    await test('POST /api/webhooks/mentions (invalid)', async () => {
      const body = { invalid: 'data' };
      const res = await makeRequest('POST', '/api/webhooks/mentions', body);
      if (res.status !== 400) {
        throw new Error(`Expected 400 for invalid data, got ${res.status}`);
      }
    });

    // Test 10: Content-Type header
    await test('Response Content-Type', async () => {
      const res = await makeRequest('GET', '/health');
      if (res.headers['content-type'] !== 'application/json; charset=utf-8') {
        throw new Error('Expected JSON content type');
      }
    });

    console.log(`\n╔══════════════════════════════════════════════════════════════╗`);
    console.log(`║              LOCAL TEST RESULTS SUMMARY                      ║`);
    console.log(`╚══════════════════════════════════════════════════════════════╝\n`);
    console.log(`📊 Test Statistics:`);
    console.log(`   Total Tests: ${testCount}`);
    console.log(`   ✅ Passed: ${passed}`);
    console.log(`   ❌ Failed: ${failed}`);
    console.log(`   Success Rate: ${((passed / testCount) * 100).toFixed(1)}%\n`);

    if (failed === 0) {
      console.log(`✨ ALL LOCAL TESTS PASSED!\n`);
    }

    console.log(`╔══════════════════════════════════════════════════════════════╗`);
    console.log(`║              SAMPLE REQUESTS FOR TESTING                     ║`);
    console.log(`╚══════════════════════════════════════════════════════════════╝\n`);

    console.log(`Test with curl:\n`);
    console.log(`1. Health check:`);
    console.log(`   curl http://localhost:${PORT}/health\n`);

    console.log(`2. Get bookmarks:`);
    console.log(`   curl http://localhost:${PORT}/api/get-bookmarks?fid=123\n`);

    console.log(`3. Analytics (with admin key):`);
    console.log(`   curl "http://localhost:${PORT}/api/analytics?key=test_admin_key_local"\n`);

    console.log(`4. Send webhook:`);
    console.log(`   curl -X POST http://localhost:${PORT}/api/webhooks/mentions \\`);
    console.log(`     -H "Content-Type: application/json" \\`);
    console.log(`     -d '{"cast":{"text":"test","hash":"abc","author":{"fid":1}},"user":{"fid":2}}'\n`);

    console.log(`Server running at: http://localhost:${PORT}`);
    console.log(`Press Ctrl+C to stop\n`);
  }

  runAllTests().catch(err => {
    console.error('Test error:', err);
    process.exit(1);
  });
}

// Graceful shutdown
process.on('SIGINT', () => {
  console.log('\n\nShutting down server...');
  server.close(() => {
    console.log('Server stopped.');
    process.exit(0);
  });
});
