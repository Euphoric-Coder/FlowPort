'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { signOut } from 'next-auth/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Bell,
  Boxes,
  Building2,
  Check,
  ChevronDown,
  ChevronsUpDown,
  ClipboardList,
  Gauge,
  LayoutDashboard,
  LogOut,
  MapPinned,
  Menu,
  Package,
  Plus,
  Search,
  Settings as SettingsIcon,
  ShieldCheck,
  Sparkles,
  Truck,
  User,
  Users,
  Warehouse,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { toast } from 'sonner';
import { FlowPortLogo } from '@/components/shared/logo';
import { useAuthSession } from '@/components/shared/session-context';
import { ThemeToggle } from '@/components/shared/theme-toggle';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { notifications } from '@/data/mock';
import { canAccessDashboardPath, ROLE_LABELS } from '@/lib/permissions';
import { cn } from '@/lib/utils';

const breadcrumbs: Record<string, string> = {
  dashboard: 'Dashboard',
  orders: 'Orders',
  shipments: 'Shipments',
  warehouses: 'Warehouses',
  products: 'Products',
  inventory: 'Inventory',
  fleet: 'Fleet Management',
  routes: 'Route Planning',
  analytics: 'Analytics',
  'ai-control-tower': 'AI Control Tower',
  notifications: 'Notifications',
  settings: 'Settings',
  members: 'Members',
  organizations: 'Organizations',
  onboarding: 'Onboarding',
};

const searchIndex: Array<{ label: string; href: string; icon: LucideIcon; hint: string }> = [
  { label: 'Dashboard', href: '/dashboard', icon: LayoutDashboard, hint: 'Role overview' },
  { label: 'Orders', href: '/dashboard/orders', icon: ClipboardList, hint: 'Order management' },
  { label: 'Shipments', href: '/dashboard/shipments', icon: Truck, hint: 'Shipment tracking' },
  { label: 'Warehouses', href: '/dashboard/warehouses', icon: Warehouse, hint: 'Facility operations' },
  { label: 'Products', href: '/dashboard/products', icon: Package, hint: 'Product catalog' },
  { label: 'Inventory', href: '/dashboard/inventory', icon: Boxes, hint: 'Stock management' },
  { label: 'Fleet Management', href: '/dashboard/fleet', icon: Gauge, hint: 'Vehicles and drivers' },
  { label: 'Route Planning', href: '/dashboard/routes', icon: MapPinned, hint: 'Route optimization' },
  { label: 'Analytics', href: '/dashboard/analytics', icon: BarChart3, hint: 'Business intelligence' },
  { label: 'AI Control Tower', href: '/dashboard/ai-control-tower', icon: Sparkles, hint: 'Intelligence center' },
  { label: 'Members', href: '/dashboard/members', icon: Users, hint: 'Team & invitations' },
  { label: 'Organizations', href: '/dashboard/organizations', icon: Building2, hint: 'Platform tenants' },
  { label: 'Settings', href: '/dashboard/settings', icon: SettingsIcon, hint: 'Workspace preferences' },
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'FP';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function DashboardHeader({ onOpenMobileNav }: { onOpenMobileNav: () => void }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, memberships, activeMembership, effectiveRole } = useAuthSession();
  const segments = pathname.split('/').filter(Boolean);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [switchingOrg, setSwitchingOrg] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === '/' && document.activeElement?.tagName !== 'INPUT') {
        e.preventDefault();
        inputRef.current?.focus();
        setOpen(true);
      }
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  const allowedSearchItems = useMemo(
    () =>
      searchIndex.filter((s) =>
        canAccessDashboardPath(effectiveRole, s.href, user.isPlatformAdmin),
      ),
    [effectiveRole, user.isPlatformAdmin],
  );

  const results = useMemo(() => {
    if (!query.trim()) return allowedSearchItems;
    const q = query.toLowerCase();
    return allowedSearchItems.filter(
      (s) => s.label.toLowerCase().includes(q) || s.hint.toLowerCase().includes(q),
    );
  }, [query, allowedSearchItems]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const handleSwitchOrg = async (organizationId: string | null) => {
    setSwitchingOrg(true);
    try {
      const res = await fetch('/api/organizations/switch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ organizationId }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.error(data.error || 'Unable to switch organization');
        return;
      }
      toast.success('Workspace updated');
      router.push('/dashboard');
      router.refresh();
    } finally {
      setSwitchingOrg(false);
    }
  };

  const handleSignOut = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // Proceed with Auth.js cookie clear regardless
    }
    await signOut({ callbackUrl: '/login' });
  };

  const roleLabel = effectiveRole ? ROLE_LABELS[effectiveRole] : 'Onboarding';
  const activeOrgLabel =
    activeMembership?.organizationName ??
    (user.isPlatformAdmin ? 'Platform View' : 'Select Workspace');

  return (
    <header className="sticky top-0 z-40 border-b border-border/60 bg-background/70 backdrop-blur-xl">
      <div className="flex h-16 items-center gap-3 px-4 sm:px-6">
        <Button variant="ghost" size="icon" className="md:hidden" onClick={onOpenMobileNav} aria-label="Open navigation">
          <Menu className="h-5 w-5" />
        </Button>

        {/* Breadcrumb */}
        <nav aria-label="Breadcrumb" className="hidden items-center gap-1.5 text-sm sm:flex">
          <Link href="/dashboard" className="flex items-center gap-1.5 text-muted-foreground hover:text-foreground">
            <FlowPortLogo className="h-4 w-4" />
            FlowPort
          </Link>
          {segments.map((seg, i) => (
            <span key={seg} className="flex items-center gap-1.5">
              <span className="text-border">/</span>
              <span className={cn(i === segments.length - 1 ? 'font-medium text-foreground' : 'text-muted-foreground')}>
                {breadcrumbs[seg] ?? seg}
              </span>
            </span>
          ))}
        </nav>

        {/* Search */}
        <div className="relative ml-auto w-full max-w-xs">
          <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            ref={inputRef}
            value={query}
            onChange={(e) => { setQuery(e.target.value); setOpen(true); }}
            onFocus={() => setOpen(true)}
            placeholder="Search platform…"
            className="h-9 bg-elevated pl-8 pr-12"
          />
          <kbd className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 rounded border border-border bg-muted px-1.5 text-[10px] font-medium text-muted-foreground sm:block">
            /
          </kbd>
          {open && (
            <>
              <button className="fixed inset-0 z-40 cursor-default" onClick={() => setOpen(false)} tabIndex={-1} aria-label="Close search" />
              <div className="absolute right-0 z-50 mt-2 w-[340px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border bg-popover shadow-xl">
                <p className="border-b border-border/60 px-3 py-2 text-xs font-medium text-muted-foreground">
                  {query.trim() ? `${results.length} results` : 'Quick navigation'}
                </p>
                <ul className="max-h-80 overflow-y-auto p-1.5">
                  {results.length === 0 && (
                    <li className="px-3 py-6 text-center text-sm text-muted-foreground">
                      No matches for “{query}”.
                    </li>
                  )}
                  {results.map((r) => (
                    <li key={r.href}>
                      <Link
                        href={r.href}
                        onClick={() => { setOpen(false); setQuery(''); }}
                        className="flex items-center gap-3 rounded-lg px-2.5 py-2 text-sm hover:bg-accent"
                      >
                        <r.icon className="h-4 w-4 text-muted-foreground" />
                        <span className="font-medium">{r.label}</span>
                        <span className="ml-auto text-xs text-muted-foreground">{r.hint}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            </>
          )}
        </div>

        {/* Workspace / Organization Switcher */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="sm" className="hidden h-9 gap-2 lg:inline-flex" disabled={switchingOrg}>
              <FlowPortLogo className="h-4 w-4" />
              <span className="max-w-[140px] truncate text-xs font-medium">{activeOrgLabel}</span>
              <ChevronsUpDown className="h-3.5 w-3.5 text-muted-foreground" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-64">
            <DropdownMenuLabel>Organizations</DropdownMenuLabel>
            {user.isPlatformAdmin && (
              <DropdownMenuItem onClick={() => void handleSwitchOrg(null)}>
                <ShieldCheck className="mr-2 h-4 w-4 text-primary" />
                Platform Admin View
                {!activeMembership && <Check className="ml-auto h-4 w-4 text-primary" />}
              </DropdownMenuItem>
            )}
            {memberships.map((m) => (
              <DropdownMenuItem
                key={m.organizationId}
                onClick={() => void handleSwitchOrg(m.organizationId)}
              >
                <Building2 className="mr-2 h-4 w-4" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-medium">{m.organizationName}</p>
                  <p className="truncate text-[10px] text-muted-foreground">{ROLE_LABELS[m.role]}</p>
                </div>
                {activeMembership?.organizationId === m.organizationId && (
                  <Check className="ml-2 h-4 w-4 shrink-0 text-primary" />
                )}
              </DropdownMenuItem>
            ))}
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link href="/dashboard/onboarding">
                <Plus className="mr-2 h-4 w-4" />
                Create or Join Organization
              </Link>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Notifications */}
        <Button variant="ghost" size="icon" className="relative" asChild>
          <Link href="/dashboard/notifications" aria-label="Notifications">
            <Bell className="h-[18px] w-[18px]" />
            {unreadCount > 0 && (
              <span className="absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-semibold text-white">
                {unreadCount}
              </span>
            )}
          </Link>
        </Button>

        <ThemeToggle />

        {/* Profile */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button className="flex items-center gap-2 rounded-lg px-1.5 py-1.5 transition-colors hover:bg-accent" aria-label="Open profile menu">
              <Avatar className="h-8 w-8">
                <AvatarFallback className="bg-gradient-to-br from-blue-600 to-cyan-500 text-xs font-semibold text-white">
                  {getInitials(user.name)}
                </AvatarFallback>
              </Avatar>
              <div className="hidden text-left lg:block">
                <p className="text-sm font-medium leading-none">{user.name}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">{roleLabel}</p>
              </div>
              <ChevronDown className="hidden h-4 w-4 text-muted-foreground lg:block" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel>
              <p className="text-sm font-medium">{user.name}</p>
              <p className="text-xs font-normal text-muted-foreground">{user.email}</p>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link href="/dashboard/settings">
                <User className="mr-2 h-4 w-4" />
                Profile &amp; Preferences
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href="/dashboard/onboarding">
                <Building2 className="mr-2 h-4 w-4" />
                Switch / Join Org
              </Link>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => void handleSignOut()} className="text-red-500 focus:text-red-500">
              <LogOut className="mr-2 h-4 w-4" />
              Sign Out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
