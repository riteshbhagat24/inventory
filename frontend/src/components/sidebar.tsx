'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Boxes, LayoutDashboard, FilePlus, ClipboardList, CheckSquare, Truck, Package,
  Users, LogOut, BarChart3, Warehouse, ScrollText, ArrowLeftRight, ListChecks, Fuel, ShieldCheck,
} from 'lucide-react';
import { useAuth } from '@/lib/auth-store';
import { Role } from '@/lib/types';
import { cn } from '@/lib/utils';
import { NotificationBell } from '@/components/notification-bell';

interface NavItem { href: string; label: string; icon: React.ComponentType<{ className?: string }>; roles: Role[]; section?: string; }

const NAV: NavItem[] = [
  { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, roles: ['REQUEST_CREATOR', 'APPROVER', 'WAREHOUSE_MANAGER', 'ADMIN'] },

  { href: '/requests/new', label: 'Create Request', icon: FilePlus, roles: ['REQUEST_CREATOR', 'ADMIN'], section: 'Workflow' },
  { href: '/requests', label: 'My Requests', icon: ClipboardList, roles: ['REQUEST_CREATOR', 'APPROVER', 'WAREHOUSE_MANAGER', 'ADMIN'], section: 'Workflow' },
  { href: '/approvals', label: 'Approval Panel', icon: CheckSquare, roles: ['APPROVER', 'ADMIN'], section: 'Workflow' },
  { href: '/dispatch', label: 'Dispatch Panel', icon: Truck, roles: ['WAREHOUSE_MANAGER', 'ADMIN'], section: 'Workflow' },

  { href: '/inventory', label: 'Inventory', icon: Package, roles: ['WAREHOUSE_MANAGER', 'ADMIN', 'APPROVER'], section: 'Warehouse' },
  { href: '/warehouses', label: 'Warehouses', icon: Warehouse, roles: ['ADMIN', 'WAREHOUSE_MANAGER'], section: 'Warehouse' },
  { href: '/stock-ledger', label: 'Stock Ledger', icon: ScrollText, roles: ['ADMIN', 'WAREHOUSE_MANAGER', 'APPROVER'], section: 'Warehouse' },
  { href: '/transfers', label: 'Transfers', icon: ArrowLeftRight, roles: ['ADMIN', 'WAREHOUSE_MANAGER'], section: 'Warehouse' },
  { href: '/cycle-counts', label: 'Cycle Counts', icon: ListChecks, roles: ['ADMIN', 'WAREHOUSE_MANAGER', 'APPROVER'], section: 'Warehouse' },
  { href: '/fuel', label: 'Fuel', icon: Fuel, roles: ['ADMIN', 'WAREHOUSE_MANAGER'], section: 'Warehouse' },

  { href: '/reports', label: 'Reports', icon: BarChart3, roles: ['WAREHOUSE_MANAGER', 'ADMIN', 'APPROVER'], section: 'Insights' },
  { href: '/audit', label: 'Audit Log', icon: ShieldCheck, roles: ['ADMIN'], section: 'Insights' },
  { href: '/admin', label: 'Admin Panel', icon: Users, roles: ['ADMIN'], section: 'Insights' },
];

export function Sidebar() {
  const pathname = usePathname();
  const user = useAuth((s) => s.user);
  const clear = useAuth((s) => s.clear);

  if (!user) return null;
  const items = NAV.filter((i) => i.roles.includes(user.role));
  const sections: Record<string, NavItem[]> = {};
  for (const it of items) {
    const k = it.section ?? '';
    sections[k] = sections[k] ?? [];
    sections[k].push(it);
  }

  return (
    <aside className="hidden md:flex md:flex-col w-64 border-r bg-white min-h-screen">
      <div className="px-4 py-4 border-b flex items-center justify-between">
        <Link href="/dashboard" className="flex items-center gap-2 font-semibold">
          <div className="h-8 w-8 rounded-lg bg-primary/10 flex items-center justify-center">
            <Boxes className="h-5 w-5 text-primary" />
          </div>
          <span className="text-slate-900">Inventory WMS</span>
        </Link>
        <NotificationBell />
      </div>
      <nav className="flex-1 px-3 py-3 space-y-3 overflow-y-auto">
        {Object.entries(sections).map(([section, list]) => (
          <div key={section}>
            {section && <div className="px-3 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">{section}</div>}
            <div className="space-y-0.5">
              {list.map((item) => {
                const Icon = item.icon;
                const active = pathname === item.href || (item.href !== '/dashboard' && pathname.startsWith(item.href));
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      'flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium transition-colors',
                      active ? 'bg-primary/10 text-primary' : 'text-slate-700 hover:bg-slate-100',
                    )}
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>
      <div className="p-3 border-t">
        <div className="px-3 py-2 mb-2">
          <div className="text-sm font-medium text-slate-900 truncate">{user.name}</div>
          <div className="text-xs text-slate-500 truncate">{user.role.replace('_', ' ')}</div>
        </div>
        <button
          onClick={() => { clear(); window.location.href = '/login'; }}
          className="flex w-full items-center gap-3 px-3 py-2 rounded-md text-sm font-medium text-red-600 hover:bg-red-50"
        >
          <LogOut className="h-4 w-4" /> Sign out
        </button>
      </div>
    </aside>
  );
}
