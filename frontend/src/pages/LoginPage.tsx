import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const DEMO_ACCOUNTS = [
  { label: 'Customer', email: 'customer@queuewise.io', role: 'PUBLIC_USER' },
  { label: 'Staff', email: 'staff.teller@queuewise.io', role: 'STAFF' },
  { label: 'Manager', email: 'admin.bank@queuewise.io', role: 'ORGANIZATION_ADMIN' },
];

export const LoginPage: React.FC = () => {
  const { login, register } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const routeByRole = (role: string) => {
    if (role === 'STAFF') navigate('/staff');
    else if (role === 'ORGANIZATION_ADMIN' || role === 'SUPER_ADMIN') navigate('/manager');
    else navigate('/');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const loggedIn =
        mode === 'login' ? await login(email, password) : await register(name, email, password);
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
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-lg shadow-xs overflow-hidden">
        <div className="px-6 py-5 border-b border-slate-200">
          <h1 className="text-lg font-semibold text-slate-900">
            {mode === 'login' ? 'Sign in to QueueWise' : 'Create Customer Account'}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Sign in as a Customer, Staff member, or Manager.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="p-3 rounded-md bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
              {error}
            </div>
          )}

          {mode === 'register' && (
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
              placeholder="you@bank.com"
              className="w-full px-3 py-2 rounded-md border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Password</label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-3 py-2 rounded-md border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2 rounded-md bg-teal-700 hover:bg-teal-600 text-white font-medium text-sm flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60 cursor-pointer"
          >
            {loading ? 'Signing in...' : mode === 'login' ? 'Sign In' : 'Create Account'}
            <ArrowRight className="w-4 h-4" />
          </button>

          <div className="text-center text-xs text-slate-600">
            {mode === 'login' ? (
              <>
                New customer?{' '}
                <button
                  type="button"
                  onClick={() => setMode('register')}
                  className="text-teal-700 font-medium hover:underline cursor-pointer"
                >
                  Register here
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
                  Sign in
                </button>
              </>
            )}
          </div>
        </form>

        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-2">
            Demo Roles (Password123!)
          </p>
          <div className="grid grid-cols-3 gap-2">
            {DEMO_ACCOUNTS.map((acc) => (
              <button
                key={acc.email}
                type="button"
                disabled={loading}
                onClick={() => handleDemoLogin(acc.email)}
                className="text-left px-3 py-2 rounded-md bg-white border border-slate-200 hover:border-teal-600 transition-colors cursor-pointer"
              >
                <div className="text-xs font-semibold text-slate-800">{acc.label}</div>
                <div className="text-[11px] text-slate-500 truncate">{acc.email}</div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
