import type { Timestamp } from 'firebase/firestore';

export type MembershipTier = 'free' | 'gold' | 'platinum' | 'vip';
export type PaymentStatus = 'unpaid' | 'pending' | 'paid';
export type UILanguage = 'en' | 'am' | 'om' | 'ar' | 'fr' | 'es';

export type AppPage =
  | 'home'
  | 'discover'
  | 'matches'
  | 'messages'
  | 'community'
  | 'membership'
  | 'profile'
  | 'admin'
  | 'about'
  | 'safety'
  | 'blog'
  | 'privacy'
  | 'terms';

export interface PublicProfile {
  uid: string;
  displayName: string;
  age: number;
  gender?: string;
  lookingFor?: string;
  city?: string;
  country: string;
  bio?: string;
  interests?: string[];
  languages?: string[];
  intent?: string;
  photoUrl?: string;
  photos?: string[];
  verified?: boolean;
  membershipTier: MembershipTier;
  isOnline: boolean;
  lastSeen?: Timestamp | Date | null;
  referralCode?: string;
  isHidden: boolean;
  createdAt?: Timestamp | Date | null;
  updatedAt?: Timestamp | Date | null;
}

export interface PrivateAccount {
  uid: string;
  email: string;
  phone?: string;
  dateOfBirth?: string;
  role: 'user' | 'admin';
  paymentStatus: PaymentStatus;
  membershipTier: MembershipTier;
  freeMessagesUsed: number;
  coins: number;
  referredBy?: string;
  profileCompleted: boolean;
  emailVerified?: boolean;
  suspended: boolean;
  preferredLanguage?: UILanguage;
  createdAt?: Timestamp | Date | null;
  updatedAt?: Timestamp | Date | null;
}

export interface AppSettings {
  maintenanceMode: boolean;
  registrationOpen: boolean;
  requirePaymentAfterVerify: boolean;
  freeMessageLimit: number;
  translatorEnabled: boolean;
  defaultLanguage: UILanguage;
  paypalLink: string;
  paypalHostedButtonId: string;
  inviteMessage?: string;
  updatedAt?: Timestamp | Date | null;
  updatedBy?: string;
}

export interface AdminMessage {
  id: string;
  senderUid: string;
  senderName?: string;
  targetUid: string; // 'ALL' or specific user uid
  title: string;
  body: string;
  category: 'announcement' | 'direct' | 'payment';
  createdAt?: Timestamp | Date | null;
}

export interface SwipeAction {
  fromUid: string;
  toUid: string;
  action: 'like' | 'pass' | 'superlike';
  createdAt?: Timestamp | Date | null;
}

export interface MatchRecord {
  id: string;
  userA: string;
  userB: string;
  participants: string[];
  lastMessage?: string;
  lastMessageAt?: Timestamp | Date | null;
  lastMessageSenderId?: string;
  lastMessageIsRead?: boolean;
  lastMessageReadBy?: string[];
  createdAt?: Timestamp | Date | null;
}

export interface ChatMessage {
  id: string;
  matchId: string;
  senderId: string;
  recipientId: string;
  text?: string;
  mediaUrl?: string;
  mediaType: 'text' | 'image' | 'video' | 'audio' | 'gift';
  giftName?: string;
  isRead: boolean;
  readBy: string[];
  read?: boolean;
  createdAt?: Timestamp | Date | null;
}

export interface CallSession {
  callId: string;
  callerId: string;
  callerName?: string;
  callerPhoto?: string;
  calleeId: string;
  calleeName?: string;
  calleePhoto?: string;
  callType: 'audio' | 'video';
  status: 'ringing' | 'active' | 'ended' | 'declined';
  offer?: string;
  answer?: string;
  createdAt?: Timestamp | Date | null;
  updatedAt?: Timestamp | Date | null;
}

export interface CommunityPost {
  id: string;
  authorId: string;
  authorName: string;
  authorPhoto?: string;
  authorCountry?: string;
  caption: string;
  mediaUrl?: string;
  mediaType: 'text' | 'image' | 'video';
  category: 'story' | 'travel' | 'culture' | 'language' | 'meetup';
  likesCount: number;
  commentsCount: number;
  createdAt?: Timestamp | Date | null;
}

export interface PostComment {
  id: string;
  postId: string;
  authorId: string;
  authorName: string;
  text: string;
  createdAt?: Timestamp | Date | null;
}

export interface PaymentSubmission {
  id: string;
  uid: string;
  userEmail: string;
  userName?: string;
  plan: 'gold' | 'platinum' | 'vip';
  amountUsd: number;
  paypalTransactionId: string;
  notes?: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewedBy?: string;
  createdAt?: Timestamp | Date | null;
  updatedAt?: Timestamp | Date | null;
}

export interface SafetyReport {
  id: string;
  reporterId: string;
  reportedUid: string;
  reason: string;
  details?: string;
  status: 'open' | 'resolved' | 'dismissed';
  createdAt?: Timestamp | Date | null;
  updatedAt?: Timestamp | Date | null;
}

export const TRANSLATION_LANGUAGES: Array<{ code: string; label: string; native: string }> = [
  { code: 'en', label: 'English', native: 'English' },
  { code: 'am', label: 'Amharic', native: 'አማርኛ' },
  { code: 'om', label: 'Afaan Oromo', native: 'Afaan Oromoo' },
  { code: 'ar', label: 'Arabic', native: 'العربية' },
  { code: 'fr', label: 'French', native: 'Français' },
  { code: 'es', label: 'Spanish', native: 'Español' },
  { code: 'de', label: 'German', native: 'Deutsch' },
  { code: 'it', label: 'Italian', native: 'Italiano' },
  { code: 'pt', label: 'Portuguese', native: 'Português' },
  { code: 'zh', label: 'Chinese', native: '中文' },
  { code: 'ja', label: 'Japanese', native: '日本語' },
  { code: 'sw', label: 'Swahili', native: 'Kiswahili' },
  { code: 'hi', label: 'Hindi', native: 'हिन्दी' },
];
