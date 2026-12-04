import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, ShieldCheck, UserCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

type LoginPortal = 'customer' | 'admin';

export const LoginPage: React.FC = () => {
  const { login, register } = useAuth();
  const navigate = useNavigate();
  const [portal, setPortal] = useState<LoginPortal>('customer');
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const routeByRole = (role: string) => {
    if (role === 'SUPER_ADMIN') navigate('/super-admin');
    else if (role === 'ORGANIZATION_ADMIN') navigate('/manager');
    else if (role === 'STAFF') navigate('/staff');
    else navigate('/');
  };

  const handlePortalSwitch = (next: LoginPortal) => {
    setPortal(next);
    setMode('login');
    setError('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const loggedIn =
        portal === 'customer' && mode === 'register'
          ? await register(name, email, password)
          : await login(email, password);
      routeByRole(loggedIn.role);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Authentication failed.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLogin = async (demoEmail: string) => {
    setError('');
    setLoading(true);
    try {
      const loggedIn = await login(demoEmail, 'Password123!');
      routeByRole(loggedIn.role);
    } catch {
      setError('Demo login failed. Ensure backend is running.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-3.5rem)] flex items-center justify-center px-4 py-10 bg-slate-50">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
        {/* Two-Option Role Selector */}
        <div className="grid grid-cols-2 border-b border-slate-200 bg-slate-50/80">
          <button
            type="button"
            onClick={() => handlePortalSwitch('customer')}
            className={`py-3.5 px-4 text-xs font-semibold flex items-center justify-center gap-2 border-b-2 transition-colors cursor-pointer ${
              portal === 'customer'
                ? 'border-teal-600 text-teal-800 bg-white'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <UserCheck className="w-4 h-4" />
            Customer Login
          </button>
          <button
            type="button"
            onClick={() => handlePortalSwitch('admin')}
            className={`py-3.5 px-4 text-xs font-semibold flex items-center justify-center gap-2 border-b-2 transition-colors cursor-pointer ${
              portal === 'admin'
                ? 'border-slate-900 text-slate-900 bg-white'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            Admin Login
          </button>
        </div>

        <div className="px-6 py-5 border-b border-slate-100">
          <h1 className="text-lg font-semibold text-slate-900">
            {portal === 'admin'
              ? 'Bank Branch Admin Sign In'
              : mode === 'login'
                ? 'Customer Sign In'
                : 'Create Customer Account'}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {portal === 'admin'
              ? 'Authorized branch administrators can update live queue counts and view branch analytics.'
              : 'Track live branch crowds, compare wait times, and find the best hours to visit.'}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="p-3 rounded-md bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
              {error}
            </div>
          )}

          {portal === 'customer' && mode === 'register' && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Rohan Sharma"
                className="w-full px-3 py-2 rounded-md border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Email Address</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={portal === 'admin' ? 'admin.bank@queuewise.io' : 'customer@queuewise.io'}
              className="w-full px-3 py-2 rounded-md border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Password</label>
            <input
              type="password"
              required
              minLength={mode === 'register' ? 10 : 6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-3 py-2 rounded-md border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
            {portal === 'customer' && mode === 'register' && (
              <p className="text-[11px] text-slate-400 mt-1">
                Minimum 10 characters, including at least one letter and one digit.
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 rounded-md bg-teal-700 hover:bg-teal-600 text-white font-medium text-sm flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60 cursor-pointer"
          >
            {loading
              ? 'Signing in...'
              : portal === 'admin'
                ? 'Sign in as Admin'
                : mode === 'login'
                  ? 'Sign in as Customer'
                  : 'Create Customer Account'}
            <ArrowRight className="w-4 h-4" />
          </button>

          {portal === 'customer' && (
            <div className="text-center text-xs text-slate-500">
              {mode === 'login' ? (
                <>
                  New to QueueWise?{' '}
                  <button
                    type="button"
                    onClick={() => setMode('register')}
                    className="text-teal-700 font-medium hover:underline cursor-pointer"
                  >
                    Create customer account
                  </button>
                </>
              ) : (
                <>
                  Already have an account?{' '}
                  <button
                    type="button"
                    onClick={() => setMode('login')}
                    className="text-teal-700 font-medium hover:underline cursor-pointer"
                  >
                    Sign in instead
                  </button>
                </>
              )}
            </div>
          )}
        </form>

        <div className="bg-slate-50 px-6 py-4 border-t border-slate-200">
          <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wider mb-2.5">
            Quick Demo Access
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={loading}
              onClick={() => handleDemoLogin('customer@queuewise.io')}
              className="px-3 py-2 rounded-md border border-slate-200 bg-white hover:border-teal-500 hover:text-teal-700 text-xs font-medium text-slate-700 transition-colors cursor-pointer"
            >
              Demo Customer
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => handleDemoLogin('admin.bank@queuewise.io')}
              className="px-3 py-2 rounded-md border border-slate-200 bg-white hover:border-slate-900 hover:text-slate-900 text-xs font-medium text-slate-700 transition-colors cursor-pointer"
            >
              Demo Admin
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
