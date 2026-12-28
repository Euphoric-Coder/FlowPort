'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { SealedLiveQuery } from '@neon/realtime/client';
import { useLiveQuery } from '@neon/realtime-react';
import {
  Archive,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Edit,
  Eye,
  Package,
  Plus,
  PowerOff,
  RefreshCw,
  Search,
  Warehouse,
  X,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/layout/page-header';
import {
  ProductFormDialog,
  type ProductDimensions,
  type ProductItem,
  type ProductWarehouseRef,
} from '@/components/products/product-form-dialog';
import { FlowPortRealtimeProvider } from '@/components/realtime-provider';
import { KpiCard } from '@/components/shared/kpi-card';
import { useAuthSession } from '@/components/shared/session-context';
import { StatusBadge } from '@/components/shared/status-badge';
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
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { hasPermission } from '@/lib/permissions';
import { cn } from '@/lib/utils';
import { PRODUCT_CATEGORIES, PRODUCT_STATUSES } from '@/lib/validations';

interface LiveProductRow {
  id: string;
  organization_id: string;
  owner_user_id: string | null;
  sku: string;
  name: string;
  description: string | null;
  category: string;
  brand: string | null;
  unit_price: string | null;
  currency: string;
  weight: string | null;
  dimensions: ProductDimensions | null;
  status: 'ACTIVE' | 'INACTIVE' | 'DISCONTINUED';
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

interface RealtimeSealResponse {
  success: boolean;
  organizationId?: string;
  realtimeUrl?: string;
  sealedProductsQuery?: SealedLiveQuery<LiveProductRow>;
  sealedAssociationsQuery?: SealedLiveQuery<LiveAssociationRow>;
}

const PAGE_LIMIT = 15;

function formatCurrency(price: string | null, currency: string) {
  if (price === null || price === undefined || price === '') return '—';
  const num = Number(price);
  if (!Number.isFinite(num)) return `${currency} ${price}`;
  try {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: currency || 'INR',
      maximumFractionDigits: 2,
    }).format(num);
  } catch {
    return `${currency} ${num.toFixed(2)}`;
  }
}

function LiveProductsSync({
  organizationId,
  sealedProductsQuery,
  sealedAssociationsQuery,
  onSync,
  onStatusChange,
}: {
  organizationId: string;
  sealedProductsQuery: SealedLiveQuery<LiveProductRow>;
  sealedAssociationsQuery: SealedLiveQuery<LiveAssociationRow>;
  onSync: (
    rows: readonly LiveProductRow[],
    assocRows: readonly LiveAssociationRow[],
  ) => void;
  onStatusChange: (status: string, hasBeenLive: boolean) => void;
}) {
  const hasBeenLiveRef = useRef(false);

  const refreshProducts = useCallback(async () => {
    const res = await fetch(
      `/api/realtime/products?organizationId=${encodeURIComponent(organizationId)}`,
      { cache: 'no-store' },
    );
    if (!res.ok) throw new Error('Product subscription renewal failed');
    const payload = (await res.json()) as RealtimeSealResponse;
    if (!payload.sealedProductsQuery) throw new Error('Missing sealed query');
    return payload.sealedProductsQuery;
  }, [organizationId]);

  const refreshAssociations = useCallback(async () => {
    const res = await fetch(
      `/api/realtime/products?organizationId=${encodeURIComponent(organizationId)}`,
      { cache: 'no-store' },
    );
    if (!res.ok) throw new Error('Association subscription renewal failed');
    const payload = (await res.json()) as RealtimeSealResponse;
    if (!payload.sealedAssociationsQuery) throw new Error('Missing sealed query');
    return payload.sealedAssociationsQuery;
  }, [organizationId]);

  const prodSub = useLiveQuery(sealedProductsQuery, {
    refreshQuery: refreshProducts,
  });

  const assocSub = useLiveQuery(sealedAssociationsQuery, {
    refreshQuery: refreshAssociations,
  });

  useEffect(() => {
    if (prodSub.status === 'live') {
      hasBeenLiveRef.current = true;
    }
    onStatusChange(prodSub.status, hasBeenLiveRef.current);
  }, [prodSub.status, onStatusChange]);

  useEffect(() => {
    if (prodSub.status === 'live' && prodSub.data) {
      onSync(prodSub.data, assocSub.data ?? []);
    }
  }, [prodSub.status, prodSub.data, assocSub.data, onSync]);

  return null;
}

export function ProductsClient() {
  const { activeMembership, effectiveRole, user } = useAuthSession();
  const orgId = activeMembership?.organizationId ?? '';
  const orgName = activeMembership?.organizationName ?? 'Organization';

  const canView = hasPermission(effectiveRole, 'products:view', user.isPlatformAdmin);
  const canCreate = hasPermission(effectiveRole, 'products:create', user.isPlatformAdmin);
  const canUpdate = hasPermission(effectiveRole, 'products:update', user.isPlatformAdmin);
  const canDeactivate = hasPermission(
    effectiveRole,
    'products:deactivate',
    user.isPlatformAdmin,
  );
  const canManageAssociations = hasPermission(
    effectiveRole,
    'warehouse_products:manage',
    user.isPlatformAdmin,
  );

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [summary, setSummary] = useState({
    total: 0,
    active: 0,
    inactive: 0,
    discontinued: 0,
  });
  const [availableWarehouses, setAvailableWarehouses] = useState<ProductWarehouseRef[]>([]);

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<ProductItem | null>(null);
  const [detailProduct, setDetailProduct] = useState<ProductItem | null>(null);
  const [deactivatingProduct, setDeactivatingProduct] = useState<ProductItem | null>(null);
  const [deactivating, setDeactivating] = useState(false);
  const [togglingWhId, setTogglingWhId] = useState<string | null>(null);

  const [realtimeConfig, setRealtimeConfig] = useState<{
    realtimeUrl: string;
    sealedProductsQuery: SealedLiveQuery<LiveProductRow>;
    sealedAssociationsQuery: SealedLiveQuery<LiveAssociationRow>;
  } | null>(null);
  const [realtimeStatus, setRealtimeStatus] = useState<string>('connecting');
  const [hasBeenLive, setHasBeenLive] = useState(false);
  const [liveAvailable, setLiveAvailable] = useState(true);

  const availableWarehousesRef = useRef<ProductWarehouseRef[]>([]);
  availableWarehousesRef.current = availableWarehouses;

  const filtersRef = useRef({ search, categoryFilter, statusFilter, page });
  filtersRef.current = { search, categoryFilter, statusFilter, page };

  const loadProducts = useCallback(
    async (silent = false) => {
      if (!orgId || !canView) {
        setLoading(false);
        return;
      }

      if (silent) setRefreshing(true);
      else setLoading(true);

      try {
        const params = new URLSearchParams({
          page: String(page),
          limit: String(PAGE_LIMIT),
        });
        if (search.trim()) params.set('search', search.trim());
        if (categoryFilter !== 'ALL') params.set('category', categoryFilter);
        if (statusFilter !== 'ALL') params.set('status', statusFilter);

        const res = await fetch(`/api/products?${params.toString()}`, {
          cache: 'no-store',
        });
        const data = await res.json();
        if (!res.ok) {
          toast.error(data.error || 'Failed to load products');
          return;
        }

        const loaded: ProductItem[] = data.products ?? [];
        setProducts(loaded);
        setSummary(
          data.summary ?? { total: 0, active: 0, inactive: 0, discontinued: 0 },
        );
        setAvailableWarehouses(data.availableWarehouses ?? []);
        setTotalCount(data.pagination?.totalCount ?? loaded.length);
        setTotalPages(data.pagination?.totalPages ?? 1);

        setDetailProduct((prev) =>
          prev ? loaded.find((item) => item.id === prev.id) ?? prev : null,
        );
      } catch {
        toast.error('Failed to load products');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [orgId, canView, page, search, categoryFilter, statusFilter],
  );

  // Clear state cleanly when organization changes
  useEffect(() => {
    setProducts([]);
    setSummary({ total: 0, active: 0, inactive: 0, discontinued: 0 });
    setAvailableWarehouses([]);
    setDetailProduct(null);
    setRealtimeConfig(null);
    setPage(1);
  }, [orgId]);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  // Initialize Neon Realtime sealed live query
  useEffect(() => {
    if (!orgId || !canView) return;
    let cancelled = false;
    setRealtimeStatus('connecting');
    setHasBeenLive(false);

    fetch(`/api/realtime/products?organizationId=${encodeURIComponent(orgId)}`, {
      cache: 'no-store',
    })
      .then(async (res) => {
        if (!res.ok) throw new Error('unavailable');
        return (await res.json()) as RealtimeSealResponse;
      })
      .then((payload) => {
        if (
          cancelled ||
          !payload.success ||
          !payload.realtimeUrl ||
          !payload.sealedProductsQuery ||
          !payload.sealedAssociationsQuery
        ) {
          setLiveAvailable(false);
          setRealtimeStatus('unavailable');
          return;
        }
        setLiveAvailable(true);
        setRealtimeConfig({
          realtimeUrl: payload.realtimeUrl,
          sealedProductsQuery: payload.sealedProductsQuery,
          sealedAssociationsQuery: payload.sealedAssociationsQuery,
        });
      })
      .catch(() => {
        if (!cancelled) {
          setLiveAvailable(false);
          setRealtimeStatus('unavailable');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [orgId, canView]);

  const handleLiveSync = useCallback(
    (rows: readonly LiveProductRow[], assocRows: readonly LiveAssociationRow[]) => {
      const whLookup = new Map<string, ProductWarehouseRef>();
      for (const w of availableWarehousesRef.current) {
        whLookup.set(w.id, w);
      }

      const warehousesByProduct = new Map<string, ProductWarehouseRef[]>();
      for (const assoc of assocRows) {
        const list = warehousesByProduct.get(assoc.product_id) ?? [];
        const wh = whLookup.get(assoc.warehouse_id);
        if (wh && !list.some((existing) => existing.id === wh.id)) {
          list.push(wh);
        }
        warehousesByProduct.set(assoc.product_id, list);
      }

      const nextSummary = { total: 0, active: 0, inactive: 0, discontinued: 0 };
      const allMapped: ProductItem[] = rows.map((row) => {
        nextSummary.total += 1;
        if (row.status === 'ACTIVE') nextSummary.active += 1;
        if (row.status === 'INACTIVE') nextSummary.inactive += 1;
        if (row.status === 'DISCONTINUED') nextSummary.discontinued += 1;

        return {
          id: row.id,
          organizationId: row.organization_id,
          ownerUserId: row.owner_user_id,
          sku: row.sku,
          name: row.name,
          description: row.description,
          category: row.category,
          brand: row.brand,
          unitPrice: row.unit_price !== null ? String(row.unit_price) : null,
          currency: row.currency,
          weight: row.weight !== null ? String(row.weight) : null,
          dimensions: row.dimensions ?? null,
          status: row.status,
          createdAt:
            row.created_at instanceof Date
              ? row.created_at.toISOString()
              : String(row.created_at),
          updatedAt:
            row.updated_at instanceof Date
              ? row.updated_at.toISOString()
              : String(row.updated_at),
          associatedWarehouses: warehousesByProduct.get(row.id) ?? [],
        };
      });

      setSummary(nextSummary);

      const { search: q, categoryFilter: cat, statusFilter: st, page: curPage } =
        filtersRef.current;
      const needle = q.trim().toLowerCase();

      const filtered = allMapped.filter((item) => {
        if (cat !== 'ALL' && item.category !== cat) return false;
        if (st !== 'ALL' && item.status !== st) return false;
        if (
          needle &&
          !item.name.toLowerCase().includes(needle) &&
          !item.sku.toLowerCase().includes(needle)
        ) {
          return false;
        }
        return true;
      });

      const computedTotalPages = Math.max(1, Math.ceil(filtered.length / PAGE_LIMIT));
      const safePage = Math.min(curPage, computedTotalPages);
      const start = (safePage - 1) * PAGE_LIMIT;
      const pageItems = filtered.slice(start, start + PAGE_LIMIT);

      setProducts(pageItems);
      setTotalCount(filtered.length);
      setTotalPages(computedTotalPages);

      setDetailProduct((prev) =>
        prev ? allMapped.find((item) => item.id === prev.id) ?? prev : null,
      );
    },
    [],
  );

  const handleStatusChange = useCallback((status: string, beenLive: boolean) => {
    setRealtimeStatus(status);
    setHasBeenLive(beenLive);
  }, []);

  const liveBadge = useMemo(() => {
    if (!liveAvailable || realtimeStatus === 'unavailable' || realtimeStatus === 'error') {
      return {
        label: 'Connection unavailable',
        dotClass: 'bg-amber-500',
        badgeClass: 'border-amber-500/40 text-amber-500',
      };
    }
    if (realtimeStatus === 'live') {
      return {
        label: 'Live',
        dotClass: 'bg-emerald-500 animate-pulse',
        badgeClass: 'border-emerald-500/40 text-emerald-500',
      };
    }
    if (hasBeenLive) {
      return {
        label: 'Reconnecting',
        dotClass: 'bg-amber-500 animate-pulse',
        badgeClass: 'border-amber-500/40 text-amber-500',
      };
    }
    return {
      label: 'Connecting',
      dotClass: 'bg-blue-500 animate-pulse',
      badgeClass: 'border-blue-500/40 text-blue-500',
    };
  }, [liveAvailable, realtimeStatus, hasBeenLive]);

  const handleDeactivate = async () => {
    if (!deactivatingProduct) return;
    setDeactivating(true);
    try {
      const res = await fetch(`/api/products/${deactivatingProduct.id}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || 'Failed to deactivate product');
        return;
      }
      toast.success(`${deactivatingProduct.name} marked INACTIVE`);
      setDeactivatingProduct(null);
      if (detailProduct?.id === deactivatingProduct.id) {
        setDetailProduct(data.product ?? null);
      }
      await loadProducts(true);
    } catch {
      toast.error('Network error while deactivating product');
    } finally {
      setDeactivating(false);
    }
  };

  const handleToggleWarehouseAssociation = async (
    product: ProductItem,
    warehouseId: string,
    shouldAssign: boolean,
  ) => {
    setTogglingWhId(warehouseId);
    try {
      const res = await fetch(`/api/warehouses/${warehouseId}/products`, {
        method: shouldAssign ? 'POST' : 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId: product.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || 'Failed to update warehouse association');
        return;
      }
      toast.success(
        shouldAssign ? 'Assigned warehouse to product' : 'Removed warehouse association',
      );
      await loadProducts(true);
    } catch {
      toast.error('Failed to update warehouse association');
    } finally {
      setTogglingWhId(null);
    }
  };

  if (!canView) {
    return (
      <Card>
        <CardContent className="py-12 text-center text-sm text-muted-foreground">
          You do not have permission to view the product catalog for {orgName}.
        </CardContent>
      </Card>
    );
  }

  return (
    <>
      {realtimeConfig && (
        <FlowPortRealtimeProvider
          key={orgId}
          realtimeUrl={realtimeConfig.realtimeUrl}
        >
          <LiveProductsSync
            organizationId={orgId}
            sealedProductsQuery={realtimeConfig.sealedProductsQuery}
            sealedAssociationsQuery={realtimeConfig.sealedAssociationsQuery}
            onSync={handleLiveSync}
            onStatusChange={handleStatusChange}
          />
        </FlowPortRealtimeProvider>
      )}

      <PageHeader
        title="Product Catalog"
        subtitle={
          effectiveRole === 'MERCHANT'
            ? `Your merchant SKUs and assigned handling warehouses in ${orgName}`
            : `Persistent product SKUs and warehouse handling catalog for ${orgName}`
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline" className={cn('gap-1.5', liveBadge.badgeClass)}>
              <span className={cn('h-2 w-2 rounded-full', liveBadge.dotClass)} />
              {liveBadge.label}
            </Badge>
            <Button
              variant="outline"
              size="sm"
              onClick={() => loadProducts(true)}
              disabled={refreshing}
            >
              <RefreshCw
                className={cn('mr-1.5 h-3.5 w-3.5', refreshing && 'animate-spin')}
              />
              Refresh
            </Button>
            {canCreate && (
              <Button
                size="sm"
                onClick={() => {
                  setEditingProduct(null);
                  setFormOpen(true);
                }}
              >
                <Plus className="mr-1.5 h-4 w-4" />
                Add Product
              </Button>
            )}
          </div>
        }
      />

      {/* Overview KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Total Products"
          value={String(summary.total)}
          icon={Package}
          accent="blue"
        />
        <KpiCard
          label="Active Products"
          value={String(summary.active)}
          icon={CheckCircle2}
          accent="emerald"
        />
        <KpiCard
          label="Inactive"
          value={String(summary.inactive)}
          icon={Archive}
          accent="amber"
        />
        <KpiCard
          label="Discontinued"
          value={String(summary.discontinued)}
          icon={XCircle}
          accent="red"
        />
      </div>

      {/* Filters & Catalog Table */}
      <Card className="mt-6">
        <CardContent className="pt-6">
          <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center">
            <div className="relative flex-1 md:max-w-xs">
              <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search SKU or product name…"
                className="pl-8"
              />
            </div>

            <div className="flex flex-1 flex-wrap items-center gap-2">
              <Select
                value={categoryFilter}
                onValueChange={(val) => {
                  setCategoryFilter(val);
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-[160px]">
                  <SelectValue placeholder="Category" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All Categories</SelectItem>
                  {PRODUCT_CATEGORIES.map((cat) => (
                    <SelectItem key={cat} value={cat}>
                      {cat}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select
                value={statusFilter}
                onValueChange={(val) => {
                  setStatusFilter(val);
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-[155px]">
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All Statuses</SelectItem>
                  {PRODUCT_STATUSES.map((s) => (
                    <SelectItem key={s} value={s}>
                      {s}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {(search || categoryFilter !== 'ALL' || statusFilter !== 'ALL') && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setSearch('');
                    setCategoryFilter('ALL');
                    setStatusFilter('ALL');
                    setPage(1);
                  }}
                >
                  <X className="mr-1 h-3.5 w-3.5" />
                  Clear
                </Button>
              )}

              <span className="ml-auto text-xs text-muted-foreground">
                {totalCount} product{totalCount === 1 ? '' : 's'}
              </span>
            </div>
          </div>

          {loading ? (
            <div className="space-y-3">
              {Array.from({ length: 5 }).map((_, idx) => (
                <Skeleton key={idx} className="h-12 w-full rounded-md" />
              ))}
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>SKU</TableHead>
                      <TableHead>Product Name</TableHead>
                      <TableHead>Category</TableHead>
                      <TableHead>Brand</TableHead>
                      <TableHead className="text-right">Unit Price</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Associated Warehouses</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {products.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={8}
                          className="h-32 text-center text-sm text-muted-foreground"
                        >
                          {summary.total === 0
                            ? 'No products in your catalog yet.'
                            : 'No products match the current filters.'}
                        </TableCell>
                      </TableRow>
                    ) : (
                      products.map((product) => (
                        <TableRow
                          key={product.id}
                          className="cursor-pointer"
                          onClick={() => setDetailProduct(product)}
                        >
                          <TableCell className="font-mono text-xs font-medium">
                            {product.sku}
                          </TableCell>
                          <TableCell>
                            <div className="font-medium">{product.name}</div>
                            {product.description && (
                              <div className="max-w-[240px] truncate text-xs text-muted-foreground">
                                {product.description}
                              </div>
                            )}
                          </TableCell>
                          <TableCell>{product.category}</TableCell>
                          <TableCell className="text-muted-foreground">
                            {product.brand || '—'}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {formatCurrency(product.unitPrice, product.currency)}
                          </TableCell>
                          <TableCell>
                            <StatusBadge status={product.status} />
                          </TableCell>
                          <TableCell>
                            {product.associatedWarehouses.length === 0 ? (
                              <span className="text-xs text-muted-foreground">
                                Unassigned
                              </span>
                            ) : (
                              <div className="flex flex-wrap gap-1">
                                {product.associatedWarehouses.slice(0, 3).map((w) => (
                                  <Badge
                                    key={w.id}
                                    variant="secondary"
                                    className="font-mono text-[10px]"
                                  >
                                    {w.code}
                                  </Badge>
                                ))}
                                {product.associatedWarehouses.length > 3 && (
                                  <Badge variant="outline" className="text-[10px]">
                                    +{product.associatedWarehouses.length - 3}
                                  </Badge>
                                )}
                              </div>
                            )}
                          </TableCell>
                          <TableCell
                            className="text-right"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="flex justify-end gap-1">
                              <Button
                                size="icon"
                                variant="ghost"
                                title="View product details"
                                onClick={() => setDetailProduct(product)}
                              >
                                <Eye className="h-4 w-4" />
                              </Button>
                              {canUpdate && (
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  title="Edit product"
                                  onClick={() => {
                                    setEditingProduct(product);
                                    setFormOpen(true);
                                  }}
                                >
                                  <Edit className="h-4 w-4" />
                                </Button>
                              )}
                              {canDeactivate && product.status !== 'INACTIVE' && (
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  title="Deactivate product"
                                  className="text-amber-600 hover:text-amber-600"
                                  onClick={() => setDeactivatingProduct(product)}
                                >
                                  <PowerOff className="h-4 w-4" />
                                </Button>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>

              {/* Pagination */}
              {totalPages > 1 && (
                <div className="mt-4 flex items-center justify-between border-t border-border/60 pt-4 text-xs text-muted-foreground">
                  <span>
                    Page {page} of {totalPages}
                  </span>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={page <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                    >
                      <ChevronLeft className="mr-1 h-3.5 w-3.5" />
                      Previous
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={page >= totalPages}
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    >
                      Next
                      <ChevronRight className="ml-1 h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      {/* Product Detail Drawer */}
      <Sheet
        open={Boolean(detailProduct)}
        onOpenChange={(open) => {
          if (!open) setDetailProduct(null);
        }}
      >
        <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
          {detailProduct && (
            <>
              <SheetHeader>
                <div className="flex items-center gap-2">
                  <Badge variant="outline" className="font-mono text-xs">
                    {detailProduct.sku}
                  </Badge>
                  <StatusBadge status={detailProduct.status} />
                </div>
                <SheetTitle className="mt-2">{detailProduct.name}</SheetTitle>
                <SheetDescription>
                  {detailProduct.category}
                  {detailProduct.brand ? ` · ${detailProduct.brand}` : ''}
                </SheetDescription>
              </SheetHeader>

              <div className="mt-6 space-y-5 text-sm">
                <div className="grid grid-cols-2 gap-3 rounded-lg border border-border/70 p-3">
                  <div>
                    <p className="text-xs text-muted-foreground">Unit Price</p>
                    <p className="mt-0.5 font-medium tabular-nums">
                      {formatCurrency(detailProduct.unitPrice, detailProduct.currency)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Weight</p>
                    <p className="mt-0.5 font-medium tabular-nums">
                      {detailProduct.weight ? `${detailProduct.weight} kg` : '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Dimensions</p>
                    <p className="mt-0.5 font-medium tabular-nums">
                      {detailProduct.dimensions
                        ? `${detailProduct.dimensions.length ?? '—'} × ${
                            detailProduct.dimensions.width ?? '—'
                          } × ${detailProduct.dimensions.height ?? '—'} ${
                            detailProduct.dimensions.unit ?? 'cm'
                          }`
                        : '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Last Updated</p>
                    <p className="mt-0.5 text-xs font-medium">
                      {new Date(detailProduct.updatedAt).toLocaleString()}
                    </p>
                  </div>
                </div>

                {detailProduct.description && (
                  <div className="space-y-1">
                    <Label className="text-xs text-muted-foreground">Description</Label>
                    <p className="rounded-lg border border-border/60 bg-muted/30 p-3 text-xs leading-relaxed">
                      {detailProduct.description}
                    </p>
                  </div>
                )}

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      <Warehouse className="h-3.5 w-3.5" />
                      Warehouse Handling Associations
                    </Label>
                    <span className="text-[11px] text-muted-foreground">
                      Catalog assignment only
                    </span>
                  </div>

                  {canManageAssociations ? (
                    availableWarehouses.length === 0 ? (
                      <p className="rounded-lg border border-dashed border-border p-3 text-xs text-muted-foreground">
                        No warehouses available in your scope.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {availableWarehouses.map((wh) => {
                          const assigned = detailProduct.associatedWarehouses.some(
                            (a) => a.id === wh.id,
                          );
                          return (
                            <label
                              key={wh.id}
                              className="flex cursor-pointer items-center justify-between rounded-lg border border-border/60 px-3 py-2.5 text-xs hover:bg-muted/40"
                            >
                              <div className="flex items-center gap-2.5">
                                <Checkbox
                                  checked={assigned}
                                  disabled={togglingWhId === wh.id}
                                  onCheckedChange={(checked) =>
                                    handleToggleWarehouseAssociation(
                                      detailProduct,
                                      wh.id,
                                      checked === true,
                                    )
                                  }
                                />
                                <div>
                                  <p className="font-medium">{wh.name}</p>
                                  <p className="font-mono text-[11px] text-muted-foreground">
                                    {wh.code}
                                  </p>
                                </div>
                              </div>
                              {wh.status && <StatusBadge status={wh.status} />}
                            </label>
                          );
                        })}
                      </div>
                    )
                  ) : detailProduct.associatedWarehouses.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      Not associated with any warehouse yet.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {detailProduct.associatedWarehouses.map((w) => (
                        <div
                          key={w.id}
                          className="flex items-center justify-between rounded-lg border border-border/60 px-3 py-2 text-xs"
                        >
                          <span className="font-medium">{w.name}</span>
                          <Badge variant="secondary" className="font-mono text-[10px]">
                            {w.code}
                          </Badge>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {(canUpdate || (canDeactivate && detailProduct.status !== 'INACTIVE')) && (
                  <div className="flex gap-2 border-t border-border/60 pt-4">
                    {canUpdate && (
                      <Button
                        variant="outline"
                        className="flex-1"
                        onClick={() => {
                          setEditingProduct(detailProduct);
                          setFormOpen(true);
                        }}
                      >
                        <Edit className="mr-1.5 h-3.5 w-3.5" />
                        Edit Product
                      </Button>
                    )}
                    {canDeactivate && detailProduct.status !== 'INACTIVE' && (
                      <Button
                        variant="outline"
                        className="border-amber-500/40 text-amber-600 hover:bg-amber-500/10"
                        onClick={() => setDeactivatingProduct(detailProduct)}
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
        </SheetContent>
      </Sheet>

      {/* Create / Edit Dialog */}
      <ProductFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        product={editingProduct}
        availableWarehouses={availableWarehouses}
        canManageAssociations={canManageAssociations}
        onSaved={() => loadProducts(true)}
      />

      {/* Deactivate Confirmation */}
      <AlertDialog
        open={Boolean(deactivatingProduct)}
        onOpenChange={(open) => {
          if (!open) setDeactivatingProduct(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Deactivate Product?</AlertDialogTitle>
            <AlertDialogDescription>
              This will set <strong>{deactivatingProduct?.name}</strong> (
              {deactivatingProduct?.sku}) to <strong>INACTIVE</strong> while preserving
              historical catalog references and warehouse associations.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deactivating}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeactivate}
              disabled={deactivating}
              className="bg-amber-600 text-white hover:bg-amber-700"
            >
              {deactivating ? 'Deactivating…' : 'Deactivate Product'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
