import React, { useEffect, useRef, useState } from 'react';
import {
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  ArrowLeft,
  Ban,
  Check,
  CheckCheck,
  Gift,
  ImagePlus,
  Languages,
  Loader2,
  Lock,
  Megaphone,
  Mic,
  Phone,
  Send,
  Square,
  Video,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  AdminMessage,
  AppSettings,
  ChatMessage,
  MatchRecord,
  PrivateAccount,
  PublicProfile,
  TRANSLATION_LANGUAGES,
} from '../types';
import { uploadUserFileToFirebase } from '../utils/firebaseFiles';
import { OnlineBadge } from './OnlineBadge';

interface MessagesPageProps {
  currentUserUid: string;
  account: PrivateAccount;
  settings: AppSettings;
  matches: MatchRecord[];
  profilesById: Record<string, PublicProfile>;
  adminMessages: AdminMessage[];
  activeMatchId: string | null;
  onSelectMatch: (matchId: string) => void;
  onStartCall: (other: PublicProfile, callType: 'audio' | 'video') => void;
  onTriggerPaymentGate: (reason: 'chat_limit' | 'upgrade') => void;
}

const DIGITAL_GIFTS = [
  { name: 'Warm Espresso', emoji: '☕' },
  { name: 'Red Rose', emoji: '🌹' },
  { name: 'Passport Stamp', emoji: '✈️' },
  { name: 'Golden Heart', emoji: '💛' },
];

const isMessageReadByRecipient = (msg: ChatMessage): boolean =>
  Boolean(
    msg.isRead ||
      msg.read ||
      (Array.isArray(msg.readBy) && msg.readBy.includes(msg.recipientId))
  );

const isLastMessageReadByOther = (match: MatchRecord, otherUserUid: string): boolean =>
  Boolean(
    match.lastMessageIsRead ||
      (Array.isArray(match.lastMessageReadBy) && match.lastMessageReadBy.includes(otherUserUid))
  );

export const MessagesPage: React.FC<MessagesPageProps> = ({
  currentUserUid,
  account,
  settings,
  matches,
  profilesById,
  adminMessages,
  activeMatchId,
  onSelectMatch,
  onStartCall,
  onTriggerPaymentGate,
}) => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [showGifts, setShowGifts] = useState(false);
  const [mobileShowChat, setMobileShowChat] = useState<boolean>(Boolean(activeMatchId));

  // Translation state
  const [targetLang, setTargetLang] = useState<string>(account.preferredLanguage || 'en');
  const [autoTranslate, setAutoTranslate] = useState(false);
  const [translations, setTranslations] = useState<Record<string, string>>({});
  const [translatingIds, setTranslatingIds] = useState<Set<string>>(new Set());
  const [translatingDraft, setTranslatingDraft] = useState(false);
  const [translateError, setTranslateError] = useState('');

  // Voice recording state
  const [recording, setRecording] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const markingReadRef = useRef<Set<string>>(new Set());
  const markingMatchReadRef = useRef<string | null>(null);

  const visibleMatches = matches.filter((m) => {
    const otherUid = m.userA === currentUserUid ? m.userB : m.userA;
    const other = profilesById[otherUid];
    return other && !other.isHidden;
  });

  const selectedMatch =
    visibleMatches.find((m) => m.id === activeMatchId) || visibleMatches[0] || null;
  const otherUid = selectedMatch
    ? selectedMatch.userA === currentUserUid
      ? selectedMatch.userB
      : selectedMatch.userA
    : null;
  const otherProfile = otherUid ? profilesById[otherUid] : null;

  const lastMessage = messages.length > 0 ? messages[messages.length - 1] : null;
  const isLastMessageByMe = Boolean(lastMessage && lastMessage.senderId === currentUserUid);
  const isLastMessageSeen = Boolean(lastMessage && isMessageReadByRecipient(lastMessage));

  const limit = settings.freeMessageLimit ?? 3;
  const isLockedByPayment =
    account.role !== 'admin' &&
    account.paymentStatus !== 'paid' &&
    account.freeMessagesUsed >= limit;

  useEffect(() => {
    markingReadRef.current.clear();
    markingMatchReadRef.current = null;
    if (!selectedMatch) {
      setMessages([]);
      return;
    }
    const path = `matches/${selectedMatch.id}/messages`;
    const q = query(collection(db, path), orderBy('createdAt', 'asc'));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() } as ChatMessage));
        setMessages(list);
        setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, path)
    );
    return () => unsub();
  }, [selectedMatch?.id]);

  // Monitor conversation open/focus state and mark incoming unread messages & lastMessage status as read
  useEffect(() => {
    if (!selectedMatch || messages.length === 0) return;

    const markUnreadAsRead = async () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;

      const unread = messages.filter(
        (m) =>
          m.recipientId === currentUserUid &&
          (!m.isRead || !Array.isArray(m.readBy) || !m.readBy.includes(currentUserUid)) &&
          !markingReadRef.current.has(m.id)
      );

      const basePath = `matches/${selectedMatch.id}/messages`;

      if (unread.length > 0) {
        unread.forEach((m) => markingReadRef.current.add(m.id));
        try {
          for (let i = 0; i < unread.length; i += 400) {
            const chunk = unread.slice(i, i + 400);
            const batch = writeBatch(db);
            chunk.forEach((m) => {
              const nextReadBy = Array.from(
                new Set([
                  ...(Array.isArray(m.readBy) ? m.readBy : [m.senderId]),
                  m.senderId,
                  currentUserUid,
                ])
              ).slice(0, 2);
              batch.update(doc(db, basePath, m.id), {
                isRead: true,
                readBy: nextReadBy,
                read: true,
              });
            });
            await batch.commit();
          }
        } catch (err) {
          unread.forEach((m) => markingReadRef.current.delete(m.id));
          handleFirestoreError(err, OperationType.UPDATE, basePath);
          return;
        }
      }

      const latest = messages[messages.length - 1];
      const latestSender = selectedMatch.lastMessageSenderId || latest?.senderId;
      const matchReadKey = `${selectedMatch.id}:${latest?.id || selectedMatch.lastMessage || ''}`;
      const matchNeedsReadUpdate =
        Boolean(latestSender) &&
        latestSender !== currentUserUid &&
        (!selectedMatch.lastMessageIsRead ||
          !Array.isArray(selectedMatch.lastMessageReadBy) ||
          !selectedMatch.lastMessageReadBy.includes(currentUserUid));

      if (matchNeedsReadUpdate && markingMatchReadRef.current !== matchReadKey) {
        markingMatchReadRef.current = matchReadKey;
        try {
          await updateDoc(doc(db, 'matches', selectedMatch.id), {
            lastMessageIsRead: true,
            lastMessageReadBy: [latestSender!, currentUserUid],
          });
        } catch (err) {
          markingMatchReadRef.current = null;
          handleFirestoreError(err, OperationType.UPDATE, `matches/${selectedMatch.id}`);
        }
      }
    };

    void markUnreadAsRead();

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void markUnreadAsRead();
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', handleVisibility);
    };
  }, [
    selectedMatch?.id,
    selectedMatch?.lastMessageSenderId,
    selectedMatch?.lastMessageIsRead,
    selectedMatch?.lastMessageReadBy,
    messages,
    currentUserUid,
  ]);

  // Auto-translate incoming messages when enabled
  useEffect(() => {
    if (!autoTranslate || !settings.translatorEnabled) return;
    const incomingToTranslate = messages.filter(
      (m) =>
        m.senderId !== currentUserUid &&
        m.text &&
        !translations[`${m.id}_${targetLang}`] &&
        !translatingIds.has(m.id)
    );
    incomingToTranslate.slice(-5).forEach((m) => {
      void translateMessage(m.id, m.text || '');
    });
  }, [autoTranslate, messages, targetLang, settings.translatorEnabled]);

  const translateMessage = async (msgId: string, text: string) => {
    if (!text.trim()) return;
    const key = `${msgId}_${targetLang}`;
    if (translations[key]) return;
    setTranslateError('');
    setTranslatingIds((prev) => new Set(prev).add(msgId));
    try {
      const res = await fetch('/api/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, targetLanguage: targetLang }),
      });
      const data = (await res.json()) as { translatedText?: string; error?: string };
      if (!res.ok || !data.translatedText) {
        setTranslateError(data.error || 'Translation unavailable.');
        return;
      }
      setTranslations((prev) => ({ ...prev, [key]: data.translatedText! }));
    } catch {
      setTranslateError('Could not connect to translation service.');
    } finally {
      setTranslatingIds((prev) => {
        const next = new Set(prev);
        next.delete(msgId);
        return next;
      });
    }
  };

  const handleTranslateDraft = async () => {
    if (!draft.trim()) return;
    setTranslatingDraft(true);
    setTranslateError('');
    try {
      const res = await fetch('/api/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: draft, targetLanguage: targetLang }),
      });
      const data = (await res.json()) as { translatedText?: string; error?: string };
      if (!res.ok || !data.translatedText) {
        setTranslateError(data.error || 'Draft translation failed.');
        return;
      }
      setDraft(data.translatedText);
    } catch {
      setTranslateError('Could not connect to translation service.');
    } finally {
      setTranslatingDraft(false);
    }
  };

  const sendMessagePayload = async (payload: {
    mediaType: ChatMessage['mediaType'];
    text?: string;
    mediaUrl?: string;
    giftName?: string;
  }) => {
    if (!selectedMatch || !otherUid) return;
    if (isLockedByPayment) {
      onTriggerPaymentGate('chat_limit');
      return;
    }
    setSending(true);
    try {
      const msgRef = doc(collection(db, `matches/${selectedMatch.id}/messages`));
      await setDoc(msgRef, {
        id: msgRef.id,
        matchId: selectedMatch.id,
        senderId: currentUserUid,
        recipientId: otherUid,
        text: (payload.text || '').slice(0, 2000),
        mediaUrl: payload.mediaUrl || '',
        mediaType: payload.mediaType,
        giftName: payload.giftName || '',
        isRead: false,
        readBy: [currentUserUid],
        read: false,
        createdAt: serverTimestamp(),
      });

      const summary =
        payload.mediaType === 'text'
          ? (payload.text || '').slice(0, 80)
          : payload.mediaType === 'gift'
          ? `Sent gift: ${payload.giftName}`
          : `Sent a ${payload.mediaType}`;

      await updateDoc(doc(db, 'matches', selectedMatch.id), {
        lastMessage: summary,
        lastMessageAt: serverTimestamp(),
        lastMessageSenderId: currentUserUid,
        lastMessageIsRead: false,
        lastMessageReadBy: [currentUserUid],
      });

      if (account.role !== 'admin' && account.paymentStatus !== 'paid') {
        const nextCount = account.freeMessagesUsed + 1;
        await updateDoc(doc(db, 'accounts', currentUserUid), {
          freeMessagesUsed: nextCount,
          updatedAt: serverTimestamp(),
        });
        if (nextCount >= limit) {
          onTriggerPaymentGate('chat_limit');
        }
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `matches/${selectedMatch.id}/messages`);
    } finally {
      setSending(false);
    }
  };

  const handleSendText = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim() || sending) return;
    const text = draft.trim();
    setDraft('');
    await sendMessagePayload({ mediaType: 'text', text });
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (isLockedByPayment) {
      onTriggerPaymentGate('chat_limit');
      return;
    }
    setUploading(true);
    setTranslateError('');
    try {
      const uploaded = await uploadUserFileToFirebase(file, {
        category: 'chat_media',
      });
      const resolvedType: 'image' | 'video' | 'audio' =
        uploaded.mediaType === 'video'
          ? 'video'
          : uploaded.mediaType === 'audio'
          ? 'audio'
          : 'image';
      await sendMessagePayload({ mediaType: resolvedType, mediaUrl: uploaded.downloadUrl });
    } catch (err) {
      setTranslateError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleToggleVoiceNote = async () => {
    if (isLockedByPayment) {
      onTriggerPaymentGate('chat_limit');
      return;
    }
    if (recording) {
      mediaRecorderRef.current?.stop();
      setRecording(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((tr) => tr.stop());
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
        setUploading(true);
        setTranslateError('');
        try {
          const uploaded = await uploadUserFileToFirebase(blob, {
            category: 'voice_note',
            originalName: 'voice-note.webm',
          });
          await sendMessagePayload({ mediaType: 'audio', mediaUrl: uploaded.downloadUrl });
        } catch (err) {
          setTranslateError(err instanceof Error ? err.message : 'Voice note upload failed.');
        } finally {
          setUploading(false);
        }
      };
      recorder.start();
      mediaRecorderRef.current = recorder;
      setRecording(true);
    } catch {
      setTranslateError('Microphone permission is required for voice notes.');
    }
  };

  const handleBlockUser = async () => {
    if (!otherUid) return;
    try {
      await setDoc(doc(db, 'blocks', `${currentUserUid}_${otherUid}`), {
        blockerId: currentUserUid,
        blockedUid: otherUid,
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'blocks');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-6">
      <div className="bg-white border border-stone-200 rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[640px]">
        {/* Left Thread List + Admin Notices */}
        <aside
          className={`lg:col-span-4 border-b lg:border-b-0 lg:border-r border-stone-200 flex-col ${
            mobileShowChat && selectedMatch ? 'hidden lg:flex' : 'flex'
          }`}
        >
          <div className="p-4 border-b border-stone-200 flex items-center justify-between">
            <h2 className="font-bold text-[#2A1C19]">Conversations</h2>
            {account.role !== 'admin' && account.paymentStatus !== 'paid' && (
              <span className="text-xs font-semibold text-[#C84B31] tabular-nums">
                {Math.max(0, limit - account.freeMessagesUsed)}/{limit} free left
              </span>
            )}
          </div>

          {/* Admin Notices */}
          {adminMessages.length > 0 && (
            <div className="p-3 bg-amber-50/80 border-b border-amber-200/80 space-y-2 max-h-44 overflow-y-auto">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#2A1C19]">
                <Megaphone className="w-3.5 h-3.5 text-[#B43E46]" />
                <span>Admin Announcements & Alerts</span>
              </div>
              {adminMessages.slice(0, 3).map((am) => (
                <div key={am.id} className="bg-white rounded-xl p-2.5 border border-amber-200/80 text-xs">
                  <div className="font-semibold text-[#2A1C19]">{am.title}</div>
                  <div className="text-stone-600 mt-0.5">{am.body}</div>
                </div>
              ))}
            </div>
          )}

          {/* Match Threads */}
          <div className="flex-1 overflow-y-auto divide-y divide-stone-100">
            {visibleMatches.length === 0 ? (
              <div className="p-6 text-center text-sm text-stone-500">
                No conversations yet. Connect with members in Discover to start chatting!
              </div>
            ) : (
              visibleMatches.map((m) => {
                const uid = m.userA === currentUserUid ? m.userB : m.userA;
                const p = profilesById[uid];
                if (!p) return null;
                const active = selectedMatch?.id === m.id;
                const sentLastByMe =
                  m.lastMessageSenderId === currentUserUid ||
                  (active && isLastMessageByMe);
                const lastReadByOther =
                  isLastMessageReadByOther(m, uid) ||
                  (active && isLastMessageByMe && isLastMessageSeen);
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      onSelectMatch(m.id);
                      setMobileShowChat(true);
                    }}
                    className={`w-full p-3.5 flex items-center gap-3 text-left transition-colors cursor-pointer touch-target ${
                      active ? 'bg-[#B43E46]/8' : 'hover:bg-stone-50'
                    }`}
                  >
                    <img
                      src={
                        p.photoUrl ||
                        '/assets/aistudio/Cottage_Dating_App_icon-removebg-preview_b4e69f69.png'
                      }
                      alt={p.displayName}
                      className="w-11 h-11 rounded-xl object-cover shrink-0 border border-stone-200"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-sm text-[#2A1C19] truncate">
                          {p.displayName}
                        </span>
                        <OnlineBadge isOnline={p.isOnline} />
                      </div>
                      <div className="flex items-center gap-1 mt-0.5 min-w-0">
                        {sentLastByMe &&
                          (lastReadByOther ? (
                            <CheckCheck
                              className="w-3.5 h-3.5 text-sky-500 shrink-0"
                              aria-label="Last message read"
                            />
                          ) : (
                            <Check
                              className="w-3.5 h-3.5 text-stone-400 shrink-0"
                              aria-label="Last message sent"
                            />
                          ))}
                        <p className="text-xs text-stone-500 truncate">
                          {m.lastMessage || 'Say hello!'}
                        </p>
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Right Active Chat Window */}
        <section
          className={`lg:col-span-8 flex-col bg-[#FBF8F5]/60 ${
            mobileShowChat && selectedMatch ? 'flex' : 'hidden lg:flex'
          }`}
        >
          {selectedMatch && otherProfile ? (
            <>
              {/* Chat Header */}
              <div className="p-3 sm:p-4 bg-white border-b border-stone-200 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 sm:gap-3">
                  <button
                    type="button"
                    onClick={() => setMobileShowChat(false)}
                    aria-label="Back to conversations"
                    className="lg:hidden p-2 rounded-xl border border-stone-200 text-stone-700 hover:bg-stone-100 touch-target cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  <img
                    src={
                      otherProfile.photoUrl ||
                      '/assets/aistudio/Cottage_Dating_App_icon-removebg-preview_b4e69f69.png'
                    }
                    alt={otherProfile.displayName}
                    className="w-10 h-10 rounded-xl object-cover border border-stone-200"
                  />
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-bold text-[#2A1C19]">{otherProfile.displayName}</h3>
                      <OnlineBadge isOnline={otherProfile.isOnline} />
                    </div>
                    <div className="flex items-center gap-2 text-xs text-stone-500">
                      <span>
                        {otherProfile.city ? `${otherProfile.city}, ` : ''}
                        {otherProfile.country}
                      </span>
                      {isLastMessageByMe && (
                        <span
                          className={`inline-flex items-center gap-1 font-medium ${
                            isLastMessageSeen ? 'text-sky-600' : 'text-stone-400'
                          }`}
                          aria-label={
                            isLastMessageSeen
                              ? 'Last message seen by recipient'
                              : 'Last message sent'
                          }
                        >
                          <span aria-hidden="true">•</span>
                          {isLastMessageSeen ? (
                            <CheckCheck className="w-3.5 h-3.5 text-sky-500" aria-hidden="true" />
                          ) : (
                            <Check className="w-3.5 h-3.5 text-stone-400" aria-hidden="true" />
                          )}
                          <span>{isLastMessageSeen ? 'Seen' : 'Sent'}</span>
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {settings.translatorEnabled && (
                    <div className="flex items-center gap-1.5 bg-stone-100 rounded-xl px-2.5 py-1.5">
                      <Languages className="w-4 h-4 text-[#B43E46]" />
                      <select
                        value={targetLang}
                        onChange={(e) => setTargetLang(e.target.value)}
                        aria-label="Chat translation language"
                        className="bg-transparent text-xs font-semibold text-[#2A1C19] focus:outline-none"
                      >
                        {TRANSLATION_LANGUAGES.map((l) => (
                          <option key={l.code} value={l.code}>
                            {l.label} ({l.native})
                          </option>
                        ))}
                      </select>
                      <label className="inline-flex items-center gap-1 text-[11px] text-stone-600 pl-1.5 border-l border-stone-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={autoTranslate}
                          onChange={(e) => setAutoTranslate(e.target.checked)}
                          className="accent-[#B43E46]"
                        />
                        Auto
                      </label>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => onStartCall(otherProfile, 'audio')}
                    aria-label="Start Voice Call"
                    className="p-2 rounded-xl border border-stone-200 text-stone-700 hover:bg-stone-100 cursor-pointer"
                  >
                    <Phone className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onStartCall(otherProfile, 'video')}
                    aria-label="Start Video Call"
                    className="p-2 rounded-xl border border-stone-200 text-stone-700 hover:bg-stone-100 cursor-pointer"
                  >
                    <Video className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleBlockUser}
                    title="Block User"
                    className="p-2 rounded-xl border border-stone-200 text-stone-500 hover:text-[#B43E46] hover:bg-rose-50 cursor-pointer"
                  >
                    <Ban className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Messages Feed */}
              <div className="flex-1 p-4 space-y-3 overflow-y-auto max-h-[460px]">
                {translateError && (
                  <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
                    {translateError}
                  </div>
                )}
                {messages.map((msg, idx) => {
                  const isMine = msg.senderId === currentUserUid;
                  const isMsgRead = isMessageReadByRecipient(msg);
                  const isLastOutgoing = isMine && idx === messages.length - 1;
                  const translated = translations[`${msg.id}_${targetLang}`];
                  const isTranslating = translatingIds.has(msg.id);

                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={`max-w-[78%] rounded-2xl px-4 py-2.5 text-sm ${
                          isMine
                            ? 'bg-[#B43E46] text-white'
                            : 'bg-white border border-stone-200 text-[#2A1C19]'
                        }`}
                      >
                        {msg.mediaType === 'image' && msg.mediaUrl && (
                          <img
                            src={msg.mediaUrl}
                            alt="Shared attachment"
                            className="rounded-xl max-h-60 object-cover mb-1.5"
                          />
                        )}
                        {msg.mediaType === 'video' && msg.mediaUrl && (
                          <video
                            src={msg.mediaUrl}
                            controls
                            className="rounded-xl max-h-60 mb-1.5"
                          />
                        )}
                        {msg.mediaType === 'audio' && msg.mediaUrl && (
                          <audio src={msg.mediaUrl} controls className="max-w-full" />
                        )}
                        {msg.mediaType === 'gift' && (
                          <div className="font-semibold flex items-center gap-2">
                            <Gift className="w-4 h-4 text-[#F4A259]" />
                            <span>Sent {msg.giftName}</span>
                          </div>
                        )}
                        {msg.text && <p className="whitespace-pre-wrap break-words">{msg.text}</p>}

                        {translated && (
                          <div
                            className={`mt-2 pt-2 border-t text-xs ${
                              isMine
                                ? 'border-white/20 text-rose-100'
                                : 'border-stone-100 text-[#B43E46]'
                            }`}
                          >
                            <span className="font-semibold">Translated: </span>
                            {translated}
                          </div>
                        )}

                        <div
                          className={`mt-1 flex items-center justify-end gap-1 text-[10px] tabular-nums ${
                            isMine ? 'text-rose-100/80' : 'text-stone-400'
                          }`}
                        >
                          {msg.createdAt &&
                            typeof (msg.createdAt as { toDate?: () => Date }).toDate === 'function' && (
                              <span>
                                {(msg.createdAt as { toDate: () => Date })
                                  .toDate()
                                  .toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                              </span>
                            )}
                          {isMine && (
                            <span
                              className={`inline-flex items-center gap-0.5 font-medium ${
                                isMsgRead ? 'text-sky-200' : 'text-rose-100/80'
                              }`}
                              title={isMsgRead ? 'Read by recipient' : 'Sent'}
                              aria-label={isMsgRead ? 'Read' : 'Sent'}
                            >
                              {isMsgRead ? (
                                <CheckCheck className="w-3.5 h-3.5 text-sky-300" aria-hidden="true" />
                              ) : (
                                <Check className="w-3.5 h-3.5 text-rose-100/80" aria-hidden="true" />
                              )}
                              <span>{isMsgRead ? 'Read' : 'Sent'}</span>
                            </span>
                          )}
                        </div>
                      </div>

                      {isLastOutgoing && (
                        <div
                          className={`mt-1 inline-flex items-center gap-1 text-[11px] font-medium ${
                            isLastMessageSeen ? 'text-sky-600' : 'text-stone-400'
                          }`}
                        >
                          {isLastMessageSeen ? (
                            <CheckCheck className="w-3.5 h-3.5 text-sky-500" aria-hidden="true" />
                          ) : (
                            <Check className="w-3.5 h-3.5 text-stone-400" aria-hidden="true" />
                          )}
                          <span>
                            {isLastMessageSeen
                              ? `Seen by ${otherProfile.displayName}`
                              : 'Sent · Waiting to be opened'}
                          </span>
                        </div>
                      )}

                      {msg.text && settings.translatorEnabled && !translated && (
                        <button
                          type="button"
                          onClick={() => translateMessage(msg.id, msg.text || '')}
                          disabled={isTranslating}
                          className="mt-1 text-[11px] font-medium text-[#B43E46] hover:text-[#963138] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Languages className="w-3 h-3" />
                          {isTranslating ? 'Translating...' : 'Translate'}
                        </button>
                      )}
                    </div>
                  );
                })}
                <div ref={bottomRef} />
              </div>

              {/* Payment Lock Banner inside Composer */}
              {isLockedByPayment && (
                <div className="mx-4 mb-2 rounded-xl bg-rose-50 border border-rose-200 p-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs text-rose-900 font-medium">
                    <Lock className="w-4 h-4 text-[#B43E46] shrink-0" />
                    <span>
                      You used all {limit} free messages. Upgrade your plan to continue chatting.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onTriggerPaymentGate('chat_limit')}
                    className="px-3.5 py-1.5 rounded-lg bg-[#B43E46] text-white text-xs font-bold hover:bg-[#963138] whitespace-nowrap cursor-pointer"
                  >
                    Unlock Chat
                  </button>
                </div>
              )}

              {/* Gift Picker */}
              {showGifts && (
                <div className="mx-4 mb-2 p-2.5 bg-white border border-stone-200 rounded-xl flex items-center gap-2 flex-wrap">
                  {DIGITAL_GIFTS.map((g) => (
                    <button
                      key={g.name}
                      type="button"
                      onClick={() => {
                        setShowGifts(false);
                        void sendMessagePayload({
                          mediaType: 'gift',
                          giftName: `${g.emoji} ${g.name}`,
                        });
                      }}
                      className="px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
                    >
                      {g.emoji} {g.name}
                    </button>
                  ))}
                </div>
              )}

              {/* Composer */}
              <form
                onSubmit={handleSendText}
                className="p-3 bg-white border-t border-stone-200 flex items-center gap-2"
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*,video/*"
                  onChange={handleFileUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploading}
                  title="Send Photo or Video"
                  className="p-2 rounded-xl text-stone-600 hover:bg-stone-100 disabled:opacity-50 cursor-pointer"
                >
                  {uploading ? (
                    <Loader2 className="w-5 h-5 animate-spin text-[#B43E46]" />
                  ) : (
                    <ImagePlus className="w-5 h-5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleToggleVoiceNote}
                  title={recording ? 'Stop & Send Voice Note' : 'Record Voice Note'}
                  className={`p-2 rounded-xl cursor-pointer ${
                    recording
                      ? 'bg-rose-100 text-[#B43E46]'
                      : 'text-stone-600 hover:bg-stone-100'
                  }`}
                >
                  {recording ? <Square className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
                </button>
                <button
                  type="button"
                  onClick={() => setShowGifts((s) => !s)}
                  title="Send Digital Gift"
                  className="p-2 rounded-xl text-stone-600 hover:bg-stone-100 cursor-pointer"
                >
                  <Gift className="w-5 h-5" />
                </button>

                <input
                  type="text"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder={
                    isLockedByPayment
                      ? 'Upgrade your plan to send more messages...'
                      : 'Type a message...'
                  }
                  disabled={isLockedByPayment}
                  className="flex-1 px-3.5 py-2 rounded-xl border border-stone-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#B43E46] disabled:bg-stone-100"
                />

                {settings.translatorEnabled && draft.trim() && (
                  <button
                    type="button"
                    onClick={handleTranslateDraft}
                    disabled={translatingDraft}
                    title="Translate my draft before sending"
                    className="px-3 py-2 rounded-xl border border-amber-200 bg-amber-50 text-[#2A1C19] text-xs font-semibold hover:bg-amber-100 whitespace-nowrap cursor-pointer inline-flex items-center gap-1"
                  >
                    {translatingDraft ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Languages className="w-3.5 h-3.5 text-[#B43E46]" />
                    )}
                    Translate Draft
                  </button>
                )}

                <button
                  type="submit"
                  disabled={sending || uploading || (!draft.trim() && !isLockedByPayment)}
                  className="px-4 py-2 rounded-xl bg-[#B43E46] text-white text-sm font-semibold hover:bg-[#963138] disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  Send
                </button>
              </form>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center p-10 text-center text-sm text-stone-500">
              Select a conversation on the left or discover new members to start chatting.
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
