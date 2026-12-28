'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { SealedLiveQuery } from '@neon/realtime/client';
import { useLiveQuery } from '@neon/realtime-react';
import {
  Activity,
  Boxes,
  CheckCircle2,
  Edit,
  MapPin,
  Plus,
  PowerOff,
  RefreshCw,
  Search,
  Trash2,
  Warehouse as WarehouseIcon,
  Wrench,
} from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/layout/page-header';
import { OrganizationActivityFeed } from '@/components/organization-activity';
import { FlowPortRealtimeProvider } from '@/components/realtime-provider';
import { KpiCard } from '@/components/shared/kpi-card';
import { useAuthSession } from '@/components/shared/session-context';
import { StatusBadge } from '@/components/shared/status-badge';
import {
  WarehouseFormDialog,
  type AssignableMember,
  type WarehouseItem,
} from '@/components/warehouses/warehouse-form-dialog';
import { WarehouseMapPreview } from '@/components/warehouses/warehouse-map-preview';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { hasPermission } from '@/lib/permissions';
import { WAREHOUSE_STATUSES } from '@/lib/validations';
import { cn } from '@/lib/utils';

interface LiveWarehouseRow {
  id: string;
  organization_id: string;
  code: string;
  name: string;
  description: string | null;
  address: string;
  city: string;
  state: string | null;
  country: string;
  postal_code: string | null;
  latitude: string | null;
  longitude: string | null;
  capacity: number | null;
  capacity_unit: string | null;
  status: 'ACTIVE' | 'INACTIVE' | 'MAINTENANCE';
  created_at: Date;
  updated_at: Date;
}

interface LiveAssociationRow {
  id: string;
  organization_id: string;
  warehouse_id: string;
  product_id: string;
  created_at: Date;
}

interface WarehouseDetailProduct {
  associationId: string;
  id: string;
  sku: string;
  name: string;
  category: string;
  status: string;
}

interface OrgProductOption {
  id: string;
  sku: string;
  name: string;
  status: string;
}

interface RealtimeSealResponse {
  success: boolean;
  organizationId: string;
  realtimeUrl: string | null;
  sealedWarehousesQuery: SealedLiveQuery<LiveWarehouseRow> | null;
  sealedAssociationsQuery: SealedLiveQuery<LiveAssociationRow> | null;
}

function RealtimeStatusPill({
  status,
  hasBeenLive,
}: {
  status: string;
  hasBeenLive: boolean;
}) {
  let label = 'Connecting';
  let tone: 'live' | 'warn' | 'err' = 'warn';
  if (status === 'live') {
    label = 'Live';
    tone = 'live';
  } else if (status === 'stale' || (status === 'connecting' && hasBeenLive)) {
    label = 'Reconnecting';
    tone = 'warn';
  } else if (status === 'error' || status === 'closed' || status === 'unavailable') {
    label = 'Connection unavailable';
    tone = 'err';
  }

  return (
    <Badge
      variant="outline"
      className={cn(
        'gap-1.5 text-[11px] font-medium',
        tone === 'live' && 'border-emerald-500/30 bg-emerald-500/10 text-emerald-500',
        tone === 'warn' && 'border-amber-500/30 bg-amber-500/10 text-amber-500',
        tone === 'err' && 'border-red-500/30 bg-red-500/10 text-red-500',
      )}
    >
      <span
        className={cn(
          'h-1.5 w-1.5 rounded-full',
          tone === 'live' && 'animate-pulse-dot bg-emerald-500',
          tone === 'warn' && 'bg-amber-500',
          tone === 'err' && 'bg-red-500',
        )}
      />
      {label}
    </Badge>
  );
}

function LiveWarehousesSync({
  organizationId,
  sealedWarehousesQuery,
  sealedAssociationsQuery,
  onSync,
  onStatusChange,
}: {
  organizationId: string;
  sealedWarehousesQuery: SealedLiveQuery<LiveWarehouseRow>;
  sealedAssociationsQuery: SealedLiveQuery<LiveWarehouseRow> extends never
    ? never
    : SealedLiveQuery<LiveAssociationRow>;
  onSync: (rows: readonly LiveWarehouseRow[], assocRows: readonly LiveAssociationRow[]) => void;
  onStatusChange: (status: string, hasBeenLive: boolean) => void;
}) {
  const hasBeenLiveRef = useRef(false);

  const refreshWarehouses = useCallback(async () => {
    const res = await fetch(
      `/api/realtime/warehouses?organizationId=${encodeURIComponent(organizationId)}`,
      { cache: 'no-store' },
    );
    if (!res.ok) throw new Error('Warehouse subscription renewal failed');
    const payload = (await res.json()) as RealtimeSealResponse;
    if (!payload.sealedWarehousesQuery) throw new Error('Missing sealed query');
    return payload.sealedWarehousesQuery;
  }, [organizationId]);

  const refreshAssociations = useCallback(async () => {
    const res = await fetch(
      `/api/realtime/warehouses?organizationId=${encodeURIComponent(organizationId)}`,
      { cache: 'no-store' },
    );
    if (!res.ok) throw new Error('Association subscription renewal failed');
    const payload = (await res.json()) as RealtimeSealResponse;
    if (!payload.sealedAssociationsQuery) throw new Error('Missing sealed query');
    return payload.sealedAssociationsQuery;
  }, [organizationId]);

  const whSub = useLiveQuery(sealedWarehousesQuery, {
    refreshQuery: refreshWarehouses,
  });

  const assocSub = useLiveQuery(sealedAssociationsQuery, {
    refreshQuery: refreshAssociations,
  });

  useEffect(() => {
    if (whSub.status === 'live') {
      hasBeenLiveRef.current = true;
    }
    onStatusChange(whSub.status, hasBeenLiveRef.current);
  }, [whSub.status, onStatusChange]);

  useEffect(() => {
    if (whSub.status === 'live' && whSub.data) {
      onSync(whSub.data, assocSub.data ?? []);
    }
  }, [whSub.status, whSub.data, assocSub.data, onSync]);

  return null;
}

function mapLiveRowToItem(
  row: LiveWarehouseRow,
  productCounts: Map<string, number>,
  existingManagers: Map<string, string[]>,
): WarehouseItem {
  return {
    id: row.id,
    organizationId: row.organization_id,
    code: row.code,
    name: row.name,
    description: row.description,
    address: row.address,
    city: row.city,
    state: row.state,
    country: row.country,
    postalCode: row.postal_code,
    latitude: row.latitude !== null ? String(row.latitude) : null,
    longitude: row.longitude !== null ? String(row.longitude) : null,
    capacity: row.capacity,
    capacityUnit: row.capacity_unit,
    status: row.status,
    createdAt:
      row.created_at instanceof Date
        ? row.created_at.toISOString()
        : String(row.created_at),
    updatedAt:
      row.updated_at instanceof Date
        ? row.updated_at.toISOString()
        : String(row.updated_at),
    productCount: productCounts.get(row.id) ?? 0,
    assignedManagerIds: existingManagers.get(row.id) ?? [],
  };
}

export function WarehousesClient() {
  const { activeMembership, effectiveRole, user } = useAuthSession();
  const orgId = activeMembership?.organizationId ?? '';
  const orgName = activeMembership?.organizationName ?? 'Organization';

  const canCreate = hasPermission(effectiveRole, 'warehouses:create', user.isPlatformAdmin);
  const canUpdate = hasPermission(effectiveRole, 'warehouses:update', user.isPlatformAdmin);
  const canDeactivate = hasPermission(effectiveRole, 'warehouses:deactivate', user.isPlatformAdmin);
  const canAssignManagers = hasPermission(effectiveRole, 'warehouses:assign_managers', user.isPlatformAdmin);
  const canManageProducts = hasPermission(effectiveRole, 'warehouse_products:manage', user.isPlatformAdmin);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [warehouses, setWarehouses] = useState<WarehouseItem[]>([]);
  const [liveAllWarehouses, setLiveAllWarehouses] = useState<WarehouseItem[] | null>(null);
  const [summary, setSummary] = useState({ total: 0, active: 0, inactive: 0, maintenance: 0 });
  const [assignableMembers, setAssignableMembers] = useState<AssignableMember[]>([]);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const pageLimit = 12;

  // Realtime state
  const [realtimeUrl, setRealtimeUrl] = useState<string | null>(null);
  const [sealedWhQuery, setSealedWhQuery] = useState<SealedLiveQuery<LiveWarehouseRow> | null>(null);
  const [sealedAssocQuery, setSealedAssocQuery] = useState<SealedLiveQuery<LiveAssociationRow> | null>(null);
  const [rtStatus, setRtStatus] = useState<string>('connecting');
  const [rtHasBeenLive, setRtHasBeenLive] = useState(false);

  // Dialogs
  const [formOpen, setFormOpen] = useState(false);
  const [editingWarehouse, setEditingWarehouse] = useState<WarehouseItem | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [confirmDeactivate, setConfirmDeactivate] = useState<WarehouseItem | null>(null);

  // Detail modal state
  const [detailProducts, setDetailProducts] = useState<WarehouseDetailProduct[]>([]);
  const [detailManagers, setDetailManagers] = useState<Array<{ userId: string; name: string; email: string }>>([]);
  const [orgProducts, setOrgProducts] = useState<OrgProductOption[]>([]);
  const [selectedProductId, setSelectedProductId] = useState('');
  const [assigningProduct, setAssigningProduct] = useState(false);

  const loadWarehouses = useCallback(async () => {
    if (!orgId) return;
    setRefreshing(true);
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: String(pageLimit),
      });
      if (search.trim()) params.set('search', search.trim());
      if (statusFilter !== 'ALL') params.set('status', statusFilter);

      const res = await fetch(`/api/warehouses?${params.toString()}`, {
        cache: 'no-store',
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setWarehouses(data.warehouses ?? []);
        setSummary(data.summary ?? { total: 0, active: 0, inactive: 0, maintenance: 0 });
        setTotalPages(data.pagination?.totalPages ?? 1);
        setAssignableMembers(data.assignableMembers ?? []);
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [orgId, page, search, statusFilter]);

  const loadRealtimeSeal = useCallback(async () => {
    if (!orgId) return;
    try {
      const res = await fetch(
        `/api/realtime/warehouses?organizationId=${encodeURIComponent(orgId)}`,
        { cache: 'no-store' },
      );
      const data = (await res.json()) as RealtimeSealResponse;
      if (res.ok && data.success && data.realtimeUrl && data.sealedWarehousesQuery && data.sealedAssociationsQuery) {
        setRealtimeUrl(data.realtimeUrl);
        setSealedWhQuery(data.sealedWarehousesQuery);
        setSealedAssocQuery(data.sealedAssociationsQuery);
        setRtStatus('connecting');
      } else {
        setRealtimeUrl(null);
        setSealedWhQuery(null);
        setSealedAssocQuery(null);
        setRtStatus('unavailable');
      }
    } catch {
      setRtStatus('unavailable');
    }
  }, [orgId]);

  useEffect(() => {
    setLiveAllWarehouses(null);
    setSelectedId(null);
    setLoading(true);
    void loadWarehouses();
  }, [loadWarehouses]);

  useEffect(() => {
    setRealtimeUrl(null);
    setSealedWhQuery(null);
    setSealedAssocQuery(null);
    setRtHasBeenLive(false);
    void loadRealtimeSeal();
  }, [loadRealtimeSeal]);

  const handleLiveSync = useCallback(
    (rows: readonly LiveWarehouseRow[], assocRows: readonly LiveAssociationRow[]) => {
      const countMap = new Map<string, number>();
      for (const a of assocRows) {
        countMap.set(a.warehouse_id, (countMap.get(a.warehouse_id) ?? 0) + 1);
      }

      const managerMap = new Map<string, string[]>();
      for (const w of warehouses) {
        managerMap.set(w.id, w.assignedManagerIds);
      }

      const items = rows.map((r) => mapLiveRowToItem(r, countMap, managerMap));
      setLiveAllWarehouses(items);

      // Keep summary counts updated live
      const nextSummary = { total: items.length, active: 0, inactive: 0, maintenance: 0 };
      for (const item of items) {
        if (item.status === 'ACTIVE') nextSummary.active += 1;
        if (item.status === 'INACTIVE') nextSummary.inactive += 1;
        if (item.status === 'MAINTENANCE') nextSummary.maintenance += 1;
      }
      setSummary(nextSummary);
    },
    [warehouses],
  );

  const handleStatusChange = useCallback((status: string, hasBeenLive: boolean) => {
    setRtStatus(status);
    setRtHasBeenLive(hasBeenLive);
  }, []);

  // Compute displayed items: prefer live-synced rows filtered by search/status/page when live
  const displayedWarehouses = useMemo(() => {
    if (!liveAllWarehouses) return warehouses;
    const q = search.trim().toLowerCase();
    const filtered = liveAllWarehouses.filter((w) => {
      if (statusFilter !== 'ALL' && w.status !== statusFilter) return false;
      if (q) {
        const match =
          w.name.toLowerCase().includes(q) ||
          w.code.toLowerCase().includes(q) ||
          w.city.toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
    const start = (page - 1) * pageLimit;
    return filtered.slice(start, start + pageLimit);
  }, [liveAllWarehouses, warehouses, search, statusFilter, page]);

  const computedTotalPages = useMemo(() => {
    if (!liveAllWarehouses) return totalPages;
    const q = search.trim().toLowerCase();
    const count = liveAllWarehouses.filter((w) => {
      if (statusFilter !== 'ALL' && w.status !== statusFilter) return false;
      if (q) {
        return (
          w.name.toLowerCase().includes(q) ||
          w.code.toLowerCase().includes(q) ||
          w.city.toLowerCase().includes(q)
        );
      }
      return true;
    }).length;
    return Math.max(1, Math.ceil(count / pageLimit));
  }, [liveAllWarehouses, totalPages, search, statusFilter]);

  const selectedWarehouse = useMemo(
    () =>
      (liveAllWarehouses ?? warehouses).find((w) => w.id === selectedId) ?? null,
    [liveAllWarehouses, warehouses, selectedId],
  );

  const loadWarehouseDetail = useCallback(
    async (id: string) => {
      const res = await fetch(`/api/warehouses/${id}`, { cache: 'no-store' });
      const data = await res.json();
      if (res.ok && data.success) {
        setDetailProducts(data.associatedProducts ?? []);
        setDetailManagers(data.assignedManagers ?? []);
      }

      if (canManageProducts) {
        const prodRes = await fetch('/api/products?limit=100', { cache: 'no-store' });
        const prodData = await prodRes.json();
        if (prodRes.ok && prodData.success) {
          setOrgProducts(prodData.products ?? []);
        }
      }
    },
    [canManageProducts],
  );

  useEffect(() => {
    if (selectedId) {
      void loadWarehouseDetail(selectedId);
    } else {
      setDetailProducts([]);
      setDetailManagers([]);
      setSelectedProductId('');
    }
  }, [selectedId, loadWarehouseDetail]);

  const handleAssignProduct = async () => {
    if (!selectedWarehouse || !selectedProductId) return;
    setAssigningProduct(true);
    try {
      const res = await fetch(`/api/warehouses/${selectedWarehouse.id}/products`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId: selectedProductId }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.error(data.error || 'Unable to assign product');
        return;
      }
      toast.success('Product assigned to warehouse');
      setSelectedProductId('');
      await Promise.all([loadWarehouseDetail(selectedWarehouse.id), loadWarehouses()]);
    } finally {
      setAssigningProduct(false);
    }
  };

  const handleUnassignProduct = async (productId: string) => {
    if (!selectedWarehouse) return;
    const res = await fetch(
      `/api/warehouses/${selectedWarehouse.id}/products?productId=${encodeURIComponent(productId)}`,
      { method: 'DELETE' },
    );
    const data = await res.json();
    if (!res.ok || !data.success) {
      toast.error(data.error || 'Unable to remove product assignment');
      return;
    }
    toast.success('Product unassigned from warehouse');
    await Promise.all([loadWarehouseDetail(selectedWarehouse.id), loadWarehouses()]);
  };

  const handleDeactivate = async (wh: WarehouseItem) => {
    const res = await fetch(`/api/warehouses/${wh.id}`, { method: 'DELETE' });
    const data = await res.json();
    if (!res.ok || !data.success) {
      toast.error(data.error || 'Unable to deactivate warehouse');
      return;
    }
    toast.success('Warehouse deactivated', {
      description: `${wh.code} marked INACTIVE.`,
    });
    setConfirmDeactivate(null);
    if (selectedId === wh.id) setSelectedId(null);
    await loadWarehouses();
  };

  const assignableProductOptions = orgProducts.filter(
    (p) => !detailProducts.some((dp) => dp.id === p.id),
  );

  return (
    <>
      {realtimeUrl && sealedWhQuery && sealedAssocQuery && (
        <FlowPortRealtimeProvider realtimeUrl={realtimeUrl}>
          <LiveWarehousesSync
            key={orgId}
            organizationId={orgId}
            sealedWarehousesQuery={sealedWhQuery}
            sealedAssociationsQuery={sealedAssocQuery}
            onSync={handleLiveSync}
            onStatusChange={handleStatusChange}
          />
        </FlowPortRealtimeProvider>
      )}

      <PageHeader
        title="Warehouses"
        subtitle={`Manage facilities, configured capacity, and product associations for ${orgName}.`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <RealtimeStatusPill status={rtStatus} hasBeenLive={rtHasBeenLive} />
            <Button
              variant="outline"
              size="sm"
              onClick={() => void Promise.all([loadWarehouses(), loadRealtimeSeal()])}
              disabled={refreshing}
            >
              <RefreshCw className={cn('mr-1.5 h-3.5 w-3.5', refreshing && 'animate-spin')} />
              Refresh
            </Button>
            {canCreate && (
              <Button
                onClick={() => {
                  setEditingWarehouse(null);
                  setFormOpen(true);
                }}
              >
                <Plus className="mr-2 h-4 w-4" />
                Add Warehouse
              </Button>
            )}
          </div>
        }
      />

      {/* Warehouse Overview KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard label="Total Warehouses" value={String(summary.total)} icon={WarehouseIcon} accent="blue" />
        <KpiCard label="Active Warehouses" value={String(summary.active)} icon={CheckCircle2} accent="emerald" />
        <KpiCard label="Under Maintenance" value={String(summary.maintenance)} icon={Wrench} accent="amber" />
        <KpiCard label="Inactive Warehouses" value={String(summary.inactive)} icon={PowerOff} accent="red" />
      </div>

      {/* Filters */}
      <Card className="mt-6">
        <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
          <div className="relative flex-1 sm:max-w-xs">
            <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search by code, name, or city…"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="pl-8"
            />
          </div>
          <Select
            value={statusFilter}
            onValueChange={(v) => {
              setStatusFilter(v);
              setPage(1);
            }}
          >
            <SelectTrigger className="w-full sm:w-[180px]">
              <SelectValue placeholder="All statuses" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Statuses</SelectItem>
              {WAREHOUSE_STATUSES.map((s) => (
                <SelectItem key={s} value={s}>
                  {s}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      {/* Warehouse Cards Grid */}
      <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {loading ? (
          Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-48 rounded-xl" />)
        ) : displayedWarehouses.length === 0 ? (
          <Card className="md:col-span-2 xl:col-span-3">
            <CardContent className="flex flex-col items-center justify-center py-12 text-center">
              <WarehouseIcon className="h-10 w-10 text-muted-foreground/60" />
              <p className="mt-3 text-sm font-medium">No warehouses found</p>
              <p className="mt-1 max-w-md text-xs text-muted-foreground">
                {canCreate
                  ? 'Create your first warehouse facility to configure capacity and associate products.'
                  : 'No authorized warehouses match your current filters or assignment.'}
              </p>
              {canCreate && (
                <Button
                  className="mt-4"
                  size="sm"
                  onClick={() => {
                    setEditingWarehouse(null);
                    setFormOpen(true);
                  }}
                >
                  <Plus className="mr-1.5 h-4 w-4" />
                  Create Warehouse
                </Button>
              )}
            </CardContent>
          </Card>
        ) : (
          displayedWarehouses.map((w) => (
            <Card
              key={w.id}
              className="cursor-pointer transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-primary/10"
              onClick={() => setSelectedId(w.id)}
            >
              <CardContent className="p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                      <WarehouseIcon className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{w.code}</p>
                      <p className="truncate text-xs text-muted-foreground">{w.name}</p>
                    </div>
                  </div>
                  <StatusBadge status={w.status} />
                </div>

                <p className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground">
                  <MapPin className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">
                    {w.city}
                    {w.state ? `, ${w.state}` : ''} · {w.country}
                  </span>
                </p>

                <div className="mt-4 grid grid-cols-2 gap-3 border-t border-border/60 pt-3">
                  <div>
                    <p className="text-[11px] text-muted-foreground">Configured Capacity</p>
                    <p className="mt-0.5 text-sm font-semibold tabular-nums">
                      {w.capacity !== null
                        ? `${w.capacity.toLocaleString()} ${w.capacityUnit ?? ''}`.trim()
                        : 'Not configured'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-muted-foreground">Associated Products</p>
                    <p className="mt-0.5 flex items-center gap-1.5 text-sm font-semibold tabular-nums">
                      <Boxes className="h-3.5 w-3.5 text-primary" />
                      {w.productCount} {w.productCount === 1 ? 'type' : 'types'}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>

      {/* Pagination */}
      {computedTotalPages > 1 && (
        <div className="mt-6 flex items-center justify-between">
          <p className="text-xs text-muted-foreground">
            Page {page} of {computedTotalPages}
          </p>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= computedTotalPages}
              onClick={() => setPage((p) => Math.min(computedTotalPages, p + 1))}
            >
              Next
            </Button>
          </div>
        </div>
      )}

      {/* Optional Stored Coordinates Preview + Live Org Activity */}
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <WarehouseMapPreview
          warehouses={displayedWarehouses}
          onSelect={(id) => setSelectedId(id)}
        />
        {orgId && <OrganizationActivityFeed organizationId={orgId} organizationName={orgName} />}
      </div>

      {/* Warehouse Detail Dialog */}
      <Dialog open={!!selectedWarehouse} onOpenChange={(v) => !v && setSelectedId(null)}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          {selectedWarehouse && (
            <>
              <DialogHeader>
                <DialogTitle className="flex flex-wrap items-center gap-2.5">
                  <span>
                    {selectedWarehouse.code} — {selectedWarehouse.name}
                  </span>
                  <StatusBadge status={selectedWarehouse.status} />
                </DialogTitle>
                <DialogDescription>
                  {selectedWarehouse.address}, {selectedWarehouse.city}
                  {selectedWarehouse.state ? `, ${selectedWarehouse.state}` : ''},{' '}
                  {selectedWarehouse.country}
                  {selectedWarehouse.postalCode ? ` (${selectedWarehouse.postalCode})` : ''}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4">
                {selectedWarehouse.description && (
                  <p className="text-sm text-muted-foreground">{selectedWarehouse.description}</p>
                )}

                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="rounded-lg border border-border/60 bg-elevated p-3">
                    <p className="text-[11px] text-muted-foreground">Configured Capacity</p>
                    <p className="mt-1 text-sm font-semibold tabular-nums">
                      {selectedWarehouse.capacity !== null
                        ? `${selectedWarehouse.capacity.toLocaleString()} ${selectedWarehouse.capacityUnit ?? ''}`.trim()
                        : 'Not configured'}
                    </p>
                  </div>
                  <div className="rounded-lg border border-border/60 bg-elevated p-3">
                    <p className="text-[11px] text-muted-foreground">Coordinates</p>
                    <p className="mt-1 text-sm font-semibold tabular-nums">
                      {selectedWarehouse.latitude !== null && selectedWarehouse.longitude !== null
                        ? `${Number(selectedWarehouse.latitude).toFixed(4)}, ${Number(selectedWarehouse.longitude).toFixed(4)}`
                        : 'Not set'}
                    </p>
                  </div>
                  <div className="rounded-lg border border-border/60 bg-elevated p-3">
                    <p className="text-[11px] text-muted-foreground">Last Updated</p>
                    <p className="mt-1 text-xs font-medium">
                      {new Date(selectedWarehouse.updatedAt).toLocaleString()}
                    </p>
                  </div>
                </div>

                {detailManagers.length > 0 && (
                  <div>
                    <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Assigned Personnel
                    </h4>
                    <div className="flex flex-wrap gap-2">
                      {detailManagers.map((m) => (
                        <Badge key={m.userId} variant="outline" className="text-xs">
                          {m.name}
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Assigned Product Types ({detailProducts.length})
                    </h4>
                  </div>

                  {canManageProducts && (
                    <div className="mb-3 flex gap-2">
                      <Select value={selectedProductId} onValueChange={setSelectedProductId}>
                        <SelectTrigger className="flex-1">
                          <SelectValue placeholder="Select product to assign…" />
                        </SelectTrigger>
                        <SelectContent>
                          {assignableProductOptions.length === 0 ? (
                            <SelectItem value="__none" disabled>
                              All organization products assigned
                            </SelectItem>
                          ) : (
                            assignableProductOptions.map((p) => (
                              <SelectItem key={p.id} value={p.id}>
                                {p.sku} — {p.name}
                              </SelectItem>
                            ))
                          )}
                        </SelectContent>
                      </Select>
                      <Button
                        type="button"
                        size="sm"
                        disabled={!selectedProductId || selectedProductId === '__none' || assigningProduct}
                        onClick={() => void handleAssignProduct()}
                      >
                        <Plus className="mr-1.5 h-3.5 w-3.5" />
                        Assign
                      </Button>
                    </div>
                  )}

                  {detailProducts.length === 0 ? (
                    <p className="rounded-lg border border-dashed border-border/60 py-4 text-center text-xs text-muted-foreground">
                      No products assigned to this warehouse yet.
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {detailProducts.map((p) => (
                        <li
                          key={p.id}
                          className="flex items-center justify-between rounded-lg border border-border/60 px-3 py-2 text-sm"
                        >
                          <div>
                            <span className="font-medium">{p.sku}</span>
                            <span className="mx-1.5 text-muted-foreground">·</span>
                            <span>{p.name}</span>
                            <span className="ml-2 text-xs text-muted-foreground">({p.category})</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <StatusBadge status={p.status} />
                            {canManageProducts && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 text-muted-foreground hover:text-red-500"
                                onClick={() => void handleUnassignProduct(p.id)}
                                title="Unassign product"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            )}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {(canUpdate || canDeactivate) && (
                  <div className="flex flex-wrap justify-end gap-2 border-t border-border/60 pt-4">
                    {canUpdate && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setEditingWarehouse(selectedWarehouse);
                          setFormOpen(true);
                        }}
                      >
                        <Edit className="mr-1.5 h-3.5 w-3.5" />
                        Edit Warehouse
                      </Button>
                    )}
                    {canDeactivate && selectedWarehouse.status !== 'INACTIVE' && (
                      <Button
                        variant="destructive"
                        size="sm"
                        onClick={() => setConfirmDeactivate(selectedWarehouse)}
                      >
                        <PowerOff className="mr-1.5 h-3.5 w-3.5" />
                        Deactivate
                      </Button>
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Create / Edit Dialog */}
      <WarehouseFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        warehouse={editingWarehouse}
        assignableMembers={assignableMembers}
        canAssignManagers={canAssignManagers}
        onSaved={async () => {
          await loadWarehouses();
          if (selectedId) await loadWarehouseDetail(selectedId);
        }}
      />

      {/* Deactivate Confirmation */}
      <AlertDialog
        open={!!confirmDeactivate}
        onOpenChange={(v) => !v && setConfirmDeactivate(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Deactivate Warehouse?</AlertDialogTitle>
            <AlertDialogDescription>
              This will mark {confirmDeactivate?.code} ({confirmDeactivate?.name}) as INACTIVE.
              Historical records and associations will be preserved.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => confirmDeactivate && void handleDeactivate(confirmDeactivate)}
            >
              Confirm Deactivate
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
