import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { seedAdmin } from './seedAdmin';

dotenv.config();

async function runSeed(): Promise<void> {
  const mongoUri = process.env.MONGO_URI?.trim();
  if (!mongoUri) {
    throw new Error('MONGO_URI environment variable must be configured');
  }

  await mongoose.connect(mongoUri);
  try {
    const admin = await seedAdmin();
    console.log(`Seeded admin account: ${admin.email} (${admin.id})`);
  } finally {
    await mongoose.disconnect();
  }
}

runSeed().catch((error: unknown) => {
  console.error('Admin seed failed:', error);
  process.exit(1);
});
