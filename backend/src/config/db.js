const mongoose = require('mongoose');

let memoryServer = null;

async function connectDB() {
  const uri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/queuewise';
  const useMemory = process.env.USE_IN_MEMORY_DB === 'true';

  if (useMemory) {
    return connectInMemory();
  }

  try {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
    console.log(`MongoDB connected: ${mongoose.connection.host} (db: ${mongoose.connection.name})`);
    return { inMemory: false };
  } catch (err) {
    if (process.env.ALLOW_IN_MEMORY_FALLBACK === 'true' && process.env.NODE_ENV !== 'production') {
      console.warn(`Local/remote MongoDB unavailable (${err.message}). Falling back to in-memory MongoDB...`);
      return connectInMemory();
    }
    console.error(`MongoDB connection failed: ${err.message}`);
    throw err;
  }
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
