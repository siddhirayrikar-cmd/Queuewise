import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Clock, LogOut, Menu, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { UserRole } from '../types';

function formatRoleLabel(role: UserRole): string {
  if (role === 'STAFF') return 'Staff';
  if (role === 'ORGANIZATION_ADMIN' || role === 'SUPER_ADMIN') return 'Manager';
  return 'Customer';
}

export const Navbar: React.FC = () => {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleLogout = () => {
    logout();
    setMobileMenuOpen(false);
    navigate('/');
  };

  const isActive = (path: string) => location.pathname === path;

  const navLinkClass = (path: string) =>
    `px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
      isActive(path)
        ? 'bg-slate-800 text-white'
        : 'text-slate-300 hover:text-white hover:bg-slate-800/60'
    }`;

  const isStaffOrManager =
    user && ['STAFF', 'ORGANIZATION_ADMIN', 'SUPER_ADMIN'].includes(user.role);
  const isManager = user && ['ORGANIZATION_ADMIN', 'SUPER_ADMIN'].includes(user.role);
  const isSuperAdmin = user?.role === 'SUPER_ADMIN';

  return (
    <header className="sticky top-0 z-40 bg-slate-900 border-b border-slate-800 text-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-4">
        <div className="flex items-center gap-6">
          <Link to="/" className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-md bg-teal-600 flex items-center justify-center">
              <Clock className="w-4 h-4 text-white" />
            </div>
            <span className="font-semibold text-base tracking-tight text-white">
              QueueWise
            </span>
            <span className="hidden sm:inline-block text-[11px] font-medium text-teal-400 border border-teal-800 bg-teal-950/60 px-1.5 py-0.5 rounded">
              Banking
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-1">
            <Link to="/" className={navLinkClass('/')}>
              Branches
            </Link>

            {isStaffOrManager && (
              <Link to="/staff" className={navLinkClass('/staff')}>
                Staff Console
              </Link>
            )}

            {isManager && (
              <Link to="/manager" className={navLinkClass('/manager')}>
                Manager Dashboard
              </Link>
            )}

            {isSuperAdmin && (
              <Link to="/super-admin" className={navLinkClass('/super-admin')}>
                Super Admin
              </Link>
            )}
          </nav>
        </div>

        <div className="hidden md:flex items-center gap-3">
          {user ? (
            <div className="flex items-center gap-3">
              <div className="text-right leading-tight">
                <div className="text-xs font-medium text-white">{user.name}</div>
                <div className="text-[11px] text-slate-400">{formatRoleLabel(user.role)}</div>
              </div>
              <button
                onClick={handleLogout}
                title="Sign out"
                className="p-1.5 rounded-md border border-slate-700 hover:bg-slate-800 text-slate-300 hover:text-white transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <Link
              to="/login"
              className="px-3.5 py-1.5 rounded-md bg-teal-600 hover:bg-teal-500 text-white text-sm font-medium transition-colors"
            >
              Sign in
            </Link>
          )}
        </div>

        <button
          onClick={() => setMobileMenuOpen((v) => !v)}
          className="md:hidden p-1.5 rounded-md text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer"
          aria-label="Toggle navigation"
        >
          {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {mobileMenuOpen && (
        <div className="md:hidden border-t border-slate-800 bg-slate-900 px-4 py-3 space-y-1">
          <Link
            to="/"
            onClick={() => setMobileMenuOpen(false)}
            className={`block ${navLinkClass('/')}`}
          >
            Branches
          </Link>
          {isStaffOrManager && (
            <Link
              to="/staff"
              onClick={() => setMobileMenuOpen(false)}
              className={`block ${navLinkClass('/staff')}`}
            >
              Staff Console
            </Link>
          )}
          {isManager && (
            <Link
              to="/manager"
              onClick={() => setMobileMenuOpen(false)}
              className={`block ${navLinkClass('/manager')}`}
            >
              Manager Dashboard
            </Link>
          )}
          {isSuperAdmin && (
            <Link
              to="/super-admin"
              onClick={() => setMobileMenuOpen(false)}
              className={`block ${navLinkClass('/super-admin')}`}
            >
              Super Admin
            </Link>
          )}
          <div className="pt-2 mt-2 border-t border-slate-800">
            {user ? (
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs font-medium text-white">{user.name}</div>
                  <div className="text-[11px] text-slate-400">{formatRoleLabel(user.role)}</div>
                </div>
                <button
                  onClick={handleLogout}
                  className="px-3 py-1.5 rounded-md bg-slate-800 text-xs font-medium text-slate-200 cursor-pointer"
                >
                  Sign out
                </button>
              </div>
            ) : (
              <Link
                to="/login"
                onClick={() => setMobileMenuOpen(false)}
                className="block text-center px-3 py-2 rounded-md bg-teal-600 text-white text-sm font-medium"
              >
                Sign in
              </Link>
            )}
          </div>
        </div>
      )}
    </header>
  );
};
