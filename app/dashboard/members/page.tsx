'use client';

import { useCallback, useEffect, useState } from 'react';
import { Copy, Loader2, Shield, UserPlus, Users } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/layout/page-header';
import { OrganizationActivityFeed } from '@/components/organization-activity';
import { useAuthSession } from '@/components/shared/session-context';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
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
  ASSIGNABLE_ORG_ROLES,
  hasPermission,
  ROLE_LABELS,
} from '@/lib/permissions';

interface MemberRow {
  id: string;
  userId: string;
  name: string;
  email: string;
  role: string;
  status: string;
  createdAt: string;
}

interface InvitationRow {
  id: string;
  email: string;
  role: string;
  status: string;
  expiresAt: string;
  createdAt: string;
}

export default function MembersPage() {
  const { activeMembership, effectiveRole, user } = useAuthSession();
  const canManage = hasPermission(effectiveRole, 'org:manage_members', user.isPlatformAdmin);
  const [members, setMembers] = useState<MemberRow[]>([]);
  const [invitations, setInvitations] = useState<InvitationRow[]>([]);
  const [loading, setLoading] = useState(true);

  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<string>('OPERATIONS_MANAGER');
  const [inviting, setInviting] = useState(false);
  const [lastToken, setLastToken] = useState<string | null>(null);

  const loadMembers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/organizations/members', { cache: 'no-store' });
      const data = await res.json();
      if (res.ok && data.success) {
        setMembers(data.members ?? []);
        setInvitations(data.invitations ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeMembership && canManage) {
      void loadMembers();
    } else {
      setLoading(false);
    }
  }, [activeMembership, canManage, loadMembers]);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim()) {
      toast.error('Enter an email address');
      return;
    }

    setInviting(true);
    try {
      const res = await fetch('/api/organizations/invitations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: inviteEmail.trim(), role: inviteRole }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.error(data.error || 'Failed to issue invitation');
        return;
      }

      setLastToken(data.inviteToken);
      setInviteEmail('');
      toast.success('Invitation created', {
        description: `Share the generated invitation token with ${data.invitation.email}.`,
      });
      await loadMembers();
    } finally {
      setInviting(false);
    }
  };

  const handleRoleChange = async (membershipId: string, role: string) => {
    const res = await fetch('/api/organizations/members', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ membershipId, role }),
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      toast.error(data.error || 'Unable to update member role');
      return;
    }
    toast.success('Member role updated');
    await loadMembers();
  };

  if (!activeMembership || !canManage) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Shield className="h-5 w-5 text-amber-500" />
            Administrator Access Required
          </CardTitle>
          <CardDescription>
            Only an active Organization Admin can manage team members and invitations.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <>
      <PageHeader
        title="Organization Members & Access"
        subtitle={`Manage team memberships and invitations for ${activeMembership.organizationName}.`}
      />

      <div className="grid gap-6 lg:grid-cols-5">
        <div className="space-y-6 lg:col-span-3">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Users className="h-4 w-4 text-primary" />
                Active &amp; Existing Members
              </CardTitle>
              <CardDescription>
                Role assignments enforced server-side for {activeMembership.organizationName}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {loading ? (
                <p className="text-sm text-muted-foreground">Loading members…</p>
              ) : (
                <div className="space-y-3">
                  {members.map((m) => (
                    <div
                      key={m.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border/60 p-3"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{m.name}</p>
                        <p className="truncate text-xs text-muted-foreground">{m.email}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className="text-[11px]">
                          {m.status}
                        </Badge>
                        <Select
                          value={m.role}
                          onValueChange={(val) => void handleRoleChange(m.id, val)}
                        >
                          <SelectTrigger className="h-8 w-[185px] text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {ASSIGNABLE_ORG_ROLES.map((r) => (
                              <SelectItem key={r} value={r}>
                                {ROLE_LABELS[r]}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <UserPlus className="h-4 w-4 text-primary" />
                Invite Team Member
              </CardTitle>
              <CardDescription>
                Invited users can join this organization after signing in with their matching email.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <form onSubmit={handleInvite} className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1 sm:col-span-2">
                  <Label htmlFor="invite-email">Member email</Label>
                  <Input
                    id="invite-email"
                    type="email"
                    placeholder="colleague@company.com"
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label>Role</Label>
                  <Select value={inviteRole} onValueChange={setInviteRole}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {ASSIGNABLE_ORG_ROLES.map((r) => (
                        <SelectItem key={r} value={r}>
                          {ROLE_LABELS[r]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="sm:col-span-3">
                  <Button type="submit" disabled={inviting}>
                    {inviting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    Create Invitation
                  </Button>
                </div>
              </form>

              {lastToken && (
                <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs">
                  <p className="font-medium text-emerald-500">
                    Invitation Token Generated (copy and send securely):
                  </p>
                  <div className="mt-2 flex items-center gap-2">
                    <code className="flex-1 overflow-x-auto rounded bg-background px-2 py-1 font-mono text-[11px]">
                      {lastToken}
                    </code>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        void navigator.clipboard.writeText(lastToken);
                        toast.success('Token copied');
                      }}
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              )}

              {invitations.length > 0 && (
                <div className="space-y-2 pt-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Recent Invitations
                  </p>
                  {invitations.slice(0, 6).map((inv) => (
                    <div
                      key={inv.id}
                      className="flex items-center justify-between rounded-md border border-border/50 px-3 py-2 text-xs"
                    >
                      <div>
                        <span className="font-medium">{inv.email}</span>
                        <span className="ml-2 text-muted-foreground">
                          ({ROLE_LABELS[inv.role as keyof typeof ROLE_LABELS] ?? inv.role})
                        </span>
                      </div>
                      <Badge variant="outline" className="text-[10px]">
                        {inv.status}
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="lg:col-span-2">
          <OrganizationActivityFeed
            organizationId={activeMembership.organizationId}
            organizationName={activeMembership.organizationName}
          />
        </div>
      </div>
    </>
  );
}
