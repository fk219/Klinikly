import mongoose from 'mongoose';

/**
 * Atlas and any replica set can run multi-document transactions. Local unit
 * tests often use a standalone mongod, so the caller falls back to the same
 * conditional writes without a session rather than failing the request.
 */
export const supportsTransactions = async (): Promise<boolean> => {
  if (mongoose.connection.readyState !== 1 || !mongoose.connection.db) return false;

  try {
    const hello = (await mongoose.connection.db.admin().command({ hello: 1 })) as {
      setName?: string;
      msg?: string;
    };
    return Boolean(hello.setName) || hello.msg === 'isdbgrid';
  } catch {
    return false;
  }
};

export const withTransaction = async <T>(
  work: (session?: mongoose.ClientSession) => Promise<T>
): Promise<T> => {
  if (!(await supportsTransactions())) return work(undefined);

  const session = await mongoose.startSession();
  try {
    let result!: T;
    await session.withTransaction(
      async () => {
        result = await work(session);
      },
      {
        readConcern: { level: 'snapshot' },
        writeConcern: { w: 'majority' }
      }
    );
    return result;
  } finally {
    await session.endSession();
  }
};
