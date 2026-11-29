'use client';

import Link from 'next/link';
import React from 'react';

interface Props {
  icon: React.ReactNode;
  title: string;
  isActive?: boolean;
  href: string;
  badge?: number | string;
  onClick?: (e: React.MouseEvent) => void;
}

const SidebarItem = ({ icon, title, isActive, href, badge, onClick }: Props) => {
  return (
    <Link
      href={href}
      onClick={onClick}
      className={`group flex items-center gap-3 px-3.5 py-2.5 rounded-xl transition-all duration-150 select-none ${
        isActive
          ? 'bg-[#103264] text-white font-medium hover:bg-[#133a75]'
          : 'text-[#9aa2b1] hover:text-white hover:bg-[#1b2029]'
      }`}
    >
      <span
        className={`flex items-center justify-center shrink-0 transition-colors duration-150 ${
          isActive ? 'text-[#3b82f6]' : 'text-[#9aa2b1] group-hover:text-white'
        }`}
      >
        {icon}
      </span>
      <span className="text-[14px] leading-tight font-medium tracking-tight">
        {title}
      </span>
      {badge !== undefined && badge !== '' && badge !== 0 && (
        <span className="ml-auto px-1.5 py-0.5 min-w-[20px] text-center rounded-full text-[10px] font-bold bg-blue-600 text-white shrink-0">
          {badge}
        </span>
      )}
    </Link>
  );
};

export default SidebarItem;
