
require('dotenv').config();
const { getUser } = require('./neynar');

async function test() {
  try {
    console.log('Fetching user 3 (dwr)...');
    const user = await getUser(3);
    console.log('User keys:', Object.keys(user));
    console.log('User data:', JSON.stringify(user, null, 2));
  } catch (error) {
    console.error('Error:', error);
  }
}

test();
