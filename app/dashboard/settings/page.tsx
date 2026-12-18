'use client';

import { useEffect, useState } from 'react';
import { useTheme } from 'next-themes';
import { Building2, Moon, Sun, User } from 'lucide-react';
import { PageHeader } from '@/components/layout/page-header';
import { useAuthSession } from '@/components/shared/session-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Separator } from '@/components/ui/separator';
import { ROLE_LABELS } from '@/lib/permissions';
import { cn } from '@/lib/utils';

const NOTIFICATION_PREFS = [
  { key: 'delivery', label: 'Delivery alerts', desc: 'Delays, exceptions, completed deliveries' },
  { key: 'warehouse', label: 'Warehouse warnings', desc: 'Capacity and fulfillment queue alerts' },
  { key: 'inventory', label: 'Inventory alerts', desc: 'Low stock and reorder thresholds' },
  { key: 'fleet', label: 'Fleet updates', desc: 'Vehicle status and maintenance reminders' },
  { key: 'ai', label: 'AI recommendations', desc: 'Simulated insight feed notifications' },
];

const APPEARANCES = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
];

function usePersistentState<T extends string>(key: string, initial: T) {
  const [value, setValue] = useState<T>(initial);
  useEffect(() => {
    const stored = localStorage.getItem(key);
    if (stored) setValue(stored as T);
  }, [key]);
  const update = (v: T) => {
    setValue(v);
    localStorage.setItem(key, v);
  };
  return [value, update] as const;
}

export default function SettingsPage() {
  const { theme, setTheme } = useTheme();
  const { user, activeMembership, effectiveRole } = useAuthSession();
  const [prefs, setPrefs] = usePersistentState<string>('fp-notif-mode', 'all');
  const [toggles, setToggles] = useState<Record<string, boolean>>({
    delivery: true, warehouse: true, inventory: true, fleet: false, ai: true,
  });

  const roleLabel = effectiveRole ? ROLE_LABELS[effectiveRole] : 'Unassigned';

  return (
    <>
      <PageHeader title="Settings" subtitle="Account details, workspace information, and display preferences." />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <User className="h-4 w-4 text-primary" />
              Account Profile
            </CardTitle>
            <CardDescription>Authenticated user identity and server-enforced role.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="name">Full name</Label>
                <Input id="name" value={user.name} readOnly />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="email">Email</Label>
                <Input id="email" type="email" value={user.email} readOnly />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="role">Assigned Role</Label>
              <Input id="role" value={roleLabel} readOnly />
              <p className="text-xs text-muted-foreground">
                Roles are enforced server-side via organization memberships.
              </p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Building2 className="h-4 w-4 text-primary" />
              Workspace Information
            </CardTitle>
            <CardDescription>Active tenant context and platform runtime status.</CardDescription>
          </CardHeader>
          <CardContent>
            <dl className="space-y-3 text-sm">
              {[
                ['Active Organization', activeMembership?.organizationName ?? (user.isPlatformAdmin ? 'Platform Administration' : 'None')],
                ['Organization Slug', activeMembership?.organizationSlug ?? '—'],
                ['Authentication', 'Auth.js + Argon2id + Revocable DB Session'],
                ['Database', 'NeonDB PostgreSQL (Drizzle ORM)'],
                ['Realtime Stream', 'Neon Realtime Authorized Queries'],
                ['Logistics Modules', 'Demo dataset (V2 foundation)'],
              ].map(([k, v]) => (
                <div key={k} className="flex items-center justify-between gap-4 border-b border-border/60 pb-3 last:border-0 last:pb-0">
                  <dt className="text-muted-foreground">{k}</dt>
                  <dd className="text-right font-medium">{v}</dd>
                </div>
              ))}
            </dl>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Appearance</CardTitle>
            <CardDescription>Theme preference is saved to your browser.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 gap-3">
              {APPEARANCES.map((a) => (
                <button
                  key={a.value}
                  onClick={() => setTheme(a.value)}
                  className={cn(
                    'flex flex-col items-center gap-2 rounded-xl border p-4 text-sm font-medium transition-colors',
                    theme === a.value
                      ? 'border-primary bg-primary/5 text-primary'
                      : 'border-border/70 text-muted-foreground hover:bg-accent',
                  )}
                >
                  <a.icon className="h-5 w-5" />
                  {a.label}
                </button>
              ))}
            </div>
            <Separator className="my-4" />
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium">Compact density</p>
                <p className="text-xs text-muted-foreground">Tighter table rows and card spacing</p>
              </div>
              <Switch checked={prefs === 'compact'} onCheckedChange={(v) => setPrefs(v ? 'compact' : 'all')} />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Notification Preferences</CardTitle>
            <CardDescription>Choose which alerts appear in your notification center.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-1">
            {NOTIFICATION_PREFS.map((p) => (
              <div key={p.key} className="flex items-center justify-between gap-4 py-2.5">
                <div>
                  <p className="text-sm font-medium">{p.label}</p>
                  <p className="text-xs text-muted-foreground">{p.desc}</p>
                </div>
                <Switch
                  checked={toggles[p.key]}
                  onCheckedChange={(v) => setToggles((t) => ({ ...t, [p.key]: v }))}
                />
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
