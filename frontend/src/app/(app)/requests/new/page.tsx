'use client';
import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useFieldArray, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Plus, Trash2, Loader2 } from 'lucide-react';
import { AuthGuard } from '@/components/auth-guard';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { api, apiError } from '@/lib/api';
import { Product, Unit } from '@/lib/types';
import { toast } from '@/components/ui/toast';

const schema = z.object({
  unitId: z.string().min(1, 'Select a unit'),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']),
  remarks: z.string().optional(),
  items: z.array(z.object({ productId: z.string().min(1, 'Select product'), quantity: z.coerce.number().int().min(1, 'Min 1') })).min(1),
});
type FormVals = z.infer<typeof schema>;

export default function NewRequestPage() {
  return (
    <AuthGuard roles={['REQUEST_CREATOR', 'ADMIN']}>
      <NewRequestForm />
    </AuthGuard>
  );
}

function NewRequestForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [units, setUnits] = useState<Unit[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const prefillRaw = params.get('prefill');
  let prefillItems: { productId: string; quantity: number }[] | null = null;
  if (prefillRaw) {
    try { prefillItems = JSON.parse(decodeURIComponent(prefillRaw)); } catch {}
  }

  const { register, control, handleSubmit, reset, formState: { errors } } = useForm<FormVals>({
    resolver: zodResolver(schema),
    defaultValues: { priority: prefillItems ? 'HIGH' : 'MEDIUM', items: prefillItems ?? [{ productId: '', quantity: 1 }] },
  });
  const { fields, append, remove } = useFieldArray({ control, name: 'items' });

  useEffect(() => {
    Promise.all([api.get<Unit[]>('/units'), api.get<Product[]>('/products')])
      .then(([u, p]) => { setUnits(u.data.filter(x => x.isActive)); setProducts(p.data); })
      .catch((e) => toast.error(apiError(e)));
  }, []);

  async function onSubmit(values: FormVals) {
    setSubmitting(true);
    try {
      await api.post('/requests', values);
      toast.success('Request submitted for approval');
      router.push('/requests');
    } catch (e) {
      toast.error(apiError(e));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold">Create Inventory Request</h1>
        <p className="text-sm text-muted-foreground">Add the products and quantities you need</p>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
        <Card>
          <CardHeader><CardTitle>Request Details</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Unit *</Label>
                <select className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm" {...register('unitId')}>
                  <option value="">Select unit</option>
                  {units.map((u) => <option key={u.id} value={u.id}>{u.code} — {u.name}</option>)}
                </select>
                {errors.unitId && <p className="text-xs text-red-600">{errors.unitId.message}</p>}
              </div>
              <div className="space-y-2">
                <Label>Priority</Label>
                <select className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm" {...register('priority')}>
                  <option value="LOW">Low</option>
                  <option value="MEDIUM">Medium</option>
                  <option value="HIGH">High</option>
                  <option value="URGENT">Urgent</option>
                </select>
              </div>
            </div>
            <div className="space-y-2">
              <Label>Remarks</Label>
              <Textarea placeholder="Optional context for the approver" {...register('remarks')} />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Products</CardTitle>
              <Button type="button" size="sm" variant="outline" onClick={() => append({ productId: '', quantity: 1 })}>
                <Plus className="h-4 w-4 mr-1" /> Add Item
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {fields.map((f, idx) => (
              <div key={f.id} className="grid grid-cols-12 gap-2 items-start">
                <div className="col-span-7">
                  <select className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm" {...register(`items.${idx}.productId` as const)}>
                    <option value="">Select product</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.sku}) — stock: {p.inventory?.quantity ?? 0} {p.unitType}
                      </option>
                    ))}
                  </select>
                  {errors.items?.[idx]?.productId && <p className="text-xs text-red-600 mt-1">{errors.items[idx]?.productId?.message}</p>}
                </div>
                <div className="col-span-3">
                  <Input type="number" min={1} placeholder="Qty" {...register(`items.${idx}.quantity` as const)} />
                  {errors.items?.[idx]?.quantity && <p className="text-xs text-red-600 mt-1">{errors.items[idx]?.quantity?.message}</p>}
                </div>
                <div className="col-span-2 flex">
                  <Button type="button" variant="ghost" size="icon" disabled={fields.length === 1} onClick={() => remove(idx)}>
                    <Trash2 className="h-4 w-4 text-red-500" />
                  </Button>
                </div>
              </div>
            ))}
            {errors.items?.message && <p className="text-xs text-red-600">{errors.items.message}</p>}
          </CardContent>
        </Card>

        <div className="flex gap-3 justify-end">
          <Button type="button" variant="outline" onClick={() => router.back()}>Cancel</Button>
          <Button type="submit" disabled={submitting}>
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Submit Request'}
          </Button>
        </div>
      </form>
    </div>
  );
}
