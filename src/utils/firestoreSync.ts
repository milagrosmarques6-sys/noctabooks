import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db } from '../firebase';
import type {
  AppNotification,
  LibraryEntry,
  PlatformConfig,
  ReadingBookmark,
  ReadingStateRecord,
  ReadingStreakState,
  SavedQuoteCard,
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
  READING_STATES: 'readingStates',
  HELP_MESSAGES: 'helpMessages',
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

export function sanitizeDocumentForFirestore<T extends Record<string, unknown>>(
  collectionName: string,
  data: T,
): T {
  let payload = stripUndefined(data);
  if (collectionName === COLLECTIONS.NOVELS && payload && typeof payload === 'object') {
    const rawChapters = (payload as Record<string, unknown>).chapters;
    if (Array.isArray(rawChapters)) {
      const serialized = JSON.stringify(payload);
      // Cloud Firestore document hard limit is 1,048,576 bytes. Keep well under threshold (700 KB).
      if (serialized.length > 700000) {
        payload = {
          ...payload,
          chapters: rawChapters.map((c: any) => ({
            id: c.id,
            number: c.number,
            title: c.title,
            publishedAt: c.publishedAt,
            wordCount: c.wordCount,
            reads: c.reads,
            soundtrack: c.soundtrack,
            paragraphs: [], // Stored in client-side bundle for massive classic works to stay under 1MB limit
            comments: c.comments || [],
          })),
        } as T;
      }
    }
  }
  return payload;
}

export async function saveDocToFirestore<T extends Record<string, unknown>>(
  collectionName: string,
  docId: string,
  data: T,
): Promise<void> {
  const path = `${collectionName}/${docId}`;
  try {
    const payload = sanitizeDocumentForFirestore(collectionName, data);
    await setDoc(doc(db, collectionName, docId), payload, { merge: true });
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
    const payload = sanitizeDocumentForFirestore(collectionName, data);
    await updateDoc(doc(db, collectionName, docId), payload);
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
  followingFounderIds?: string[];
  savedCards?: SavedQuoteCard[];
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

export function computeReadingProgressPercent(
  chapterIndex: number,
  totalChapters: number,
  paragraphIndex?: number,
  totalParagraphs?: number,
): number {
  if (totalChapters <= 0) return 0;
  const clampedIdx = Math.max(0, Math.min(chapterIndex, totalChapters - 1));
  const withinChapter =
    paragraphIndex !== undefined && totalParagraphs && totalParagraphs > 0
      ? Math.min(1, Math.max(0, (paragraphIndex + 1) / totalParagraphs))
      : 1;
  return Math.min(
    100,
    Math.max(1, Math.round(((clampedIdx + withinChapter) / totalChapters) * 100)),
  );
}

export async function saveReadingState(
  record: Omit<ReadingStateRecord, 'id'>,
): Promise<void> {
  const cleanEmail = record.userEmail.trim().toLowerCase();
  if (!cleanEmail || !record.novelId) return;
  const docId = `${emailToDocId(cleanEmail)}__${record.novelId}`;
  const payload: ReadingStateRecord = {
    ...record,
    id: docId,
    userEmail: cleanEmail,
  };
  await saveDocToFirestore(
    COLLECTIONS.READING_STATES,
    docId,
    payload as unknown as Record<string, unknown>,
  );

  // Keep only the latest 10 reading states per user in Firestore
  try {
    const q = query(
      collection(db, COLLECTIONS.READING_STATES),
      where('userEmail', '==', cleanEmail),
    );
    const snap = await getDocs(q);
    if (snap.size > 10) {
      const sorted = snap.docs
        .map((d) => ({ ref: d.ref, data: d.data() as ReadingStateRecord }))
        .sort((a, b) => (b.data.lastReadAtMs ?? 0) - (a.data.lastReadAtMs ?? 0));
      const excess = sorted.slice(10);
      await Promise.all(excess.map((item) => deleteDoc(item.ref).catch(() => {})));
    }
  } catch {
    // Non-blocking trim
  }
}

export async function fetchRecentReadingStates(
  userEmail: string,
  maxItems = 10,
): Promise<ReadingStateRecord[]> {
  const cleanEmail = userEmail.trim().toLowerCase();
  if (!cleanEmail) return [];
  const q = query(
    collection(db, COLLECTIONS.READING_STATES),
    where('userEmail', '==', cleanEmail),
  );
  try {
    const snap = await getDocs(q);
    const items: ReadingStateRecord[] = [];
    snap.forEach((docSnap) => {
      items.push(docSnap.data() as ReadingStateRecord);
    });
    return items
      .sort((a, b) => (b.lastReadAtMs ?? 0) - (a.lastReadAtMs ?? 0))
      .slice(0, maxItems);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, COLLECTIONS.READING_STATES);
  }
}

export function subscribeToUserReadingStates(
  userEmail: string,
  onData: (items: ReadingStateRecord[]) => void,
  onPermissionError?: (message: string) => void,
): Unsubscribe {
  const cleanEmail = userEmail.trim().toLowerCase();
  if (!cleanEmail) {
    onData([]);
    return () => {};
  }
  const q = query(
    collection(db, COLLECTIONS.READING_STATES),
    where('userEmail', '==', cleanEmail),
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const items: ReadingStateRecord[] = [];
      snapshot.forEach((docSnap) => {
        items.push(docSnap.data() as ReadingStateRecord);
      });
      items.sort((a, b) => (b.lastReadAtMs ?? 0) - (a.lastReadAtMs ?? 0));
      onData(items.slice(0, 10));
    },
    (error) => {
      onPermissionError?.(error instanceof Error ? error.message : String(error));
      try {
        handleFirestoreError(error, OperationType.LIST, COLLECTIONS.READING_STATES);
      } catch {
        // Logged via handleFirestoreError
      }
    },
  );
}


