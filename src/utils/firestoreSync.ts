import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  onSnapshot,
  setDoc,
  updateDoc,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db } from '../firebase';
import type {
  AppNotification,
  LibraryEntry,
  PlatformConfig,
  ReadingBookmark,
  ReadingStreakState,
  TextHighlight,
  UserAccount,
  WritingProject,
} from '../types';

export const COLLECTIONS = {
  NOVELS: 'novels',
  LIVE_ROOMS: 'liveRooms',
  REVIEWS: 'reviews',
  USERS: 'users',
  FOUNDERS: 'founders',
  READING_LISTS: 'readingLists',
  REPORTS: 'reports',
  FOUNDER_CODES: 'founderCodes',
  FAN_CLUB: 'fanClubPosts',
  AWARDS: 'awards',
  SCHEDULES: 'schedules',
  CHAPTER_REACTIONS: 'chapterReactions',
  PLATFORM: 'platform',
  USER_NOTIFICATIONS: 'userNotifications',
  CREATOR_NOTIFICATIONS: 'creatorNotifications',
  USER_WORKSPACES: 'userWorkspaces',
} as const;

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

let activeSessionEmailForErrors: string | null = null;

export function setFirestoreErrorSessionEmail(email: string | null) {
  activeSessionEmailForErrors = email ? email.trim().toLowerCase() : null;
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: activeSessionEmailForErrors ? emailToDocId(activeSessionEmailForErrors) : null,
      email: activeSessionEmailForErrors,
      emailVerified: null,
      isAnonymous: !activeSessionEmailForErrors,
      tenantId: null,
      providerInfo: [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testFirestoreConnection(): Promise<{ ok: boolean; error?: string }> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return { ok: true };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
    return { ok: false, error: msg };
  }
}

export function emailToDocId(email: string): string {
  const clean = email.trim().toLowerCase();
  if (!clean) return 'guest';
  let hex = '';
  for (let i = 0; i < clean.length; i++) {
    hex += clean.charCodeAt(i).toString(16).padStart(2, '0');
  }
  return `u_${hex.slice(0, 120)}`;
}

export function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const result: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        result[k] = stripUndefined(v);
      }
    }
    return result as T;
  }
  return value;
}

export async function saveDocToFirestore<T extends Record<string, unknown>>(
  collectionName: string,
  docId: string,
  data: T,
): Promise<void> {
  const path = `${collectionName}/${docId}`;
  try {
    await setDoc(doc(db, collectionName, docId), stripUndefined(data), { merge: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateDocInFirestore(
  collectionName: string,
  docId: string,
  data: Record<string, unknown>,
): Promise<void> {
  const path = `${collectionName}/${docId}`;
  try {
    await updateDoc(doc(db, collectionName, docId), stripUndefined(data));
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteDocFromFirestore(
  collectionName: string,
  docId: string,
): Promise<void> {
  const path = `${collectionName}/${docId}`;
  try {
    await deleteDoc(doc(db, collectionName, docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchUserByEmail(email: string): Promise<UserAccount | null> {
  const clean = email.trim().toLowerCase();
  if (!clean) return null;
  const docId = emailToDocId(clean);
  const path = `${COLLECTIONS.USERS}/${docId}`;
  try {
    const snap = await getDoc(doc(db, COLLECTIONS.USERS, docId));
    if (snap.exists()) {
      return snap.data() as UserAccount;
    }
    return null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function subscribeToCollection<T>(
  collectionName: string,
  onData: (items: T[], empty: boolean) => void,
  onPermissionError?: (message: string) => void,
): Unsubscribe {
  return onSnapshot(
    collection(db, collectionName),
    (snapshot) => {
      const items: T[] = [];
      snapshot.forEach((docSnap) => {
        items.push(docSnap.data() as T);
      });
      onData(items, snapshot.empty);
    },
    (error) => {
      onPermissionError?.(error instanceof Error ? error.message : String(error));
      try {
        handleFirestoreError(error, OperationType.LIST, collectionName);
      } catch {
        // Logged via handleFirestoreError; avoid unhandled async crash in snapshot listener
      }
    },
  );
}

export function subscribeToDocument<T>(
  collectionName: string,
  docId: string,
  onData: (data: T | null) => void,
  onPermissionError?: (message: string) => void,
): Unsubscribe {
  const path = `${collectionName}/${docId}`;
  return onSnapshot(
    doc(db, collectionName, docId),
    (docSnap) => {
      onData(docSnap.exists() ? (docSnap.data() as T) : null);
    },
    (error) => {
      onPermissionError?.(error instanceof Error ? error.message : String(error));
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch {
        // Logged via handleFirestoreError
      }
    },
  );
}

export interface PlatformDocData {
  config: PlatformConfig;
  creatorEmail: string;
  launchCleaned?: boolean;
}

export interface UserWorkspaceDoc {
  library: LibraryEntry[];
  readingStreak: ReadingStreakState;
  bookmarks: Record<string, ReadingBookmark>;
  privateNotes: Record<string, string>;
  highlights: TextHighlight[];
  readingProgress: Record<string, number>;
  writingProject: WritingProject;
  updatedAt: string;
}

export function sanitizeLibraryForCloud(entries: LibraryEntry[]): LibraryEntry[] {
  return entries.map((entry) => {
    if (!entry.importedChapters || entry.importedChapters.length === 0) {
      return entry;
    }
    // Keep lightweight metadata in Firestore so imported manuscripts never breach the 1MB doc limit
    return {
      ...entry,
      importedChapters: undefined,
    };
  });
}

export async function saveUserWorkspace(
  email: string,
  workspace: Omit<UserWorkspaceDoc, 'updatedAt'>,
): Promise<void> {
  const clean = email.trim().toLowerCase();
  if (!clean) return;
  const docId = emailToDocId(clean);
  const payload: UserWorkspaceDoc = {
    ...workspace,
    library: sanitizeLibraryForCloud(workspace.library),
    updatedAt: new Date().toISOString(),
  };
  await saveDocToFirestore(
    COLLECTIONS.USER_WORKSPACES,
    docId,
    payload as unknown as Record<string, unknown>,
  );
}

export async function saveUserNotifications(
  email: string,
  items: AppNotification[],
): Promise<void> {
  const clean = email.trim().toLowerCase();
  if (!clean) return;
  const docId = emailToDocId(clean);
  await saveDocToFirestore(COLLECTIONS.USER_NOTIFICATIONS, docId, {
    email: clean,
    items: items.slice(0, 80),
    updatedAt: new Date().toISOString(),
  });
}

export async function clearCloudCollections(collectionNames: string[]): Promise<void> {
  for (const colName of collectionNames) {
    try {
      const snap = await getDocs(collection(db, colName));
      if (snap.empty) continue;
      let batch = writeBatch(db);
      let ops = 0;
      for (const d of snap.docs) {
        batch.delete(d.ref);
        ops++;
        if (ops >= 400) {
          await batch.commit();
          batch = writeBatch(db);
          ops = 0;
        }
      }
      if (ops > 0) {
        await batch.commit();
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, colName);
    }
  }
}

async function deleteSubcollectionDocs(pathSegments: string[]): Promise<void> {
  const [first, ...rest] = pathSegments;
  const colRef = collection(db, first, ...rest);
  const snap = await getDocs(colRef);
  if (snap.empty) return;
  let batch = writeBatch(db);
  let ops = 0;
  for (const d of snap.docs) {
    batch.delete(d.ref);
    ops++;
    if (ops >= 400) {
      await batch.commit();
      batch = writeBatch(db);
      ops = 0;
    }
  }
  if (ops > 0) {
    await batch.commit();
  }
}

export async function cleanupLiveRoomInFirestore(roomId: string): Promise<void> {
  try {
    const signalingSnap = await getDocs(
      collection(db, COLLECTIONS.LIVE_ROOMS, roomId, 'signaling'),
    );
    for (const sigDoc of signalingSnap.docs) {
      await deleteSubcollectionDocs([
        COLLECTIONS.LIVE_ROOMS,
        roomId,
        'signaling',
        sigDoc.id,
        'hostCandidates',
      ]).catch(() => {});
      await deleteSubcollectionDocs([
        COLLECTIONS.LIVE_ROOMS,
        roomId,
        'signaling',
        sigDoc.id,
        'viewerCandidates',
      ]).catch(() => {});
      await deleteDoc(sigDoc.ref).catch(() => {});
    }
    await deleteSubcollectionDocs([COLLECTIONS.LIVE_ROOMS, roomId, 'viewers']).catch(() => {});
    await deleteSubcollectionDocs([COLLECTIONS.LIVE_ROOMS, roomId, 'messages']).catch(() => {});
  } catch {
    // Non-blocking cleanup
  }
}

