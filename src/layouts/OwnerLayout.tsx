import React, { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  Building2,
  History,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  Package,
  Search,
  Settings,
  Truck,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';

const OWNER_MENU = [
  { to: '/owner/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/owner/live-tracking', label: 'Live Tracking', icon: MapPin },
  { to: '/owner/deliveries', label: 'Pengiriman', icon: Package },
  { to: '/owner/drivers', label: 'Driver', icon: UserCheck },
  { to: '/owner/vehicles', label: 'Kendaraan', icon: Truck },
  { to: '/owner/customers', label: 'Pelanggan', icon: Users },
  { to: '/owner/history', label: 'Riwayat Perjalanan', icon: History },
  { to: '/owner/reports', label: 'Laporan', icon: BarChart3 },
  { to: '/owner/notifications', label: 'Notifikasi', icon: Bell },
  { to: '/owner/settings', label: 'Pengaturan', icon: Settings },
];

export const OwnerLayout: React.FC = () => {
  const { profile, isPreviewMode, signOut } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const handleLogout = async () => {
    await signOut();
    navigate('/login');
  };

  const companyName = profile?.company?.name ?? 'Perusahaan Logistik';

  return (
    <div className="flex h-[100dvh] w-full overflow-hidden bg-slate-50">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-30 bg-slate-900/50 lg:hidden"
        />
      )}

      {/* Dark Navy Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col bg-slate-900 text-slate-100 pt-[var(--safe-top)] pb-[var(--safe-bottom)] transition-transform duration-200 lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* App Brand */}
        <div className="flex h-16 items-center justify-between border-b border-slate-800 px-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
              <MapPin className="h-5 w-5" />
            </div>
            <div className="leading-tight">
              <div className="text-sm font-bold tracking-tight text-white">
                FleetTrack Pro
              </div>
              <div className="text-[11px] font-medium text-emerald-400">
                Live Delivery System
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation */}
        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {OWNER_MENU.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        {/* Bottom Role Info */}
        <div className="border-t border-slate-800 p-4">
          <div className="rounded-xl bg-slate-800/70 p-3">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Akses Aktif
            </div>
            <div className="mt-0.5 text-xs font-bold text-white capitalize">
              {profile?.role === 'owner' ? 'Owner / Super Admin' : 'Admin / Dispatcher'}
            </div>
            {isPreviewMode && (
              <div className="mt-1.5 inline-flex items-center rounded-md bg-amber-500/20 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                Mode Preview Dev
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex flex-1 flex-col min-w-0 overflow-hidden">
        {/* Header */}
        <header className="shrink-0 border-b border-slate-200 bg-white pt-[var(--safe-top)]">
          <div className="flex h-14 sm:h-16 items-center justify-between px-4 lg:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Buka menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2">
              <Building2 className="hidden h-4 w-4 text-blue-600 sm:block" />
              <span className="text-sm font-bold text-slate-900 truncate max-w-[180px] sm:max-w-xs">
                {companyName}
              </span>
            </div>
          </div>

          {/* Search */}
          <div className="hidden md:flex flex-1 max-w-md mx-6">
            <div className="relative w-full">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari pengiriman, driver, atau nomor polisi..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-4 text-xs text-slate-800 outline-none transition focus:border-blue-500 focus:bg-white"
              />
            </div>
          </div>

          {/* Notifications & User Profile */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => navigate('/owner/notifications')}
              className="relative rounded-xl border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50"
              aria-label="Notifikasi"
            >
              <Bell className="h-4 w-4" />
              <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-emerald-500" />
            </button>

            <div className="flex items-center gap-2.5 border-l border-slate-200 pl-3">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-900 text-xs font-bold text-white">
                {profile?.full_name?.slice(0, 2).toUpperCase() ?? 'OW'}
              </div>
              <div className="hidden sm:block text-left leading-tight">
                <div className="text-xs font-bold text-slate-900">
                  {profile?.full_name}
                </div>
                <div className="text-[11px] text-slate-500">{profile?.email}</div>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                title="Keluar"
                className="ml-1 rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-4 lg:p-6 pb-[calc(1rem+var(--safe-bottom))]">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
