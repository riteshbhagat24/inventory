'use client';
import { useEffect, useState } from 'react';
import { Loader2, Plus, ArrowRight, Trash2 } from 'lucide-react';
import { AuthGuard } from '@/components/auth-guard';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { api, apiError } from '@/lib/api';
import { Product, Warehouse, WarehouseTransfer, TransferStatus } from '@/lib/types';
import { toast } from '@/components/ui/toast';
import { formatDate } from '@/lib/utils';

const STATUS_COLORS: Record<TransferStatus, string> = {
  DRAFT: 'bg-slate-100 text-slate-700',
  APPROVED: 'bg-blue-100 text-blue-800',
  IN_TRANSIT: 'bg-amber-100 text-amber-800',
  RECEIVED: 'bg-emerald-100 text-emerald-800',
  CANCELLED: 'bg-red-100 text-red-800',
};

export default function TransfersPage() {
  return <AuthGuard roles={['ADMIN', 'WAREHOUSE_MANAGER']}><TransfersView /></AuthGuard>;
}

function TransfersView() {
  const [list, setList] = useState<WarehouseTransfer[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState({
    fromWarehouseId: '',
    toWarehouseId: '',
    notes: '',
    items: [{ productId: '', quantity: 1 }],
  });

  async function load() {
    setLoading(true);
    try {
      const [t, w, p] = await Promise.all([
        api.get<WarehouseTransfer[]>('/transfers'),
        api.get<Warehouse[]>('/warehouses'),
        api.get<Product[]>('/products'),
      ]);
      setList(t.data); setWarehouses(w.data.filter(x => x.isActive)); setProducts(p.data);
    } catch (e) { toast.error(apiError(e)); } finally { setLoading(false); }
  }
  useEffect(() => { load(); }, []);

  async function createTransfer() {
    if (draft.fromWarehouseId === draft.toWarehouseId) { toast.error('From and To must differ'); return; }
    setBusy(true);
    try {
      await api.post('/transfers', {
        ...draft,
        items: draft.items.filter((i) => i.productId && i.quantity > 0),
      });
      toast.success('Transfer created (DRAFT)');
      setCreating(false);
      setDraft({ fromWarehouseId: '', toWarehouseId: '', notes: '', items: [{ productId: '', quantity: 1 }] });
      await load();
    } catch (e) { toast.error(apiError(e)); } finally { setBusy(false); }
  }

  async function action(id: string, op: 'approve' | 'ship' | 'receive') {
    setBusy(true);
    try {
      if (op === 'receive') {
        // simple: mark all remaining quantity as received
        const t = list.find(x => x.id === id);
        if (!t) return;
        const items = t.items
          .map((it) => ({ itemId: it.id, quantity: it.quantity - it.quantityReceived }))
          .filter(x => x.quantity > 0);
        if (!items.length) { toast.info('Nothing left to receive'); return; }
        await api.post(`/transfers/${id}/receive`, { items });
      } else {
        await api.post(`/transfers/${id}/${op}`);
      }
      toast.success('Done');
      await load();
    } catch (e) { toast.error(apiError(e)); } finally { setBusy(false); }
  }

  if (loading) return <div className="flex items-center justify-center h-64"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Inter-Warehouse Transfers</h1>
          <p className="text-sm text-muted-foreground">{list.length} transfer(s) · stock moves are written to the immutable ledger</p>
        </div>
        <Dialog open={creating} onOpenChange={setCreating}>
          <DialogTrigger asChild><Button><Plus className="h-4 w-4 mr-2" /> New Transfer</Button></DialogTrigger>
          <DialogContent className="max-w-3xl">
            <DialogHeader><DialogTitle>New Inter-Warehouse Transfer</DialogTitle></DialogHeader>
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>From</Label>
                  <select className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                    value={draft.fromWarehouseId} onChange={(e) => setDraft({ ...draft, fromWarehouseId: e.target.value })}>
                    <option value="">Select source</option>
                    {warehouses.map((w) => <option key={w.id} value={w.id}>{w.code} — {w.name}</option>)}
                  </select>
                </div>
                <div>
                  <Label>To</Label>
                  <select className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                    value={draft.toWarehouseId} onChange={(e) => setDraft({ ...draft, toWarehouseId: e.target.value })}>
                    <option value="">Select destination</option>
                    {warehouses.map((w) => <option key={w.id} value={w.id}>{w.code} — {w.name}</option>)}
                  </select>
                </div>
              </div>
              <div><Label>Notes</Label><Textarea value={draft.notes} onChange={(e) => setDraft({ ...draft, notes: e.target.value })} /></div>
              <div>
                <div className="flex items-center justify-between mb-2"><Label>Items</Label>
                  <Button size="sm" variant="outline" type="button" onClick={() => setDraft({ ...draft, items: [...draft.items, { productId: '', quantity: 1 }] })}>
                    <Plus className="h-3 w-3 mr-1" /> Add
                  </Button>
                </div>
                <div className="space-y-2">
                  {draft.items.map((it, idx) => (
                    <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                      <select className="col-span-8 flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                        value={it.productId} onChange={(e) => {
                          const ni = [...draft.items]; ni[idx].productId = e.target.value; setDraft({ ...draft, items: ni });
                        }}>
                        <option value="">Select product</option>
                        {products.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.sku}) — total: {p.inventory?.quantity ?? 0}</option>)}
                      </select>
                      <Input type="number" min={1} className="col-span-3" value={it.quantity} onChange={(e) => {
                        const ni = [...draft.items]; ni[idx].quantity = Number(e.target.value); setDraft({ ...draft, items: ni });
                      }} />
                      <Button type="button" variant="ghost" size="icon" className="col-span-1" disabled={draft.items.length === 1}
                        onClick={() => setDraft({ ...draft, items: draft.items.filter((_, i) => i !== idx) })}>
                        <Trash2 className="h-4 w-4 text-red-500" />
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setCreating(false)}>Cancel</Button>
              <Button onClick={createTransfer} disabled={busy}>Create</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      <div className="space-y-3">
        {list.length === 0 && <Card><CardContent className="py-10 text-center text-sm text-muted-foreground">No transfers yet.</CardContent></Card>}
        {list.map((t) => (
          <Card key={t.id}>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <CardTitle className="text-base">{t.fromWarehouse.code} <ArrowRight className="inline h-4 w-4" /> {t.toWarehouse.code}</CardTitle>
                  <Badge className={STATUS_COLORS[t.status]}>{t.status.replace('_', ' ')}</Badge>
                </div>
                <div className="flex gap-2">
                  {t.status === 'DRAFT' && <Button size="sm" variant="outline" onClick={() => action(t.id, 'approve')} disabled={busy}>Approve</Button>}
                  {t.status === 'APPROVED' && <Button size="sm" onClick={() => action(t.id, 'ship')} disabled={busy}>Ship</Button>}
                  {t.status === 'IN_TRANSIT' && <Button size="sm" onClick={() => action(t.id, 'receive')} disabled={busy}>Receive All</Button>}
                </div>
              </div>
              <p className="text-xs text-slate-500">Created {formatDate(t.createdAt)}{t.shippedAt ? ` · shipped ${formatDate(t.shippedAt)}` : ''}{t.receivedAt ? ` · received ${formatDate(t.receivedAt)}` : ''}</p>
            </CardHeader>
            <CardContent>
              <div className="space-y-1 text-sm">
                {t.items.map((it) => (
                  <div key={it.id} className="flex items-center justify-between border-b py-1 last:border-0">
                    <span>{it.product.name} <span className="text-xs text-slate-500 font-mono">({it.product.sku})</span></span>
                    <span className="text-slate-600">{it.quantityReceived}/{it.quantity} {it.product.unitType}</span>
                  </div>
                ))}
                {t.notes && <p className="text-xs text-slate-500 mt-2 italic">{t.notes}</p>}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
