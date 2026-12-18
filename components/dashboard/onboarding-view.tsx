'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Building2, KeyRound, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/layout/page-header';
import { useAuthSession } from '@/components/shared/session-context';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export function OnboardingView() {
  const router = useRouter();
  const { user, memberships } = useAuthSession();
  const [orgName, setOrgName] = useState('');
  const [inviteToken, setInviteToken] = useState('');
  const [creating, setCreating] = useState(false);
  const [joining, setJoining] = useState(false);

  const handleCreateOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (orgName.trim().length < 2) {
      toast.error('Enter an organization name (at least 2 characters)');
      return;
    }

    setCreating(true);
    try {
      const res = await fetch('/api/organizations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: orgName.trim() }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.error(data.error || 'Unable to create organization');
        return;
      }
      toast.success('Organization created', {
        description: `${data.organization.name} is now your active workspace.`,
      });
      router.push('/dashboard');
      router.refresh();
    } finally {
      setCreating(false);
    }
  };

  const handleAcceptInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (inviteToken.trim().length < 10) {
      toast.error('Enter a valid invitation token');
      return;
    }

    setJoining(true);
    try {
      const res = await fetch('/api/organizations/invitations/accept', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: inviteToken.trim() }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.error(data.error || 'Unable to accept invitation');
        return;
      }
      toast.success('Joined organization', {
        description: `You are now a member of ${data.organizationName}.`,
      });
      router.push('/dashboard');
      router.refresh();
    } finally {
      setJoining(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        title="Workspace Onboarding"
        subtitle={
          memberships.length === 0
            ? `Welcome, ${user.name}. Create a logistics organization or accept an invitation to enter your dashboard.`
            : 'Create a new logistics organization or accept an invitation to join another workspace.'
        }
      />

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Building2 className="h-4 w-4 text-primary" />
              Create New Organization
            </CardTitle>
            <CardDescription>
              Launch a new workspace. You will be assigned as the Organization Admin.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreateOrg} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="org-name">Organization name</Label>
                <Input
                  id="org-name"
                  placeholder="Acme Global Logistics"
                  value={orgName}
                  onChange={(e) => setOrgName(e.target.value)}
                />
              </div>
              <Button type="submit" className="w-full" disabled={creating}>
                {creating && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Create Organization
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <KeyRound className="h-4 w-4 text-primary" />
              Accept Organization Invitation
            </CardTitle>
            <CardDescription>
              Paste the invitation token issued to {user.email}.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleAcceptInvite} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="invite-token">Invitation token</Label>
                <Input
                  id="invite-token"
                  placeholder="Paste your invitation token"
                  value={inviteToken}
                  onChange={(e) => setInviteToken(e.target.value)}
                />
              </div>
              <Button type="submit" variant="outline" className="w-full" disabled={joining}>
                {joining && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Join Organization
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
