const { EventEmitter } = require('events');

// In-process event bus; structured so it can be swapped for Redis pub/sub later
class QueueEventBus {
  constructor() {
    this.emitter = new EventEmitter();
    this.emitter.setMaxListeners(200);
  }

  publishOfficeUpdate(officeId, payload = {}) {
    if (!officeId) return;
    const channel = `office:${officeId.toString()}`;
    this.emitter.emit(channel, {
      officeId: officeId.toString(),
      timestamp: new Date().toISOString(),
      ...payload,
    });
  }

  subscribeOfficeUpdates(officeId, handler) {
    const channel = `office:${officeId.toString()}`;
    this.emitter.on(channel, handler);
    return () => {
      this.emitter.off(channel, handler);
    };
  }
}

module.exports = new QueueEventBus();
