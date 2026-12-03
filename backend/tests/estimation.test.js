const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const {
  calculateWaitEstimate,
  blendObservations,
  buildRecommendedVisitTimes,
} = require('../src/services/estimationService');

describe('Waiting-Time Estimation Engine', () => {
  it('computes base wait and range using (queueSize / activeCounters) * avgServiceTime', () => {
    const est = calculateWaitEstimate({
      queueSize: 12,
      activeCounters: 2,
      avgServiceTime: 5,
    });
    assert.equal(est.isClosed, false);
    assert.equal(est.baseWaitMinutes, 30);
    assert.equal(est.minWaitMinutes, 25);
    assert.equal(est.maxWaitMinutes, 35);
    assert.equal(est.waitRangeLabel, '25–35 mins');
    assert.equal(est.loadBadge, 'Moderate');
    assert.equal(est.loadLevel, 'MODERATE');
  });

  it('handles zero active counters edge case', () => {
    const est = calculateWaitEstimate({
      queueSize: 10,
      activeCounters: 0,
      avgServiceTime: 5,
    });
    assert.equal(est.isClosed, true);
    assert.equal(est.loadBadge, 'Closed');
    assert.equal(est.waitRangeLabel, 'Counters Currently Closed');
  });

  it('classifies low and high loads with delay multiplier', () => {
    const low = calculateWaitEstimate({ queueSize: 2, activeCounters: 2, avgServiceTime: 4 });
    assert.equal(low.loadBadge, 'Low');
    assert.equal(low.loadLevel, 'LOW');

    const delayed = calculateWaitEstimate({
      queueSize: 4,
      activeCounters: 2,
      avgServiceTime: 5,
      isDelayed: true,
      delayReason: 'System downtime',
    });
    assert.equal(delayed.loadLevel, 'HIGH');
    assert.equal(delayed.loadBadge, 'High (Delayed)');
  });

  it('blends recent observations without overriding official estimate', () => {
    const estimate = calculateWaitEstimate({ queueSize: 12, activeCounters: 2, avgServiceTime: 5 });
    const insight = blendObservations({
      estimate,
      lastOfficialUpdateAt: new Date(),
      observations: [
        { crowdLevel: 'MODERATE', createdAt: new Date() },
        { crowdLevel: 'MODERATE', createdAt: new Date() },
      ],
    });
    assert.equal(insight.discrepancyFlag, false);
    assert.equal(insight.crowdConsensus, 'MODERATE');
    assert.ok(insight.confidenceScore >= 90);
  });

  it('returns recommended visit window from hourly profile', () => {
    const rec = buildRecommendedVisitTimes([
      { hour: 11, avgWait: 45 },
      { hour: 16, avgWait: 6 },
    ]);
    assert.equal(rec.bestHour, 16);
    assert.ok(rec.bestWindowLabel.includes('04:00 PM'));
  });
});
