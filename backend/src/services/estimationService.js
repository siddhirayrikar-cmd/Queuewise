/**
 * Waiting-Time Estimation & Observation Blending Service
 *
 * Core formula:
 *   Base Wait = (queueSize / activeCounters) * avgServiceTime
 *
 * Edge cases:
 *   - If activeCounters <= 0: status is "Counters Currently Closed", loadBadge is "Closed".
 *   - Public observations NEVER overwrite official staff queue counts; they adjust
 *     confidence score and surface discrepancy / consensus indicators.
 */

function roundToNearestFive(n) {
  return Math.max(0, Math.round(n / 5) * 5);
}

function calculateWaitEstimate({
  queueSize = 0,
  activeCounters = 0,
  avgServiceTime = 5,
  isDelayed = false,
  delayReason = '',
}) {
  const safeQueue = Math.max(0, Number(queueSize) || 0);
  const safeCounters = Math.max(0, Number(activeCounters) || 0);
  const safeServiceTime = Math.max(1, Number(avgServiceTime) || 5);

  if (safeCounters === 0) {
    return {
      isClosed: true,
      baseWaitMinutes: 0,
      minWaitMinutes: 0,
      maxWaitMinutes: 0,
      waitRangeLabel: 'Counters Currently Closed',
      loadBadge: 'Closed',
      loadLevel: 'CLOSED',
      queueRangeLabel: `${safeQueue} waiting`,
    };
  }

  const rawBase = (safeQueue / safeCounters) * safeServiceTime;
  const delayBuffer = isDelayed ? Math.max(10, Math.round(rawBase * 0.2)) : 0;
  const effectiveBase = rawBase + delayBuffer;

  let minWait = 0;
  let maxWait = 5;

  if (effectiveBase > 0) {
    const spread = Math.max(5, Math.round(effectiveBase * 0.18));
    minWait = Math.max(0, roundToNearestFive(effectiveBase - spread));
    maxWait = Math.max(minWait + 5, roundToNearestFive(effectiveBase + spread));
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
    baseWaitMinutes: Math.round(effectiveBase),
    minWaitMinutes: minWait,
    maxWaitMinutes: maxWait,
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

  // Freshness score based on official update age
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

function buildRecommendedVisitTimes(hourlyRows = []) {
  const defaultProfile = [
    { hour: 9, label: '09:00 AM', avgWait: 12 },
    { hour: 10, label: '10:00 AM', avgWait: 24 },
    { hour: 11, label: '11:00 AM', avgWait: 36 },
    { hour: 12, label: '12:00 PM', avgWait: 30 },
    { hour: 13, label: '01:00 PM', avgWait: 22 },
    { hour: 14, label: '02:00 PM', avgWait: 18 },
    { hour: 15, label: '03:00 PM', avgWait: 11 },
    { hour: 16, label: '04:00 PM', avgWait: 9 },
    { hour: 17, label: '05:00 PM', avgWait: 15 },
  ];

  const byHour = new Map(defaultProfile.map((p) => [p.hour, { ...p }]));
  hourlyRows.forEach((row) => {
    if (byHour.has(row.hour)) {
      byHour.set(row.hour, {
        ...byHour.get(row.hour),
        avgWait: Math.round(row.avgWait),
      });
    }
  });

  const series = Array.from(byHour.values());
  const bestSlot = series.reduce(
    (best, cur) => (cur.avgWait < best.avgWait ? cur : best),
    series[0]
  );

  return {
    bestWindowLabel: `${bestSlot.label} (est. ~${bestSlot.avgWait} mins)`,
    bestHour: bestSlot.hour,
    hourlyProfile: series,
  };
}

module.exports = {
  calculateWaitEstimate,
  blendObservations,
  buildRecommendedVisitTimes,
};
