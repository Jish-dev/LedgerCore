import mongoose, { ClientSession } from 'mongoose';
import { env } from './env';

let supportsTransactions: boolean | null = null;

export async function detectTransactionSupport(): Promise<boolean> {
  if (supportsTransactions !== null) return supportsTransactions;
  try {
    const admin = mongoose.connection.db?.admin();
    if (!admin) return false;
    const hello = await admin.command({ hello: 1 });
    supportsTransactions = Boolean(hello.setName || hello.msg === 'isdbgrid');
    return supportsTransactions;
  } catch {
    supportsTransactions = false;
    return false;
  }
}

export function resetTransactionSupportCache(): void {
  supportsTransactions = null;
}

export async function connectDB(uri: string = env.MONGO_URI): Promise<void> {
  if (mongoose.connection.readyState === 1) return;
  await mongoose.connect(uri);
  resetTransactionSupportCache();
  await detectTransactionSupport();
}

export async function disconnectDB(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
    resetTransactionSupportCache();
  }
}

/**
 * Executes a callback inside an ACID MongoDB transaction when connected to a replica set or sharded cluster.
 * In test environments (MongoMemoryReplSet) and replica-set production deployments, this guarantees full atomic rollback.
 */
export async function runInTransaction<T>(
  work: (session: ClientSession | null) => Promise<T>
): Promise<T> {
  const txSupported = await detectTransactionSupport();
  if (!txSupported) {
    return work(null);
  }

  const session = await mongoose.startSession();
  try {
    let result!: T;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}

