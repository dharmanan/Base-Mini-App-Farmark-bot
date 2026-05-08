const { GoogleGenerativeAI } = require('@google/generative-ai');
const OpenAI = require('openai');

const genAI = process.env.GEMINI_API_KEY
  ? new GoogleGenerativeAI(process.env.GEMINI_API_KEY)
  : null;
const GROQ_MODEL = 'llama-3.1-8b-instant';

// Groq client (fast and free - 14,400 requests/day)
const groq = new OpenAI({
  apiKey: process.env.GROQ_API_KEY || 'dummy-key',
  baseURL: 'https://api.groq.com/openai/v1'
});

// DeepSeek client (uses OpenAI-compatible API)
const deepseek = new OpenAI({
  apiKey: process.env.DEEPSEEK_API_KEY || 'dummy-key',
  baseURL: 'https://api.deepseek.com/v1'
});

// Generate AI summary with rate limit handling
async function generateSummary(texts, retries = 3) {
  let lastError;
  
  // Try Groq first (free, fast, generous limits)
  if (process.env.GROQ_API_KEY) {
    try {
      const prompt = `Combine the following casts into a concise summary (Max 280 characters):\n\n${texts.join('\n---\n')}\n\nSummary:`;
      
      const completion = await groq.chat.completions.create({
        model: GROQ_MODEL,
        messages: [{ role: 'user', content: prompt }],
        max_tokens: 100,
        temperature: 0.7
      });
      
      const summary = completion.choices[0]?.message?.content?.trim();
      if (summary) {
        console.log('✅ Groq summary generated');
        return summary;
      }
    } catch (error) {
      console.warn('Groq failed, trying DeepSeek:', error.message);
    }
  }
  
  // Try DeepSeek second
  if (process.env.DEEPSEEK_API_KEY) {
    try {
      const prompt = `Combine the following casts into a concise summary (Max 280 characters):\n\n${texts.join('\n---\n')}\n\nSummary:`;
      
      const completion = await deepseek.chat.completions.create({
        model: 'deepseek-chat',
        messages: [{ role: 'user', content: prompt }],
        max_tokens: 100,
        temperature: 0.7
      });
      
      const summary = completion.choices[0]?.message?.content?.trim();
      if (summary) {
        console.log('✅ DeepSeek summary generated');
        return summary;
      }
    } catch (error) {
      console.warn('DeepSeek failed, falling back to Gemini:', error.message);
    }
  }
  
  // Fallback to Gemini
  if (!genAI) {
    console.warn('Gemini API key not configured, skipping Gemini fallback');
    return null;
  }

  for (let attempt = 0; attempt < retries; attempt++) {
    try {
      // Try gemini-1.5-flash-8b (fastest and most quota-friendly)
      const model = genAI.getGenerativeModel({ model: 'gemini-1.5-flash-8b' });
      
      const prompt = `
      Combine the following casts into a concise summary (Max 280 characters):
      
      ${texts.join('\n---\n')}
      
      Summary:
      `;
      
      // Timeout: 10 seconds
      const timeoutPromise = new Promise((_, reject) =>
        setTimeout(() => reject(new Error('AI summary timeout')), 10000)
      );
      
      const summaryPromise = model.generateContent(prompt);
      const result = await Promise.race([summaryPromise, timeoutPromise]);
      
      return result.response.text();
    } catch (error) {
      lastError = error;
      
      // Rate limit or quota exceeded - return null to trigger retry later
      if (error.message.includes('429') || 
          error.message.includes('RESOURCE_EXHAUSTED') ||
          error.message.includes('quota')) {
        console.warn(`AI rate limit (attempt ${attempt + 1}/${retries}):`, error.message);
        
        // Wait exponential backoff before retry
        if (attempt < retries - 1) {
          const delay = Math.pow(2, attempt) * 1000; // 1s, 2s, 4s
          await new Promise(resolve => setTimeout(resolve, delay));
        }
        continue;
      }
      
      // Other errors - fail immediately
      console.error('AI summary error:', error.message);
      console.error('Full error details:', JSON.stringify({
        name: error.name,
        message: error.message,
        stack: error.stack?.substring(0, 200)
      }));
      throw error;
    }
  }
  
  // All retries failed
  console.error('AI summary failed after all retries:', lastError.message);
  return null;
}

// Translate text to Turkish
async function translateToTurkish(text) {
  if (!text || text.length === 0) {
    return text;
  }

  // Try Groq first
  if (process.env.GROQ_API_KEY) {
    try {
      const prompt = `Translate the following English text to Turkish. Keep the translation natural and fluent:\n\n${text}\n\nTurkish translation:`;
      
      const completion = await groq.chat.completions.create({
        model: GROQ_MODEL,
        messages: [{ role: 'user', content: prompt }],
        max_tokens: 500,
        temperature: 0.3
      });
      
      const translation = completion.choices[0]?.message?.content?.trim();
      if (translation) {
        console.log('✅ Groq translation generated');
        return translation;
      }
    } catch (error) {
      console.warn('Groq translation failed:', error.message);
    }
  }

  // Try DeepSeek second
  if (process.env.DEEPSEEK_API_KEY) {
    try {
      const prompt = `Translate the following English text to Turkish. Keep the translation natural and fluent:\n\n${text}\n\nTurkish translation:`;
      
      const completion = await deepseek.chat.completions.create({
        model: 'deepseek-chat',
        messages: [{ role: 'user', content: prompt }],
        max_tokens: 500,
        temperature: 0.3
      });
      
      const translation = completion.choices[0]?.message?.content?.trim();
      if (translation) {
        console.log('✅ DeepSeek translation generated');
        return translation;
      }
    } catch (error) {
      console.warn('DeepSeek translation failed:', error.message);
    }
  }

  // Fallback to Gemini
  if (!genAI) {
    console.warn('Gemini API key not configured, returning original text');
    return text;
  }

  try {
    const model = genAI.getGenerativeModel({ model: 'gemini-1.5-flash-8b' });
    
    const prompt = `Translate the following English text to Turkish. Keep the translation natural and fluent:\n\n${text}\n\nTurkish translation:`;
    
    const timeoutPromise = new Promise((_, reject) =>
      setTimeout(() => reject(new Error('Translation timeout')), 10000)
    );
    
    const translationPromise = model.generateContent(prompt);
    const result = await Promise.race([translationPromise, timeoutPromise]);
    
    const translation = result.response.text().trim();
    console.log('✅ Gemini translation generated');
    return translation;
  } catch (error) {
    console.error('Translation error:', error.message);
    return text; // Return original text on error
  }
}

module.exports = { generateSummary, translateToTurkish };
