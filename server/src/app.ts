import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import { env } from './config/env';
import { errorHandler } from './middleware/errorMiddleware';
import accountingBookRoutes from './routes/accountingBookRoutes';
import authRoutes from './routes/authRoutes';
import coaRoutes from './routes/coaRoutes';
import cutoverRoutes from './routes/cutoverRoutes';
import erpRoutes from './routes/erpRoutes';
import journalRoutes from './routes/journalRoutes';
import periodRoutes from './routes/periodRoutes';
import reconciliationRoutes from './routes/reconciliationRoutes';
import reportRoutes from './routes/reportRoutes';

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: env.CLIENT_URL,
      credentials: true,
    })
  );
  app.use(express.json({ limit: '5mb' }));
  if (env.NODE_ENV !== 'test') {
    app.use(morgan('dev'));
  }

  app.get('/api/health', (_req, res) => {
    res.json({ success: true, status: 'ok', service: 'credence-erp-accounting' });
  });

  app.use('/api', authRoutes);
  app.use('/api/accounting', accountingBookRoutes);
  app.use('/api/accounting', coaRoutes);
  app.use('/api/accounting', journalRoutes);
  app.use('/api/accounting', periodRoutes);
  app.use('/api/accounting', reportRoutes);
  app.use('/api/accounting', reconciliationRoutes);
  app.use('/api/accounting', cutoverRoutes);
  app.use('/api/erp', erpRoutes);

  app.use(errorHandler);
  return app;
}

