import React, { useEffect, useState, useCallback } from 'react';
import { Minus, Plus, CheckCircle2, RefreshCw } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { QueueBadge } from '../components/QueueBadge';
import { Counter, OfficeSummaryItem, WaitEstimate } from '../types';

interface StaffQueueItem {
  _id: string;
  serviceId: { _id: string; name: string; status: string };
  departmentId: { _id: string; name: string };
  currentSize: number;
  avgServiceTime: number;
  activeCounters: number;
  isDelayed: boolean;
  delayReason: string;
  lastOfficialUpdateAt: string;
  estimate: WaitEstimate;
}

const DELAY_PRESETS = [
  'Normal Flow (No Delays)',
  'Core Banking / CBS Slowdown',
  'Cash Vault / Audit Hold',
  'Teller Shift Change',
  'High-Value Verification Backlog',
];

export const StaffConsolePage: React.FC = () => {
  const { user } = useAuth();
  const [offices, setOffices] = useState<OfficeSummaryItem[]>([]);
  const [selectedOfficeId, setSelectedOfficeId] = useState<string>(user?.officeId || '');
  const [queues, setQueues] = useState<StaffQueueItem[]>([]);
  const [counters, setCounters] = useState<Counter[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [toast, setToast] = useState<string>('');

  useEffect(() => {
    api.get('/offices').then((res) => {
      const list: OfficeSummaryItem[] = res.data.offices || [];
      setOffices(list);
      if (!selectedOfficeId && list.length > 0) {
        setSelectedOfficeId(user?.officeId || list[0]._id);
      }
    });
  }, [user?.officeId, selectedOfficeId]);

  const fetchOfficeQueues = useCallback(async () => {
    if (!selectedOfficeId) return;
    setLoading(true);
    try {
      const res = await api.get(`/queues/office/${selectedOfficeId}`);
      setQueues(res.data.queues || []);
      setCounters(res.data.counters || []);
    } catch (err) {
      console.error('Failed to load staff queues:', err);
    } finally {
      setLoading(false);
    }
  }, [selectedOfficeId]);

  useEffect(() => {
    void fetchOfficeQueues();
  }, [fetchOfficeQueues]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2500);
  };

  const handleQueueUpdate = async (
    queueId: string,
    payload: {
      delta?: number;
      newSize?: number;
      avgServiceTime?: number;
      isDelayed?: boolean;
      delayReason?: string;
    }
  ) => {
    setSavingId(queueId);
    try {
      await api.post(`/queues/${queueId}/update`, payload);
      await fetchOfficeQueues();
      showToast('Queue synced to public portal');
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Update failed';
      showToast(msg);
    } finally {
      setSavingId(null);
    }
  };

  const handleCounterToggle = async (counter: Counter) => {
    const nextStatus = counter.status === 'OPEN' ? 'CLOSED' : 'OPEN';
    setSavingId(counter._id);
    try {
      await api.put(`/counters/${counter._id}/status`, { status: nextStatus });
      await fetchOfficeQueues();
      showToast(`${counter.name} is now ${nextStatus}`);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Counter toggle failed';
      showToast(msg);
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 tracking-tight">
            Staff Live Queue Console
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Update teller queue sizes, service pace, and counter availability in real time.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {user?.role !== 'STAFF' && offices.length > 0 && (
            <select
              value={selectedOfficeId}
              onChange={(e) => setSelectedOfficeId(e.target.value)}
              className="rounded-md bg-white border border-slate-300 px-3 py-1.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-600"
            >
              {offices.map((o) => (
                <option key={o._id} value={o._id}>
                  {o.name}
                </option>
              ))}
            </select>
          )}
          <button
            onClick={() => void fetchOfficeQueues()}
            className="px-3 py-1.5 rounded-md bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
        </div>
      </div>

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-md bg-slate-900 text-white text-xs font-medium shadow-md flex items-center gap-2 border border-slate-700">
          <CheckCircle2 className="w-4 h-4 text-teal-400" />
          {toast}
        </div>
      )}

      {/* One-Tap Counter Toggles */}
      <section className="bg-white border border-slate-200 rounded-lg p-4">
        <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">
          Counter Status Toggles
        </div>
        <div className="flex flex-wrap gap-2">
          {counters.map((c) => (
            <button
              key={c._id}
              disabled={savingId === c._id}
              onClick={() => handleCounterToggle(c)}
              className={`px-3.5 py-2 rounded-md text-xs font-semibold border transition-colors cursor-pointer min-h-[40px] ${
                c.status === 'OPEN'
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100'
                  : 'bg-slate-100 text-slate-600 border-slate-300 hover:bg-slate-200'
              }`}
            >
              {c.name}: {c.status}
            </button>
          ))}
        </div>
      </section>

      {/* Queue Stepper Cards */}
      {loading ? (
        <div className="text-center py-10 text-slate-500 text-sm">Loading queues...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {queues.map((q) => (
            <div
              key={q._id}
              className="bg-white border border-slate-200 rounded-lg p-5 space-y-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[11px] font-medium uppercase tracking-wider text-teal-700">
                    {q.departmentId?.name}
                  </div>
                  <h2 className="text-base font-semibold text-slate-900 mt-0.5">
                    {q.serviceId?.name}
                  </h2>
                </div>
                <QueueBadge loadLevel={q.estimate.loadLevel} label={q.estimate.loadBadge} />
              </div>

              {/* Tactile -1 / +1 Stepper */}
              <div className="py-4 border-y border-slate-100">
                <div className="text-xs font-medium text-slate-500 text-center mb-2">
                  Current Waiting Queue Size
                </div>
                <div className="flex items-center justify-center gap-4">
                  <button
                    disabled={savingId === q._id || q.currentSize <= 0}
                    onClick={() => handleQueueUpdate(q._id, { delta: -1 })}
                    className="w-12 h-11 rounded-md bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 flex items-center justify-center disabled:opacity-40 cursor-pointer"
                    aria-label="Decrease queue size"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <div className="w-20 text-center text-3xl font-bold text-slate-900 tabular-nums">
                    {q.currentSize}
                  </div>
                  <button
                    disabled={savingId === q._id}
                    onClick={() => handleQueueUpdate(q._id, { delta: 1 })}
                    className="w-12 h-11 rounded-md bg-teal-700 hover:bg-teal-600 text-white flex items-center justify-center cursor-pointer"
                    aria-label="Increase queue size"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>

                {/* Preset Quick Chips */}
                <div className="flex flex-wrap justify-center gap-1.5 mt-3">
                  {[0, 5, 10, 15, 20].map((preset) => (
                    <button
                      key={preset}
                      disabled={savingId === q._id}
                      onClick={() => handleQueueUpdate(q._id, { newSize: preset })}
                      className={`px-2.5 py-1 rounded text-xs font-medium border cursor-pointer ${
                        q.currentSize === preset
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      Set {preset}
                    </button>
                  ))}
                </div>
              </div>

              {/* Pace & Delay Controls */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-[11px] font-medium text-slate-500">Avg Pace</div>
                    <div className="text-sm font-semibold text-slate-900 tabular-nums">
                      {q.avgServiceTime} mins / visitor
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      disabled={savingId === q._id || q.avgServiceTime <= 1}
                      onClick={() =>
                        handleQueueUpdate(q._id, { avgServiceTime: q.avgServiceTime - 1 })
                      }
                      className="w-8 h-8 rounded-md bg-white border border-slate-300 flex items-center justify-center text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      -
                    </button>
                    <button
                      disabled={savingId === q._id}
                      onClick={() =>
                        handleQueueUpdate(q._id, { avgServiceTime: q.avgServiceTime + 1 })
                      }
                      className="w-8 h-8 rounded-md bg-white border border-slate-300 flex items-center justify-center text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                </div>

                <div>
                  <div className="text-[11px] font-medium text-slate-500 mb-1">
                    Operational Status
                  </div>
                  <select
                    value={q.isDelayed ? q.delayReason : 'Normal Flow (No Delays)'}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === 'Normal Flow (No Delays)') {
                        void handleQueueUpdate(q._id, { isDelayed: false, delayReason: '' });
                      } else {
                        void handleQueueUpdate(q._id, { isDelayed: true, delayReason: val });
                      }
                    }}
                    className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-600"
                  >
                    {DELAY_PRESETS.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs text-slate-500">
                <span>
                  Public estimate:{' '}
                  <strong className="font-semibold text-slate-900">
                    {q.estimate.waitRangeLabel}
                  </strong>
                </span>
                <span className="tabular-nums">
                  Synced{' '}
                  {new Date(q.lastOfficialUpdateAt).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
