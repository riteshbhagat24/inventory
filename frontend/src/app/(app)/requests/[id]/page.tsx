'use client';
import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Loader2, ArrowLeft, Check, X } from 'lucide-react';
import { api, apiError } from '@/lib/api';
import { InventoryRequest } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/lib/auth-store';
import { toast } from '@/components/ui/toast';
import { STATUS_COLORS, PRIORITY_COLORS, formatDate } from '@/lib/utils';

type ItemDecision = 'PENDING' | 'APPROVED' | 'REJECTED';

export default function RequestDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const user = useAuth((s) => s.user);
  const [req, setReq] = useState<InventoryRequest | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  // per-item approval state
  const [decisions, setDecisions] = useState<Record<string, ItemDecision>>({});
  const [approveQty, setApproveQty] = useState<Record<string, number>>({});
  const [approveRemarks, setApproveRemarks] = useState('');
  const [rejectRemarks, setRejectRemarks] = useState('');

  // dispatch inputs
  const [dispatchQty, setDispatchQty] = useState<Record<string, number>>({});

  async function load() {
    setLoading(true);
    try {
      const { data } = await api.get<InventoryRequest>(`/requests/${params.id}`);
      setReq(data);
      const aq: Record<string, number> = {};
      const dq: Record<string, number> = {};
      const dec: Record<string, ItemDecision> = {};
      data.items.forEach((it) => {
        aq[it.id] = it.quantityRequested;
        dq[it.id] = Math.max(0, it.quantityApproved - it.quantityDispatched);
        dec[it.id] = 'PENDING';
      });
      setApproveQty(aq); setDispatchQty(dq); setDecisions(dec);
    } catch (e) { toast.error(apiError(e)); }
    finally { setLoading(false); }
  }
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [params.id]);

  if (loading) return <div className="flex items-center justify-center h-64"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>;
  if (!req || !user) return null;

  const canApprove = (user.role === 'APPROVER' || user.role === 'ADMIN') && req.status === 'PENDING';
  const canDispatch = (user.role === 'WAREHOUSE_MANAGER' || user.role === 'ADMIN') && (req.status === 'APPROVED' || req.status === 'PARTIALLY_FULFILLED');

  function setDecision(itemId: string, d: ItemDecision) {
    setDecisions({ ...decisions, [itemId]: d });
    if (d === 'REJECTED') setApproveQty({ ...approveQty, [itemId]: 0 });
    else if (d === 'APPROVED') {
      const it = req!.items.find((x) => x.id === itemId);
      if (it && (approveQty[itemId] === 0 || approveQty[itemId] === undefined)) {
        setApproveQty({ ...approveQty, [itemId]: it.quantityRequested });
      }
    }
  }

  function approveAll() {
    const aq: Record<string, number> = {}; const dec: Record<string, ItemDecision> = {};
    req!.items.forEach((it) => { aq[it.id] = it.quantityRequested; dec[it.id] = 'APPROVED'; });
    setApproveQty(aq); setDecisions(dec);
    toast.info('All items marked APPROVED — click Submit to confirm');
  }

  async function submitApproval() {
    if (!req) return;
    const undecided = req.items.filter((it) => decisions[it.id] === 'PENDING');
    if (undecided.length) {
      toast.error(`Decide on all items first (${undecided.length} undecided)`);
      return;
    }
    const allRejected = req.items.every((it) => decisions[it.id] === 'REJECTED');
    if (allRejected) {
      if (!rejectRemarks.trim()) { toast.error('Provide a reason — all items are being rejected'); return; }
      setBusy(true);
      try {
        await api.post(`/requests/${req.id}/reject`, { remarks: rejectRemarks });
        toast.success('Request rejected');
        await load();
      } catch (e) { toast.error(apiError(e)); }
      finally { setBusy(false); }
      return;
    }

    setBusy(true);
    try {
      await api.post(`/requests/${req.id}/approve`, {
        remarks: approveRemarks,
        items: req.items.map((it) => ({ itemId: it.id, quantityApproved: Number(approveQty[it.id] ?? 0) })),
      });
      toast.success('Request approved');
      await load();
    } catch (e) { toast.error(apiError(e)); }
    finally { setBusy(false); }
  }

  async function handleDispatch() {
    if (!req) return;
    const items = req.items
      .map((it) => ({ itemId: it.id, quantity: Number(dispatchQty[it.id] ?? 0) }))
      .filter((i) => i.quantity > 0);
    if (!items.length) { toast.error('Enter at least one quantity to dispatch'); return; }
    setBusy(true);
    try {
      await api.post(`/requests/${req.id}/dispatch`, { items });
      toast.success('Dispatched successfully');
      await load();
    } catch (e) { toast.error(apiError(e)); }
    finally { setBusy(false); }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <button onClick={() => router.back()} className="flex items-center gap-2 text-sm text-slate-600 hover:text-slate-900">
          <ArrowLeft className="h-4 w-4" /> Back
        </button>
        <Badge className={STATUS_COLORS[req.status]}>{req.status.replace('_', ' ')}</Badge>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Request {req.id.slice(0, 8)}</CardTitle>
        </CardHeader>
        <CardContent className="grid sm:grid-cols-3 gap-4 text-sm">
          <Field label="Unit" value={`${req.unit.code} — ${req.unit.name}`} />
          <Field label="Created By" value={`${req.createdBy.name} (${req.createdBy.email})`} />
          <Field label="Created At" value={formatDate(req.createdAt)} />
          <Field label="Priority" value={<Badge className={PRIORITY_COLORS[req.priority]}>{req.priority}</Badge>} />
          <Field label="Total Items" value={String(req.items.length)} />
          <Field label="Last Updated" value={formatDate(req.updatedAt)} />
          {req.remarks && <div className="sm:col-span-3"><Field label="Remarks" value={req.remarks} /></div>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle>Items</CardTitle>
            {canApprove && (
              <Button size="sm" variant="outline" onClick={approveAll}>
                <Check className="h-4 w-4 mr-1" /> Approve All
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Product</TableHead>
                <TableHead>SKU</TableHead>
                <TableHead>Stock</TableHead>
                <TableHead>Requested</TableHead>
                <TableHead>Approved</TableHead>
                <TableHead>Dispatched</TableHead>
                {canApprove && <TableHead>Decision</TableHead>}
                {canApprove && <TableHead>Approve Qty</TableHead>}
                {canDispatch && <TableHead>Dispatch Qty</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {req.items.map((it) => {
                const stock = it.product.inventory?.quantity ?? 0;
                const remaining = it.quantityApproved - it.quantityDispatched;
                const dec = decisions[it.id];
                return (
                  <TableRow key={it.id}>
                    <TableCell className="font-medium">{it.product.name}</TableCell>
                    <TableCell className="font-mono text-xs">{it.product.sku}</TableCell>
                    <TableCell className={stock < it.quantityRequested ? 'text-red-600 font-semibold' : ''}>{stock} {it.product.unitType}</TableCell>
                    <TableCell>{it.quantityRequested}</TableCell>
                    <TableCell>{it.quantityApproved}</TableCell>
                    <TableCell>{it.quantityDispatched}</TableCell>
                    {canApprove && (
                      <TableCell>
                        <div className="inline-flex gap-1">
                          <Button size="sm" variant={dec === 'APPROVED' ? 'default' : 'outline'} className={dec === 'APPROVED' ? 'bg-emerald-600 hover:bg-emerald-700' : ''} onClick={() => setDecision(it.id, 'APPROVED')}>
                            <Check className="h-3 w-3" />
                          </Button>
                          <Button size="sm" variant={dec === 'REJECTED' ? 'destructive' : 'outline'} onClick={() => setDecision(it.id, 'REJECTED')}>
                            <X className="h-3 w-3" />
                          </Button>
                        </div>
                      </TableCell>
                    )}
                    {canApprove && (
                      <TableCell>
                        <Input type="number" className="w-24" min={0} max={it.quantityRequested}
                          disabled={dec === 'REJECTED'}
                          value={approveQty[it.id] ?? it.quantityRequested}
                          onChange={(e) => setApproveQty({ ...approveQty, [it.id]: Number(e.target.value) })} />
                      </TableCell>
                    )}
                    {canDispatch && (
                      <TableCell>
                        <Input type="number" className="w-24" min={0} max={Math.min(remaining, stock)}
                          value={dispatchQty[it.id] ?? 0}
                          onChange={(e) => setDispatchQty({ ...dispatchQty, [it.id]: Number(e.target.value) })} />
                      </TableCell>
                    )}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {canApprove && (
        <Card>
          <CardHeader><CardTitle>Approval Decision</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="text-xs text-muted-foreground">
              Use the per-item Approve / Reject buttons above (or click "Approve All"). Approved qty=0 effectively rejects that item; if every item is rejected you'll need to provide a reason.
            </div>
            <div>
              <label className="text-sm font-medium">Approval remarks (optional)</label>
              <Textarea value={approveRemarks} onChange={(e) => setApproveRemarks(e.target.value)} placeholder="Notes for the warehouse" />
            </div>
            <div>
              <label className="text-sm font-medium">Rejection remarks (required if all items rejected)</label>
              <Textarea value={rejectRemarks} onChange={(e) => setRejectRemarks(e.target.value)} placeholder="Reason if rejecting whole request" />
            </div>
            <Button onClick={submitApproval} disabled={busy}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Submit Decision'}
            </Button>
          </CardContent>
        </Card>
      )}

      {canDispatch && (
        <Card>
          <CardHeader><CardTitle>Dispatch</CardTitle></CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground mb-3">Enter quantities to dispatch. Partial dispatch is allowed; inventory updates atomically and movement is logged.</p>
            <Button onClick={handleDispatch} disabled={busy}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Confirm Dispatch'}
            </Button>
          </CardContent>
        </Card>
      )}

      {req.approvals.length > 0 && (
        <Card>
          <CardHeader><CardTitle>Approval History</CardTitle></CardHeader>
          <CardContent>
            <ul className="space-y-3">
              {req.approvals.map((a) => (
                <li key={a.id} className="flex items-start gap-3 text-sm">
                  <Badge className={a.action === 'APPROVED' ? STATUS_COLORS.APPROVED : STATUS_COLORS.REJECTED}>{a.action}</Badge>
                  <div className="flex-1">
                    <div><b>{a.approvedBy.name}</b> · {formatDate(a.timestamp)}</div>
                    {a.remarks && <div className="text-slate-600">{a.remarks}</div>}
                  </div>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {req.dispatches.length > 0 && (
        <Card>
          <CardHeader><CardTitle>Dispatch History</CardTitle></CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Product</TableHead>
                  <TableHead>Quantity</TableHead>
                  <TableHead>Dispatched By</TableHead>
                  <TableHead>Time</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {req.dispatches.map((d) => (
                  <TableRow key={d.id}>
                    <TableCell>{d.product.name}</TableCell>
                    <TableCell>{d.quantityDispatched} {d.product.unitType}</TableCell>
                    <TableCell>{d.dispatchedBy.name}</TableCell>
                    <TableCell className="text-xs">{formatDate(d.timestamp)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <div className="text-xs text-muted-foreground uppercase tracking-wider">{label}</div>
      <div className="mt-1 text-slate-900">{value}</div>
    </div>
  );
}
