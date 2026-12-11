import { UserProfile } from '../types';

export const DEMO_VIEWER_EMAIL = 'cicipdulu@geotekindo.com';

export const DEMO_VIEWER_PROFILE: UserProfile = {
  email: DEMO_VIEWER_EMAIL,
  name: 'DEMO VIEWER',
  role: 'VIEWER',
  department: 'VIEWER',
  assignedProject: 'ALL',
  initials: 'DV'
};

export const MASKED_RUPIAH = 'Rp •••••••';
export const MASKED_NUMBER = '•••••••';
export const MASKED_RUPIAH_ASCII = 'Rp *******';
export const MASKED_NUMBER_ASCII = '*******';
export const MASKED_PERCENT = '••%';

let demoViewerMaskActive = false;

/**
 * Returns true if the active user is the Demo Viewer account or has role VIEWER.
 */
export function isDemoViewerUser(user?: { role?: string; email?: string } | null): boolean {
  if (!user) return false;
  const email = (user.email || '').trim().toLowerCase();
  const role = (user.role || '').trim().toUpperCase();
  if (email === DEMO_VIEWER_EMAIL) return true;
  if (role === 'VIEWER' && email.length > 0) return true;
  return false;
}

/**
 * Synchronizes the module-level display mask flag so formatRupiah and numeric
 * display helpers automatically censor figures across all views without flashing
 * raw values on initial render.
 */
export function setDemoViewerMaskActive(active: boolean): void {
  demoViewerMaskActive = Boolean(active);
}

export function isDemoViewerMaskActive(): boolean {
  return demoViewerMaskActive;
}

export function formatPercentOrMasked(value: number | string, suffix = '%'): string {
  if (demoViewerMaskActive) {
    return suffix === '%' ? MASKED_PERCENT : '••';
  }
  return `${value}${suffix}`;
}
