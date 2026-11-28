import React, { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  or,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  Bell,
  LogOut,
  Search,
  Share2,
  Shield,
  User as UserIcon,
} from 'lucide-react';
import {
  auth,
  db,
  handleFirestoreError,
  isAuthorizedAdminEmail,
  OperationType,
} from './firebase';
import {
  AdminMessage,
  AdminUser,
  AppPage,
  AppSettings,
  CallSession,
  MatchRecord,
  PaymentGatewayConfig,
  PaymentRecord,
  PricingPlan,
  PrivateAccount,
  PublicProfile,
  SubscriptionRecord,
  SupportTicket,
  SwipeAction,
  UILanguage,
  UserNotification,
} from './types';
import { DEFAULT_PLATFORM_SETTINGS } from './utils/adminDefaults';
import { t, UI_LANGUAGES } from './utils/i18n';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthModal } from './components/AuthModal';
import { LandingPage } from './components/LandingPage';
import { Footer } from './components/Footer';
import { DiscoverPage } from './components/DiscoverPage';
import { MatchesAndNetworkPage } from './components/MatchesAndNetworkPage';
import { GlobalSearchModal } from './components/GlobalSearchModal';
import { MessagesPage } from './components/MessagesPage';
import { CallCenter } from './components/CallCenter';
import { CommunityPage } from './components/CommunityPage';
import { ProfileAndSettingsPage } from './components/ProfileAndSettingsPage';
import { MembershipPage } from './components/MembershipPage';
import { BlogAndPublicPages } from './components/BlogAndPublicPages';
import { AdminDashboard } from './components/AdminDashboard';
import { PaymentGateModal, PersistentPaymentBar } from './components/PaymentGateModal';
import { ShareInviteModal } from './components/ShareInviteModal';

function MainApp() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [account, setAccount] = useState<PrivateAccount | null>(null);
  const [adminUserRecord, setAdminUserRecord] = useState<AdminUser | null>(null);
  const [myProfile, setMyProfile] = useState<PublicProfile | null>(null);
  const [needsOnboarding, setNeedsOnboarding] = useState(false);

  const [page, setPage] = useState<AppPage>(() => {
    const p = new URLSearchParams(window.location.search).get('page') as AppPage | null;
    return p || 'home';
  });
  const [uiLang, setUiLang] = useState<UILanguage>('en');
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_PLATFORM_SETTINGS);

  const [pricingPlans, setPricingPlans] = useState<PricingPlan[]>([]);
  const [paymentGateways, setPaymentGateways] = useState<PaymentGatewayConfig[]>([]);
  const [mySubscriptions, setMySubscriptions] = useState<SubscriptionRecord[]>([]);
  const [myPayments, setMyPayments] = useState<PaymentRecord[]>([]);
  const [mySupportTickets, setMySupportTickets] = useState<SupportTicket[]>([]);
  const [myNotifications, setMyNotifications] = useState<UserNotification[]>([]);
  const [showNotifPanel, setShowNotifPanel] = useState(false);

  const [profiles, setProfiles] = useState<PublicProfile[]>([]);
  const [matches, setMatches] = useState<MatchRecord[]>([]);
  const [swipedUids, setSwipedUids] = useState<Set<string>>(new Set());
  const [sentLikeUids, setSentLikeUids] = useState<Set<string>>(new Set());
  const [likedByUids, setLikedByUids] = useState<Set<string>>(new Set());
  const [favoriteUids, setFavoriteUids] = useState<Set<string>>(new Set());
  const [blockedUids, setBlockedUids] = useState<Set<string>>(new Set());
  const [adminMessages, setAdminMessages] = useState<AdminMessage[]>([]);
  const [activeMatchId, setActiveMatchId] = useState<string | null>(null);
  const [activeCall, setActiveCall] = useState<CallSession | null>(null);

  const [showAuthModal, setShowAuthModal] = useState(false);
  const [showSearchModal, setShowSearchModal] = useState(false);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [payModalState, setPayModalState] = useState<{
    open: boolean;
    reason: 'verified' | 'chat_limit' | 'upgrade';
  }>({ open: false, reason: 'verified' });

  const shownVerifyPopupRef = useRef(false);

  // Sync RTL direction & dynamic SEO / branding metadata
  useEffect(() => {
    const langMeta = UI_LANGUAGES.find((l) => l.code === uiLang);
    document.documentElement.dir = langMeta?.dir || 'ltr';
    document.documentElement.lang = uiLang;
  }, [uiLang]);

  useEffect(() => {
    const title = settings.seoTitle || `${settings.siteName || 'COTTAGE'} — ${settings.tagline || ''}`;
    if (title) document.title = title;

    const desc = settings.seoDescription || settings.description;
    if (desc) {
      const metaDesc = document.querySelector<HTMLMetaElement>('meta[name="description"]');
      if (metaDesc) metaDesc.content = desc;
    }

    if (settings.faviconUrl) {
      let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
      if (!link) {
        link = document.createElement('link');
        link.rel = 'icon';
        document.head.appendChild(link);
      }
      link.href = settings.faviconUrl;
    }
  }, [
    settings.seoTitle,
    settings.seoDescription,
    settings.siteName,
    settings.tagline,
    settings.description,
    settings.faviconUrl,
  ]);

  // Public real-time listeners for platformSettings & active pricingPlans
  useEffect(() => {
    const unsubPlatform = onSnapshot(
      doc(db, 'platformSettings', 'general'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as AppSettings;
          setSettings((prev) => ({ ...DEFAULT_PLATFORM_SETTINGS, ...prev, ...data }));
        }
      },
      () => {}
    );

    const unsubLegacy = onSnapshot(
      doc(db, 'app_settings', 'general'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as Partial<AppSettings>;
          setSettings((prev) => ({ ...prev, ...data }));
        }
      },
      () => {}
    );

    const unsubPlans = onSnapshot(
      query(collection(db, 'pricingPlans'), where('isActive', '==', true)),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as PricingPlan)
          .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
        setPricingPlans(list);
      },
      () => {}
    );

    return () => {
      unsubPlatform();
      unsubLegacy();
      unsubPlans();
    };
  }, []);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (!user) {
        setAccount(null);
        setAdminUserRecord(null);
        setMyProfile(null);
        setNeedsOnboarding(false);
        setProfiles([]);
        setMatches([]);
        setMySubscriptions([]);
        setMyPayments([]);
        setMySupportTickets([]);
        setMyNotifications([]);
        setActiveCall(null);
        shownVerifyPopupRef.current = false;
        return;
      }

      try {
        const adminSnap = await getDoc(doc(db, 'adminUsers', user.uid)).catch(() => null);
        const adminRecord =
          adminSnap && adminSnap.exists() ? (adminSnap.data() as AdminUser) : null;
        setAdminUserRecord(adminRecord);

        const isStaff =
          (isAuthorizedAdminEmail(user.email) || Boolean(adminRecord?.isActive)) &&
          user.emailVerified;

        const accSnap = await getDoc(doc(db, 'accounts', user.uid));
        if (!accSnap.exists()) {
          if (isStaff) {
            await setDoc(doc(db, 'accounts', user.uid), {
              uid: user.uid,
              email: user.email || '',
              role: 'admin',
              adminRoleId: adminRecord?.roleId || 'super_admin',
              paymentStatus: 'paid',
              membershipTier: 'vip',
              freeMessagesUsed: 0,
              coins: 1000,
              profileCompleted: true,
              emailVerified: true,
              suspended: false,
              preferredLanguage: 'en',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            setNeedsOnboarding(false);
            setShowAuthModal(false);
            setPage('admin');
          } else {
            setNeedsOnboarding(true);
            setShowAuthModal(true);
          }
        } else {
          setNeedsOnboarding(false);
          setShowAuthModal(false);
          const accData = accSnap.data() as PrivateAccount;
          if ((accData.role === 'admin' && isAuthorizedAdminEmail(user.email)) || adminRecord?.isActive) {
            setPage('admin');
          }
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, `accounts/${user.uid}`);
      }
    });

    return () => unsub();
  }, []);

  // Real-time Firestore subscriptions once authenticated
  useEffect(() => {
    if (!authReady || !firebaseUser) return;
    const uid = firebaseUser.uid;

    const unsubAcc = onSnapshot(
      doc(db, 'accounts', uid),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as PrivateAccount;
          setAccount(data);
          if (data.preferredLanguage) setUiLang(data.preferredLanguage);

          if (
            data.role !== 'admin' &&
            data.profileCompleted &&
            data.emailVerified !== false &&
            data.paymentStatus !== 'paid' &&
            settings.requirePaymentAfterVerify &&
            !shownVerifyPopupRef.current
          ) {
            shownVerifyPopupRef.current = true;
            setPayModalState({ open: true, reason: 'verified' });
          }
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `accounts/${uid}`)
    );

    const unsubAdminUser = onSnapshot(
      doc(db, 'adminUsers', uid),
      (snap) => {
        setAdminUserRecord(snap.exists() ? (snap.data() as AdminUser) : null);
      },
      () => {}
    );

    const unsubMyProf = onSnapshot(
      doc(db, 'profiles', uid),
      (snap) => {
        if (snap.exists()) {
          setMyProfile(snap.data() as PublicProfile);
        }
      },
      () => {}
    );

    const unsubProfiles = onSnapshot(
      query(collection(db, 'profiles'), where('isHidden', '==', false)),
      (snap) => {
        setProfiles(snap.docs.map((d) => d.data() as PublicProfile));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'profiles')
    );

    const unsubGateways = onSnapshot(
      query(collection(db, 'paymentGateways'), where('enabled', '==', true)),
      (snap) => {
        setPaymentGateways(snap.docs.map((d) => d.data() as PaymentGatewayConfig));
      },
      () => {}
    );

    const unsubSubs = onSnapshot(
      query(collection(db, 'subscriptions'), where('uid', '==', uid)),
      (snap) => {
        setMySubscriptions(snap.docs.map((d) => d.data() as SubscriptionRecord));
      },
      () => {}
    );

    const unsubPays = onSnapshot(
      query(collection(db, 'payments'), where('uid', '==', uid)),
      (snap) => {
        setMyPayments(snap.docs.map((d) => d.data() as PaymentRecord));
      },
      () => {}
    );

    const unsubTickets = onSnapshot(
      query(collection(db, 'supportTickets'), where('uid', '==', uid)),
      (snap) => {
        setMySupportTickets(snap.docs.map((d) => d.data() as SupportTicket));
      },
      () => {}
    );

    const unsubNotifs = onSnapshot(
      query(collection(db, 'notifications'), where('targetUid', '==', uid)),
      (snap) => {
        setMyNotifications(snap.docs.map((d) => d.data() as UserNotification));
      },
      () => {}
    );

    const unsubMatches = onSnapshot(
      query(collection(db, 'matches'), where('participants', 'array-contains', uid)),
      (snap) => {
        setMatches(snap.docs.map((d) => ({ id: d.id, ...d.data() } as MatchRecord)));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'matches')
    );

    const unsubSwipesSent = onSnapshot(
      query(collection(db, 'swipes'), where('fromUid', '==', uid)),
      (snap) => {
        const all = new Set<string>();
        const likes = new Set<string>();
        snap.docs.forEach((d) => {
          const s = d.data() as SwipeAction;
          all.add(s.toUid);
          if (s.action === 'like' || s.action === 'superlike') likes.add(s.toUid);
        });
        setSwipedUids(all);
        setSentLikeUids(likes);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'swipes')
    );

    const unsubSwipesReceived = onSnapshot(
      query(collection(db, 'swipes'), where('toUid', '==', uid)),
      (snap) => {
        const likes = new Set<string>();
        snap.docs.forEach((d) => {
          const s = d.data() as SwipeAction;
          if (s.action === 'like' || s.action === 'superlike') likes.add(s.fromUid);
        });
        setLikedByUids(likes);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'swipes')
    );

    const unsubFavs = onSnapshot(
      query(collection(db, 'favorites'), where('ownerId', '==', uid)),
      (snap) => {
        setFavoriteUids(new Set(snap.docs.map((d) => (d.data() as { targetUid: string }).targetUid)));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'favorites')
    );

    const unsubBlocks = onSnapshot(
      query(collection(db, 'blocks'), where('blockerId', '==', uid)),
      (snap) => {
        setBlockedUids(new Set(snap.docs.map((d) => (d.data() as { blockedUid: string }).blockedUid)));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'blocks')
    );

    const unsubAdminMsgs = onSnapshot(
      query(
        collection(db, 'admin_messages'),
        or(where('targetUid', '==', 'ALL'), where('targetUid', '==', uid)),
        orderBy('createdAt', 'desc')
      ),
      (snap) => {
        setAdminMessages(snap.docs.map((d) => d.data() as AdminMessage));
      },
      () => {
        const qSimple = query(
          collection(db, 'admin_messages'),
          where('targetUid', '==', 'ALL')
        );
        onSnapshot(qSimple, (s) => {
          setAdminMessages(s.docs.map((d) => d.data() as AdminMessage));
        });
      }
    );

    const unsubCalls = onSnapshot(
      query(
        collection(db, 'calls'),
        or(where('calleeId', '==', uid), where('callerId', '==', uid))
      ),
      (snap) => {
        const calls = snap.docs.map((d) => d.data() as CallSession);
        const live = calls.find((c) => c.status === 'ringing' || c.status === 'active') || null;
        setActiveCall(live);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'calls')
    );

    return () => {
      unsubAcc();
      unsubAdminUser();
      unsubMyProf();
      unsubProfiles();
      unsubGateways();
      unsubSubs();
      unsubPays();
      unsubTickets();
      unsubNotifs();
      unsubMatches();
      unsubSwipesSent();
      unsubSwipesReceived();
      unsubFavs();
      unsubBlocks();
      unsubAdminMsgs();
      unsubCalls();
    };
  }, [authReady, firebaseUser?.uid, settings.requirePaymentAfterVerify]);

  // Online / Offline presence tracking for non-admin users
  useEffect(() => {
    if (!firebaseUser || !myProfile || account?.role === 'admin') return;
    const profRef = doc(db, 'profiles', firebaseUser.uid);

    void updateDoc(profRef, {
      isOnline: true,
      lastSeen: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }).catch(() => {});

    const onUnload = () => {
      void updateDoc(profRef, {
        isOnline: false,
        lastSeen: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    };

    window.addEventListener('beforeunload', onUnload);
    return () => {
      window.removeEventListener('beforeunload', onUnload);
    };
  }, [firebaseUser?.uid, Boolean(myProfile), account?.role]);

  const profilesById = useMemo(() => {
    const map: Record<string, PublicProfile> = {};
    profiles.forEach((p) => {
      map[p.uid] = p;
    });
    return map;
  }, [profiles]);

  const isAdminUser =
    Boolean(firebaseUser) &&
    ((account?.role === 'admin' && isAuthorizedAdminEmail(firebaseUser?.email)) ||
      Boolean(adminUserRecord?.isActive && firebaseUser?.emailVerified));

  const unreadNotifsCount = myNotifications.filter((n) => !n.read).length;

  const handleMarkNotifRead = async (n: UserNotification) => {
    if (!n.read) {
      await updateDoc(doc(db, 'notifications', n.id), { read: true }).catch(() => {});
    }
    if (n.actionPage) {
      setShowNotifPanel(false);
      handleNavigate(n.actionPage);
    }
  };

  const handleOpenChatWith = async (other: PublicProfile) => {
    if (!firebaseUser) {
      setShowAuthModal(true);
      return;
    }
    const sorted = [firebaseUser.uid, other.uid].sort();
    const matchId = `${sorted[0]}_${sorted[1]}`;
    const existing = matches.find((m) => m.id === matchId);
    if (!existing) {
      const matchRef = doc(db, 'matches', matchId);
      const snap = await getDoc(matchRef);
      if (!snap.exists()) {
        await setDoc(matchRef, {
          userA: sorted[0],
          userB: sorted[1],
          participants: sorted,
          lastMessage: `Connected on ${settings.siteName || 'COTTAGE'}`,
          lastMessageAt: serverTimestamp(),
          createdAt: serverTimestamp(),
        });
      }
    }
    setActiveMatchId(matchId);
    setPage('messages');
  };

  const handleStartCall = async (other: PublicProfile, callType: 'audio' | 'video') => {
    if (!firebaseUser) return;
    try {
      const callRef = doc(collection(db, 'calls'));
      await setDoc(callRef, {
        callId: callRef.id,
        callerId: firebaseUser.uid,
        callerName: myProfile?.displayName || firebaseUser.displayName || 'Member',
        callerPhoto: myProfile?.photoUrl || '',
        calleeId: other.uid,
        calleeName: other.displayName,
        calleePhoto: other.photoUrl || '',
        callType,
        status: 'ringing',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'calls');
    }
  };

  const handleSignOut = async () => {
    if (firebaseUser && myProfile) {
      await updateDoc(doc(db, 'profiles', firebaseUser.uid), {
        isOnline: false,
        lastSeen: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }
    if (isAdminUser) {
      await updateDoc(doc(db, 'admin_session', 'active'), {
        isActive: false,
        lastHeartbeat: serverTimestamp(),
      }).catch(() => {});
    }
    await signOut(auth);
    setPage('home');
  };

  const handleNavigate = (target: AppPage) => {
    const protectedPages: AppPage[] = ['discover', 'matches', 'messages', 'community', 'profile'];
    if (protectedPages.includes(target) && !firebaseUser) {
      setShowAuthModal(true);
      return;
    }
    if (target === 'admin' && !isAdminUser) {
      setPage('home');
      return;
    }
    setPage(target);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Maintenance mode gate for non-admins
  if (settings.maintenanceMode && !isAdminUser) {
    return (
      <div className="min-h-screen bg-[#F8F7FC] flex flex-col items-center justify-center p-6 text-center space-y-4">
        <img
          src={
            settings.logoUrl ||
            '/assets/aistudio/Cottage_Dating_logo-removebg-preview_d931e52e.png'
          }
          alt={settings.siteName || 'COTTAGE'}
          className="h-16 object-contain"
        />
        <h1 className="text-2xl font-bold text-[#222033]">
          {settings.siteName || 'COTTAGE'} Scheduled Maintenance
        </h1>
        <p className="text-sm text-slate-600 max-w-md">
          {settings.maintenanceMessage ||
            'We are performing brief platform updates. Please check back shortly.'}
        </p>
        <button
          type="button"
          onClick={() => setShowAuthModal(true)}
          className="text-xs font-semibold text-[#5B3CC4] hover:underline cursor-pointer"
        >
          Administrator Sign In
        </button>
        <AuthModal
          isOpen={showAuthModal}
          pendingUser={firebaseUser}
          needsOnboarding={needsOnboarding}
          settings={settings}
          onClose={() => setShowAuthModal(false)}
          onCompleted={() => setNeedsOnboarding(false)}
        />
      </div>
    );
  }

  // Render full-bleed Admin Control Center when on admin route
  if (page === 'admin' && isAdminUser && firebaseUser) {
    return (
      <AdminDashboard
        adminUid={firebaseUser.uid}
        adminEmail={firebaseUser.email || ''}
        adminUserRecord={adminUserRecord}
        settings={settings}
        onExitAdmin={() => setPage('home')}
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F7FC]">
      {/* Strict 3-Zone Top Navigation Bar */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Brand Wordmark */}
          <button
            type="button"
            onClick={() => handleNavigate('home')}
            className="flex items-center gap-2.5 text-xl font-extrabold tracking-tight text-[#222033] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <img
              src={
                settings.appIconUrl ||
                '/assets/aistudio/Cottage_Dating_App_icon-removebg-preview_b4e69f69.png'
              }
              alt={settings.siteName || 'COTTAGE'}
              className="w-8 h-8 rounded-lg object-contain"
            />
            <span>{settings.siteName || 'COTTAGE'}</span>
          </button>

          {/* Zone 2: Single-line Navigation Links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            {[
              { id: 'home', label: t(uiLang, 'home') },
              { id: 'discover', label: t(uiLang, 'discover') },
              { id: 'matches', label: t(uiLang, 'matches') },
              { id: 'messages', label: t(uiLang, 'messages') },
              { id: 'community', label: t(uiLang, 'community') },
              { id: 'membership', label: t(uiLang, 'membership') },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id as AppPage)}
                className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer pb-0.5 ${
                  page === item.id
                    ? 'text-[#222033] font-semibold border-b-2 border-[#F36B8F]'
                    : 'hover:text-[#222033]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: Primary Action & Utility Controls */}
          <div className="flex items-center gap-2 shrink-0 relative">
            <select
              value={uiLang}
              onChange={(e) => setUiLang(e.target.value as UILanguage)}
              aria-label="Interface language"
              className="hidden sm:block text-xs font-semibold text-slate-700 bg-slate-100 rounded-lg px-2 py-1.5 focus:outline-none"
            >
              {UI_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.code.toUpperCase()}
                </option>
              ))}
            </select>

            {firebaseUser ? (
              <>
                <button
                  type="button"
                  onClick={() => setShowSearchModal(true)}
                  aria-label="Search members"
                  className="p-2 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  <Search className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setShowInviteModal(true)}
                  aria-label="Invite friends"
                  className="p-2 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  <Share2 className="w-4 h-4" />
                </button>
                {myNotifications.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowNotifPanel((s) => !s)}
                    aria-label="Notifications"
                    className="p-2 rounded-lg text-slate-600 hover:bg-slate-100 relative cursor-pointer"
                  >
                    <Bell className="w-4 h-4" />
                    {unreadNotifsCount > 0 && (
                      <span className="absolute -top-0.5 -right-0.5 text-[10px] font-extrabold text-white bg-[#F36B8F] rounded-full w-4 h-4 flex items-center justify-center tabular-nums">
                        {unreadNotifsCount}
                      </span>
                    )}
                  </button>
                )}

                {isAdminUser ? (
                  <button
                    type="button"
                    onClick={() => handleNavigate('admin')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#5B3CC4] text-white text-xs font-semibold hover:bg-[#4b2fb0] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Shield className="w-3.5 h-3.5" />
                    {t(uiLang, 'admin')}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleNavigate('profile')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 text-[#222033] text-xs font-semibold hover:bg-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <UserIcon className="w-3.5 h-3.5" />
                    {t(uiLang, 'profile')}
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleSignOut}
                  aria-label="Sign out"
                  className="p-2 rounded-lg text-slate-500 hover:text-[#F36B8F] hover:bg-rose-50 cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setShowAuthModal(true)}
                className="px-4 py-2 rounded-xl bg-[#5B3CC4] text-white text-xs font-semibold hover:bg-[#4b2fb0] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {t(uiLang, 'signIn')}
              </button>
            )}

            {/* Notifications Popover */}
            {showNotifPanel && myNotifications.length > 0 && (
              <div className="absolute right-0 top-12 w-80 bg-white border border-slate-200 rounded-2xl shadow-xl p-3 space-y-2 z-50">
                <div className="text-xs font-bold text-[#222033] px-1">Notifications</div>
                <div className="max-h-64 overflow-y-auto divide-y divide-slate-100">
                  {myNotifications.slice(0, 8).map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => void handleMarkNotifRead(n)}
                      className={`w-full text-left p-2 rounded-lg hover:bg-slate-50 space-y-0.5 cursor-pointer ${
                        !n.read ? 'bg-[#5B3CC4]/5' : ''
                      }`}
                    >
                      <div className="text-xs font-bold text-[#222033]">{n.title}</div>
                      <div className="text-[11px] text-slate-600">{n.body}</div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Mobile Quick Nav */}
        <div className="md:hidden border-t border-slate-100 px-3 py-2 flex items-center gap-2 overflow-x-auto text-xs font-semibold">
          {(['home', 'discover', 'matches', 'messages', 'community', 'membership'] as AppPage[]).map(
            (id) => (
              <button
                key={id}
                type="button"
                onClick={() => handleNavigate(id)}
                className={`px-3 py-1.5 rounded-lg whitespace-nowrap shrink-0 cursor-pointer ${
                  page === id ? 'bg-[#5B3CC4] text-white' : 'text-slate-600'
                }`}
              >
                {t(uiLang, id)}
              </button>
            )
          )}
        </div>
      </header>

      {/* Non-Dismissible Persistent Payment Bar */}
      <PersistentPaymentBar
        account={account}
        settings={settings}
        onOpenPayModal={() => setPayModalState({ open: true, reason: 'verified' })}
      />

      {/* Suspended Account Notice */}
      {account?.suspended && (
        <div className="bg-[#F36B8F] text-white text-center py-2.5 px-4 text-xs font-semibold">
          Your account is currently suspended by {settings.siteName || 'COTTAGE'} Administration. Please contact support.
        </div>
      )}

      {/* Main Route Viewport */}
      <main className="flex-1">
        {page === 'home' && (
          <LandingPage
            lang={uiLang}
            isSignedIn={Boolean(firebaseUser)}
            onPrimaryAction={() =>
              firebaseUser ? handleNavigate('discover') : setShowAuthModal(true)
            }
            onNavigate={handleNavigate}
            onOpenInvite={() => setShowInviteModal(true)}
          />
        )}

        {page === 'discover' && firebaseUser && (
          <DiscoverPage
            currentUserUid={firebaseUser.uid}
            myProfile={myProfile}
            profiles={profiles}
            swipedUids={swipedUids}
            favoriteUids={favoriteUids}
            blockedUids={blockedUids}
            onOpenChatWith={handleOpenChatWith}
          />
        )}

        {page === 'matches' && firebaseUser && (
          <MatchesAndNetworkPage
            currentUserUid={firebaseUser.uid}
            matches={matches}
            profilesById={profilesById}
            likedByUids={likedByUids}
            sentLikeUids={sentLikeUids}
            favoriteUids={favoriteUids}
            onOpenChat={(m) => {
              setActiveMatchId(m.id);
              setPage('messages');
            }}
            onStartCall={handleStartCall}
            onConnectProfile={handleOpenChatWith}
          />
        )}

        {page === 'messages' && firebaseUser && account && (
          <MessagesPage
            currentUserUid={firebaseUser.uid}
            account={account}
            settings={settings}
            matches={matches}
            profilesById={profilesById}
            adminMessages={adminMessages}
            activeMatchId={activeMatchId}
            onSelectMatch={setActiveMatchId}
            onStartCall={handleStartCall}
            onTriggerPaymentGate={(reason) => setPayModalState({ open: true, reason })}
          />
        )}

        {page === 'community' && firebaseUser && (
          <CommunityPage currentUserUid={firebaseUser.uid} myProfile={myProfile} />
        )}

        {page === 'membership' && (
          <MembershipPage
            account={account}
            displayName={myProfile?.displayName || firebaseUser?.displayName || ''}
            settings={settings}
            plans={pricingPlans}
            gateways={paymentGateways}
            onRequireSignIn={() => setShowAuthModal(true)}
          />
        )}

        {page === 'profile' && account && (
          <ProfileAndSettingsPage
            account={account}
            profile={myProfile}
            blockedUids={blockedUids}
            profilesById={profilesById}
            subscriptions={mySubscriptions}
            payments={myPayments}
            supportTickets={mySupportTickets}
            uiLang={uiLang}
            onChangeUiLang={setUiLang}
            onOpenInvite={() => setShowInviteModal(true)}
            onOpenMembership={() => setPage('membership')}
          />
        )}

        {(page === 'about' ||
          page === 'safety' ||
          page === 'blog' ||
          page === 'privacy' ||
          page === 'terms') && (
          <BlogAndPublicPages page={page} settings={settings} onNavigate={handleNavigate} />
        )}
      </main>

      {/* Footer */}
      <Footer
        onNavigate={handleNavigate}
        onOpenInvite={() => setShowInviteModal(true)}
        uid={firebaseUser?.uid}
      />

      {/* Modals & Call Overlay */}
      <AuthModal
        isOpen={showAuthModal}
        pendingUser={firebaseUser}
        needsOnboarding={needsOnboarding}
        settings={settings}
        onClose={() => setShowAuthModal(false)}
        onCompleted={() => {
          setNeedsOnboarding(false);
          setShowAuthModal(false);
          setPage('discover');
        }}
      />

      <GlobalSearchModal
        isOpen={showSearchModal}
        onClose={() => setShowSearchModal(false)}
        profiles={profiles}
        currentUserUid={firebaseUser?.uid}
        onSelectMember={handleOpenChatWith}
      />

      <ShareInviteModal
        isOpen={showInviteModal}
        onClose={() => setShowInviteModal(false)}
        uid={firebaseUser?.uid}
        customMessage={settings.inviteMessage}
      />

      <PaymentGateModal
        isOpen={payModalState.open}
        reason={payModalState.reason}
        account={account}
        displayName={myProfile?.displayName || firebaseUser?.displayName || ''}
        settings={settings}
        plans={pricingPlans}
        gateways={paymentGateways}
        onClose={() => setPayModalState((s) => ({ ...s, open: false }))}
      />

      {firebaseUser && (
        <CallCenter
          currentUserUid={firebaseUser.uid}
          activeCall={activeCall}
          onEndCallLocal={() => setActiveCall(null)}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MainApp />
    </ErrorBoundary>
  );
}
