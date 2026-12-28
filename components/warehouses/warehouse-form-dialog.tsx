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
import { ROLE_LABELS, type AppRole } from '@/lib/permissions';
import { CAPACITY_UNITS, WAREHOUSE_STATUSES } from '@/lib/validations';

export interface WarehouseItem {
  id: string;
  organizationId: string;
  code: string;
  name: string;
  description: string | null;
  address: string;
  city: string;
  state: string | null;
  country: string;
  postalCode: string | null;
  latitude: string | null;
  longitude: string | null;
  capacity: number | null;
  capacityUnit: string | null;
  status: 'ACTIVE' | 'INACTIVE' | 'MAINTENANCE';
  createdAt: string;
  updatedAt: string;
  productCount: number;
  assignedManagerIds: string[];
}

export interface AssignableMember {
  userId: string;
  name: string;
  email: string;
  role: string;
}

export function WarehouseFormDialog({
  open,
  onOpenChange,
  warehouse,
  assignableMembers,
  canAssignManagers,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  warehouse: WarehouseItem | null;
  assignableMembers: AssignableMember[];
  canAssignManagers: boolean;
  onSaved: () => Promise<void> | void;
}) {
  const isEdit = Boolean(warehouse);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [stateVal, setStateVal] = useState('');
  const [country, setCountry] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [capacity, setCapacity] = useState('');
  const [capacityUnit, setCapacityUnit] = useState('pallets');
  const [status, setStatus] = useState<'ACTIVE' | 'INACTIVE' | 'MAINTENANCE'>('ACTIVE');
  const [selectedManagers, setSelectedManagers] = useState<string[]>([]);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (warehouse) {
      setCode(warehouse.code);
      setName(warehouse.name);
      setDescription(warehouse.description ?? '');
      setAddress(warehouse.address);
      setCity(warehouse.city);
      setStateVal(warehouse.state ?? '');
      setCountry(warehouse.country);
      setPostalCode(warehouse.postalCode ?? '');
      setLatitude(warehouse.latitude ?? '');
      setLongitude(warehouse.longitude ?? '');
      setCapacity(warehouse.capacity !== null ? String(warehouse.capacity) : '');
      setCapacityUnit(warehouse.capacityUnit ?? 'pallets');
      setStatus(warehouse.status);
      setSelectedManagers(warehouse.assignedManagerIds ?? []);
    } else {
      setCode('');
      setName('');
      setDescription('');
      setAddress('');
      setCity('');
      setStateVal('');
      setCountry('India');
      setPostalCode('');
      setLatitude('');
      setLongitude('');
      setCapacity('');
      setCapacityUnit('pallets');
      setStatus('ACTIVE');
      setSelectedManagers([]);
    }
  }, [open, warehouse]);

  const toggleManager = (userId: string) => {
    setSelectedManagers((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId],
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const payload: Record<string, unknown> = {
        code: code.trim(),
        name: name.trim(),
        description: description.trim() || null,
        address: address.trim(),
        city: city.trim(),
        state: stateVal.trim() || null,
        country: country.trim(),
        postalCode: postalCode.trim() || null,
        latitude: latitude.trim() === '' ? null : Number(latitude),
        longitude: longitude.trim() === '' ? null : Number(longitude),
        capacity: capacity.trim() === '' ? null : Number(capacity),
        capacityUnit: capacity.trim() === '' ? null : capacityUnit,
        status,
      };

      if (canAssignManagers) {
        payload.assignedManagerIds = selectedManagers;
      }

      const url = isEdit ? `/api/warehouses/${warehouse!.id}` : '/api/warehouses';
      const method = isEdit ? 'PATCH' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        setError(data.error || 'Unable to save warehouse');
        return;
      }

      toast.success(isEdit ? 'Warehouse updated' : 'Warehouse created', {
        description: `${data.warehouse.code} — ${data.warehouse.name}`,
      });
      onOpenChange(false);
      await onSaved();
    } catch {
      setError('Network error while saving warehouse');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEdit ? `Edit Warehouse — ${warehouse?.code}` : 'Create Warehouse'}</DialogTitle>
          <DialogDescription>
            {isEdit
              ? 'Update facility details, capacity configuration, and operational status.'
              : 'Register a new warehouse facility in your organization.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-500">
              {error}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="wh-code">Code *</Label>
              <Input
                id="wh-code"
                placeholder="WH-MUM-01"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="wh-name">Warehouse Name *</Label>
              <Input
                id="wh-name"
                placeholder="Mumbai Central Hub"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="wh-address">Street Address *</Label>
            <Input
              id="wh-address"
              placeholder="Plot 42, Logistics Park, Bhiwandi"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              required
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1.5">
              <Label htmlFor="wh-city">City *</Label>
              <Input id="wh-city" placeholder="Mumbai" value={city} onChange={(e) => setCity(e.target.value)} required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="wh-state">State / Region</Label>
              <Input id="wh-state" placeholder="Maharashtra" value={stateVal} onChange={(e) => setStateVal(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="wh-country">Country *</Label>
              <Input id="wh-country" placeholder="India" value={country} onChange={(e) => setCountry(e.target.value)} required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="wh-postal">Postal Code</Label>
              <Input id="wh-postal" placeholder="421302" value={postalCode} onChange={(e) => setPostalCode(e.target.value)} />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="wh-capacity">Configured Capacity</Label>
              <Input
                id="wh-capacity"
                type="number"
                min={0}
                step={1}
                placeholder="Optional (e.g. 2500)"
                value={capacity}
                onChange={(e) => setCapacity(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Capacity Unit</Label>
              <Select value={capacityUnit} onValueChange={setCapacityUnit}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CAPACITY_UNITS.map((u) => (
                    <SelectItem key={u} value={u}>
                      {u}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Status</Label>
              <Select value={status} onValueChange={(v) => setStatus(v as typeof status)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {WAREHOUSE_STATUSES.map((s) => (
                    <SelectItem key={s} value={s}>
                      {s}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="wh-lat">Latitude (optional)</Label>
              <Input
                id="wh-lat"
                type="number"
                step="any"
                min={-90}
                max={90}
                placeholder="-90 to 90"
                value={latitude}
                onChange={(e) => setLatitude(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="wh-lng">Longitude (optional)</Label>
              <Input
                id="wh-lng"
                type="number"
                step="any"
                min={-180}
                max={180}
                placeholder="-180 to 180"
                value={longitude}
                onChange={(e) => setLongitude(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="wh-desc">Description</Label>
            <Textarea
              id="wh-desc"
              rows={2}
              placeholder="Optional notes on dock doors, cold storage, or operating hours"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          {canAssignManagers && assignableMembers.length > 0 && (
            <div className="space-y-2 rounded-lg border border-border/60 p-3">
              <Label className="text-xs uppercase tracking-wide text-muted-foreground">
                Authorized Warehouse Managers / Drivers
              </Label>
              <div className="grid gap-2 sm:grid-cols-2">
                {assignableMembers.map((m) => (
                  <label
                    key={m.userId}
                    className="flex cursor-pointer items-center gap-2 rounded-md border border-border/50 px-2.5 py-2 text-xs hover:bg-accent"
                  >
                    <Checkbox
                      checked={selectedManagers.includes(m.userId)}
                      onCheckedChange={() => toggleManager(m.userId)}
                    />
                    <div className="min-w-0">
                      <p className="truncate font-medium">{m.name}</p>
                      <p className="truncate text-[10px] text-muted-foreground">
                        {ROLE_LABELS[m.role as AppRole] ?? m.role}
                      </p>
                    </div>
                  </label>
                ))}
              </div>
            </div>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {isEdit ? 'Save Changes' : 'Create Warehouse'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
