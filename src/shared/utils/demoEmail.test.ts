import { describe, expect, it } from 'vitest';
import { isDemoEmail, visibleEmail } from './demoEmail';

describe('demo e-mail addresses', () => {
  it('recognises the reserved demo domain, case-insensitively', () => {
    expect(isDemoEmail('demo-eva-1a2b3c4d5e@demo.shiftella.invalid')).toBe(true);
    expect(isDemoEmail('Demo-Eva@DEMO.Shiftella.INVALID ')).toBe(true);
  });

  it('leaves real addresses alone', () => {
    expect(isDemoEmail('eva@shiftella.app')).toBe(false);
    expect(isDemoEmail('eva@notdemo.shiftella.invalid.cz')).toBe(false);
    expect(isDemoEmail(null)).toBe(false);
  });

  it('hides demo and empty addresses, keeps real ones', () => {
    expect(visibleEmail('demo-eva-1a2b3c4d5e@demo.shiftella.invalid')).toBeNull();
    expect(visibleEmail('')).toBeNull();
    expect(visibleEmail(undefined)).toBeNull();
    expect(visibleEmail('eva@shiftella.app')).toBe('eva@shiftella.app');
  });
});
