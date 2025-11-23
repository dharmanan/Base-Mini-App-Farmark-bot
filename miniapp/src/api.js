import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';

const API_BASE_URL = 'https://farmark.vercel.app';

// Helper to create axios instance with timeout
const apiClient = axios.create({
  timeout: 15000, // 15 second timeout
  headers: {
    'Content-Type': 'application/json'
  }
});

// Helper to handle API errors with proper error info
function handleApiError(error, operationName) {
  const statusCode = error.response?.status;
  const message = error.response?.data?.error || error.message;
  const retryAfter = error.response?.data?.retryAfter;
  
  const errorInfo = {
    message,
    statusCode,
    retry: error.response?.data?.retry || false,
    retryAfter,
    isRateLimit: statusCode === 429 || statusCode === 503 || statusCode === 504
  };
  
  console.warn(`[${operationName}] Error:`, errorInfo);
  
  const error_obj = new Error(message);
  error_obj.response = error.response;
  error_obj.statusCode = statusCode;
  error_obj.isRateLimit = errorInfo.isRateLimit;
  error_obj.retryAfter = retryAfter;
  
  throw error_obj;
}

// Get user FID from AsyncStorage
export const getUserFid = async () => {
  return await AsyncStorage.getItem('userFid');
};

// Save user FID
export const setUserFid = async (fid) => {
  await AsyncStorage.setItem('userFid', fid.toString());
};

// Fetch all bookmarks
export const getBookmarks = async (fid) => {
  try {
    const response = await apiClient.get(`${API_BASE_URL}/api/get-bookmarks`, {
      params: { fid }
    });
    return response.data.bookmarks;
  } catch (error) {
    handleApiError(error, 'getBookmarks');
  }
};

// Filter bookmarks by tag
export const getBookmarksByTag = async (fid, tag) => {
  try {
    const response = await apiClient.get(`${API_BASE_URL}/api/get-bookmarks`, {
      params: { fid, tag }
    });
    return response.data.bookmarks;
  } catch (error) {
    handleApiError(error, 'getBookmarksByTag');
  }
};

// Search bookmarks
export const searchBookmarks = async (fid, query) => {
  try {
    const response = await apiClient.get(`${API_BASE_URL}/api/get-bookmarks`, {
      params: { fid, query }
    });
    return response.data.bookmarks;
  } catch (error) {
    handleApiError(error, 'searchBookmarks');
  }
};

// Run pro command (Summary) with retry capability
export const runProCommand = async (fid, castHash, command) => {
  try {
    const response = await apiClient.post(`${API_BASE_URL}/api/pro-command`, {
      userFid: fid,
      castHash,
      command
    });
    return response.data;
  } catch (error) {
    handleApiError(error, 'runProCommand');
  }
};

// Get all tags from bookmarks
export const getAllTags = async (fid) => {
  try {
    const bookmarks = await getBookmarks(fid);
    const tagsSet = new Set();
    
    bookmarks.forEach(bookmark => {
      if (bookmark.tags && Array.isArray(bookmark.tags)) {
        bookmark.tags.forEach(tag => tagsSet.add(tag));
      }
    });
    
    return Array.from(tagsSet);
  } catch (error) {
    console.error('Tags fetch error:', error);
    return [];
  }
};
