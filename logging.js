// Logging utility for monitoring bot performance and errors
// Logs are timestamped and categorized for easier debugging and monitoring

const LOG_LEVELS = {
  ERROR: 'ERROR',
  WARN: 'WARN',
  INFO: 'INFO',
  DEBUG: 'DEBUG'
};

// Format timestamp in ISO format
function getTimestamp() {
  return new Date().toISOString();
}

// Log to console with context
function log(level, category, message, data = null) {
  const timestamp = getTimestamp();
  const prefix = `[${timestamp}] [${level}] [${category}]`;
  
  if (data) {
    console.log(`${prefix} ${message}`, data);
  } else {
    console.log(`${prefix} ${message}`);
  }
}

// Error logging
function logError(category, message, error = null) {
  log(LOG_LEVELS.ERROR, category, message, error ? {
    message: error.message,
    stack: error.stack,
    statusCode: error.statusCode
  } : null);
}

// Warning logging
function logWarn(category, message, data = null) {
  log(LOG_LEVELS.WARN, category, message, data);
}

// Info logging
function logInfo(category, message, data = null) {
  log(LOG_LEVELS.INFO, category, message, data);
}

// Debug logging
function logDebug(category, message, data = null) {
  if (process.env.DEBUG === 'true') {
    log(LOG_LEVELS.DEBUG, category, message, data);
  }
}

// Log API rate limit info
function logRateLimit(service, remaining, reset) {
  const resetTime = reset ? new Date(reset * 1000).toISOString() : 'unknown';
  logWarn('RATE_LIMIT', `${service} rate limit warning`, {
    remaining,
    resetAt: resetTime
  });
}

// Log database operation
function logDbOperation(operation, duration, success = true) {
  const level = success ? LOG_LEVELS.DEBUG : LOG_LEVELS.ERROR;
  log(level, 'DATABASE', `${operation} completed in ${duration}ms`, { success });
}

// Log API call
function logApiCall(method, endpoint, statusCode, duration) {
  const level = statusCode >= 400 ? LOG_LEVELS.WARN : LOG_LEVELS.DEBUG;
  log(level, 'API_CALL', `${method} ${endpoint}`, {
    statusCode,
    duration: `${duration}ms`
  });
}

// Log AI operation
function logAiOperation(operation, duration, success = true, tokens = null) {
  const level = success ? LOG_LEVELS.DEBUG : LOG_LEVELS.ERROR;
  const data = { success, duration: `${duration}ms` };
  if (tokens) {
    data.tokens = tokens;
  }
  log(level, 'AI_SERVICE', `${operation} completed`, data);
}

// Log webhook receipt
function logWebhook(type, fid, hash) {
  logInfo('WEBHOOK', `Received ${type}`, {
    userFid: fid,
    castHash: hash
  });
}

// Export all logging functions
module.exports = {
  LOG_LEVELS,
  logError,
  logWarn,
  logInfo,
  logDebug,
  logRateLimit,
  logDbOperation,
  logApiCall,
  logAiOperation,
  logWebhook
};
