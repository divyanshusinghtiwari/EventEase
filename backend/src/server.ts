import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { loadRuntimeEnv } from './infrastructure/config/env';
import { createApp } from './presentation/app';

dotenv.config();

async function startServer(): Promise<void> {
  const env = loadRuntimeEnv();
  await mongoose.connect(env.mongoUri);
  const app = createApp();

  app.listen(env.port, () => {
    console.log(`EventEase backend listening on port ${env.port}`);
  });
}

startServer().catch((error: unknown) => {
  console.error('Failed to start EventEase backend:', error);
  process.exit(1);
});
