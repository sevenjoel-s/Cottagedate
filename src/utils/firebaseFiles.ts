import { collection, deleteDoc, doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { deleteObject, getDownloadURL, ref, uploadBytesResumable } from 'firebase/storage';
import { auth, db, handleFirestoreError, OperationType, storage } from '../firebase';
import { UserFileCategory, UserFileMetadata } from '../types';

export interface UploadUserFileOptions {
  category?: UserFileCategory;
  originalName?: string;
  computeSha256?: boolean;
  onProgress?: (percent: number) => void;
}

export interface UploadedFirebaseFileResult {
  id: string;
  uid: string;
  fileName: string;
  originalName: string;
  storagePath: string;
  downloadUrl: string;
  contentType: string;
  mediaType: UserFileMetadata['mediaType'];
  size: number;
  category: UserFileCategory;
  sha256Checksum?: string;
}

function sanitizeFileName(rawName: string): string {
  const base = rawName.split(/[\\/]/).pop() || 'file';
  const cleaned = base
    .trim()
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/_{2,}/g, '_')
    .slice(0, 120);
  return cleaned || 'file.bin';
}

function detectMediaType(contentType: string, fileName: string): UserFileMetadata['mediaType'] {
  const ct = contentType.toLowerCase();
  const ext = fileName.toLowerCase();
  if (ct === 'image/gif' || ext.endsWith('.gif')) return 'gif';
  if (ct.startsWith('image/')) return 'image';
  if (ct.startsWith('video/')) return 'video';
  if (ct.startsWith('audio/')) return 'audio';
  if (/\.(apk|exe|msix|dmg|pkg|appimage|deb|rpm|zip)$/i.test(ext)) return 'binary';
  return 'file';
}

async function computeFileSha256(file: Blob): Promise<string> {
  if (typeof crypto === 'undefined' || !crypto.subtle) return '';
  const buffer = await file.arrayBuffer();
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

/**
 * Uploads a file using Firebase Auth + Firebase Storage + Cloud Firestore only:
 * - Storage path: user-upload/{uid}/{fileName}
 * - Firestore metadata path: users/{uid}/files/{fileId}
 */
export async function uploadUserFileToFirebase(
  file: File | Blob,
  options: UploadUserFileOptions = {}
): Promise<UploadedFirebaseFileResult> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Please sign in first before uploading files.');
  }
  if (!currentUser.emailVerified) {
    throw new Error('Please verify your email address before uploading files.');
  }

  const uid = currentUser.uid;
  const rawName = options.originalName || (file instanceof File ? file.name : 'upload.bin');
  const safeOriginal = sanitizeFileName(rawName);
  const fileName = `${Date.now()}_${safeOriginal}`.slice(0, 150);
  const storagePath = `user-upload/${uid}/${fileName}`;
  const contentType = file.type || 'application/octet-stream';
  const mediaType = detectMediaType(contentType, safeOriginal);
  const category: UserFileCategory = options.category || 'user_file';

  const sha256Checksum = options.computeSha256 ? await computeFileSha256(file) : undefined;

  const storageRef = ref(storage, storagePath);
  const downloadUrl = await new Promise<string>((resolve, reject) => {
    const task = uploadBytesResumable(storageRef, file, { contentType });
    task.on(
      'state_changed',
      (snap) => {
        if (options.onProgress && snap.totalBytes > 0) {
          options.onProgress(Math.round((snap.bytesTransferred / snap.totalBytes) * 100));
        }
      },
      (err) => reject(err),
      async () => {
        try {
          const url = await getDownloadURL(task.snapshot.ref);
          resolve(url);
        } catch (err) {
          reject(err);
        }
      }
    );
  });

  const filesColPath = `users/${uid}/files`;
  const fileDocRef = doc(collection(db, filesColPath));

  const metadataPayload: Record<string, unknown> = {
    id: fileDocRef.id,
    uid,
    fileName,
    originalName: safeOriginal,
    storagePath,
    downloadUrl,
    contentType,
    mediaType,
    size: file.size,
    category,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (sha256Checksum) {
    metadataPayload.sha256Checksum = sha256Checksum;
  }

  try {
    await setDoc(fileDocRef, metadataPayload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `${filesColPath}/${fileDocRef.id}`);
  }

  return {
    id: fileDocRef.id,
    uid,
    fileName,
    originalName: safeOriginal,
    storagePath,
    downloadUrl,
    contentType,
    mediaType,
    size: file.size,
    category,
    sha256Checksum,
  };
}

/**
 * Deletes a user's file from Firebase Storage (user-upload/{uid}/{fileName})
 * and its metadata record from Cloud Firestore (users/{uid}/files/{fileId}).
 */
export async function deleteUserFileFromFirebase(
  fileMeta: Pick<UserFileMetadata, 'id' | 'uid' | 'storagePath'>
): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser || currentUser.uid !== fileMeta.uid) {
    throw new Error('You can only delete your own uploaded files.');
  }

  if (fileMeta.storagePath) {
    const storageRef = ref(storage, fileMeta.storagePath);
    try {
      await deleteObject(storageRef);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      if (code !== 'storage/object-not-found') {
        throw err;
      }
    }
  }

  const docPath = `users/${fileMeta.uid}/files/${fileMeta.id}`;
  try {
    await deleteDoc(doc(db, 'users', fileMeta.uid, 'files', fileMeta.id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, docPath);
  }
}
