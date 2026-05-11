import type { Metadata } from 'next';
import './globals.css';
import { ToastViewport } from '@/components/ui/toast';

export const metadata: Metadata = {
  title: 'Inventory Management System',
  description: 'Inventory requirement, approval, and dispatch management',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 antialiased">
        {children}
        <ToastViewport />
      </body>
    </html>
  );
}
