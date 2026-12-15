import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '@/contexts/AuthContext';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { OwnerLayout } from '@/layouts/OwnerLayout';
import { DriverLayout } from '@/layouts/DriverLayout';
import { LoginPage } from '@/pages/LoginPage';
import { DashboardPage } from '@/pages/owner/DashboardPage';
import { LiveTrackingPage } from '@/pages/owner/LiveTrackingPage';
import { DeliveriesPage } from '@/pages/owner/DeliveriesPage';
import { DriversPage } from '@/pages/owner/DriversPage';
import { VehiclesPage } from '@/pages/owner/VehiclesPage';
import { CustomersPage } from '@/pages/owner/CustomersPage';
import { TripHistoryPage } from '@/pages/owner/TripHistoryPage';
import { ReportsPage } from '@/pages/owner/ReportsPage';
import { NotificationsPage } from '@/pages/owner/NotificationsPage';
import { SettingsPage } from '@/pages/owner/SettingsPage';
import { DriverDashboardPage } from '@/pages/driver/DriverDashboardPage';
import { DriverTasksPage } from '@/pages/driver/DriverTasksPage';
import { DriverMapPage } from '@/pages/driver/DriverMapPage';
import { DriverHistoryPage } from '@/pages/driver/DriverHistoryPage';
import { DriverProfilePage } from '@/pages/driver/DriverProfilePage';

export const App: React.FC = () => {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />

          {/* OWNER & ADMIN ROUTES */}
          <Route
            path="/owner"
            element={
              <ProtectedRoute allowedRoles={['owner', 'admin']}>
                <OwnerLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<Navigate to="/owner/dashboard" replace />} />
            <Route path="dashboard" element={<DashboardPage />} />
            <Route path="live-tracking" element={<LiveTrackingPage />} />
            <Route path="deliveries" element={<DeliveriesPage />} />
            <Route path="drivers" element={<DriversPage />} />
            <Route path="vehicles" element={<VehiclesPage />} />
            <Route path="customers" element={<CustomersPage />} />
            <Route path="history" element={<TripHistoryPage />} />
            <Route path="reports" element={<ReportsPage />} />
            <Route path="notifications" element={<NotificationsPage />} />
            <Route path="settings" element={<SettingsPage />} />
          </Route>

          {/* DRIVER MOBILE ROUTES */}
          <Route
            path="/driver"
            element={
              <ProtectedRoute allowedRoles={['driver']}>
                <DriverLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<Navigate to="/driver/dashboard" replace />} />
            <Route path="dashboard" element={<DriverDashboardPage />} />
            <Route path="tasks" element={<DriverTasksPage />} />
            <Route path="map" element={<DriverMapPage />} />
            <Route path="history" element={<DriverHistoryPage />} />
            <Route path="profile" element={<DriverProfilePage />} />
          </Route>

          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
};

export default App;
