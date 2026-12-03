import React, { useEffect, useState, useCallback } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { api } from '../services/api';

interface OrganizationItem {
  _id: string;
  name: string;
  type: string;
  contactEmail: string;
  isActive: boolean;
}

interface PlatformData {
  kpis: {
    totalOrganizations: number;
    activeOrganizations: number;
    totalOffices: number;
    totalUsers: number;
    totalQueues: number;
    totalUpdates: number;
    totalObservations: number;
  };
  organizations: OrganizationItem[];
}

export const SuperAdminPage: React.FC = () => {
  const [data, setData] = useState<PlatformData | null>(null);
  const [orgName, setOrgName] = useState('');
  const [orgType, setOrgType] = useState('BANK');
  const [orgEmail, setOrgEmail] = useState('');
  const [officeOrgId, setOfficeOrgId] = useState('');
  const [officeName, setOfficeName] = useState('');
  const [officeCategory, setOfficeCategory] = useState('Retail Branch');
  const [officeAddress, setOfficeAddress] = useState('');
  const [officeCity, setOfficeCity] = useState('Pune');
  const [toast, setToast] = useState('');

  const fetchPlatform = useCallback(async () => {
    const res = await api.get('/analytics/platform');
    setData(res.data);
    if (!officeOrgId && res.data.organizations?.length > 0) {
      setOfficeOrgId(res.data.organizations[0]._id);
    }
  }, [officeOrgId]);

  useEffect(() => {
    void fetchPlatform();
  }, [fetchPlatform]);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2500);
  };

  const handleCreateOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.post('/offices/organizations', {
      name: orgName,
      type: orgType,
      contactEmail: orgEmail,
    });
    setOrgName('');
    setOrgEmail('');
    notify('Banking organization onboarded');
    void fetchPlatform();
  };

  const handleToggleOrg = async (org: OrganizationItem) => {
    await api.patch(`/offices/organizations/${org._id}`, { isActive: !org.isActive });
    notify(`${org.name} ${!org.isActive ? 'activated' : 'deactivated'}`);
    void fetchPlatform();
  };

  const handleCreateOffice = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.post('/offices', {
      organizationId: officeOrgId,
      name: officeName,
      category: officeCategory,
      address: officeAddress,
      city: officeCity,
    });
    setOfficeName('');
    setOfficeAddress('');
    notify('Branch created under organization');
    void fetchPlatform();
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
      <div className="border-b border-slate-200 pb-4">
        <h1 className="text-xl font-semibold text-slate-900 tracking-tight">
          Platform Administration
        </h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Manage banking organizations, branch onboarding, and platform-wide telemetry.
        </p>
      </div>

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-md bg-slate-900 text-white text-xs font-medium shadow-md flex items-center gap-2 border border-slate-700">
          <CheckCircle2 className="w-4 h-4 text-teal-400" />
          {toast}
        </div>
      )}

      {data && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <div className="text-xs font-medium text-slate-500">Organizations</div>
              <div className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                {data.kpis.activeOrganizations} / {data.kpis.totalOrganizations}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <div className="text-xs font-medium text-slate-500">Branches & Queues</div>
              <div className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                {data.kpis.totalOffices} • {data.kpis.totalQueues}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <div className="text-xs font-medium text-slate-500">Platform Users</div>
              <div className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                {data.kpis.totalUsers}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <div className="text-xs font-medium text-slate-500">Logged Events</div>
              <div className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                {data.kpis.totalUpdates} / {data.kpis.totalObservations}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="lg:col-span-2 bg-white border border-slate-200 rounded-lg p-5">
              <h2 className="text-sm font-semibold text-slate-900 mb-3">
                Tenant Banking Organizations
              </h2>
              <div className="divide-y divide-slate-100">
                {data.organizations.map((org) => (
                  <div
                    key={org._id}
                    className="py-3 flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="font-semibold text-slate-900 text-sm">{org.name}</div>
                      <div className="text-xs text-slate-500">
                        {org.type} • {org.contactEmail || 'No contact email'}
                      </div>
                    </div>
                    <button
                      onClick={() => void handleToggleOrg(org)}
                      className={`px-2.5 py-1 rounded text-xs font-medium border cursor-pointer ${
                        org.isActive
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : 'bg-slate-100 text-slate-600 border-slate-300'
                      }`}
                    >
                      {org.isActive ? 'ACTIVE' : 'INACTIVE'}
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-4">
              <form
                onSubmit={handleCreateOrg}
                className="bg-white border border-slate-200 rounded-lg p-5 space-y-3"
              >
                <h3 className="text-sm font-semibold text-slate-900">Onboard Organization</h3>
                <input
                  required
                  value={orgName}
                  onChange={(e) => setOrgName(e.target.value)}
                  placeholder="Bank Name"
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
                <select
                  value={orgType}
                  onChange={(e) => setOrgType(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
                >
                  <option value="BANK">Commercial / National Bank</option>
                  <option value="COOPERATIVE_BANK">Cooperative Bank</option>
                  <option value="CREDIT_UNION">Credit Union</option>
                  <option value="FINANCIAL_SERVICES">Financial Services</option>
                </select>
                <input
                  type="email"
                  value={orgEmail}
                  onChange={(e) => setOrgEmail(e.target.value)}
                  placeholder="ops@bank.in"
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
                <button className="w-full py-2 rounded-md bg-teal-700 hover:bg-teal-600 text-white text-xs font-medium cursor-pointer">
                  Create Organization
                </button>
              </form>

              <form
                onSubmit={handleCreateOffice}
                className="bg-white border border-slate-200 rounded-lg p-5 space-y-3"
              >
                <h3 className="text-sm font-semibold text-slate-900">Add Branch</h3>
                <select
                  value={officeOrgId}
                  onChange={(e) => setOfficeOrgId(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
                >
                  {data.organizations.map((o) => (
                    <option key={o._id} value={o._id}>
                      {o.name}
                    </option>
                  ))}
                </select>
                <input
                  required
                  value={officeName}
                  onChange={(e) => setOfficeName(e.target.value)}
                  placeholder="Branch Name"
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={officeCategory}
                    onChange={(e) => setOfficeCategory(e.target.value)}
                    className="rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
                  >
                    <option value="Retail Branch">Retail Branch</option>
                    <option value="Loans & Mortgage">Loans & Mortgage</option>
                    <option value="Corporate & Forex">Corporate & Forex</option>
                    <option value="NRI & Wealth">NRI & Wealth</option>
                  </select>
                  <input
                    required
                    value={officeCity}
                    onChange={(e) => setOfficeCity(e.target.value)}
                    placeholder="City"
                    className="rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
                <input
                  required
                  value={officeAddress}
                  onChange={(e) => setOfficeAddress(e.target.value)}
                  placeholder="Street Address"
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
                <button className="w-full py-2 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium cursor-pointer">
                  Create Branch
                </button>
              </form>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
