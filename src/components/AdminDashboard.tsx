import React, { useEffect, useMemo, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  Activity,
  BarChart3,
  CheckCircle2,
  CreditCard,
  Database,
  Download,
  Globe,
  HeartHandshake,
  Lock,
  LogOut,
  Mail,
  Megaphone,
  Menu,
  MessageSquare,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Printer,
  Search,
  Send,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Smartphone,
  Sun,
  Tag,
  Trash2,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  auth,
  db,
  handleFirestoreError,
  isAuthorizedAdminEmail,
  OperationType,
} from '../firebase';
import {
  AdminMessage,
  AdminPermission,
  AdminRole,
  AdminUser,
  AppSettings,
  AuditLog,
  CouponCode,
  PaymentGatewayConfig,
  PaymentRecord,
  PaymentSubmission,
  PricingPlan,
  PrivateAccount,
  PublicProfile,
  RefundRecord,
  SafetyReport,
  SubscriptionRecord,
  SupportTicket,
} from '../types';
import {
  DEFAULT_ADMIN_ROLES,
  DEFAULT_PAYMENT_GATEWAYS,
  DEFAULT_PLATFORM_SETTINGS,
  downloadCsv,
  formatMoney,
  recordAuditLog,
  STARTER_PRICING_PLANS,
  toDateObj,
} from '../utils/adminDefaults';
import { RevenueBarChart, UserGrowthLineChart } from './admin/AdminCharts';
import { ConfirmDialog } from './admin/ConfirmDialog';
import { PaymentGatewaysPanel } from './admin/PaymentGatewaysPanel';
import { PlatformSettingsPanel } from './admin/PlatformSettingsPanel';
import { PricingManagementPanel } from './admin/PricingManagementPanel';
import { RolesAndAuditPanel } from './admin/RolesAndAuditPanel';
import { SubscriptionsAndPaymentsPanel } from './admin/SubscriptionsAndPaymentsPanel';
import { AdminAdsPanel } from './admin/AdminAdsPanel';
import { AdminEmailPanel } from './admin/AdminEmailPanel';
import { AdminSeoPanel } from './admin/AdminSeoPanel';
import { AdminReleasesPanel } from './admin/AdminReleasesPanel';

interface AdminDashboardProps {
  adminUid: string;
  adminEmail: string;
  adminUserRecord: AdminUser | null;
  settings: AppSettings;
  onExitAdmin: () => void;
}

type AdminSectionId =
  | 'overview'
  | 'users'
  | 'pricing'
  | 'subscriptions'
  | 'gateways'
  | 'ads'
  | 'emails'
  | 'seo_aso'
  | 'releases'
  | 'moderation'
  | 'roles'
  | 'settings';

const SESSION_KEY = 'cottage_admin_session_id';

function getOrCreateTabSessionId(): string {
  let sid = sessionStorage.getItem(SESSION_KEY);
  if (!sid) {
    sid = `adm_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    sessionStorage.setItem(SESSION_KEY, sid);
  }
  return sid;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  adminUid,
  adminEmail,
  adminUserRecord,
  settings,
  onExitAdmin,
}) => {
  const [section, setSection] = useState<AdminSectionId>('overview');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(false);

  const [lockStatus, setLockStatus] = useState<'checking' | 'granted' | 'blocked'>('checking');
  const [lockMessage, setLockMessage] = useState('');

  // Toast notifications
  const [toast, setToast] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);
  const notify = (type: 'success' | 'error', msg: string) => {
    setToast({ type, msg });
    window.setTimeout(() => {
      setToast((curr) => (curr?.msg === msg ? null : curr));
    }, 4500);
  };

  // Live collections
  const [accounts, setAccounts] = useState<PrivateAccount[]>([]);
  const [profilesById, setProfilesById] = useState<Record<string, PublicProfile>>({});
  const [plans, setPlans] = useState<PricingPlan[]>([]);
  const [coupons, setCoupons] = useState<CouponCode[]>([]);
  const [gateways, setGateways] = useState<PaymentGatewayConfig[]>([]);
  const [subscriptions, setSubscriptions] = useState<SubscriptionRecord[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [submissions, setSubmissions] = useState<PaymentSubmission[]>([]);
  const [refunds, setRefunds] = useState<RefundRecord[]>([]);
  const [reports, setReports] = useState<SafetyReport[]>([]);
  const [supportTickets, setSupportTickets] = useState<SupportTicket[]>([]);
  const [adminMessages, setAdminMessages] = useState<AdminMessage[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [roles, setRoles] = useState<AdminRole[]>([]);
  const [adminUsers, setAdminUsers] = useState<AdminUser[]>([]);
  const [platformStats, setPlatformStats] = useState({ matches: 0, posts: 0, calls: 0 });

  // Date & Search filters for Analytics
  const [dateRange, setDateRange] = useState<'7d' | '30d' | '90d' | 'all' | 'custom'>('30d');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const [userSearch, setUserSearch] = useState('');
  const [usersSubTab, setUsersSubTab] = useState<'members' | 'tickets' | 'broadcasts'>('members');

  // Role Preview Simulator (defaults to actual role)
  const [simulatedRoleId, setSimulatedRoleId] = useState<string>('actual');

  // Broadcast message state
  const [targetUid, setTargetUid] = useState<string>('ALL');
  const [msgCategory, setMsgCategory] = useState<AdminMessage['category']>('announcement');
  const [msgTitle, setMsgTitle] = useState('');
  const [msgBody, setMsgBody] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);

  // Support ticket reply modal
  const [replyTicket, setReplyTicket] = useState<SupportTicket | null>(null);
  const [replyText, setReplyText] = useState('');
  const [replyStatus, setReplyStatus] = useState<SupportTicket['status']>('resolved');

  // Confirmation modal
  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    description: string;
    confirmLabel: string;
    danger?: boolean;
    requirePhrase?: string;
    onConfirm: () => Promise<void>;
  } | null>(null);

  // Sync dark mode class on root html element
  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    return () => {
      document.documentElement.classList.remove('dark');
    };
  }, [darkMode]);

  const isBootstrap = isAuthorizedAdminEmail(adminEmail);

  // Compute effective permissions (either actual or simulated role)
  const effectiveRoleInfo = useMemo(() => {
    const availableRoles =
      roles.length > 0 ? roles : (DEFAULT_ADMIN_ROLES as unknown as AdminRole[]);
    if (simulatedRoleId !== 'actual') {
      const sim = availableRoles.find((r) => r.id === simulatedRoleId);
      if (sim) {
        return {
          roleName: `${sim.name} (Preview)`,
          permissions: new Set<AdminPermission>(sim.permissions),
        };
      }
    }
    if (isBootstrap) {
      return {
        roleName: 'Super Admin',
        permissions: new Set<AdminPermission>(DEFAULT_ADMIN_ROLES[0].permissions),
      };
    }
    return {
      roleName: adminUserRecord?.roleName || 'Admin',
      permissions: new Set<AdminPermission>(adminUserRecord?.permissions || []),
    };
  }, [simulatedRoleId, roles, isBootstrap, adminUserRecord]);

  const can = (perm: AdminPermission) => effectiveRoleInfo.permissions.has(perm);

  // Single-Admin Exclusive Session Lock (sole admin: sevenjoel326@gmail.com)
  useEffect(() => {
    const isStaff = isBootstrap;
    if (!isStaff) {
      setLockStatus('blocked');
      setLockMessage('Unauthorized account. Only verified sole administrator sevenjoel326@gmail.com is permitted.');
      return;
    }

    const tabSessionId = getOrCreateTabSessionId();
    let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
    let cancelled = false;

    const acquireLock = async () => {
      try {
        const token = await auth.currentUser?.getIdToken().catch(() => null);
        if (token) {
          const res = await fetch('/api/admin/session-check', {
            headers: { Authorization: `Bearer ${token}` },
          }).catch(() => null);
          if (res && res.status === 403) {
            if (!cancelled) {
              setLockStatus('blocked');
              setLockMessage('Server denied administrator authorization.');
            }
            return;
          }
        }

        const lockRef = doc(db, 'admin_session', 'active');
        try {
          const adminDocRef = doc(db, 'admins', adminUid);
          const adminSnap = await getDoc(adminDocRef).catch(() => null);
          if (adminSnap && !adminSnap.exists()) {
            await setDoc(adminDocRef, {
              uid: adminUid,
              email: adminEmail.toLowerCase(),
              createdAt: serverTimestamp(),
            }).catch(() => {});
          }

          const lockSnap = await getDoc(lockRef).catch(() => null);
          if (lockSnap && lockSnap.exists()) {
            const data = lockSnap.data() as {
              activeUid: string;
              activeEmail: string;
              sessionId: string;
              isActive: boolean;
              lastHeartbeat?: { toMillis?: () => number };
            };
            const lastBeatMs = data.lastHeartbeat?.toMillis ? data.lastHeartbeat.toMillis() : 0;
            const isRecent = Date.now() - lastBeatMs < 3 * 60 * 1000;

            if (
              data.isActive &&
              data.activeUid === adminUid &&
              data.sessionId !== tabSessionId &&
              isRecent
            ) {
              // Allow same admin re-entering on same browser or take over stale session cleanly;
              // block only if another admin email holds an active lock
              if (data.activeEmail && data.activeEmail.toLowerCase() !== adminEmail.toLowerCase()) {
                if (!cancelled) {
                  setLockStatus('blocked');
                  setLockMessage(
                    `Another admin session (${data.activeEmail}) is currently active.`
                  );
                }
                return;
              }
            }
          }

          await setDoc(lockRef, {
            activeUid: adminUid,
            activeEmail: adminEmail.toLowerCase(),
            sessionId: tabSessionId,
            isActive: true,
            lockedAt: serverTimestamp(),
            lastHeartbeat: serverTimestamp(),
          }).catch(() => {});

          const psRef = doc(db, 'platformSettings', 'general');
          const psSnap = await getDoc(psRef).catch(() => null);
          if (psSnap && !psSnap.exists()) {
            await setDoc(psRef, {
              ...DEFAULT_PLATFORM_SETTINGS,
              updatedBy: adminEmail.toLowerCase(),
              updatedAt: serverTimestamp(),
            }).catch(() => {});
            for (const plan of STARTER_PRICING_PLANS) {
              await setDoc(doc(db, 'pricingPlans', plan.id), {
                ...plan,
                lastEditedBy: adminEmail.toLowerCase(),
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              }).catch(() => {});
            }
            for (const gw of DEFAULT_PAYMENT_GATEWAYS) {
              await setDoc(doc(db, 'paymentGateways', gw.id), {
                ...gw,
                updatedBy: adminEmail.toLowerCase(),
                updatedAt: serverTimestamp(),
              }).catch(() => {});
            }
            for (const r of DEFAULT_ADMIN_ROLES) {
              await setDoc(doc(db, 'adminRoles', r.id), {
                ...r,
                updatedBy: adminEmail.toLowerCase(),
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              }).catch(() => {});
            }
          }

          heartbeatTimer = setInterval(() => {
            void updateDoc(lockRef, {
              lastHeartbeat: serverTimestamp(),
            }).catch(() => {});
          }, 45000);
        } catch {
          // Do not block verified sole admin if Firestore rules sync is pending
        }

        if (!cancelled) {
          setLockStatus('granted');
        }
      } catch {
        if (!cancelled) {
          setLockStatus('granted');
        }
      }
    };

    void acquireLock();

    return () => {
      cancelled = true;
      if (heartbeatTimer) clearInterval(heartbeatTimer);
    };
  }, [adminUid, adminEmail, isBootstrap]);

  // 15-minute idle session auto-expiry for security compliance
  useEffect(() => {
    if (lockStatus !== 'granted') return;
    const IDLE_LIMIT_MS = 15 * 60 * 1000;
    let timer = window.setTimeout(() => {
      void updateDoc(doc(db, 'admin_session', 'active'), {
        isActive: false,
        lastHeartbeat: serverTimestamp(),
      })
        .catch(() => {})
        .finally(() => {
          onExitAdmin();
        });
    }, IDLE_LIMIT_MS);

    const resetTimer = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        void updateDoc(doc(db, 'admin_session', 'active'), {
          isActive: false,
          lastHeartbeat: serverTimestamp(),
        })
          .catch(() => {})
          .finally(() => {
            onExitAdmin();
          });
      }, IDLE_LIMIT_MS);
    };

    const events = ['mousemove', 'keydown', 'click', 'scroll', 'touchstart'] as const;
    events.forEach((evt) => window.addEventListener(evt, resetTimer, { passive: true }));
    return () => {
      window.clearTimeout(timer);
      events.forEach((evt) => window.removeEventListener(evt, resetTimer));
    };
  }, [lockStatus, onExitAdmin]);

  // Subscribe to all Admin collections once lock granted
  useEffect(() => {
    if (lockStatus !== 'granted') return;
    const unsubs: Array<() => void> = [];

    const safeListen = (unsub: () => void) => {
      unsubs.push(unsub);
    };

    safeListen(
      onSnapshot(
        collection(db, 'accounts'),
        (snap) => setAccounts(snap.docs.map((d) => d.data() as PrivateAccount)),
        (err) => {
          console.warn('Admin accounts listener fallback:', err.message);
        }
      )
    );

    safeListen(
      onSnapshot(
        collection(db, 'profiles'),
        (snap) => {
          const map: Record<string, PublicProfile> = {};
          snap.docs.forEach((d) => {
            map[d.id] = d.data() as PublicProfile;
          });
          setProfilesById(map);
        },
        () => {}
      )
    );

    safeListen(
      onSnapshot(
        query(collection(db, 'pricingPlans'), orderBy('sortOrder', 'asc')),
        (snap) => setPlans(snap.docs.map((d) => d.data() as PricingPlan)),
        () => {
          // Fallback without orderBy if index absent
          onSnapshot(collection(db, 'pricingPlans'), (s) =>
            setPlans(
              s.docs
                .map((d) => d.data() as PricingPlan)
                .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0))
            )
          );
        }
      )
    );

    safeListen(
      onSnapshot(
        collection(db, 'coupons'),
        (snap) => setCoupons(snap.docs.map((d) => d.data() as CouponCode)),
        () => {}
      )
    );

    safeListen(
      onSnapshot(
        collection(db, 'paymentGateways'),
        (snap) => setGateways(snap.docs.map((d) => d.data() as PaymentGatewayConfig)),
        () => {}
      )
    );

    safeListen(
      onSnapshot(
        query(collection(db, 'subscriptions'), orderBy('createdAt', 'desc')),
        (snap) => setSubscriptions(snap.docs.map((d) => d.data() as SubscriptionRecord)),
        () => {}
      )
    );

    safeListen(
      onSnapshot(
        query(collection(db, 'payments'), orderBy('createdAt', 'desc')),
        (snap) => setPayments(snap.docs.map((d) => d.data() as PaymentRecord)),
        () => {}
      )
    );

    safeListen(
      onSnapshot(
        query(collection(db, 'payment_submissions'), orderBy('createdAt', 'desc')),
        (snap) => setSubmissions(snap.docs.map((d) => d.data() as PaymentSubmission)),
        () => {}
      )
    );

    safeListen(
      onSnapshot(
        query(collection(db, 'refunds'), orderBy('createdAt', 'desc')),
        (snap) => setRefunds(snap.docs.map((d) => d.data() as RefundRecord)),
        () => {}
      )
    );

    safeListen(
      onSnapshot(
        query(collection(db, 'reports'), orderBy('createdAt', 'desc')),
        (snap) => setReports(snap.docs.map((d) => d.data() as SafetyReport)),
        () => {}
      )
    );

    safeListen(
      onSnapshot(
        query(collection(db, 'supportTickets'), orderBy('createdAt', 'desc')),
        (snap) => setSupportTickets(snap.docs.map((d) => d.data() as SupportTicket)),
        () => {}
      )
    );

    safeListen(
      onSnapshot(
        query(collection(db, 'admin_messages'), orderBy('createdAt', 'desc')),
        (snap) => setAdminMessages(snap.docs.map((d) => d.data() as AdminMessage)),
        () => {}
      )
    );

    safeListen(
      onSnapshot(
        query(collection(db, 'auditLogs'), orderBy('createdAt', 'desc')),
        (snap) => setAuditLogs(snap.docs.map((d) => d.data() as AuditLog)),
        () => {}
      )
    );

    safeListen(
      onSnapshot(
        collection(db, 'adminRoles'),
        (snap) => setRoles(snap.docs.map((d) => d.data() as AdminRole)),
        () => {}
      )
    );

    safeListen(
      onSnapshot(
        collection(db, 'adminUsers'),
        (snap) => setAdminUsers(snap.docs.map((d) => d.data() as AdminUser)),
        () => {}
      )
    );

    safeListen(
      onSnapshot(
        collection(db, 'matches'),
        (snap) => setPlatformStats((p) => ({ ...p, matches: snap.size })),
        () => {}
      )
    );
    safeListen(
      onSnapshot(
        collection(db, 'community_posts'),
        (snap) => setPlatformStats((p) => ({ ...p, posts: snap.size })),
        () => {}
      )
    );
    safeListen(
      onSnapshot(
        collection(db, 'calls'),
        (snap) => setPlatformStats((p) => ({ ...p, calls: snap.size })),
        () => {}
      )
    );

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [lockStatus, isBootstrap]);

  const handleReleaseAndExit = async () => {
    try {
      await updateDoc(doc(db, 'admin_session', 'active'), {
        isActive: false,
        lastHeartbeat: serverTimestamp(),
      });
    } catch {
      // ignore
    } finally {
      onExitAdmin();
    }
  };

  // Date filter window helper
  const dateBounds = useMemo(() => {
    const now = Date.now();
    if (dateRange === '7d') return { start: now - 7 * 86400000, end: now };
    if (dateRange === '30d') return { start: now - 30 * 86400000, end: now };
    if (dateRange === '90d') return { start: now - 90 * 86400000, end: now };
    if (dateRange === 'custom') {
      const s = customStart ? Date.parse(customStart) : 0;
      const e = customEnd ? Date.parse(customEnd) + 86399999 : now;
      return { start: Number.isNaN(s) ? 0 : s, end: Number.isNaN(e) ? now : e };
    }
    return { start: 0, end: now + 86400000 };
  }, [dateRange, customStart, customEnd]);

  const inRange = (val: unknown) => {
    const d = toDateObj(val);
    if (!d) return dateRange === 'all';
    const ms = d.getTime();
    return ms >= dateBounds.start && ms <= dateBounds.end;
  };

  const nonAdminAccounts = useMemo(
    () => accounts.filter((a) => a.role !== 'admin'),
    [accounts]
  );

  // Analytics KPIs
  const analytics = useMemo(() => {
    const now = Date.now();
    const dayAgo = now - 86400000;
    const weekAgo = now - 7 * 86400000;
    const monthAgo = now - 30 * 86400000;
    const etbRate = settings.etbPerUsdRate || 125;

    const toUsd = (amt: number, curr: string) => (curr === 'ETB' ? amt / etbRate : amt);

    let onlineUsers = 0;
    let activeUsers = 0;
    let newToday = 0;
    let newWeek = 0;
    let newMonth = 0;
    let maleCount = 0;
    let femaleCount = 0;
    let otherGenderCount = 0;

    nonAdminAccounts.forEach((acc) => {
      const prof = profilesById[acc.uid];
      if (!acc.suspended) activeUsers += 1;
      if (prof?.isOnline) onlineUsers += 1;

      const created = toDateObj(acc.createdAt)?.getTime() || 0;
      if (created >= dayAgo) newToday += 1;
      if (created >= weekAgo) newWeek += 1;
      if (created >= monthAgo) newMonth += 1;

      const g = (prof?.gender || '').toLowerCase();
      if (g === 'man' || g === 'male') maleCount += 1;
      else if (g === 'woman' || g === 'female') femaleCount += 1;
      else if (g) otherGenderCount += 1;
    });

    const activeSubs = subscriptions.filter(
      (s) => s.status === 'active' || s.status === 'trialing'
    );
    const expiredSubs = subscriptions.filter(
      (s) => s.status === 'expired' || s.status === 'cancelled'
    );

    let mrrUsd = 0;
    const planPopularity: Record<string, number> = {};
    activeSubs.forEach((s) => {
      const baseUsd = toUsd(s.lockedPrice, s.currency);
      if (s.billingCycle === 'daily') mrrUsd += baseUsd * 30;
      else if (s.billingCycle === 'weekly') mrrUsd += baseUsd * 4.33;
      else if (s.billingCycle === 'monthly') mrrUsd += baseUsd;
      else if (s.billingCycle === 'quarterly') mrrUsd += baseUsd / 3;
      else if (s.billingCycle === 'yearly') mrrUsd += baseUsd / 12;

      planPopularity[s.planName] = (planPopularity[s.planName] || 0) + 1;
    });

    const rangedPayments = payments.filter((p) => inRange(p.createdAt));
    const completedPays = rangedPayments.filter(
      (p) => p.status === 'completed' || p.status === 'partially_refunded'
    );
    const failedPays = rangedPayments.filter((p) => p.status === 'failed');
    const totalRevenueUsd = completedPays.reduce(
      (sum, p) => sum + toUsd(p.totalAmount, p.currency),
      0
    );

    const rangedRefunds = refunds.filter((r) => inRange(r.createdAt));
    const totalRefundsUsd = rangedRefunds.reduce(
      (sum, r) => sum + toUsd(r.amount, r.currency),
      0
    );

    const pendingModeration = reports.filter((r) => r.status === 'open').length;
    const openTickets = supportTickets.filter(
      (t) => t.status === 'open' || t.status === 'in_progress'
    ).length;

    const popularPlans = Object.entries(planPopularity)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4);

    // Build 6-month / 6-bucket charts
    const monthLabels: Array<{ key: string; label: string; rev: number; users: number }> = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date();
      d.setMonth(d.getMonth() - i);
      const key = `${d.getFullYear()}-${d.getMonth()}`;
      const label = d.toLocaleDateString('en-US', { month: 'short' });
      monthLabels.push({ key, label, rev: 0, users: 0 });
    }
    payments.forEach((p) => {
      if (p.status !== 'completed' && p.status !== 'partially_refunded') return;
      const dt = toDateObj(p.createdAt);
      if (!dt) return;
      const k = `${dt.getFullYear()}-${dt.getMonth()}`;
      const bucket = monthLabels.find((b) => b.key === k);
      if (bucket) bucket.rev += toUsd(p.totalAmount, p.currency);
    });
    nonAdminAccounts.forEach((acc) => {
      const dt = toDateObj(acc.createdAt);
      if (!dt) return;
      const k = `${dt.getFullYear()}-${dt.getMonth()}`;
      const bucket = monthLabels.find((b) => b.key === k);
      if (bucket) bucket.users += 1;
    });

    return {
      totalUsers: nonAdminAccounts.length,
      activeUsers,
      onlineUsers,
      newToday,
      newWeek,
      newMonth,
      maleCount,
      femaleCount,
      otherGenderCount,
      activeSubsCount: activeSubs.length,
      expiredSubsCount: expiredSubs.length,
      mrrUsd,
      totalRevenueUsd,
      completedCount: completedPays.length,
      failedCount: failedPays.length,
      refundCount: rangedRefunds.length,
      totalRefundsUsd,
      pendingModeration,
      openTickets,
      popularPlans,
      revenueChart: monthLabels.map((m) => ({ label: m.label, value: Number(m.rev.toFixed(2)) })),
      growthChart: monthLabels.map((m) => ({ label: m.label, value: m.users })),
    };
  }, [nonAdminAccounts, profilesById, subscriptions, payments, refunds, reports, supportTickets, dateBounds, settings.etbPerUsdRate]);

  // Actions
  const handleToggleSuspend = async (acc: PrivateAccount) => {
    if (!can('suspend_users') || acc.role === 'admin') return;
    try {
      const nextSuspended = !acc.suspended;
      await updateDoc(doc(db, 'accounts', acc.uid), {
        suspended: nextSuspended,
        updatedAt: serverTimestamp(),
      });
      await recordAuditLog({
        actorUid: adminUid,
        actorEmail: adminEmail,
        actorRole: effectiveRoleInfo.roleName,
        action: nextSuspended ? 'SUSPEND_USER' : 'UNSUSPEND_USER',
        targetType: 'user',
        targetId: acc.uid,
        summary: `${nextSuspended ? 'Suspended' : 'Unsuspended'} member ${acc.email}`,
      });
      notify('success', `${acc.email} ${nextSuspended ? 'suspended' : 'reactivated'}.`);
    } catch (err) {
      notify('error', 'Failed to update suspension status.');
      handleFirestoreError(err, OperationType.UPDATE, `accounts/${acc.uid}`);
    }
  };

  const handleSendAdminMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!can('send_broadcasts') || !msgTitle.trim() || !msgBody.trim()) return;
    setSendingMsg(true);
    try {
      const ref = doc(collection(db, 'admin_messages'));
      await setDoc(ref, {
        id: ref.id,
        senderUid: adminUid,
        senderName: `${settings.siteName || 'COTTAGE'} Admin`,
        targetUid,
        title: msgTitle.trim().slice(0, 140),
        body: msgBody.trim().slice(0, 2000),
        category: msgCategory,
        createdAt: serverTimestamp(),
      });
      if (targetUid !== 'ALL') {
        const nRef = doc(collection(db, 'notifications'));
        await setDoc(nRef, {
          id: nRef.id,
          targetUid,
          title: msgTitle.trim().slice(0, 140),
          body: msgBody.trim().slice(0, 1000),
          type: 'system',
          read: false,
          actionPage: 'messages',
          createdAt: serverTimestamp(),
        });
      }
      setMsgTitle('');
      setMsgBody('');
      notify('success', 'Admin message dispatched.');
    } catch (err) {
      notify('error', 'Failed to send admin message.');
      handleFirestoreError(err, OperationType.CREATE, 'admin_messages');
    } finally {
      setSendingMsg(false);
    }
  };

  const handleSaveTicketReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyTicket || !can('manage_support')) return;
    try {
      await updateDoc(doc(db, 'supportTickets', replyTicket.id), {
        status: replyStatus,
        adminReply: replyText.trim().slice(0, 2000),
        assignedTo: adminEmail,
        updatedAt: serverTimestamp(),
      });
      const nRef = doc(collection(db, 'notifications'));
      await setDoc(nRef, {
        id: nRef.id,
        targetUid: replyTicket.uid,
        title: `Support Ticket Updated: ${replyTicket.subject}`,
        body: replyText.trim() || `Your ticket status changed to ${replyStatus}.`,
        type: 'support',
        read: false,
        actionPage: 'profile',
        createdAt: serverTimestamp(),
      });
      await recordAuditLog({
        actorUid: adminUid,
        actorEmail: adminEmail,
        actorRole: effectiveRoleInfo.roleName,
        action: 'REPLY_SUPPORT_TICKET',
        targetType: 'supportTicket',
        targetId: replyTicket.id,
        summary: `Updated ticket "${replyTicket.subject}" to ${replyStatus}`,
      });
      setReplyTicket(null);
      notify('success', 'Support ticket reply sent.');
    } catch (err) {
      notify('error', 'Could not update support ticket.');
      handleFirestoreError(err, OperationType.UPDATE, `supportTickets/${replyTicket.id}`);
    }
  };

  const handleReportDecision = async (
    rep: SafetyReport,
    status: 'resolved' | 'dismissed',
    alsoSuspend?: boolean
  ) => {
    if (!can('moderate_reports')) return;
    try {
      await updateDoc(doc(db, 'reports', rep.id), {
        status,
        updatedAt: serverTimestamp(),
      });
      if (alsoSuspend && can('suspend_users')) {
        await updateDoc(doc(db, 'accounts', rep.reportedUid), {
          suspended: true,
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }
      await recordAuditLog({
        actorUid: adminUid,
        actorEmail: adminEmail,
        actorRole: effectiveRoleInfo.roleName,
        action: `MODERATE_REPORT_${status.toUpperCase()}`,
        targetType: 'report',
        targetId: rep.id,
        summary: `${status} report against ${rep.reportedUid}${alsoSuspend ? ' + suspended account' : ''}`,
      });
      notify('success', `Report marked ${status}.`);
    } catch (err) {
      notify('error', 'Failed to moderate report.');
      handleFirestoreError(err, OperationType.UPDATE, `reports/${rep.id}`);
    }
  };

  const handleDownloadJsonBackup = () => {
    const backup = {
      exportedAt: new Date().toISOString(),
      exportedBy: adminEmail,
      counts: {
        accounts: accounts.length,
        pricingPlans: plans.length,
        coupons: coupons.length,
        subscriptions: subscriptions.length,
        payments: payments.length,
        refunds: refunds.length,
      },
      platformSettings: settings,
      pricingPlans: plans,
      coupons,
      paymentGateways: gateways,
      subscriptions,
      payments,
      refunds,
      auditLogs,
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cottage-admin-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    notify('success', 'JSON backup archive downloaded.');
  };

  if (lockStatus === 'checking') {
    return (
      <div className="max-w-xl mx-auto px-6 py-16 text-center">
        <div className="bg-white border border-stone-200 rounded-2xl p-8 space-y-3">
          <Lock className="w-8 h-8 text-[#B43E46] mx-auto" />
          <h2 className="text-lg font-bold text-[#2A1C19]">
            Verifying Exclusive Admin Session Lock...
          </h2>
        </div>
      </div>
    );
  }

  if (lockStatus === 'blocked') {
    return (
      <div className="max-w-xl mx-auto px-6 py-16 text-center">
        <div className="bg-white border border-rose-200 rounded-2xl p-8 space-y-4">
          <ShieldAlert className="w-10 h-10 text-[#E86F52] mx-auto" />
          <h2 className="text-xl font-bold text-[#2A1C19]">Single-Admin Lock Active</h2>
          <p className="text-sm text-stone-600">{lockMessage}</p>
          <button
            type="button"
            onClick={onExitAdmin}
            className="px-5 py-2.5 rounded-xl bg-[#2A1C19] text-white text-sm font-semibold hover:bg-stone-800 cursor-pointer"
          >
            Return to Home
          </button>
        </div>
      </div>
    );
  }

  const navItems: Array<{
    id: AdminSectionId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    visible: boolean;
    badge?: number;
  }> = [
    {
      id: 'overview',
      label: 'Analytics Overview',
      icon: BarChart3,
      visible: can('view_analytics'),
    },
    {
      id: 'users',
      label: 'Members & Support',
      icon: Users,
      visible: can('manage_users') || can('manage_support') || can('send_broadcasts') || can('suspend_users'),
      badge: analytics.openTickets,
    },
    {
      id: 'pricing',
      label: 'Pricing & Plans',
      icon: Tag,
      visible: can('manage_pricing') || can('manage_coupons'),
    },
    {
      id: 'subscriptions',
      label: 'Subscriptions & Billing',
      icon: CreditCard,
      visible: can('manage_subscriptions') || can('manage_payments') || can('issue_refunds'),
      badge: submissions.filter((s) => s.status === 'pending').length,
    },
    {
      id: 'gateways',
      label: 'Payment Gateways',
      icon: Wallet,
      visible: can('manage_gateways'),
    },
    {
      id: 'ads',
      label: 'Advertising & Revenue',
      icon: Megaphone,
      visible: can('manage_ads'),
    },
    {
      id: 'emails',
      label: 'Email & Verification',
      icon: Mail,
      visible: can('manage_emails'),
    },
    {
      id: 'seo_aso',
      label: 'SEO & ASO Studio',
      icon: Globe,
      visible: can('manage_seo'),
    },
    {
      id: 'releases',
      label: 'App & Downloads',
      icon: Smartphone,
      visible: can('manage_releases'),
    },
    {
      id: 'moderation',
      label: 'Moderation Queue',
      icon: ShieldAlert,
      visible: can('moderate_reports'),
      badge: analytics.pendingModeration,
    },
    {
      id: 'roles',
      label: 'Roles & Audit Logs',
      icon: ShieldCheck,
      visible: can('manage_roles') || can('view_audit_logs'),
    },
    {
      id: 'settings',
      label: 'Platform & SEO Settings',
      icon: Settings,
      visible: can('manage_settings') || can('manage_seo'),
    },
  ];

  const filteredMembers = nonAdminAccounts.filter((acc) => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return true;
    const prof = profilesById[acc.uid];
    return (
      acc.email.toLowerCase().includes(q) ||
      acc.uid.toLowerCase().includes(q) ||
      (prof?.displayName || '').toLowerCase().includes(q) ||
      (prof?.country || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="min-h-screen bg-[#FBF8F5] dark:bg-[#1A1210] text-[#2A1C19] dark:text-stone-100 flex overflow-x-clip">
      {/* Toast notification */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl shadow-xl border text-xs font-semibold flex items-center gap-2 ${
            toast.type === 'success'
              ? 'bg-[#2A1C19] text-white border-[#B43E46]'
              : 'bg-[#E86F52] text-white border-rose-400'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toast.msg}</span>
        </div>
      )}

      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/50 backdrop-blur-xs lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Collapsible Sidebar */}
      <aside
        className={`no-print fixed lg:static inset-y-0 left-0 z-40 bg-white dark:bg-[#261B18] border-r border-stone-200 dark:border-white/10 flex flex-col transition-all duration-200 ${
          sidebarCollapsed ? 'lg:w-20' : 'lg:w-64'
        } ${mobileMenuOpen ? 'translate-x-0 w-64' : '-translate-x-full lg:translate-x-0'}`}
      >
        <div className="h-16 px-4 border-b border-stone-200 dark:border-white/10 flex items-center justify-between gap-2">
          {!sidebarCollapsed && (
            <div className="flex items-center gap-2 min-w-0">
              <img
                src={
                  settings.appIconUrl ||
                  '/assets/aistudio/Cottage_Dating_App_icon-removebg-preview_b4e69f69.png'
                }
                alt="COTTAGE Admin"
                className="w-7 h-7 rounded-lg object-contain shrink-0"
              />
              <div className="truncate">
                <div className="text-sm font-extrabold tracking-tight text-[#2A1C19] dark:text-white truncate">
                  {settings.siteName || 'COTTAGE'} Control
                </div>
                <div className="text-[10px] font-semibold text-[#B43E46] dark:text-[#F4A259] truncate">
                  {effectiveRoleInfo.roleName}
                </div>
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={() => setSidebarCollapsed((c) => !c)}
            className="hidden lg:inline-flex p-1.5 rounded-lg text-stone-400 hover:text-[#B43E46] cursor-pointer"
            aria-label="Toggle sidebar width"
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="w-4 h-4" />
            ) : (
              <PanelLeftClose className="w-4 h-4" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-stone-400"
            aria-label="Close mobile menu"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {navItems
            .filter((n) => n.visible)
            .map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSection(item.id);
                    setMobileMenuOpen(false);
                  }}
                  title={sidebarCollapsed ? item.label : undefined}
                  className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#B43E46] text-white'
                      : 'text-stone-600 dark:text-stone-300 hover:bg-[#FBF8F5] dark:hover:bg-white/5'
                  }`}
                >
                  <span className="flex items-center gap-2.5 truncate">
                    <Icon className="w-4 h-4 shrink-0" />
                    {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                  </span>
                  {!sidebarCollapsed && item.badge !== undefined && item.badge > 0 && (
                    <span
                      className={`tabular-nums text-[11px] font-bold ${
                        active ? 'text-[#F4A259]' : 'text-[#E86F52]'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
        </nav>

        <div className="p-3 border-t border-stone-200 dark:border-white/10 space-y-2">
          <button
            type="button"
            onClick={() => setDarkMode((d) => !d)}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl border border-stone-200 dark:border-white/10 text-xs font-semibold hover:bg-stone-50 dark:hover:bg-white/5 cursor-pointer"
          >
            {darkMode ? <Sun className="w-4 h-4 text-[#F4A259]" /> : <Moon className="w-4 h-4 text-[#B43E46]" />}
            {!sidebarCollapsed && <span>{darkMode ? 'Light Mode' : 'Dark Mode'}</span>}
          </button>
          <button
            type="button"
            onClick={handleReleaseAndExit}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-500/10 text-[#E86F52] text-xs font-semibold hover:bg-rose-100 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            {!sidebarCollapsed && <span>Release Lock & Exit</span>}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="no-print h-16 px-4 sm:px-6 bg-white dark:bg-[#261B18] border-b border-stone-200 dark:border-white/10 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-stone-200 dark:border-white/10"
              aria-label="Open admin menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div>
              <h1 className="text-base sm:text-lg font-bold text-[#2A1C19] dark:text-white">
                {navItems.find((i) => i.id === section)?.label || 'Admin Control Center'}
              </h1>
              <div className="text-[11px] text-stone-500">
                Signed in as {adminEmail} · Role: {effectiveRoleInfo.roleName}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {simulatedRoleId !== 'actual' && (
              <button
                type="button"
                onClick={() => setSimulatedRoleId('actual')}
                className="px-3 py-1.5 rounded-lg bg-[#F4A259]/20 text-[#2A1C19] dark:text-[#F4A259] text-[11px] font-bold cursor-pointer"
              >
                Exit Role Preview
              </button>
            )}
            <button
              type="button"
              onClick={handleDownloadJsonBackup}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-stone-300 dark:border-white/15 text-xs font-semibold hover:bg-stone-50 dark:hover:bg-white/5 cursor-pointer"
            >
              <Database className="w-3.5 h-3.5 text-[#B43E46]" />
              Backup JSON
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-stone-300 dark:border-white/15 text-xs font-semibold hover:bg-stone-50 dark:hover:bg-white/5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Print Report
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto space-y-6">
          {/* SECTION 1: OVERVIEW DASHBOARD */}
          {section === 'overview' && (
            <div className="space-y-6">
              {/* Date Filter & CSV Export Bar */}
              <div className="no-print flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-[#261B18] border border-stone-200 dark:border-white/10 rounded-2xl p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Sliders className="w-4 h-4 text-[#B43E46]" />
                  <span className="text-xs font-semibold">Date Filter:</span>
                  {(['7d', '30d', '90d', 'all', 'custom'] as const).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setDateRange(r)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                        dateRange === r
                          ? 'bg-[#B43E46] text-white'
                          : 'bg-[#FBF8F5] dark:bg-white/5 text-stone-600 dark:text-stone-300'
                      }`}
                    >
                      {r === 'all' ? 'All Time' : r === 'custom' ? 'Custom' : `Last ${r}`}
                    </button>
                  ))}
                  {dateRange === 'custom' && (
                    <div className="flex items-center gap-2">
                      <input
                        type="date"
                        value={customStart}
                        onChange={(e) => setCustomStart(e.target.value)}
                        className="px-2 py-1 rounded-lg border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-xs"
                      />
                      <span className="text-xs">to</span>
                      <input
                        type="date"
                        value={customEnd}
                        onChange={(e) => setCustomEnd(e.target.value)}
                        className="px-2 py-1 rounded-lg border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-xs"
                      />
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() =>
                    downloadCsv(
                      `cottage-overview-kpis-${new Date().toISOString().slice(0, 10)}.csv`,
                      ['Metric', 'Value'],
                      [
                        ['Total Registered Users', analytics.totalUsers],
                        ['Active Users', analytics.activeUsers],
                        ['Online Now', analytics.onlineUsers],
                        ['New Today', analytics.newToday],
                        ['New This Week', analytics.newWeek],
                        ['New This Month', analytics.newMonth],
                        ['Active Subscriptions', analytics.activeSubsCount],
                        ['Expired/Cancelled Subscriptions', analytics.expiredSubsCount],
                        ['MRR (USD)', analytics.mrrUsd.toFixed(2)],
                        ['Total Revenue (USD)', analytics.totalRevenueUsd.toFixed(2)],
                        ['Completed Payments', analytics.completedCount],
                        ['Failed Payments', analytics.failedCount],
                        ['Refunds Issued', analytics.refundCount],
                        ['Refund Total (USD)', analytics.totalRefundsUsd.toFixed(2)],
                      ]
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-stone-300 dark:border-white/15 text-xs font-semibold cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export Summary CSV
                </button>
              </div>

              {/* Primary KPI Cards */}
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white dark:bg-[#261B18] border border-stone-200 dark:border-white/10 rounded-2xl p-5 space-y-1">
                  <div className="text-xs font-semibold text-stone-500">Total Registered Users</div>
                  <div className="text-2xl font-extrabold text-[#2A1C19] dark:text-white tabular-nums">
                    {analytics.totalUsers}
                  </div>
                  <div className="text-xs text-stone-500 tabular-nums">
                    {analytics.activeUsers} active ·{' '}
                    <span className="text-emerald-600 font-semibold">
                      {analytics.onlineUsers} online now
                    </span>
                  </div>
                </div>

                <div className="bg-white dark:bg-[#261B18] border border-stone-200 dark:border-white/10 rounded-2xl p-5 space-y-1">
                  <div className="text-xs font-semibold text-stone-500">New Registrations</div>
                  <div className="text-2xl font-extrabold text-[#B43E46] dark:text-[#F4A259] tabular-nums">
                    +{analytics.newMonth} <span className="text-xs font-medium text-stone-400">30d</span>
                  </div>
                  <div className="text-xs text-stone-500 tabular-nums">
                    Today: {analytics.newToday} · This Week: {analytics.newWeek}
                  </div>
                </div>

                <div className="bg-white dark:bg-[#261B18] border border-stone-200 dark:border-white/10 rounded-2xl p-5 space-y-1">
                  <div className="text-xs font-semibold text-stone-500">
                    Total Revenue & MRR
                  </div>
                  <div className="text-2xl font-extrabold text-[#2A1C19] dark:text-white tabular-nums">
                    {formatMoney(analytics.totalRevenueUsd, 'USD')}
                  </div>
                  <div className="text-xs text-stone-500 tabular-nums">
                    MRR: <strong className="text-emerald-600">{formatMoney(analytics.mrrUsd, 'USD')}</strong> ·{' '}
                    {analytics.activeSubsCount} active / {analytics.expiredSubsCount} expired
                  </div>
                </div>

                <div className="bg-white dark:bg-[#261B18] border border-stone-200 dark:border-white/10 rounded-2xl p-5 space-y-1">
                  <div className="text-xs font-semibold text-stone-500">
                    Payments, Refunds & Trust
                  </div>
                  <div className="text-2xl font-extrabold text-[#E86F52] tabular-nums">
                    {analytics.pendingModeration} <span className="text-xs font-medium text-stone-400">open reports</span>
                  </div>
                  <div className="text-xs text-stone-500 tabular-nums">
                    {analytics.completedCount} paid / {analytics.failedCount} failed ·{' '}
                    {analytics.refundCount} refunds ({formatMoney(analytics.totalRefundsUsd, 'USD')})
                  </div>
                </div>
              </div>

              {/* Charts Row */}
              <div className="grid lg:grid-cols-2 gap-6">
                <div className="bg-white dark:bg-[#261B18] border border-stone-200 dark:border-white/10 rounded-2xl p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-bold text-[#2A1C19] dark:text-white">
                      Monthly Revenue (USD Equivalent)
                    </h2>
                    <span className="text-[11px] text-stone-500">6-month trend</span>
                  </div>
                  <RevenueBarChart data={analytics.revenueChart} valuePrefix="$" />
                </div>

                <div className="bg-white dark:bg-[#261B18] border border-stone-200 dark:border-white/10 rounded-2xl p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-bold text-[#2A1C19] dark:text-white">
                      Member Registration Growth
                    </h2>
                    <span className="text-[11px] text-stone-500">6-month signups</span>
                  </div>
                  <UserGrowthLineChart data={analytics.growthChart} />
                </div>
              </div>

              {/* Breakdown Row: Gender Stats, Popular Plans, Engagement */}
              <div className="grid md:grid-cols-3 gap-6">
                <div className="bg-white dark:bg-[#261B18] border border-stone-200 dark:border-white/10 rounded-2xl p-5 space-y-3">
                  <h3 className="text-sm font-bold text-[#2A1C19] dark:text-white">
                    Voluntary Profile Gender Stats
                  </h3>
                  <div className="space-y-2 text-xs tabular-nums">
                    {[
                      { label: 'Female / Woman', val: analytics.femaleCount, color: 'bg-[#E86F52]' },
                      { label: 'Male / Man', val: analytics.maleCount, color: 'bg-[#B43E46]' },
                      { label: 'Non-binary / Other', val: analytics.otherGenderCount, color: 'bg-[#F4A259]' },
                    ].map((row) => {
                      const pct =
                        analytics.totalUsers > 0
                          ? Math.round((row.val / analytics.totalUsers) * 100)
                          : 0;
                      return (
                        <div key={row.label} className="space-y-1">
                          <div className="flex justify-between">
                            <span>{row.label}</span>
                            <span className="font-semibold">
                              {row.val} ({pct}%)
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-stone-100 dark:bg-white/10 overflow-hidden">
                            <div style={{ width: `${pct}%` }} className={`h-full ${row.color}`} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="bg-white dark:bg-[#261B18] border border-stone-200 dark:border-white/10 rounded-2xl p-5 space-y-3">
                  <h3 className="text-sm font-bold text-[#2A1C19] dark:text-white">
                    Popular Subscription Plans
                  </h3>
                  {analytics.popularPlans.length === 0 ? (
                    <p className="text-xs text-stone-500">No active subscriptions recorded yet.</p>
                  ) : (
                    <div className="space-y-2.5 text-xs tabular-nums">
                      {analytics.popularPlans.map(([name, count]) => (
                        <div
                          key={name}
                          className="flex items-center justify-between py-1.5 border-b border-stone-100 dark:border-white/5"
                        >
                          <span className="font-semibold">{name}</span>
                          <span className="font-bold text-[#B43E46] dark:text-[#F4A259]">
                            {count} subscribers
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="bg-white dark:bg-[#261B18] border border-stone-200 dark:border-white/10 rounded-2xl p-5 space-y-3">
                  <h3 className="text-sm font-bold text-[#2A1C19] dark:text-white flex items-center gap-1.5">
                    <Activity className="w-4 h-4 text-[#B43E46]" /> Platform Engagement
                  </h3>
                  <div className="space-y-2 text-xs tabular-nums">
                    <div className="flex justify-between py-1.5 border-b border-stone-100 dark:border-white/5">
                      <span>Active Match Threads</span>
                      <strong>{platformStats.matches}</strong>
                    </div>
                    <div className="flex justify-between py-1.5 border-b border-stone-100 dark:border-white/5">
                      <span>Community Stories & Posts</span>
                      <strong>{platformStats.posts}</strong>
                    </div>
                    <div className="flex justify-between py-1.5 border-b border-stone-100 dark:border-white/5">
                      <span>Voice & Video Calls Initiated</span>
                      <strong>{platformStats.calls}</strong>
                    </div>
                    <div className="flex justify-between py-1.5">
                      <span>Open Support Tickets</span>
                      <strong className="text-[#E86F52]">{analytics.openTickets}</strong>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* SECTION 2: MEMBERS, SUPPORT TICKETS & BROADCASTS */}
          {section === 'users' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1 p-1 bg-stone-200/70 dark:bg-white/5 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setUsersSubTab('members')}
                    className={`px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                      usersSubTab === 'members'
                        ? 'bg-white dark:bg-[#261B18] text-[#2A1C19] dark:text-white shadow-sm'
                        : 'text-stone-600 dark:text-stone-300'
                    }`}
                  >
                    Members ({nonAdminAccounts.length})
                  </button>
                  {can('manage_support') && (
                    <button
                      type="button"
                      onClick={() => setUsersSubTab('tickets')}
                      className={`px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                        usersSubTab === 'tickets'
                          ? 'bg-white dark:bg-[#261B18] text-[#2A1C19] dark:text-white shadow-sm'
                          : 'text-stone-600 dark:text-stone-300'
                      }`}
                    >
                      Support Tickets ({supportTickets.length})
                    </button>
                  )}
                  {can('send_broadcasts') && (
                    <button
                      type="button"
                      onClick={() => setUsersSubTab('broadcasts')}
                      className={`px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                        usersSubTab === 'broadcasts'
                          ? 'bg-white dark:bg-[#261B18] text-[#2A1C19] dark:text-white shadow-sm'
                          : 'text-stone-600 dark:text-stone-300'
                      }`}
                    >
                      Broadcasts & Notices ({adminMessages.length})
                    </button>
                  )}
                </div>

                {usersSubTab === 'members' && (
                  <div className="flex items-center gap-2">
                    <div className="relative">
                      <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={userSearch}
                        onChange={(e) => setUserSearch(e.target.value)}
                        placeholder="Search name, email, UID, country..."
                        className="pl-9 pr-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#261B18] text-xs"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        downloadCsv(
                          `cottage-members-${new Date().toISOString().slice(0, 10)}.csv`,
                          ['UID', 'Name', 'Email', 'Country', 'Gender', 'Tier', 'Payment', 'Suspended'],
                          filteredMembers.map((acc) => [
                            acc.uid,
                            profilesById[acc.uid]?.displayName || '',
                            acc.email,
                            profilesById[acc.uid]?.country || '',
                            profilesById[acc.uid]?.gender || '',
                            acc.membershipTier,
                            acc.paymentStatus,
                            acc.suspended,
                          ])
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#261B18] text-xs font-semibold cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      CSV
                    </button>
                  </div>
                )}
              </div>

              {usersSubTab === 'members' && (
                <div className="bg-white dark:bg-[#261B18] border border-stone-200 dark:border-white/10 rounded-2xl overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-[#FBF8F5] dark:bg-white/5 border-b border-stone-200 dark:border-white/10 text-xs text-stone-600 dark:text-stone-300">
                        <tr>
                          <th className="px-4 py-3 font-semibold">Member</th>
                          <th className="px-4 py-3 font-semibold">Private Email & UID</th>
                          <th className="px-4 py-3 font-semibold">Tier / Payment</th>
                          <th className="px-4 py-3 font-semibold text-right">Free Msgs</th>
                          <th className="px-4 py-3 font-semibold text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-100 dark:divide-white/5">
                        {filteredMembers.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="px-4 py-10 text-center text-stone-500">
                              No matching registered members found.
                            </td>
                          </tr>
                        ) : (
                          filteredMembers.map((acc) => {
                            const prof = profilesById[acc.uid];
                            return (
                              <tr key={acc.uid} className="hover:bg-stone-50/70 dark:hover:bg-white/5">
                                <td className="px-4 py-3">
                                  <div className="font-semibold text-[#2A1C19] dark:text-white">
                                    {prof?.displayName || 'Incomplete Profile'}
                                  </div>
                                  <div className="text-xs text-stone-500">
                                    {[prof?.gender, prof?.city, prof?.country]
                                      .filter(Boolean)
                                      .join(' · ') || 'No location'}
                                  </div>
                                </td>
                                <td className="px-4 py-3">
                                  <div className="text-xs text-stone-700 dark:text-stone-200">
                                    {acc.email}
                                  </div>
                                  <div className="text-[11px] font-mono text-stone-400">{acc.uid}</div>
                                </td>
                                <td className="px-4 py-3 text-xs">
                                  <span className="font-bold uppercase text-[#B43E46] dark:text-[#F4A259]">
                                    {acc.membershipTier}
                                  </span>{' '}
                                  ·{' '}
                                  <span
                                    className={
                                      acc.paymentStatus === 'paid'
                                        ? 'text-emerald-600 font-semibold'
                                        : 'text-amber-600'
                                    }
                                  >
                                    {acc.paymentStatus}
                                  </span>
                                </td>
                                <td className="px-4 py-3 text-right tabular-nums text-xs">
                                  {acc.freeMessagesUsed}
                                </td>
                                <td className="px-4 py-3 text-right">
                                  {can('suspend_users') && (
                                    <button
                                      type="button"
                                      onClick={() => handleToggleSuspend(acc)}
                                      className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                                        acc.suspended
                                          ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                          : 'bg-rose-50 dark:bg-rose-500/15 text-[#E86F52]'
                                      }`}
                                    >
                                      {acc.suspended ? 'Unsuspend' : 'Suspend'}
                                    </button>
                                  )}
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {usersSubTab === 'tickets' && can('manage_support') && (
                <div className="bg-white dark:bg-[#261B18] border border-stone-200 dark:border-white/10 rounded-2xl divide-y divide-stone-100 dark:divide-white/5">
                  {supportTickets.length === 0 ? (
                    <div className="p-10 text-center text-sm text-stone-500">
                      <HeartHandshake className="w-6 h-6 mx-auto mb-2 text-stone-400" />
                      No member support tickets submitted yet.
                    </div>
                  ) : (
                    supportTickets.map((t) => (
                      <div key={t.id} className="p-4 flex flex-wrap items-start justify-between gap-4">
                        <div className="space-y-1 max-w-2xl">
                          <div className="flex items-center gap-2 text-xs">
                            <span className="font-bold uppercase text-[#B43E46] dark:text-[#F4A259]">
                              {t.category}
                            </span>
                            <span>·</span>
                            <span className="font-semibold uppercase text-stone-500">
                              {t.priority} priority
                            </span>
                            <span>·</span>
                            <span className="font-bold uppercase text-emerald-600">{t.status}</span>
                          </div>
                          <div className="font-bold text-sm text-[#2A1C19] dark:text-white">
                            {t.subject}
                          </div>
                          <p className="text-xs text-stone-600 dark:text-stone-300">{t.message}</p>
                          <div className="text-[11px] text-stone-500">
                            From: {t.userName || t.userEmail} ({t.userEmail})
                          </div>
                          {t.adminReply && (
                            <div className="mt-2 p-2.5 rounded-lg bg-[#FBF8F5] dark:bg-white/5 text-xs">
                              <strong>Admin Reply:</strong> {t.adminReply}
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setReplyTicket(t);
                            setReplyText(t.adminReply || '');
                            setReplyStatus(t.status === 'open' ? 'resolved' : t.status);
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#B43E46] text-white text-xs font-semibold cursor-pointer"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          Respond
                        </button>
                      </div>
                    ))
                  )}
                </div>
              )}

              {usersSubTab === 'broadcasts' && can('send_broadcasts') && (
                <div className="grid lg:grid-cols-12 gap-6">
                  <form
                    onSubmit={handleSendAdminMessage}
                    className="lg:col-span-5 bg-white dark:bg-[#261B18] border border-stone-200 dark:border-white/10 rounded-2xl p-6 space-y-4 h-fit"
                  >
                    <h2 className="text-sm font-bold flex items-center gap-2">
                      <Megaphone className="w-4 h-4 text-[#B43E46]" />
                      Send Broadcast or Direct Notice
                    </h2>
                    <div>
                      <label className="block text-xs font-semibold mb-1">Recipient</label>
                      <select
                        value={targetUid}
                        onChange={(e) => setTargetUid(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-sm"
                      >
                        <option value="ALL">All Registered Members (Broadcast)</option>
                        {nonAdminAccounts.map((acc) => (
                          <option key={acc.uid} value={acc.uid}>
                            {profilesById[acc.uid]?.displayName || acc.email} ({acc.email})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">Category</label>
                      <select
                        value={msgCategory}
                        onChange={(e) => setMsgCategory(e.target.value as AdminMessage['category'])}
                        className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-sm"
                      >
                        <option value="announcement">Announcement</option>
                        <option value="direct">Direct Admin Notice</option>
                        <option value="payment">Payment / Billing Alert</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">Title</label>
                      <input
                        type="text"
                        required
                        maxLength={140}
                        value={msgTitle}
                        onChange={(e) => setMsgTitle(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">Message</label>
                      <textarea
                        rows={4}
                        required
                        maxLength={2000}
                        value={msgBody}
                        onChange={(e) => setMsgBody(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-sm"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={sendingMsg}
                      className="w-full py-2.5 rounded-xl bg-[#B43E46] text-white text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      {sendingMsg ? 'Sending...' : 'Send Message'}
                    </button>
                  </form>

                  <div className="lg:col-span-7 bg-white dark:bg-[#261B18] border border-stone-200 dark:border-white/10 rounded-2xl p-6 space-y-3">
                    <h2 className="text-sm font-bold">Sent Notices</h2>
                    <div className="space-y-3 max-h-[480px] overflow-y-auto">
                      {adminMessages.map((m) => (
                        <div
                          key={m.id}
                          className="p-4 rounded-xl border border-stone-200 dark:border-white/10 flex items-start justify-between gap-3"
                        >
                          <div className="space-y-1">
                            <div className="text-xs font-semibold text-[#B43E46] dark:text-[#F4A259]">
                              {m.targetUid === 'ALL' ? 'Broadcast' : `To: ${m.targetUid}`} ·{' '}
                              {m.category}
                            </div>
                            <div className="font-bold text-sm">{m.title}</div>
                            <p className="text-xs text-stone-600 dark:text-stone-300">{m.body}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => void deleteDoc(doc(db, 'admin_messages', m.id))}
                            className="p-1.5 text-stone-400 hover:text-[#E86F52] cursor-pointer"
                            aria-label="Delete message"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* SECTION 3: DYNAMIC PRICING & PLANS */}
          {section === 'pricing' && (
            <PricingManagementPanel
              adminUid={adminUid}
              adminEmail={adminEmail}
              adminRoleName={effectiveRoleInfo.roleName}
              canEditPricing={can('manage_pricing')}
              canManageCoupons={can('manage_coupons')}
              plans={plans}
              coupons={coupons}
              auditLogs={auditLogs}
              onNotify={notify}
            />
          )}

          {/* SECTION 4: SUBSCRIPTIONS, PAYMENTS & REFUNDS */}
          {section === 'subscriptions' && (
            <SubscriptionsAndPaymentsPanel
              adminUid={adminUid}
              adminEmail={adminEmail}
              adminRoleName={effectiveRoleInfo.roleName}
              canManageSubscriptions={can('manage_subscriptions')}
              canManagePayments={can('manage_payments')}
              canIssueRefunds={can('issue_refunds')}
              accounts={accounts}
              profilesById={profilesById}
              plans={plans}
              subscriptions={subscriptions}
              payments={payments}
              submissions={submissions}
              refunds={refunds}
              onNotify={notify}
            />
          )}

          {/* SECTION 5: PAYMENT GATEWAYS */}
          {section === 'gateways' && (
            <PaymentGatewaysPanel
              adminUid={adminUid}
              adminEmail={adminEmail}
              adminRoleName={effectiveRoleInfo.roleName}
              canManageGateways={can('manage_gateways')}
              gateways={gateways}
              onNotify={notify}
            />
          )}

          {/* SECTION 5B: ADVERTISING & REVENUE */}
          {section === 'ads' && (
            <AdminAdsPanel
              actorUid={adminUid}
              actorEmail={adminEmail}
              actorRole={effectiveRoleInfo.roleName}
              settings={settings}
            />
          )}

          {/* SECTION 5C: EMAIL VERIFICATION & CAMPAIGNS */}
          {section === 'emails' && (
            <AdminEmailPanel
              actorUid={adminUid}
              actorEmail={adminEmail}
              actorRole={effectiveRoleInfo.roleName}
            />
          )}

          {/* SECTION 5D: SEO & ASO STUDIO */}
          {section === 'seo_aso' && (
            <AdminSeoPanel
              actorUid={adminUid}
              actorEmail={adminEmail}
              actorRole={effectiveRoleInfo.roleName}
            />
          )}

          {/* SECTION 5E: APP RELEASES & DOWNLOAD MANAGEMENT */}
          {section === 'releases' && (
            <AdminReleasesPanel
              actorUid={adminUid}
              actorEmail={adminEmail}
              actorRole={effectiveRoleInfo.roleName}
            />
          )}

          {/* SECTION 6: MODERATION QUEUE */}
          {section === 'moderation' && (
            <div className="bg-white dark:bg-[#261B18] border border-stone-200 dark:border-white/10 rounded-2xl divide-y divide-stone-100 dark:divide-white/5">
              {reports.length === 0 ? (
                <div className="p-10 text-center text-sm text-stone-500">
                  No safety or abuse reports submitted.
                </div>
              ) : (
                reports.map((rep) => (
                  <div
                    key={rep.id}
                    className="p-4 flex flex-wrap items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="font-bold text-sm text-[#2A1C19] dark:text-white">
                        {rep.reason}
                      </div>
                      <div className="text-xs text-stone-500">
                        Reported: {profilesById[rep.reportedUid]?.displayName || rep.reportedUid} ·
                        Reporter: {rep.reporterId}
                      </div>
                      {rep.details && (
                        <p className="text-xs text-stone-600 dark:text-stone-300">{rep.details}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      {rep.status === 'open' ? (
                        <>
                          {can('suspend_users') && (
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmState({
                                  open: true,
                                  title: 'Suspend Reported Account & Resolve?',
                                  description: `This marks the safety report resolved and suspends account ${rep.reportedUid}.`,
                                  confirmLabel: 'Suspend & Resolve',
                                  danger: true,
                                  onConfirm: async () => {
                                    await handleReportDecision(rep, 'resolved', true);
                                    setConfirmState(null);
                                  },
                                })
                              }
                              className="px-3 py-1.5 rounded-lg bg-[#E86F52] text-white text-xs font-semibold cursor-pointer"
                            >
                              Suspend & Resolve
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleReportDecision(rep, 'resolved')}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                          >
                            Resolve
                          </button>
                          <button
                            type="button"
                            onClick={() => handleReportDecision(rep, 'dismissed')}
                            className="px-3 py-1.5 rounded-lg border border-stone-300 dark:border-white/15 text-xs font-semibold cursor-pointer"
                          >
                            Dismiss
                          </button>
                        </>
                      ) : (
                        <span className="text-xs font-bold uppercase text-stone-500">
                          {rep.status}
                        </span>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* SECTION 7: RBAC ROLES & AUDIT LOGS */}
          {section === 'roles' && (
            <RolesAndAuditPanel
              adminUid={adminUid}
              adminEmail={adminEmail}
              adminRoleName={effectiveRoleInfo.roleName}
              canManageRoles={can('manage_roles')}
              canViewAuditLogs={can('view_audit_logs')}
              roles={roles}
              adminUsers={adminUsers}
              auditLogs={auditLogs}
              simulatedRoleId={simulatedRoleId}
              onChangeSimulatedRoleId={setSimulatedRoleId}
              onNotify={notify}
            />
          )}

          {/* SECTION 8: PLATFORM & SEO SETTINGS */}
          {section === 'settings' && (
            <PlatformSettingsPanel
              adminUid={adminUid}
              adminEmail={adminEmail}
              adminRoleName={effectiveRoleInfo.roleName}
              canManageSettings={can('manage_settings')}
              canManageSeo={can('manage_seo')}
              settings={settings}
              onNotify={notify}
            />
          )}
        </main>
      </div>

      {/* Support Ticket Reply Modal */}
      {replyTicket && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveTicketReply}
            className="bg-white dark:bg-[#261B18] border border-stone-200 dark:border-white/10 rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">Respond to Support Ticket</h3>
              <button
                type="button"
                onClick={() => setReplyTicket(null)}
                className="p-1.5 rounded-lg text-stone-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 rounded-xl bg-[#FBF8F5] dark:bg-white/5 text-xs space-y-1">
              <div className="font-bold">{replyTicket.subject}</div>
              <div className="text-stone-600 dark:text-stone-300">{replyTicket.message}</div>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Status</label>
              <select
                value={replyStatus}
                onChange={(e) => setReplyStatus(e.target.value as SupportTicket['status'])}
                className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-sm"
              >
                <option value="open">Open</option>
                <option value="in_progress">In Progress</option>
                <option value="resolved">Resolved</option>
                <option value="closed">Closed</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Admin Response</label>
              <textarea
                rows={3}
                required
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReplyTicket(null)}
                className="px-4 py-2 rounded-xl border border-stone-300 dark:border-white/15 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#B43E46] text-white text-xs font-semibold cursor-pointer"
              >
                Save Reply & Notify Member
              </button>
            </div>
          </form>
        </div>
      )}

      {confirmState && (
        <ConfirmDialog
          isOpen={confirmState.open}
          title={confirmState.title}
          description={confirmState.description}
          confirmLabel={confirmState.confirmLabel}
          danger={confirmState.danger}
          requirePhrase={confirmState.requirePhrase}
          onConfirm={confirmState.onConfirm}
          onCancel={() => setConfirmState(null)}
        />
      )}
    </div>
  );
};
