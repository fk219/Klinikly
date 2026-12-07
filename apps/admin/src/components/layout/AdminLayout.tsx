import { useState, type FC } from 'react';
import { Outlet, Navigate } from 'react-router-dom';
import { useAuth } from '../../contexts/useAuth';
import { Sidebar } from './Sidebar';
import { Header } from './Header';

export const AdminLayout: FC = () => {
  const { user, loading } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas">
        <div className="flex items-center gap-3">
          <span className="h-2 w-2 animate-pulse rounded-full bg-pine" aria-hidden="true" />
          <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted">Opening portal</span>
        </div>
      </div>
    );
  }

  if (!user) return <Navigate to="/login" replace />;

  return (
    <div className="admin-shell flex h-screen overflow-hidden lg:gap-3 lg:p-3">
      <Sidebar isOpen={sidebarOpen} setIsOpen={setSidebarOpen} />
      <div className="admin-workspace flex min-w-0 flex-1 flex-col overflow-hidden">
        <Header onMenu={() => setSidebarOpen(true)} sidebarOpen={sidebarOpen} />
        <main className="main-content flex-1 overflow-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
