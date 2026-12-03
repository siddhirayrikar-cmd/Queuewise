require('dotenv').config();
const app = require('./app');
const { connectDB } = require('./config/db');
const { seedDatabase } = require('./seed/seedData');
const { User } = require('./models/User');

const PORT = process.env.PORT || 5000;

async function startServer() {
  const { inMemory } = await connectDB();

  if (inMemory) {
    const userCount = await User.countDocuments();
    if (userCount === 0) {
      await seedDatabase({ silent: false });
    }
  }

  app.listen(PORT, () => {
    console.log(`QueueWise API server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start QueueWise server:', err);
  process.exit(1);
});
