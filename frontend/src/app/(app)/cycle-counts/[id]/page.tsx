'use client';
import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Loader2, ArrowLeft, Save } from 'lucide-react';
import { AuthGuard } from '@/components/auth-guard';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { api, apiError } from '@/lib/api';
import { toast } from '@/components/ui/toast';

export default function CycleCountDetail() {
  return <AuthGuard roles={['ADMIN', 'WAREHOUSE_MANAGER', 'APPROVER']}><Detail /></AuthGuard>;
}

function Detail() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [counts, setCounts] = useState<Record<string, string>>({});

  async function load() {
    setLoading(true);
    try { const { data } = await api.get(`/cycle-counts/${params.id}`); setData(data);
      const c: Record<string, string> = {};
      data.items.forEach((it: any) => { c[it.id] = String(it.countedQty ?? ''); });
      setCounts(c);
    } catch (e) { toast.error(apiError(e)); } finally { setLoading(false); }
  }
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [params.id]);

  async function submit() {
    setBusy(true);
    try {
      const items = data.items
        .filter((it: any) => counts[it.id] !== '')
        .map((it: any) => ({ itemId: it.id, countedQty: Number(counts[it.id]) }));
      await api.post(`/cycle-counts/${params.id}/submit`, { items });
      toast.success('Submitted — pending approval');
      await load();
    } catch (e) { toast.error(apiError(e)); } finally { setBusy(false); }
  }

  if (loading) return <div className="flex items-center justify-center h-64"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>;
  if (!data) return null;

  const isCountable = data.status === 'PLANNED' || data.status === 'IN_PROGRESS';

  return (
    <div className="space-y-6">
      <button onClick={() => router.back()} className="flex items-center gap-2 text-sm text-slate-600 hover:text-slate-900">
        <ArrowLeft className="h-4 w-4" /> Back
      </button>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle>{data.warehouse.code} cycle count</CardTitle>
            <Badge>{data.status}</Badge>
          </div>
          <p className="text-xs text-slate-500">{data.items.length} items</p>
        </CardHeader>
      </Card>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Product</TableHead>
                <TableHead>SKU</TableHead>
                <TableHead className="text-right">Expected</TableHead>
                <TableHead className="text-right">Counted</TableHead>
                <TableHead className="text-right">Variance</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.items.map((it: any) => {
                const counted = counts[it.id] === '' ? null : Number(counts[it.id]);
                const variance = counted !== null && !Number.isNaN(counted) ? counted - it.expectedQty : null;
                return (
                  <TableRow key={it.id}>
                    <TableCell className="font-medium">{it.product.name}</TableCell>
                    <TableCell className="font-mono text-xs">{it.product.sku}</TableCell>
                    <TableCell className="text-right">{it.expectedQty}</TableCell>
                    <TableCell className="text-right">
                      {isCountable
                        ? <Input type="number" min={0} className="w-24 ml-auto" value={counts[it.id]} onChange={(e) => setCounts({ ...counts, [it.id]: e.target.value })} />
                        : (it.countedQty ?? '—')}
                    </TableCell>
                    <TableCell className={`text-right font-mono ${variance !== null ? (variance > 0 ? 'text-emerald-700' : variance < 0 ? 'text-red-700' : '') : ''}`}>
                      {variance !== null ? (variance > 0 ? `+${variance}` : variance) : (it.variance ?? '—')}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {isCountable && (
        <div className="flex justify-end">
          <Button onClick={submit} disabled={busy}><Save className="h-4 w-4 mr-2" /> Submit Count</Button>
        </div>
      )}
    </div>
  );
}
