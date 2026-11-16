import { callWebhookActionRaw } from './webhookReadService';
import { getSessionTokenForWebhook } from './sessionService';

export interface FeishuAdminConfig {
  feishuNotifyEnabled: boolean;
  emailNotifyEnabled: boolean;
  feishuCardMode: 'INTERACTIVE' | 'TEXT' | string;
  accountantEmail: string;
  gateAppUrl: string;
  hasCredentials: boolean;
  feishuAppId: string;
  feishuAppSecret?: string;
}

export interface FeishuScannedUser {
  email: string;
  name: string;
  role: string;
  projectsRaw: string;
  status: string;
}

export interface FeishuMappingEntry {
  rowNumber?: number;
  gateEmail: string;
  openId: string;
  feishuUserId?: string;
  feishuName: string;
  feishuEmail: string;
  mappingStatus: 'ACTIVE' | 'INACTIVE' | string;
  notifyEnabled: boolean;
  lastSyncedAt?: string;
}

export interface FeishuNotificationLogEntry {
  idempotencyKey: string;
  voucherNo: string;
  status: string;
  recipientEmail: string;
  sentAt: string;
  messageId: string;
  success: boolean;
  error: string;
}

export interface FeishuAdminDataResponse {
  success: boolean;
  config?: FeishuAdminConfig;
  users?: FeishuScannedUser[];
  mappings?: FeishuMappingEntry[];
  logs?: FeishuNotificationLogEntry[];
  error?: string;
  message?: string;
}

/**
 * Fetches Feishu & Internal Email configuration, GATE Users, Feishu_Mappings,
 * and recent Notification_Log entries via the Google Apps Script Webhook.
 */
export async function fetchFeishuAdminData(): Promise<FeishuAdminDataResponse> {
  const res = await callWebhookActionRaw('get_feishu_admin_data', {
    sessionToken: getSessionTokenForWebhook()
  });
  if (!res) {
    return {
      success: false,
      error: 'Gagal menghubungi server Webhook. Pastikan kode webhook.gs terbaru (v3.17.7) sudah di-deploy di Google Apps Script.'
    };
  }
  return res as FeishuAdminDataResponse;
}

/**
 * Saves Feishu & Internal Email configuration (System_Config + optional
 * FEISHU_APP_ID / FEISHU_APP_SECRET in ScriptProperties).
 */
export async function saveFeishuAdminConfig(
  config: Partial<FeishuAdminConfig>
): Promise<FeishuAdminDataResponse> {
  const res = await callWebhookActionRaw('save_feishu_config', {
    sessionToken: getSessionTokenForWebhook(),
    config
  });
  if (!res) {
    return {
      success: false,
      error: 'Gagal menghubungi server Webhook saat menyimpan konfigurasi.'
    };
  }
  return res as FeishuAdminDataResponse;
}

/**
 * Adds or updates a row in Feishu_Mappings.
 */
export async function upsertFeishuMapping(
  mapping: FeishuMappingEntry
): Promise<{
  success: boolean;
  message?: string;
  error?: string;
  mappings?: FeishuMappingEntry[];
}> {
  const res = await callWebhookActionRaw('upsert_feishu_mapping', {
    sessionToken: getSessionTokenForWebhook(),
    mapping
  });
  if (!res) {
    return {
      success: false,
      error: 'Gagal menghubungi server Webhook saat menyimpan mapping Feishu.'
    };
  }
  return res;
}

/**
 * Automatically looks up Feishu Open ID(s) from email(s) or mobile number(s)
 * via Feishu Contact API (`contact/v3/users/batch_get_id`) and saves matches
 * to Feishu_Mappings.
 */
export async function autoLookupFeishuOpenIds(params: {
  emails?: string[];
  mobiles?: string[];
  gateEmail?: string;
}): Promise<{
  success: boolean;
  matchedCount?: number;
  unmatchedEmails?: string[];
  mappings?: FeishuMappingEntry[];
  message?: string;
  error?: string;
}> {
  const res = await callWebhookActionRaw('lookup_feishu_open_id', {
    sessionToken: getSessionTokenForWebhook(),
    ...params
  });
  if (!res) {
    return {
      success: false,
      error: 'Gagal menghubungi server Webhook saat melakukan Auto-Lookup Open ID.'
    };
  }
  return res;
}

/**
 * Tests Feishu Bot connection (and optionally sends a test Interactive Card
 * to `targetOpenId` and/or a test HTML Email to `targetEmail`).
 */
export async function testFeishuAndEmailNotification(params: {
  targetOpenId?: string;
  targetEmail?: string;
}): Promise<{
  success: boolean;
  message?: string;
  error?: string;
  feishu?: {
    success: boolean;
    tokenOk: boolean;
    sendOk: boolean;
    messageId?: string;
    error?: string;
  };
  email?: {
    attempted: boolean;
    ok: boolean;
    error?: string;
  };
}> {
  const res = await callWebhookActionRaw('test_feishu_notify', {
    sessionToken: getSessionTokenForWebhook(),
    ...params
  });
  if (!res) {
    return {
      success: false,
      error: 'Gagal menghubungi server Webhook saat menguji notifikasi.'
    };
  }
  return res;
}

/**
 * Sends a polite 1-click Approval Reminder via Feishu Interactive Card and
 * Internal Company Email to the project's Site Manager (PENDING_SM) or
 * Project Manager (PENDING_PM), guarded by a 4-hour anti-spam window.
 */
export async function sendApprovalReminder(params: {
  txId: string;
  voucherNo?: string;
  customNote?: string;
}): Promise<{
  success: boolean;
  alreadyRemindedRecently?: boolean;
  sentCount?: number;
  emailSentCount?: number;
  recipients?: string[];
  message?: string;
  error?: string;
}> {
  const res = await callWebhookActionRaw('send_approval_reminder', {
    sessionToken: getSessionTokenForWebhook(),
    ...params
  });
  if (!res) {
    return {
      success: false,
      error: 'Gagal menghubungi server Webhook saat mengirim pengingat approval.'
    };
  }
  return res;
}
