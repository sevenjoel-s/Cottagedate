import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { localDb } from './utils/localDataStore';

// Firebase configuration (Firebase Authentication only — Firestore intentionally not used)
const firebaseConfig = {
  apiKey: 'AIzaSyBSdP9J9cqCWgB1WYQa9nUOjZ7sNgcUngU',
  authDomain: 'cottagedating.firebaseapp.com',
  projectId: 'cottagedating',
  storageBucket: 'cottagedating.firebasestorage.app',
  messagingSenderId: '373328371597',
  appId: '1:373328371597:web:31525c2268021ac9f9e7c4',
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

// Local reactive store handle used while Firestore is disabled
export const db = localDb;

let authVerificationInProgress = false;
export function setAuthVerificationInProgress(value: boolean): void {
  authVerificationInProgress = value;
}
export function isAuthVerificationInProgress(): boolean {
  return authVerificationInProgress;
}

export const ADMIN_EMAILS = [
  'sevenjoel326@gmail.com',
  'luckydraw.com24@gmail.com',
];

export function isAuthorizedAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return ADMIN_EMAILS.includes(email.trim().toLowerCase());
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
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

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Data Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}
