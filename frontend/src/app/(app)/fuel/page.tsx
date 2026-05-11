'use client';
import { useEffect, useState } from 'react';
import { Loader2, Plus, Truck, Fuel as FuelIcon } from 'lucide-react';
import { AuthGuard } from '@/components/auth-guard';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { api, apiError } from '@/lib/api';
import { Product, Unit, Warehouse } from '@/lib/types';
import { toast } from '@/components/ui/toast';
import { formatDate } from '@/lib/utils';

interface Vehicle { id: string; registrationNumber: string; type?: string; driverName?: string; }
interface FuelLog {
  id: string; type: 'INWARD' | 'OUTWARD';
  product: Product; vehicle?: Vehicle | null; consumerUnit?: Unit | null;
  quantity: number; meterReading?: number | null;
  performedBy?: { id: string; name: string }; timestamp: string; notes?: string | null;
}

export default function FuelPage() {
  return <AuthGuard roles={['ADMIN', 'WAREHOUSE_MANAGER']}><FuelView /></AuthGuard>;
}

function FuelView() {
  const [logs, setLogs] = useState<FuelLog[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [newLogOpen, setNewLogOpen] = useState(false);
  const [newVehicleOpen, setNewVehicleOpen] = useState(false);
  const [newLog, setNewLog] = useState({
    type: 'OUTWARD' as 'INWARD' | 'OUTWARD',
    productId: '', vehicleId: '', consumerUnitId: '', quantity: 0, meterReading: '', notes: '', warehouseId: '',
  });
  const [newVehicle, setNewVehicle] = useState({ registrationNumber: '', type: '', driverName: '' });

  async function load() {
    setLoading(true);
    try {
      const [l, v, p, u, w] = await Promise.all([
        api.get<FuelLog[]>('/fuel/logs'),
        api.get<Vehicle[]>('/fuel/vehicles'),
        api.get<Product[]>('/products?search='),
        api.get<Unit[]>('/units'),
        api.get<Warehouse[]>('/warehouses'),
      ]);
      setLogs(l.data); setVehicles(v.data); setProducts(p.data.filter(x => x.isFuel)); setUnits(u.data); setWarehouses(w.data);
    } catch (e) { toast.error(apiError(e)); } finally { setLoading(false); }
  }
  useEffect(() => { load(); }, []);

  async function createLog() {
    if (!newLog.productId || !newLog.warehouseId || newLog.quantity <= 0) { toast.error('Fill product, warehouse, and quantity'); return; }
    setBusy(true);
    try {
      await api.post('/fuel/logs', {
        type: newLog.type,
        productId: newLog.productId,
        warehouseId: newLog.warehouseId,
        vehicleId: newLog.vehicleId || undefined,
        consumerUnitId: newLog.consumerUnitId || undefined,
        quantity: newLog.quantity,
        meterReading: newLog.meterReading ? Number(newLog.meterReading) : undefined,
        notes: newLog.notes,
      });
      toast.success('Logged');
      setNewLogOpen(false);
      setNewLog({ type: 'OUTWARD', productId: '', vehicleId: '', consumerUnitId: '', quantity: 0, meterReading: '', notes: '', warehouseId: '' });
      await load();
    } catch (e) { toast.error(apiError(e)); } finally { setBusy(false); }
  }

  async function createVehicle() {
    setBusy(true);
    try {
      await api.post('/fuel/vehicles', newVehicle);
      toast.success('Vehicle added');
      setNewVehicleOpen(false); setNewVehicle({ registrationNumber: '', type: '', driverName: '' });
      await load();
    } catch (e) { toast.error(apiError(e)); } finally { setBusy(false); }
  }

  if (loading) return <div className="flex items-center justify-center h-64"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Fuel Management</h1>
          <p className="text-sm text-muted-foreground">Inward, issue, and per-vehicle consumption · writes to stock ledger</p>
        </div>
        <div className="flex gap-2">
          <Dialog open={newVehicleOpen} onOpenChange={setNewVehicleOpen}>
            <DialogTrigger asChild><Button variant="outline"><Truck className="h-4 w-4 mr-2" /> Add Vehicle</Button></DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>Add Vehicle</DialogTitle></DialogHeader>
              <div className="space-y-3">
                <div><Label>Registration *</Label><Input value={newVehicle.registrationNumber} onChange={(e) => setNewVehicle({ ...newVehicle, registrationNumber: e.target.value })} placeholder="e.g. KA-01-AB-1234" /></div>
                <div><Label>Type</Label><Input value={newVehicle.type} onChange={(e) => setNewVehicle({ ...newVehicle, type: e.target.value })} placeholder="truck / forklift / generator" /></div>
                <div><Label>Driver Name</Label><Input value={newVehicle.driverName} onChange={(e) => setNewVehicle({ ...newVehicle, driverName: e.target.value })} /></div>
              </div>
              <DialogFooter><Button variant="outline" onClick={() => setNewVehicleOpen(false)}>Cancel</Button><Button onClick={createVehicle} disabled={busy}>Save</Button></DialogFooter>
            </DialogContent>
          </Dialog>

          <Dialog open={newLogOpen} onOpenChange={setNewLogOpen}>
            <DialogTrigger asChild><Button><Plus className="h-4 w-4 mr-2" /> New Fuel Log</Button></DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>New Fuel Log</DialogTitle></DialogHeader>
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label>Type *</Label>
                    <select className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={newLog.type} onChange={(e) => setNewLog({ ...newLog, type: e.target.value as any })}>
                      <option value="OUTWARD">OUTWARD (issue)</option>
                      <option value="INWARD">INWARD (receipt)</option>
                    </select>
                  </div>
                  <div>
                    <Label>Warehouse *</Label>
                    <select className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={newLog.warehouseId} onChange={(e) => setNewLog({ ...newLog, warehouseId: e.target.value })}>
                      <option value="">Select</option>
                      {warehouses.map((w) => <option key={w.id} value={w.id}>{w.code}</option>)}
                    </select>
                  </div>
                </div>
                <div>
                  <Label>Fuel Product *</Label>
                  <select className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={newLog.productId} onChange={(e) => setNewLog({ ...newLog, productId: e.target.value })}>
                    <option value="">{products.length === 0 ? 'No products flagged isFuel — create one in Inventory' : 'Select fuel'}</option>
                    {products.map((p) => <option key={p.id} value={p.id}>{p.name} — current: {p.inventory?.quantity ?? 0} {p.unitType}</option>)}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label>Vehicle</Label>
                    <select className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={newLog.vehicleId} onChange={(e) => setNewLog({ ...newLog, vehicleId: e.target.value })}>
                      <option value="">— None —</option>
                      {vehicles.map((v) => <option key={v.id} value={v.id}>{v.registrationNumber}{v.driverName ? ` · ${v.driverName}` : ''}</option>)}
                    </select>
                  </div>
                  <div>
                    <Label>Consumer Unit</Label>
                    <select className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={newLog.consumerUnitId} onChange={(e) => setNewLog({ ...newLog, consumerUnitId: e.target.value })}>
                      <option value="">— None —</option>
                      {units.map((u) => <option key={u.id} value={u.id}>{u.code}</option>)}
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div><Label>Quantity *</Label><Input type="number" min={1} value={newLog.quantity} onChange={(e) => setNewLog({ ...newLog, quantity: Number(e.target.value) })} /></div>
                  <div><Label>Meter Reading</Label><Input type="number" value={newLog.meterReading} onChange={(e) => setNewLog({ ...newLog, meterReading: e.target.value })} /></div>
                </div>
                <div><Label>Notes</Label><Textarea value={newLog.notes} onChange={(e) => setNewLog({ ...newLog, notes: e.target.value })} /></div>
              </div>
              <DialogFooter><Button variant="outline" onClick={() => setNewLogOpen(false)}>Cancel</Button><Button onClick={createLog} disabled={busy}>Save</Button></DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      <Card>
        <CardHeader><CardTitle>Fuel Logs ({logs.length})</CardTitle></CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Time</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Fuel</TableHead>
                <TableHead>Vehicle</TableHead>
                <TableHead>Unit</TableHead>
                <TableHead className="text-right">Qty</TableHead>
                <TableHead className="text-right">Meter</TableHead>
                <TableHead>By</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {logs.length === 0
                ? <TableRow><TableCell colSpan={8} className="text-center py-8 text-muted-foreground">No fuel logs yet.</TableCell></TableRow>
                : logs.map((l) => (
                  <TableRow key={l.id}>
                    <TableCell className="text-xs">{formatDate(l.timestamp)}</TableCell>
                    <TableCell><Badge className={l.type === 'INWARD' ? 'bg-emerald-100 text-emerald-800' : 'bg-blue-100 text-blue-800'}>{l.type}</Badge></TableCell>
                    <TableCell className="font-medium">{l.product.name}</TableCell>
                    <TableCell>{l.vehicle?.registrationNumber ?? '—'}</TableCell>
                    <TableCell>{l.consumerUnit?.code ?? '—'}</TableCell>
                    <TableCell className="text-right font-mono">{l.quantity} {l.product.unitType}</TableCell>
                    <TableCell className="text-right font-mono">{l.meterReading ?? '—'}</TableCell>
                    <TableCell className="text-xs">{l.performedBy?.name ?? '—'}</TableCell>
                  </TableRow>
                ))
              }
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><FuelIcon className="h-4 w-4" /> Setup</CardTitle></CardHeader>
        <CardContent className="text-sm text-slate-600 space-y-1">
          <p>1. Create a fuel product in <b>Inventory</b> with <b>isFuel = true</b> and unit type LITER (or appropriate).</p>
          <p>2. Add vehicles here.</p>
          <p>3. Log inward (tank refill) and outward (vehicle/equipment issue) transactions. Every entry writes to the Stock Ledger.</p>
        </CardContent>
      </Card>
    </div>
  );
}
