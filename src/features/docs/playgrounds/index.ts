import { lazy, type ComponentType, type LazyExoticComponent } from 'react';
import type { HelpArticleId } from '@features/help/types';

/**
 * Try-it blocks under a how-to's steps, by article (see ./kit.tsx). Lazy: each
 * loads only on its own article. An article without one keeps just the
 * "open the demo" card.
 */
export const PLAYGROUNDS: Partial<Record<HelpArticleId, LazyExoticComponent<ComponentType>>> = {
    'venue-network': lazy(() => import('./VenueNetworkPlayground')),
};
