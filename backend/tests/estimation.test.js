const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const {
  calculateWaitEstimate,
  blendObservations,
  buildRecommendedVisitTimes,
  estimateAbandonmentRate,
} = require('../src/services/estimationService');

describe('Waiting-Time Estimation Engine', () => {
  it('computes base wait and range using (queueSize / activeCounters) * avgServiceTime', () => {
    const est = calculateWaitEstimate({
      queueSize: 12,
      activeCounters: 2,
      avgServiceTime: 5,
    });
    assert.equal(est.isClosed, false);
    assert.equal(est.unavailable, false);
    assert.equal(est.expectedWaitMinutes, 30);
    assert.equal(est.baseWaitMinutes, 30);
    assert.equal(est.minWaitMinutes, 25);
    assert.equal(est.maxWaitMinutes, 35);
    assert.equal(est.waitRangeLabel, '25–35 mins');
    assert.equal(est.loadBadge, 'Moderate');
    assert.equal(est.loadLevel, 'MODERATE');
  });

  it('handles zero active counters edge case without Infinity or NaN', () => {
    const est = calculateWaitEstimate({
      queueSize: 10,
      activeCounters: 0,
      avgServiceTime: 5,
    });
    assert.equal(est.isClosed, true);
    assert.equal(est.unavailable, true);
    assert.equal(est.expectedWaitMinutes, null);
    assert.equal(est.lowWaitMinutes, null);
    assert.equal(est.highWaitMinutes, null);
    assert.equal(est.loadBadge, 'Closed');
    assert.equal(est.waitRangeLabel, 'Counters Currently Closed');
  });

  it('uses recency-weighted durations, p25/p75 variance range, and abandonment factor', () => {
    const est = calculateWaitEstimate({
      queueSize: 10,
      activeCounters: 2,
      avgServiceTime: 5,
      serviceDurations: [2, 2, 4, 20, 12],
      abandonmentRate: 0.2,
    });
    assert.equal(est.isClosed, false);
    assert.ok(est.effectiveServiceTime > 5);
    assert.ok(est.lowWaitMinutes < est.highWaitMinutes);
    assert.equal(est.abandonmentRate, 0.2);

    const rate = estimateAbandonmentRate([
      { status: 'SERVED' },
      { status: 'SERVED' },
      { status: 'NO_SHOW' },
      { status: 'CANCELLED' },
    ]);
    assert.equal(rate, 0.5);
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

  it('returns insufficient_data for empty/sparse hours and hasEnoughData: false when branch is new', () => {
    const empty = buildRecommendedVisitTimes([]);
    assert.equal(empty.hasEnoughData, false);
    assert.equal(empty.bestHour, null);
    assert.equal(empty.bestWindowLabel, 'Not enough data yet');
    assert.ok(empty.hourlyProfile.every((h) => h.avgWait === null && h.confidence === 'insufficient_data'));

    const rec = buildRecommendedVisitTimes([
      { hour: 11, avgWait: 45, sampleCount: 5 },
      { hour: 16, avgWait: 6, sampleCount: 12 },
      { hour: 9, avgWait: 2, sampleCount: 1 }, // below minSamples=3, should be ignored
    ]);
    assert.equal(rec.hasEnoughData, true);
    assert.equal(rec.bestHour, 16);
    assert.ok(rec.bestWindowLabel.includes('04:00 PM'));
    const h9 = rec.hourlyProfile.find((h) => h.hour === 9);
    assert.equal(h9.avgWait, null);
    assert.equal(h9.confidence, 'insufficient_data');
  });
});
