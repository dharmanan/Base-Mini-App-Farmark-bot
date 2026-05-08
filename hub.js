const axios = require('axios');

const HUB_BASE_URL = process.env.FARCASTER_HUB_URL || 'https://hub.pinata.cloud/v1';

async function hubGet(path, params = {}) {
  try {
    const response = await axios.get(`${HUB_BASE_URL}${path}`, {
      params,
      timeout: 10000
    });

    return response.data;
  } catch (error) {
    const details = error.response?.data?.error_detail || error.response?.data?.error || error.message;
    throw new Error(`Hub request failed for ${path}: ${details}`);
  }
}

function parseCastMessage(message) {
  const body = message?.data?.castAddBody;

  if (!body) {
    return null;
  }

  return {
    hash: message.hash,
    fid: message.data.fid,
    text: body.text || '',
    parentCastId: body.parentCastId || null,
    parentUrl: body.parentUrl || null,
    mentions: body.mentions || [],
    mentionsPositions: body.mentionsPositions || []
  };
}

async function getCastsMentioningFid(fid, { pageSize = 50, pageToken } = {}) {
  const data = await hubGet('/castsByMention', {
    fid,
    pageSize,
    ...(pageToken ? { pageToken } : {})
  });

  return {
    messages: Array.isArray(data.messages) ? data.messages : [],
    nextPageToken: data.nextPageToken || null
  };
}

async function getCastById(fid, hash) {
  const data = await hubGet('/castById', { fid, hash });
  return parseCastMessage(data);
}

async function getUsernameByFid(fid) {
  const data = await hubGet('/userDataByFid', {
    fid,
    user_data_type: 1
  });

  const message = Array.isArray(data.messages)
    ? data.messages.find((entry) => entry?.data?.userDataBody?.value)
    : null;

  return message?.data?.userDataBody?.value || null;
}

module.exports = {
  getCastsMentioningFid,
  getCastById,
  getUsernameByFid
};