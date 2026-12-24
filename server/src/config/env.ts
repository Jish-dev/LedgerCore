import dotenv from 'dotenv';

dotenv.config();

export const env = {
  NODE_ENV: process.env.NODE_ENV || 'development',
  PORT: Number(process.env.PORT || 5001),
  CLIENT_URL: process.env.CLIENT_URL || 'http://localhost:5174',
  MONGO_URI: process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/erp_accounting',
  JWT_SECRET: process.env.JWT_SECRET || 'erp_accounting_dev_secret_key_change_in_production_2026',
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '12h',
};

