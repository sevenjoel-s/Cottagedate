import React, { useEffect, useState } from 'react';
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
  CheckCircle2,
  Lock,
  LogOut,
  Megaphone,
  Save,
  Send,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Users,
  XCircle,
} from 'lucide-react';
import {
  db,
  handleFirestoreError,
  isAuthorizedAdminEmail,
  OperationType,
} from '../firebase';
import {
  AdminMessage,
  AppSettings,
  PaymentSubmission,
  PrivateAccount,
  PublicProfile,
  SafetyReport,
  UILanguage,
} from '../types';
import { UI_LANGUAGES } from '../utils/i18n';

interface AdminDashboardProps {
  adminUid: string;
  adminEmail: string;
  settings: AppSettings;
  onExitAdmin: () => void;
}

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
  settings,
  onExitAdmin,
}) => {
  const [tab, setTab] = useState<'overview' | 'payments' | 'messages' | 'settings' | 'reports'>(
    'overview'
  );
  const [lockStatus, setLockStatus] = useState<'checking' | 'granted' | 'blocked'>('checking');
  const [lockMessage, setLockMessage] = useState('');

  const [accounts, setAccounts] = useState<PrivateAccount[]>([]);
  const [profilesById, setProfilesById] = useState<Record<string, PublicProfile>>({});
  const [payments, setPayments] = useState<PaymentSubmission[]>([]);
  const [reports, setReports] = useState<SafetyReport[]>([]);
  const [adminMessages, setAdminMessages] = useState<AdminMessage[]>([]);

  // General settings form state
  const [formSettings, setFormSettings] = useState<AppSettings>(settings);
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsSaved, setSettingsSaved] = useState(false);

  // Admin messaging state
  const [targetUid, setTargetUid] = useState<string>('ALL');
  const [msgCategory, setMsgCategory] = useState<AdminMessage['category']>('announcement');
  const [msgTitle, setMsgTitle] = useState('');
  const [msgBody, setMsgBody] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);

  useEffect(() => {
    setFormSettings(settings);
  }, [settings]);

  // Single-Admin Exclusive Session Lock
  useEffect(() => {
    if (!isAuthorizedAdminEmail(adminEmail)) {
      setLockStatus('blocked');
      setLockMessage('Unauthorized email. Only the primary administrator may enter.');
      return;
    }

    const tabSessionId = getOrCreateTabSessionId();
    let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
    let cancelled = false;

    const acquireLock = async () => {
      try {
        // Ensure /admins/{adminUid} exists
        const adminDocRef = doc(db, 'admins', adminUid);
        const adminSnap = await getDoc(adminDocRef);
        if (!adminSnap.exists()) {
          await setDoc(adminDocRef, {
            uid: adminUid,
            email: adminEmail.toLowerCase(),
            createdAt: serverTimestamp(),
          });
        }

        const lockRef = doc(db, 'admin_session', 'active');
        const lockSnap = await getDoc(lockRef);

        if (lockSnap.exists()) {
          const data = lockSnap.data() as {
            activeUid: string;
            activeEmail: string;
            sessionId: string;
            isActive: boolean;
            lastHeartbeat?: { toMillis?: () => number };
          };
          const lastBeatMs = data.lastHeartbeat?.toMillis ? data.lastHeartbeat.toMillis() : 0;
          const isRecent = Date.now() - lastBeatMs < 3 * 60 * 1000;

          if (data.isActive && data.sessionId !== tabSessionId && isRecent) {
            if (!cancelled) {
              setLockStatus('blocked');
              setLockMessage(
                `Another admin session (${data.activeEmail}) is currently active. Only one admin can enter at any time.`
              );
            }
            return;
          }
        }

        await setDoc(lockRef, {
          activeUid: adminUid,
          activeEmail: adminEmail.toLowerCase(),
          sessionId: tabSessionId,
          isActive: true,
          lockedAt: serverTimestamp(),
          lastHeartbeat: serverTimestamp(),
        });

        if (!cancelled) {
          setLockStatus('granted');
        }

        heartbeatTimer = setInterval(() => {
          void updateDoc(lockRef, {
            lastHeartbeat: serverTimestamp(),
          }).catch(() => {
            // ignore transient network glitch
          });
        }, 45000);
      } catch (err) {
        if (!cancelled) {
          setLockStatus('blocked');
          setLockMessage('Single-admin session lock denied access because another admin session is active.');
        }
      }
    };

    void acquireLock();

    return () => {
      cancelled = true;
      if (heartbeatTimer) clearInterval(heartbeatTimer);
    };
  }, [adminUid, adminEmail]);

  // Subscribe to Admin Collections only when lock is granted
  useEffect(() => {
    if (lockStatus !== 'granted') return;

    const unsubAccounts = onSnapshot(
      collection(db, 'accounts'),
      (snap) => setAccounts(snap.docs.map((d) => d.data() as PrivateAccount)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'accounts')
    );

    const unsubProfiles = onSnapshot(
      collection(db, 'profiles'),
      (snap) => {
        const map: Record<string, PublicProfile> = {};
        snap.docs.forEach((d) => {
          map[d.id] = d.data() as PublicProfile;
        });
        setProfilesById(map);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'profiles')
    );

    const unsubPayments = onSnapshot(
      query(collection(db, 'payment_submissions'), orderBy('createdAt', 'desc')),
      (snap) => setPayments(snap.docs.map((d) => d.data() as PaymentSubmission)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'payment_submissions')
    );

    const unsubReports = onSnapshot(
      query(collection(db, 'reports'), orderBy('createdAt', 'desc')),
      (snap) => setReports(snap.docs.map((d) => d.data() as SafetyReport)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'reports')
    );

    const unsubMessages = onSnapshot(
      query(collection(db, 'admin_messages'), orderBy('createdAt', 'desc')),
      (snap) => setAdminMessages(snap.docs.map((d) => d.data() as AdminMessage)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'admin_messages')
    );

    return () => {
      unsubAccounts();
      unsubProfiles();
      unsubPayments();
      unsubReports();
      unsubMessages();
    };
  }, [lockStatus]);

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

  const handlePaymentDecision = async (
    sub: PaymentSubmission,
    decision: 'approved' | 'rejected'
  ) => {
    try {
      await updateDoc(doc(db, 'payment_submissions', sub.id), {
        status: decision,
        reviewedBy: adminEmail,
        updatedAt: serverTimestamp(),
      });

      if (decision === 'approved') {
        await updateDoc(doc(db, 'accounts', sub.uid), {
          paymentStatus: 'paid',
          membershipTier: sub.plan,
          updatedAt: serverTimestamp(),
        });
        if (profilesById[sub.uid]) {
          await updateDoc(doc(db, 'profiles', sub.uid), {
            membershipTier: sub.plan,
            verified: true,
            updatedAt: serverTimestamp(),
          });
        }
      } else {
        await updateDoc(doc(db, 'accounts', sub.uid), {
          paymentStatus: 'unpaid',
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `payment_submissions/${sub.id}`);
    }
  };

  const handleToggleSuspend = async (acc: PrivateAccount) => {
    if (acc.role === 'admin') return;
    try {
      await updateDoc(doc(db, 'accounts', acc.uid), {
        suspended: !acc.suspended,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `accounts/${acc.uid}`);
    }
  };

  const handleSaveGeneralSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setSettingsSaved(false);
    try {
      await setDoc(doc(db, 'app_settings', 'general'), {
        maintenanceMode: Boolean(formSettings.maintenanceMode),
        registrationOpen: Boolean(formSettings.registrationOpen),
        requirePaymentAfterVerify: Boolean(formSettings.requirePaymentAfterVerify),
        freeMessageLimit: Math.min(100, Math.max(0, Number(formSettings.freeMessageLimit) || 3)),
        translatorEnabled: Boolean(formSettings.translatorEnabled),
        defaultLanguage: formSettings.defaultLanguage || 'en',
        paypalLink: formSettings.paypalLink.trim(),
        paypalHostedButtonId: formSettings.paypalHostedButtonId.trim(),
        inviteMessage: (formSettings.inviteMessage || '').trim().slice(0, 500),
        updatedAt: serverTimestamp(),
        updatedBy: adminEmail,
      });
      setSettingsSaved(true);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'app_settings/general');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSendAdminMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!msgTitle.trim() || !msgBody.trim()) return;
    setSendingMsg(true);
    try {
      const ref = doc(collection(db, 'admin_messages'));
      await setDoc(ref, {
        id: ref.id,
        senderUid: adminUid,
        senderName: 'COTTAGE Admin',
        targetUid,
        title: msgTitle.trim().slice(0, 140),
        body: msgBody.trim().slice(0, 2000),
        category: msgCategory,
        createdAt: serverTimestamp(),
      });
      setMsgTitle('');
      setMsgBody('');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'admin_messages');
    } finally {
      setSendingMsg(false);
    }
  };

  const handleDeleteAdminMessage = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'admin_messages', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `admin_messages/${id}`);
    }
  };

  const handleReportStatus = async (report: SafetyReport, status: 'resolved' | 'dismissed') => {
    try {
      await updateDoc(doc(db, 'reports', report.id), {
        status,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `reports/${report.id}`);
    }
  };

  if (lockStatus === 'checking') {
    return (
      <div className="max-w-xl mx-auto px-6 py-16 text-center">
        <div className="bg-white border border-slate-200 rounded-2xl p-8 space-y-3">
          <Lock className="w-8 h-8 text-indigo-700 mx-auto" />
          <h2 className="text-lg font-bold text-slate-900">Verifying Exclusive Admin Session Lock...</h2>
        </div>
      </div>
    );
  }

  if (lockStatus === 'blocked') {
    return (
      <div className="max-w-xl mx-auto px-6 py-16 text-center">
        <div className="bg-white border border-rose-200 rounded-2xl p-8 space-y-4">
          <ShieldAlert className="w-10 h-10 text-rose-600 mx-auto" />
          <h2 className="text-xl font-bold text-slate-900">Single-Admin Lock Active</h2>
          <p className="text-sm text-slate-600">{lockMessage}</p>
          <button
            type="button"
            onClick={onExitAdmin}
            className="px-5 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 cursor-pointer"
          >
            Return to Home
          </button>
        </div>
      </div>
    );
  }

  const nonAdminAccounts = accounts.filter((a) => a.role !== 'admin');
  const pendingPaymentsCount = payments.filter((p) => p.status === 'pending').length;
  const openReportsCount = reports.filter((r) => r.status === 'open').length;

  return (
    <div className="max-w-7xl mx-auto px-6 py-8 space-y-6">
      {/* Admin Top Header */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700">
            <ShieldCheck className="w-4 h-4" />
            <span>Exclusive Single-Admin Session Active ({adminEmail})</span>
          </div>
          <h1 className="text-2xl font-bold text-slate-950 mt-1">COTTAGE Administration</h1>
        </div>

        <button
          type="button"
          onClick={handleReleaseAndExit}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          Release Lock & Exit
        </button>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-xl w-fit">
        {[
          { id: 'overview', label: `Members (${nonAdminAccounts.length})`, icon: Users },
          { id: 'payments', label: `PayPal Queue (${pendingPaymentsCount})`, icon: CheckCircle2 },
          { id: 'messages', label: 'Message Users', icon: Megaphone },
          { id: 'settings', label: 'General Settings', icon: Settings },
          { id: 'reports', label: `Reports (${openReportsCount})`, icon: ShieldAlert },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as typeof tab)}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                tab === item.id
                  ? 'bg-white text-slate-950 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Icon className="w-4 h-4" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* Tab 1: Members Overview */}
      {tab === 'overview' && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="font-bold text-slate-900">Registered Members</h2>
            <span className="text-xs text-slate-500">
              Admin profile is hidden from all user-facing discovery & search views.
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-semibold">Member</th>
                  <th className="px-4 py-3 font-semibold">Email (Private)</th>
                  <th className="px-4 py-3 font-semibold">Payment</th>
                  <th className="px-4 py-3 font-semibold">Tier</th>
                  <th className="px-4 py-3 font-semibold text-right">Free Msgs</th>
                  <th className="px-4 py-3 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {nonAdminAccounts.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                      No non-admin members registered yet.
                    </td>
                  </tr>
                ) : (
                  nonAdminAccounts.map((acc) => {
                    const prof = profilesById[acc.uid];
                    return (
                      <tr key={acc.uid} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 font-medium text-slate-900">
                          {prof?.displayName || 'Incomplete Profile'}
                          {prof?.country ? ` · ${prof.country}` : ''}
                        </td>
                        <td className="px-4 py-3 text-slate-600">{acc.email}</td>
                        <td className="px-4 py-3">
                          <span
                            className={`text-xs font-semibold ${
                              acc.paymentStatus === 'paid'
                                ? 'text-emerald-700'
                                : acc.paymentStatus === 'pending'
                                ? 'text-amber-700'
                                : 'text-rose-700'
                            }`}
                          >
                            {acc.paymentStatus}
                          </span>
                        </td>
                        <td className="px-4 py-3 uppercase text-xs font-semibold text-indigo-800">
                          {acc.membershipTier}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-slate-700">
                          {acc.freeMessagesUsed}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => handleToggleSuspend(acc)}
                            className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                              acc.suspended
                                ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                : 'bg-rose-50 text-rose-700 hover:bg-rose-100'
                            }`}
                          >
                            {acc.suspended ? 'Unsuspend' : 'Suspend'}
                          </button>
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

      {/* Tab 2: PayPal Payment Approval Queue */}
      {tab === 'payments' && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="p-4 border-b border-slate-200">
            <h2 className="font-bold text-slate-900">PayPal Payment Verification Queue</h2>
          </div>
          <div className="divide-y divide-slate-100">
            {payments.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No payment submissions yet.
              </div>
            ) : (
              payments.map((sub) => (
                <div
                  key={sub.id}
                  className="p-4 flex flex-wrap items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="font-bold text-sm text-slate-900">
                      {sub.userName || sub.userEmail} ·{' '}
                      <span className="uppercase text-indigo-800">{sub.plan}</span> ($
                      <span className="tabular-nums">{sub.amountUsd}</span>)
                    </div>
                    <div className="text-xs text-slate-600">
                      PayPal TX: <strong className="font-mono">{sub.paypalTransactionId}</strong> ·{' '}
                      {sub.userEmail}
                    </div>
                    {sub.notes && <div className="text-xs text-slate-500">Note: {sub.notes}</div>}
                  </div>
                  <div className="flex items-center gap-2">
                    {sub.status === 'pending' ? (
                      <>
                        <button
                          type="button"
                          onClick={() => handlePaymentDecision(sub, 'approved')}
                          className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Approve & Unlock
                        </button>
                        <button
                          type="button"
                          onClick={() => handlePaymentDecision(sub, 'rejected')}
                          className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Reject
                        </button>
                      </>
                    ) : (
                      <span
                        className={`text-xs font-bold uppercase ${
                          sub.status === 'approved' ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {sub.status}
                      </span>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Tab 3: Message Users (Broadcast or Direct) */}
      {tab === 'messages' && (
        <div className="grid lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleSendAdminMessage}
            className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-4 h-fit"
          >
            <h2 className="text-base font-bold text-slate-900">Send Message to Users</h2>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Recipient</label>
              <select
                value={targetUid}
                onChange={(e) => setTargetUid(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
              >
                <option value="ALL">All Registered Users (Broadcast Announcement)</option>
                {nonAdminAccounts.map((acc) => (
                  <option key={acc.uid} value={acc.uid}>
                    {profilesById[acc.uid]?.displayName || acc.email} ({acc.email})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Category</label>
              <select
                value={msgCategory}
                onChange={(e) => setMsgCategory(e.target.value as AdminMessage['category'])}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
              >
                <option value="announcement">Announcement</option>
                <option value="direct">Direct Admin Notice</option>
                <option value="payment">Payment / Membership Alert</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Title</label>
              <input
                type="text"
                required
                maxLength={140}
                value={msgTitle}
                onChange={(e) => setMsgTitle(e.target.value)}
                placeholder="e.g. Welcome to COTTAGE Global Meetup"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Message Body</label>
              <textarea
                rows={4}
                required
                maxLength={2000}
                value={msgBody}
                onChange={(e) => setMsgBody(e.target.value)}
                placeholder="Write your announcement or direct user message..."
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={sendingMsg}
              className="w-full py-2.5 rounded-xl bg-indigo-900 text-white text-sm font-semibold hover:bg-indigo-800 inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Send className="w-4 h-4" />
              {sendingMsg ? 'Sending...' : 'Send Admin Message'}
            </button>
          </form>

          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <h2 className="text-base font-bold text-slate-900">Sent Admin Messages</h2>
            <div className="space-y-3 max-h-[460px] overflow-y-auto">
              {adminMessages.length === 0 ? (
                <p className="text-sm text-slate-500">No announcements or direct messages sent yet.</p>
              ) : (
                adminMessages.map((m) => (
                  <div key={m.id} className="border border-slate-200 rounded-xl p-4 flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="text-xs font-semibold text-indigo-800">
                        {m.targetUid === 'ALL' ? 'Broadcast to All Users' : `Direct to ${m.targetUid}`} · {m.category}
                      </div>
                      <div className="font-bold text-sm text-slate-900">{m.title}</div>
                      <p className="text-xs text-slate-600 whitespace-pre-wrap">{m.body}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteAdminMessage(m.id)}
                      aria-label="Delete admin message"
                      className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Tab 4: General Settings */}
      {tab === 'settings' && (
        <form
          onSubmit={handleSaveGeneralSettings}
          className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5 max-w-3xl"
        >
          <h2 className="text-lg font-bold text-slate-900">General Platform Settings</h2>

          <div className="grid sm:grid-cols-2 gap-4">
            <label className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 cursor-pointer">
              <span className="text-sm font-medium text-slate-800">Maintenance Mode</span>
              <input
                type="checkbox"
                checked={formSettings.maintenanceMode}
                onChange={(e) =>
                  setFormSettings((s) => ({ ...s, maintenanceMode: e.target.checked }))
                }
                className="accent-rose-600 w-4 h-4"
              />
            </label>

            <label className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 cursor-pointer">
              <span className="text-sm font-medium text-slate-800">Registration Open</span>
              <input
                type="checkbox"
                checked={formSettings.registrationOpen}
                onChange={(e) =>
                  setFormSettings((s) => ({ ...s, registrationOpen: e.target.checked }))
                }
                className="accent-indigo-700 w-4 h-4"
              />
            </label>

            <label className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 cursor-pointer">
              <span className="text-sm font-medium text-slate-800">
                Payment Popup After Verification
              </span>
              <input
                type="checkbox"
                checked={formSettings.requirePaymentAfterVerify}
                onChange={(e) =>
                  setFormSettings((s) => ({ ...s, requirePaymentAfterVerify: e.target.checked }))
                }
                className="accent-indigo-700 w-4 h-4"
              />
            </label>

            <label className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 cursor-pointer">
              <span className="text-sm font-medium text-slate-800">Chat Language Translator</span>
              <input
                type="checkbox"
                checked={formSettings.translatorEnabled}
                onChange={(e) =>
                  setFormSettings((s) => ({ ...s, translatorEnabled: e.target.checked }))
                }
                className="accent-indigo-700 w-4 h-4"
              />
            </label>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Free Messages Limit Before Lock
              </label>
              <input
                type="number"
                min={0}
                max={100}
                value={formSettings.freeMessageLimit}
                onChange={(e) =>
                  setFormSettings((s) => ({
                    ...s,
                    freeMessageLimit: Number(e.target.value),
                  }))
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Default Platform Language
              </label>
              <select
                value={formSettings.defaultLanguage}
                onChange={(e) =>
                  setFormSettings((s) => ({
                    ...s,
                    defaultLanguage: e.target.value as UILanguage,
                  }))
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
              >
                {UI_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                PayPal Payment Link
              </label>
              <input
                type="url"
                value={formSettings.paypalLink}
                onChange={(e) =>
                  setFormSettings((s) => ({ ...s, paypalLink: e.target.value }))
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                PayPal Hosted Button ID
              </label>
              <input
                type="text"
                value={formSettings.paypalHostedButtonId}
                onChange={(e) =>
                  setFormSettings((s) => ({ ...s, paypalHostedButtonId: e.target.value }))
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Default Invite Share Message
            </label>
            <input
              type="text"
              maxLength={500}
              value={formSettings.inviteMessage || ''}
              onChange={(e) =>
                setFormSettings((s) => ({ ...s, inviteMessage: e.target.value }))
              }
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          <div className="flex items-center justify-between pt-2">
            {settingsSaved ? (
              <span className="text-xs font-semibold text-emerald-700">
                General settings saved!
              </span>
            ) : (
              <span />
            )}
            <button
              type="submit"
              disabled={savingSettings}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-900 text-white text-sm font-semibold hover:bg-indigo-800 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              {savingSettings ? 'Saving...' : 'Save General Settings'}
            </button>
          </div>
        </form>
      )}

      {/* Tab 5: Safety Reports */}
      {tab === 'reports' && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="p-4 border-b border-slate-200">
            <h2 className="font-bold text-slate-900">Safety & Abuse Reports</h2>
          </div>
          <div className="divide-y divide-slate-100">
            {reports.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">No safety reports filed.</div>
            ) : (
              reports.map((rep) => (
                <div key={rep.id} className="p-4 flex flex-wrap items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="text-sm font-bold text-slate-900">{rep.reason}</div>
                    <div className="text-xs text-slate-600">
                      Reported UID: {rep.reportedUid} · Reporter: {rep.reporterId}
                    </div>
                    {rep.details && <p className="text-xs text-slate-500">{rep.details}</p>}
                  </div>
                  <div className="flex items-center gap-2">
                    {rep.status === 'open' ? (
                      <>
                        <button
                          type="button"
                          onClick={() => handleReportStatus(rep, 'resolved')}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                        >
                          Resolve
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReportStatus(rep, 'dismissed')}
                          className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
                        >
                          Dismiss
                        </button>
                      </>
                    ) : (
                      <span className="text-xs font-bold uppercase text-slate-500">{rep.status}</span>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
