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
  AppPage,
  AppSettings,
  CallSession,
  MatchRecord,
  PrivateAccount,
  PublicProfile,
  SwipeAction,
  UILanguage,
} from './types';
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

const DEFAULT_SETTINGS: AppSettings = {
  maintenanceMode: false,
  registrationOpen: true,
  requirePaymentAfterVerify: true,
  freeMessageLimit: 3,
  translatorEnabled: true,
  defaultLanguage: 'en',
  paypalLink: 'https://www.paypal.com/ncp/payment/E5UA4KSL9FVFU',
  paypalHostedButtonId: 'E5UA4KSL9FVFU',
  inviteMessage:
    'Join me on COTTAGE — an international dating & social network with live chat translation and video calls!',
};

function MainApp() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [account, setAccount] = useState<PrivateAccount | null>(null);
  const [myProfile, setMyProfile] = useState<PublicProfile | null>(null);
  const [needsOnboarding, setNeedsOnboarding] = useState(false);

  const [page, setPage] = useState<AppPage>(() => {
    const p = new URLSearchParams(window.location.search).get('page') as AppPage | null;
    return p || 'home';
  });
  const [uiLang, setUiLang] = useState<UILanguage>('en');
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);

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

  // Sync RTL direction when Arabic is active
  useEffect(() => {
    const langMeta = UI_LANGUAGES.find((l) => l.code === uiLang);
    document.documentElement.dir = langMeta?.dir || 'ltr';
    document.documentElement.lang = uiLang;
  }, [uiLang]);

  // Load general platform settings on boot
  useEffect(() => {
    const loadSettings = async () => {
      try {
        const snap = await getDoc(doc(db, 'app_settings', 'general'));
        if (snap.exists()) {
          const data = snap.data() as AppSettings;
          setSettings({ ...DEFAULT_SETTINGS, ...data });
          if (data.defaultLanguage) setUiLang(data.defaultLanguage);
        }
      } catch {
        // Use defaults if uncreated
      }
    };
    void loadSettings();
  }, []);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (!user) {
        setAccount(null);
        setMyProfile(null);
        setNeedsOnboarding(false);
        setProfiles([]);
        setMatches([]);
        setActiveCall(null);
        shownVerifyPopupRef.current = false;
        return;
      }

      try {
        const accSnap = await getDoc(doc(db, 'accounts', user.uid));
        if (!accSnap.exists()) {
          // If authorized admin signs in for first time, provision admin account automatically
          if (isAuthorizedAdminEmail(user.email) && user.emailVerified) {
            await setDoc(doc(db, 'accounts', user.uid), {
              uid: user.uid,
              email: user.email || '',
              role: 'admin',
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
          if (accData.role === 'admin' && isAuthorizedAdminEmail(user.email)) {
            setPage('admin');
          }
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, `accounts/${user.uid}`);
      }
    });

    return () => unsub();
  }, []);

  // Real-time Firestore subscriptions once authenticated & onboarded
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

          // Trigger payment popup once after registration & verification if unpaid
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

    const unsubMyProf = onSnapshot(
      doc(db, 'profiles', uid),
      (snap) => {
        if (snap.exists()) {
          setMyProfile(snap.data() as PublicProfile);
        }
      },
      () => {
        // Admin intentionally has no public discovery profile
      }
    );

    // Public discovery profiles (strictly where isHidden == false so admin is NEVER visible on user side)
    const unsubProfiles = onSnapshot(
      query(collection(db, 'profiles'), where('isHidden', '==', false)),
      (snap) => {
        setProfiles(snap.docs.map((d) => d.data() as PublicProfile));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'profiles')
    );

    // Matches
    const unsubMatches = onSnapshot(
      query(collection(db, 'matches'), where('participants', 'array-contains', uid)),
      (snap) => {
        setMatches(snap.docs.map((d) => ({ id: d.id, ...d.data() } as MatchRecord)));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'matches')
    );

    // Swipes sent & received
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

    // Favorites
    const unsubFavs = onSnapshot(
      query(collection(db, 'favorites'), where('ownerId', '==', uid)),
      (snap) => {
        setFavoriteUids(new Set(snap.docs.map((d) => (d.data() as { targetUid: string }).targetUid)));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'favorites')
    );

    // Blocks
    const unsubBlocks = onSnapshot(
      query(collection(db, 'blocks'), where('blockerId', '==', uid)),
      (snap) => {
        setBlockedUids(new Set(snap.docs.map((d) => (d.data() as { blockedUid: string }).blockedUid)));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'blocks')
    );

    // Admin Announcements & Direct Messages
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
        // Fallback if composite index for or+orderBy is warming up
        const qSimple = query(
          collection(db, 'admin_messages'),
          where('targetUid', '==', 'ALL')
        );
        onSnapshot(qSimple, (s) => {
          setAdminMessages(s.docs.map((d) => d.data() as AdminMessage));
        });
      }
    );

    // App Settings real-time listener
    const unsubSettings = onSnapshot(doc(db, 'app_settings', 'general'), (snap) => {
      if (snap.exists()) {
        setSettings((prev) => ({ ...prev, ...(snap.data() as AppSettings) }));
      }
    });

    // Incoming & active WebRTC Calls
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
      unsubMyProf();
      unsubProfiles();
      unsubMatches();
      unsubSwipesSent();
      unsubSwipesReceived();
      unsubFavs();
      unsubBlocks();
      unsubAdminMsgs();
      unsubSettings();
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
    account?.role === 'admin' &&
    isAuthorizedAdminEmail(firebaseUser?.email);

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
          lastMessage: 'Connected on COTTAGE',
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
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6 text-center space-y-4">
        <img
          src="/assets/aistudio/Cottage_Dating_logo-removebg-preview_d931e52e.png"
          alt="COTTAGE"
          className="h-16 object-contain"
        />
        <h1 className="text-2xl font-bold text-slate-900">COTTAGE Scheduled Maintenance</h1>
        <p className="text-sm text-slate-600 max-w-md">
          We are performing brief platform updates. Please check back shortly.
        </p>
        <button
          type="button"
          onClick={() => setShowAuthModal(true)}
          className="text-xs font-semibold text-indigo-800 hover:underline cursor-pointer"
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

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      {/* Strict 3-Zone Top Navigation Bar: Brand — Nav Links (with Home, no How It Works) — Primary Action */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Brand Wordmark */}
          <button
            type="button"
            onClick={() => handleNavigate('home')}
            className="flex items-center gap-2.5 text-xl font-extrabold tracking-tight text-indigo-950 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <img
              src="/assets/aistudio/Cottage_Dating_App_icon-removebg-preview_b4e69f69.png"
              alt="COTTAGE"
              className="w-8 h-8 rounded-lg object-contain"
            />
            <span>COTTAGE</span>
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
                    ? 'text-indigo-950 font-semibold border-b-2 border-rose-600'
                    : 'hover:text-slate-950'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: Primary Action & Utility Controls */}
          <div className="flex items-center gap-2 shrink-0">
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
                {isAdminUser ? (
                  <button
                    type="button"
                    onClick={() => handleNavigate('admin')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-900 text-white text-xs font-semibold hover:bg-indigo-800 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Shield className="w-3.5 h-3.5" />
                    {t(uiLang, 'admin')}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleNavigate('profile')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 text-slate-900 text-xs font-semibold hover:bg-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <UserIcon className="w-3.5 h-3.5" />
                    {t(uiLang, 'profile')}
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleSignOut}
                  aria-label="Sign out"
                  className="p-2 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setShowAuthModal(true)}
                className="px-4 py-2 rounded-xl bg-indigo-900 text-white text-xs font-semibold hover:bg-indigo-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {t(uiLang, 'signIn')}
              </button>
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
                  page === id ? 'bg-indigo-900 text-white' : 'text-slate-600'
                }`}
              >
                {t(uiLang, id)}
              </button>
            )
          )}
        </div>
      </header>

      {/* Non-Dismissible Persistent Payment Bar (never removed until paymentStatus === 'paid') */}
      <PersistentPaymentBar
        account={account}
        settings={settings}
        onOpenPayModal={() => setPayModalState({ open: true, reason: 'verified' })}
      />

      {/* Suspended Account Notice */}
      {account?.suspended && (
        <div className="bg-rose-600 text-white text-center py-2.5 px-4 text-xs font-semibold">
          Your account is currently suspended by COTTAGE Administration. Please contact support.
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
            onRequireSignIn={() => setShowAuthModal(true)}
          />
        )}

        {page === 'profile' && account && (
          <ProfileAndSettingsPage
            account={account}
            profile={myProfile}
            blockedUids={blockedUids}
            profilesById={profilesById}
            uiLang={uiLang}
            onChangeUiLang={setUiLang}
            onOpenInvite={() => setShowInviteModal(true)}
            onOpenMembership={() => setPage('membership')}
          />
        )}

        {page === 'admin' && isAdminUser && firebaseUser && (
          <AdminDashboard
            adminUid={firebaseUser.uid}
            adminEmail={firebaseUser.email || ''}
            settings={settings}
            onExitAdmin={() => setPage('home')}
          />
        )}

        {(page === 'about' ||
          page === 'safety' ||
          page === 'blog' ||
          page === 'privacy' ||
          page === 'terms') && (
          <BlogAndPublicPages page={page} onNavigate={handleNavigate} />
        )}
      </main>

      {/* Beautiful Gradient Footer */}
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
