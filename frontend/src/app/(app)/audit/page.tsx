'use client';
import { useEffect, useState } from 'react';
import { Loader2, ShieldCheck } from 'lucide-react';
import { AuthGuard } from '@/components/auth-guard';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { api, apiError } from '@/lib/api';
import { toast } from '@/components/ui/toast';
import { formatDate } from '@/lib/utils';

interface AuditEntry {
  id: string;
  entityType: string;
  entityId?: string | null;
  action: string;
  beforeJson?: any;
  afterJson?: any;
  performedBy?: { id: string; name: string; email: string } | null;
  ipAddress?: string | null;
  timestamp: string;
}

export default function AuditPage() {
  return <AuthGuard roles={['ADMIN']}><AuditView /></AuthGuard>;
}

function AuditView() {
  const [items, setItems] = useState<AuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [entityType, setEntityType] = useState('');

  async function load() {
    setLoading(true);
    try {
      const params: Record<string, string> = { limit: '300' };
      if (entityType) params.entityType = entityType;
      const { data } = await api.get<AuditEntry[]>('/audit', { params });
      setItems(data);
    } catch (e) { toast.error(apiError(e)); } finally { setLoading(false); }
  }
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [entityType]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold flex items-center gap-2"><ShieldCheck className="h-5 w-5" /> Audit Log</h1>
        <p className="text-sm text-muted-foreground">Every mutating action with actor, IP, and before/after state</p>
      </div>

      <Card>
        <CardContent className="p-4 grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <Label>Filter by entity</Label>
            <Input placeholder="e.g. Request, Product, Warehouse" value={entityType} onChange={(e) => setEntityType(e.target.value)} />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          {loading ? <div className="flex items-center justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div> : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Time</TableHead>
                  <TableHead>Entity</TableHead>
                  <TableHead>Action</TableHead>
                  <TableHead>Actor</TableHead>
                  <TableHead>IP</TableHead>
                  <TableHead>Entity ID</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.length === 0
                  ? <TableRow><TableCell colSpan={6} className="text-center py-8 text-muted-foreground">No audit entries.</TableCell></TableRow>
                  : items.map((it) => (
                    <TableRow key={it.id}>
                      <TableCell className="text-xs">{formatDate(it.timestamp)}</TableCell>
                      <TableCell><Badge className="bg-slate-100 text-slate-700">{it.entityType}</Badge></TableCell>
                      <TableCell><Badge className="bg-blue-100 text-blue-800">{it.action}</Badge></TableCell>
                      <TableCell className="text-xs">{it.performedBy ? `${it.performedBy.name} · ${it.performedBy.email}` : '—'}</TableCell>
                      <TableCell className="font-mono text-xs">{it.ipAddress ?? '—'}</TableCell>
                      <TableCell className="font-mono text-xs">{it.entityId?.slice(0, 8) ?? '—'}</TableCell>
                    </TableRow>
                  ))
                }
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
