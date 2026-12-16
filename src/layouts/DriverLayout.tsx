import React from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  ClipboardList,
  History,
  Home,
  LogOut,
  Map,
  Radio,
  User,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';

const DRIVER_TABS = [
  { to: '/driver/dashboard', label: 'Beranda', icon: Home },
  { to: '/driver/tasks', label: 'Tugas', icon: ClipboardList },
  { to: '/driver/map', label: 'Peta', icon: Map },
  { to: '/driver/history', label: 'Riwayat', icon: History },
  { to: '/driver/profile', label: 'Profil', icon: User },
];

export const DriverLayout: React.FC = () => {
  const { profile, signOut } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await signOut();
    navigate('/login');
  };

  return (
    <div className="flex h-[100dvh] w-full justify-center overflow-hidden bg-slate-950">
      <div className="flex h-full w-full max-w-md flex-col bg-slate-50 shadow-2xl">
        {/* Top Mobile Header */}
        <header className="shrink-0 bg-slate-900 text-white pt-[var(--safe-top)]">
          <div className="flex h-14 items-center justify-between px-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 font-bold text-xs">
                DR
              </div>
              <div className="leading-tight">
                <div className="text-xs font-bold">{profile?.full_name}</div>
                <div className="flex items-center gap-1 text-[10px] text-emerald-400">
                  <Radio className="h-3 w-3" />
                  GPS Siaga (Phase 4)
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="rounded-lg bg-slate-800 p-2 text-slate-300 hover:text-white"
              aria-label="Keluar"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Mobile Body */}
        <main className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-4">
          <Outlet />
        </main>

        {/* Bottom Mobile Tab Bar */}
        <nav className="shrink-0 border-t border-slate-200 bg-white pb-[var(--safe-bottom)]">
          <div className="grid h-16 grid-cols-5">
            {DRIVER_TABS.map((tab) => {
              const Icon = tab.icon;
              return (
                <NavLink
                  key={tab.to}
                  to={tab.to}
                  className={({ isActive }) =>
                    `flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition ${
                      isActive
                        ? 'text-blue-600 font-bold'
                        : 'text-slate-500 hover:text-slate-900'
                    }`
                  }
                >
                  <Icon className="h-5 w-5" />
                  <span>{tab.label}</span>
                </NavLink>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
};
