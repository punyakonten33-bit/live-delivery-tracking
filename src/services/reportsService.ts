import type { DeliveryOrder, Driver, Vehicle } from '@/types/database';

export interface ReportFilter {
  dateFrom: string;
  dateTo: string;
  driverId: string;
  vehicleId: string;
  status: string;
}

export interface DriverPerformanceRow {
  driverId: string;
  driverCode: string;
  driverName: string;
  totalOrders: number;
  completedOrders: number;
  failedOrders: number;
  avgDurationMin: number;
  completionRate: number;
}

export function filterOrdersForReport(
  orders: DeliveryOrder[],
  filter: ReportFilter
): DeliveryOrder[] {
  return orders.filter((o) => {
    const dateStr = o.created_at.slice(0, 10);
    if (filter.dateFrom && dateStr < filter.dateFrom) return false;
    if (filter.dateTo && dateStr > filter.dateTo) return false;
    if (
      filter.driverId &&
      o.active_assignment?.driver_id !== filter.driverId
    ) {
      return false;
    }
    if (
      filter.vehicleId &&
      o.active_assignment?.vehicle_id !== filter.vehicleId
    ) {
      return false;
    }
    if (filter.status && filter.status !== 'all' && o.status !== filter.status) {
      return false;
    }
    return true;
  });
}

export function buildDriverPerformance(
  orders: DeliveryOrder[],
  drivers: Driver[]
): DriverPerformanceRow[] {
  return drivers.map((d) => {
    const drvOrders = orders.filter(
      (o) => o.active_assignment?.driver_id === d.id
    );
    const completed = drvOrders.filter((o) => o.status === 'completed');
    const failed = drvOrders.filter((o) => o.status === 'failed');

    let durationSum = 0;
    let durationCount = 0;
    completed.forEach((o) => {
      if (o.started_at && o.completed_at) {
        const mins =
          (new Date(o.completed_at).getTime() -
            new Date(o.started_at).getTime()) /
          60000;
        if (mins >= 0) {
          durationSum += mins;
          durationCount++;
        }
      }
    });

    const total = drvOrders.length;
    return {
      driverId: d.id,
      driverCode: d.driver_code,
      driverName: d.profile?.full_name ?? d.driver_code,
      totalOrders: total,
      completedOrders: completed.length,
      failedOrders: failed.length,
      avgDurationMin:
        durationCount > 0 ? Math.round(durationSum / durationCount) : 0,
      completionRate:
        total > 0 ? Math.round((completed.length / total) * 100) : 0,
    };
  });
}

export function exportOrdersToCsv(
  orders: DeliveryOrder[],
  drivers: Driver[],
  vehicles: Vehicle[]
): void {
  const headers = [
    'No Pengiriman',
    'Tanggal',
    'Pelanggan',
    'Alamat Tujuan',
    'Barang',
    'Jumlah',
    'Driver',
    'Kendaraan',
    'Status',
    'Mulai',
    'Selesai',
  ];

  const rows = orders.map((o) => {
    const drv = drivers.find((d) => d.id === o.active_assignment?.driver_id);
    const veh = vehicles.find((v) => v.id === o.active_assignment?.vehicle_id);
    return [
      o.order_number,
      o.created_at.slice(0, 10),
      o.customer_name,
      o.destination_address,
      o.item_name,
      String(o.item_quantity),
      drv?.profile?.full_name ?? drv?.driver_code ?? '-',
      veh ? `${veh.name} (${veh.plate_number})` : '-',
      o.status,
      o.started_at ?? '-',
      o.completed_at ?? '-',
    ];
  });

  const escapeCell = (val: string) =>
    `"${String(val).replace(/"/g, '""')}"`;

  const csvContent =
    '\uFEFF' +
    [headers, ...rows].map((r) => r.map(escapeCell).join(',')).join('\r\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `laporan-pengiriman-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
