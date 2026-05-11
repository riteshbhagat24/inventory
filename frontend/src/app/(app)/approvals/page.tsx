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
import { PRIORITY_COLORS, formatDate } from '@/lib/utils';

export default function ApprovalsPage() {
  return <AuthGuard roles={['APPROVER', 'ADMIN']}><ApprovalsPanel /></AuthGuard>;
}

function ApprovalsPanel() {
  const [reqs, setReqs] = useState<InventoryRequest[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get<InventoryRequest[]>('/requests?status=PENDING')
      .then((r) => setReqs(r.data))
      .catch((e) => toast.error(apiError(e)))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="flex items-center justify-center h-64"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Approval Panel</h1>
        <p className="text-sm text-muted-foreground">{reqs.length} pending request(s)</p>
      </div>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Unit</TableHead>
                <TableHead>Created By</TableHead>
                <TableHead>Items</TableHead>
                <TableHead>Priority</TableHead>
                <TableHead>Submitted</TableHead>
                <TableHead></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {reqs.length === 0 ? (
                <TableRow><TableCell colSpan={6} className="text-center py-8 text-muted-foreground">All caught up — no pending requests.</TableCell></TableRow>
              ) : reqs.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="font-medium">{r.unit.code}</TableCell>
                  <TableCell>{r.createdBy.name}</TableCell>
                  <TableCell>{r.items.length}</TableCell>
                  <TableCell><Badge className={PRIORITY_COLORS[r.priority]}>{r.priority}</Badge></TableCell>
                  <TableCell className="text-xs">{formatDate(r.createdAt)}</TableCell>
                  <TableCell><Link href={`/requests/${r.id}`} className="text-primary text-sm font-medium hover:underline">Review</Link></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
