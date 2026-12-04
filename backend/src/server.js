require('dotenv').config();
const http = require('http');
const app = require('./app');
const { connectDB } = require('./config/db');
const { seedDatabase } = require('./seed/seedData');
const { User } = require('./models/User');
const { initSocketServer } = require('./services/socket');

const PORT = process.env.PORT || 5000;

async function startServer() {
  const { inMemory } = await connectDB();

  if (inMemory) {
    const userCount = await User.countDocuments();
    if (userCount === 0) {
      await seedDatabase({ silent: false });
    }
  }

  const server = http.createServer(app);
  initSocketServer(server);

  server.listen(PORT, () => {
    console.log(`QueueWise API & Socket.IO server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start QueueWise server:', err);
  process.exit(1);
});
