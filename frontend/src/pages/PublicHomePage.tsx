import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Search, MapPin, ChevronRight, RefreshCw, Scale, X } from 'lucide-react';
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
  const [selectedBank, setSelectedBank] = useState<string>('All');
  const [compareIds, setCompareIds] = useState<string[]>([]);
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

  const bankNames = useMemo(() => {
    const names = new Set<string>();
    offices.forEach((o) => {
      if (o.organizationId?.name) names.add(o.organizationId.name);
    });
    return ['All', ...Array.from(names).sort()];
  }, [offices]);

  const filteredOffices = useMemo(() => {
    if (selectedBank === 'All') return offices;
    return offices.filter((o) => o.organizationId?.name === selectedBank);
  }, [offices, selectedBank]);

  const crowdCounts = useMemo(() => {
    let low = 0;
    let moderate = 0;
    let high = 0;
    filteredOffices.forEach((o) => {
      const lvl = o.summary.overallEstimate.loadLevel;
      if (lvl === 'LOW') low += 1;
      else if (lvl === 'MODERATE') moderate += 1;
      else if (lvl === 'HIGH') high += 1;
    });
    return { total: filteredOffices.length, low, moderate, high };
  }, [filteredOffices]);

  const comparedBranches = useMemo(
    () => offices.filter((o) => compareIds.includes(o._id)),
    [offices, compareIds]
  );

  const toggleCompare = (id: string) => {
    setCompareIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : prev.length >= 3 ? [...prev.slice(1), id] : [...prev, id]
    );
  };

  const formatSyncAge = (iso: string | null) => {
    if (!iso) return 'No recent sync';
    const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
    if (mins < 1) return 'Just now';
    if (mins === 1) return '1m ago';
    return `${mins}m ago`;
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
      {/* Page Header & Real-time Indicator */}
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 tracking-tight">
            Bank Branch Queue Dashboard
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Live queue counts, estimated wait times, branch comparison, and best visit hours.
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-500">
          <RefreshCw className="w-3.5 h-3.5 text-teal-600" />
          <span>
            Live sync • Updated{' '}
            {lastRefreshed.toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
            })}
          </span>
        </div>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">Monitored Branches</div>
          <div className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
            {crowdCounts.total}
          </div>
        </div>
        <div className="bg-white border border-emerald-200 rounded-lg p-4">
          <div className="text-xs font-medium text-emerald-700 flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            Low Crowd
          </div>
          <div className="text-2xl font-bold text-emerald-800 mt-1 tabular-nums">
            {crowdCounts.low}
          </div>
        </div>
        <div className="bg-white border border-amber-200 rounded-lg p-4">
          <div className="text-xs font-medium text-amber-700 flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-amber-500" />
            Moderate Crowd
          </div>
          <div className="text-2xl font-bold text-amber-800 mt-1 tabular-nums">
            {crowdCounts.moderate}
          </div>
        </div>
        <div className="bg-white border border-rose-200 rounded-lg p-4">
          <div className="text-xs font-medium text-rose-700 flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-rose-500" />
            High Crowd
          </div>
          <div className="text-2xl font-bold text-rose-800 mt-1 tabular-nums">
            {crowdCounts.high}
          </div>
        </div>
      </div>

      {/* Search, Bank & Category Filter Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row gap-2 w-full lg:max-w-xl">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search branch name, street, or city..."
              className="w-full pl-9 pr-3 py-2 rounded-md bg-white border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-teal-600"
            />
          </div>

          <select
            value={selectedBank}
            onChange={(e) => setSelectedBank(e.target.value)}
            aria-label="Filter by Bank"
            className="rounded-md bg-white border border-slate-300 px-3 py-2 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-600"
          >
            {bankNames.map((b) => (
              <option key={b} value={b}>
                {b === 'All' ? 'All Banks' : b}
              </option>
            ))}
          </select>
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

      {/* Branch Comparison Panel */}
      {comparedBranches.length > 0 && (
        <div className="bg-white border border-teal-200 rounded-lg p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Scale className="w-4 h-4 text-teal-600" />
              Branch Comparison ({comparedBranches.length}/3 selected)
            </div>
            <button
              type="button"
              onClick={() => setCompareIds([])}
              className="text-xs text-slate-500 hover:text-slate-800 inline-flex items-center gap-1 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" /> Clear
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2 pr-4 font-medium">Branch</th>
                  <th className="py-2 pr-4 font-medium">Bank</th>
                  <th className="py-2 pr-4 font-medium">Crowd</th>
                  <th className="py-2 pr-4 font-medium">People Waiting</th>
                  <th className="py-2 pr-4 font-medium">Est. Wait</th>
                  <th className="py-2 font-medium">Open Counters</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {comparedBranches.map((b) => (
                  <tr key={b._id}>
                    <td className="py-2.5 pr-4 font-semibold text-slate-900">
                      <Link to={`/offices/${b._id}`} className="hover:text-teal-700 hover:underline">
                        {b.name}
                      </Link>
                    </td>
                    <td className="py-2.5 pr-4 text-slate-600">
                      {b.organizationId?.name || 'Bank'}
                    </td>
                    <td className="py-2.5 pr-4">
                      <QueueBadge
                        loadLevel={b.summary.overallEstimate.loadLevel}
                        label={b.summary.overallEstimate.loadBadge}
                      />
                    </td>
                    <td className="py-2.5 pr-4 font-semibold tabular-nums">
                      {b.summary.totalWaiting}
                    </td>
                    <td className="py-2.5 pr-4 font-semibold tabular-nums">
                      {b.summary.overallEstimate.waitRangeLabel}
                    </td>
                    <td className="py-2.5 tabular-nums text-emerald-700 font-medium">
                      {b.summary.openCounters} / {b.summary.openCounters + b.summary.closedCounters}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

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
      ) : filteredOffices.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-lg p-10 text-center">
          <p className="text-sm font-medium text-slate-700">No matching bank branches found.</p>
          <p className="text-xs text-slate-500 mt-1">
            Try clearing your search query or switching filters back to "All".
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredOffices.map((office) => {
            const est = office.summary.overallEstimate;
            const isCompared = compareIds.includes(office._id);
            return (
              <div
                key={office._id}
                className={`bg-white border rounded-lg p-5 transition-colors flex flex-col justify-between ${
                  isCompared ? 'border-teal-600 ring-1 ring-teal-600' : 'border-slate-200 hover:border-teal-600'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">
                      {office.organizationId?.name || office.category}
                    </span>
                    <QueueBadge loadLevel={est.loadLevel} label={est.loadBadge} />
                  </div>

                  <Link to={`/offices/${office._id}`} className="block group">
                    <h2 className="mt-2 text-base font-semibold text-slate-900 group-hover:text-teal-700 transition-colors">
                      {office.name}
                    </h2>
                  </Link>
                  <p className="mt-1 text-xs text-slate-500 flex items-start gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                    <span>
                      {office.address}, {office.city}
                    </span>
                  </p>
                </div>

                <div className="mt-5 pt-4 border-t border-slate-100">
                  <div className="flex items-baseline justify-between">
                    <span className="text-xs text-slate-500">Est. wait time</span>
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
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => toggleCompare(office._id)}
                        className={`font-medium cursor-pointer ${
                          isCompared ? 'text-teal-700 underline' : 'text-slate-500 hover:text-slate-900'
                        }`}
                      >
                        {isCompared ? 'Compared' : '+ Compare'}
                      </button>
                      <Link
                        to={`/offices/${office._id}`}
                        className="inline-flex items-center gap-0.5 font-medium text-teal-700 hover:underline"
                      >
                        Details <ChevronRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
