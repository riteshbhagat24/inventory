'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-store';
import { Role } from '@/lib/types';
import { Loader2 } from 'lucide-react';

export function AuthGuard({ children, roles }: { children: React.ReactNode; roles?: Role[] }) {
  const router = useRouter();
  const user = useAuth((s) => s.user);
  const hydrated = useAuth((s) => s.hydrated);
  const hydrate = useAuth((s) => s.hydrate);

  useEffect(() => { if (!hydrated) hydrate(); }, [hydrated, hydrate]);
  useEffect(() => {
    if (hydrated && !user) router.replace('/login');
  }, [hydrated, user, router]);

  if (!hydrated) {
    return (
      <div className="flex h-screen items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }
  if (!user) return null;
  if (roles && !roles.includes(user.role)) {
    return (
      <div className="flex h-screen items-center justify-center text-center">
        <div>
          <p className="text-lg font-semibold">Access denied</p>
          <p className="text-sm text-muted-foreground">Your role does not permit this page.</p>
        </div>
      </div>
    );
  }
  return <>{children}</>;
}
