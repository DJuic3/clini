import path from 'path';
import dotenv from 'dotenv';

dotenv.config({ path: path.resolve(__dirname, '../../../../.env') });
dotenv.config();

export const env = {
  port: Number(process.env.API_PORT || 4000),
  webAdminUrl: process.env.WEB_ADMIN_URL || 'http://localhost:3000',
  jwtSecret: process.env.JWT_SECRET || 'dev-only-change-me',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  resetDeliveryWebhookUrl: process.env.RESET_DELIVERY_WEBHOOK_URL || '',
  mysql: {
    host: process.env.MYSQL_HOST || '127.0.0.1',
    port: Number(process.env.MYSQL_PORT || 3306),
    user: process.env.MYSQL_USER || 'clini_voice',
    password: process.env.MYSQL_PASSWORD || 'clini_voice_secret',
    database: process.env.MYSQL_DATABASE || 'clini_voice_ai',
  },
  playground: {
    /** Optional Tavily key for richer web search results. */
    tavilyApiKey:
      process.env.TAVILY_API_KEY || process.env.PLAYGROUND_SEARCH_API_KEY || '',
    /** Optional Brave Search API key. */
    braveApiKey: process.env.BRAVE_SEARCH_API_KEY || '',
  },
};
