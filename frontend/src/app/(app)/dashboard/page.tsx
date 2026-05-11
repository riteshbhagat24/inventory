'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { api, apiError } from '@/lib/api';
import { DashboardSummary } from '@/lib/types';
import { toast } from '@/components/ui/toast';
import { ClipboardList, Clock, CheckCircle2, AlertTriangle, Package, Loader2, FilePlus } from 'lucide-react';
import { STATUS_COLORS, formatDate } from '@/lib/utils';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend } from 'recharts';
import { useAuth } from '@/lib/auth-store';

const PIE_COLORS = ['#f59e0b', '#3b82f6', '#ef4444', '#a855f7', '#10b981'];

export default function DashboardPage() {
  const user = useAuth(s => s.user);
  const [data, setData] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get<DashboardSummary>('/dashboard/summary')
      .then((r) => setData(r.data))
      .catch((e) => toast.error(apiError(e)))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="flex items-center justify-center h-64"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>;
  if (!data) return null;

  const { counts, lowStockItems, recentRequests, requestsByStatus, dispatchByDay } = data;

  const stats = [
    { label: 'Total Requests', value: counts.totalRequests, icon: ClipboardList, color: 'text-slate-600 bg-slate-100' },
    { label: 'Pending Approval', value: counts.pendingRequests, icon: Clock, color: 'text-amber-600 bg-amber-100' },
    { label: 'Completed', value: counts.completedRequests, icon: CheckCircle2, color: 'text-emerald-600 bg-emerald-100' },
    { label: 'Low Stock Items', value: counts.lowStockCount, icon: AlertTriangle, color: 'text-red-600 bg-red-100' },
  ];

  const pieData = requestsByStatus.map((r) => ({ name: r.status, value: r._count._all }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Dashboard</h1>
        <p className="text-sm text-muted-foreground">Operations overview</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((s) => {
          const Icon = s.icon;
          return (
            <Card key={s.label}>
              <CardContent className="p-5 flex items-center gap-4">
                <div className={`h-12 w-12 rounded-lg flex items-center justify-center ${s.color}`}>
                  <Icon className="h-6 w-6" />
                </div>
                <div>
                  <div className="text-2xl font-bold">{s.value}</div>
                  <div className="text-xs text-muted-foreground">{s.label}</div>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Dispatch Volume (Last 30 Days)</CardTitle>
            <CardDescription>Total units dispatched per day</CardDescription>
          </CardHeader>
          <CardContent>
            {dispatchByDay.length === 0 ? (
              <div className="h-64 flex items-center justify-center text-sm text-muted-foreground">No dispatch data yet.</div>
            ) : (
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={dispatchByDay}>
                  <XAxis dataKey="date" fontSize={11} tickFormatter={(d) => d.slice(5)} />
                  <YAxis fontSize={11} />
                  <Tooltip />
                  <Bar dataKey="total" fill="hsl(217,91%,45%)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Requests by Status</CardTitle>
            <CardDescription>Current distribution</CardDescription>
          </CardHeader>
          <CardContent>
            {pieData.length === 0 ? (
              <div className="h-64 flex items-center justify-center text-sm text-muted-foreground">No request data yet.</div>
            ) : (
              <ResponsiveContainer width="100%" height={260}>
                <PieChart>
                  <Pie data={pieData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={90} label>
                    {pieData.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                  </Pie>
                  <Legend />
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Recent Requests</CardTitle>
          </CardHeader>
          <CardContent>
            {recentRequests.length === 0 ? (
              <p className="text-sm text-muted-foreground py-6 text-center">No requests yet.</p>
            ) : (
              <ul className="space-y-2">
                {recentRequests.map((r) => (
                  <li key={r.id}>
                    <Link href={`/requests/${r.id}`} className="flex items-center justify-between p-3 rounded-md hover:bg-slate-50 transition-colors">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-slate-900">{r.unit.code}</span>
                          <span className="text-xs text-slate-500">· {r.items.length} items</span>
                        </div>
                        <div className="text-xs text-slate-500">By {r.createdBy.name} · {formatDate(r.createdAt)}</div>
                      </div>
                      <Badge className={STATUS_COLORS[r.status]}>{r.status}</Badge>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-red-500" /> Low Stock Alerts
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {lowStockItems.length === 0 ? (
              <p className="text-sm text-muted-foreground py-6 text-center">All items above threshold.</p>
            ) : (
              <>
                <ul className="space-y-2">
                  {lowStockItems.map((it) => (
                    <li key={it.id} className="flex items-center justify-between p-2 rounded-md border border-red-100 bg-red-50/40">
                      <div className="flex-1 min-w-0">
                        <div className="font-medium text-sm truncate flex items-center gap-2">
                          <Package className="h-3 w-3 text-red-500" /> {it.product?.name}
                        </div>
                        <div className="text-xs text-slate-500">SKU: {it.product?.sku}</div>
                      </div>
                      <div className="text-right">
                        <div className="text-sm font-bold text-red-700">{it.quantity}</div>
                        <div className="text-xs text-slate-500">min {it.minThreshold}</div>
                      </div>
                    </li>
                  ))}
                </ul>
                {(user?.role === 'REQUEST_CREATOR' || user?.role === 'ADMIN') && (
                  <Link
                    href={`/requests/new?prefill=${encodeURIComponent(JSON.stringify(lowStockItems.map((it) => ({ productId: it.productId, quantity: Math.max(it.minThreshold * 2 - it.quantity, it.minThreshold) }))))}`}
                    className="flex items-center justify-center w-full h-10 rounded-md bg-amber-500 text-white text-sm font-medium hover:bg-amber-600"
                  >
                    <FilePlus className="h-4 w-4 mr-2" /> Raise Request to Replenish
                  </Link>
                )}
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
