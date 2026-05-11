'use client';
import { useEffect, useState } from 'react';
import { Loader2, Plus, ListChecks } from 'lucide-react';
import Link from 'next/link';
import { AuthGuard } from '@/components/auth-guard';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { api, apiError } from '@/lib/api';
import { Warehouse } from '@/lib/types';
import { toast } from '@/components/ui/toast';
import { formatDate } from '@/lib/utils';

interface CycleCount {
  id: string; code: string; status: string; warehouseId: string;
  warehouse: Warehouse; createdBy?: { id: string; name: string };
  createdAt: string; completedAt?: string | null; items: any[];
}

const STATUS: Record<string, string> = {
  PLANNED: 'bg-slate-100 text-slate-700', IN_PROGRESS: 'bg-amber-100 text-amber-800',
  SUBMITTED: 'bg-blue-100 text-blue-800', APPROVED: 'bg-emerald-100 text-emerald-800',
  CANCELLED: 'bg-red-100 text-red-800',
};

export default function CycleCountsPage() {
  return <AuthGuard roles={['ADMIN', 'WAREHOUSE_MANAGER', 'APPROVER']}><CycleCountsView /></AuthGuard>;
}

function CycleCountsView() {
  const [list, setList] = useState<CycleCount[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [planning, setPlanning] = useState(false);
  const [planWh, setPlanWh] = useState('');

  async function load() {
    setLoading(true);
    try {
      const [c, w] = await Promise.all([
        api.get<CycleCount[]>('/cycle-counts'),
        api.get<Warehouse[]>('/warehouses'),
      ]);
      setList(c.data); setWarehouses(w.data);
    } catch (e) { toast.error(apiError(e)); } finally { setLoading(false); }
  }
  useEffect(() => { load(); }, []);

  async function plan() {
    if (!planWh) { toast.error('Pick a warehouse'); return; }
    setBusy(true);
    try {
      await api.post('/cycle-counts/plan', { warehouseId: planWh });
      toast.success('Cycle count planned');
      setPlanning(false); setPlanWh('');
      await load();
    } catch (e) { toast.error(apiError(e)); } finally { setBusy(false); }
  }

  async function approve(id: string) {
    setBusy(true);
    try { await api.post(`/cycle-counts/${id}/approve`); toast.success('Approved — ledger adjustments written'); await load(); }
    catch (e) { toast.error(apiError(e)); } finally { setBusy(false); }
  }

  if (loading) return <div className="flex items-center justify-center h-64"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Cycle Counts</h1>
          <p className="text-sm text-muted-foreground">Plan, count, reconcile · variance writes ADJUSTMENT to the ledger</p>
        </div>
        <Dialog open={planning} onOpenChange={setPlanning}>
          <DialogTrigger asChild><Button><Plus className="h-4 w-4 mr-2" /> Plan Count</Button></DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>Plan Cycle Count</DialogTitle></DialogHeader>
            <div><Label>Warehouse</Label>
              <select className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={planWh} onChange={(e) => setPlanWh(e.target.value)}>
                <option value="">Select warehouse</option>
                {warehouses.map((w) => <option key={w.id} value={w.id}>{w.code} — {w.name}</option>)}
              </select>
              <p className="text-xs text-slate-500 mt-2">Snapshots current expected qty for every product in the warehouse. Operators then enter the counted qty per row.</p>
            </div>
            <DialogFooter><Button variant="outline" onClick={() => setPlanning(false)}>Cancel</Button><Button onClick={plan} disabled={busy}>Plan</Button></DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      <div className="space-y-3">
        {list.length === 0 && <Card><CardContent className="py-10 text-center text-sm text-muted-foreground">No cycle counts yet.</CardContent></Card>}
        {list.map((c) => (
          <Card key={c.id}>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="text-base flex items-center gap-2">
                  <ListChecks className="h-4 w-4" /> {c.warehouse.code} <span className="text-sm font-mono text-slate-500">{c.code.slice(0, 8)}</span>
                </CardTitle>
                <div className="flex gap-2 items-center">
                  <Badge className={STATUS[c.status] ?? 'bg-slate-100'}>{c.status}</Badge>
                  {c.status === 'SUBMITTED' && <Button size="sm" onClick={() => approve(c.id)} disabled={busy}>Approve</Button>}
                  <Link href={`/cycle-counts/${c.id}`} className="text-primary text-sm font-medium hover:underline">Open</Link>
                </div>
              </div>
              <p className="text-xs text-slate-500">{c.items.length} items · created {formatDate(c.createdAt)}</p>
            </CardHeader>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader><CardTitle>How it works</CardTitle></CardHeader>
        <CardContent className="text-sm text-slate-600 space-y-1">
          <p>1. <b>Plan</b> snapshots current expected stock for the warehouse.</p>
          <p>2. <b>Submit</b> sends counted quantities (variance is computed automatically).</p>
          <p>3. <b>Approve</b> applies non-zero variances as ADJUSTMENT entries to the immutable Stock Ledger.</p>
        </CardContent>
      </Card>
    </div>
  );
}
