import React, { useMemo, useState } from 'react';
import {
  collection,
  doc,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from '../../utils/localDataStore';
import {
  BellRing,
  CheckCircle2,
  CreditCard,
  Download,
  FileText,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  UserPlus,
  X,
  XCircle,
} from 'lucide-react';
import { auth, db, handleFirestoreError, OperationType } from '../../firebase';
import {
  CurrencyCode,
  PaymentGatewayProvider,
  PaymentRecord,
  PaymentSubmission,
  PricingPlan,
  PrivateAccount,
  PublicProfile,
  RefundRecord,
  SubscriptionRecord,
} from '../../types';
import {
  computeNextPeriodEnd,
  downloadCsv,
  formatMoney,
  recordAuditLog,
  toDateObj,
} from '../../utils/adminDefaults';
import { ConfirmDialog } from './ConfirmDialog';

interface SubscriptionsAndPaymentsPanelProps {
  adminUid: string;
  adminEmail: string;
  adminRoleName: string;
  canManageSubscriptions: boolean;
  canManagePayments: boolean;
  canIssueRefunds: boolean;
  accounts: PrivateAccount[];
  profilesById: Record<string, PublicProfile>;
  plans: PricingPlan[];
  subscriptions: SubscriptionRecord[];
  payments: PaymentRecord[];
  submissions: PaymentSubmission[];
  refunds: RefundRecord[];
  onNotify: (type: 'success' | 'error', msg: string) => void;
}

export const SubscriptionsAndPaymentsPanel: React.FC<SubscriptionsAndPaymentsPanelProps> = ({
  adminUid,
  adminEmail,
  adminRoleName,
  canManageSubscriptions,
  canManagePayments,
  canIssueRefunds,
  accounts,
  profilesById,
  plans,
  subscriptions,
  payments,
  submissions,
  refunds,
  onNotify,
}) => {
  const [subView, setSubView] = useState<
    'subscriptions' | 'submissions' | 'payments' | 'refunds'
  >('subscriptions');
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  // Grant / Upgrade / Change Plan Modal
  const [grantOpen, setGrantOpen] = useState(false);
  const [grantUid, setGrantUid] = useState('');
  const [grantPlanId, setGrantPlanId] = useState('');
  const [grantDaysOverride, setGrantDaysOverride] = useState('');
  const [grantRecordPayment, setGrantRecordPayment] = useState(false);
  const [granting, setGranting] = useState(false);

  // Selected User History Drawer
  const [historyUid, setHistoryUid] = useState<string | null>(null);

  // Receipt Modal
  const [receiptPayment, setReceiptPayment] = useState<PaymentRecord | null>(null);

  // Refund Modal
  const [refundTarget, setRefundTarget] = useState<PaymentRecord | null>(null);
  const [refundAmount, setRefundAmount] = useState('');
  const [refundReason, setRefundReason] = useState('Customer requested refund within policy');

  // Confirmation dialog
  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    description: string;
    confirmLabel: string;
    danger?: boolean;
    requirePhrase?: string;
    onConfirm: () => Promise<void>;
  } | null>(null);

  const nonAdminAccounts = useMemo(
    () => accounts.filter((a) => a.role !== 'admin'),
    [accounts]
  );

  const queryLower = searchTerm.trim().toLowerCase();

  const filteredSubscriptions = useMemo(() => {
    return subscriptions.filter((s) => {
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      if (!queryLower) return true;
      const prof = profilesById[s.uid];
      return (
        s.uid.toLowerCase().includes(queryLower) ||
        s.userEmail.toLowerCase().includes(queryLower) ||
        (s.userName || '').toLowerCase().includes(queryLower) ||
        (prof?.displayName || '').toLowerCase().includes(queryLower) ||
        s.planName.toLowerCase().includes(queryLower)
      );
    });
  }, [subscriptions, statusFilter, queryLower, profilesById]);

  const filteredPayments = useMemo(() => {
    return payments.filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (!queryLower) return true;
      return (
        p.uid.toLowerCase().includes(queryLower) ||
        p.userEmail.toLowerCase().includes(queryLower) ||
        (p.userName || '').toLowerCase().includes(queryLower) ||
        p.gatewayTxId.toLowerCase().includes(queryLower) ||
        p.receiptNumber.toLowerCase().includes(queryLower)
      );
    });
  }, [payments, statusFilter, queryLower]);

  const filteredSubmissions = useMemo(() => {
    return submissions.filter((sub) => {
      if (statusFilter !== 'all' && sub.status !== statusFilter) return false;
      if (!queryLower) return true;
      return (
        sub.uid.toLowerCase().includes(queryLower) ||
        sub.userEmail.toLowerCase().includes(queryLower) ||
        (sub.userName || '').toLowerCase().includes(queryLower) ||
        sub.paypalTransactionId.toLowerCase().includes(queryLower)
      );
    });
  }, [submissions, statusFilter, queryLower]);

  const sendUserNotification = async (params: {
    targetUid: string;
    title: string;
    body: string;
    type: 'subscription' | 'payment' | 'renewal_reminder' | 'refund' | 'system';
  }) => {
    const nRef = doc(collection(db, 'notifications'));
    await setDoc(nRef, {
      id: nRef.id,
      targetUid: params.targetUid,
      title: params.title.slice(0, 140),
      body: params.body.slice(0, 1000),
      type: params.type,
      read: false,
      actionPage: 'membership',
      createdAt: serverTimestamp(),
    });
  };

  // Grant or Upgrade/Downgrade a Subscription
  const handleGrantOrChangePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageSubscriptions) return;
    const acc = nonAdminAccounts.find((a) => a.uid === grantUid);
    const plan = plans.find((p) => p.id === grantPlanId);
    if (!acc || !plan) {
      onNotify('error', 'Select both a valid member and a pricing plan.');
      return;
    }
    setGranting(true);
    try {
      const prof = profilesById[acc.uid];
      const now = new Date();
      const customDays = parseInt(grantDaysOverride, 10);
      const periodEnd =
        !Number.isNaN(customDays) && customDays > 0
          ? new Date(now.getTime() + customDays * 86400000)
          : computeNextPeriodEnd(plan.billingCycle, now);

      const subRef = doc(collection(db, 'subscriptions'));
      const lockedPrice = plan.currency === 'ETB' ? plan.etbPrice : plan.price;

      // Mark any previous active subscription as cancelled/upgraded
      const prevActive = subscriptions.find(
        (s) => s.uid === acc.uid && (s.status === 'active' || s.status === 'trialing')
      );
      if (prevActive) {
        await updateDoc(doc(db, 'subscriptions', prevActive.id), {
          status: 'cancelled',
          cancelledAt: serverTimestamp(),
          cancelReason: `Replaced by admin plan change to ${plan.name}`,
          updatedBy: adminEmail,
          updatedAt: serverTimestamp(),
        });
      }

      let paymentId = '';
      if (grantRecordPayment) {
        const payRef = doc(collection(db, 'payments'));
        paymentId = payRef.id;
        const receiptNum = `RCT-${Date.now().toString(36).toUpperCase()}`;
        await setDoc(payRef, {
          id: payRef.id,
          idempotencyKey: `adm_${Date.now()}_${acc.uid.slice(0, 8)}`,
          uid: acc.uid,
          userEmail: acc.email,
          userName: prof?.displayName || acc.email.split('@')[0],
          subscriptionId: subRef.id,
          planId: plan.id,
          planName: plan.name,
          tierKey: plan.tierKey,
          gateway: 'admin_manual',
          gatewayTxId: `ADM-${Date.now().toString(36).toUpperCase()}`,
          currency: plan.currency,
          baseAmount: lockedPrice,
          discountAmount: 0,
          taxAmount: 0,
          serviceFeeAmount: 0,
          processingFeeAmount: 0,
          totalAmount: lockedPrice,
          refundedAmount: 0,
          status: 'completed',
          verificationMethod: 'admin_verified',
          verifiedBy: adminEmail,
          receiptNumber: receiptNum,
          notes: `Admin granted ${plan.name}`,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      await setDoc(subRef, {
        id: subRef.id,
        uid: acc.uid,
        userEmail: acc.email,
        userName: prof?.displayName || acc.email.split('@')[0],
        planId: plan.id,
        planName: plan.name,
        tierKey: plan.tierKey,
        billingCycle: plan.billingCycle,
        currency: plan.currency,
        lockedPrice,
        status: plan.freeTrialEnabled && plan.trialDays > 0 ? 'trialing' : 'active',
        autoRenew: plan.autoRenewDefault,
        priceChangeConsentStatus: 'grandfathered',
        gateway: 'admin_manual',
        currentPeriodStart: Timestamp.fromDate(now),
        currentPeriodEnd: Timestamp.fromDate(periodEnd),
        lastPaymentId: paymentId,
        updatedBy: adminEmail,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await updateDoc(doc(db, 'accounts', acc.uid), {
        paymentStatus: 'paid',
        membershipTier: plan.tierKey,
        activePlanId: plan.id,
        activeSubscriptionId: subRef.id,
        updatedAt: serverTimestamp(),
      });

      if (prof) {
        await updateDoc(doc(db, 'profiles', acc.uid), {
          membershipTier: plan.tierKey,
          verified: true,
          updatedAt: serverTimestamp(),
        });
      }

      await sendUserNotification({
        targetUid: acc.uid,
        title: `${plan.name} Membership Activated`,
        body: `Your ${plan.name} (${plan.billingCycle}) subscription is now active through ${periodEnd.toLocaleDateString()}.`,
        type: 'subscription',
      });

      await recordAuditLog({
        actorUid: adminUid,
        actorEmail: adminEmail,
        actorRole: adminRoleName,
        action: prevActive ? 'CHANGE_SUBSCRIPTION_PLAN' : 'GRANT_SUBSCRIPTION',
        targetType: 'subscription',
        targetId: subRef.id,
        summary: `Assigned ${plan.name} (${formatMoney(lockedPrice, plan.currency)}) to ${acc.email}`,
        oldValue: prevActive ? { planId: prevActive.planId, status: prevActive.status } : '',
        newValue: { planId: plan.id, tierKey: plan.tierKey, lockedPrice, currency: plan.currency },
      });

      onNotify('success', `Activated ${plan.name} for ${acc.email}.`);
      setGrantOpen(false);
      setGrantDaysOverride('');
      setGrantRecordPayment(false);
    } catch (err) {
      onNotify('error', 'Could not update member subscription.');
      handleFirestoreError(err, OperationType.WRITE, 'subscriptions');
    } finally {
      setGranting(false);
    }
  };

  const handleExtendSubscription = async (sub: SubscriptionRecord, addDays: number) => {
    if (!canManageSubscriptions) return;
    try {
      const baseDate = toDateObj(sub.currentPeriodEnd) || new Date();
      const effectiveBase = baseDate.getTime() > Date.now() ? baseDate : new Date();
      const nextEnd = new Date(effectiveBase.getTime() + addDays * 86400000);

      await updateDoc(doc(db, 'subscriptions', sub.id), {
        status: 'active',
        currentPeriodEnd: Timestamp.fromDate(nextEnd),
        updatedBy: adminEmail,
        updatedAt: serverTimestamp(),
      });

      await updateDoc(doc(db, 'accounts', sub.uid), {
        paymentStatus: 'paid',
        membershipTier: sub.tierKey,
        activeSubscriptionId: sub.id,
        updatedAt: serverTimestamp(),
      });

      await recordAuditLog({
        actorUid: adminUid,
        actorEmail: adminEmail,
        actorRole: adminRoleName,
        action: 'EXTEND_SUBSCRIPTION',
        targetType: 'subscription',
        targetId: sub.id,
        summary: `Extended ${sub.userEmail} (${sub.planName}) by +${addDays} days`,
        oldValue: { currentPeriodEnd: baseDate.toISOString(), status: sub.status },
        newValue: { currentPeriodEnd: nextEnd.toISOString(), status: 'active' },
      });

      onNotify('success', `Extended ${sub.planName} by ${addDays} days.`);
    } catch (err) {
      onNotify('error', 'Failed to extend subscription.');
      handleFirestoreError(err, OperationType.UPDATE, `subscriptions/${sub.id}`);
    }
  };

  const handleUpdateSubscriptionStatus = async (
    sub: SubscriptionRecord,
    nextStatus: SubscriptionRecord['status'],
    reason?: string
  ) => {
    if (!canManageSubscriptions) return;
    try {
      await updateDoc(doc(db, 'subscriptions', sub.id), {
        status: nextStatus,
        ...(nextStatus === 'cancelled'
          ? { cancelledAt: serverTimestamp(), cancelReason: reason || 'Cancelled by administrator' }
          : {}),
        updatedBy: adminEmail,
        updatedAt: serverTimestamp(),
      });

      const isActiveAccess = nextStatus === 'active' || nextStatus === 'trialing';
      await updateDoc(doc(db, 'accounts', sub.uid), {
        paymentStatus: isActiveAccess ? 'paid' : 'unpaid',
        membershipTier: isActiveAccess ? sub.tierKey : 'free',
        updatedAt: serverTimestamp(),
      });

      if (profilesById[sub.uid]) {
        await updateDoc(doc(db, 'profiles', sub.uid), {
          membershipTier: isActiveAccess ? sub.tierKey : 'free',
          updatedAt: serverTimestamp(),
        });
      }

      await sendUserNotification({
        targetUid: sub.uid,
        title: `Subscription ${nextStatus.replace('_', ' ').toUpperCase()}`,
        body:
          nextStatus === 'cancelled'
            ? `Your ${sub.planName} subscription has been cancelled. ${reason || ''}`
            : `Your ${sub.planName} subscription status changed to ${nextStatus}.`,
        type: 'subscription',
      });

      await recordAuditLog({
        actorUid: adminUid,
        actorEmail: adminEmail,
        actorRole: adminRoleName,
        action: `SUBSCRIPTION_${nextStatus.toUpperCase()}`,
        targetType: 'subscription',
        targetId: sub.id,
        summary: `Changed subscription for ${sub.userEmail} from ${sub.status} to ${nextStatus}`,
        oldValue: { status: sub.status },
        newValue: { status: nextStatus, reason: reason || '' },
      });

      onNotify('success', `Subscription marked as ${nextStatus}.`);
    } catch (err) {
      onNotify('error', 'Failed to update subscription status.');
      handleFirestoreError(err, OperationType.UPDATE, `subscriptions/${sub.id}`);
    }
  };

  const handleSendRenewalReminder = async (sub: SubscriptionRecord) => {
    if (!canManageSubscriptions) return;
    try {
      const endStr = toDateObj(sub.currentPeriodEnd)?.toLocaleDateString() || 'soon';
      await sendUserNotification({
        targetUid: sub.uid,
        title: `Renewal Reminder: ${sub.planName}`,
        body: `Your ${sub.planName} subscription (${formatMoney(
          sub.lockedPrice,
          sub.currency
        )}/${sub.billingCycle}) renews/expires on ${endStr}.`,
        type: 'renewal_reminder',
      });

      const msgRef = doc(collection(db, 'admin_messages'));
      await setDoc(msgRef, {
        id: msgRef.id,
        senderUid: adminUid,
        senderName: 'COTTAGE Billing',
        targetUid: sub.uid,
        title: `Renewal Notice for ${sub.planName}`,
        body: `Your ${sub.planName} plan is scheduled for ${endStr} at ${formatMoney(
          sub.lockedPrice,
          sub.currency
        )}.`,
        category: 'payment',
        createdAt: serverTimestamp(),
      });

      await recordAuditLog({
        actorUid: adminUid,
        actorEmail: adminEmail,
        actorRole: adminRoleName,
        action: 'SEND_RENEWAL_REMINDER',
        targetType: 'subscription',
        targetId: sub.id,
        summary: `Sent renewal reminder to ${sub.userEmail} for ${sub.planName}`,
      });

      onNotify('success', `Renewal reminder sent to ${sub.userEmail}.`);
    } catch (err) {
      onNotify('error', 'Failed to send renewal reminder.');
      handleFirestoreError(err, OperationType.CREATE, 'notifications');
    }
  };

  // Approve or Reject a Pending Payment Submission (creates verified PaymentRecord + SubscriptionRecord)
  const handleApproveOrRejectSubmission = async (
    sub: PaymentSubmission,
    decision: 'approved' | 'rejected'
  ) => {
    if (!canManagePayments) return;
    try {
      await updateDoc(doc(db, 'payment_submissions', sub.id), {
        status: decision,
        reviewedBy: adminEmail,
        updatedAt: serverTimestamp(),
      });

      if (decision === 'approved') {
        const matchedPlan =
          plans.find((p) => p.id === sub.planId) ||
          plans.find((p) => p.tierKey === sub.plan) ||
          plans[0];
        const currency: CurrencyCode = sub.currency || matchedPlan?.currency || 'USD';
        const paidAmount = Number(sub.totalAmount ?? sub.amountUsd ?? matchedPlan?.price ?? 0);
        const now = new Date();
        const cycle = matchedPlan?.billingCycle || 'monthly';
        const periodEnd = computeNextPeriodEnd(cycle, now);
        const gateway: PaymentGatewayProvider = sub.gateway || 'paypal';

        // Call server verify endpoint as admin if token available so receiptNumber is consistent
        let receiptNumber = `RCT-${Date.now().toString(36).toUpperCase()}`;
        try {
          const token = await auth.currentUser?.getIdToken();
          if (token && matchedPlan) {
            const verifyRes = await fetch('/api/payments/verify', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify({
                gateway,
                gatewayTxId: sub.paypalTransactionId,
                planId: matchedPlan.id,
                currency,
                couponCode: sub.couponCode || '',
              }),
            });
            if (verifyRes.ok) {
              const vJson = (await verifyRes.json()) as { receiptNumber?: string };
              if (vJson.receiptNumber) receiptNumber = vJson.receiptNumber;
            }
          }
        } catch {
          // Proceed with generated receipt number
        }

        const payRef = doc(collection(db, 'payments'));
        const subscriptionRef = doc(collection(db, 'subscriptions'));

        await setDoc(payRef, {
          id: payRef.id,
          idempotencyKey: `subm_${sub.id}`,
          uid: sub.uid,
          userEmail: sub.userEmail,
          userName: sub.userName || sub.userEmail.split('@')[0],
          subscriptionId: subscriptionRef.id,
          planId: matchedPlan?.id || sub.planId || `plan_${sub.plan}`,
          planName: sub.planName || matchedPlan?.name || sub.plan.toUpperCase(),
          tierKey: sub.plan,
          gateway,
          gatewayTxId: sub.paypalTransactionId,
          currency,
          baseAmount: paidAmount,
          discountAmount: 0,
          couponCode: sub.couponCode || '',
          taxAmount: 0,
          serviceFeeAmount: 0,
          processingFeeAmount: 0,
          totalAmount: paidAmount,
          refundedAmount: 0,
          status: 'completed',
          verificationMethod: 'admin_verified',
          verifiedBy: adminEmail,
          receiptNumber,
          notes: sub.notes || '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        await setDoc(subscriptionRef, {
          id: subscriptionRef.id,
          uid: sub.uid,
          userEmail: sub.userEmail,
          userName: sub.userName || sub.userEmail.split('@')[0],
          planId: matchedPlan?.id || sub.planId || `plan_${sub.plan}`,
          planName: sub.planName || matchedPlan?.name || sub.plan.toUpperCase(),
          tierKey: sub.plan,
          billingCycle: cycle,
          currency,
          lockedPrice: paidAmount,
          status: 'active',
          autoRenew: matchedPlan?.autoRenewDefault ?? true,
          priceChangeConsentStatus: 'grandfathered',
          gateway,
          currentPeriodStart: Timestamp.fromDate(now),
          currentPeriodEnd: Timestamp.fromDate(periodEnd),
          lastPaymentId: payRef.id,
          updatedBy: adminEmail,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        await updateDoc(doc(db, 'accounts', sub.uid), {
          paymentStatus: 'paid',
          membershipTier: sub.plan,
          activePlanId: matchedPlan?.id || sub.planId || '',
          activeSubscriptionId: subscriptionRef.id,
          updatedAt: serverTimestamp(),
        });

        if (profilesById[sub.uid]) {
          await updateDoc(doc(db, 'profiles', sub.uid), {
            membershipTier: sub.plan,
            verified: true,
            updatedAt: serverTimestamp(),
          });
        }

        await sendUserNotification({
          targetUid: sub.uid,
          title: 'Payment Verified & Membership Unlocked',
          body: `Your ${sub.planName || sub.plan.toUpperCase()} payment (${formatMoney(
            paidAmount,
            currency
          )}, Receipt ${receiptNumber}) was verified.`,
          type: 'payment',
        });

        await recordAuditLog({
          actorUid: adminUid,
          actorEmail: adminEmail,
          actorRole: adminRoleName,
          action: 'APPROVE_PAYMENT_SUBMISSION',
          targetType: 'payment',
          targetId: payRef.id,
          summary: `Approved ${sub.userEmail} (${sub.paypalTransactionId}) for ${formatMoney(
            paidAmount,
            currency
          )}`,
        });

        onNotify('success', `Approved payment & activated membership for ${sub.userEmail}.`);
      } else {
        await updateDoc(doc(db, 'accounts', sub.uid), {
          paymentStatus: 'unpaid',
          updatedAt: serverTimestamp(),
        });

        await sendUserNotification({
          targetUid: sub.uid,
          title: 'Payment Verification Declined',
          body: `Transaction ${sub.paypalTransactionId} could not be confirmed. Please double-check your receipt ID or contact Support.`,
          type: 'payment',
        });

        await recordAuditLog({
          actorUid: adminUid,
          actorEmail: adminEmail,
          actorRole: adminRoleName,
          action: 'REJECT_PAYMENT_SUBMISSION',
          targetType: 'payment',
          targetId: sub.id,
          summary: `Rejected payment submission ${sub.paypalTransactionId} from ${sub.userEmail}`,
        });

        onNotify('success', `Rejected submission ${sub.paypalTransactionId}.`);
      }
    } catch (err) {
      onNotify('error', 'Failed to process payment decision.');
      handleFirestoreError(err, OperationType.UPDATE, `payment_submissions/${sub.id}`);
    }
  };

  // Mark pending PaymentRecord as completed or failed
  const handleVerifyLedgerPayment = async (p: PaymentRecord, nextStatus: 'completed' | 'failed') => {
    if (!canManagePayments) return;
    try {
      await updateDoc(doc(db, 'payments', p.id), {
        status: nextStatus,
        verificationMethod: 'admin_verified',
        verifiedBy: adminEmail,
        updatedAt: serverTimestamp(),
      });

      if (nextStatus === 'completed') {
        const matchedPlan = plans.find((pl) => pl.id === p.planId);
        const now = new Date();
        const cycle = matchedPlan?.billingCycle || 'monthly';
        const periodEnd = computeNextPeriodEnd(cycle, now);
        const subRef = doc(collection(db, 'subscriptions'));

        await setDoc(subRef, {
          id: subRef.id,
          uid: p.uid,
          userEmail: p.userEmail,
          userName: p.userName || p.userEmail.split('@')[0],
          planId: p.planId,
          planName: p.planName,
          tierKey: p.tierKey,
          billingCycle: cycle,
          currency: p.currency,
          lockedPrice: p.totalAmount,
          status: 'active',
          autoRenew: matchedPlan?.autoRenewDefault ?? true,
          priceChangeConsentStatus: 'grandfathered',
          gateway: p.gateway,
          currentPeriodStart: Timestamp.fromDate(now),
          currentPeriodEnd: Timestamp.fromDate(periodEnd),
          lastPaymentId: p.id,
          updatedBy: adminEmail,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        await updateDoc(doc(db, 'accounts', p.uid), {
          paymentStatus: 'paid',
          membershipTier: p.tierKey,
          activePlanId: p.planId,
          activeSubscriptionId: subRef.id,
          updatedAt: serverTimestamp(),
        });
        if (profilesById[p.uid]) {
          await updateDoc(doc(db, 'profiles', p.uid), {
            membershipTier: p.tierKey,
            verified: true,
            updatedAt: serverTimestamp(),
          });
        }
      }

      await recordAuditLog({
        actorUid: adminUid,
        actorEmail: adminEmail,
        actorRole: adminRoleName,
        action: `PAYMENT_${nextStatus.toUpperCase()}`,
        targetType: 'payment',
        targetId: p.id,
        summary: `Marked payment ${p.receiptNumber} (${p.userEmail}) as ${nextStatus}`,
      });

      onNotify('success', `Payment ${p.receiptNumber} marked as ${nextStatus}.`);
    } catch (err) {
      onNotify('error', 'Failed to update payment status.');
      handleFirestoreError(err, OperationType.UPDATE, `payments/${p.id}`);
    }
  };

  // Issue Authorized Refund
  const executeRefund = async () => {
    if (!refundTarget || !canIssueRefunds) return;
    const amt = Number(refundAmount);
    const maxRefundable = Math.max(0, refundTarget.totalAmount - (refundTarget.refundedAmount || 0));
    if (Number.isNaN(amt) || amt <= 0 || amt > maxRefundable + 0.01) {
      onNotify('error', `Refund amount must be between 0.01 and ${maxRefundable.toFixed(2)}.`);
      return;
    }

    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) {
        onNotify('error', 'Authentication expired.');
        return;
      }

      const apiRes = await fetch('/api/admin/payments/refund', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          paymentId: refundTarget.id,
          gateway: refundTarget.gateway,
          gatewayTxId: refundTarget.gatewayTxId,
          amount: amt,
          currency: refundTarget.currency,
          reason: refundReason.trim(),
        }),
      });
      const apiJson = (await apiRes.json()) as {
        error?: string;
        gatewayRefundId?: string;
      };
      if (!apiRes.ok) {
        onNotify('error', apiJson.error || 'Refund API rejected request.');
        return;
      }

      const rfRef = doc(collection(db, 'refunds'));
      await setDoc(rfRef, {
        id: rfRef.id,
        paymentId: refundTarget.id,
        subscriptionId: refundTarget.subscriptionId || '',
        uid: refundTarget.uid,
        userEmail: refundTarget.userEmail,
        gateway: refundTarget.gateway,
        gatewayRefundId: apiJson.gatewayRefundId || `RFND-${Date.now()}`,
        currency: refundTarget.currency,
        amount: amt,
        reason: refundReason.trim().slice(0, 400),
        status: 'processed',
        issuedBy: adminEmail,
        createdAt: serverTimestamp(),
      });

      const newRefundedTotal = (refundTarget.refundedAmount || 0) + amt;
      const fullyRefunded = newRefundedTotal + 0.01 >= refundTarget.totalAmount;

      await updateDoc(doc(db, 'payments', refundTarget.id), {
        refundedAmount: newRefundedTotal,
        status: fullyRefunded ? 'refunded' : 'partially_refunded',
        updatedAt: serverTimestamp(),
      });

      if (fullyRefunded && refundTarget.subscriptionId) {
        await updateDoc(doc(db, 'subscriptions', refundTarget.subscriptionId), {
          status: 'cancelled',
          cancelledAt: serverTimestamp(),
          cancelReason: `Full refund issued: ${refundReason.trim()}`,
          updatedBy: adminEmail,
          updatedAt: serverTimestamp(),
        }).catch(() => {});

        await updateDoc(doc(db, 'accounts', refundTarget.uid), {
          paymentStatus: 'unpaid',
          membershipTier: 'free',
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }

      await sendUserNotification({
        targetUid: refundTarget.uid,
        title: 'Refund Processed',
        body: `A refund of ${formatMoney(amt, refundTarget.currency)} for receipt ${
          refundTarget.receiptNumber
        } has been processed (${apiJson.gatewayRefundId}).`,
        type: 'refund',
      });

      await recordAuditLog({
        actorUid: adminUid,
        actorEmail: adminEmail,
        actorRole: adminRoleName,
        action: 'ISSUE_REFUND',
        targetType: 'refund',
        targetId: rfRef.id,
        summary: `Issued ${formatMoney(amt, refundTarget.currency)} refund on ${refundTarget.receiptNumber} (${refundTarget.userEmail})`,
        oldValue: { refundedAmount: refundTarget.refundedAmount, status: refundTarget.status },
        newValue: { refundedAmount: newRefundedTotal, reason: refundReason.trim() },
      });

      onNotify('success', `Refund of ${formatMoney(amt, refundTarget.currency)} recorded.`);
      setRefundTarget(null);
      setConfirmState(null);
    } catch (err) {
      onNotify('error', 'Failed to record refund.');
      handleFirestoreError(err, OperationType.WRITE, 'refunds');
    }
  };

  const pendingSubmissionsCount = submissions.filter((s) => s.status === 'pending').length;
  const failedPaymentsCount = payments.filter((p) => p.status === 'failed').length;
  const pastDueSubsCount = subscriptions.filter((s) => s.status === 'past_due').length;

  const userHistorySubs = historyUid ? subscriptions.filter((s) => s.uid === historyUid) : [];
  const userHistoryPays = historyUid ? payments.filter((p) => p.uid === historyUid) : [];
  const userHistoryRefunds = historyUid ? refunds.filter((r) => r.uid === historyUid) : [];

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-stone-200/70 dark:bg-white/5 rounded-xl">
          {[
            { id: 'subscriptions', label: `Subscriptions (${subscriptions.length})` },
            { id: 'submissions', label: `Verification Queue (${pendingSubmissionsCount})` },
            { id: 'payments', label: `Transactions (${payments.length})` },
            { id: 'refunds', label: `Refunds (${refunds.length})` },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setSubView(item.id as typeof subView);
                setStatusFilter('all');
              }}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                subView === item.id
                  ? 'bg-white dark:bg-[#261B18] text-[#2A1C19] dark:text-white shadow-sm'
                  : 'text-stone-600 dark:text-stone-300 hover:text-[#2A1C19]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canManageSubscriptions && (
            <button
              type="button"
              onClick={() => {
                setGrantUid(nonAdminAccounts[0]?.uid || '');
                setGrantPlanId(plans[0]?.id || '');
                setGrantOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#B43E46] text-white text-xs font-semibold hover:bg-[#963138] cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              Grant / Change Plan
            </button>
          )}
          <button
            type="button"
            onClick={() =>
              downloadCsv(
                `cottage-${subView}-${new Date().toISOString().slice(0, 10)}.csv`,
                subView === 'subscriptions'
                  ? ['ID', 'Email', 'Plan', 'Cycle', 'Locked Price', 'Currency', 'Status', 'Gateway']
                  : subView === 'refunds'
                  ? ['ID', 'PaymentID', 'Email', 'Amount', 'Currency', 'Reason', 'IssuedBy']
                  : ['ID', 'Receipt', 'Email', 'Plan', 'Total', 'Currency', 'Gateway', 'TxID', 'Status'],
                subView === 'subscriptions'
                  ? filteredSubscriptions.map((s) => [
                      s.id,
                      s.userEmail,
                      s.planName,
                      s.billingCycle,
                      s.lockedPrice,
                      s.currency,
                      s.status,
                      s.gateway,
                    ])
                  : subView === 'refunds'
                  ? refunds.map((r) => [r.id, r.paymentId, r.userEmail, r.amount, r.currency, r.reason, r.issuedBy])
                  : filteredPayments.map((p) => [
                      p.id,
                      p.receiptNumber,
                      p.userEmail,
                      p.planName,
                      p.totalAmount,
                      p.currency,
                      p.gateway,
                      p.gatewayTxId,
                      p.status,
                    ])
              )
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#261B18] text-xs font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-50 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      {/* Alert summary for failed payments / past_due */}
      {(failedPaymentsCount > 0 || pastDueSubsCount > 0) && (
        <div className="rounded-xl border border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900 dark:text-amber-200">
          <div className="flex items-center gap-2 font-medium">
            <ShieldAlert className="w-4 h-4 text-[#F4A259] shrink-0" />
            <span>
              Attention: <strong className="tabular-nums">{pastDueSubsCount}</strong> past-due renewals and{' '}
              <strong className="tabular-nums">{failedPaymentsCount}</strong> failed payment attempts recorded.
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setSubView('payments');
              setStatusFilter('failed');
            }}
            className="font-semibold text-[#B43E46] dark:text-[#F4A259] hover:underline cursor-pointer"
          >
            Review Failed Payments →
          </button>
        </div>
      )}

      {/* Search & Status Filter */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by member name, email, UID, receipt, or transaction ID..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#261B18] text-sm text-[#2A1C19] dark:text-white"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#261B18] text-xs font-semibold text-stone-700 dark:text-stone-200"
        >
          <option value="all">All Statuses</option>
          {subView === 'subscriptions' && (
            <>
              <option value="active">Active</option>
              <option value="trialing">Trialing</option>
              <option value="past_due">Past Due</option>
              <option value="suspended">Suspended</option>
              <option value="cancelled">Cancelled</option>
              <option value="expired">Expired</option>
            </>
          )}
          {subView === 'submissions' && (
            <>
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
            </>
          )}
          {subView === 'payments' && (
            <>
              <option value="completed">Completed</option>
              <option value="pending">Pending</option>
              <option value="failed">Failed</option>
              <option value="partially_refunded">Partially Refunded</option>
              <option value="refunded">Refunded</option>
            </>
          )}
        </select>
      </div>

      {/* VIEW 1: Subscriptions Table */}
      {subView === 'subscriptions' && (
        <div className="bg-white dark:bg-[#261B18] border border-stone-200 dark:border-white/10 rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#FBF8F5] dark:bg-white/5 border-b border-stone-200 dark:border-white/10 text-xs text-stone-600 dark:text-stone-300">
                <tr>
                  <th className="px-4 py-3 font-semibold">Subscriber</th>
                  <th className="px-4 py-3 font-semibold">Plan & Locked Rate</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Period End</th>
                  <th className="px-4 py-3 font-semibold">Policy</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 dark:divide-white/5">
                {filteredSubscriptions.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-stone-500">
                      No matching subscriptions found.
                    </td>
                  </tr>
                ) : (
                  filteredSubscriptions.map((s) => {
                    const endObj = toDateObj(s.currentPeriodEnd);
                    return (
                      <tr key={s.id} className="hover:bg-stone-50/70 dark:hover:bg-white/5">
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() => setHistoryUid(s.uid)}
                            className="text-left group cursor-pointer"
                          >
                            <div className="font-semibold text-[#2A1C19] dark:text-white group-hover:text-[#B43E46]">
                              {s.userName || profilesById[s.uid]?.displayName || 'Member'}
                            </div>
                            <div className="text-xs text-stone-500">{s.userEmail}</div>
                          </button>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-[#2A1C19] dark:text-white">
                            {s.planName}
                          </div>
                          <div className="text-xs text-stone-500 tabular-nums">
                            {formatMoney(s.lockedPrice, s.currency)} / {s.billingCycle}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`text-xs font-bold uppercase ${
                              s.status === 'active' || s.status === 'trialing'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : s.status === 'past_due'
                                ? 'text-amber-600'
                                : 'text-[#E86F52]'
                            }`}
                          >
                            {s.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs text-stone-600 dark:text-stone-300 tabular-nums">
                          {endObj ? endObj.toLocaleDateString() : '—'}
                        </td>
                        <td className="px-4 py-3 text-xs text-stone-500">
                          {s.priceChangeConsentStatus} · {s.autoRenew ? 'Auto-renew' : 'Manual'}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {canManageSubscriptions && (
                            <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleExtendSubscription(s, 30)}
                                className="px-2.5 py-1 rounded-lg border border-stone-300 dark:border-white/15 text-[11px] font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-50 cursor-pointer"
                              >
                                +30d
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSendRenewalReminder(s)}
                                title="Send renewal reminder"
                                className="p-1.5 rounded-lg border border-stone-300 dark:border-white/15 text-[#B43E46] dark:text-[#F4A259] hover:bg-stone-50 cursor-pointer"
                              >
                                <BellRing className="w-3.5 h-3.5" />
                              </button>
                              {s.status === 'active' || s.status === 'trialing' ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setConfirmState({
                                        open: true,
                                        title: `Suspend ${s.planName}?`,
                                        description: `Suspending ${s.userEmail}'s subscription immediately pauses paid access without deleting transaction history.`,
                                        confirmLabel: 'Suspend Subscription',
                                        danger: true,
                                        onConfirm: async () => {
                                          await handleUpdateSubscriptionStatus(s, 'suspended');
                                          setConfirmState(null);
                                        },
                                      })
                                    }
                                    className="px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 text-[11px] font-semibold cursor-pointer"
                                  >
                                    Suspend
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setConfirmState({
                                        open: true,
                                        title: `Cancel ${s.planName}?`,
                                        description: `Cancel ${s.userEmail}'s subscription according to policy and notify the user.`,
                                        confirmLabel: 'Cancel Subscription',
                                        danger: true,
                                        onConfirm: async () => {
                                          await handleUpdateSubscriptionStatus(
                                            s,
                                            'cancelled',
                                            'Cancelled via Admin Subscription Control'
                                          );
                                          setConfirmState(null);
                                        },
                                      })
                                    }
                                    className="px-2.5 py-1 rounded-lg bg-rose-50 dark:bg-rose-500/15 text-[#E86F52] text-[11px] font-semibold cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleUpdateSubscriptionStatus(s, 'active')}
                                  className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold cursor-pointer"
                                >
                                  Reactivate
                                </button>
                              )}
                            </div>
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

      {/* VIEW 2: Verification Queue */}
      {subView === 'submissions' && (
        <div className="bg-white dark:bg-[#261B18] border border-stone-200 dark:border-white/10 rounded-2xl divide-y divide-stone-100 dark:divide-white/5">
          {filteredSubmissions.length === 0 ? (
            <div className="p-10 text-center text-sm text-stone-500">
              No payment submissions match the current filter.
            </div>
          ) : (
            filteredSubmissions.map((sub) => (
              <div key={sub.id} className="p-4 flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="font-bold text-sm text-[#2A1C19] dark:text-white">
                    {sub.userName || sub.userEmail} ·{' '}
                    <span className="uppercase text-[#B43E46] dark:text-[#F4A259]">
                      {sub.planName || sub.plan}
                    </span>{' '}
                    (
                    <span className="tabular-nums">
                      {formatMoney(sub.totalAmount ?? sub.amountUsd, sub.currency || 'USD')}
                    </span>
                    )
                  </div>
                  <div className="text-xs text-stone-600 dark:text-stone-300">
                    Gateway: <strong>{(sub.gateway || 'paypal').toUpperCase()}</strong> · TX:{' '}
                    <span className="font-mono">{sub.paypalTransactionId}</span> · {sub.userEmail}
                    {sub.couponCode ? ` · Coupon: ${sub.couponCode}` : ''}
                  </div>
                  {sub.notes && <div className="text-xs text-stone-500">Note: {sub.notes}</div>}
                </div>
                <div className="flex items-center gap-2">
                  {sub.status === 'pending' && canManagePayments ? (
                    <>
                      <button
                        type="button"
                        onClick={() => handleApproveOrRejectSubmission(sub, 'approved')}
                        className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Verify & Activate
                      </button>
                      <button
                        type="button"
                        onClick={() => handleApproveOrRejectSubmission(sub, 'rejected')}
                        className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-[#E86F52] text-white text-xs font-semibold hover:bg-rose-600 cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Reject
                      </button>
                    </>
                  ) : (
                    <span
                      className={`text-xs font-bold uppercase ${
                        sub.status === 'approved'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : sub.status === 'pending'
                          ? 'text-amber-600'
                          : 'text-[#E86F52]'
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
      )}

      {/* VIEW 3: Payments & Receipts Ledger */}
      {subView === 'payments' && (
        <div className="bg-white dark:bg-[#261B18] border border-stone-200 dark:border-white/10 rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#FBF8F5] dark:bg-white/5 border-b border-stone-200 dark:border-white/10 text-xs text-stone-600 dark:text-stone-300">
                <tr>
                  <th className="px-4 py-3 font-semibold">Receipt & Date</th>
                  <th className="px-4 py-3 font-semibold">Member</th>
                  <th className="px-4 py-3 font-semibold">Gateway & TX ID</th>
                  <th className="px-4 py-3 font-semibold text-right">Total Paid</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 dark:divide-white/5">
                {filteredPayments.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-stone-500">
                      No payment ledger entries match.
                    </td>
                  </tr>
                ) : (
                  filteredPayments.map((p) => {
                    const dt = toDateObj(p.createdAt);
                    const refundableRemaining = Math.max(0, p.totalAmount - (p.refundedAmount || 0));
                    return (
                      <tr key={p.id} className="hover:bg-stone-50/70 dark:hover:bg-white/5">
                        <td className="px-4 py-3">
                          <div className="font-mono text-xs font-bold text-[#2A1C19] dark:text-white">
                            {p.receiptNumber}
                          </div>
                          <div className="text-[11px] text-stone-500 tabular-nums">
                            {dt ? dt.toLocaleDateString() : '—'}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() => setHistoryUid(p.uid)}
                            className="text-left hover:text-[#B43E46] cursor-pointer"
                          >
                            <div className="font-medium text-[#2A1C19] dark:text-white">
                              {p.userName || 'Member'} · {p.planName}
                            </div>
                            <div className="text-xs text-stone-500">{p.userEmail}</div>
                          </button>
                        </td>
                        <td className="px-4 py-3">
                          <div className="text-xs font-semibold uppercase text-stone-700 dark:text-stone-200">
                            {p.gateway}
                          </div>
                          <div className="text-[11px] font-mono text-stone-500">{p.gatewayTxId}</div>
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">
                          <div className="font-bold text-[#2A1C19] dark:text-white">
                            {formatMoney(p.totalAmount, p.currency)}
                          </div>
                          {p.refundedAmount > 0 && (
                            <div className="text-[11px] text-[#E86F52]">
                              Refunded: {formatMoney(p.refundedAmount, p.currency)}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`text-xs font-bold uppercase ${
                              p.status === 'completed'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : p.status === 'pending'
                                ? 'text-amber-600'
                                : 'text-[#E86F52]'
                            }`}
                          >
                            {p.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setReceiptPayment(p)}
                              title="View receipt"
                              className="p-1.5 rounded-lg border border-stone-300 dark:border-white/15 text-stone-600 dark:text-stone-300 hover:bg-stone-50 cursor-pointer"
                            >
                              <FileText className="w-3.5 h-3.5" />
                            </button>
                            {p.status === 'pending' && canManagePayments && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleVerifyLedgerPayment(p, 'completed')}
                                  className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-semibold cursor-pointer"
                                >
                                  Verify
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleVerifyLedgerPayment(p, 'failed')}
                                  className="px-2.5 py-1 rounded-lg bg-[#E86F52] text-white text-[11px] font-semibold cursor-pointer"
                                >
                                  Fail
                                </button>
                              </>
                            )}
                            {canIssueRefunds &&
                              (p.status === 'completed' || p.status === 'partially_refunded') &&
                              refundableRemaining > 0 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setRefundTarget(p);
                                    setRefundAmount(refundableRemaining.toFixed(2));
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 dark:bg-rose-500/15 text-[#E86F52] text-[11px] font-semibold cursor-pointer"
                                >
                                  <RotateCcw className="w-3 h-3" />
                                  Refund
                                </button>
                              )}
                          </div>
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

      {/* VIEW 4: Refunds Ledger */}
      {subView === 'refunds' && (
        <div className="bg-white dark:bg-[#261B18] border border-stone-200 dark:border-white/10 rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#FBF8F5] dark:bg-white/5 border-b border-stone-200 dark:border-white/10 text-xs text-stone-600 dark:text-stone-300">
                <tr>
                  <th className="px-4 py-3 font-semibold">Refund Reference</th>
                  <th className="px-4 py-3 font-semibold">Member</th>
                  <th className="px-4 py-3 font-semibold text-right">Amount</th>
                  <th className="px-4 py-3 font-semibold">Reason</th>
                  <th className="px-4 py-3 font-semibold">Issued By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 dark:divide-white/5">
                {refunds.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-10 text-center text-stone-500">
                      No refunds issued.
                    </td>
                  </tr>
                ) : (
                  refunds.map((rf) => (
                    <tr key={rf.id} className="hover:bg-stone-50/70 dark:hover:bg-white/5">
                      <td className="px-4 py-3 font-mono text-xs text-[#2A1C19] dark:text-white">
                        {rf.gatewayRefundId || rf.id}
                      </td>
                      <td className="px-4 py-3 text-xs text-stone-600 dark:text-stone-300">
                        {rf.userEmail}
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-[#E86F52] tabular-nums">
                        {formatMoney(rf.amount, rf.currency)}
                      </td>
                      <td className="px-4 py-3 text-xs text-stone-600 dark:text-stone-300">
                        {rf.reason}
                      </td>
                      <td className="px-4 py-3 text-xs text-stone-500">{rf.issuedBy}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Grant / Change Plan Modal */}
      {grantOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleGrantOrChangePlan}
            className="bg-white dark:bg-[#261B18] border border-stone-200 dark:border-white/10 rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#2A1C19] dark:text-white flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-[#B43E46]" />
                Assign / Upgrade / Downgrade Subscription
              </h3>
              <button
                type="button"
                onClick={() => setGrantOpen(false)}
                className="p-1.5 rounded-lg text-stone-400 hover:text-stone-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 dark:text-stone-200 mb-1">
                Member Account
              </label>
              <select
                value={grantUid}
                onChange={(e) => setGrantUid(e.target.value)}
                required
                className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-sm"
              >
                {nonAdminAccounts.map((acc) => (
                  <option key={acc.uid} value={acc.uid}>
                    {profilesById[acc.uid]?.displayName || acc.email} ({acc.email}) · Current:{' '}
                    {acc.membershipTier.toUpperCase()}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 dark:text-stone-200 mb-1">
                Target Pricing Plan
              </label>
              <select
                value={grantPlanId}
                onChange={(e) => setGrantPlanId(e.target.value)}
                required
                className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-sm"
              >
                {plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.tierKey}) — {formatMoney(p.price, p.currency)} / {p.billingCycle}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 dark:text-stone-200 mb-1">
                Custom Duration Override (optional days)
              </label>
              <input
                type="number"
                min={1}
                max={3650}
                value={grantDaysOverride}
                onChange={(e) => setGrantDaysOverride(e.target.value)}
                placeholder="Leave blank to use plan billing cycle"
                className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-sm tabular-nums"
              />
            </div>

            <label className="flex items-center gap-2 text-xs font-medium text-stone-700 dark:text-stone-200 cursor-pointer">
              <input
                type="checkbox"
                checked={grantRecordPayment}
                onChange={(e) => setGrantRecordPayment(e.target.checked)}
                className="accent-[#B43E46]"
              />
              Also record a completed manual receipt in the Payments ledger
            </label>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setGrantOpen(false)}
                className="px-4 py-2 rounded-xl border border-stone-300 dark:border-white/15 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={granting}
                className="px-5 py-2 rounded-xl bg-[#B43E46] text-white text-xs font-semibold hover:bg-[#963138] disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
              >
                {granting ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                Activate Subscription
              </button>
            </div>
          </form>
        </div>
      )}

      {/* User Billing History Modal */}
      {historyUid && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-[#261B18] border border-stone-200 dark:border-white/10 rounded-2xl max-w-2xl w-full p-6 shadow-2xl space-y-5 my-8">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-[#2A1C19] dark:text-white">
                  Member Subscription & Billing History
                </h3>
                <p className="text-xs text-stone-500">
                  {profilesById[historyUid]?.displayName || historyUid} · UID: {historyUid}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryUid(null)}
                className="p-1.5 rounded-lg text-stone-400 hover:text-stone-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wide text-stone-500">
                Subscriptions ({userHistorySubs.length})
              </h4>
              {userHistorySubs.length === 0 ? (
                <p className="text-xs text-stone-500">No subscription records yet.</p>
              ) : (
                userHistorySubs.map((s) => (
                  <div
                    key={s.id}
                    className="p-3 rounded-xl border border-stone-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <strong>{s.planName}</strong> ({s.status}) ·{' '}
                      {formatMoney(s.lockedPrice, s.currency)}/{s.billingCycle}
                    </div>
                    <div className="text-stone-500 tabular-nums">
                      Ends: {toDateObj(s.currentPeriodEnd)?.toLocaleDateString() || '—'}
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wide text-stone-500">
                Payments ({userHistoryPays.length})
              </h4>
              {userHistoryPays.length === 0 ? (
                <p className="text-xs text-stone-500">No payments recorded.</p>
              ) : (
                userHistoryPays.map((p) => (
                  <div
                    key={p.id}
                    className="p-3 rounded-xl border border-stone-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <span className="font-mono font-bold">{p.receiptNumber}</span> · {p.gateway}{' '}
                      ({p.gatewayTxId})
                    </div>
                    <div className="font-semibold tabular-nums">
                      {formatMoney(p.totalAmount, p.currency)} · {p.status}
                    </div>
                  </div>
                ))
              )}
            </div>

            {userHistoryRefunds.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wide text-[#E86F52]">
                  Refunds ({userHistoryRefunds.length})
                </h4>
                {userHistoryRefunds.map((r) => (
                  <div
                    key={r.id}
                    className="p-3 rounded-xl border border-rose-200 dark:border-rose-500/20 text-xs flex justify-between"
                  >
                    <span>{r.reason}</span>
                    <span className="font-bold text-[#E86F52] tabular-nums">
                      -{formatMoney(r.amount, r.currency)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Printable Receipt Modal */}
      {receiptPayment && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#261B18] border border-stone-200 dark:border-white/10 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#2A1C19] dark:text-white">
                Payment Receipt #{receiptPayment.receiptNumber}
              </h3>
              <button
                type="button"
                onClick={() => setReceiptPayment(null)}
                className="p-1.5 rounded-lg text-stone-400 hover:text-stone-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2 text-xs border-y border-stone-200 dark:border-white/10 py-4 tabular-nums">
              <div className="flex justify-between">
                <span className="text-stone-500">Customer</span>
                <span className="font-semibold text-[#2A1C19] dark:text-white">
                  {receiptPayment.userEmail}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-stone-500">Plan</span>
                <span className="font-semibold">{receiptPayment.planName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-stone-500">Gateway / TX ID</span>
                <span className="font-mono">
                  {receiptPayment.gateway} · {receiptPayment.gatewayTxId}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-stone-500">Base Price</span>
                <span>{formatMoney(receiptPayment.baseAmount, receiptPayment.currency)}</span>
              </div>
              {receiptPayment.discountAmount > 0 && (
                <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
                  <span>Discount {receiptPayment.couponCode ? `(${receiptPayment.couponCode})` : ''}</span>
                  <span>-{formatMoney(receiptPayment.discountAmount, receiptPayment.currency)}</span>
                </div>
              )}
              {receiptPayment.taxAmount > 0 && (
                <div className="flex justify-between">
                  <span className="text-stone-500">Tax</span>
                  <span>{formatMoney(receiptPayment.taxAmount, receiptPayment.currency)}</span>
                </div>
              )}
              {(receiptPayment.serviceFeeAmount > 0 || receiptPayment.processingFeeAmount > 0) && (
                <div className="flex justify-between">
                  <span className="text-stone-500">Service & Processing Fees</span>
                  <span>
                    {formatMoney(
                      receiptPayment.serviceFeeAmount + receiptPayment.processingFeeAmount,
                      receiptPayment.currency
                    )}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-sm font-bold pt-2 border-t border-stone-200 dark:border-white/10">
                <span>Total Charged</span>
                <span>{formatMoney(receiptPayment.totalAmount, receiptPayment.currency)}</span>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 no-print">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#B43E46] text-white text-xs font-semibold cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                Print Receipt
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Refund Input Modal */}
      {refundTarget && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#261B18] border border-stone-200 dark:border-white/10 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#2A1C19] dark:text-white">
                Issue Authorized Refund
              </h3>
              <button
                type="button"
                onClick={() => setRefundTarget(null)}
                className="p-1.5 rounded-lg text-stone-400 hover:text-stone-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-stone-600 dark:text-stone-300">
              Receipt <strong className="font-mono">{refundTarget.receiptNumber}</strong> for{' '}
              <strong>{refundTarget.userEmail}</strong> (Max refundable:{' '}
              <span className="tabular-nums font-bold">
                {formatMoney(
                  refundTarget.totalAmount - (refundTarget.refundedAmount || 0),
                  refundTarget.currency
                )}
              </span>
              ).
            </p>
            <div>
              <label className="block text-xs font-semibold text-stone-700 dark:text-stone-200 mb-1">
                Refund Amount ({refundTarget.currency})
              </label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                value={refundAmount}
                onChange={(e) => setRefundAmount(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 dark:text-stone-200 mb-1">
                Reason for Refund
              </label>
              <textarea
                rows={2}
                value={refundReason}
                onChange={(e) => setRefundReason(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setRefundTarget(null)}
                className="px-4 py-2 rounded-xl border border-stone-300 dark:border-white/15 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() =>
                  setConfirmState({
                    open: true,
                    title: 'Confirm Financial Refund',
                    description: `You are issuing a ${formatMoney(
                      Number(refundAmount || 0),
                      refundTarget.currency
                    )} refund via ${refundTarget.gateway}. This writes an immutable refund entry and logs your admin ID.`,
                    confirmLabel: 'Process Refund',
                    danger: true,
                    requirePhrase: 'ISSUE REFUND',
                    onConfirm: executeRefund,
                  })
                }
                className="px-4 py-2 rounded-xl bg-[#E86F52] text-white text-xs font-semibold hover:bg-rose-600 cursor-pointer"
              >
                Continue to Verification
              </button>
            </div>
          </div>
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
