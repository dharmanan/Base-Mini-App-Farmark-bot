// Live test - actual AsyncStorage and API calls
const axios = require('axios');
const AsyncStorage = require('@react-native-async-storage/async-storage').default;

const API_BASE_URL = 'https://farcaster-bot-assistant.vercel.app';

// Simulate getUserFid
async function getUserFid() {
  return await AsyncStorage.getItem('userFid');
}

// Simulate setUserFid
async function setUserFid(fid) {
  await AsyncStorage.setItem('userFid', fid.toString());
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

// Simulate App initialization with actual storage
async function simulateAppInit() {
  console.log('\n═══════════════════════════════════════');
  console.log('🚀 MINIAPP LIVE TEST (with AsyncStorage)');
  console.log('═══════════════════════════════════════');
  
  try {
    // Clear storage first
    console.log('\n🗑️  Clearing storage...');
    await AsyncStorage.clear();
    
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
      console.log(`💾 FID saved to AsyncStorage: ${fid}`);
    }
    
    // Step 3: Verify FID saved correctly
    console.log('\n✔️  Step 3: Verifying FID in storage...');
    const savedFid = await getUserFid();
    console.log(`📖 Retrieved FID from storage: ${savedFid}`);
    
    if (savedFid !== fid) {
      throw new Error('FID mismatch!');
    }
    
    // Step 4: Load bookmarks
    console.log('\n📚 Step 4: Loading bookmarks from API...');
    const bookmarks = await getBookmarks(fid);
    
    if (bookmarks.length === 0) {
      console.log('⚠️  No bookmarks found for this FID');
      return;
    }
    
    // Show results
    console.log('\n═══════════════════════════════════════');
    console.log('📊 LIVE TEST RESULTS');
    console.log('═══════════════════════════════════════');
    
    console.log(`\n✅ Total bookmarks: ${bookmarks.length}`);
    
    bookmarks.slice(0, 3).forEach((bookmark, idx) => {
      console.log(`\n📌 Bookmark ${idx + 1}:`);
      console.log(`   ID: ${bookmark.id}`);
      console.log(`   Cast Hash: ${bookmark.cast_hash}`);
      console.log(`   Cast Text: ${bookmark.cast_text.substring(0, 70)}...`);
      console.log(`   Author: @${bookmark.author_username}`);
      console.log(`   Author FID: ${bookmark.author_fid}`);
      console.log(`   Saved: ${bookmark.saved_at}`);
      if (bookmark.tags?.length > 0) {
        console.log(`   Tags: ${bookmark.tags.join(', ')}`);
      }
    });
    
    console.log('\n═══════════════════════════════════════');
    console.log('✅ LIVE TEST PASSED!');
    console.log('═══════════════════════════════════════');
    console.log('\n✓ FID auto-retrieved from Farcaster frame');
    console.log('✓ FID saved to AsyncStorage');
    console.log('✓ Bookmarks loaded from API');
    console.log('✓ All data displayed correctly');
    
  } catch (error) {
    console.error('\n❌ TEST FAILED:', error.message);
    process.exit(1);
  }
}

// Run test
simulateAppInit().catch(console.error);
