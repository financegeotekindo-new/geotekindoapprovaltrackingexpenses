import { describe, it, expect, afterEach } from 'bun:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  DEMO_VIEWER_EMAIL,
  DEMO_VIEWER_PROFILE,
  MASKED_NUMBER,
  MASKED_NUMBER_ASCII,
  MASKED_PERCENT,
  MASKED_RUPIAH,
  MASKED_RUPIAH_ASCII,
  formatPercentOrMasked,
  isDemoViewerMaskActive,
  isDemoViewerUser,
  setDemoViewerMaskActive
} from '../src/utils/demoViewerMask';
import { formatRupiah } from '../src/utils/formatters';

describe('Demo Viewer identification & centralized masking', () => {
  afterEach(() => {
    setDemoViewerMaskActive(false);
  });

  it('identifies cicipdulu@geotekindo.com and VIEWER role users as Demo Viewer', () => {
    expect(isDemoViewerUser(DEMO_VIEWER_PROFILE)).toBe(true);
    expect(isDemoViewerUser({ email: 'CICIPDULU@GEOTEKINDO.COM', role: 'MAKER' })).toBe(true);
    expect(isDemoViewerUser({ email: 'viewer@geotekindo.com', role: 'VIEWER' })).toBe(true);
    expect(isDemoViewerUser({ email: 'finance.geotekindo@gmail.com', role: 'SUPER_ADMIN' })).toBe(false);
    expect(isDemoViewerUser({ email: 'maker@geotekindo.com', role: 'MAKER' })).toBe(false);
    expect(isDemoViewerUser(null)).toBe(false);
    expect(isDemoViewerUser({ email: '', role: 'VIEWER' })).toBe(false);
  });

  it('masks all formatRupiah variants when Demo Viewer mask is active and restores normal formatting when off', () => {
    setDemoViewerMaskActive(false);
    expect(isDemoViewerMaskActive()).toBe(false);
    expect(formatRupiah(1500000)).toBe('Rp 1.500.000');
    expect(formatRupiah(500000, { flow: 'IN' })).toBe('+ Rp 500.000');
    expect(formatRupiah(250000, { showPrefix: false })).toBe('250.000');
    expect(formatPercentOrMasked(74)).toBe('74%');

    setDemoViewerMaskActive(true);
    expect(isDemoViewerMaskActive()).toBe(true);
    expect(formatRupiah(1500000)).toBe(MASKED_RUPIAH);
    expect(formatRupiah(0)).toBe(MASKED_RUPIAH);
    expect(formatRupiah(-250000)).toBe(MASKED_RUPIAH);
    expect(formatRupiah(500000, { flow: 'IN' })).toBe(`+ ${MASKED_RUPIAH}`);
    expect(formatRupiah(250000, { showPrefix: false })).toBe(MASKED_NUMBER);
    expect(formatRupiah(1500000, { asciiMask: true })).toBe(MASKED_RUPIAH_ASCII);
    expect(formatRupiah(1500000, { showPrefix: false, asciiMask: true })).toBe(MASKED_NUMBER_ASCII);
    expect(formatRupiah(1500000, { bypassMask: true })).toBe('Rp 1.500.000');
    expect(formatPercentOrMasked(74)).toBe(MASKED_PERCENT);
  });

  it('exposes the expected Demo Viewer profile metadata', () => {
    expect(DEMO_VIEWER_PROFILE.email).toBe(DEMO_VIEWER_EMAIL);
    expect(DEMO_VIEWER_PROFILE.role).toBe('VIEWER');
    expect(DEMO_VIEWER_PROFILE.name).toBe('DEMO VIEWER');
  });
});

describe('LoginPage & App.tsx static contracts (v3.18.8)', () => {
  const loginSrc = readFileSync(resolve('src/components/LoginPage.tsx'), 'utf8');
  const appSrc = readFileSync(resolve('src/App.tsx'), 'utf8');
  const i18nSrc = readFileSync(resolve('src/utils/i18n.tsx'), 'utf8');

  it('removes Admin Google Drive & Super Admin recovery UI from LoginPage', () => {
    expect(loginSrc).not.toContain('handleConnectGoogleDrive');
    expect(loginSrc).not.toContain('handleRecoverSuperAdminViaGoogle');
    expect(loginSrc).not.toContain('loginConnectGoogleDriveAdmin');
    expect(loginSrc).not.toContain('1sampai8');
    expect(loginSrc).not.toContain('signInWithGooglePopup');
  });

  it('links Request Access directly to WhatsApp without window.open', () => {
    expect(loginSrc).toContain('href="https://wa.me/6285720274340"');
    expect(loginSrc).not.toContain('window.open');
  });

  it('defaults LoginPage and i18n fallback to English (en) and wires Demo Account button to i18n', () => {
    expect(loginSrc).toContain("setLanguage('en')");
    expect(loginSrc).toContain('handleDemoAccountLogin');
    expect(loginSrc).toContain('t.loginDemoAccountBtn');
    expect(loginSrc).toContain('t.loginDemoAccountBadge');
    expect(loginSrc).toContain('t.loginDemoAccountSub');
    expect(i18nSrc).toContain("return 'en';");
    expect(i18nSrc).toContain("loginDemoAccountBtn: 'Demo Account Login'");
    expect(i18nSrc).toContain("loginDemoAccountBtn: 'Masuk Akun Demo'");
    expect(i18nSrc).toContain("loginDemoAccountBtn: '体验演示账号登录'");
  });

  it('guards form submit and top-up submit in App.tsx for Demo Viewer', () => {
    expect(appSrc).toContain('setDemoViewerMaskActive(isDemoViewer)');
    expect(appSrc).toContain('t.demoViewerSubmitBlocked');
    expect(appSrc).toContain('t.demoViewerBannerTitle');
    expect(appSrc).toContain('t.demoViewerFormNotice');
  });
});
