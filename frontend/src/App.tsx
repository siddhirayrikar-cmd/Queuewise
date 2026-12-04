import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { Navbar } from './components/Navbar';
import { ProtectedRoute } from './components/ProtectedRoute';
import { PublicHomePage } from './pages/PublicHomePage';
import { OfficeDetailPage } from './pages/OfficeDetailPage';
import { LoginPage } from './pages/LoginPage';
import { StaffConsolePage } from './pages/StaffConsolePage';
import { OrgAdminPage } from './pages/OrgAdminPage';
import { SuperAdminPage } from './pages/SuperAdminPage';

export const App: React.FC = () => {
  return (
    <AuthProvider>
      <BrowserRouter>
        <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
          <Navbar />
          <main className="flex-1">
            <Routes>
              <Route path="/" element={<PublicHomePage />} />
              <Route path="/offices/:id" element={<OfficeDetailPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route
                path="/staff"
                element={
                  <ProtectedRoute allowedRoles={['STAFF', 'ORGANIZATION_ADMIN', 'SUPER_ADMIN']}>
                    <StaffConsolePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/manager"
                element={
                  <ProtectedRoute allowedRoles={['ORGANIZATION_ADMIN', 'SUPER_ADMIN']}>
                    <OrgAdminPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/super-admin"
                element={
                  <ProtectedRoute allowedRoles={['SUPER_ADMIN']}>
                    <SuperAdminPage />
                  </ProtectedRoute>
                }
              />
              <Route path="/admin" element={<Navigate to="/manager" replace />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </main>
        </div>
      </BrowserRouter>
    </AuthProvider>
  );
};

export default App;
