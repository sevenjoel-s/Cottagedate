import React, { useEffect, useState } from 'react';
import {
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
} from '../../utils/localDataStore';
import {
  CheckCircle2,
  Download,
  Loader2,
  Mail,
  RefreshCw,
  Send,
  ShieldAlert,
  Users,
} from 'lucide-react';
import { auth, db } from '../../firebase';
import { EmailCampaign, EmailLog, EmailSubscriber, EmailTemplate } from '../../types';
import {
  downloadCsv,
  recordAuditLog,
  STARTER_EMAIL_TEMPLATES,
} from '../../utils/adminDefaults';

interface AdminEmailPanelProps {
  actorUid: string;
  actorEmail: string;
  actorRole: string;
}

export const AdminEmailPanel: React.FC<AdminEmailPanelProps> = ({
  actorUid,
  actorEmail,
  actorRole,
}) => {
  const [subTab, setSubTab] = useState<'overview' | 'templates' | 'subscribers' | 'campaigns' | 'logs'>('overview');
  const [health, setHealth] = useState<{
    provider?: string;
    configured?: boolean;
    fromEmail?: string;
    fromName?: string;
    replyTo?: string;
    expiryMinutes?: number;
    dnsChecklist?: Array<{ record: string; value: string }>;
  } | null>(null);
  const [templates, setTemplates] = useState<EmailTemplate[]>([]);
  const [subscribers, setSubscribers] = useState<EmailSubscriber[]>([]);
  const [campaigns, setCampaigns] = useState<EmailCampaign[]>([]);
  const [logs, setLogs] = useState<EmailLog[]>([]);

  const [testEmailTo, setTestEmailTo] = useState(actorEmail);
  const [sendingTest, setSendingTest] = useState(false);
  const [toast, setToast] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Campaign compose state
  const [campName, setCampName] = useState('');
  const [campSubject, setCampSubject] = useState('');
  const [campHtml, setCampHtml] = useState(
    '<p>Hello {{user_name}},</p><p>Here are the latest highlights from {{brand_name}}.</p>'
  );
  const [campAudience, setCampAudience] = useState<EmailCampaign['audienceSegment']>('all_subscribers');
  const [sendingCampaign, setSendingCampaign] = useState(false);

  // Add subscriber state
  const [newSubEmail, setNewSubEmail] = useState('');
  const [newSubName, setNewSubName] = useState('');

  useEffect(() => {
    (async () => {
      const token = await auth.currentUser?.getIdToken();
      if (!token) return;
      const res = await fetch('/api/admin/email/health', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) setHealth(await res.json());
    })().catch(() => {});

    const u1 = onSnapshot(collection(db, 'emailTemplates'), (snap) => {
      setTemplates(snap.docs.map((d) => d.data() as EmailTemplate));
    });
    const u2 = onSnapshot(collection(db, 'emailSubscribers'), (snap) => {
      setSubscribers(snap.docs.map((d) => d.data() as EmailSubscriber));
    });
    const u3 = onSnapshot(query(collection(db, 'emailCampaigns'), orderBy('createdAt', 'desc')), (snap) => {
      setCampaigns(snap.docs.map((d) => d.data() as EmailCampaign));
    });
    const u4 = onSnapshot(query(collection(db, 'emailLogs'), orderBy('createdAt', 'desc')), (snap) => {
      setLogs(snap.docs.map((d) => d.data() as EmailLog));
    });
    return () => {
      u1();
      u2();
      u3();
      u4();
    };
  }, []);

  const seedTemplates = async () => {
    for (const tpl of STARTER_EMAIL_TEMPLATES) {
      await setDoc(doc(db, 'emailTemplates', tpl.id), {
        ...tpl,
        updatedBy: actorEmail,
        updatedAt: serverTimestamp(),
      });
    }
    await recordAuditLog({
      actorUid,
      actorEmail,
      actorRole,
      action: 'SEED_EMAIL_TEMPLATES',
      targetType: 'emailTemplate',
      targetId: 'all',
      summary: 'Initialized 14 branded HTML email templates.',
    });
    setToast('14 starter email templates synced to Firestore.');
  };

  const handleSaveTemplate = async (tpl: EmailTemplate, patch: Partial<EmailTemplate>) => {
    await setDoc(
      doc(db, 'emailTemplates', tpl.id),
      {
        ...tpl,
        ...patch,
        updatedBy: actorEmail,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    setToast(`Template "${tpl.name}" saved.`);
  };

  const handleSendTest = async (e: React.FormEvent) => {
    e.preventDefault();
    setSendingTest(true);
    setErrorMsg('');
    setToast('');
    try {
      const token = await auth.currentUser?.getIdToken();
      const res = await fetch('/api/admin/email/test', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ to: testEmailTo }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        provider?: string;
        messageId?: string;
        error?: string;
      };
      const logRef = doc(collection(db, 'emailLogs'));
      await setDoc(logRef, {
        id: logRef.id,
        recipientEmail: testEmailTo,
        templateKey: 'test',
        subject: 'COTTAGE Email Delivery Test',
        provider: json.provider || health?.provider || 'smtp',
        status: res.ok && json.ok ? 'sent' : 'failed',
        messageId: json.messageId || '',
        errorMessage: json.error || '',
        createdAt: serverTimestamp(),
      });
      if (!res.ok || !json.ok) {
        setErrorMsg(json.error || 'Test email delivery failed.');
      } else {
        setToast(`Real test email delivered to ${testEmailTo} (ID: ${json.messageId || 'OK'})`);
      }
    } finally {
      setSendingTest(false);
    }
  };

  const handleAddSubscriber = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubEmail.trim()) return;
    const ref = doc(collection(db, 'emailSubscribers'));
    await setDoc(ref, {
      id: ref.id,
      email: newSubEmail.trim().toLowerCase(),
      displayName: newSubName.trim() || newSubEmail.split('@')[0],
      status: 'subscribed',
      source: 'admin',
      marketingConsent: true,
      consentTimestamp: new Date().toISOString(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    setNewSubEmail('');
    setNewSubName('');
    setToast('Consenting subscriber added.');
  };

  const handleSendCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    const activeSubs = subscribers.filter((s) => s.status === 'subscribed' && s.marketingConsent);
    if (activeSubs.length === 0) {
      setErrorMsg('No active consenting subscribers found. Add or import subscribers first.');
      return;
    }
    setSendingCampaign(true);
    setErrorMsg('');
    setToast('');
    try {
      const token = await auth.currentUser?.getIdToken();
      const res = await fetch('/api/admin/email/send-campaign', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          recipients: activeSubs.map((s) => ({ email: s.email, displayName: s.displayName })),
          subject: campSubject,
          htmlBody: campHtml,
          textBody: campSubject,
        }),
      });
      const json = (await res.json()) as {
        error?: string;
        provider?: string;
        total?: number;
        sentCount?: number;
        failedCount?: number;
      };
      if (!res.ok) {
        setErrorMsg(json.error || 'Campaign failed to send.');
        return;
      }
      const cRef = doc(collection(db, 'emailCampaigns'));
      await setDoc(cRef, {
        id: cRef.id,
        name: campName || campSubject,
        subject: campSubject,
        htmlBody: campHtml,
        textBody: campSubject,
        audienceSegment: campAudience,
        status: (json.sentCount || 0) > 0 ? 'sent' : 'failed',
        totalRecipients: json.total || activeSubs.length,
        sentCount: json.sentCount || 0,
        failedCount: json.failedCount || 0,
        createdBy: actorEmail,
        sentAt: serverTimestamp(),
        createdAt: serverTimestamp(),
      });
      await recordAuditLog({
        actorUid,
        actorEmail,
        actorRole,
        action: 'SEND_EMAIL_CAMPAIGN',
        targetType: 'emailCampaign',
        targetId: cRef.id,
        summary: `Sent campaign "${campSubject}" (${json.sentCount}/${json.total} delivered)`,
      });
      setToast(`Campaign finished: ${json.sentCount} delivered, ${json.failedCount} failed.`);
      setCampName('');
      setCampSubject('');
    } finally {
      setSendingCampaign(false);
    }
  };

  const effectiveTemplates =
    templates.length > 0 ? templates : (STARTER_EMAIL_TEMPLATES as EmailTemplate[]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-[#2A1C19] dark:text-white flex items-center gap-2">
            <Mail className="w-5 h-5 text-[#B43E46] dark:text-[#F4A259]" />
            Email Verification & Transactional Center
          </h2>
          <p className="text-xs text-stone-600 dark:text-stone-300">
            Configure SMTP / Resend / SendGrid / Brevo secrets in Settings &gt; Secrets, test deliverability, edit templates, and send compliant campaigns.
          </p>
        </div>
        <button
          type="button"
          onClick={seedTemplates}
          className="px-3.5 py-2 rounded-xl bg-[#B43E46] hover:bg-[#963138] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Sync 14 Starter Templates
        </button>
      </div>

      {toast && (
        <div className="rounded-xl bg-emerald-50 dark:bg-emerald-500/20 border border-emerald-200 dark:border-emerald-400/30 px-4 py-2.5 text-xs text-emerald-800 dark:text-emerald-100">
          {toast}
        </div>
      )}
      {errorMsg && (
        <div className="rounded-xl bg-rose-50 dark:bg-rose-500/20 border border-rose-200 dark:border-rose-400/30 px-4 py-2.5 text-xs text-rose-800 dark:text-rose-100 flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'overview', label: 'SMTP & Deliverability' },
            { id: 'templates', label: `HTML Templates (${effectiveTemplates.length})` },
            { id: 'subscribers', label: `Subscribers (${subscribers.length})` },
            { id: 'campaigns', label: `Campaigns (${campaigns.length})` },
            { id: 'logs', label: `Delivery Logs (${logs.length})` },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id)}
            className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
              subTab === t.id
                ? 'bg-[#B43E46] text-white'
                : 'bg-white dark:bg-[#261B18] border border-stone-200 dark:border-white/10 text-stone-600 dark:text-stone-300 hover:text-[#2A1C19] dark:hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {subTab === 'overview' && (
        <div className="grid lg:grid-cols-2 gap-6">
          <div className="rounded-2xl bg-white dark:bg-[#261B18] border border-stone-200 dark:border-white/10 p-6 space-y-4">
            <h3 className="font-bold text-base text-[#2A1C19] dark:text-white flex items-center gap-2">
              {health?.configured ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <ShieldAlert className="w-5 h-5 text-[#F4A259]" />
              )}
              Server Email Provider Status
            </h3>
            <div className="rounded-xl bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-200 dark:border-white/10 p-4 text-xs space-y-2 text-[#2A1C19] dark:text-stone-200">
              <div>Status: <strong className={health?.configured ? 'text-emerald-600 dark:text-emerald-400' : 'text-[#C84B31] dark:text-[#F4A259]'}>
                {health?.configured ? 'Configured & Ready' : 'Awaiting Server SMTP / API Credentials'}
              </strong></div>
              <div>Active Driver: <strong className="uppercase">{health?.provider || 'smtp'}</strong></div>
              <div>Sender Identity: <span className="font-mono">{health?.fromName} &lt;{health?.fromEmail}&gt;</span></div>
              <div>Token Expiration Window: <strong>{health?.expiryMinutes || 30} minutes</strong></div>
            </div>

            <form onSubmit={handleSendTest} className="space-y-3 pt-2">
              <label className="block text-xs font-bold text-stone-700 dark:text-stone-200">
                Send Live Verification / Test Email
              </label>
              <div className="flex gap-2">
                <input
                  type="email"
                  value={testEmailTo}
                  onChange={(e) => setTestEmailTo(e.target.value)}
                  required
                  className="flex-1 px-3 py-2 rounded-xl bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-300 dark:border-white/15 text-xs text-[#2A1C19] dark:text-white"
                />
                <button
                  type="submit"
                  disabled={sendingTest}
                  className="px-4 py-2 rounded-xl bg-[#B43E46] hover:bg-[#963138] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {sendingTest ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                  Send Test
                </button>
              </div>
            </form>
          </div>

          <div className="rounded-2xl bg-white dark:bg-[#261B18] border border-stone-200 dark:border-white/10 p-6 space-y-3">
            <h3 className="font-bold text-base text-[#2A1C19] dark:text-white">DNS Deliverability Checklist (SPF / DKIM / DMARC)</h3>
            <p className="text-xs text-stone-600 dark:text-stone-300">
              Publish these DNS TXT/CNAME records on your sending domain so verification links and receipts land cleanly in user inboxes rather than spam folders.
            </p>
            <div className="space-y-2.5 text-xs">
              {(health?.dnsChecklist || [
                { record: 'SPF', value: 'v=spf1 include:_spf.google.com include:sendgrid.net ~all' },
                { record: 'DKIM', value: 'Configure TXT/CNAME key provided by your SMTP/API provider' },
                { record: 'DMARC', value: 'v=DMARC1; p=quarantine; rua=mailto:support@cottage.app' },
              ]).map((d) => (
                <div key={d.record} className="p-3 rounded-xl bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-200 dark:border-white/10">
                  <div className="font-bold text-[#B43E46] dark:text-[#F4A259]">{d.record} Record</div>
                  <div className="font-mono text-[11px] text-stone-700 dark:text-stone-200 break-all mt-1">{d.value}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {subTab === 'templates' && (
        <div className="grid md:grid-cols-2 gap-4">
          {effectiveTemplates.map((tpl) => (
            <div key={tpl.id} className="rounded-2xl bg-white dark:bg-[#261B18] border border-stone-200 dark:border-white/10 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-sm font-bold text-[#2A1C19] dark:text-white">{tpl.name}</div>
                  <div className="text-[11px] text-[#B43E46] dark:text-[#F4A259] uppercase">{tpl.category} · {tpl.key}</div>
                </div>
                <button
                  type="button"
                  onClick={() => handleSaveTemplate(tpl, { isActive: !tpl.isActive })}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold cursor-pointer ${
                    tpl.isActive ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300' : 'bg-stone-200 dark:bg-stone-600/30 text-stone-600 dark:text-stone-300'
                  }`}
                >
                  {tpl.isActive ? 'Active' : 'Disabled'}
                </button>
              </div>
              <input
                type="text"
                defaultValue={tpl.subject}
                onBlur={(e) => handleSaveTemplate(tpl, { subject: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-300 dark:border-white/15 text-xs text-[#2A1C19] dark:text-white"
              />
              <textarea
                rows={4}
                defaultValue={tpl.htmlBody}
                onBlur={(e) => handleSaveTemplate(tpl, { htmlBody: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-300 dark:border-white/15 text-[11px] font-mono text-stone-700 dark:text-stone-200"
              />
              <div className="text-[11px] text-stone-500 dark:text-stone-400">
                Placeholders: {tpl.placeholders.map((ph) => `{{${ph}}}`).join(', ')}
              </div>
            </div>
          ))}
        </div>
      )}

      {subTab === 'subscribers' && (
        <div className="rounded-2xl bg-white dark:bg-[#261B18] border border-stone-200 dark:border-white/10 p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-bold text-[#2A1C19] dark:text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-[#B43E46] dark:text-[#F4A259]" /> Consenting Email Subscribers
            </h3>
            <button
              type="button"
              onClick={() =>
                downloadCsv(
                  'cottage-subscribers.csv',
                  ['Email', 'Name', 'Status', 'Source', 'Consent'],
                  subscribers.map((s) => [s.email, s.displayName, s.status, s.source, s.marketingConsent])
                )
              }
              className="px-3 py-1.5 rounded-xl bg-stone-100 dark:bg-white/10 text-xs font-bold text-[#2A1C19] dark:text-white inline-flex items-center gap-1 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> Export Subscribers CSV
            </button>
          </div>
          <form onSubmit={handleAddSubscriber} className="grid sm:grid-cols-3 gap-2">
            <input
              type="email"
              value={newSubEmail}
              onChange={(e) => setNewSubEmail(e.target.value)}
              placeholder="subscriber@domain.com"
              required
              className="px-3 py-2 rounded-xl bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-300 dark:border-white/15 text-xs text-[#2A1C19] dark:text-white"
            />
            <input
              type="text"
              value={newSubName}
              onChange={(e) => setNewSubName(e.target.value)}
              placeholder="Display Name"
              className="px-3 py-2 rounded-xl bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-300 dark:border-white/15 text-xs text-[#2A1C19] dark:text-white"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-[#B43E46] hover:bg-[#963138] text-white text-xs font-bold cursor-pointer"
            >
              Add Consenting Subscriber
            </button>
          </form>
          <div className="overflow-x-auto text-xs">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-stone-200 dark:border-white/10 text-stone-600 dark:text-stone-300">
                  <th className="py-2">Email</th>
                  <th className="py-2">Name</th>
                  <th className="py-2">Source</th>
                  <th className="py-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {subscribers.map((s) => (
                  <tr key={s.id} className="border-b border-stone-100 dark:border-white/5">
                    <td className="py-2 font-mono">{s.email}</td>
                    <td className="py-2">{s.displayName}</td>
                    <td className="py-2 uppercase text-[11px]">{s.source}</td>
                    <td className="py-2">
                      <span className="px-2 py-0.5 rounded-full bg-stone-100 dark:bg-white/10 capitalize">{s.status}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'campaigns' && (
        <div className="grid lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleSendCampaign}
            className="lg:col-span-7 rounded-2xl bg-white dark:bg-[#261B18] border border-stone-200 dark:border-white/10 p-6 space-y-4"
          >
            <h3 className="font-bold text-[#2A1C19] dark:text-white">Send Email Campaign</h3>
            <input
              type="text"
              value={campName}
              onChange={(e) => setCampName(e.target.value)}
              placeholder="Internal Campaign Name (e.g. Monthly Global Digest)"
              className="w-full px-3 py-2 rounded-xl bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-300 dark:border-white/15 text-xs text-[#2A1C19] dark:text-white"
            />
            <input
              type="text"
              value={campSubject}
              onChange={(e) => setCampSubject(e.target.value)}
              placeholder="Email Subject Line"
              required
              className="w-full px-3 py-2 rounded-xl bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-300 dark:border-white/15 text-xs text-[#2A1C19] dark:text-white"
            />
            <select
              value={campAudience}
              onChange={(e) => setCampAudience(e.target.value as EmailCampaign['audienceSegment'])}
              className="w-full px-3 py-2 rounded-xl bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-300 dark:border-white/15 text-xs text-[#2A1C19] dark:text-white"
            >
              <option value="all_subscribers">All Opt-In Subscribers</option>
              <option value="verified_members">Verified Members</option>
              <option value="premium_members">Premium Members</option>
              <option value="advertisers">Advertisers</option>
            </select>
            <textarea
              rows={6}
              value={campHtml}
              onChange={(e) => setCampHtml(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-300 dark:border-white/15 text-xs font-mono text-[#2A1C19] dark:text-white"
            />
            <div className="text-[11px] text-stone-600 dark:text-stone-300">
              Automatic signed <code>unsubscribe_url</code> footer is injected into every marketing email.
            </div>
            <button
              type="submit"
              disabled={sendingCampaign}
              className="px-5 py-2.5 rounded-xl bg-[#B43E46] hover:bg-[#963138] text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
            >
              {sendingCampaign ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              Dispatch Campaign Batch
            </button>
          </form>

          <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#261B18] border border-stone-200 dark:border-white/10 p-6 space-y-3">
            <h3 className="font-bold text-[#2A1C19] dark:text-white">Past Campaigns</h3>
            {campaigns.length === 0 ? (
              <p className="text-xs text-stone-500 dark:text-stone-400">No campaigns sent yet.</p>
            ) : (
              campaigns.map((c) => (
                <div key={c.id} className="p-3 rounded-xl bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-200 dark:border-white/10 text-xs space-y-1">
                  <div className="font-bold text-[#2A1C19] dark:text-white">{c.subject}</div>
                  <div className="text-stone-600 dark:text-stone-300">
                    Delivered: {c.sentCount} / {c.totalRecipients} · Status: {c.status}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {subTab === 'logs' && (
        <div className="rounded-2xl bg-white dark:bg-[#261B18] border border-stone-200 dark:border-white/10 p-6 overflow-x-auto text-xs">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-stone-200 dark:border-white/10 text-stone-600 dark:text-stone-300">
                <th className="py-2">Recipient</th>
                <th className="py-2">Subject</th>
                <th className="py-2">Provider</th>
                <th className="py-2">Status</th>
                <th className="py-2">Details</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((l) => (
                <tr key={l.id} className="border-b border-stone-100 dark:border-white/5">
                  <td className="py-2 font-mono">{l.recipientEmail}</td>
                  <td className="py-2">{l.subject}</td>
                  <td className="py-2 uppercase">{l.provider}</td>
                  <td className="py-2">
                    <span className={l.status === 'sent' ? 'text-emerald-600 dark:text-emerald-400 font-bold' : 'text-rose-600 dark:text-rose-400 font-bold'}>
                      {l.status}
                    </span>
                  </td>
                  <td className="py-2 text-stone-500 dark:text-stone-400">{l.messageId || l.errorMessage || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
