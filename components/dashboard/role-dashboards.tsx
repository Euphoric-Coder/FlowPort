'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  Boxes,
  Building2,
  CalendarRange,
  CheckCircle2,
  ClipboardList,
  Download,
  Gauge,
  Map,
  Package,
  PackageCheck,
  Route,
  ShieldCheck,
  Sparkles,
  Truck,
  Users,
  Warehouse,
} from 'lucide-react';
import { toast } from 'sonner';
import { AiInsightCards } from '@/components/dashboard/activity-insights';
import { NetworkMap } from '@/components/dashboard/network-map';
import { OnboardingView } from '@/components/dashboard/onboarding-view';
import { PageHeader } from '@/components/layout/page-header';
import { OrganizationActivityFeed } from '@/components/organization-activity';
import { AreaMini, ChartCard, Donut, StackedBars } from '@/components/shared/charts';
import { KpiCard } from '@/components/shared/kpi-card';
import { useAuthSession } from '@/components/shared/session-context';
import { StatusBadge } from '@/components/shared/status-badge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  deliveryPerformance,
  fleetUtilizationData,
  kpis,
  notifications,
  orders,
  shipments,
  shipmentVolume,
  statusDistribution,
  vehicles,
} from '@/data/mock';
import { ROLE_LABELS } from '@/lib/permissions';
import { cn } from '@/lib/utils';

interface DashboardSummaryData {
  warehouses: {
    total: number;
    active: number;
    inactive: number;
    maintenance: number;
  };
  products: {
    total: number;
    active: number;
    inactive: number;
    discontinued: number;
  };
  associationCount: number;
  warehousesPreview: Array<{
    id: string;
    code: string;
    name: string;
    city: string;
    country: string;
    capacity: number | null;
    capacityUnit: string | null;
    status: string;
    productCount: number;
  }>;
  productsPreview: Array<{
    id: string;
    sku: string;
    name: string;
    category: string;
    unitPrice: string | null;
    currency: string;
    status: string;
  }>;
}

function useDashboardSummary(orgId: string) {
  const [summary, setSummary] = useState<DashboardSummaryData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setSummary(null);

    fetch('/api/dashboard/summary', { cache: 'no-store' })
      .then((res) => res.json())
      .then((data) => {
        if (!cancelled && data.success) {
          setSummary(data as DashboardSummaryData);
        }
      })
      .catch(() => {
        // Keep null summary on network error
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [orgId]);

  return { summary, loading };
}

function DemoNoticeBadge() {
  return (
    <Badge variant="outline" className="text-[10px] uppercase tracking-wide text-muted-foreground">
      Demo Data
    </Badge>
  );
}

function PlatformAdminDashboard() {
  const [orgs, setOrgs] = useState<
    Array<{ id: string; name: string; slug: string; status: string; memberCount: number }>
  >([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/organizations?scope=platform', { cache: 'no-store' })
      .then((res) => res.json())
      .then((data) => {
        if (data.success && Array.isArray(data.organizations)) {
          setOrgs(data.organizations);
        }
      })
      .finally(() => setLoading(false));
  }, []);

  const totalMembers = orgs.reduce((sum, o) => sum + (o.memberCount || 0), 0);

  return (
    <>
      <PageHeader
        title="Platform Administration"
        subtitle="Global tenant governance, system health, and organization registry."
        actions={
          <Button asChild variant="outline">
            <Link href="/dashboard/organizations">Manage Organizations</Link>
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard label="Registered Organizations" value={String(orgs.length)} icon={Building2} accent="blue" />
        <KpiCard label="Total Active Memberships" value={String(totalMembers)} icon={Users} accent="cyan" />
        <KpiCard label="Auth & Session Store" value="PostgreSQL" icon={ShieldCheck} accent="emerald" />
        <KpiCard label="Database Engine" value="NeonDB" icon={Activity} accent="violet" />
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Organizations (Live Database)</CardTitle>
            <CardDescription>Tenants persisted in Neon PostgreSQL</CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <p className="text-sm text-muted-foreground">Loading organizations…</p>
            ) : orgs.length === 0 ? (
              <p className="text-sm text-muted-foreground">No organizations created yet.</p>
            ) : (
              <div className="space-y-3">
                {orgs.slice(0, 6).map((org) => (
                  <div
                    key={org.id}
                    className="flex items-center justify-between rounded-lg border border-border/60 p-3"
                  >
                    <div>
                      <p className="text-sm font-medium">{org.name}</p>
                      <p className="text-xs text-muted-foreground">{org.slug}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="outline">{org.memberCount} members</Badge>
                      <Badge variant="outline" className="border-emerald-500/30 text-emerald-500">
                        {org.status}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">System Overview</CardTitle>
            <CardDescription>Platform security &amp; multi-tenancy guardrails</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {[
              ['Authentication', 'Auth.js + Argon2id + Revocable DB Sessions'],
              ['Tenant Isolation', 'Server-verified organization_memberships'],
              ['Privilege Boundary', 'Platform Admin isolated from Org roles'],
              ['Realtime Channel', 'Authorized Neon Sealed Queries'],
            ].map(([label, value]) => (
              <div
                key={label}
                className="flex items-center justify-between border-b border-border/60 pb-2.5 last:border-0 last:pb-0"
              >
                <span className="text-muted-foreground">{label}</span>
                <span className="font-medium">{value}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </>
  );
}

function AdminAndOpsDashboard({
  orgId,
  orgName,
  isOrgAdmin,
}: {
  orgId: string;
  orgName: string;
  isOrgAdmin: boolean;
}) {
  const [range, setRange] = useState<'7d' | '30d'>('7d');
  const data = shipmentVolume[range];
  const { summary, loading: summaryLoading } = useDashboardSummary(orgId);

  const exportReport = () => {
    const rows = [
      ['Metric', 'Value', 'Change %'],
      ['Total Shipments', kpis.totalShipments.value, kpis.totalShipments.change],
      ['Active Deliveries', kpis.activeDeliveries.value, kpis.activeDeliveries.change],
      ['On-Time Delivery Rate', `${kpis.onTimeRate.value}%`, kpis.onTimeRate.change],
      ['Pending Orders', kpis.pendingOrders.value, kpis.pendingOrders.change],
      ['Fleet Utilization', `${kpis.fleetUtilization.value}%`, kpis.fleetUtilization.change],
      ['Warehouse Capacity', `${kpis.warehouseCapacity.value}%`, kpis.warehouseCapacity.change],
    ];
    const csv = rows.map((r) => r.join(',')).join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'flowport-overview-report.csv';
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Report exported', {
      description: 'Operations overview downloaded as CSV (demo metrics).',
    });
  };

  return (
    <>
      <PageHeader
        title={isOrgAdmin ? `Organization Admin — ${orgName}` : `Operations Overview — ${orgName}`}
        subtitle={
          isOrgAdmin
            ? 'Operations overview, organization administration, and live workspace activity.'
            : 'Orders overview, shipment tracking, and operational alerts.'
        }
        actions={
          <>
            <DemoNoticeBadge />
            {isOrgAdmin && (
              <Button asChild variant="outline">
                <Link href="/dashboard/members">
                  <Users className="mr-2 h-4 w-4" />
                  Organization Members
                </Link>
              </Button>
            )}
            <Select value={range} onValueChange={(v) => setRange(v as '7d' | '30d')}>
              <SelectTrigger className="w-[150px]">
                <CalendarRange className="mr-1 h-4 w-4 text-muted-foreground" />
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="7d">Last 7 days</SelectItem>
                <SelectItem value="30d">Last 30 days</SelectItem>
              </SelectContent>
            </Select>
            <Button variant="outline" onClick={exportReport}>
              <Download className="mr-2 h-4 w-4" />
              Export Report
            </Button>
          </>
        }
      />

      {/* Real NeonDB Facilities & Catalog Summary */}
      <div className="mb-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Warehouse className="h-4 w-4 text-primary" />
            <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
              Warehouses &amp; Product Catalog (Live Database)
            </h2>
            <Badge variant="outline" className="border-emerald-500/40 text-[10px] text-emerald-500">
              NeonDB
            </Badge>
          </div>
          <div className="flex gap-2">
            <Button asChild variant="outline" size="sm">
              <Link href="/dashboard/warehouses">Manage Warehouses</Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href="/dashboard/products">Manage Products</Link>
            </Button>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <KpiCard
            label={isOrgAdmin ? 'Total Warehouses' : 'Authorized Warehouses'}
            value={summaryLoading ? '…' : String(summary?.warehouses.total ?? 0)}
            icon={Warehouse}
            accent="blue"
          />
          <KpiCard
            label="Active Warehouses"
            value={summaryLoading ? '…' : String(summary?.warehouses.active ?? 0)}
            icon={CheckCircle2}
            accent="emerald"
          />
          <KpiCard
            label="Total Product Types"
            value={summaryLoading ? '…' : String(summary?.products.total ?? 0)}
            icon={Package}
            accent="cyan"
          />
          <KpiCard
            label={isOrgAdmin ? 'Warehouse–Product Links' : 'Under Maintenance / Inactive WH'}
            value={
              summaryLoading
                ? '…'
                : isOrgAdmin
                  ? String(summary?.associationCount ?? 0)
                  : `${summary?.warehouses.maintenance ?? 0} / ${summary?.warehouses.inactive ?? 0}`
            }
            icon={Boxes}
            accent="violet"
          />
        </div>
      </div>

      <div className="mb-3 flex items-center gap-2">
        <Activity className="h-4 w-4 text-muted-foreground" />
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          Network Telemetry Overview
        </h2>
        <DemoNoticeBadge />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        <KpiCard label="Total Shipments (Demo)" value={kpis.totalShipments.value.toLocaleString()} change={kpis.totalShipments.change} icon={Package} accent="blue" />
        <KpiCard label="Active Deliveries (Demo)" value={kpis.activeDeliveries.value.toLocaleString()} change={kpis.activeDeliveries.change} icon={Truck} accent="cyan" />
        <KpiCard label="On-Time Delivery (Demo)" value={`${kpis.onTimeRate.value}%`} change={kpis.onTimeRate.change} icon={PackageCheck} accent="emerald" />
        <KpiCard label="Pending Orders (Demo)" value={kpis.pendingOrders.value.toLocaleString()} change={kpis.pendingOrders.change} icon={ClipboardList} accent="amber" />
        <KpiCard label="Fleet Utilization (Demo)" value={`${kpis.fleetUtilization.value}%`} change={kpis.fleetUtilization.change} icon={Gauge} accent="violet" progress={84.6} />
        <KpiCard label="Warehouse Capacity (Demo)" value={`${kpis.warehouseCapacity.value}%`} change={kpis.warehouseCapacity.change} icon={Boxes} accent="red" progress={72.4} />
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-5">
        <ChartCard
          title="Shipment Volume (Demo)"
          description="Daily shipments vs. completed deliveries"
          icon={Truck}
          className="lg:col-span-3"
          actions={
            <div className="flex rounded-lg border border-border p-0.5">
              {(['7d', '30d'] as const).map((r) => (
                <button
                  key={r}
                  onClick={() => setRange(r)}
                  className={cn(
                    'rounded-md px-2.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground',
                    range === r && 'bg-primary/10 text-primary',
                  )}
                >
                  {r === '7d' ? '7 days' : '30 days'}
                </button>
              ))}
            </div>
          }
        >
          <AreaMini
            data={data}
            xKey="label"
            series={[
              { key: 'shipments', color: 'hsl(217 91% 60%)', name: 'Shipments' },
              { key: 'delivered', color: 'hsl(160 84% 39%)', name: 'Delivered' },
            ]}
          />
        </ChartCard>

        <ChartCard title="Shipment Status Distribution (Demo)" description="Simulated active window" icon={Activity} className="lg:col-span-2">
          <Donut data={statusDistribution} centerValue="12,846" centerLabel="Demo Shipments" />
        </ChartCard>
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-5">
        <ChartCard
          title="Network Map — Simulated"
          description="Logistics nodes and active corridors"
          icon={Map}
          className="lg:col-span-3"
          contentClassName="pt-0"
        >
          <NetworkMap />
        </ChartCard>

        <div className="flex flex-col gap-4 lg:col-span-2">
          <ChartCard title="Delivery Performance (Demo)" description="Completed, delayed, and pending" icon={Route}>
            <StackedBars
              data={deliveryPerformance}
              xKey="label"
              series={[
                { key: 'completed', color: 'hsl(217 91% 60%)', name: 'Completed' },
                { key: 'delayed', color: 'hsl(38 92% 50%)', name: 'Delayed' },
                { key: 'pending', color: 'hsl(199 89% 48%)', name: 'Pending' },
              ]}
              height={220}
            />
          </ChartCard>
          {!isOrgAdmin && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Operational Alerts (Demo)</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                {notifications.slice(0, 3).map((n) => (
                  <div key={n.id} className="rounded-md border border-border/60 p-2">
                    <p className="font-medium">{n.title}</p>
                    <p className="text-muted-foreground">{n.message}</p>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
          {isOrgAdmin && (
            <ChartCard title="Fleet Utilization (Demo)" description="By vehicle class" icon={Gauge} contentClassName="pt-4">
              <div className="space-y-3">
                {fleetUtilizationData.map((f) => (
                  <div key={f.label} className="flex items-center gap-3">
                    <span className="w-28 shrink-0 truncate text-xs text-muted-foreground">{f.label}</span>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-border/60">
                      <div
                        className={cn(
                          'h-full rounded-full',
                          f.utilization > 88 ? 'bg-amber-500' : f.utilization > 70 ? 'bg-emerald-500' : 'bg-blue-500',
                        )}
                        style={{ width: `${f.utilization}%` }}
                      />
                    </div>
                    <span className="w-16 text-right text-xs tabular-nums text-muted-foreground">
                      {f.utilization}% · {f.vehicles}
                    </span>
                  </div>
                ))}
              </div>
            </ChartCard>
          )}
        </div>
      </div>

      <div className="mt-6">
        <div className="mb-3 flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-primary" />
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            AI Operational Insights
          </h2>
          <Badge variant="outline" className="text-[10px] uppercase tracking-wide">
            Simulated AI Insight
          </Badge>
        </div>
        <AiInsightCards />
      </div>

      <div className="mt-6">
        <OrganizationActivityFeed organizationId={orgId} organizationName={orgName} />
      </div>
    </>
  );
}

function WarehouseManagerDashboard({ orgId, orgName }: { orgId: string; orgName: string }) {
  const { summary, loading } = useDashboardSummary(orgId);

  return (
    <>
      <PageHeader
        title={`Warehouse Operations — ${orgName}`}
        subtitle="Assigned warehouse facilities, configured capacities, and associated catalog products."
        actions={
          <>
            <Badge variant="outline" className="border-emerald-500/40 text-[10px] text-emerald-500">
              Live NeonDB
            </Badge>
            <Button asChild variant="outline">
              <Link href="/dashboard/warehouses">Open Warehouses</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/dashboard/products">Product Catalog</Link>
            </Button>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Authorized Warehouses"
          value={loading ? '…' : String(summary?.warehouses.total ?? 0)}
          icon={Warehouse}
          accent="blue"
        />
        <KpiCard
          label="Active Facilities"
          value={loading ? '…' : String(summary?.warehouses.active ?? 0)}
          icon={CheckCircle2}
          accent="emerald"
        />
        <KpiCard
          label="Maintenance / Inactive"
          value={
            loading
              ? '…'
              : `${summary?.warehouses.maintenance ?? 0} / ${summary?.warehouses.inactive ?? 0}`
          }
          icon={Boxes}
          accent="amber"
        />
        <KpiCard
          label="Catalog Product Types"
          value={loading ? '…' : String(summary?.products.total ?? 0)}
          icon={Package}
          accent="cyan"
        />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Authorized Warehouses (Live Database)</CardTitle>
            <CardDescription>
              Assigned facilities and associated product counts from NeonDB
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {loading ? (
              <p className="text-sm text-muted-foreground">Loading assigned warehouses…</p>
            ) : !summary || summary.warehousesPreview.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No warehouses assigned to your account yet. Contact an organization administrator.
              </p>
            ) : (
              summary.warehousesPreview.map((w) => (
                <div
                  key={w.id}
                  className="flex items-center justify-between rounded-lg border border-border/60 p-3"
                >
                  <div>
                    <p className="text-sm font-medium">
                      {w.name}{' '}
                      <span className="font-mono text-xs text-muted-foreground">({w.code})</span>
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {w.city}, {w.country} ·{' '}
                      {w.capacity !== null
                        ? `${w.capacity.toLocaleString()} ${w.capacityUnit ?? 'units'} capacity`
                        : 'Capacity not configured'}{' '}
                      · {w.productCount} associated product{w.productCount === 1 ? '' : 's'}
                    </p>
                  </div>
                  <StatusBadge status={w.status} />
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <OrganizationActivityFeed organizationId={orgId} organizationName={orgName} />
      </div>
    </>
  );
}

function FleetManagerDashboard({ orgId, orgName }: { orgId: string; orgName: string }) {
  const activeVehicles = vehicles.filter((v) => v.status === 'In Transit' || v.status === 'On Route');

  return (
    <>
      <PageHeader
        title={`Fleet & Dispatch — ${orgName}`}
        subtitle="Fleet utilization, active drivers, and delivery assignments."
        actions={
          <>
            <DemoNoticeBadge />
            <Button asChild variant="outline">
              <Link href="/dashboard/fleet">View Fleet</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/dashboard/routes">Route Planning</Link>
            </Button>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard label="Total Vehicles (Demo)" value={String(vehicles.length)} icon={Truck} accent="blue" />
        <KpiCard label="On Active Routes (Demo)" value={String(activeVehicles.length)} icon={Route} accent="cyan" />
        <KpiCard label="Fleet Utilization (Demo)" value={`${kpis.fleetUtilization.value}%`} icon={Gauge} accent="violet" progress={84.6} />
        <KpiCard label="Available Units (Demo)" value={String(vehicles.filter((v) => v.status === 'Available').length)} icon={CheckCircle2} accent="emerald" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Drivers &amp; Delivery Assignments (Demo Data)</CardTitle>
            <CardDescription>Simulated vehicle roster and active corridors</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {vehicles.slice(0, 6).map((v) => (
              <div key={v.id} className="flex items-center justify-between rounded-lg border border-border/60 p-3">
                <div>
                  <p className="text-sm font-medium">{v.driver} · {v.name}</p>
                  <p className="text-xs text-muted-foreground">{v.routeName} ({v.location})</p>
                </div>
                <StatusBadge status={v.status} />
              </div>
            ))}
          </CardContent>
        </Card>

        <OrganizationActivityFeed organizationId={orgId} organizationName={orgName} />
      </div>
    </>
  );
}

function MerchantDashboard({ orgId, orgName }: { orgId: string; orgName: string }) {
  const { summary, loading } = useDashboardSummary(orgId);

  return (
    <>
      <PageHeader
        title={`Merchant Portal — ${orgName}`}
        subtitle="Your authorized product catalog and status summary."
        actions={
          <>
            <Badge variant="outline" className="border-emerald-500/40 text-[10px] text-emerald-500">
              Live NeonDB
            </Badge>
            <Button asChild variant="outline">
              <Link href="/dashboard/products">Manage Products</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/dashboard/orders">View Orders (Demo)</Link>
            </Button>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Authorized Products"
          value={loading ? '…' : String(summary?.products.total ?? 0)}
          icon={Boxes}
          accent="blue"
        />
        <KpiCard
          label="Active Products"
          value={loading ? '…' : String(summary?.products.active ?? 0)}
          icon={CheckCircle2}
          accent="emerald"
        />
        <KpiCard
          label="Inactive / Discontinued"
          value={
            loading
              ? '…'
              : `${summary?.products.inactive ?? 0} / ${summary?.products.discontinued ?? 0}`
          }
          icon={Package}
          accent="amber"
        />
        <KpiCard
          label="Recent Orders (Demo)"
          value={String(orders.length)}
          icon={ClipboardList}
          accent="cyan"
        />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Authorized Product Catalog (Live Database)</CardTitle>
            <CardDescription>Products owned by your merchant account in {orgName}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {loading ? (
              <p className="text-sm text-muted-foreground">Loading your products…</p>
            ) : !summary || summary.productsPreview.length === 0 ? (
              <div className="flex items-center justify-between rounded-lg border border-dashed border-border p-4 text-xs text-muted-foreground">
                <span>No merchant products created yet.</span>
                <Button asChild size="sm" variant="outline">
                  <Link href="/dashboard/products">Add Product</Link>
                </Button>
              </div>
            ) : (
              summary.productsPreview.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between rounded-lg border border-border/60 p-3 text-sm"
                >
                  <div>
                    <p className="font-medium">{p.name}</p>
                    <p className="text-xs text-muted-foreground">
                      <span className="font-mono">{p.sku}</span> · {p.category}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium tabular-nums">
                      {p.unitPrice !== null ? `${p.currency} ${p.unitPrice}` : '—'}
                    </span>
                    <StatusBadge status={p.status} />
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <OrganizationActivityFeed organizationId={orgId} organizationName={orgName} />
      </div>
    </>
  );
}

function DriverDashboard({ orgId, orgName }: { orgId: string; orgName: string }) {
  const assignedDeliveries = shipments.slice(0, 5);

  return (
    <>
      <PageHeader
        title={`Driver Workspace — ${orgName}`}
        subtitle="Today's deliveries, assigned tasks, and delivery status."
        actions={
          <>
            <DemoNoticeBadge />
            <Button asChild variant="outline">
              <Link href="/dashboard/shipments">Delivery Status</Link>
            </Button>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <KpiCard label="Today's Deliveries (Demo)" value={String(assignedDeliveries.length)} icon={Truck} accent="blue" />
        <KpiCard label="In Transit (Demo)" value={String(assignedDeliveries.filter((s) => s.status !== 'Delivered').length)} icon={Route} accent="cyan" />
        <KpiCard label="Completed (Demo)" value={String(assignedDeliveries.filter((s) => s.status === 'Delivered').length)} icon={CheckCircle2} accent="emerald" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Assigned Delivery Tasks (Demo Data)</CardTitle>
            <CardDescription>Simulated stops and status milestones</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {assignedDeliveries.map((s) => (
              <div key={s.id} className="flex items-center justify-between rounded-lg border border-border/60 p-3">
                <div>
                  <p className="text-sm font-medium">{s.trackingId} · {s.destination}</p>
                  <p className="text-xs text-muted-foreground">ETA: {s.estimatedArrival}</p>
                </div>
                <StatusBadge status={s.status} />
              </div>
            ))}
          </CardContent>
        </Card>

        <OrganizationActivityFeed organizationId={orgId} organizationName={orgName} />
      </div>
    </>
  );
}

function CustomerDashboard({ orgId, orgName }: { orgId: string; orgName: string }) {
  const myOrders = orders.slice(0, 5);

  return (
    <>
      <PageHeader
        title={`Customer Portal — ${orgName}`}
        subtitle="My orders, live shipment tracking, and delivery history."
        actions={
          <>
            <DemoNoticeBadge />
            <Button asChild variant="outline">
              <Link href="/dashboard/orders">My Orders</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/dashboard/shipments">Track Shipments</Link>
            </Button>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <KpiCard label="My Orders (Demo)" value={String(myOrders.length)} icon={ClipboardList} accent="blue" />
        <KpiCard label="In Transit (Demo)" value={String(shipments.slice(0, 3).length)} icon={Truck} accent="cyan" />
        <KpiCard label="Delivered (Demo)" value={String(myOrders.filter((o) => o.status === 'Delivered').length)} icon={PackageCheck} accent="emerald" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Recent Orders &amp; Delivery History (Demo Data)</CardTitle>
            <CardDescription>Simulated order status and tracking references</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {myOrders.map((o) => (
              <div key={o.id} className="flex items-center justify-between rounded-lg border border-border/60 p-3">
                <div>
                  <p className="text-sm font-medium">Order {o.orderNumber} · {o.destinationCity}</p>
                  <p className="text-xs text-muted-foreground">{o.itemCount} items · Promised {o.promisedDate}</p>
                </div>
                <StatusBadge status={o.status} />
              </div>
            ))}
          </CardContent>
        </Card>

        <OrganizationActivityFeed organizationId={orgId} organizationName={orgName} />
      </div>
    </>
  );
}

export function RoleDashboardRouter() {
  const { activeMembership, effectiveRole, user } = useAuthSession();

  if (effectiveRole === 'PLATFORM_ADMIN' && user.isPlatformAdmin && !activeMembership) {
    return <PlatformAdminDashboard />;
  }

  if (!activeMembership || !effectiveRole) {
    return <OnboardingView />;
  }

  const orgId = activeMembership.organizationId;
  const orgName = activeMembership.organizationName;

  switch (effectiveRole) {
    case 'PLATFORM_ADMIN':
      return <PlatformAdminDashboard />;
    case 'ORGANIZATION_ADMIN':
      return <AdminAndOpsDashboard orgId={orgId} orgName={orgName} isOrgAdmin />;
    case 'OPERATIONS_MANAGER':
      return <AdminAndOpsDashboard orgId={orgId} orgName={orgName} isOrgAdmin={false} />;
    case 'WAREHOUSE_MANAGER':
      return <WarehouseManagerDashboard orgId={orgId} orgName={orgName} />;
    case 'FLEET_MANAGER':
      return <FleetManagerDashboard orgId={orgId} orgName={orgName} />;
    case 'MERCHANT':
      return <MerchantDashboard orgId={orgId} orgName={orgName} />;
    case 'DRIVER':
      return <DriverDashboard orgId={orgId} orgName={orgName} />;
    case 'CUSTOMER':
      return <CustomerDashboard orgId={orgId} orgName={orgName} />;
    default:
      return (
        <Card>
          <CardHeader>
            <CardTitle>{ROLE_LABELS[effectiveRole]}</CardTitle>
            <CardDescription>Workspace active for {orgName}</CardDescription>
          </CardHeader>
        </Card>
      );
  }
}
