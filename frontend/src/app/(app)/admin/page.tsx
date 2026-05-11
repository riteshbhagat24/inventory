'use client';
import { useEffect, useState } from 'react';
import { Loader2, Plus, Trash2, UserPlus } from 'lucide-react';
import { AuthGuard } from '@/components/auth-guard';
import { api, apiError } from '@/lib/api';
import { Category, Role, Unit, User } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { toast } from '@/components/ui/toast';

const ROLES: Role[] = ['REQUEST_CREATOR', 'APPROVER', 'WAREHOUSE_MANAGER', 'ADMIN'];

export default function AdminPage() {
  return <AuthGuard roles={['ADMIN']}><AdminPanel /></AuthGuard>;
}

function AdminPanel() {
  const [users, setUsers] = useState<User[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  // dialogs
  const [userOpen, setUserOpen] = useState(false);
  const [unitOpen, setUnitOpen] = useState(false);
  const [catOpen, setCatOpen] = useState(false);

  const [newUser, setNewUser] = useState({ name: '', email: '', password: '', role: 'REQUEST_CREATOR' as Role });
  const [newUnit, setNewUnit] = useState({ name: '', code: '' });
  const [newCat, setNewCat] = useState({ name: '' });

  async function load() {
    setLoading(true);
    try {
      const [u, un, c] = await Promise.all([
        api.get<User[]>('/users'),
        api.get<Unit[]>('/units'),
        api.get<Category[]>('/categories'),
      ]);
      setUsers(u.data); setUnits(un.data); setCategories(c.data);
    } catch (e) { toast.error(apiError(e)); }
    finally { setLoading(false); }
  }
  useEffect(() => { load(); }, []);

  async function createUser() {
    setBusy(true);
    try {
      await api.post('/users', newUser);
      toast.success('User created');
      setUserOpen(false); setNewUser({ name: '', email: '', password: '', role: 'REQUEST_CREATOR' });
      await load();
    } catch (e) { toast.error(apiError(e)); } finally { setBusy(false); }
  }
  async function deactivateUser(id: string) {
    if (!confirm('Deactivate this user?')) return;
    try { await api.delete(`/users/${id}`); toast.success('User deactivated'); await load(); }
    catch (e) { toast.error(apiError(e)); }
  }
  async function createUnit() {
    setBusy(true);
    try {
      await api.post('/units', newUnit);
      toast.success('Unit created');
      setUnitOpen(false); setNewUnit({ name: '', code: '' });
      await load();
    } catch (e) { toast.error(apiError(e)); } finally { setBusy(false); }
  }
  async function deleteUnit(id: string) {
    if (!confirm('Deactivate this unit?')) return;
    try { await api.delete(`/units/${id}`); toast.success('Unit deactivated'); await load(); }
    catch (e) { toast.error(apiError(e)); }
  }
  async function createCategory() {
    setBusy(true);
    try {
      await api.post('/categories', newCat);
      toast.success('Category created');
      setCatOpen(false); setNewCat({ name: '' });
      await load();
    } catch (e) { toast.error(apiError(e)); } finally { setBusy(false); }
  }
  async function deleteCategory(id: string) {
    if (!confirm('Delete this category?')) return;
    try { await api.delete(`/categories/${id}`); toast.success('Category removed'); await load(); }
    catch (e) { toast.error(apiError(e)); }
  }

  if (loading) return <div className="flex items-center justify-center h-64"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Admin Panel</h1>
        <p className="text-sm text-muted-foreground">Manage users, units, and categories</p>
      </div>

      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <CardTitle>Users ({users.length})</CardTitle>
          <Dialog open={userOpen} onOpenChange={setUserOpen}>
            <DialogTrigger asChild><Button size="sm"><UserPlus className="h-4 w-4 mr-2" /> Add User</Button></DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>Create User</DialogTitle></DialogHeader>
              <div className="space-y-3">
                <div><Label>Name</Label><Input value={newUser.name} onChange={(e) => setNewUser({ ...newUser, name: e.target.value })} /></div>
                <div><Label>Email</Label><Input type="email" value={newUser.email} onChange={(e) => setNewUser({ ...newUser, email: e.target.value })} /></div>
                <div><Label>Password (min 8)</Label><Input type="password" value={newUser.password} onChange={(e) => setNewUser({ ...newUser, password: e.target.value })} /></div>
                <div>
                  <Label>Role</Label>
                  <select className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={newUser.role} onChange={(e) => setNewUser({ ...newUser, role: e.target.value as Role })}>
                    {ROLES.map((r) => <option key={r} value={r}>{r.replace('_', ' ')}</option>)}
                  </select>
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setUserOpen(false)}>Cancel</Button>
                <Button onClick={createUser} disabled={busy}>Create</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow><TableHead>Name</TableHead><TableHead>Email</TableHead><TableHead>Role</TableHead><TableHead>Status</TableHead><TableHead></TableHead></TableRow>
            </TableHeader>
            <TableBody>
              {users.map((u) => (
                <TableRow key={u.id}>
                  <TableCell className="font-medium">{u.name}</TableCell>
                  <TableCell>{u.email}</TableCell>
                  <TableCell><Badge className="bg-blue-100 text-blue-800">{u.role.replace('_', ' ')}</Badge></TableCell>
                  <TableCell>{u.isActive
                    ? <Badge className="bg-emerald-100 text-emerald-800">Active</Badge>
                    : <Badge className="bg-slate-100 text-slate-700">Inactive</Badge>}</TableCell>
                  <TableCell>
                    {u.isActive && <Button variant="ghost" size="sm" onClick={() => deactivateUser(u.id)}><Trash2 className="h-4 w-4 text-red-500" /></Button>}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <div className="grid lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>Units</CardTitle>
            <Dialog open={unitOpen} onOpenChange={setUnitOpen}>
              <DialogTrigger asChild><Button size="sm"><Plus className="h-4 w-4 mr-2" /> Add Unit</Button></DialogTrigger>
              <DialogContent>
                <DialogHeader><DialogTitle>Create Unit</DialogTitle></DialogHeader>
                <div className="space-y-3">
                  <div><Label>Name</Label><Input value={newUnit.name} onChange={(e) => setNewUnit({ ...newUnit, name: e.target.value })} /></div>
                  <div><Label>Code (e.g. AF1, NV1)</Label><Input value={newUnit.code} onChange={(e) => setNewUnit({ ...newUnit, code: e.target.value })} /></div>
                </div>
                <DialogFooter>
                  <Button variant="outline" onClick={() => setUnitOpen(false)}>Cancel</Button>
                  <Button onClick={createUnit} disabled={busy}>Create</Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader><TableRow><TableHead>Code</TableHead><TableHead>Name</TableHead><TableHead>Status</TableHead><TableHead></TableHead></TableRow></TableHeader>
              <TableBody>
                {units.map((u) => (
                  <TableRow key={u.id}>
                    <TableCell className="font-mono">{u.code}</TableCell>
                    <TableCell>{u.name}</TableCell>
                    <TableCell>{u.isActive
                      ? <Badge className="bg-emerald-100 text-emerald-800">Active</Badge>
                      : <Badge className="bg-slate-100 text-slate-700">Inactive</Badge>}</TableCell>
                    <TableCell>{u.isActive && <Button size="sm" variant="ghost" onClick={() => deleteUnit(u.id)}><Trash2 className="h-4 w-4 text-red-500" /></Button>}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>Categories</CardTitle>
            <Dialog open={catOpen} onOpenChange={setCatOpen}>
              <DialogTrigger asChild><Button size="sm"><Plus className="h-4 w-4 mr-2" /> Add</Button></DialogTrigger>
              <DialogContent>
                <DialogHeader><DialogTitle>New Category</DialogTitle></DialogHeader>
                <div><Label>Name</Label><Input value={newCat.name} onChange={(e) => setNewCat({ name: e.target.value })} /></div>
                <DialogFooter>
                  <Button variant="outline" onClick={() => setCatOpen(false)}>Cancel</Button>
                  <Button onClick={createCategory} disabled={busy}>Create</Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader><TableRow><TableHead>Name</TableHead><TableHead></TableHead></TableRow></TableHeader>
              <TableBody>
                {categories.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell>{c.name}</TableCell>
                    <TableCell><Button size="sm" variant="ghost" onClick={() => deleteCategory(c.id)}><Trash2 className="h-4 w-4 text-red-500" /></Button></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
