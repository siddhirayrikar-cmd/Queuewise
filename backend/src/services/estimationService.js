/**
 * Waiting-Time Estimation & Observation Blending Service
 *
 * Core formula:
 *   Base Wait = (effectiveQueue / activeCounters) * effectiveServiceTime
 *   where effectiveQueue = queueSize * (1 - abandonmentRate)
 *
 * Edge cases:
 *   - If activeCounters <= 0: status is "Counters Currently Closed", unavailable: true,
 *     expectedWaitMinutes/lowWaitMinutes/highWaitMinutes are null (never Infinity or NaN).
 *   - Public observations NEVER overwrite official staff queue counts; they adjust
 *     confidence score and surface discrepancy / consensus indicators.
 */

function roundToNearestFive(n) {
  return Math.max(0, Math.round(n / 5) * 5);
}

function computeRecencyWeightedAvg(durations = [], alpha = 0.35) {
  const clean = (Array.isArray(durations) ? durations : []).filter(
    (d) => typeof d === 'number' && Number.isFinite(d) && d > 0
  );
  if (clean.length === 0) return null;
  let ewma = clean[0];
  for (let i = 1; i < clean.length; i++) {
    ewma = alpha * clean[i] + (1 - alpha) * ewma;
  }
  return ewma;
}

function computePercentile(sortedValues, p) {
  if (!sortedValues || sortedValues.length === 0) return null;
  if (sortedValues.length === 1) return sortedValues[0];
  const idx = (sortedValues.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sortedValues[lo];
  return sortedValues[lo] + (sortedValues[hi] - sortedValues[lo]) * (idx - lo);
}

function estimateAbandonmentRate(events = []) {
  if (!Array.isArray(events) || events.length === 0) return 0;
  let totalDecrements = 0;
  let noShowsOrDropoffs = 0;
  for (const ev of events) {
    if (ev.status === 'SERVED') {
      totalDecrements += 1;
    } else if (ev.status === 'NO_SHOW' || ev.status === 'CANCELLED' || ev.type === 'ABANDONED') {
      totalDecrements += 1;
      noShowsOrDropoffs += 1;
    }
  }
  if (totalDecrements === 0) return 0;
  return Math.max(0, Math.min(0.9, noShowsOrDropoffs / totalDecrements));
}

function calculateWaitEstimate({
  queueSize = 0,
  activeCounters = 0,
  avgServiceTime = 5,
  serviceDurations = null,
  abandonmentRate = 0,
  isDelayed = false,
  delayReason = '',
}) {
  const safeQueue = Math.max(0, Number(queueSize) || 0);
  const safeCounters = Math.max(0, Number(activeCounters) || 0);
  const fallbackServiceTime = Math.max(1, Number(avgServiceTime) || 5);
  const safeAbandonment = Math.max(0, Math.min(0.9, Number(abandonmentRate) || 0));

  if (safeCounters === 0) {
    return {
      isClosed: true,
      unavailable: true,
      expectedWaitMinutes: null,
      lowWaitMinutes: null,
      highWaitMinutes: null,
      baseWaitMinutes: 0,
      minWaitMinutes: 0,
      maxWaitMinutes: 0,
      effectiveServiceTime: fallbackServiceTime,
      abandonmentRate: safeAbandonment,
      waitRangeLabel: 'Counters Currently Closed',
      loadBadge: 'Closed',
      loadLevel: 'CLOSED',
      queueRangeLabel: `${safeQueue} waiting`,
    };
  }

  const cleanDurations = (Array.isArray(serviceDurations) ? serviceDurations : [])
    .filter((d) => typeof d === 'number' && Number.isFinite(d) && d > 0);
  const ewmaServiceTime = computeRecencyWeightedAvg(cleanDurations);
  const effectiveServiceTime = ewmaServiceTime !== null ? Math.max(1, ewmaServiceTime) : fallbackServiceTime;

  const effectiveQueue = safeQueue * (1 - safeAbandonment);
  const rawBase = (effectiveQueue / safeCounters) * effectiveServiceTime;
  const delayBuffer = isDelayed ? Math.max(10, Math.round(rawBase * 0.2)) : 0;
  const effectiveBase = rawBase + delayBuffer;

  let lowWait = 0;
  let highWait = 0;
  let minWait = 0;
  let maxWait = 5;

  if (effectiveBase > 0) {
    if (cleanDurations.length >= 2) {
      const sorted = [...cleanDurations].sort((a, b) => a - b);
      const p25 = computePercentile(sorted, 0.25);
      const p75 = computePercentile(sorted, 0.75);
      const rawLow = (effectiveQueue / safeCounters) * Math.max(1, p25) + (isDelayed ? delayBuffer * 0.8 : 0);
      const rawHigh = (effectiveQueue / safeCounters) * Math.max(1, p75) + delayBuffer;
      lowWait = Math.max(0, Math.round(rawLow));
      highWait = Math.max(lowWait + 1, Math.round(rawHigh));
      minWait = Math.max(0, roundToNearestFive(lowWait));
      maxWait = Math.max(minWait + 5, roundToNearestFive(highWait));
    } else {
      const spread = Math.max(5, Math.round(effectiveBase * 0.18));
      lowWait = Math.max(0, Math.round(effectiveBase - spread));
      highWait = Math.max(lowWait + 1, Math.round(effectiveBase + spread));
      minWait = Math.max(0, roundToNearestFive(effectiveBase - spread));
      maxWait = Math.max(minWait + 5, roundToNearestFive(effectiveBase + spread));
    }
  } else {
    minWait = 0;
    maxWait = 5;
  }

  let loadBadge = 'Low';
  let loadLevel = 'LOW';
  if (isDelayed || effectiveBase > 35) {
    loadBadge = isDelayed && delayReason ? 'High (Delayed)' : 'High';
    loadLevel = 'HIGH';
  } else if (effectiveBase >= 15) {
    loadBadge = 'Moderate';
    loadLevel = 'MODERATE';
  }

  const queueLow = Math.max(0, safeQueue - 2);
  const queueHigh = safeQueue + 2;

  return {
    isClosed: false,
    unavailable: false,
    expectedWaitMinutes: Math.round(effectiveBase),
    lowWaitMinutes: lowWait,
    highWaitMinutes: highWait,
    baseWaitMinutes: Math.round(effectiveBase),
    minWaitMinutes: minWait,
    maxWaitMinutes: maxWait,
    effectiveServiceTime: Math.round(effectiveServiceTime * 10) / 10,
    abandonmentRate: safeAbandonment,
    waitRangeLabel: `${minWait}–${maxWait} mins`,
    loadBadge,
    loadLevel,
    queueRangeLabel: safeQueue === 0 ? '0 visitors' : `~${queueLow}–${queueHigh} visitors`,
  };
}

function blendObservations({ estimate, lastOfficialUpdateAt, observations = [] }) {
  const now = Date.now();
  const officialAgeMins = lastOfficialUpdateAt
    ? Math.max(0, Math.round((now - new Date(lastOfficialUpdateAt).getTime()) / 60000))
    : 999;

  let confidenceScore = 92;
  if (officialAgeMins > 120) confidenceScore = 55;
  else if (officialAgeMins > 45) confidenceScore = 72;
  else if (officialAgeMins > 20) confidenceScore = 84;

  const recentCutoff = now - 45 * 60 * 1000;
  const recentObs = observations.filter(
    (o) => new Date(o.createdAt).getTime() >= recentCutoff
  );

  if (recentObs.length === 0) {
    return {
      confidenceScore,
      confidenceLabel: confidenceScore >= 80 ? 'High' : confidenceScore >= 65 ? 'Medium' : 'Low',
      officialAgeMinutes: officialAgeMins,
      recentObservationCount: 0,
      crowdConsensus: null,
      discrepancyFlag: false,
      blendedNote:
        officialAgeMins <= 20
          ? 'Verified by recent official staff update'
          : 'Based on latest official staff update',
    };
  }

  const counts = { LOW: 0, MODERATE: 0, HIGH: 0 };
  recentObs.forEach((o) => {
    if (counts[o.crowdLevel] !== undefined) counts[o.crowdLevel] += 1;
  });

  const consensus = Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0];
  const matchesOfficial =
    estimate.loadLevel === 'CLOSED' ? false : consensus === estimate.loadLevel;

  if (matchesOfficial) {
    confidenceScore = Math.min(99, confidenceScore + 6);
  } else {
    confidenceScore = Math.max(40, confidenceScore - 15);
  }

  return {
    confidenceScore,
    confidenceLabel: confidenceScore >= 80 ? 'High' : confidenceScore >= 65 ? 'Medium' : 'Low',
    officialAgeMinutes: officialAgeMins,
    recentObservationCount: recentObs.length,
    crowdConsensus: consensus,
    discrepancyFlag: !matchesOfficial && estimate.loadLevel !== 'CLOSED',
    blendedNote: matchesOfficial
      ? `${recentObs.length} recent visitor report(s) confirm official status`
      : `${recentObs.length} visitor report(s) suggest ${consensus.toLowerCase()} crowd (official count preserved)`,
  };
}

const BUSINESS_HOURS = [
  { hour: 9, label: '09:00 AM' },
  { hour: 10, label: '10:00 AM' },
  { hour: 11, label: '11:00 AM' },
  { hour: 12, label: '12:00 PM' },
  { hour: 13, label: '01:00 PM' },
  { hour: 14, label: '02:00 PM' },
  { hour: 15, label: '03:00 PM' },
  { hour: 16, label: '04:00 PM' },
  { hour: 17, label: '05:00 PM' },
];

function buildRecommendedVisitTimes(hourlyRows = [], { minSamples = 3 } = {}) {
  const rowByHour = new Map();
  for (const row of hourlyRows) {
    rowByHour.set(row.hour, row);
  }

  const series = BUSINESS_HOURS.map(({ hour, label }) => {
    const row = rowByHour.get(hour);
    const sampleCount = row ? Number(row.sampleCount ?? 1) : 0;
    const avgWait = row && typeof row.avgWait === 'number' ? Math.round(row.avgWait) : null;

    if (!row || sampleCount < minSamples || avgWait === null) {
      return {
        hour,
        label,
        avgWait: null,
        sampleCount,
        confidence: 'insufficient_data',
        source: 'insufficient_data',
      };
    }

    return {
      hour,
      label,
      avgWait,
      sampleCount,
      confidence: sampleCount >= 10 ? 'high' : 'medium',
      source: 'historical',
    };
  });

  const qualified = series.filter((s) => s.avgWait !== null);
  const hasEnoughData = qualified.length > 0;
  const bestSlot = hasEnoughData
    ? qualified.reduce((best, cur) => (cur.avgWait < best.avgWait ? cur : best), qualified[0])
    : null;

  return {
    hasEnoughData,
    bestWindowLabel: bestSlot
      ? `${bestSlot.label} (est. ~${bestSlot.avgWait} mins)`
      : 'Not enough data yet',
    bestHour: bestSlot ? bestSlot.hour : null,
    hourlyProfile: series,
  };
}

module.exports = {
  computeRecencyWeightedAvg,
  computePercentile,
  estimateAbandonmentRate,
  calculateWaitEstimate,
  blendObservations,
  buildRecommendedVisitTimes,
};
