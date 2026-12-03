import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { UserRole } from '../types';

interface ProtectedRouteProps {
  allowedRoles: UserRole[];
  children: React.ReactNode;
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ allowedRoles, children }) => {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-[50vh] flex items-center justify-center text-slate-500 text-sm">
        Verifying session...
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (!allowedRoles.includes(user.role)) {
    const roleLabel =
      user.role === 'STAFF'
        ? 'Staff'
        : user.role === 'ORGANIZATION_ADMIN' || user.role === 'SUPER_ADMIN'
          ? 'Manager'
          : 'Customer';

    return (
      <div className="max-w-xl mx-auto mt-12 p-6 bg-white border border-rose-200 rounded-lg text-center">
        <h2 className="text-base font-semibold text-slate-900">Access Restricted</h2>
        <p className="mt-1.5 text-sm text-slate-600">
          Your role (<span className="font-semibold text-teal-700">{roleLabel}</span>) does not have
          permission to view this workspace.
        </p>
      </div>
    );
  }

  return <>{children}</>;
};
