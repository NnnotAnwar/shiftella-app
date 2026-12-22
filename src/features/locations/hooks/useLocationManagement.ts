import { useState } from 'react';
import { type Location, type Shift } from '@shared/types';

/**
 * --- USE LOCATION MANAGEMENT ---
 * This custom hook handles the logic of selecting a location.
 * 
 * Logic:
 * 1. Tapping the location you're already at: "You're already here" on shift,
 *    otherwise it clears the pick.
 * 2. Off shift, a different location is simply picked — one tap, nothing is
 *    recorded until Start (the popup used to say "Start your shift at" and
 *    then only picked the place).
 * 3. On shift, a different location asks first ("Move your shift to"): it
 *    changes the running shift.
 */

interface UseLocationManagementProps {
  locations: Location[];
  activeShift: Shift | null;
  selectedLocationId: string | null;
  setSelectedLocationId: (id: string | null) => void;
  /** Tapped the location you're already working at — surfaced as a top toast. */
  onAlreadyHere?: (locationName: string) => void;
}


export function useLocationManagement({
  locations,
  activeShift,
  selectedLocationId,
  setSelectedLocationId,
  onAlreadyHere,
}: UseLocationManagementProps) {
  const [isLocationPopupOpen, setIsLocationPopupOpen] = useState(false);
  const [pendingLocation, setPendingLocation] = useState<Location | null>(null);

  /**
   * Called when a user clicks a location button in the list.
   */
  const handleLocationSelect = (locationId: string | null) => {
    // 1. Same location clicked
    if (locationId === selectedLocationId) {
      if (activeShift) {
        // Already working here — a top toast (not a modal) just confirms it.
        onAlreadyHere?.(locations.find((loc) => loc.id === locationId)?.name ?? '');
      } else {
        setSelectedLocationId(null); // Deselect if no active shift.
      }
      return;
    }

    // 2. Different location clicked
    const selected = locations.find((loc) => loc.id === locationId);
    if (!selected) return;

    if (!activeShift) {
      setSelectedLocationId(selected.id);
      return;
    }

    setPendingLocation(selected); // Store it temporarily to show in the popup.
    setIsLocationPopupOpen(true); // Ask for confirmation.
  };

  const closeLocationPopup = () => {
    setIsLocationPopupOpen(false);
    setPendingLocation(null);
  };

  return {
    isLocationPopupOpen,
    setIsLocationPopupOpen,
    pendingLocation,
    handleLocationSelect,
    closeLocationPopup,
  };
}
