'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import Sidebar from '@/components/layout/Sidebar';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();
  // Prevents a flash of the dashboard before the auth redirect fires
  const [redirecting, setRedirecting] = useState(false);

  useEffect(() => {
    if (loading) return; // Wait for localStorage to be read

    if (!user || user.role !== 'admin') {
      setRedirecting(true);
      router.replace('/login');
    }
  }, [loading, user, router]);

  // Show spinner while auth state is loading from localStorage
  if (loading || redirecting) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: '#0f1929' }}>
        <div className="text-center">
          <div style={{ width: 28, height: 28, border: '2px solid rgba(70,105,250,0.3)', borderTopColor: '#4669fa', borderRadius: '50%', animation: 'spin .7s linear infinite', margin: '0 auto' }} />
          <p className="text-slate-500 text-xs mt-3">Loading WSHM…</p>
        </div>
      </div>
    );
  }

  if (!user) return null;

  return (
    <div className="flex min-h-screen">
      <Sidebar />
      <div className="flex-1 ml-60 flex flex-col min-h-screen bg-[#f0f4f8]">{children}</div>
    </div>
  );
}
