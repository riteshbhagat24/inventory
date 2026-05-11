'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Loader2 } from 'lucide-react';
import { AuthGuard } from '@/components/auth-guard';
import { api, apiError } from '@/lib/api';
import { InventoryRequest } from '@/lib/types';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { toast } from '@/components/ui/toast';
import { STATUS_COLORS, PRIORITY_COLORS, formatDate } from '@/lib/utils';

export default function DispatchListPage() {
  return <AuthGuard roles={['WAREHOUSE_MANAGER', 'ADMIN']}><DispatchPanel /></AuthGuard>;
}

function DispatchPanel() {
  const [reqs, setReqs] = useState<InventoryRequest[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      api.get<InventoryRequest[]>('/requests?status=APPROVED'),
      api.get<InventoryRequest[]>('/requests?status=PARTIALLY_FULFILLED'),
    ])
      .then(([a, b]) => setReqs([...a.data, ...b.data]))
      .catch((e) => toast.error(apiError(e)))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="flex items-center justify-center h-64"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Warehouse Dispatch</h1>
        <p className="text-sm text-muted-foreground">{reqs.length} request(s) ready to dispatch</p>
      </div>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Unit</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Items</TableHead>
                <TableHead>Priority</TableHead>
                <TableHead>Approved</TableHead>
                <TableHead></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {reqs.length === 0 ? (
                <TableRow><TableCell colSpan={6} className="text-center py-8 text-muted-foreground">Nothing waiting for dispatch.</TableCell></TableRow>
              ) : reqs.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="font-medium">{r.unit.code}</TableCell>
                  <TableCell><Badge className={STATUS_COLORS[r.status]}>{r.status.replace('_', ' ')}</Badge></TableCell>
                  <TableCell>{r.items.length}</TableCell>
                  <TableCell><Badge className={PRIORITY_COLORS[r.priority]}>{r.priority}</Badge></TableCell>
                  <TableCell className="text-xs">{formatDate(r.updatedAt)}</TableCell>
                  <TableCell><Link href={`/requests/${r.id}`} className="text-primary text-sm font-medium hover:underline">Dispatch</Link></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
