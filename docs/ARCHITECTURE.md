# Arsitektur Sistem — Live Delivery Tracking System

## 1. Ringkasan Arsitektur
- **Frontend:** React + Vite + TypeScript + Tailwind CSS (Owner Dashboard & Driver Mobile-First PWA).
- **Backend & Database:** Supabase (PostgreSQL + PostGIS + Auth + Realtime + Storage + Row Level Security).
- **Maps & Routing (Phase 4–5):** Google Maps JavaScript API, Routes API, dan Geocoding API.
- **Native Background Tracking Adapter (Phase 4+):** Dirancang siap dibungkus dengan Capacitor + Android Foreground Location Service.

## 2. Struktur Folder
```text
live-delivery-tracking/
├── supabase/
│   └── migrations/
│       ├── 001_initial_schema.sql   # 14 tabel + PostGIS + indexes + constraints
│       └── 002_rls_policies.sql     # Kebijakan RLS berbasis company_id & role
├── src/
│   ├── components/
│   │   └── ProtectedRoute.tsx       # Guard RBAC (owner, admin, driver)
│   ├── contexts/
│   │   └── AuthContext.tsx          # Supabase Auth + session + preview mode dev
│   ├── layouts/
│   │   ├── OwnerLayout.tsx          # Sidebar 10 menu + Header + Outlet
│   │   └── DriverLayout.tsx         # Mobile-first shell + Bottom Tab Bar
│   ├── lib/
│   │   └── supabase.ts              # Safe Supabase client initialization
│   ├── pages/
│   │   ├── LoginPage.tsx            # Halaman autentikasi & role redirect
│   │   ├── owner/
│   │   │   ├── DashboardPage.tsx    # Summary cards & status environment
│   │   │   └── ModulePlaceholderPage.tsx
│   │   └── driver/
│   │       └── DriverDashboardPage.tsx
│   ├── types/
│   │   └── database.ts              # TypeScript schema types
│   ├── App.tsx                      # Router & RBAC routes
│   ├── index.css                    # Tailwind CSS v4 theme
│   └── main.tsx
├── .env.example
└── vite.config.ts
```

## 3. Matriks RBAC (Row Level Security)
| Role | Akses Data | Operasi Utama |
| :--- | :--- | :--- |
| `owner` | Seluruh data `company_id` | Full control, pengaturan perusahaan, audit log |
| `admin` | Seluruh data operasional `company_id` | Kelola pengiriman, driver, kendaraan, pelanggan, pantau live GPS |
| `driver` | Hanya `drivers` milik sendiri & `delivery_orders` yang ditugaskan | Update status tugas sendiri, kirim `gps_locations` & `delivery_proofs` milik sendiri |
