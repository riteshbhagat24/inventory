'use client';
import { useEffect, useState } from 'react';
import { Loader2, Plus, Trash2, ChevronDown, ChevronRight, Warehouse as WarehouseIcon, Layers, Package } from 'lucide-react';
import { AuthGuard } from '@/components/auth-guard';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { api, apiError } from '@/lib/api';
import { Warehouse } from '@/lib/types';
import { toast } from '@/components/ui/toast';
import { useAuth } from '@/lib/auth-store';

export default function WarehousesPage() {
  return <AuthGuard roles={['ADMIN', 'WAREHOUSE_MANAGER']}><WarehousesView /></AuthGuard>;
}

function WarehousesView() {
  const user = useAuth(s => s.user);
  const isAdmin = user?.role === 'ADMIN';
  const [list, setList] = useState<Warehouse[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  // dialogs
  const [whOpen, setWhOpen] = useState(false);
  const [zoneOpen, setZoneOpen] = useState<{ warehouseId: string } | null>(null);
  const [rackOpen, setRackOpen] = useState<{ zoneId: string } | null>(null);
  const [binOpen, setBinOpen] = useState<{ rackId: string } | null>(null);

  const [newWh, setNewWh] = useState({ code: '', name: '', address: '' });
  const [newZone, setNewZone] = useState({ code: '', name: '' });
  const [newRack, setNewRack] = useState({ code: '', name: '' });
  const [newBin, setNewBin] = useState({ code: '', name: '', capacity: 0 });

  async function load() {
    setLoading(true);
    try { const { data } = await api.get<Warehouse[]>('/warehouses'); setList(data); }
    catch (e) { toast.error(apiError(e)); }
    finally { setLoading(false); }
  }
  useEffect(() => { load(); }, []);

  function toggle(id: string) {
    const next = new Set(expanded);
    next.has(id) ? next.delete(id) : next.add(id);
    setExpanded(next);
  }

  async function createWarehouse() {
    setBusy(true);
    try { await api.post('/warehouses', newWh); toast.success('Warehouse created'); setWhOpen(false); setNewWh({ code: '', name: '', address: '' }); await load(); }
    catch (e) { toast.error(apiError(e)); } finally { setBusy(false); }
  }
  async function createZone() {
    if (!zoneOpen) return;
    setBusy(true);
    try { await api.post('/warehouses/zones', { ...newZone, warehouseId: zoneOpen.warehouseId }); toast.success('Zone created'); setZoneOpen(null); setNewZone({ code: '', name: '' }); await load(); }
    catch (e) { toast.error(apiError(e)); } finally { setBusy(false); }
  }
  async function createRack() {
    if (!rackOpen) return;
    setBusy(true);
    try { await api.post('/warehouses/racks', { ...newRack, zoneId: rackOpen.zoneId }); toast.success('Rack created'); setRackOpen(null); setNewRack({ code: '', name: '' }); await load(); }
    catch (e) { toast.error(apiError(e)); } finally { setBusy(false); }
  }
  async function createBin() {
    if (!binOpen) return;
    setBusy(true);
    try { await api.post('/warehouses/bins', { ...newBin, rackId: binOpen.rackId, capacity: newBin.capacity || undefined }); toast.success('Bin created'); setBinOpen(null); setNewBin({ code: '', name: '', capacity: 0 }); await load(); }
    catch (e) { toast.error(apiError(e)); } finally { setBusy(false); }
  }
  async function removeNode(kind: 'warehouses' | 'zones' | 'racks' | 'bins', id: string) {
    if (!confirm(`Remove this ${kind.slice(0, -1)}?`)) return;
    try { await api.delete(`/warehouses/${kind === 'warehouses' ? id : `${kind}/${id}`}`); toast.success('Removed'); await load(); }
    catch (e) { toast.error(apiError(e)); }
  }

  if (loading) return <div className="flex items-center justify-center h-64"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Warehouses</h1>
          <p className="text-sm text-muted-foreground">Multi-location inventory hierarchy: warehouse → zone → rack → bin</p>
        </div>
        {isAdmin && (
          <Dialog open={whOpen} onOpenChange={setWhOpen}>
            <DialogTrigger asChild><Button><Plus className="h-4 w-4 mr-2" /> Add Warehouse</Button></DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>New Warehouse</DialogTitle></DialogHeader>
              <div className="space-y-3">
                <div><Label>Code (e.g. MAIN, NORTH)</Label><Input value={newWh.code} onChange={(e) => setNewWh({ ...newWh, code: e.target.value })} /></div>
                <div><Label>Name</Label><Input value={newWh.name} onChange={(e) => setNewWh({ ...newWh, name: e.target.value })} /></div>
                <div><Label>Address</Label><Input value={newWh.address} onChange={(e) => setNewWh({ ...newWh, address: e.target.value })} /></div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setWhOpen(false)}>Cancel</Button>
                <Button onClick={createWarehouse} disabled={busy}>Create</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        )}
      </div>

      <div className="space-y-3">
        {list.length === 0 && (
          <Card><CardContent className="py-10 text-center text-sm text-muted-foreground">No warehouses yet. Create one to start tracking inventory by location.</CardContent></Card>
        )}
        {list.map((wh) => (
          <Card key={wh.id}>
            <CardHeader>
              <div className="flex items-center justify-between">
                <button onClick={() => toggle(wh.id)} className="flex items-center gap-2 text-left">
                  {expanded.has(wh.id) ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                  <WarehouseIcon className="h-5 w-5 text-primary" />
                  <CardTitle>{wh.code}</CardTitle>
                  <span className="text-sm text-slate-500">— {wh.name}</span>
                  {!wh.isActive && <Badge className="bg-slate-200 text-slate-700">Inactive</Badge>}
                </button>
                {isAdmin && (
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" onClick={() => setZoneOpen({ warehouseId: wh.id })}><Plus className="h-3 w-3 mr-1" /> Zone</Button>
                    <Button size="sm" variant="ghost" onClick={() => removeNode('warehouses', wh.id)}><Trash2 className="h-4 w-4 text-red-500" /></Button>
                  </div>
                )}
              </div>
              {wh.address && <p className="text-xs text-slate-500 mt-1 ml-12">{wh.address}</p>}
            </CardHeader>
            {expanded.has(wh.id) && (
              <CardContent className="space-y-2 pt-0">
                {wh.zones?.length === 0 && <p className="text-xs text-slate-500 ml-6">No zones yet.</p>}
                {wh.zones?.map((zone) => (
                  <div key={zone.id} className="ml-6 border-l-2 border-slate-200 pl-4 py-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 font-medium">
                        <Layers className="h-4 w-4 text-blue-500" />
                        <span>{zone.code}</span>
                        <span className="text-sm text-slate-500">— {zone.name}</span>
                      </div>
                      <div className="flex gap-1">
                        <Button size="sm" variant="ghost" onClick={() => setRackOpen({ zoneId: zone.id })}><Plus className="h-3 w-3 mr-1" /> Rack</Button>
                        <Button size="sm" variant="ghost" onClick={() => removeNode('zones', zone.id)}><Trash2 className="h-4 w-4 text-red-500" /></Button>
                      </div>
                    </div>
                    {zone.racks.map((rack) => (
                      <div key={rack.id} className="ml-6 mt-2 border-l border-slate-200 pl-4">
                        <div className="flex items-center justify-between text-sm">
                          <span className="font-mono">{rack.code}</span>
                          <div className="flex gap-1">
                            <Button size="sm" variant="ghost" onClick={() => setBinOpen({ rackId: rack.id })}><Plus className="h-3 w-3 mr-1" /> Bin</Button>
                            <Button size="sm" variant="ghost" onClick={() => removeNode('racks', rack.id)}><Trash2 className="h-3 w-3 text-red-500" /></Button>
                          </div>
                        </div>
                        <div className="ml-4 mt-1 flex flex-wrap gap-2">
                          {rack.bins.map((bin) => (
                            <span key={bin.id} className="inline-flex items-center gap-1 rounded-md border bg-slate-50 px-2 py-1 text-xs">
                              <Package className="h-3 w-3" /> {bin.code}{bin.capacity ? ` (cap ${bin.capacity})` : ''}
                              <button onClick={() => removeNode('bins', bin.id)} className="ml-1 text-red-500 hover:text-red-700"><Trash2 className="h-3 w-3" /></button>
                            </span>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                ))}
              </CardContent>
            )}
          </Card>
        ))}
      </div>

      <Dialog open={!!zoneOpen} onOpenChange={(o) => !o && setZoneOpen(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>New Zone</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div><Label>Code</Label><Input value={newZone.code} onChange={(e) => setNewZone({ ...newZone, code: e.target.value })} /></div>
            <div><Label>Name</Label><Input value={newZone.name} onChange={(e) => setNewZone({ ...newZone, name: e.target.value })} /></div>
          </div>
          <DialogFooter><Button variant="outline" onClick={() => setZoneOpen(null)}>Cancel</Button><Button onClick={createZone} disabled={busy}>Create</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!rackOpen} onOpenChange={(o) => !o && setRackOpen(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>New Rack</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div><Label>Code</Label><Input value={newRack.code} onChange={(e) => setNewRack({ ...newRack, code: e.target.value })} /></div>
            <div><Label>Name (optional)</Label><Input value={newRack.name} onChange={(e) => setNewRack({ ...newRack, name: e.target.value })} /></div>
          </div>
          <DialogFooter><Button variant="outline" onClick={() => setRackOpen(null)}>Cancel</Button><Button onClick={createRack} disabled={busy}>Create</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!binOpen} onOpenChange={(o) => !o && setBinOpen(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>New Bin</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div><Label>Code</Label><Input value={newBin.code} onChange={(e) => setNewBin({ ...newBin, code: e.target.value })} /></div>
            <div><Label>Name (optional)</Label><Input value={newBin.name} onChange={(e) => setNewBin({ ...newBin, name: e.target.value })} /></div>
            <div><Label>Capacity (optional)</Label><Input type="number" min={0} value={newBin.capacity} onChange={(e) => setNewBin({ ...newBin, capacity: Number(e.target.value) })} /></div>
          </div>
          <DialogFooter><Button variant="outline" onClick={() => setBinOpen(null)}>Cancel</Button><Button onClick={createBin} disabled={busy}>Create</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
