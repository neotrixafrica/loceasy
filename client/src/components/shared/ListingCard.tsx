'use client';

import { useState, useEffect } from 'react';
import { useAppStore } from '@/lib/store';
import { apiFetch } from '@/lib/api';
import { useRouter } from 'next/navigation';
import { Heart, Star, MapPin, Clock, Lock, CheckCircle, XCircle } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { Listing } from '@/types';

const typeLabels: Record<string, string> = {
  chambre: 'Chambre',
  studio: 'Studio',
  appartement: 'Appartement',
  maison: 'Maison',
  bureau: 'Bureau',
};

export function ListingCard({ listing }: { listing: Listing }) {
  const { currentUser } = useAppStore();
  const router = useRouter();
  const [isFavorite, setIsFavorite] = useState(false);
  const [imageError, setImageError] = useState(false);

  const image = listing.images?.[0];
  const label = typeLabels[listing.type] || listing.type;
  const status = listing.status || 'available';

  const getStatusBadge = () => {
    switch (status) {
      case 'available':
        return null;
      case 'viewing_in_progress':
        return (
          <span className="absolute left-3 top-3 flex items-center gap-1 rounded-full bg-amber-500 px-2 py-1 text-[10px] font-semibold text-white shadow-sm">
            <Clock className="h-3 w-3" />
            Visite
          </span>
        );
      case 'reserved':
        return (
          <span className="absolute left-3 top-3 flex items-center gap-1 rounded-full bg-blue-500 px-2 py-1 text-[10px] font-semibold text-white shadow-sm">
            <Lock className="h-3 w-3" />
            Réservé
          </span>
        );
      case 'rented':
        return (
          <span className="absolute left-3 top-3 flex items-center gap-1 rounded-full bg-red-500 px-2 py-1 text-[10px] font-semibold text-white shadow-sm">
            <XCircle className="h-3 w-3" />
            Loué
          </span>
        );
      default:
        return null;
    }
  };

  useEffect(() => {
    if (currentUser) {
      apiFetch(`/api/favorites?userId=${currentUser.id}`)
        .then((res) => res.json())
        .then((favs: Listing[]) => setIsFavorite(favs.some((f) => f.id === listing.id)))
        .catch(() => {});
    }
  }, [currentUser, listing.id]);

  const toggleFavorite = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!currentUser) {
      router.push('/login');
      return;
    }
    try {
      if (isFavorite) {
        await apiFetch(`/api/favorites?userId=${currentUser.id}&listingId=${listing.id}`, { method: 'DELETE' });
        setIsFavorite(false);
      } else {
        await apiFetch('/api/favorites', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ listingId: listing.id }),
        });
        setIsFavorite(true);
      }
    } catch (err) {
      console.error('Failed to toggle favorite:', err);
    }
  };

  const handleClick = () => {
    router.push(`/listing/${listing.id}`);
  };

  return (
    <div
      onClick={handleClick}
      className="group cursor-pointer"
    >
      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl bg-muted shadow-sm transition-shadow duration-300 group-hover:shadow-2xl ring-1 ring-border/60">
        {image && !imageError ? (
          <img
            src={image}
            alt={listing.title}
            className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.06]"
            onError={() => setImageError(true)}
            loading="lazy"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-muted">
            <svg
              className="h-10 w-10 text-muted-foreground/60"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
            >
              <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
              <polyline points="9 22 9 12 15 12 15 22" />
            </svg>
          </div>
        )}

        {getStatusBadge()}
        {listing.landlord?.verified && status === 'available' && (
          <span className="absolute left-3 top-3 rounded-full bg-card/90 px-2 py-1 text-[10px] font-semibold text-foreground shadow-sm">
            Vérifié
          </span>
        )}

        <button
          onClick={toggleFavorite}
          className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full bg-card/90 shadow-sm transition hover:bg-white"
          aria-label="Favori"
        >
          <Heart
            className={cn(
              'h-4 w-4 transition-colors',
              isFavorite ? 'fill-destructive text-destructive' : 'text-foreground'
            )}
          />
        </button>

        {!!listing.averageRating && listing.averageRating > 0 && (
          <div className="absolute right-3 top-12 flex items-center gap-1 rounded-full bg-card/90 px-2 py-1 shadow-sm">
            <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
            <span className="text-[10px] font-semibold text-foreground">{listing.averageRating.toFixed(1)}</span>
          </div>
        )}
      </div>

      <div className="mt-3 space-y-1.5">
        <div className="flex items-start justify-between gap-2">
          <h3 className="font-display line-clamp-1 text-[0.95rem] font-semibold text-foreground">
            {listing.title}
          </h3>
          {listing.averageRating && listing.averageRating > 0 && (
            <div className="flex shrink-0 items-center gap-1 text-xs text-foreground">
              <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
              <span>{listing.averageRating.toFixed(1)}</span>
            </div>
          )}
        </div>

        <p className="flex items-center gap-1 text-sm text-muted-foreground line-clamp-1">
          <MapPin className="h-3 w-3 shrink-0" />
          <span>
            {listing.quartier ? `${listing.quartier}, ` : ''}{listing.city}
          </span>
        </p>

        <p className="text-sm text-muted-foreground">
          {label}
        </p>

        <p className="text-[0.95rem] font-semibold text-foreground">
          {listing.price.toLocaleString()} FCFA
          <span className="font-normal text-muted-foreground"> / mois</span>
        </p>
      </div>
    </div>
  );
}
