// Конфигурационный файл для хранения всех токенов и ID

// Базовый URL сервера для API вызовов
export const BASE_URL = process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000';

// Telegram конфигурация
export const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN || '7755698921:AAES7V3PZNa2Z9u-Z09uvmdDtxqcNDagZMg';
export const TELEGRAM_ADMIN_CHAT_ID = process.env.TELEGRAM_ADMIN_CHAT_ID || '';

// CryptoBot конфигурация
export const CRYPTOBOT_TOKEN = process.env.CRYPTOBOT_TOKEN || '370380:AAvOrHATKw8u3BvAcSlbBXMTMH6mBwz1swL';

// База данных
export const DB_CONFIG = {
  user: process.env.DB_USER || "btsetrade",
  password: process.env.DB_PASSWORD || "btsetrade",
  host: process.env.DB_HOST || "78.27.236.56",
  port: parseInt(process.env.DB_PORT || "5433"),
  database: process.env.DB_NAME || "btsetrade",
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000,
};

// Настройки по умолчанию
export const DEFAULT_MINIMAL_WITHDRAW = 1; // USDT
export const DEFAULT_MINIMAL_DEPOSIT = 1; // USDT
export const DEFAULT_RUB_RATE = 0.011; // ~90 RUB за 1 USDT 