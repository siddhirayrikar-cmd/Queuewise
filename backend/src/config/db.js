const mongoose = require('mongoose');

let memoryServer = null;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function connectDB(options = {}) {
  const uri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/queuewise';
  const useMemory =
    process.env.USE_MEMORY_DB === 'true' ||
    (process.env.NODE_ENV === 'test' && process.env.USE_IN_MEMORY_DB === 'true');

  if (useMemory) {
    console.warn(
      '========================================================================\n' +
        'WARNING: USE_MEMORY_DB=true is enabled. Running on ephemeral in-memory\n' +
        'MongoDB. ALL DATA WILL BE LOST WHEN THE SERVER STOPS.\n' +
        '========================================================================'
    );
    return connectInMemory();
  }

  const maxRetries = options.maxRetries ?? 3;
  const baseDelayMs = options.baseDelayMs ?? 1000;
  let lastErr = null;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      await mongoose.connect(uri, { serverSelectionTimeoutMS: options.timeoutMs ?? 10000 });
      console.log(`MongoDB connected: ${mongoose.connection.host} (db: ${mongoose.connection.name})`);
      return { inMemory: false };
    } catch (err) {
      lastErr = err;
      if (attempt < maxRetries) {
        const delay = baseDelayMs * Math.pow(2, attempt - 1);
        console.warn(
          `MongoDB connection attempt ${attempt}/${maxRetries} failed (${err.message}). Retrying in ${delay}ms...`
        );
        await sleep(delay);
      }
    }
  }

  throw new Error(
    `Failed to connect to MongoDB at ${uri} after ${maxRetries} attempts: ${lastErr?.message}`
  );
}

async function connectInMemory() {
  const { MongoMemoryServer } = require('mongodb-memory-server');
  memoryServer = await MongoMemoryServer.create();
  const memUri = memoryServer.getUri();
  await mongoose.connect(memUri);
  console.log('MongoDB connected: in-memory MongoMemoryServer');
  return { inMemory: true };
}

async function disconnectDB() {
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}

module.exports = { connectDB, disconnectDB };
