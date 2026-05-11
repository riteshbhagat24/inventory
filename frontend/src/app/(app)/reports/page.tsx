'use client';
import { useEffect, useMemo, useState } from 'react';
import { Loader2, Download, ArrowDownToLine, ArrowUpFromLine, AlertOctagon, Package } from 'lucide-react';
import { AuthGuard } from '@/components/auth-guard';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { api, apiError } from '@/lib/api';
import { ReportSummary, Unit } from '@/lib/types';
import { toast } from '@/components/ui/toast';
import { formatDate } from '@/lib/utils';

type Tab = 'inward' | 'outward' | 'expired' | 'snapshot';
type Preset = 'today' | 'week' | 'month' | 'custom';

export default function ReportsPage() {
  return <AuthGuard roles={['WAREHOUSE_MANAGER', 'ADMIN', 'APPROVER']}><ReportsView /></AuthGuard>;
}

function ReportsView() {
  const [tab, setTab] = useState<Tab>('inward');
  const [preset, setPreset] = useState<Preset>('today');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [unitId, setUnitId] = useState('');
  const [units, setUnits] = useState<Unit[]>([]);
  const [data, setData] = useState<ReportSummary | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    api.get<Unit[]>('/units').then((r) => setUnits(r.data)).catch((e) => toast.error(apiError(e)));
  }, []);

  async function load() {
    setLoading(true);
    try {
      const params: Record<string, string> = {};
      if (preset !== 'custom') params.preset = preset;
      else { if (from) params.from = from; if (to) params.to = to; }
      if (unitId) params.unitId = unitId;
      const { data } = await api.get<ReportSummary>('/reports/summary', { params });
      setData(data);
    } catch (e) { toast.error(apiError(e)); }
    finally { setLoading(false); }
  }

  useEffect(() => { load(); /* eslint-disable-next-line */ }, []);

  function exportCsv() {
    if (!data) return;
    const sections = {
      inward: data.inward.rows.map((r) => ({
        time: r.timestamp, product: r.product.name, sku: r.product.sku, qty: r.quantity, source: r.source, by: r.performedBy?.name ?? '', notes: r.notes ?? '',
      })),
      outward: data.outward.rows.map((r) => ({
        time: r.timestamp, product: r.product.name, sku: r.product.sku, qty: r.quantity, unit: r.unit?.code ?? '', by: r.performedBy?.name ?? '', notes: r.notes ?? '',
      })),
      expired: [...data.expired.expired, ...data.expired.expiringSoon].map((p) => ({
        product: p.name, sku: p.sku, expiry: p.expiryDate ?? '', stock: p.inventory?.quantity ?? 0,
      })),
      snapshot: data.snapshot.items.map((it) => ({
        product: it.product?.name, sku: it.product?.sku, qty: it.quantity, min: it.minThreshold, unitType: it.product?.unitType,
      })),
    };
    const rows = sections[tab];
    if (!rows.length) { toast.info('Nothing to export'); return; }
    const headers = Object.keys(rows[0]);
    const csv = [headers.join(','), ...rows.map(r => headers.map(h => JSON.stringify((r as any)[h] ?? '')).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `report-${tab}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const summary = useMemo(() => data ? [
    { key: 'inward' as Tab, label: 'Inward', value: data.inward.totalQty, count: data.inward.totalEntries, icon: ArrowDownToLine, color: 'text-emerald-600 bg-emerald-100' },
    { key: 'outward' as Tab, label: 'Outward', value: data.outward.totalQty, count: data.outward.totalEntries, icon: ArrowUpFromLine, color: 'text-blue-600 bg-blue-100' },
    { key: 'expired' as Tab, label: 'Expired', value: data.expired.expiredCount, count: data.expired.expiringSoonCount, icon: AlertOctagon, color: 'text-red-600 bg-red-100' },
    { key: 'snapshot' as Tab, label: 'Remaining (SKUs)', value: data.snapshot.totalSkus, count: data.snapshot.totalUnits, icon: Package, color: 'text-slate-600 bg-slate-100' },
  ] : [], [data]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Reports</h1>
        <p className="text-sm text-muted-foreground">Inward, outward, expiring, and current stock</p>
      </div>

      <Card>
        <CardContent className="p-4 grid grid-cols-1 md:grid-cols-5 gap-3">
          <div className="md:col-span-1">
            <Label>Range</Label>
            <select className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={preset} onChange={(e) => setPreset(e.target.value as Preset)}>
              <option value="today">Today</option>
              <option value="week">Last 7 days</option>
              <option value="month">Last 30 days</option>
              <option value="custom">Custom</option>
            </select>
          </div>
          <div>
            <Label>From</Label>
            <Input type="date" value={from} disabled={preset !== 'custom'} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div>
            <Label>To</Label>
            <Input type="date" value={to} disabled={preset !== 'custom'} onChange={(e) => setTo(e.target.value)} />
          </div>
          <div>
            <Label>Unit</Label>
            <select className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={unitId} onChange={(e) => setUnitId(e.target.value)}>
              <option value="">All units</option>
              {units.map((u) => <option key={u.id} value={u.id}>{u.code} — {u.name}</option>)}
            </select>
          </div>
          <div className="flex items-end gap-2">
            <Button onClick={load} disabled={loading} className="flex-1">
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Apply'}
            </Button>
            <Button variant="outline" onClick={exportCsv} disabled={!data}>
              <Download className="h-4 w-4" />
            </Button>
          </div>
        </CardContent>
      </Card>

      {data && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {summary.map((s) => {
            const Icon = s.icon;
            const active = tab === s.key;
            return (
              <button key={s.key} onClick={() => setTab(s.key)}
                className={`text-left rounded-xl border p-4 transition-all ${active ? 'border-primary ring-2 ring-primary/20 bg-primary/5' : 'bg-card hover:border-slate-300'}`}>
                <div className="flex items-center justify-between mb-3">
                  <div className={`h-10 w-10 rounded-lg flex items-center justify-center ${s.color}`}><Icon className="h-5 w-5" /></div>
                  {active && <Badge className="bg-primary text-primary-foreground">Active</Badge>}
                </div>
                <div className="text-2xl font-bold">{s.value.toLocaleString()}</div>
                <div className="text-xs text-muted-foreground">{s.label} {s.key === 'expired' ? `(+${s.count} expiring)` : `· ${s.count} entries`}</div>
              </button>
            );
          })}
        </div>
      )}

      {data && tab === 'inward' && (
        <Card>
          <CardHeader>
            <CardTitle>Inward Entries</CardTitle>
            <CardDescription>Stock additions in the selected period</CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Time</TableHead>
                  <TableHead>Product</TableHead>
                  <TableHead>SKU</TableHead>
                  <TableHead>Qty</TableHead>
                  <TableHead>Source</TableHead>
                  <TableHead>By</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.inward.rows.length === 0
                  ? <TableRow><TableCell colSpan={6} className="text-center py-8 text-muted-foreground">No inward entries.</TableCell></TableRow>
                  : data.inward.rows.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="text-xs">{formatDate(r.timestamp)}</TableCell>
                      <TableCell className="font-medium">{r.product.name}</TableCell>
                      <TableCell className="font-mono text-xs">{r.product.sku}</TableCell>
                      <TableCell className="text-emerald-700 font-semibold">+{r.quantity} {r.product.unitType}</TableCell>
                      <TableCell><Badge className="bg-slate-100 text-slate-700">{r.source}</Badge></TableCell>
                      <TableCell>{r.performedBy?.name ?? '—'}</TableCell>
                    </TableRow>
                  ))
                }
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {data && tab === 'outward' && (
        <Card>
          <CardHeader>
            <CardTitle>Outward (Dispatch) Entries</CardTitle>
            <CardDescription>Stock dispatched to units in the selected period</CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Time</TableHead>
                  <TableHead>Product</TableHead>
                  <TableHead>SKU</TableHead>
                  <TableHead>Qty</TableHead>
                  <TableHead>To Unit</TableHead>
                  <TableHead>By</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.outward.rows.length === 0
                  ? <TableRow><TableCell colSpan={6} className="text-center py-8 text-muted-foreground">No outward entries.</TableCell></TableRow>
                  : data.outward.rows.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="text-xs">{formatDate(r.timestamp)}</TableCell>
                      <TableCell className="font-medium">{r.product.name}</TableCell>
                      <TableCell className="font-mono text-xs">{r.product.sku}</TableCell>
                      <TableCell className="text-blue-700 font-semibold">{Math.abs(r.quantity)} {r.product.unitType}</TableCell>
                      <TableCell>{r.unit ? <Badge className="bg-blue-50 text-blue-800 border-blue-200">{r.unit.code}</Badge> : '—'}</TableCell>
                      <TableCell>{r.performedBy?.name ?? '—'}</TableCell>
                    </TableRow>
                  ))
                }
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {data && tab === 'expired' && (
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle className="text-red-700">Expired ({data.expired.expiredCount})</CardTitle></CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader><TableRow><TableHead>Product</TableHead><TableHead>SKU</TableHead><TableHead>Expiry</TableHead><TableHead>Stock</TableHead></TableRow></TableHeader>
                <TableBody>
                  {data.expired.expired.length === 0
                    ? <TableRow><TableCell colSpan={4} className="text-center py-8 text-muted-foreground">No expired products.</TableCell></TableRow>
                    : data.expired.expired.map((p) => (
                      <TableRow key={p.id}>
                        <TableCell className="font-medium">{p.name}</TableCell>
                        <TableCell className="font-mono text-xs">{p.sku}</TableCell>
                        <TableCell className="text-red-700">{p.expiryDate ? new Date(p.expiryDate).toLocaleDateString() : '—'}</TableCell>
                        <TableCell>{p.inventory?.quantity ?? 0} {p.unitType}</TableCell>
                      </TableRow>
                    ))
                  }
                </TableBody>
              </Table>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle className="text-amber-700">Expiring Soon ({data.expired.expiringSoonCount})</CardTitle><CardDescription>Within next 7 days</CardDescription></CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader><TableRow><TableHead>Product</TableHead><TableHead>SKU</TableHead><TableHead>Expiry</TableHead><TableHead>Stock</TableHead></TableRow></TableHeader>
                <TableBody>
                  {data.expired.expiringSoon.length === 0
                    ? <TableRow><TableCell colSpan={4} className="text-center py-8 text-muted-foreground">Nothing expiring in 7 days.</TableCell></TableRow>
                    : data.expired.expiringSoon.map((p) => (
                      <TableRow key={p.id}>
                        <TableCell className="font-medium">{p.name}</TableCell>
                        <TableCell className="font-mono text-xs">{p.sku}</TableCell>
                        <TableCell className="text-amber-700">{p.expiryDate ? new Date(p.expiryDate).toLocaleDateString() : '—'}</TableCell>
                        <TableCell>{p.inventory?.quantity ?? 0} {p.unitType}</TableCell>
                      </TableRow>
                    ))
                  }
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </div>
      )}

      {data && tab === 'snapshot' && (
        <Card>
          <CardHeader>
            <CardTitle>Remaining Stock</CardTitle>
            <CardDescription>{data.snapshot.totalSkus} SKUs · {data.snapshot.totalUnits.toLocaleString()} total units · {data.snapshot.lowStockCount} low</CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow><TableHead>Product</TableHead><TableHead>SKU</TableHead><TableHead>Category</TableHead><TableHead>Qty</TableHead><TableHead>Min</TableHead><TableHead>Status</TableHead></TableRow>
              </TableHeader>
              <TableBody>
                {data.snapshot.items.map((it) => {
                  const low = it.quantity <= it.minThreshold;
                  return (
                    <TableRow key={it.id}>
                      <TableCell className="font-medium">{it.product?.name}</TableCell>
                      <TableCell className="font-mono text-xs">{it.product?.sku}</TableCell>
                      <TableCell className="text-sm">{it.product?.category?.name ?? '—'}</TableCell>
                      <TableCell className={low ? 'text-red-600 font-semibold' : ''}>{it.quantity} {it.product?.unitType}</TableCell>
                      <TableCell>{it.minThreshold}</TableCell>
                      <TableCell>{low ? <Badge className="bg-red-100 text-red-800">Low</Badge> : <Badge className="bg-emerald-100 text-emerald-800">OK</Badge>}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
