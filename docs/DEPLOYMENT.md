# Panduan Deployment & Keamanan — Live Delivery Tracking System

## 1. Setup Supabase Cloud
1. Buat proyek baru di [Supabase](https://supabase.com/).
2. Aktifkan ekstensi `postgis` pada **Database → Extensions** (atau jalankan migrasi `001_initial_schema.sql`).
3. Jalankan migrasi secara berurutan di **SQL Editor**:
   - `supabase/migrations/001_initial_schema.sql`
   - `supabase/migrations/002_rls_policies.sql`
   - `supabase/migrations/003_phase2_customers_coords.sql`
   - `supabase/migrations/004_phase3_delivery_helpers.sql`
4. Aktifkan **Realtime** pada tabel `driver_live_locations` dan `notifications` (**Database → Replication**).
5. Deploy Edge Function `create-driver`:
   ```bash
   supabase functions deploy create-driver
   ```

## 2. Setup Google Maps Platform
1. Aktifkan API berikut di Google Cloud Console:
   - **Maps JavaScript API**
   - **Routes API**
   - **Geocoding API**
2. Terapkan **Application Restrictions → Websites (HTTP referrers)** hanya untuk domain produksi Vercel Anda (mis. `https://fleet.perusahaan.co.id/*`) dan `http://localhost:5173/*` selama development.

## 3. Deployment ke Vercel
1. Hubungkan repositori ke Vercel.
2. Tambahkan Environment Variables:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - `VITE_GOOGLE_MAPS_API_KEY`
   - `VITE_APP_ENV=production`
3. Jangan pernah menaruh `SUPABASE_SERVICE_ROLE_KEY` di frontend (`VITE_*`).
4. `vercel.json` sudah dikonfigurasi untuk SPA routing dan security headers HTTPS.

## 4. Pengujian Penerimaan Akhir (Final Acceptance Checklist)
- [ ] Owner login & membuat perusahaan / akun driver.
- [ ] Driver login via HP, menerima tugas, dan menekan **Mulai Pengiriman**.
- [ ] Uji skenario GPS ditolak, GPS tidak aktif, akurasi rendah, dan internet terputus (antrian offline).
- [ ] Owner melihat marker kendaraan bergerak halus & berotasi mengikuti arah di Google Maps.
- [ ] Driver mengunggah foto bukti pengiriman (POD) dan menyelesaikan tugas.
