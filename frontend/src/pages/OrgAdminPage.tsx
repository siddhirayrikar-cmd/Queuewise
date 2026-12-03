import React, { useEffect, useState, useCallback } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { OfficeSummaryItem } from '../types';

interface OfficeAnalyticsData {
  office: { _id: string; name: string; category: string };
  kpis: {
    totalWaitingNow: number;
    avgCurrentWaitMinutes: number;
    openCounters: number;
    totalCounters: number;
    counterUtilizationRate: number;
    observationCount: number;
  };
  peakHours: Array<{ hour: number; label: string; avgQueueSize: number; avgWaitMinutes: number }>;
  busiestDays: Array<{ day: string; avgQueueSize: number; avgWaitMinutes: number }>;
  recentLogs: Array<{
    _id: string;
    serviceId?: { name: string };
    previousSize: number;
    newSize: number;
    updatedBy?: { name: string };
    createdAt: string;
  }>;
}

export const OrgAdminPage: React.FC = () => {
  const { user } = useAuth();
  const [offices, setOffices] = useState<OfficeSummaryItem[]>([]);
  const [selectedOfficeId, setSelectedOfficeId] = useState<string>(user?.officeId || '');
  const [analytics, setAnalytics] = useState<OfficeAnalyticsData | null>(null);
  const [activeTab, setActiveTab] = useState<'analytics' | 'setup'>('analytics');
  const [departments, setDepartments] = useState<Array<{ _id: string; name: string }>>([]);

  const [deptName, setDeptName] = useState('');
  const [svcDeptId, setSvcDeptId] = useState('');
  const [svcName, setSvcName] = useState('');
  const [svcTime, setSvcTime] = useState('5');
  const [counterDeptId, setCounterDeptId] = useState('');
  const [counterName, setCounterName] = useState('');
  const [staffName, setStaffName] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffPassword, setStaffPassword] = useState('Password123!');
  const [toast, setToast] = useState('');

  useEffect(() => {
    api.get('/offices').then((res) => {
      const list: OfficeSummaryItem[] = res.data.offices || [];
      setOffices(list);
      if (!selectedOfficeId && list.length > 0) {
        setSelectedOfficeId(user?.officeId || list[0]._id);
      }
    });
  }, [user?.officeId, selectedOfficeId]);

  const loadData = useCallback(async () => {
    if (!selectedOfficeId) return;
    try {
      const [anRes, deptRes] = await Promise.all([
        api.get(`/analytics/office/${selectedOfficeId}`),
        api.get(`/offices/${selectedOfficeId}/departments`),
      ]);
      setAnalytics(anRes.data);
      const depts = deptRes.data.departments || [];
      setDepartments(depts);
      if (depts.length > 0) {
        if (!svcDeptId) setSvcDeptId(depts[0]._id);
        if (!counterDeptId) setCounterDeptId(depts[0]._id);
      }
    } catch (err) {
      console.error('Failed to load branch admin data:', err);
    }
  }, [selectedOfficeId, svcDeptId, counterDeptId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2500);
  };

  const handleCreateDept = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.post(`/offices/${selectedOfficeId}/departments`, { name: deptName });
    setDeptName('');
    notify('Department created');
    void loadData();
  };

  const handleCreateService = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.post(`/offices/${selectedOfficeId}/services`, {
      departmentId: svcDeptId,
      name: svcName,
      avgServiceTimeMinutes: Number(svcTime),
    });
    setSvcName('');
    notify('Service & live queue initialized');
    void loadData();
  };

  const handleCreateCounter = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.post('/counters', {
      officeId: selectedOfficeId,
      departmentId: counterDeptId,
      name: counterName,
      status: 'OPEN',
    });
    setCounterName('');
    notify('Counter added & synced');
    void loadData();
  };

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.post('/auth/users', {
      name: staffName,
      email: staffEmail,
      password: staffPassword,
      role: 'STAFF',
      officeId: selectedOfficeId,
    });
    setStaffName('');
    setStaffEmail('');
    notify('Staff account created');
  };

  const maxPeakWait = Math.max(...(analytics?.peakHours.map((h) => h.avgWaitMinutes) || [1]), 1);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 tracking-tight">
            {analytics?.office?.name || 'Manager Dashboard'}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Oversee branch operations, peak-hour analytics, and staff setup.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {offices.length > 0 && (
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
          <div className="inline-flex rounded-md border border-slate-200 bg-white p-0.5">
            <button
              onClick={() => setActiveTab('analytics')}
              className={`px-3 py-1.5 rounded text-xs font-medium cursor-pointer ${
                activeTab === 'analytics'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Analytics & Logs
            </button>
            <button
              onClick={() => setActiveTab('setup')}
              className={`px-3 py-1.5 rounded text-xs font-medium cursor-pointer ${
                activeTab === 'setup'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Entity & Staff Setup
            </button>
          </div>
        </div>
      </div>

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-md bg-slate-900 text-white text-xs font-medium shadow-md flex items-center gap-2 border border-slate-700">
          <CheckCircle2 className="w-4 h-4 text-teal-400" />
          {toast}
        </div>
      )}

      {activeTab === 'analytics' && analytics && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <div className="text-xs font-medium text-slate-500">Active Waiting</div>
              <div className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                {analytics.kpis.totalWaitingNow}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <div className="text-xs font-medium text-slate-500">Avg Current Wait</div>
              <div className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                {analytics.kpis.avgCurrentWaitMinutes} mins
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <div className="text-xs font-medium text-slate-500">Counter Utilization</div>
              <div className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                {analytics.kpis.counterUtilizationRate}% ({analytics.kpis.openCounters}/
                {analytics.kpis.totalCounters})
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <div className="text-xs font-medium text-slate-500">Crowd Reports</div>
              <div className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                {analytics.kpis.observationCount}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white border border-slate-200 rounded-lg p-5">
              <h2 className="text-sm font-semibold text-slate-900">Peak Congestion Hours</h2>
              <p className="text-xs text-slate-500 mb-4">
                Aggregated from historical QueueUpdate audit logs
              </p>
              <div className="space-y-2.5">
                {analytics.peakHours.map((h) => (
                  <div key={h.hour} className="flex items-center gap-3 text-xs">
                    <span className="w-12 font-medium text-slate-600 tabular-nums">
                      {h.label}
                    </span>
                    <div className="flex-1 bg-slate-100 rounded-sm h-3 overflow-hidden">
                      <div
                        className="h-full bg-teal-600 rounded-sm"
                        style={{
                          width: `${Math.max(8, Math.round((h.avgWaitMinutes / maxPeakWait) * 100))}%`,
                        }}
                      />
                    </div>
                    <span className="w-24 text-right font-medium text-slate-700 tabular-nums">
                      ~{h.avgWaitMinutes}m ({h.avgQueueSize} q)
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-5">
              <h2 className="text-sm font-semibold text-slate-900">Recent Staff Queue Audit Logs</h2>
              <p className="text-xs text-slate-500 mb-3">
                Immutable timestamped record of official queue mutations
              </p>
              <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto pr-1">
                {analytics.recentLogs.map((log) => (
                  <div
                    key={log._id}
                    className="py-2.5 flex items-center justify-between text-xs"
                  >
                    <div>
                      <div className="font-semibold text-slate-800">
                        {log.serviceId?.name || 'Service'} ({log.previousSize} → {log.newSize})
                      </div>
                      <div className="text-slate-500">
                        Updated by {log.updatedBy?.name || 'Staff'}
                      </div>
                    </div>
                    <span className="text-slate-400 tabular-nums">
                      {new Date(log.createdAt).toLocaleString([], {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      )}

      {activeTab === 'setup' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <form
            onSubmit={handleCreateDept}
            className="bg-white border border-slate-200 rounded-lg p-5 space-y-3"
          >
            <h3 className="text-sm font-semibold text-slate-900">Add Department</h3>
            <input
              required
              value={deptName}
              onChange={(e) => setDeptName(e.target.value)}
              placeholder="e.g. Forex & Remittance Desk"
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
            <button className="px-4 py-2 rounded-md bg-teal-700 hover:bg-teal-600 text-white text-xs font-medium cursor-pointer">
              Create Department
            </button>
          </form>

          <form
            onSubmit={handleCreateService}
            className="bg-white border border-slate-200 rounded-lg p-5 space-y-3"
          >
            <h3 className="text-sm font-semibold text-slate-900">Add Service</h3>
            <select
              value={svcDeptId}
              onChange={(e) => setSvcDeptId(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
            >
              {departments.map((d) => (
                <option key={d._id} value={d._id}>
                  {d.name}
                </option>
              ))}
            </select>
            <div className="grid grid-cols-3 gap-2">
              <input
                required
                value={svcName}
                onChange={(e) => setSvcName(e.target.value)}
                placeholder="Service name"
                className="col-span-2 rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
              <input
                type="number"
                min={1}
                value={svcTime}
                onChange={(e) => setSvcTime(e.target.value)}
                placeholder="Mins"
                className="rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
            <button className="px-4 py-2 rounded-md bg-teal-700 hover:bg-teal-600 text-white text-xs font-medium cursor-pointer">
              Create Service
            </button>
          </form>

          <form
            onSubmit={handleCreateCounter}
            className="bg-white border border-slate-200 rounded-lg p-5 space-y-3"
          >
            <h3 className="text-sm font-semibold text-slate-900">Register Counter</h3>
            <select
              value={counterDeptId}
              onChange={(e) => setCounterDeptId(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
            >
              {departments.map((d) => (
                <option key={d._id} value={d._id}>
                  {d.name}
                </option>
              ))}
            </select>
            <input
              required
              value={counterName}
              onChange={(e) => setCounterName(e.target.value)}
              placeholder="e.g. Teller 4"
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
            <button className="px-4 py-2 rounded-md bg-teal-700 hover:bg-teal-600 text-white text-xs font-medium cursor-pointer">
              Add Counter
            </button>
          </form>

          <form
            onSubmit={handleCreateStaff}
            className="bg-white border border-slate-200 rounded-lg p-5 space-y-3"
          >
            <h3 className="text-sm font-semibold text-slate-900">Assign Staff Account</h3>
            <input
              required
              value={staffName}
              onChange={(e) => setStaffName(e.target.value)}
              placeholder="Staff Full Name"
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
            <input
              required
              type="email"
              value={staffEmail}
              onChange={(e) => setStaffEmail(e.target.value)}
              placeholder="staff@bank.in"
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
            <input
              required
              type="password"
              value={staffPassword}
              onChange={(e) => setStaffPassword(e.target.value)}
              placeholder="Temporary password"
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
            <button className="px-4 py-2 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium cursor-pointer">
              Create Staff User
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
