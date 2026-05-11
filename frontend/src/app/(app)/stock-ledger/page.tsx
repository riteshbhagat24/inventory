'use client';
import { useEffect, useMemo, useState } from 'react';
import { Loader2, Search, Download } from 'lucide-react';
import { AuthGuard } from '@/components/auth-guard';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { api, apiError } from '@/lib/api';
import { LedgerType, StockLedgerEntry, Warehouse } from '@/lib/types';
import { toast } from '@/components/ui/toast';
import { formatDate } from '@/lib/utils';

const TYPE_COLORS: Partial<Record<LedgerType, string>> = {
  STOCK_IN: 'bg-emerald-100 text-emerald-800',
  STOCK_OUT: 'bg-blue-100 text-blue-800',
  TRANSFER_IN: 'bg-cyan-100 text-cyan-800',
  TRANSFER_OUT: 'bg-cyan-100 text-cyan-800',
  DISPATCH: 'bg-blue-100 text-blue-800',
  ADJUSTMENT: 'bg-amber-100 text-amber-800',
  EXPIRY_REMOVAL: 'bg-red-100 text-red-800',
  DAMAGE: 'bg-red-100 text-red-800',
  RETURN: 'bg-purple-100 text-purple-800',
  RESERVE: 'bg-slate-100 text-slate-800',
  RELEASE: 'bg-slate-100 text-slate-800',
  OPENING_BALANCE: 'bg-slate-100 text-slate-800',
};

export default function StockLedgerPage() {
  return <AuthGuard roles={['ADMIN', 'WAREHOUSE_MANAGER', 'APPROVER']}><LedgerView /></AuthGuard>;
}

function LedgerView() {
  const [items, setItems] = useState<StockLedgerEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const limit = 50;

  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [warehouseId, setWarehouseId] = useState('');
  const [type, setType] = useState<string>('');
  const [search, setSearch] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get<Warehouse[]>('/warehouses').then((r) => setWarehouses(r.data)).catch(() => {});
  }, []);

  async function load() {
    setLoading(true);
    try {
      const params: Record<string, string> = { page: String(page), limit: String(limit) };
      if (warehouseId) params.warehouseId = warehouseId;
      if (type) params.type = type;
      if (from) params.from = from;
      if (to) params.to = to;
      const { data } = await api.get('/stock/ledger', { params });
      setItems(data.items); setTotal(data.total);
    } catch (e) { toast.error(apiError(e)); }
    finally { setLoading(false); }
  }
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [page, warehouseId, type, from, to]);

  const filtered = useMemo(() => {
    if (!search) return items;
    const q = search.toLowerCase();
    return items.filter((it) =>
      it.product.name.toLowerCase().includes(q) ||
      it.product.sku.toLowerCase().includes(q) ||
      (it.reasonCode ?? '').toLowerCase().includes(q),
    );
  }, [items, search]);

  function exportCsv() {
    if (!filtered.length) return;
    const rows = filtered.map((it) => ({
      time: it.timestamp, product: it.product.name, sku: it.product.sku,
      type: it.type, reason: it.reasonCode ?? '', delta: it.quantityDelta,
      before: it.balanceBefore, after: it.balanceAfter,
      warehouse: it.warehouse.code, bin: it.bin?.code ?? '',
      ref: it.refType ?? '', refId: it.refId ?? '',
      by: it.performedBy?.name ?? '', notes: it.notes ?? '',
    }));
    const headers = Object.keys(rows[0]);
    const csv = [headers.join(','), ...rows.map(r => headers.map(h => JSON.stringify((r as any)[h] ?? '')).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `stock-ledger-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
    URL.revokeObjectURL(url);
  }

  const totalPages = Math.max(1, Math.ceil(total / limit));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Stock Ledger</h1>
        <p className="text-sm text-muted-foreground">Immutable record of every inventory movement. {total.toLocaleString()} entries.</p>
      </div>

      <Card>
        <CardContent className="p-4 grid grid-cols-1 md:grid-cols-6 gap-3">
          <div className="md:col-span-2">
            <Label>Search</Label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <Input className="pl-9" placeholder="Product / SKU / reason…" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
          </div>
          <div>
            <Label>Warehouse</Label>
            <select className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={warehouseId} onChange={(e) => { setWarehouseId(e.target.value); setPage(1); }}>
              <option value="">All</option>
              {warehouses.map((w) => <option key={w.id} value={w.id}>{w.code} — {w.name}</option>)}
            </select>
          </div>
          <div>
            <Label>Type</Label>
            <select className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={type} onChange={(e) => { setType(e.target.value); setPage(1); }}>
              <option value="">All</option>
              {['STOCK_IN','STOCK_OUT','DISPATCH','TRANSFER_IN','TRANSFER_OUT','ADJUSTMENT','RETURN','DAMAGE','EXPIRY_REMOVAL'].map(t => <option key={t} value={t}>{t.replace('_',' ')}</option>)}
            </select>
          </div>
          <div>
            <Label>From</Label>
            <Input type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} />
          </div>
          <div className="flex flex-col">
            <Label>To</Label>
            <div className="flex gap-2">
              <Input type="date" value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }} />
              <Button variant="outline" size="icon" onClick={exportCsv}><Download className="h-4 w-4" /></Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          {loading ? (
            <div className="flex items-center justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Time</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Product</TableHead>
                  <TableHead>Warehouse / Bin</TableHead>
                  <TableHead className="text-right">Δ</TableHead>
                  <TableHead className="text-right">Before</TableHead>
                  <TableHead className="text-right">After</TableHead>
                  <TableHead>Reason</TableHead>
                  <TableHead>By</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.length === 0
                  ? <TableRow><TableCell colSpan={9} className="text-center py-8 text-muted-foreground">No ledger entries match.</TableCell></TableRow>
                  : filtered.map((it) => (
                    <TableRow key={it.id}>
                      <TableCell className="text-xs">{formatDate(it.timestamp)}</TableCell>
                      <TableCell><Badge className={TYPE_COLORS[it.type] ?? 'bg-slate-100 text-slate-800'}>{it.type.replace('_', ' ')}</Badge></TableCell>
                      <TableCell>
                        <div className="font-medium">{it.product.name}</div>
                        <div className="font-mono text-xs text-slate-500">{it.product.sku}</div>
                      </TableCell>
                      <TableCell className="text-xs">
                        <div>{it.warehouse.code}</div>
                        {it.bin && <div className="text-slate-500">{it.bin.code}</div>}
                      </TableCell>
                      <TableCell className={`text-right font-mono ${it.quantityDelta > 0 ? 'text-emerald-700' : 'text-red-700'}`}>
                        {it.quantityDelta > 0 ? '+' : ''}{it.quantityDelta}
                      </TableCell>
                      <TableCell className="text-right font-mono">{it.balanceBefore}</TableCell>
                      <TableCell className="text-right font-mono font-semibold">{it.balanceAfter}</TableCell>
                      <TableCell className="text-xs">{it.reasonCode ?? '—'}</TableCell>
                      <TableCell className="text-xs">{it.performedBy?.name ?? '—'}</TableCell>
                    </TableRow>
                  ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {totalPages > 1 && (
        <div className="flex items-center justify-between text-sm">
          <span>Page {page} of {totalPages} · {total} total</span>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" disabled={page === 1} onClick={() => setPage(p => p - 1)}>Prev</Button>
            <Button variant="outline" size="sm" disabled={page === totalPages} onClick={() => setPage(p => p + 1)}>Next</Button>
          </div>
        </div>
      )}
    </div>
  );
}
