import React, { useEffect, useState, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeft, Clock, MapPin, AlertTriangle, Plus, ShieldCheck } from 'lucide-react';
import { api } from '../services/api';
import { OfficeFullResponse } from '../types';
import { QueueBadge } from '../components/QueueBadge';
import { ObservationModal } from '../components/ObservationModal';
import { useQueuePolling } from '../hooks/useQueuePolling';

export const OfficeDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<OfficeFullResponse | null>(null);
  const [activeDeptId, setActiveDeptId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalServiceId, setModalServiceId] = useState<string | undefined>(undefined);

  const fetchDetail = useCallback(async () => {
    if (!id) return;
    try {
      const res = await api.get(`/offices/${id}`);
      setData(res.data);
      if (!activeDeptId && res.data.departments?.length > 0) {
        setActiveDeptId(res.data.departments[0]._id);
      }
    } catch (err) {
      console.error('Failed to load branch detail:', err);
    } finally {
      setLoading(false);
    }
  }, [id, activeDeptId]);

  useEffect(() => {
    void fetchDetail();
  }, [fetchDetail]);

  useQueuePolling(fetchDetail, 15000, true, id);

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-12 text-center text-sm text-slate-500">
        Loading branch telemetry...
      </div>
    );
  }

  if (!data) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-12 text-center">
        <p className="text-sm text-slate-600">Branch not found.</p>
        <Link to="/" className="text-teal-700 font-medium text-sm mt-2 inline-block">
          Back to Branch Directory
        </Link>
      </div>
    );
  }

  const { office, departments, recommendedTimes, recentObservations } = data;
  const activeDept = departments.find((d) => d._id === activeDeptId) || departments[0];
  const allServices = departments.flatMap((d) => d.services);
  const maxHourlyWait = Math.max(
    ...recommendedTimes.hourlyProfile.map((h) => h.avgWait ?? 0),
    1
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
      <Link
        to="/"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900"
      >
        <ArrowLeft className="w-3.5 h-3.5" /> Branch Directory
      </Link>

      {/* Branch Header */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className="font-medium text-teal-700 uppercase tracking-wider">
              {office.category}
            </span>
            <span>•</span>
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" /> {office.operatingHours}
            </span>
          </div>
          <h1 className="text-xl font-semibold text-slate-900 mt-1">{office.name}</h1>
          <p className="text-sm text-slate-500 flex items-center gap-1.5 mt-0.5">
            <MapPin className="w-3.5 h-3.5 text-slate-400" />
            {office.address}, {office.city}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="text-left md:text-right">
            <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">
              Recommended Visit
            </div>
            <div className="text-sm font-semibold text-teal-700">
              {recommendedTimes.bestWindowLabel}
            </div>
          </div>

          <button
            onClick={() => {
              setModalServiceId(activeDept?.services[0]?._id);
              setModalOpen(true);
            }}
            className="px-3.5 py-2 rounded-md bg-teal-700 hover:bg-teal-600 text-white text-sm font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer min-h-[40px]"
          >
            <Plus className="w-4 h-4" />
            Add Observation
          </button>
        </div>
      </div>

      {/* Department Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="flex flex-wrap gap-1.5">
          {departments.map((dept) => (
            <button
              key={dept._id}
              onClick={() => setActiveDeptId(dept._id)}
              className={`px-3.5 py-1.5 rounded-md text-sm font-medium transition-colors cursor-pointer ${
                activeDept?._id === dept._id
                  ? 'bg-slate-900 text-white'
                  : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              {dept.name}
            </button>
          ))}
        </div>
        <span className="text-xs text-slate-500">Auto-refreshing every 15s</span>
      </div>

      {/* Main Content */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 space-y-4">
          {/* Counters Strip */}
          {activeDept && (
            <div className="bg-white border border-slate-200 rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700">
                Counters ({activeDept.openCountersCount} Open, {activeDept.closedCountersCount}{' '}
                Closed)
              </span>
              <div className="flex flex-wrap gap-1.5">
                {activeDept.counters.map((c) => (
                  <span
                    key={c._id}
                    className={`px-2 py-0.5 rounded text-xs font-medium border ${
                      c.status === 'OPEN'
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : 'bg-slate-100 text-slate-600 border-slate-200'
                    }`}
                  >
                    {c.name}: {c.status}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Services List */}
          {activeDept?.services.map((svc) => (
            <div
              key={svc._id}
              className="bg-white border border-slate-200 rounded-lg p-5 space-y-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">{svc.name}</h2>
                  <p className="text-xs text-slate-500 mt-0.5">{svc.description}</p>
                </div>
                <QueueBadge loadLevel={svc.estimate.loadLevel} label={svc.estimate.loadBadge} />
              </div>

              {svc.queue?.isDelayed && svc.queue.delayReason && (
                <div className="px-3 py-2 rounded-md bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>
                    <strong>Delay Notice:</strong> {svc.queue.delayReason}
                  </span>
                </div>
              )}

              {/* Flat Metric Row */}
              <div className="grid grid-cols-3 gap-4 py-3 border-y border-slate-100">
                <div>
                  <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">
                    Est. Wait
                  </div>
                  <div className="text-lg font-bold text-slate-900 tabular-nums mt-0.5">
                    {svc.estimate.waitRangeLabel}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">
                    Queue Size
                  </div>
                  <div className="text-sm font-semibold text-slate-800 mt-1">
                    {svc.estimate.queueRangeLabel}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">
                    Pace / Counters
                  </div>
                  <div className="text-sm font-semibold text-slate-800 mt-1 tabular-nums">
                    {svc.queue?.avgServiceTime || svc.avgServiceTimeMinutes}m • {svc.openCounters}{' '}
                    open
                  </div>
                </div>
              </div>

              {/* Provenance */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                <div className="flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-teal-600" />
                  <span>
                    Official sync:{' '}
                    <strong className="font-medium text-slate-700">
                      {svc.observationInsight.officialAgeMinutes < 1
                        ? 'Just now'
                        : `${svc.observationInsight.officialAgeMinutes}m ago`}
                    </strong>
                  </span>
                  <span>•</span>
                  <span>
                    Confidence:{' '}
                    <strong className="font-medium text-slate-700">
                      {svc.observationInsight.confidenceLabel} (
                      {svc.observationInsight.confidenceScore}%)
                    </strong>
                  </span>
                </div>
                <span className="text-[11px]">{svc.observationInsight.blendedNote}</span>
              </div>
            </div>
          ))}
        </div>

        {/* Right Sidebar: Hourly Profile & Observations */}
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <h3 className="text-sm font-semibold text-slate-900">Typical Hourly Wait Profile</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Average wait times by hour of day
            </p>
            <div className="mt-4 space-y-2.5">
              {recommendedTimes.hasEnoughData === false && (
                <div className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-md px-3 py-2">
                  Not enough historical data yet to recommend peak/quiet hours.
                </div>
              )}
              {recommendedTimes.hourlyProfile.map((slot) => {
                if (slot.avgWait === null) {
                  return (
                    <div key={slot.hour} className="flex items-center gap-2 text-xs text-slate-400">
                      <span className="w-16 font-medium tabular-nums">{slot.label}</span>
                      <div className="flex-1 bg-slate-100 rounded-sm h-2.5" />
                      <span className="w-16 text-right tabular-nums">No data</span>
                    </div>
                  );
                }
                const widthPct = Math.max(8, Math.round((slot.avgWait / maxHourlyWait) * 100));
                const isBest = slot.hour === recommendedTimes.bestHour;
                return (
                  <div key={slot.hour} className="flex items-center gap-2 text-xs">
                    <span className="w-16 text-slate-600 font-medium tabular-nums">
                      {slot.label}
                    </span>
                    <div className="flex-1 bg-slate-100 rounded-sm h-2.5 overflow-hidden">
                      <div
                        className={`h-full rounded-sm ${
                          isBest
                            ? 'bg-emerald-600'
                            : slot.avgWait > 30
                              ? 'bg-rose-500'
                              : slot.avgWait >= 15
                                ? 'bg-amber-500'
                                : 'bg-teal-600'
                        }`}
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                    <span className="w-16 text-right font-medium text-slate-700 tabular-nums">
                      ~{slot.avgWait}m
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <h3 className="text-sm font-semibold text-slate-900">Recent Visitor Observations</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Supporting reports (never overwrite staff counts)
            </p>
            <div className="mt-3 divide-y divide-slate-100">
              {recentObservations.length === 0 ? (
                <p className="text-xs text-slate-500 py-2">No crowd observations yet.</p>
              ) : (
                recentObservations.map((obs) => (
                  <div key={obs._id} className="py-2.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span
                        className={`font-semibold ${
                          obs.crowdLevel === 'LOW'
                            ? 'text-emerald-700'
                            : obs.crowdLevel === 'MODERATE'
                              ? 'text-amber-700'
                              : 'text-rose-700'
                        }`}
                      >
                        {obs.crowdLevel}
                      </span>
                      <span className="text-[11px] text-slate-400 tabular-nums">
                        {new Date(obs.createdAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    {obs.note && <p className="text-slate-600 mt-1">{obs.note}</p>}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      {modalOpen && (
        <ObservationModal
          officeId={office._id}
          services={allServices}
          defaultServiceId={modalServiceId}
          onClose={() => setModalOpen(false)}
          onSubmitted={fetchDetail}
        />
      )}
    </div>
  );
};
