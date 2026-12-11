import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

let mongoServer: MongoMemoryServer | null = null;

export async function connectTestDatabase(): Promise<void> {
  const workspaceCacheDir = path.resolve(
    __dirname,
    '../../../node_modules/.cache/mongodb-memory-server',
  );
  const downloadDir =
    process.env.MONGOMS_DOWNLOAD_DIR ||
    (fs.existsSync(workspaceCacheDir) ? workspaceCacheDir : undefined);

  mongoServer = await MongoMemoryServer.create(
    downloadDir ? { binary: { downloadDir } } : undefined,
  );
  const uri = mongoServer.getUri();
  // Provide os adapter explicitly so MongoDB driver 7.x client metadata works inside Jest's VM
  await mongoose.connect(uri, { runtimeAdapters: { os } });
}

export async function clearTestDatabase(): Promise<void> {
  const collections = mongoose.connection.collections;
  await Promise.all(
    Object.values(collections).map((collection) => collection.deleteMany({})),
  );
}

export async function disconnectTestDatabase(): Promise<void> {
  await mongoose.connection.dropDatabase();
  await mongoose.connection.close();
  if (mongoServer) {
    await mongoServer.stop();
    mongoServer = null;
  }
}
