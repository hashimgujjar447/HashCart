export const navItems: NavItemsType[] = [
  { title: 'Home', href: '/' },
  { title: 'Products', href: '/products' },
  { title: 'Shops', href: '/shops' },
  { title: 'Offers', href: '/offers' },
  {
    title: 'Become a Seller',
    href: process.env.NEXT_PUBLIC_SELLER_URL || 'http://localhost:3001',
    external: true,
  },
];
