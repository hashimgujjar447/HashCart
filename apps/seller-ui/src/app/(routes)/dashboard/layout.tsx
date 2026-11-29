import SidebarBarWrapper from '@/app/shared/components/sidebar/SidebarBarWrapper';
import SellerGuard from '@/app/shared/components/guards/SellerGuard';
import SellerNotificationBell from '@/app/shared/components/notifications/seller-notification-bell';
import Link from 'next/link';
import { Mail, ExternalLink } from 'lucide-react';
import React from 'react';

const Layout = ({ children }: { children: React.ReactNode }) => {
  return (
    <SellerGuard>
      <div className="flex min-h-screen bg-black text-white">
        <aside className="w-[260px] min-w-[260px] border-r border-[#1a1f2c] bg-black hidden md:block">
          <div className="sticky top-0 h-screen">
            <SidebarBarWrapper />
          </div>
        </aside>

        <div className="flex-1 min-w-0 flex flex-col">
          {/* Merchant Top Utility Bar with Live Notification Center */}
          <header className="sticky top-0 z-30 px-4 sm:px-6 py-3 bg-[#06090f]/90 backdrop-blur-md border-b border-[#1a1f2c] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span className="text-xs font-medium text-slate-400">
                Merchant Portal Live
              </span>
            </div>

            <div className="flex items-center gap-2.5">
              <Link
                href="/dashboard/inbox"
                className="p-2 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-white transition"
                title="Customer Inquiries"
              >
                <Mail size={18} />
              </Link>

              <SellerNotificationBell />

              <a
                href={process.env.NEXT_PUBLIC_STOREFRONT_URL || 'http://localhost:3000'}
                target="_blank"
                rel="noopener noreferrer"
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-medium text-slate-300 hover:text-white transition"
              >
                <span>Storefront</span>
                <ExternalLink size={12} />
              </a>
            </div>
          </header>

          <main className="flex-1 p-4 sm:p-6 text-white overflow-y-auto">
            {children}
          </main>
        </div>
      </div>
    </SellerGuard>
  );
};

export default Layout;
