import { initializeApp } from 'firebase/app';
import {
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  onSnapshot,
  serverTimestamp,
  setDoc,
  writeBatch,
  type Timestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

// ===== Authorized Administrators =====
const ADMIN_EMAILS = new Set<string>([
  'philiponchang@gmail.com',
  'philip_liao@arlitech.com.tw',
]);

// ===== Blueprint Validation Constants (Synced with firebase-blueprint.json) =====
const EMAIL_REGEX = /^[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}$/;
const DOMAIN_REGEX = /^(|[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+)$/;
const MAX_NOTICE_TITLE = 120;
const MAX_NOTICE_MESSAGE = 500;
const MAX_DOMAIN = 100;
const MAX_EMAIL = 120;
const MAX_NOTE = 200;
const MAX_ENTRIES = 200;
const MIN_PASSCODE = 6;
const MAX_PASSCODE = 64;

const SESSION_ADMIN_KEY = 'hvdc_admin_session_v2';
const SESSION_VISITOR_KEY = 'hvdc_visitor_session_v2';
const TOKEN_SALT = ':arlitech-hvdc-admin-v2';
const GUEST_SALT = ':arlitech-hvdc-guest-v2';

type AccessMode = 'public' | 'restricted' | 'disabled';

interface AccessPolicyDoc {
  mode: AccessMode;
  allowedDomain: string;
  guestCodeHash: string;
  noticeTitle: string;
  noticeMessage: string;
  vaultInitialized: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

interface DirectoryEntry {
  grantId: string;
  email: string;
  note: string;
  role: 'viewer';
  status: 'active' | 'revoked';
  addedAt: string;
}

interface AdminSession {
  email: string;
  token: string;
}

interface VisitorSession {
  type: 'email' | 'guestCode';
  email?: string;
  grantId?: string;
  codeHash?: string;
}

// ===== Structured Firestore Error Handling =====
enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

// ===== Firebase Initialization (Firestore Only — No Google Account Login) =====
const app = initializeApp(firebaseConfig);
const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);

function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: null,
      email: state.adminSession?.email ?? state.visitorSession?.email ?? null,
      emailVerified: null,
      isAnonymous: null,
      tenantId: null,
      providerInfo: [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

// ===== Cryptographic Hashing (Matches Firestore hashing.sha256().toHexString().lower()) =====
async function sha256Hex(raw: string): Promise<string> {
  const data = new TextEncoder().encode(raw);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const bytes = new Uint8Array(hashBuffer);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function deriveAdminToken(passcode: string): Promise<string> {
  return sha256Hex(passcode + TOKEN_SALT);
}

async function deriveGuestCodeHash(code: string): Promise<string> {
  return sha256Hex(code.trim() + GUEST_SALT);
}

async function emailToGrantId(email: string): Promise<string> {
  return sha256Hex(email.trim().toLowerCase());
}

function getLang(): 'zh' | 'en' {
  const activeBtn = document.querySelector('#langToggle .lt-btn.on');
  return activeBtn?.getAttribute('data-lang') === 'en' ? 'en' : 'zh';
}

function escapeHtml(raw: string): string {
  return String(raw)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// ===== Session Persistence Helpers =====
function loadAdminSession(): AdminSession | null {
  try {
    const raw = sessionStorage.getItem(SESSION_ADMIN_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AdminSession>;
    if (
      typeof parsed.email === 'string' &&
      ADMIN_EMAILS.has(parsed.email.toLowerCase()) &&
      typeof parsed.token === 'string' &&
      /^[a-f0-9]{64}$/.test(parsed.token)
    ) {
      return { email: parsed.email.toLowerCase(), token: parsed.token };
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function saveAdminSession(session: AdminSession | null): void {
  try {
    if (session) sessionStorage.setItem(SESSION_ADMIN_KEY, JSON.stringify(session));
    else sessionStorage.removeItem(SESSION_ADMIN_KEY);
  } catch {
    // ignore storage errors
  }
}

function loadVisitorSession(): VisitorSession | null {
  try {
    const raw = sessionStorage.getItem(SESSION_VISITOR_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<VisitorSession>;
    if (parsed.type === 'email' && typeof parsed.email === 'string' && typeof parsed.grantId === 'string') {
      return { type: 'email', email: parsed.email.toLowerCase(), grantId: parsed.grantId };
    }
    if (parsed.type === 'guestCode' && typeof parsed.codeHash === 'string') {
      return { type: 'guestCode', codeHash: parsed.codeHash };
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function saveVisitorSession(session: VisitorSession | null): void {
  try {
    if (session) sessionStorage.setItem(SESSION_VISITOR_KEY, JSON.stringify(session));
    else sessionStorage.removeItem(SESSION_VISITOR_KEY);
  } catch {
    // ignore storage errors
  }
}

// ===== Copy Dictionary (CN / EN) =====
const COPY = {
  zh: {
    adminBtnTitle: '管理員存取權限控制面板',
    modalTitle: '存取權限控制面板',
    modalSub: 'Arlitech People only',
    close: '關閉',
    signOut: '登出管理員',
    authAdminsLabel: '授權管理員',
    setupTitle: '首次設定管理員通行碼',
    setupDesc:
      '首次啟用存取控制面板時，請選擇您的管理員 Email 並設定一組管理員通行碼（至少 6 碼）。設定後，兩位授權管理員即可直接以此通行碼登入管理，無需 Google 帳號。',
    setupEmailLabel: '選擇授權管理員 Email',
    setupPassLabel: '設定管理員通行碼（6～64 字元）',
    setupConfirmLabel: '再次確認通行碼',
    setupSubmit: '完成初始化並進入控制面板',
    loginTitle: '管理員驗證（無需 Google 登入）',
    loginDesc:
      '請輸入授權管理員 Email 與管理員通行碼以管理訪客存取權限。一般訪客僅具唯讀權限，無法進入設定。',
    loginEmailLabel: '管理員 Email',
    loginEmailPlaceholder: 'philiponchang@gmail.com 或 philip_liao@arlitech.com.tw',
    loginPassLabel: '管理員通行碼',
    loginPassPlaceholder: '請輸入管理員通行碼',
    loginSubmit: '進入控制面板',
    policySection: '1. 網址存取模式（所有訪客皆為唯讀）',
    modePublicTitle: '公開唯讀（Public）',
    modePublicDesc: '任何持有網址的人皆可直接瀏覽，無需驗證，無法修改任何資料。',
    modeRestrictedTitle: '授權訪客唯讀（Restricted）',
    modeRestrictedDesc: '訪客輸入授權 Email、公司網域 Email 或訪客通行碼即可唯讀瀏覽（免 Google 登入）。',
    modeDisabledTitle: '僅限管理員（Admin Only）',
    modeDisabledDesc: '鎖定此網址，僅兩位授權管理員可瀏覽與管理。',
    allowedDomainLabel: '授權公司網域（選填，例：arlitech.com.tw）',
    allowedDomainPlaceholder: '留空代表僅允許下方名單或訪客通行碼',
    guestCodeLabel: '訪客共用通行碼（選填，已設定：{status}）',
    guestCodeSet: '已啟用',
    guestCodeUnset: '未設定',
    guestCodePlaceholder: '輸入新通行碼以設定／更換（留空維持現狀）',
    clearGuestCode: '清除訪客共用通行碼',
    noticeTitleLabel: '存取管制提示標題',
    noticeMsgLabel: '存取管制說明文字',
    savePolicy: '儲存存取政策',
    saving: '儲存中…',
    savedPolicy: '已更新網址存取政策',
    grantsSection: '2. 授權訪客名單（唯讀 Allowlist）',
    grantEmailPlaceholder: '輸入訪客 Email（支援逗號或換行批次新增）',
    grantNotePlaceholder: '備註（選填：姓名／公司／部門）',
    grantAddBtn: '授予唯讀權限',
    grantsEmpty: '尚未新增授權訪客。',
    colEmail: '授權訪客 Email',
    colRole: '權限',
    colStatus: '狀態',
    colNote: '備註',
    colAction: '操作',
    roleViewer: '唯讀',
    statusActive: '有效',
    statusRevoked: '已撤銷',
    btnRevoke: '撤銷',
    btnRestore: '恢復',
    btnRemove: '刪除',
    rotateSummary: '變更管理員通行碼',
    rotateNewLabel: '新管理員通行碼（6～64 字元）',
    rotateConfirmLabel: '再次確認新通行碼',
    rotateSubmit: '更新通行碼',
    rotatedOk: '管理員通行碼已更新',
    badgePublic: '公開唯讀',
    badgeRestricted: '授權制唯讀',
    badgeDisabled: '僅限管理員',
    gateBadge: '唯讀存取管制 · 免 Google 登入',
    gateDefaultTitle: '此研究報告需授權方可瀏覽',
    gateDefaultMsg:
      '本網址由管理員控管瀏覽權限，所有訪客均為唯讀模式。請輸入授權 Email 或訪客通行碼驗證瀏覽資格。',
    gateDisabledMsg: '本網址目前設定為僅限管理員瀏覽。若您是管理員，請點選下方管理員登入。',
    gateEmailLabel: '授權訪客 Email',
    gateEmailPlaceholder: '請輸入您的 Email（例：name@arlitech.com.tw）',
    gateCodeLabel: '或輸入訪客通行碼',
    gateCodePlaceholder: '請輸入管理員提供的訪客通行碼',
    gateSubmit: '驗證並瀏覽（唯讀）',
    gateAdminBtn: '管理員登入',
    gateAdminHint: '此為管理員帳號，請改用「管理員登入」並輸入管理員通行碼。',
    gateDenied: '此 Email 或通行碼尚未獲得本網址的唯讀瀏覽授權，請聯繫管理員。',
    errNotAdminEmail:
      '一般訪客為唯讀模式，僅授權管理員（philiponchang@gmail.com、philip_liao@arlitech.com.tw）可進入控制面板。',
    errShortPass: '通行碼長度須為 6～64 個字元。',
    errMismatchPass: '兩次輸入的通行碼不一致。',
    errWrongPass: '管理員通行碼不正確，請重新輸入。',
    errInvalidEmail: '請輸入有效的 Email 格式。',
    errInvalidDomain: '網域格式不正確（請輸入如 arlitech.com.tw，不要包含 http:// 或 @）。',
    errTitleRequired: '請輸入提示標題（最多 120 字）。',
    errMaxEntries: '授權名單上限為 200 筆。',
    errGeneral: '操作失敗：',
    verifying: '驗證中…',
  },
  en: {
    adminBtnTitle: 'Admin Access Control Panel',
    modalTitle: 'URL Access Control Panel',
    modalSub: 'Arlitech People only',
    close: 'Close',
    signOut: 'Sign Out',
    authAdminsLabel: 'Authorized Administrators',
    setupTitle: 'First-Time Admin Passcode Setup',
    setupDesc:
      'Choose your authorized administrator email and create an Admin Passcode (6+ chars). Both authorized administrators can then sign in directly without a Google account.',
    setupEmailLabel: 'Authorized Administrator Email',
    setupPassLabel: 'Create Admin Passcode (6–64 chars)',
    setupConfirmLabel: 'Confirm Admin Passcode',
    setupSubmit: 'Initialize & Open Control Panel',
    loginTitle: 'Administrator Sign-In (No Google Login)',
    loginDesc:
      'Enter an authorized administrator email and Admin Passcode to manage who can visit this URL. Visitors are view-only and cannot make changes.',
    loginEmailLabel: 'Administrator Email',
    loginEmailPlaceholder: 'philiponchang@gmail.com or philip_liao@arlitech.com.tw',
    loginPassLabel: 'Admin Passcode',
    loginPassPlaceholder: 'Enter Admin Passcode',
    loginSubmit: 'Open Control Panel',
    policySection: '1. URL Accessibility Mode (All Visitors View-Only)',
    modePublicTitle: 'Public (View-Only)',
    modePublicDesc: 'Anyone with this URL can view immediately in read-only mode.',
    modeRestrictedTitle: 'Restricted (Authorized Visitors Only)',
    modeRestrictedDesc:
      'Visitors verify with an authorized email, company domain email, or guest code (no Google login).',
    modeDisabledTitle: 'Admin Only (Locked)',
    modeDisabledDesc: 'Lock this URL so only the two authorized administrators can view.',
    allowedDomainLabel: 'Authorized Email Domain (Optional, e.g. arlitech.com.tw)',
    allowedDomainPlaceholder: 'Leave blank to use individual allowlist or guest code only',
    guestCodeLabel: 'Shared Guest Access Code (Optional, currently: {status})',
    guestCodeSet: 'Active',
    guestCodeUnset: 'Not Set',
    guestCodePlaceholder: 'Enter new guest code to set/change (leave blank to keep current)',
    clearGuestCode: 'Clear shared guest access code',
    noticeTitleLabel: 'Access Gate Heading',
    noticeMsgLabel: 'Access Gate Message',
    savePolicy: 'Save Access Policy',
    saving: 'Saving…',
    savedPolicy: 'URL access policy updated',
    grantsSection: '2. Authorized Visitors (View-Only Allowlist)',
    grantEmailPlaceholder: 'Visitor email(s) — comma or newline separated',
    grantNotePlaceholder: 'Note (optional: name / company / team)',
    grantAddBtn: 'Grant View-Only Access',
    grantsEmpty: 'No individual visitors authorized yet.',
    colEmail: 'Authorized Email',
    colRole: 'Access',
    colStatus: 'Status',
    colNote: 'Note',
    colAction: 'Actions',
    roleViewer: 'View Only',
    statusActive: 'Active',
    statusRevoked: 'Revoked',
    btnRevoke: 'Revoke',
    btnRestore: 'Restore',
    btnRemove: 'Remove',
    rotateSummary: 'Change Admin Passcode',
    rotateNewLabel: 'New Admin Passcode (6–64 chars)',
    rotateConfirmLabel: 'Confirm New Passcode',
    rotateSubmit: 'Update Passcode',
    rotatedOk: 'Admin passcode updated',
    badgePublic: 'Public View-Only',
    badgeRestricted: 'Restricted View-Only',
    badgeDisabled: 'Admin Only',
    gateBadge: 'VIEW-ONLY ACCESS · NO GOOGLE LOGIN',
    gateDefaultTitle: 'Authorization Required to View',
    gateDefaultMsg:
      'Access to this URL is managed by administrators. All visitors are view-only. Enter your authorized email or guest code to continue.',
    gateDisabledMsg:
      'This URL is currently restricted to administrators only. Click Administrator Sign-In below if you are an administrator.',
    gateEmailLabel: 'Authorized Visitor Email',
    gateEmailPlaceholder: 'Enter your email (e.g. name@arlitech.com.tw)',
    gateCodeLabel: 'Or Enter Guest Access Code',
    gateCodePlaceholder: 'Enter guest access code from administrator',
    gateSubmit: 'Verify & View (Read-Only)',
    gateAdminBtn: 'Administrator Sign-In',
    gateAdminHint:
      'This is an administrator account. Please click Administrator Sign-In and enter the Admin Passcode.',
    gateDenied:
      'This email or access code is not currently authorized to view this URL. Please contact an administrator.',
    errNotAdminEmail:
      'Visitors have view-only access. Only philiponchang@gmail.com and philip_liao@arlitech.com.tw can access Admin settings.',
    errShortPass: 'Passcode must be 6–64 characters.',
    errMismatchPass: 'Passcodes do not match.',
    errWrongPass: 'Incorrect Admin Passcode. Please try again.',
    errInvalidEmail: 'Please enter a valid email address.',
    errInvalidDomain: 'Invalid domain format (e.g. arlitech.com.tw, without http:// or @).',
    errTitleRequired: 'Please enter a notice heading (max 120 chars).',
    errMaxEntries: 'Maximum of 200 authorized visitor entries reached.',
    errGeneral: 'Operation failed: ',
    verifying: 'Verifying…',
  },
} as const;

// ===== Runtime State =====
const DEFAULT_POLICY: AccessPolicyDoc = {
  mode: 'public',
  allowedDomain: '',
  guestCodeHash: '',
  noticeTitle: '此研究報告需授權方可瀏覽',
  noticeMessage:
    '本網址由管理員控管瀏覽權限，所有訪客均為唯讀模式。請輸入授權 Email 或訪客通行碼驗證瀏覽資格。',
  vaultInitialized: false,
};

const state = {
  policyLoaded: false,
  policyExists: false,
  policy: { ...DEFAULT_POLICY } as AccessPolicyDoc,
  adminSession: loadAdminSession(),
  adminVerified: false,
  directoryExists: false,
  directoryEntries: [] as DirectoryEntry[],
  visitorSession: loadVisitorSession(),
  visitorGrantChecked: true,
  visitorGrantActive: false,
  modalOpen: false,
  busy: false,
  feedback: { type: '' as '' | 'ok' | 'err', msg: '' },
  gateFeedback: '',
};

let unsubDirectory: Unsubscribe | null = null;
let unsubVisitorGrant: Unsubscribe | null = null;

function clearDirectorySub(): void {
  if (unsubDirectory) {
    unsubDirectory();
    unsubDirectory = null;
  }
  state.directoryEntries = [];
  state.directoryExists = false;
}

function clearVisitorGrantSub(): void {
  if (unsubVisitorGrant) {
    unsubVisitorGrant();
    unsubVisitorGrant = null;
  }
}

// ===== Access Check Logic =====
function isVisitorAuthorized(): boolean {
  if (state.adminVerified && state.adminSession) return true;
  if (state.policy.mode === 'public') return true;
  if (state.policy.mode === 'disabled') return false;

  // restricted mode
  const vs = state.visitorSession;
  if (!vs) return false;
  if (vs.type === 'guestCode') {
    return Boolean(state.policy.guestCodeHash && vs.codeHash === state.policy.guestCodeHash);
  }
  if (vs.type === 'email' && vs.email) {
    const emailLower = vs.email.trim().toLowerCase();
    const domain = (state.policy.allowedDomain || '').trim().toLowerCase();
    if (domain && emailLower.endsWith('@' + domain)) return true;
    return state.visitorGrantActive;
  }
  return false;
}

// ===== Firestore Subscriptions =====
function subscribePolicy(): void {
  const ref = doc(db, 'access_config', 'policy');
  onSnapshot(
    ref,
    (snap) => {
      state.policyLoaded = true;
      state.policyExists = snap.exists();
      if (snap.exists()) {
        const d = snap.data();
        state.policy = {
          mode:
            d.mode === 'restricted' || d.mode === 'disabled' || d.mode === 'public'
              ? d.mode
              : 'public',
          allowedDomain: typeof d.allowedDomain === 'string' ? d.allowedDomain : '',
          guestCodeHash: typeof d.guestCodeHash === 'string' ? d.guestCodeHash : '',
          noticeTitle: typeof d.noticeTitle === 'string' ? d.noticeTitle : DEFAULT_POLICY.noticeTitle,
          noticeMessage:
            typeof d.noticeMessage === 'string' ? d.noticeMessage : DEFAULT_POLICY.noticeMessage,
          vaultInitialized: d.vaultInitialized === true,
          createdAt: d.createdAt ?? null,
          updatedAt: d.updatedAt ?? null,
        };
      } else {
        state.policy = { ...DEFAULT_POLICY };
      }
      renderAll();
    },
    (error) => {
      state.policyLoaded = true;
      renderAll();
      try {
        handleFirestoreError(error, OperationType.GET, 'access_config/policy');
      } catch {
        // logged
      }
    },
  );
}

function subscribeAdminDirectory(session: AdminSession): void {
  clearDirectorySub();
  const path = `admin_directory/${session.token}`;
  unsubDirectory = onSnapshot(
    doc(db, 'admin_directory', session.token),
    (snap) => {
      state.adminVerified = true;
      state.directoryExists = snap.exists();
      if (snap.exists()) {
        const d = snap.data();
        const rawEntries = Array.isArray(d.entries) ? d.entries : [];
        state.directoryEntries = rawEntries
          .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
          .map((item) => ({
            grantId: String(item.grantId || ''),
            email: String(item.email || ''),
            note: String(item.note || ''),
            role: 'viewer' as const,
            status: item.status === 'revoked' ? ('revoked' as const) : ('active' as const),
            addedAt: String(item.addedAt || ''),
          }))
          .sort((a, b) => a.email.localeCompare(b.email));
      } else {
        state.directoryEntries = [];
      }
      renderAll();
    },
    () => {
      // Stored session token is invalid (e.g. passcode was rotated by the other admin)
      state.adminVerified = false;
      state.adminSession = null;
      saveAdminSession(null);
      clearDirectorySub();
      renderAll();
    },
  );
}

function subscribeVisitorGrant(grantId: string): void {
  clearVisitorGrantSub();
  state.visitorGrantChecked = false;
  state.visitorGrantActive = false;
  const path = `access_grants/${grantId}`;
  unsubVisitorGrant = onSnapshot(
    doc(db, 'access_grants', grantId),
    (snap) => {
      state.visitorGrantChecked = true;
      if (snap.exists()) {
        const d = snap.data();
        state.visitorGrantActive = d.status === 'active' && d.role === 'viewer';
      } else {
        state.visitorGrantActive = false;
      }
      renderAll();
    },
    (error) => {
      state.visitorGrantChecked = true;
      state.visitorGrantActive = false;
      renderAll();
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch {
        // logged
      }
    },
  );
}

// ===== Admin Authentication Actions (Zero Google Login) =====
async function initializeAdminVault(
  emailRaw: string,
  passcode: string,
  confirmPasscode: string,
): Promise<void> {
  const t = COPY[getLang()];
  const email = emailRaw.trim().toLowerCase();
  if (!ADMIN_EMAILS.has(email)) {
    state.feedback = { type: 'err', msg: t.errNotAdminEmail };
    renderModal();
    return;
  }
  if (passcode.length < MIN_PASSCODE || passcode.length > MAX_PASSCODE) {
    state.feedback = { type: 'err', msg: t.errShortPass };
    renderModal();
    return;
  }
  if (passcode !== confirmPasscode) {
    state.feedback = { type: 'err', msg: t.errMismatchPass };
    renderModal();
    return;
  }

  state.busy = true;
  state.feedback = { type: '', msg: '' };
  renderModal();

  try {
    const adminToken = await deriveAdminToken(passcode);
    const tokenHash = await sha256Hex(adminToken);

    // Step 1: Create read-blocked admin_vault/credentials (only succeeds once if not yet created)
    await setDoc(doc(db, 'admin_vault', 'credentials'), {
      tokenHash,
      setupByEmail: email,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // Step 2: Atomic batch writing write_proof + initial access_config/policy + admin_directory/{adminToken}
    const batch = writeBatch(db);
    batch.set(doc(db, 'admin_vault', 'write_proof'), {
      actorEmail: email,
      adminToken,
      ts: serverTimestamp(),
    });
    batch.set(doc(db, 'access_config', 'policy'), {
      mode: 'public',
      allowedDomain: '',
      guestCodeHash: '',
      noticeTitle: DEFAULT_POLICY.noticeTitle,
      noticeMessage: DEFAULT_POLICY.noticeMessage,
      vaultInitialized: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'admin_directory', adminToken), {
      entries: [],
      updatedByEmail: email,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();

    const session: AdminSession = { email, token: adminToken };
    state.adminSession = session;
    state.adminVerified = true;
    saveAdminSession(session);
    subscribeAdminDirectory(session);
  } catch (error) {
    state.feedback = {
      type: 'err',
      msg: t.errGeneral + (error instanceof Error ? error.message : String(error)),
    };
    try {
      handleFirestoreError(error, OperationType.CREATE, 'admin_vault/credentials');
    } catch {
      // logged
    }
  } finally {
    state.busy = false;
    renderAll();
  }
}

async function signInAdmin(emailRaw: string, passcode: string): Promise<void> {
  const t = COPY[getLang()];
  const email = emailRaw.trim().toLowerCase();
  if (!ADMIN_EMAILS.has(email)) {
    state.feedback = { type: 'err', msg: t.errNotAdminEmail };
    renderModal();
    return;
  }
  if (!passcode) {
    state.feedback = { type: 'err', msg: t.errWrongPass };
    renderModal();
    return;
  }

  state.busy = true;
  state.feedback = { type: '', msg: '' };
  renderModal();

  try {
    const adminToken = await deriveAdminToken(passcode);
    // Cryptographically verify token against Firestore rule isValidAdminToken(tokenDocId)
    await getDoc(doc(db, 'admin_directory', adminToken));
    const session: AdminSession = { email, token: adminToken };
    state.adminSession = session;
    state.adminVerified = true;
    saveAdminSession(session);
    subscribeAdminDirectory(session);
  } catch {
    state.feedback = { type: 'err', msg: t.errWrongPass };
  } finally {
    state.busy = false;
    renderAll();
  }
}

function signOutAdmin(): void {
  state.adminSession = null;
  state.adminVerified = false;
  state.feedback = { type: '', msg: '' };
  saveAdminSession(null);
  clearDirectorySub();
  renderAll();
}

// ===== Admin Write Operations (Atomic Batch with write_proof) =====
async function saveAccessPolicy(
  mode: AccessMode,
  allowedDomainRaw: string,
  guestCodeRaw: string,
  clearGuestCode: boolean,
  noticeTitleRaw: string,
  noticeMessageRaw: string,
): Promise<void> {
  const t = COPY[getLang()];
  if (!state.adminVerified || !state.adminSession) return;

  const allowedDomain = allowedDomainRaw.trim().toLowerCase().slice(0, MAX_DOMAIN);
  const noticeTitle = noticeTitleRaw.trim().slice(0, MAX_NOTICE_TITLE);
  const noticeMessage = noticeMessageRaw.trim().slice(0, MAX_NOTICE_MESSAGE);

  if (!noticeTitle) {
    state.feedback = { type: 'err', msg: t.errTitleRequired };
    renderModal();
    return;
  }
  if (!DOMAIN_REGEX.test(allowedDomain)) {
    state.feedback = { type: 'err', msg: t.errInvalidDomain };
    renderModal();
    return;
  }

  let nextGuestCodeHash = state.policy.guestCodeHash || '';
  if (clearGuestCode) {
    nextGuestCodeHash = '';
  } else if (guestCodeRaw.trim()) {
    nextGuestCodeHash = await deriveGuestCodeHash(guestCodeRaw.trim());
  }

  state.busy = true;
  state.feedback = { type: '', msg: '' };
  renderModal();

  const path = 'access_config/policy';
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'admin_vault', 'write_proof'), {
      actorEmail: state.adminSession.email,
      adminToken: state.adminSession.token,
      ts: serverTimestamp(),
    });

    if (state.policyExists) {
      batch.update(doc(db, 'access_config', 'policy'), {
        mode,
        allowedDomain,
        guestCodeHash: nextGuestCodeHash,
        noticeTitle,
        noticeMessage,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(doc(db, 'access_config', 'policy'), {
        mode,
        allowedDomain,
        guestCodeHash: nextGuestCodeHash,
        noticeTitle,
        noticeMessage,
        vaultInitialized: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    state.feedback = { type: 'ok', msg: t.savedPolicy };
  } catch (error) {
    state.feedback = {
      type: 'err',
      msg: t.errGeneral + (error instanceof Error ? error.message : String(error)),
    };
    try {
      handleFirestoreError(error, OperationType.WRITE, path);
    } catch {
      // logged
    }
  } finally {
    state.busy = false;
    renderModal();
  }
}

async function grantVisitorEmails(emailsRaw: string, noteRaw: string): Promise<boolean> {
  const t = COPY[getLang()];
  if (!state.adminVerified || !state.adminSession) return false;

  const rawTokens = emailsRaw
    .split(/[\s,;]+/)
    .map((s) => s.trim().toLowerCase().slice(0, MAX_EMAIL))
    .filter(Boolean);

  if (rawTokens.length === 0) {
    state.feedback = { type: 'err', msg: t.errInvalidEmail };
    renderModal();
    return false;
  }

  const invalid = rawTokens.find((em) => !EMAIL_REGEX.test(em));
  if (invalid) {
    state.feedback = { type: 'err', msg: `${t.errInvalidEmail} (${invalid})` };
    renderModal();
    return false;
  }

  const uniqueEmails = Array.from(new Set(rawTokens));
  const note = noteRaw.trim().slice(0, MAX_NOTE);

  const nextEntries = [...state.directoryEntries];
  const nowIso = new Date().toISOString().slice(0, 10);

  const hashedList: { email: string; grantId: string; isExisting: boolean }[] = [];
  for (const email of uniqueEmails) {
    const grantId = await emailToGrantId(email);
    const idx = nextEntries.findIndex((e) => e.grantId === grantId);
    if (idx >= 0) {
      nextEntries[idx] = {
        ...nextEntries[idx],
        status: 'active',
        note: note || nextEntries[idx].note,
      };
      hashedList.push({ email, grantId, isExisting: true });
    } else {
      if (nextEntries.length >= MAX_ENTRIES) {
        state.feedback = { type: 'err', msg: t.errMaxEntries };
        renderModal();
        return false;
      }
      nextEntries.push({
        grantId,
        email,
        note,
        role: 'viewer',
        status: 'active',
        addedAt: nowIso,
      });
      hashedList.push({ email, grantId, isExisting: false });
    }
  }

  state.busy = true;
  state.feedback = { type: '', msg: '' };
  renderModal();

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'admin_vault', 'write_proof'), {
      actorEmail: state.adminSession.email,
      adminToken: state.adminSession.token,
      ts: serverTimestamp(),
    });

    for (const item of hashedList) {
      const gRef = doc(db, 'access_grants', item.grantId);
      const snap = await getDoc(gRef);
      if (snap.exists()) {
        batch.update(gRef, {
          status: 'active',
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(gRef, {
          role: 'viewer',
          status: 'active',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }

    const dirRef = doc(db, 'admin_directory', state.adminSession.token);
    if (state.directoryExists) {
      batch.update(dirRef, {
        entries: nextEntries,
        updatedByEmail: state.adminSession.email,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(dirRef, {
        entries: nextEntries,
        updatedByEmail: state.adminSession.email,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return true;
  } catch (error) {
    state.feedback = {
      type: 'err',
      msg: t.errGeneral + (error instanceof Error ? error.message : String(error)),
    };
    try {
      handleFirestoreError(error, OperationType.WRITE, 'access_grants');
    } catch {
      // logged
    }
    return false;
  } finally {
    state.busy = false;
    renderModal();
  }
}

async function setGrantStatus(grantId: string, status: 'active' | 'revoked'): Promise<void> {
  if (!state.adminVerified || !state.adminSession) return;
  const nextEntries = state.directoryEntries.map((e) =>
    e.grantId === grantId ? { ...e, status } : e,
  );
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'admin_vault', 'write_proof'), {
      actorEmail: state.adminSession.email,
      adminToken: state.adminSession.token,
      ts: serverTimestamp(),
    });
    const gRef = doc(db, 'access_grants', grantId);
    const snap = await getDoc(gRef);
    if (snap.exists()) {
      batch.update(gRef, { status, updatedAt: serverTimestamp() });
    } else {
      batch.set(gRef, {
        role: 'viewer',
        status,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    batch.update(doc(db, 'admin_directory', state.adminSession.token), {
      entries: nextEntries,
      updatedByEmail: state.adminSession.email,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.UPDATE, `access_grants/${grantId}`);
    } catch {
      // logged
    }
  }
}

async function deleteGrant(grantId: string): Promise<void> {
  if (!state.adminVerified || !state.adminSession) return;
  const nextEntries = state.directoryEntries.filter((e) => e.grantId !== grantId);
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'admin_vault', 'write_proof'), {
      actorEmail: state.adminSession.email,
      adminToken: state.adminSession.token,
      ts: serverTimestamp(),
    });
    batch.delete(doc(db, 'access_grants', grantId));
    batch.update(doc(db, 'admin_directory', state.adminSession.token), {
      entries: nextEntries,
      updatedByEmail: state.adminSession.email,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.DELETE, `access_grants/${grantId}`);
    } catch {
      // logged
    }
  }
}

async function rotateAdminPasscode(newPass: string, confirmPass: string): Promise<void> {
  const t = COPY[getLang()];
  if (!state.adminVerified || !state.adminSession) return;
  if (newPass.length < MIN_PASSCODE || newPass.length > MAX_PASSCODE) {
    state.feedback = { type: 'err', msg: t.errShortPass };
    renderModal();
    return;
  }
  if (newPass !== confirmPass) {
    state.feedback = { type: 'err', msg: t.errMismatchPass };
    renderModal();
    return;
  }

  state.busy = true;
  state.feedback = { type: '', msg: '' };
  renderModal();

  try {
    const oldToken = state.adminSession.token;
    const newToken = await deriveAdminToken(newPass);
    const newTokenHash = await sha256Hex(newToken);
    const entriesCopy = [...state.directoryEntries];

    const batch = writeBatch(db);
    batch.set(doc(db, 'admin_vault', 'write_proof'), {
      actorEmail: state.adminSession.email,
      adminToken: oldToken,
      ts: serverTimestamp(),
    });
    batch.update(doc(db, 'admin_vault', 'credentials'), {
      tokenHash: newTokenHash,
      updatedAt: serverTimestamp(),
    });
    if (newToken !== oldToken) {
      batch.set(doc(db, 'admin_directory', newToken), {
        entries: entriesCopy,
        updatedByEmail: state.adminSession.email,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.delete(doc(db, 'admin_directory', oldToken));
    }
    await batch.commit();

    const nextSession: AdminSession = { email: state.adminSession.email, token: newToken };
    state.adminSession = nextSession;
    saveAdminSession(nextSession);
    subscribeAdminDirectory(nextSession);
    state.feedback = { type: 'ok', msg: t.rotatedOk };
  } catch (error) {
    state.feedback = {
      type: 'err',
      msg: t.errGeneral + (error instanceof Error ? error.message : String(error)),
    };
    try {
      handleFirestoreError(error, OperationType.UPDATE, 'admin_vault/credentials');
    } catch {
      // logged
    }
  } finally {
    state.busy = false;
    renderModal();
  }
}

// ===== Visitor Gate Verification (No Google Login) =====
async function verifyVisitorAccess(emailRaw: string, guestCodeRaw: string): Promise<void> {
  const t = COPY[getLang()];
  state.gateFeedback = '';

  const code = guestCodeRaw.trim();
  const email = emailRaw.trim().toLowerCase().slice(0, MAX_EMAIL);

  // Path A: Guest Access Code
  if (code && state.policy.guestCodeHash) {
    const hash = await deriveGuestCodeHash(code);
    if (hash === state.policy.guestCodeHash) {
      const session: VisitorSession = { type: 'guestCode', codeHash: hash };
      state.visitorSession = session;
      saveVisitorSession(session);
      renderAll();
      return;
    }
  }

  // Path B: Authorized Visitor Email
  if (!email) {
    state.gateFeedback = t.gateDenied;
    renderGate();
    return;
  }
  if (!EMAIL_REGEX.test(email)) {
    state.gateFeedback = t.errInvalidEmail;
    renderGate();
    return;
  }
  // Prevent impersonating an admin email without passcode
  if (ADMIN_EMAILS.has(email)) {
    state.gateFeedback = t.gateAdminHint;
    renderGate();
    return;
  }

  const domain = (state.policy.allowedDomain || '').trim().toLowerCase();
  const grantId = await emailToGrantId(email);

  if (domain && email.endsWith('@' + domain)) {
    const session: VisitorSession = { type: 'email', email, grantId };
    state.visitorSession = session;
    state.visitorGrantChecked = true;
    state.visitorGrantActive = true;
    saveVisitorSession(session);
    renderAll();
    return;
  }

  state.busy = true;
  renderGate();
  try {
    const snap = await getDoc(doc(db, 'access_grants', grantId));
    if (snap.exists() && snap.data().status === 'active' && snap.data().role === 'viewer') {
      const session: VisitorSession = { type: 'email', email, grantId };
      state.visitorSession = session;
      saveVisitorSession(session);
      subscribeVisitorGrant(grantId);
      renderAll();
      return;
    }
    state.gateFeedback = t.gateDenied;
  } catch (error) {
    state.gateFeedback = t.gateDenied;
    try {
      handleFirestoreError(error, OperationType.GET, `access_grants/${grantId}`);
    } catch {
      // logged
    }
  } finally {
    state.busy = false;
    renderGate();
  }
}

// ===== DOM Rendering =====
function updateAdminButton(): void {
  const btn = document.getElementById('adminBtn');
  if (!btn) return;
  const t = COPY[getLang()];
  btn.setAttribute('title', t.adminBtnTitle);
  btn.classList.toggle('is-admin', state.adminVerified);
  btn.classList.toggle('is-restricted', state.policy.mode !== 'public');
}

function renderGate(): void {
  const gate = document.getElementById('accessGate');
  if (!gate) return;

  const mode = state.policy.mode;
  const needsGate =
    state.policyLoaded &&
    mode !== 'public' &&
    (!state.visitorGrantChecked || !isVisitorAuthorized());

  document.body.classList.toggle('access-locked', Boolean(needsGate));
  if (!needsGate) {
    gate.hidden = true;
    gate.innerHTML = '';
    return;
  }

  gate.hidden = false;
  const t = COPY[getLang()];
  const title = state.policy.noticeTitle || t.gateDefaultTitle;
  const msg =
    mode === 'disabled'
      ? state.policy.noticeMessage || t.gateDisabledMsg
      : state.policy.noticeMessage || t.gateDefaultMsg;

  let formHtml = '';
  if (!state.visitorGrantChecked) {
    formHtml = `<p class="ag-loading">${escapeHtml(t.verifying)}</p>`;
  } else if (mode === 'restricted') {
    const hasGuestCode = Boolean(state.policy.guestCodeHash);
    formHtml = `
      <form class="ag-req-form" id="agVerifyForm">
        <label for="agEmail">${escapeHtml(t.gateEmailLabel)}</label>
        <input type="email" id="agEmail" class="ag-input" maxlength="${MAX_EMAIL}" placeholder="${escapeHtml(t.gateEmailPlaceholder)}" autocomplete="email">
        ${
          hasGuestCode
            ? `<label for="agCode">${escapeHtml(t.gateCodeLabel)}</label>
               <input type="password" id="agCode" class="ag-input" maxlength="${MAX_PASSCODE}" placeholder="${escapeHtml(t.gateCodePlaceholder)}">`
            : ''
        }
        <div class="ag-actions">
          <button type="submit" class="ag-btn-primary" ${state.busy ? 'disabled' : ''}>${escapeHtml(state.busy ? t.verifying : t.gateSubmit)}</button>
          <button type="button" class="ag-btn-ghost" id="agAdminOpenBtn">${escapeHtml(t.gateAdminBtn)}</button>
        </div>
      </form>
    `;
  } else {
    formHtml = `
      <div class="ag-actions">
        <button type="button" class="ag-btn-primary" id="agAdminOpenBtn">${escapeHtml(t.gateAdminBtn)}</button>
      </div>
    `;
  }

  const fbHtml = state.gateFeedback
    ? `<div class="adm-fb err" style="margin-bottom:12px">${escapeHtml(state.gateFeedback)}</div>`
    : '';

  gate.innerHTML = `
    <div class="ag-card" role="dialog" aria-modal="true" aria-labelledby="agTitle">
      <div class="ag-top">
        <img src="/assets/aistudio/Arlitech_460x98_Transparent_33c14dfc.png" alt="Arlitech" class="ag-logo">
        <span class="ag-badge">${escapeHtml(t.gateBadge)}</span>
      </div>
      <h2 id="agTitle">${escapeHtml(title)}</h2>
      <p class="ag-msg">${escapeHtml(msg)}</p>
      ${fbHtml}
      ${formHtml}
    </div>
  `;

  gate.querySelector('#agVerifyForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const em = (gate.querySelector('#agEmail') as HTMLInputElement | null)?.value || '';
    const cd = (gate.querySelector('#agCode') as HTMLInputElement | null)?.value || '';
    void verifyVisitorAccess(em, cd);
  });
  gate.querySelector('#agAdminOpenBtn')?.addEventListener('click', openModal);
}

function renderModal(): void {
  const modal = document.getElementById('adminModal');
  if (!modal) return;
  if (!state.modalOpen) {
    modal.hidden = true;
    return;
  }
  modal.hidden = false;
  const t = COPY[getLang()];

  const fbHtml = state.feedback.msg
    ? `<div class="adm-fb ${state.feedback.type === 'err' ? 'err' : 'ok'}">${escapeHtml(state.feedback.msg)}</div>`
    : '';

  let contentHtml = '';
  if (!state.adminVerified) {
    const needsSetup = state.policyLoaded && !state.policy.vaultInitialized;
    if (needsSetup) {
      contentHtml = `
        <form class="adm-authbox" id="admSetupForm">
          <h4>${escapeHtml(t.setupTitle)}</h4>
          <p>${escapeHtml(t.setupDesc)}</p>
          ${fbHtml}
          <label class="adm-field">
            <span>${escapeHtml(t.setupEmailLabel)}</span>
            <select id="admSetupEmail" class="adm-select">
              <option value="philiponchang@gmail.com">philiponchang@gmail.com</option>
              <option value="philip_liao@arlitech.com.tw">philip_liao@arlitech.com.tw</option>
            </select>
          </label>
          <div class="adm-fields" style="margin-bottom:4px">
            <label class="adm-field">
              <span>${escapeHtml(t.setupPassLabel)}</span>
              <input type="password" id="admSetupPass" minlength="${MIN_PASSCODE}" maxlength="${MAX_PASSCODE}" required autocomplete="new-password">
            </label>
            <label class="adm-field">
              <span>${escapeHtml(t.setupConfirmLabel)}</span>
              <input type="password" id="admSetupConfirm" minlength="${MIN_PASSCODE}" maxlength="${MAX_PASSCODE}" required autocomplete="new-password">
            </label>
          </div>
          <div class="adm-row-acts">
            <button type="submit" class="adm-btn-primary" ${state.busy ? 'disabled' : ''}>${escapeHtml(state.busy ? t.saving : t.setupSubmit)}</button>
          </div>
        </form>
      `;
    } else {
      contentHtml = `
        <form class="adm-authbox" id="admLoginForm">
          <h4>${escapeHtml(t.loginTitle)}</h4>
          <p>${escapeHtml(t.loginDesc)}</p>
          <div class="adm-admins-pill">
            <span>${escapeHtml(t.authAdminsLabel)}:</span>
            <code>philiponchang@gmail.com</code>
            <code>philip_liao@arlitech.com.tw</code>
          </div>
          ${fbHtml}
          <div class="adm-fields" style="margin-bottom:4px">
            <label class="adm-field">
              <span>${escapeHtml(t.loginEmailLabel)}</span>
              <input type="email" id="admLoginEmail" maxlength="${MAX_EMAIL}" required placeholder="${escapeHtml(t.loginEmailPlaceholder)}" autocomplete="username">
            </label>
            <label class="adm-field">
              <span>${escapeHtml(t.loginPassLabel)}</span>
              <input type="password" id="admLoginPass" maxlength="${MAX_PASSCODE}" required placeholder="${escapeHtml(t.loginPassPlaceholder)}" autocomplete="current-password">
            </label>
          </div>
          <div class="adm-row-acts">
            <button type="submit" class="adm-btn-primary" ${state.busy ? 'disabled' : ''}>${escapeHtml(state.busy ? t.verifying : t.loginSubmit)}</button>
          </div>
        </form>
      `;
    }
  } else {
    const modeLabel =
      state.policy.mode === 'public'
        ? t.badgePublic
        : state.policy.mode === 'restricted'
          ? t.badgeRestricted
          : t.badgeDisabled;
    const modeCls =
      state.policy.mode === 'public'
        ? 'm-pub'
        : state.policy.mode === 'restricted'
          ? 'm-res'
          : 'm-dis';

    const guestStatusText = state.policy.guestCodeHash ? t.guestCodeSet : t.guestCodeUnset;

    const grantsRows =
      state.directoryEntries.length === 0
        ? `<tr><td colspan="5" class="adm-empty">${escapeHtml(t.grantsEmpty)}</td></tr>`
        : state.directoryEntries
            .map(
              (g) => `
          <tr>
            <td class="adm-mono">${escapeHtml(g.email)}</td>
            <td><span class="adm-tag t-view">${escapeHtml(t.roleViewer)}</span></td>
            <td><span class="adm-tag ${g.status === 'active' ? 't-act' : 't-rev'}">${escapeHtml(g.status === 'active' ? t.statusActive : t.statusRevoked)}</span></td>
            <td>${escapeHtml(g.note || '—')}</td>
            <td class="adm-td-acts">
              ${
                g.status === 'active'
                  ? `<button type="button" class="adm-mini" data-act="revoke" data-id="${escapeHtml(g.grantId)}">${escapeHtml(t.btnRevoke)}</button>`
                  : `<button type="button" class="adm-mini ok" data-act="restore" data-id="${escapeHtml(g.grantId)}">${escapeHtml(t.btnRestore)}</button>`
              }
              <button type="button" class="adm-mini del" data-act="remove-grant" data-id="${escapeHtml(g.grantId)}">${escapeHtml(t.btnRemove)}</button>
            </td>
          </tr>`,
            )
            .join('');

    contentHtml = `
      <div class="adm-bar">
        <div class="adm-who">
          <span class="adm-dot"></span>
          <b>${escapeHtml(state.adminSession?.email || '')}</b>
          <span class="adm-mode-pill ${modeCls}">${escapeHtml(modeLabel)}</span>
        </div>
        <button type="button" class="adm-btn-ghost" id="admSignOutBtn">${escapeHtml(t.signOut)}</button>
      </div>
      ${fbHtml}

      <form class="adm-sec" id="admPolicyForm">
        <h4>${escapeHtml(t.policySection)}</h4>
        <div class="adm-modes">
          <label class="adm-mcard ${state.policy.mode === 'public' ? 'on' : ''}">
            <input type="radio" name="admMode" value="public" ${state.policy.mode === 'public' ? 'checked' : ''}>
            <div><b>${escapeHtml(t.modePublicTitle)}</b><span>${escapeHtml(t.modePublicDesc)}</span></div>
          </label>
          <label class="adm-mcard ${state.policy.mode === 'restricted' ? 'on' : ''}">
            <input type="radio" name="admMode" value="restricted" ${state.policy.mode === 'restricted' ? 'checked' : ''}>
            <div><b>${escapeHtml(t.modeRestrictedTitle)}</b><span>${escapeHtml(t.modeRestrictedDesc)}</span></div>
          </label>
          <label class="adm-mcard ${state.policy.mode === 'disabled' ? 'on' : ''}">
            <input type="radio" name="admMode" value="disabled" ${state.policy.mode === 'disabled' ? 'checked' : ''}>
            <div><b>${escapeHtml(t.modeDisabledTitle)}</b><span>${escapeHtml(t.modeDisabledDesc)}</span></div>
          </label>
        </div>

        <div class="adm-fields">
          <label class="adm-field">
            <span>${escapeHtml(t.allowedDomainLabel)}</span>
            <input type="text" id="admDomain" maxlength="${MAX_DOMAIN}" value="${escapeHtml(state.policy.allowedDomain || '')}" placeholder="${escapeHtml(t.allowedDomainPlaceholder)}">
          </label>
          <label class="adm-field">
            <span>${escapeHtml(t.guestCodeLabel.replace('{status}', guestStatusText))}</span>
            <input type="password" id="admGuestCode" maxlength="${MAX_PASSCODE}" placeholder="${escapeHtml(t.guestCodePlaceholder)}" autocomplete="new-password">
          </label>
          ${
            state.policy.guestCodeHash
              ? `<label class="adm-chk-field"><input type="checkbox" id="admClearGuestCode"> <span>${escapeHtml(t.clearGuestCode)}</span></label>`
              : ''
          }
          <label class="adm-field">
            <span>${escapeHtml(t.noticeTitleLabel)}</span>
            <input type="text" id="admNoticeTitle" maxlength="${MAX_NOTICE_TITLE}" value="${escapeHtml(state.policy.noticeTitle || '')}">
          </label>
          <label class="adm-field">
            <span>${escapeHtml(t.noticeMsgLabel)}</span>
            <textarea id="admNoticeMsg" rows="2" maxlength="${MAX_NOTICE_MESSAGE}">${escapeHtml(state.policy.noticeMessage || '')}</textarea>
          </label>
        </div>
        <div class="adm-sec-foot">
          <button type="submit" class="adm-btn-primary" ${state.busy ? 'disabled' : ''}>${escapeHtml(state.busy ? t.saving : t.savePolicy)}</button>
        </div>
      </form>

      <div class="adm-sec">
        <h4>${escapeHtml(t.grantsSection)} <span class="adm-cnt-soft">${state.directoryEntries.length}</span></h4>
        <form class="adm-add-grant" id="admGrantForm">
          <input type="text" id="admGrantEmail" required placeholder="${escapeHtml(t.grantEmailPlaceholder)}">
          <input type="text" id="admGrantNote" maxlength="${MAX_NOTE}" placeholder="${escapeHtml(t.grantNotePlaceholder)}">
          <button type="submit" class="adm-btn-primary" ${state.busy ? 'disabled' : ''}>${escapeHtml(t.grantAddBtn)}</button>
        </form>
        <div class="adm-tbl-wrap">
          <table class="adm-tbl">
            <thead>
              <tr>
                <th>${escapeHtml(t.colEmail)}</th>
                <th>${escapeHtml(t.colRole)}</th>
                <th>${escapeHtml(t.colStatus)}</th>
                <th>${escapeHtml(t.colNote)}</th>
                <th>${escapeHtml(t.colAction)}</th>
              </tr>
            </thead>
            <tbody>${grantsRows}</tbody>
          </table>
        </div>
      </div>

      <details class="adm-sec adm-rotate-box">
        <summary>${escapeHtml(t.rotateSummary)}</summary>
        <form id="admRotateForm" style="margin-top:12px">
          <div class="adm-fields">
            <label class="adm-field">
              <span>${escapeHtml(t.rotateNewLabel)}</span>
              <input type="password" id="admNewPass" minlength="${MIN_PASSCODE}" maxlength="${MAX_PASSCODE}" required autocomplete="new-password">
            </label>
            <label class="adm-field">
              <span>${escapeHtml(t.rotateConfirmLabel)}</span>
              <input type="password" id="admNewPassConfirm" minlength="${MIN_PASSCODE}" maxlength="${MAX_PASSCODE}" required autocomplete="new-password">
            </label>
          </div>
          <div class="adm-sec-foot">
            <button type="submit" class="adm-btn-ghost" ${state.busy ? 'disabled' : ''}>${escapeHtml(t.rotateSubmit)}</button>
          </div>
        </form>
      </details>

      <div class="adm-admins-foot">
        <span>${escapeHtml(t.authAdminsLabel)}:</span>
        <code>philiponchang@gmail.com</code>
        <code>philip_liao@arlitech.com.tw</code>
      </div>
    `;
  }

  modal.innerHTML = `
    <div class="adm-backdrop" data-adm-close></div>
    <div class="adm-dialog" role="dialog" aria-modal="true" aria-labelledby="admDlgTitle">
      <div class="adm-head">
        <div>
          <h3 id="admDlgTitle">${escapeHtml(t.modalTitle)}</h3>
          <p>${escapeHtml(t.modalSub)}</p>
        </div>
        <button type="button" class="adm-x" data-adm-close aria-label="${escapeHtml(t.close)}">✕</button>
      </div>
      <div class="adm-body">${contentHtml}</div>
    </div>
  `;

  modal.querySelectorAll('[data-adm-close]').forEach((el) => {
    el.addEventListener('click', closeModal);
  });

  modal.querySelector('#admSetupForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const em = (modal.querySelector('#admSetupEmail') as HTMLSelectElement | null)?.value || '';
    const p1 = (modal.querySelector('#admSetupPass') as HTMLInputElement | null)?.value || '';
    const p2 = (modal.querySelector('#admSetupConfirm') as HTMLInputElement | null)?.value || '';
    void initializeAdminVault(em, p1, p2);
  });

  modal.querySelector('#admLoginForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const em = (modal.querySelector('#admLoginEmail') as HTMLInputElement | null)?.value || '';
    const pw = (modal.querySelector('#admLoginPass') as HTMLInputElement | null)?.value || '';
    void signInAdmin(em, pw);
  });

  modal.querySelector('#admSignOutBtn')?.addEventListener('click', signOutAdmin);

  modal.querySelectorAll<HTMLInputElement>('input[name="admMode"]').forEach((radio) => {
    radio.addEventListener('change', () => {
      modal.querySelectorAll('.adm-mcard').forEach((card) => card.classList.remove('on'));
      radio.closest('.adm-mcard')?.classList.add('on');
    });
  });

  modal.querySelector('#admPolicyForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const checked = modal.querySelector<HTMLInputElement>('input[name="admMode"]:checked');
    const mode = (checked?.value || 'public') as AccessMode;
    const domain = (modal.querySelector('#admDomain') as HTMLInputElement | null)?.value || '';
    const guestCode = (modal.querySelector('#admGuestCode') as HTMLInputElement | null)?.value || '';
    const clearGuest = Boolean(
      (modal.querySelector('#admClearGuestCode') as HTMLInputElement | null)?.checked,
    );
    const title = (modal.querySelector('#admNoticeTitle') as HTMLInputElement | null)?.value || '';
    const msg = (modal.querySelector('#admNoticeMsg') as HTMLTextAreaElement | null)?.value || '';
    void saveAccessPolicy(mode, domain, guestCode, clearGuest, title, msg);
  });

  modal.querySelector('#admGrantForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const emailEl = modal.querySelector('#admGrantEmail') as HTMLInputElement | null;
    const noteEl = modal.querySelector('#admGrantNote') as HTMLInputElement | null;
    void grantVisitorEmails(emailEl?.value || '', noteEl?.value || '').then((ok) => {
      if (ok) {
        if (emailEl) emailEl.value = '';
        if (noteEl) noteEl.value = '';
      }
    });
  });

  modal.querySelector('#admRotateForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const p1 = (modal.querySelector('#admNewPass') as HTMLInputElement | null)?.value || '';
    const p2 = (modal.querySelector('#admNewPassConfirm') as HTMLInputElement | null)?.value || '';
    void rotateAdminPasscode(p1, p2);
  });

  modal.querySelectorAll<HTMLButtonElement>('[data-act]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const act = btn.getAttribute('data-act');
      const id = btn.getAttribute('data-id') || '';
      if (!id) return;
      if (act === 'revoke') void setGrantStatus(id, 'revoked');
      else if (act === 'restore') void setGrantStatus(id, 'active');
      else if (act === 'remove-grant') void deleteGrant(id);
    });
  });
}

function renderAll(): void {
  updateAdminButton();
  renderGate();
  renderModal();
}

function openModal(): void {
  state.modalOpen = true;
  state.feedback = { type: '', msg: '' };
  renderModal();
}

function closeModal(): void {
  state.modalOpen = false;
  renderModal();
}

// ===== Bootstrap =====
function initAdminModule(): void {
  void testConnection();
  subscribePolicy();

  if (state.adminSession) {
    subscribeAdminDirectory(state.adminSession);
  }
  if (state.visitorSession?.type === 'email' && state.visitorSession.grantId) {
    subscribeVisitorGrant(state.visitorSession.grantId);
  }

  const adminBtn = document.getElementById('adminBtn');
  adminBtn?.addEventListener('click', openModal);

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && state.modalOpen) closeModal();
  });

  const langToggle = document.getElementById('langToggle');
  langToggle?.addEventListener('click', () => {
    setTimeout(renderAll, 0);
  });

  renderAll();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initAdminModule);
} else {
  initAdminModule();
}
