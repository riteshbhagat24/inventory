'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Loader2, Search, Upload, AlertTriangle, Plus, FilePlus } from 'lucide-react';
import { AuthGuard } from '@/components/auth-guard';
import { api, apiError } from '@/lib/api';
import { Category, InventoryEntry } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { toast } from '@/components/ui/toast';
import { useAuth } from '@/lib/auth-store';
import { PRODUCT_UNITS, UNIT_LABELS } from '@/lib/product-units';

export default function InventoryPage() {
  return <AuthGuard roles={['WAREHOUSE_MANAGER', 'ADMIN', 'APPROVER']}><InventoryView /></AuthGuard>;
}

function InventoryView() {
  const user = useAuth(s => s.user);
  const canEdit = user?.role === 'WAREHOUSE_MANAGER' || user?.role === 'ADMIN';
  const canRaise = user?.role === 'REQUEST_CREATOR' || user?.role === 'ADMIN';

  const [items, setItems] = useState<InventoryEntry[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [lowOnly, setLowOnly] = useState(false);
  const [editing, setEditing] = useState<InventoryEntry | null>(null);
  const [editQty, setEditQty] = useState(0);
  const [editMin, setEditMin] = useState(0);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const [creating, setCreating] = useState(false);
  const [newP, setNewP] = useState({
    name: '', sku: '', unitType: 'PIECES', categoryId: '', brand: '', barcode: '',
    initialQuantity: 0, minThreshold: 10, reorderLevel: 10, maximumCapacity: 0,
    storageType: 'AMBIENT', isFuel: false, expiryDate: '',
  });

  async function load() {
    setLoading(true);
    try {
      const [inv, cats] = await Promise.all([
        api.get<InventoryEntry[]>('/inventory'),
        api.get<Category[]>('/categories'),
      ]);
      setItems(inv.data); setCategories(cats.data);
    } catch (e) { toast.error(apiError(e)); }
    finally { setLoading(false); }
  }
  useEffect(() => { load(); }, []);

  async function saveEdit() {
    if (!editing) return;
    setBusy(true);
    try {
      await api.patch(`/inventory/${editing.productId}`, { quantity: editQty, minThreshold: editMin });
      toast.success('Inventory updated');
      setEditing(null);
      await load();
    } catch (e) { toast.error(apiError(e)); }
    finally { setBusy(false); }
  }

  async function createProduct() {
    setBusy(true);
    try {
      const payload: any = {
        name: newP.name,
        sku: newP.sku,
        unitType: newP.unitType,
        initialQuantity: newP.initialQuantity,
        minThreshold: newP.minThreshold,
        reorderLevel: newP.reorderLevel,
        storageType: newP.storageType,
        isFuel: newP.isFuel,
      };
      if (newP.brand) payload.brand = newP.brand;
      if (newP.barcode) payload.barcode = newP.barcode;
      if (newP.maximumCapacity > 0) payload.maximumCapacity = newP.maximumCapacity;
      if (newP.categoryId) payload.categoryId = newP.categoryId;
      if (newP.expiryDate) payload.expiryDate = new Date(newP.expiryDate).toISOString();
      await api.post('/products', payload);
      toast.success('Product created');
      setCreating(false);
      setNewP({
        name: '', sku: '', unitType: 'PIECES', categoryId: '', brand: '', barcode: '',
        initialQuantity: 0, minThreshold: 10, reorderLevel: 10, maximumCapacity: 0,
        storageType: 'AMBIENT', isFuel: false, expiryDate: '',
      });
      await load();
    } catch (e) { toast.error(apiError(e)); }
    finally { setBusy(false); }
  }

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    const fd = new FormData(); fd.append('file', file);
    try {
      const { data } = await api.post('/inventory/upload', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      const errCount = data.errors?.length ?? 0;
      const msg = `Inserted ${data.inserted}, updated ${data.updated}${errCount ? `, ${errCount} errors` : ''}`;
      errCount > 0 ? toast.info(msg) : toast.success(msg);
      await load();
    } catch (er) { toast.error(apiError(er)); }
    finally { setBusy(false); if (fileRef.current) fileRef.current.value = ''; }
  }

  const today = new Date(); today.setHours(0, 0, 0, 0);
  const filtered = items.filter((it) => {
    if (lowOnly && it.quantity > it.minThreshold) return false;
    if (search) {
      const q = search.toLowerCase();
      if (!it.product?.name.toLowerCase().includes(q) && !it.product?.sku.toLowerCase().includes(q)) return false;
    }
    return true;
  });

  const lowStockItems = items.filter((it) => it.quantity <= it.minThreshold);
  const lowStockQuery = lowStockItems.length
    ? '?prefill=' + encodeURIComponent(JSON.stringify(lowStockItems.map((it) => ({ productId: it.productId, quantity: Math.max(it.minThreshold * 2 - it.quantity, it.minThreshold) }))))
    : '';

  if (loading) return <div className="flex items-center justify-center h-64"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Inventory</h1>
          <p className="text-sm text-muted-foreground">{filtered.length} of {items.length} products</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          {canRaise && lowStockItems.length > 0 && (
            <Link href={`/requests/new${lowStockQuery}`} className="inline-flex h-10 items-center px-4 rounded-md bg-amber-500 text-white text-sm font-medium hover:bg-amber-600">
              <FilePlus className="h-4 w-4 mr-2" /> Raise Request for {lowStockItems.length} Low-Stock Item(s)
            </Link>
          )}
          {canEdit && (
            <>
              <input ref={fileRef} type="file" accept=".csv,.xlsx,.xls" hidden onChange={handleUpload} />
              <Button variant="outline" onClick={() => fileRef.current?.click()} disabled={busy}>
                <Upload className="h-4 w-4 mr-2" /> Bulk Upload
              </Button>
              <Dialog open={creating} onOpenChange={setCreating}>
                <DialogTrigger asChild>
                  <Button><Plus className="h-4 w-4 mr-2" /> Add Product</Button>
                </DialogTrigger>
                <DialogContent className="max-w-3xl">
                  <DialogHeader><DialogTitle>Add Product (SKU Master)</DialogTitle></DialogHeader>
                  <div className="grid gap-3 max-h-[70vh] overflow-y-auto pr-1">
                    <div className="grid grid-cols-2 gap-3">
                      <div><Label>Name *</Label><Input value={newP.name} onChange={(e) => setNewP({ ...newP, name: e.target.value })} /></div>
                      <div><Label>Brand</Label><Input value={newP.brand} onChange={(e) => setNewP({ ...newP, brand: e.target.value })} /></div>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div><Label>SKU *</Label><Input value={newP.sku} onChange={(e) => setNewP({ ...newP, sku: e.target.value })} placeholder="UPPERCASE" /></div>
                      <div><Label>Barcode</Label><Input value={newP.barcode} onChange={(e) => setNewP({ ...newP, barcode: e.target.value })} placeholder="EAN / UPC / Code-128" /></div>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <Label>Unit of Measure *</Label>
                        <select className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={newP.unitType} onChange={(e) => setNewP({ ...newP, unitType: e.target.value })}>
                          {PRODUCT_UNITS.map((u) => <option key={u} value={u}>{UNIT_LABELS[u]}</option>)}
                        </select>
                      </div>
                      <div>
                        <Label>Storage Type</Label>
                        <select className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={newP.storageType} onChange={(e) => setNewP({ ...newP, storageType: e.target.value })}>
                          {['AMBIENT','CHILLED','FROZEN','HAZMAT','FUEL_TANK','BULK_DRY','BULK_LIQUID'].map((s) => <option key={s} value={s}>{s.replace('_', ' ')}</option>)}
                        </select>
                      </div>
                    </div>
                    <div>
                      <Label>Category</Label>
                      <select className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={newP.categoryId} onChange={(e) => setNewP({ ...newP, categoryId: e.target.value })}>
                        <option value="">— None —</option>
                        {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                      </select>
                    </div>
                    <div className="grid grid-cols-4 gap-3">
                      <div><Label>Initial Qty</Label><Input type="number" min={0} value={newP.initialQuantity} onChange={(e) => setNewP({ ...newP, initialQuantity: Number(e.target.value) })} /></div>
                      <div><Label>Min Threshold</Label><Input type="number" min={0} value={newP.minThreshold} onChange={(e) => setNewP({ ...newP, minThreshold: Number(e.target.value) })} /></div>
                      <div><Label>Reorder Level</Label><Input type="number" min={0} value={newP.reorderLevel} onChange={(e) => setNewP({ ...newP, reorderLevel: Number(e.target.value) })} /></div>
                      <div><Label>Max Capacity</Label><Input type="number" min={0} value={newP.maximumCapacity} onChange={(e) => setNewP({ ...newP, maximumCapacity: Number(e.target.value) })} /></div>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div><Label>Expiry Date</Label><Input type="date" value={newP.expiryDate} onChange={(e) => setNewP({ ...newP, expiryDate: e.target.value })} /></div>
                      <div className="flex items-end">
                        <label className="flex items-center gap-2 text-sm">
                          <input type="checkbox" checked={newP.isFuel} onChange={(e) => setNewP({ ...newP, isFuel: e.target.checked })} />
                          This product is a fuel (uses Fuel module instead of Requests)
                        </label>
                      </div>
                    </div>
                  </div>
                  <DialogFooter>
                    <Button variant="outline" onClick={() => setCreating(false)}>Cancel</Button>
                    <Button onClick={createProduct} disabled={busy}>Create</Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </>
          )}
        </div>
      </div>

      <Card>
        <CardContent className="p-4 flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <Input className="pl-9" placeholder="Search products…" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <Button variant={lowOnly ? 'default' : 'outline'} onClick={() => setLowOnly(!lowOnly)}>
            <AlertTriangle className="h-4 w-4 mr-2" /> Low Stock Only
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Product</TableHead>
                <TableHead>SKU</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Quantity</TableHead>
                <TableHead>Min Threshold</TableHead>
                <TableHead>Expiry</TableHead>
                <TableHead>Status</TableHead>
                {canEdit && <TableHead></TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((it) => {
                const low = it.quantity <= it.minThreshold;
                const exp = it.product?.expiryDate ? new Date(it.product.expiryDate) : null;
                const expired = exp && exp < today;
                const expiringSoon = exp && !expired && exp.getTime() - today.getTime() < 7 * 86400_000;
                return (
                  <TableRow key={it.id}>
                    <TableCell className="font-medium">{it.product?.name}</TableCell>
                    <TableCell className="font-mono text-xs">{it.product?.sku}</TableCell>
                    <TableCell className="text-sm">{it.product?.category?.name ?? '—'}</TableCell>
                    <TableCell className={low ? 'text-red-600 font-semibold' : ''}>{it.quantity} {it.product?.unitType}</TableCell>
                    <TableCell>{it.minThreshold}</TableCell>
                    <TableCell className="text-xs">
                      {exp ? exp.toLocaleDateString() : '—'}
                    </TableCell>
                    <TableCell className="space-x-1">
                      {expired && <Badge className="bg-red-100 text-red-800 border-red-200">Expired</Badge>}
                      {expiringSoon && <Badge className="bg-amber-100 text-amber-800 border-amber-200">Expiring</Badge>}
                      {low
                        ? <Badge className="bg-red-100 text-red-800 border-red-200">Low Stock</Badge>
                        : !expired && !expiringSoon && <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200">OK</Badge>}
                    </TableCell>
                    {canEdit && (
                      <TableCell>
                        <Button size="sm" variant="ghost" onClick={() => { setEditing(it); setEditQty(it.quantity); setEditMin(it.minThreshold); }}>Edit</Button>
                      </TableCell>
                    )}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Edit Inventory — {editing?.product?.name}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div><Label>Quantity</Label><Input type="number" min={0} value={editQty} onChange={(e) => setEditQty(Number(e.target.value))} /></div>
            <div><Label>Min Threshold</Label><Input type="number" min={0} value={editMin} onChange={(e) => setEditMin(Number(e.target.value))} /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)}>Cancel</Button>
            <Button onClick={saveEdit} disabled={busy}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Card>
        <CardHeader><CardTitle>CSV / Excel Format</CardTitle></CardHeader>
        <CardContent className="text-sm text-slate-600">
          <p>Required columns: <code>sku, quantity, min_threshold</code>. New products also need: <code>name, unit_type</code> ({PRODUCT_UNITS.join(', ')}). Optional: <code>category, expiry_date</code> (YYYY-MM-DD).</p>
          <p className="mt-2">Existing SKUs are updated; new SKUs are inserted. Every change is logged to the movements ledger.</p>
        </CardContent>
      </Card>
    </div>
  );
}
