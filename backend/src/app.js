const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const mongoose = require('mongoose');
const cookieParser = require('cookie-parser');

const authRoutes = require('./routes/authRoutes');
const officeRoutes = require('./routes/officeRoutes');
const queueRoutes = require('./routes/queueRoutes');
const counterRoutes = require('./routes/counterRoutes');
const analyticsRoutes = require('./routes/analyticsRoutes');
const ticketRoutes = require('./routes/ticketRoutes');
const { notFound, errorHandler } = require('./middleware/errorHandler');
const { getAllowedOrigins, csrfProtection } = require('./middleware/csrf');

const app = express();

app.use(helmet());
app.use(
  cors({
    origin(origin, callback) {
      if (!origin) return callback(null, true);
      const allowed = getAllowedOrigins();
      if (allowed.includes(origin)) {
        return callback(null, true);
      }
      const err = new Error('CORS origin not allowed');
      err.statusCode = 403;
      return callback(err);
    },
    credentials: true,
  })
);
app.use(cookieParser());
app.use(express.json({ limit: '1mb' }));
if (process.env.NODE_ENV !== 'test') {
  app.use(morgan('dev'));
}

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'queuewise-api',
    database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
    timestamp: new Date().toISOString(),
  });
});

app.use('/api', csrfProtection);

app.use('/api/auth', authRoutes);
app.use('/api/offices', officeRoutes);
app.use('/api/queues', queueRoutes);
app.use('/api/counters', counterRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/tickets', ticketRoutes);

app.use(notFound);
app.use(errorHandler);

module.exports = app;
