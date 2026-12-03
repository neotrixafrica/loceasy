'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAppStore } from '@/lib/store';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { toast } from 'sonner';
import {
  LayoutDashboard,
  Users,
  Building2,
  Flag,
  CheckCircle2,
  XCircle,
  ShieldCheck,
  Clock,
  Banknote,
  ExternalLink,
  CalendarDays,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import type { AdminStats, AdminUser, AdminListing, AdminReport } from '@/types';

type Tab = 'overview' | 'identities' | 'listings' | 'reports';

function formatDate(value: string | null | undefined) {
  if (!value) return '—';
  return new Date(value).toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function AdminDashboard() {
  const router = useRouter();
  const { currentUser, login } = useAppStore();
  const [tab, setTab] = useState<Tab>('overview');
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [listings, setListings] = useState<AdminListing[]>([]);
  const [reports, setReports] = useState<AdminReport[]>([]);
  const [userFilter, setUserFilter] = useState<'pending' | 'all'>('pending');
  const [listingFilter, setListingFilter] = useState<'pending' | 'all'>('pending');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  useEffect(() => {
    let mounted = true;
    api.auth
      .me()
      .then((user) => {
        if (!mounted) return;
        login(user as never);
        if (!user.isAdmin) {
          toast.error('Accès réservé aux administrateurs');
          router.push('/');
        }
      })
      .catch(() => {
        if (mounted) router.push('/login');
      });
    return () => {
      mounted = false;
    };
  }, [login, router]);

  const loadStats = useCallback(async () => {
    const data = await api.admin.stats();
    setStats(data);
  }, []);

  const loadUsers = useCallback(async () => {
    const data = await api.admin.users(
      userFilter === 'pending' ? { status: 'pending' } : undefined
    );
    setUsers(data.users);
  }, [userFilter]);

  const loadListings = useCallback(async () => {
    const data = await api.admin.listings(
      listingFilter === 'pending' ? { status: 'pending' } : undefined
    );
    setListings(data.listings);
  }, [listingFilter]);

  const loadReports = useCallback(async () => {
    const data = await api.admin.reports();
    setReports(data.reports);
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        await Promise.all([loadStats(), loadUsers(), loadListings(), loadReports()]);
      } catch {
        if (mounted) toast.error('Impossible de charger les données admin');
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [loadStats, loadUsers, loadListings, loadReports]);

  const refreshAll = async () => {
    await Promise.all([loadStats(), loadUsers(), loadListings(), loadReports()]);
  };

  const verifyIdentity = async (userId: string, status: 'verified' | 'rejected', reason?: string) => {
    setBusyId(userId);
    try {
      await api.admin.verifyIdentity(userId, status, reason);
      toast.success(status === 'verified' ? 'Identité validée' : 'Identité rejetée');
      setRejectingId(null);
      setRejectReason('');
      await refreshAll();
    } catch {
      toast.error('Action impossible');
    } finally {
      setBusyId(null);
    }
  };

  const verifyListing = async (listing: AdminListing, verified: boolean) => {
    setBusyId(listing.id);
    try {
      await api.admin.verifyListing(listing.id, verified);
      toast.success(verified ? 'Annonce vérifiée' : 'Vérification retirée');
      await refreshAll();
    } catch {
      toast.error('Action impossible');
    } finally {
      setBusyId(null);
    }
  };

  const reviewReport = async (reportId: string, status: 'resolved' | 'dismissed') => {
    setBusyId(reportId);
    try {
      await api.admin.reviewReport(reportId, status);
      toast.success(status === 'resolved' ? 'Signalement traité' : 'Signalement ignoré');
      await refreshAll();
    } catch {
      toast.error('Action impossible');
    } finally {
      setBusyId(null);
    }
  };

  const tabs: Array<{ id: Tab; label: string; icon: React.ReactNode; count?: number }> = [
    { id: 'overview', label: 'Vue d’ensemble', icon: <LayoutDashboard className="w-4 h-4" /> },
    {
      id: 'identities',
      label: 'Identités',
      icon: <Users className="w-4 h-4" />,
      count: stats?.users.pendingVerification,
    },
    {
      id: 'listings',
      label: 'Annonces',
      icon: <Building2 className="w-4 h-4" />,
      count: stats?.listings.pendingVerification,
    },
    {
      id: 'reports',
      label: 'Signalements',
      icon: <Flag className="w-4 h-4" />,
      count: stats?.reports.pending,
    },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full">
      <div className="flex items-center gap-3 mb-6">
        <div className="w-11 h-11 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
          <ShieldCheck className="w-6 h-6" />
        </div>
        <div>
          <h1 className="font-display text-2xl font-bold">Administration</h1>
          <p className="text-sm text-muted-foreground">Gestion de LocEasy</p>
        </div>
      </div>

      <div className="flex gap-2 overflow-x-auto pb-2 mb-6">
        {tabs.map((item) => (
          <button
            key={item.id}
            onClick={() => setTab(item.id)}
            className={cn(
              'flex items-center gap-2 px-4 py-2.5 rounded-full text-sm font-medium whitespace-nowrap transition-colors',
              tab === item.id
                ? 'bg-primary text-primary-foreground'
                : 'bg-muted text-muted-foreground hover:text-foreground'
            )}
          >
            {item.icon}
            {item.label}
            {typeof item.count === 'number' && item.count > 0 && (
              <span
                className={cn(
                  'min-w-5 h-5 px-1.5 rounded-full text-[11px] flex items-center justify-center',
                  tab === item.id ? 'bg-white/20' : 'bg-background'
                )}
              >
                {item.count}
              </span>
            )}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="py-20 text-center text-muted-foreground">Chargement…</div>
      ) : (
        <>
          {tab === 'overview' && stats && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard
                  icon={<Users className="w-5 h-5" />}
                  label="Utilisateurs"
                  value={stats.users.total}
                  hint={`${stats.users.tenants} locataires · ${stats.users.landlords} propriétaires`}
                />
                <StatCard
                  icon={<Building2 className="w-5 h-5" />}
                  label="Annonces"
                  value={stats.listings.total}
                  hint={`${stats.listings.available} disponibles · ${stats.listings.rented} louées`}
                />
                <StatCard
                  icon={<CalendarDays className="w-5 h-5" />}
                  label="Réservations"
                  value={stats.bookings.total}
                  hint={`${stats.bookings.pending} en attente · ${stats.bookings.paid} payées`}
                />
                <StatCard
                  icon={<Banknote className="w-5 h-5" />}
                  label="Revenus"
                  value={`${stats.payments.revenue.toLocaleString('fr-FR')} F`}
                  hint={`${stats.payments.count} paiement(s)`}
                />
              </div>

              <div className="grid md:grid-cols-3 gap-4">
                <TodoCard
                  title="Identités à vérifier"
                  value={stats.users.pendingVerification}
                  onClick={() => setTab('identities')}
                />
                <TodoCard
                  title="Annonces à vérifier"
                  value={stats.listings.pendingVerification}
                  onClick={() => setTab('listings')}
                />
                <TodoCard
                  title="Signalements en attente"
                  value={stats.reports.pending}
                  onClick={() => setTab('reports')}
                />
              </div>

              <div className="grid lg:grid-cols-2 gap-4">
                <Card>
                  <CardContent>
                    <h3 className="font-semibold mb-4">Derniers inscrits</h3>
                    <div className="space-y-3">
                      {stats.recentUsers.map((user) => (
                        <div key={user.id} className="flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-sm font-medium truncate">{user.name}</p>
                            <p className="text-xs text-muted-foreground truncate">{user.email}</p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <Badge variant="secondary">
                              {user.role === 'landlord' ? 'Propriétaire' : 'Locataire'}
                            </Badge>
                            {user.verified && <CheckCircle2 className="w-4 h-4 text-green-600" />}
                          </div>
                        </div>
                      ))}
                      {stats.recentUsers.length === 0 && (
                        <p className="text-sm text-muted-foreground">Aucun utilisateur.</p>
                      )}
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardContent>
                    <h3 className="font-semibold mb-4">Dernières réservations</h3>
                    <div className="space-y-3">
                      {stats.recentBookings.map((booking) => (
                        <div key={booking.id} className="flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-sm font-medium truncate">{booking.listing.title}</p>
                            <p className="text-xs text-muted-foreground truncate">
                              {booking.tenant.name} · {formatDate(booking.createdAt)}
                            </p>
                          </div>
                          <Badge
                            variant={
                              booking.paymentStatus === 'paid'
                                ? 'default'
                                : booking.paymentStatus === 'failed'
                                  ? 'destructive'
                                  : 'secondary'
                            }
                          >
                            {booking.paymentStatus === 'paid'
                              ? 'Payée'
                              : booking.paymentStatus === 'failed'
                                ? 'Échouée'
                                : 'En attente'}
                          </Badge>
                        </div>
                      ))}
                      {stats.recentBookings.length === 0 && (
                        <p className="text-sm text-muted-foreground">Aucune réservation.</p>
                      )}
                    </div>
                  </CardContent>
                </Card>
              </div>
            </div>
          )}

          {tab === 'identities' && (
            <div className="space-y-4">
              <FilterBar
                value={userFilter}
                onChange={setUserFilter}
                pendingLabel="En attente"
                allLabel="Tous les comptes"
              />
              {users.length === 0 && (
                <EmptyState text="Aucune identité à traiter." />
              )}
              {users.map((user) => (
                <Card key={user.id}>
                  <CardContent className="space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="font-semibold">{user.name}</p>
                          <Badge variant="secondary">
                            {user.role === 'landlord' ? 'Propriétaire' : 'Locataire'}
                          </Badge>
                          <StatusBadge status={user.verificationStatus} />
                        </div>
                        <p className="text-sm text-muted-foreground">{user.email}</p>
                        <p className="text-xs text-muted-foreground mt-1">
                          {user.phone || 'Téléphone non renseigné'} · {user.city || 'Ville non renseignée'}
                          {' · '}
                          {user._count.listings} annonce(s) · {user._count.bookings} réservation(s)
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Inscrit le {formatDate(user.createdAt)}
                          {user.verificationSubmittedAt
                            ? ` · dossier soumis le ${formatDate(user.verificationSubmittedAt)}`
                            : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        {user.verificationDoc && (
                          <Button variant="outline" size="sm" asChild>
                            <a
                              href={user.verificationDoc}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              <ExternalLink className="w-4 h-4" />
                              Document
                            </a>
                          </Button>
                        )}
                        <Button
                          size="sm"
                          disabled={busyId === user.id || user.verificationStatus === 'verified'}
                          onClick={() => verifyIdentity(user.id, 'verified')}
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          Valider
                        </Button>
                        <Button
                          size="sm"
                          variant="destructive"
                          disabled={busyId === user.id || user.verificationStatus === 'rejected'}
                          onClick={() => {
                            setRejectingId(user.id);
                            setRejectReason('');
                          }}
                        >
                          <XCircle className="w-4 h-4" />
                          Rejeter
                        </Button>
                      </div>
                    </div>

                    {user.verificationRejectionReason && (
                      <p className="text-xs text-destructive">
                        Motif du rejet : {user.verificationRejectionReason}
                      </p>
                    )}

                    {rejectingId === user.id && (
                      <div className="flex flex-col sm:flex-row gap-2 border-t pt-3">
                        <input
                          value={rejectReason}
                          onChange={(event) => setRejectReason(event.target.value)}
                          placeholder="Motif du rejet (visible par l’utilisateur)"
                          className="flex-1 h-9 rounded-md border border-border bg-background px-3 text-sm"
                        />
                        <div className="flex gap-2">
                          <Button
                            size="sm"
                            variant="destructive"
                            disabled={busyId === user.id}
                            onClick={() => verifyIdentity(user.id, 'rejected', rejectReason)}
                          >
                            Confirmer le rejet
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setRejectingId(null)}
                          >
                            Annuler
                          </Button>
                        </div>
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          {tab === 'listings' && (
            <div className="space-y-4">
              <FilterBar
                value={listingFilter}
                onChange={setListingFilter}
                pendingLabel="À vérifier"
                allLabel="Toutes les annonces"
              />
              {listings.length === 0 && <EmptyState text="Aucune annonce à traiter." />}
              {listings.map((listing) => (
                <Card key={listing.id}>
                  <CardContent className="flex flex-col sm:flex-row gap-4">
                    <div className="w-full sm:w-32 h-28 sm:h-24 rounded-lg bg-muted overflow-hidden shrink-0">
                      {listing.images[0] ? (
                        <img
                          src={listing.images[0]}
                          alt={listing.title}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-muted-foreground">
                          <Building2 className="w-6 h-6" />
                        </div>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="font-semibold truncate">{listing.title}</p>
                        <Badge variant={listing.verified ? 'default' : 'secondary'}>
                          {listing.verified ? 'Vérifiée' : 'À vérifier'}
                        </Badge>
                        <Badge variant="outline">
                          {listing.available ? 'Disponible' : listing.status}
                        </Badge>
                      </div>
                      <p className="text-sm text-muted-foreground">
                        {listing.type} · {listing.quartier ? `${listing.quartier}, ` : ''}
                        {listing.city} · {listing.price.toLocaleString('fr-FR')} FCFA/mois
                      </p>
                      <p className="text-xs text-muted-foreground mt-1">
                        Propriétaire : {listing.landlord.name} ({listing.landlord.email})
                        {listing.landlord.verified ? ' · vérifié' : ''}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Créée le {formatDate(listing.createdAt)}
                      </p>
                      <div className="flex flex-wrap gap-2 mt-3">
                        <Button variant="outline" size="sm" asChild>
                          <a href={`/listing/${listing.id}`} target="_blank" rel="noopener noreferrer">
                            <ExternalLink className="w-4 h-4" />
                            Voir l’annonce
                          </a>
                        </Button>
                        <Button
                          size="sm"
                          disabled={busyId === listing.id || listing.verified}
                          onClick={() => verifyListing(listing, true)}
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          Vérifier
                        </Button>
                        <Button
                          size="sm"
                          variant="destructive"
                          disabled={busyId === listing.id || !listing.verified}
                          onClick={() => verifyListing(listing, false)}
                        >
                          <XCircle className="w-4 h-4" />
                          Retirer
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          {tab === 'reports' && (
            <div className="space-y-4">
              {reports.length === 0 && <EmptyState text="Aucun signalement en attente." />}
              {reports.map((report) => (
                <Card key={report.id}>
                  <CardContent className="space-y-3">
                    <div className="flex items-start justify-between gap-3 flex-wrap">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <Badge variant="destructive">{report.reason}</Badge>
                          <Badge variant="outline">{report.type}</Badge>
                        </div>
                        {report.description && (
                          <p className="text-sm mt-2">{report.description}</p>
                        )}
                        <p className="text-xs text-muted-foreground mt-1">
                          Signalé par {report.reporter.name} ({report.reporter.email}) le{' '}
                          {formatDate(report.createdAt)}
                        </p>
                        {report.listing && (
                          <p className="text-xs text-muted-foreground">
                            Annonce : {report.listing.title}
                          </p>
                        )}
                        {report.targetUser && (
                          <p className="text-xs text-muted-foreground">
                            Utilisateur visé : {report.targetUser.name} ({report.targetUser.email})
                          </p>
                        )}
                        {report.message && (
                          <p className="text-xs text-muted-foreground">
                            Message : « {report.message.content.slice(0, 120)} »
                          </p>
                        )}
                      </div>
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          disabled={busyId === report.id}
                          onClick={() => reviewReport(report.id, 'resolved')}
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          Résoudre
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busyId === report.id}
                          onClick={() => reviewReport(report.id, 'dismissed')}
                        >
                          Ignorer
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function StatCard({
  icon,
  label,
  value,
  hint,
}: {
  icon: React.ReactNode;
  label: string;
  value: string | number;
  hint: string;
}) {
  return (
    <Card>
      <CardContent>
        <div className="flex items-center gap-2 text-muted-foreground text-sm mb-2">
          {icon}
          {label}
        </div>
        <p className="text-2xl font-bold">{value}</p>
        <p className="text-xs text-muted-foreground mt-1">{hint}</p>
      </CardContent>
    </Card>
  );
}

function TodoCard({
  title,
  value,
  onClick,
}: {
  title: string;
  value: number;
  onClick: () => void;
}) {
  return (
    <button onClick={onClick} className="text-left">
      <Card className="hover:border-primary/40 transition-colors">
        <CardContent className="flex items-center justify-between">
          <div>
            <p className="text-sm text-muted-foreground">{title}</p>
            <p className="text-2xl font-bold mt-1">{value}</p>
          </div>
          {value > 0 ? (
            <Clock className="w-6 h-6 text-accent-foreground" />
          ) : (
            <CheckCircle2 className="w-6 h-6 text-green-600" />
          )}
        </CardContent>
      </Card>
    </button>
  );
}

function FilterBar<T extends string>({
  value,
  onChange,
  pendingLabel,
  allLabel,
}: {
  value: T;
  onChange: (value: T) => void;
  pendingLabel: string;
  allLabel: string;
}) {
  return (
    <div className="flex gap-2">
      <Button
        size="sm"
        variant={value === 'pending' ? 'default' : 'outline'}
        onClick={() => onChange('pending' as T)}
      >
        {pendingLabel}
      </Button>
      <Button
        size="sm"
        variant={value === 'all' ? 'default' : 'outline'}
        onClick={() => onChange('all' as T)}
      >
        {allLabel}
      </Button>
    </div>
  );
}

function StatusBadge({ status }: { status: 'pending' | 'verified' | 'rejected' }) {
  if (status === 'verified') return <Badge>Vérifié</Badge>;
  if (status === 'rejected') return <Badge variant="destructive">Rejeté</Badge>;
  return <Badge variant="secondary">En attente</Badge>;
}

function EmptyState({ text }: { text: string }) {
  return (
    <div className="py-16 text-center text-muted-foreground border border-dashed rounded-xl">
      {text}
    </div>
  );
}
