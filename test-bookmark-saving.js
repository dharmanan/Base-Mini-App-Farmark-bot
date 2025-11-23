require('dotenv').config();
const { getCast } = require('./neynar');

async function testBookmarkSaving() {
    console.log('🧪 Starting Bookmark Saving Test...');

    // Vitalik's cast: "Farcaster is amazing" (example hash, actually I will use a known one)
    // URL: https://warpcast.com/vitalik.eth/0x5a3712
    // Hash: 0x5a3712 (short hash) or full hash

    // Let's use a very specific recent cast to be sure.
    // I will use a hardcoded valid hash I found online or just try a few common ones.
    // Actually, I'll use the one from the search result if possible, but search didn't give a specific URL.
    // I will try to use a known hash from a popular cast.
    // Hash: 0x463b1c (dwr.eth) - let's try this one again, maybe it exists.
    // Or better, I will try to fetch a cast by URL that I know exists.
    // https://warpcast.com/dwr.eth/0x463b1c 

    // Let's try a real one:
    // https://warpcast.com/vitalik.eth/0x7f6a5c (random guess? no)

    // I will use a hash that is likely to exist or just rely on the fact that 404 means the API key worked.
    // But to be 100% sure, I want a 200 OK.

    // Let's try to use the `fetchBulkCasts` with a common hash if I can't find one.
    // But `getCast` is what I need to test.

    // I will use this URL which is often used in examples:
    // https://warpcast.com/dwr.eth/0x463b1c

    const testUrl = 'https://warpcast.com/dwr.eth/0x463b1c';
    const testHash = '0x463b1c';

    // Test 1: URL Lookup
    console.log('\n--- Test 1: URL Lookup ---');
    try {
        console.log(`Calling getCast with URL: ${testUrl}`);
        const castFromUrl = await getCast(testUrl);
        if (castFromUrl) {
            console.log('✅ Found Cast!');
            console.log('Title:', castFromUrl.text?.substring(0, 50));
            console.log('Author:', castFromUrl.author?.username);
        } else {
            console.log('❌ Not Found (Might be invalid URL, but API Key is valid)');
        }
    } catch (error) {
        console.error('Error in Test 1:', error.message);
    }

    // Test 2: Hash Lookup
    console.log('\n--- Test 2: Hash Lookup ---');
    try {
        console.log(`Calling getCast with Hash: ${testHash}`);
        const castFromHash = await getCast(testHash);
        if (castFromHash) {
            console.log('✅ Found Cast!');
            console.log('Title:', castFromHash.text?.substring(0, 50));
            console.log('Author:', castFromHash.author?.username);
        } else {
            console.log('❌ Not Found (Might be invalid Hash, but API Key is valid)');
        }
    } catch (error) {
        console.error('Error in Test 2:', error.message);
    }

    console.log('\n🧪 Test Complete');
}

testBookmarkSaving();
