import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Search, MapPin, ChevronRight, RefreshCw } from 'lucide-react';
import { api } from '../services/api';
import { OfficeSummaryItem } from '../types';
import { QueueBadge } from '../components/QueueBadge';
import { useQueuePolling } from '../hooks/useQueuePolling';

const CATEGORIES = [
  'All',
  'Retail Branch',
  'Loans & Mortgage',
  'Corporate & Forex',
  'NRI & Wealth',
] as const;

export const PublicHomePage: React.FC = () => {
  const [offices, setOffices] = useState<OfficeSummaryItem[]>([]);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string>('All');
  const [loading, setLoading] = useState(true);
  const [lastRefreshed, setLastRefreshed] = useState<Date>(new Date());

  const fetchOffices = useCallback(async () => {
    try {
      const params: Record<string, string> = {};
      if (query.trim()) params.q = query.trim();
      if (category !== 'All') params.category = category;
      const res = await api.get('/offices', { params });
      setOffices(res.data.offices || []);
      setLastRefreshed(new Date());
    } catch (err) {
      console.error('Failed to load branches:', err);
    } finally {
      setLoading(false);
    }
  }, [query, category]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchOffices();
    }, 180);
    return () => clearTimeout(timer);
  }, [fetchOffices]);

  useQueuePolling(fetchOffices, 15000, true);

  const formatSyncAge = (iso: string | null) => {
    if (!iso) return 'No recent sync';
    const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
    if (mins < 1) return 'Just now';
    if (mins === 1) return '1m ago';
    return `${mins}m ago`;
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
      {/* Page Header & Controls */}
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 tracking-tight">
            Bank Branch Directory
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Live teller wait times, open counters, and recommended visit windows.
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-500">
          <RefreshCw className="w-3.5 h-3.5 text-teal-600" />
          <span>
            Auto-sync every 15s • Updated{' '}
            {lastRefreshed.toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
            })}
          </span>
        </div>
      </div>

      {/* Search & Category Filter Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="relative w-full lg:max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search branch name, street, or city..."
            className="w-full pl-9 pr-3 py-2 rounded-md bg-white border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-teal-600"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              onClick={() => setCategory(cat)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                category === cat
                  ? 'bg-slate-900 text-white'
                  : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Branch Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-44 bg-white border border-slate-200 rounded-lg p-5 animate-pulse"
            />
          ))}
        </div>
      ) : offices.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-lg p-10 text-center">
          <p className="text-sm font-medium text-slate-700">No matching bank branches found.</p>
          <p className="text-xs text-slate-500 mt-1">
            Try clearing your search query or switching back to "All".
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {offices.map((office) => {
            const est = office.summary.overallEstimate;
            return (
              <Link
                key={office._id}
                to={`/offices/${office._id}`}
                className="group bg-white border border-slate-200 rounded-lg p-5 hover:border-teal-600 transition-colors flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">
                      {office.category}
                    </span>
                    <QueueBadge loadLevel={est.loadLevel} label={est.loadBadge} />
                  </div>

                  <h2 className="mt-2 text-base font-semibold text-slate-900 group-hover:text-teal-700 transition-colors">
                    {office.name}
                  </h2>
                  <p className="mt-1 text-xs text-slate-500 flex items-start gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                    <span>
                      {office.address}, {office.city}
                    </span>
                  </p>
                </div>

                <div className="mt-5 pt-4 border-t border-slate-100">
                  <div className="flex items-baseline justify-between">
                    <span className="text-xs text-slate-500">Est. shortest wait</span>
                    <span className="text-lg font-bold text-slate-900 tabular-nums">
                      {est.waitRangeLabel}
                    </span>
                  </div>

                  <div className="mt-2.5 flex items-center justify-between text-xs text-slate-600">
                    <span>
                      <strong className="font-semibold text-slate-900 tabular-nums">
                        {office.summary.totalWaiting}
                      </strong>{' '}
                      waiting
                    </span>
                    <span>
                      <strong className="font-semibold text-emerald-700 tabular-nums">
                        {office.summary.openCounters}
                      </strong>{' '}
                      open / {office.summary.closedCounters} closed
                    </span>
                  </div>

                  <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                    <span>Synced {formatSyncAge(office.summary.lastOfficialUpdateAt)}</span>
                    <span className="inline-flex items-center gap-0.5 font-medium text-teal-700">
                      Details <ChevronRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
};
