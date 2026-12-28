'use client';

import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { CURRENCIES, PRODUCT_CATEGORIES, PRODUCT_STATUSES } from '@/lib/validations';

export interface ProductWarehouseRef {
  id: string;
  code: string;
  name: string;
  status?: string;
}

export interface ProductDimensions {
  length?: number;
  width?: number;
  height?: number;
  unit?: 'cm' | 'm' | 'in';
}

export interface ProductItem {
  id: string;
  organizationId: string;
  ownerUserId: string | null;
  sku: string;
  name: string;
  description: string | null;
  category: string;
  brand: string | null;
  unitPrice: string | null;
  currency: string;
  weight: string | null;
  dimensions: ProductDimensions | null;
  status: 'ACTIVE' | 'INACTIVE' | 'DISCONTINUED';
  createdAt: string;
  updatedAt: string;
  associatedWarehouses: ProductWarehouseRef[];
}

export function ProductFormDialog({
  open,
  onOpenChange,
  product,
  availableWarehouses,
  canManageAssociations,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  product: ProductItem | null;
  availableWarehouses: ProductWarehouseRef[];
  canManageAssociations: boolean;
  onSaved: () => Promise<void> | void;
}) {
  const isEdit = Boolean(product);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [sku, setSku] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<string>(PRODUCT_CATEGORIES[0]);
  const [brand, setBrand] = useState('');
  const [unitPrice, setUnitPrice] = useState('');
  const [currency, setCurrency] = useState<string>('INR');
  const [weight, setWeight] = useState('');
  const [dimLength, setDimLength] = useState('');
  const [dimWidth, setDimWidth] = useState('');
  const [dimHeight, setDimHeight] = useState('');
  const [dimUnit, setDimUnit] = useState<'cm' | 'm' | 'in'>('cm');
  const [status, setStatus] = useState<'ACTIVE' | 'INACTIVE' | 'DISCONTINUED'>('ACTIVE');
  const [selectedWarehouses, setSelectedWarehouses] = useState<string[]>([]);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (product) {
      setSku(product.sku);
      setName(product.name);
      setDescription(product.description ?? '');
      setCategory(product.category);
      setBrand(product.brand ?? '');
      setUnitPrice(product.unitPrice !== null && product.unitPrice !== undefined ? String(product.unitPrice) : '');
      setCurrency(product.currency || 'INR');
      setWeight(product.weight !== null && product.weight !== undefined ? String(product.weight) : '');
      setDimLength(
        product.dimensions?.length !== undefined ? String(product.dimensions.length) : '',
      );
      setDimWidth(
        product.dimensions?.width !== undefined ? String(product.dimensions.width) : '',
      );
      setDimHeight(
        product.dimensions?.height !== undefined ? String(product.dimensions.height) : '',
      );
      setDimUnit(product.dimensions?.unit ?? 'cm');
      setStatus(product.status);
      setSelectedWarehouses(product.associatedWarehouses.map((w) => w.id));
    } else {
      setSku('');
      setName('');
      setDescription('');
      setCategory(PRODUCT_CATEGORIES[0]);
      setBrand('');
      setUnitPrice('');
      setCurrency('INR');
      setWeight('');
      setDimLength('');
      setDimWidth('');
      setDimHeight('');
      setDimUnit('cm');
      setStatus('ACTIVE');
      setSelectedWarehouses([]);
    }
  }, [open, product]);

  const toggleWarehouse = (warehouseId: string, checked: boolean) => {
    setSelectedWarehouses((prev) =>
      checked
        ? Array.from(new Set([...prev, warehouseId]))
        : prev.filter((id) => id !== warehouseId),
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    const hasDimensions =
      dimLength.trim() !== '' || dimWidth.trim() !== '' || dimHeight.trim() !== '';

    const dimensionsPayload = hasDimensions
      ? {
          ...(dimLength.trim() !== '' ? { length: Number(dimLength) } : {}),
          ...(dimWidth.trim() !== '' ? { width: Number(dimWidth) } : {}),
          ...(dimHeight.trim() !== '' ? { height: Number(dimHeight) } : {}),
          unit: dimUnit,
        }
      : null;

    const payload: Record<string, unknown> = {
      sku: sku.trim().toUpperCase(),
      name: name.trim(),
      description: description.trim() || null,
      category,
      brand: brand.trim() || null,
      unitPrice: unitPrice.trim() === '' ? null : Number(unitPrice),
      currency,
      weight: weight.trim() === '' ? null : Number(weight),
      dimensions: dimensionsPayload,
      status,
    };

    if (canManageAssociations) {
      payload.warehouseIds = selectedWarehouses;
    }

    try {
      const endpoint = isEdit && product ? `/api/products/${product.id}` : '/api/products';
      const method = isEdit ? 'PATCH' : 'POST';

      const res = await fetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to save product');
        return;
      }

      toast.success(isEdit ? 'Product updated' : 'Product created');
      onOpenChange(false);
      await onSaved();
    } catch {
      setError('Network error while saving product');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[620px]">
        <DialogHeader>
          <DialogTitle>{isEdit ? 'Edit Product' : 'Create Product'}</DialogTitle>
          <DialogDescription>
            {isEdit
              ? 'Update catalog attributes, pricing metadata, and warehouse handling assignments.'
              : 'Add a persistent product definition to your active organization catalog.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {error}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="prod-sku">SKU *</Label>
              <Input
                id="prod-sku"
                value={sku}
                onChange={(e) => setSku(e.target.value.toUpperCase())}
                placeholder="FP-EL-1042"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="prod-name">Product Name *</Label>
              <Input
                id="prod-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Industrial Smart Sensor"
                required
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="prod-category">Category *</Label>
              <Select value={category} onValueChange={setCategory}>
                <SelectTrigger id="prod-category">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PRODUCT_CATEGORIES.map((cat) => (
                    <SelectItem key={cat} value={cat}>
                      {cat}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="prod-brand">Brand</Label>
              <Input
                id="prod-brand"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="FlowSense"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="prod-status">Status *</Label>
              <Select
                value={status}
                onValueChange={(v) => setStatus(v as 'ACTIVE' | 'INACTIVE' | 'DISCONTINUED')}
              >
                <SelectTrigger id="prod-status">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PRODUCT_STATUSES.map((s) => (
                    <SelectItem key={s} value={s}>
                      {s}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="prod-price">Unit Price</Label>
              <Input
                id="prod-price"
                type="number"
                min="0"
                step="0.01"
                value={unitPrice}
                onChange={(e) => setUnitPrice(e.target.value)}
                placeholder="2499.00"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="prod-currency">Currency</Label>
              <Select value={currency} onValueChange={setCurrency}>
                <SelectTrigger id="prod-currency">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CURRENCIES.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="prod-weight">Weight (kg)</Label>
              <Input
                id="prod-weight"
                type="number"
                min="0"
                step="0.001"
                value={weight}
                onChange={(e) => setWeight(e.target.value)}
                placeholder="1.45"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Dimensions (Optional)</Label>
            <div className="grid grid-cols-4 gap-2">
              <Input
                type="number"
                min="0"
                step="0.1"
                value={dimLength}
                onChange={(e) => setDimLength(e.target.value)}
                placeholder="Length"
              />
              <Input
                type="number"
                min="0"
                step="0.1"
                value={dimWidth}
                onChange={(e) => setDimWidth(e.target.value)}
                placeholder="Width"
              />
              <Input
                type="number"
                min="0"
                step="0.1"
                value={dimHeight}
                onChange={(e) => setDimHeight(e.target.value)}
                placeholder="Height"
              />
              <Select value={dimUnit} onValueChange={(v) => setDimUnit(v as 'cm' | 'm' | 'in')}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="cm">cm</SelectItem>
                  <SelectItem value="m">m</SelectItem>
                  <SelectItem value="in">in</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="prod-desc">Description</Label>
            <Textarea
              id="prod-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Packaging notes, handling requirements, or catalog specification..."
              rows={2}
            />
          </div>

          {canManageAssociations && (
            <div className="space-y-2 rounded-lg border border-border/70 p-3">
              <Label className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Associated Handling Warehouses (No stock balances in V3)
              </Label>
              {availableWarehouses.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No warehouses available in your scope yet.
                </p>
              ) : (
                <div className="grid max-h-36 gap-2 overflow-y-auto sm:grid-cols-2">
                  {availableWarehouses.map((wh) => {
                    const checked = selectedWarehouses.includes(wh.id);
                    return (
                      <label
                        key={wh.id}
                        className="flex cursor-pointer items-center gap-2 rounded-md border border-border/50 px-2.5 py-2 text-xs hover:bg-muted/50"
                      >
                        <Checkbox
                          checked={checked}
                          onCheckedChange={(val) => toggleWarehouse(wh.id, val === true)}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="truncate font-medium">{wh.name}</div>
                          <div className="truncate font-mono text-[11px] text-muted-foreground">
                            {wh.code}
                          </div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {isEdit ? 'Save Changes' : 'Create Product'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
