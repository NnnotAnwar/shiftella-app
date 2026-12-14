/**
 * Demo people (seed_demo_data) get a made-up sign-in address on a reserved
 * domain, e.g. demo-eva-1a2b3c4d5e@demo.shiftella.invalid. It exists only
 * because auth.users needs one; showing it makes the demo look broken.
 */
const DEMO_EMAIL_DOMAIN = '@demo.shiftella.invalid';

export function isDemoEmail(email: string | null | undefined): boolean {
  return !!email && email.trim().toLowerCase().endsWith(DEMO_EMAIL_DOMAIN);
}

/** The address to show for a person, or null when there is nothing worth showing. */
export function visibleEmail(email: string | null | undefined): string | null {
  return email && !isDemoEmail(email) ? email : null;
}
