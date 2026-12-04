const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const { getAllowedOrigins } = require('../middleware/csrf');
const { getJwtSecret, canAccessOffice } = require('../middleware/auth');
const { User } = require('../models/User');
const Office = require('../models/Office');

let ioInstance = null;

function parseCookies(cookieHeader = '') {
  const result = {};
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const k = part.slice(0, idx).trim();
      const v = decodeURIComponent(part.slice(idx + 1).trim());
      result[k] = v;
    }
  }
  return result;
}

function initSocketServer(httpServer) {
  ioInstance = new Server(httpServer, {
    cors: {
      origin: getAllowedOrigins(),
      credentials: true,
    },
  });

  // Authenticate socket connection via httpOnly cookie or handshake auth token
  ioInstance.use(async (socket, next) => {
    try {
      const cookies = parseCookies(socket.handshake.headers?.cookie || '');
      const token = cookies.qw_access_token || socket.handshake.auth?.token || null;
      if (!token) {
        socket.user = null;
        return next();
      }
      const decoded = jwt.verify(token, getJwtSecret());
      const user = await User.findById(decoded.sub).lean();
      if (user && user.isActive) {
        socket.user = {
          id: user._id.toString(),
          name: user.name,
          email: user.email,
          role: user.role,
          organizationId: user.organizationId ? user.organizationId.toString() : null,
          officeId: user.officeId ? user.officeId.toString() : null,
        };
      } else {
        socket.user = null;
      }
      return next();
    } catch {
      socket.user = null;
      return next();
    }
  });

  ioInstance.on('connection', (socket) => {
    socket.on('joinBranch', async (branchId, ack) => {
      try {
        if (!branchId || !mongoose.Types.ObjectId.isValid(branchId)) {
          if (typeof ack === 'function') ack({ ok: false, message: 'Invalid branch ID.' });
          return;
        }
        const office = await Office.findById(branchId).select('_id isActive').lean();
        if (!office) {
          if (typeof ack === 'function') ack({ ok: false, message: 'Branch not found.' });
          return;
        }
        if (!office.isActive && !(await canAccessOffice(socket.user, branchId))) {
          if (typeof ack === 'function') ack({ ok: false, message: 'Forbidden.' });
          return;
        }
        await socket.join(`branch:${branchId}`);
        if (typeof ack === 'function') ack({ ok: true, branchId });
      } catch {
        if (typeof ack === 'function') ack({ ok: false, message: 'Failed to join branch room.' });
      }
    });

    socket.on('leaveBranch', (branchId) => {
      if (branchId) {
        void socket.leave(`branch:${branchId}`);
      }
    });
  });

  return ioInstance;
}

function emitQueueUpdated(branchId, payload = {}) {
  if (!ioInstance || !branchId) return;
  const eventPayload = {
    branchId: branchId.toString(),
    officeId: branchId.toString(),
    timestamp: new Date().toISOString(),
    ...payload,
  };
  ioInstance.to(`branch:${branchId.toString()}`).emit('queueUpdated', eventPayload);
  ioInstance.emit('directoryUpdated', eventPayload);
}

function getIO() {
  return ioInstance;
}

module.exports = {
  initSocketServer,
  emitQueueUpdated,
  getIO,
};
