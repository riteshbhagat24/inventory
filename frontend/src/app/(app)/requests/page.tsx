'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Loader2, Search } from 'lucide-react';
import { api, apiError } from '@/lib/api';
import { InventoryRequest } from '@/lib/types';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { toast } from '@/components/ui/toast';
import { STATUS_COLORS, PRIORITY_COLORS, formatDate } from '@/lib/utils';

const STATUSES = ['ALL', 'PENDING', 'APPROVED', 'REJECTED', 'PARTIALLY_FULFILLED', 'COMPLETED'];

export default function RequestsListPage() {
  const [requests, setRequests] = useState<InventoryRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<string>('ALL');
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 10;

  useEffect(() => {
    api.get<InventoryRequest[]>('/requests')
      .then((r) => setRequests(r.data))
      .catch((e) => toast.error(apiError(e)))
      .finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => {
    return requests.filter((r) => {
      if (status !== 'ALL' && r.status !== status) return false;
      if (search) {
        const q = search.toLowerCase();
        if (!r.unit.code.toLowerCase().includes(q)
            && !r.createdBy.name.toLowerCase().includes(q)
            && !r.id.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [requests, search, status]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paged = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  if (loading) return <div className="flex items-center justify-center h-64"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Requests</h1>
          <p className="text-sm text-muted-foreground">{filtered.length} total</p>
        </div>
        <Link href="/requests/new" className="inline-flex h-10 items-center px-4 rounded-md bg-primary text-primary-foreground text-sm font-medium">
          New Request
        </Link>
      </div>

      <Card>
        <CardContent className="p-4 flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <Input className="pl-9" placeholder="Search by unit, user or id…" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
          </div>
          <select className="h-10 rounded-md border border-input bg-background px-3 text-sm" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
            {STATUSES.map((s) => <option key={s} value={s}>{s.replace('_', ' ')}</option>)}
          </select>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Unit</TableHead>
                <TableHead>Created By</TableHead>
                <TableHead>Items</TableHead>
                <TableHead>Priority</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Date</TableHead>
                <TableHead></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paged.length === 0 ? (
                <TableRow><TableCell colSpan={7} className="text-center text-muted-foreground py-8">No requests found.</TableCell></TableRow>
              ) : paged.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="font-medium">{r.unit.code}</TableCell>
                  <TableCell>{r.createdBy.name}</TableCell>
                  <TableCell>{r.items.length}</TableCell>
                  <TableCell><Badge className={PRIORITY_COLORS[r.priority]}>{r.priority}</Badge></TableCell>
                  <TableCell><Badge className={STATUS_COLORS[r.status]}>{r.status.replace('_', ' ')}</Badge></TableCell>
                  <TableCell className="text-xs text-slate-600">{formatDate(r.createdAt)}</TableCell>
                  <TableCell>
                    <Link href={`/requests/${r.id}`} className="text-primary text-sm font-medium hover:underline">View</Link>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {totalPages > 1 && (
        <div className="flex items-center justify-between text-sm">
          <span>Page {page} of {totalPages}</span>
          <div className="flex gap-2">
            <button className="px-3 py-1.5 rounded border disabled:opacity-50" disabled={page === 1} onClick={() => setPage(p => p - 1)}>Prev</button>
            <button className="px-3 py-1.5 rounded border disabled:opacity-50" disabled={page === totalPages} onClick={() => setPage(p => p + 1)}>Next</button>
          </div>
        </div>
      )}
    </div>
  );
}
