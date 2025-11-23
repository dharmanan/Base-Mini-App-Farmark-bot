// Test miniapp flow - simulate AsyncStorage and API calls
const axios = require('axios');

// Mock AsyncStorage
const mockStorage = {};

const AsyncStorageMock = {
  getItem: async (key) => {
    console.log(`📖 AsyncStorage.getItem('${key}') →`, mockStorage[key] || null);
    return mockStorage[key] || null;
  },
  setItem: async (key, value) => {
    mockStorage[key] = value;
    console.log(`💾 AsyncStorage.setItem('${key}', '${value}')`);
  },
  clear: async () => {
    Object.keys(mockStorage).forEach(k => delete mockStorage[k]);
    console.log('🗑️  AsyncStorage cleared');
  }
};

const API_BASE_URL = 'https://farcaster-bot-assistant.vercel.app';

// Simulate getUserFid
async function getUserFid() {
  return await AsyncStorageMock.getItem('userFid');
}

// Simulate setUserFid
async function setUserFid(fid) {
  await AsyncStorageMock.setItem('userFid', fid.toString());
}

// Simulate getBookmarks
async function getBookmarks(fid) {
  try {
    console.log(`\n🔄 Fetching bookmarks for FID: ${fid}...`);
    const response = await axios.get(`${API_BASE_URL}/api/get-bookmarks`, {
      params: { fid },
      timeout: 10000
    });
    console.log(`✅ Got ${response.data.bookmarks.length} bookmarks`);
    return response.data.bookmarks;
  } catch (error) {
    console.error(`❌ Error loading bookmarks:`, error.message);
    throw error;
  }
}

// Simulate App initialization
async function simulateAppInit() {
  console.log('\n═══════════════════════════════════════');
  console.log('🚀 MINIAPP INITIALIZATION TEST');
  console.log('═══════════════════════════════════════');
  
  // Step 1: Check if FID already saved
  console.log('\n📋 Step 1: Checking for saved FID...');
  let fid = await getUserFid();
  
  if (fid) {
    console.log(`✅ FID found in storage: ${fid}`);
  } else {
    console.log('❌ No FID in storage');
    
    // Step 2: Simulate Farcaster frame sending FID
    console.log('\n📨 Step 2: Simulating Farcaster frame message with FID: 444');
    fid = '444';
    await setUserFid(fid);
  }
  
  // Step 3: Load bookmarks
  console.log('\n📚 Step 3: Loading bookmarks...');
  try {
    const bookmarks = await getBookmarks(fid);
    
    if (bookmarks.length === 0) {
      console.log('⚠️  No bookmarks found for this FID');
      return;
    }
    
    // Show results
    console.log('\n═══════════════════════════════════════');
    console.log('📊 BOOKMARKS LOADED SUCCESSFULLY');
    console.log('═══════════════════════════════════════');
    
    bookmarks.slice(0, 3).forEach((bookmark, idx) => {
      console.log(`\n📌 Bookmark ${idx + 1}:`);
      console.log(`   Cast Text: ${bookmark.cast_text.substring(0, 60)}...`);
      console.log(`   Author: @${bookmark.author_username}`);
      console.log(`   Author FID: ${bookmark.author_fid}`);
      console.log(`   Saved: ${bookmark.saved_at}`);
    });
    
    console.log('\n✅ TEST PASSED: Data correctly retrieved and stored!');
    
  } catch (error) {
    console.log('\n❌ TEST FAILED: Could not load bookmarks');
  }
}

// Run test
simulateAppInit().catch(console.error);
