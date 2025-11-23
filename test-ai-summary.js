require('dotenv').config();
const { generateSummary } = require('./ai');

async function testAISummary() {
    console.log('🧪 Testing AI Summary with Groq...\n');

    const testCasts = [
        "Farcaster is the best decentralized social network!",
        "Building on Base is amazing, the fees are so low.",
        "Just minted my first NFT on Base Sepolia!"
    ];

    console.log('📝 Test casts:');
    testCasts.forEach((cast, i) => console.log(`  ${i + 1}. ${cast}`));
    console.log('\n⏳ Generating summary...\n');

    try {
        const summary = await generateSummary(testCasts);

        if (summary) {
            console.log('✅ SUCCESS!');
            console.log('📊 Generated Summary:');
            console.log(`   "${summary}"`);
            console.log(`\n📏 Length: ${summary.length} characters`);
        } else {
            console.log('❌ FAILED: No summary generated');
        }
    } catch (error) {
        console.error('❌ ERROR:', error.message);
    }
}

testAISummary();
