import { createApp } from './app';
import { connectDB } from './config/db';
import { env } from './config/env';

async function main() {
  await connectDB(env.MONGO_URI);
  const app = createApp();
  app.listen(env.PORT, () => {
    console.log(`ERP Server running at http://127.0.0.1:${env.PORT}`);
  });
}

main().catch((err) => {
  console.error('Failed to start ERP server:', err);
  process.exit(1);
});

