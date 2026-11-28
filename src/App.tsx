import React, { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  BookMarked,
  Compass,
  Crown,
  Feather,
  LifeBuoy,
  Lock,
  Moon,
  Radio,
  ShieldCheck,
  User,
  Volume2,
  X,
} from 'lucide-react';
import { AuthGateModal } from './components/AuthGateModal';
import { BookReviewsModal } from './components/BookReviewsModal';
import { CharacterStudioModal } from './components/CharacterStudioModal';
import { CreatorPanelModal, type ReportQuickAction } from './components/CreatorPanelModal';
import { ExploreView } from './components/ExploreView';
import { HelpCenterModal } from './components/HelpCenterModal';
import { LibraryView } from './components/LibraryView';
import { LiveView } from './components/LiveView';
import { NotificationsDrawer } from './components/NotificationsDrawer';
import { OfflineIndicator } from './components/OfflineIndicator';
import { ProfileView } from './components/ProfileView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { ReaderView } from './components/ReaderView';
import { ReportModal } from './components/ReportModal';
import { SharedListModal } from './components/SharedListModal';
import { WriteView } from './components/WriteView';
import {
  FOUNDER_AUTHORS,
  generateReferralCode,
  INITIAL_AWARDS,
  INITIAL_CHAPTER_REACTIONS,
  INITIAL_FAN_CLUB_POSTS,
  INITIAL_FOUNDER_CODES,
  INITIAL_LIBRARY,
  INITIAL_LIVE_MESSAGES,
  INITIAL_LIVE_ROOMS,
  INITIAL_NOTIFICATIONS,
  INITIAL_NOVELS,
  INITIAL_PLATFORM_CONFIG,
  INITIAL_READING_LISTS,
  INITIAL_READING_STREAK,
  INITIAL_REPORTS,
  INITIAL_REVIEWS,
  INITIAL_SCHEDULE,
  INITIAL_USERS_DIRECTORY,
  INITIAL_WRITING_PROJECT,
} from './data/seedData';
import type {
  AppNotification,
  AwardCategory,
  BookReview,
  ChapterReactionKey,
  ChapterReactionsMap,
  CharacterProfile,
  CharacterRelation,
  FanClubPost,
  FounderAuthor,
  FounderCode,
  HelpInboxCategory,
  HelpInboxMessage,
  LibraryEntry,
  LiveRoom,
  ModerationReport,
  NavSection,
  Novel,
  NovelCategory,
  PlatformConfig,
  ReadingBookmark,
  ReadingGoal,
  ReadingList,
  ReadingStreakState,
  SavedQuoteCard,
  SceneDividerStyle,
  ScheduledRelease,
  TextHighlight,
  UserAccount,
  WritingProject,
} from './types';
import {
  dispatchWebPushAlert,
  PENDING_SW_PUSH_KEY,
  registerPushServiceWorker,
  type SwPushNotificationRecord,
  syncPushSubscriptionEmail,
} from './utils/pushNotifications';
import {
  connectCreatorGmail,
  disconnectCreatorGmail,
  type GmailSessionState,
  initGmailAuthListener,
} from './utils/gmailNotifier';
import { sendCreatorNotificationViaFormSubmit } from './utils/formSubmitNotifier';
import {
  getInAppAlertsEnabled,
  IN_APP_VISUAL_ALERT_EVENT,
  type InAppVisualAlertPayload,
  triggerInAppVisualAlert,
} from './utils/inAppAlerts';
import {
  clearCloudCollections,
  COLLECTIONS,
  computeReadingProgressPercent,
  deleteDocFromFirestore,
  emailToDocId,
  type PlatformDocData,
  saveDocToFirestore,
  saveReadingState,
  saveUserNotifications,
  saveUserWorkspace,
  setFirestoreErrorSessionEmail,
  subscribeToCollection,
  subscribeToDocument,
  testFirestoreConnection,
  updateDocInFirestore,
  type UserWorkspaceDoc,
} from './utils/firestoreSync';
import {
  getSuspendedRecordLocal,
  loadOfflineState,
  markSuspendedLocal,
  saveOfflineState,
} from './utils/storage';
import {
  getUnsplashBookCoverUrl,
  isPollinationsOrBrokenUrl,
  resolveSafeCoverUrl,
  resolveSafePortraitUrl,
} from './utils/fallbackImages';
import { DEFAULT_QUOTE_CARD_DESIGN } from './utils/quoteCardPresets';

const DEFAULT_CREATOR_EMAIL = 'noctabooks160@gmail.com';
const PRIMARY_CREATOR_EMAILS = new Set([
  DEFAULT_CREATOR_EMAIL,
  'evelincazanda@gmail.com',
  'milagrosmarques6@gmail.com',
]);
const SESSION_EMAIL_KEY = 'noctabooks_session_email_v3';
const MY_REACTIONS_STORAGE_KEY = 'noctabooks_my_chapter_reactions_v1';

function isCreatorEmailMatch(
  email?: string | null,
  configuredCreatorEmail = DEFAULT_CREATOR_EMAIL,
): boolean {
  const clean = (email || '').trim().toLowerCase();
  if (!clean) return false;
  return (
    clean === configuredCreatorEmail.trim().toLowerCase() ||
    PRIMARY_CREATOR_EMAILS.has(clean)
  );
}

const DEFAULT_NOTIFICATION_PREFERENCES = {
  newChapters: true,
  commentsOnOwnWorks: true,
  systemAlerts: true,
};

const GUEST_USER: UserAccount = {
  id: 'usr_guest',
  name: 'Visitante Nocturno/a',
  email: '',
  dob: '',
  acceptedLaws: false,
  acceptedCopyrightDeclaration: false,
  isFounder: false,
  isCreator: false,
  hasAdminDelegation: false,
  hasPlus: false,
  bio: '',
  role: 'Visitante · Registro +18 requerido',
  createdAt: '',
  themePreference: 'obsidiana',
  notificationPreferences: DEFAULT_NOTIFICATION_PREFERENCES,
  referralCode: '',
  referredEmails: [],
};

export default function App() {
  const [activeNav, setActiveNav] = useState<NavSection>('inicio');
  const [exploreSearchQuery, setExploreSearchQuery] = useState('');
  const [sessionEmail, setSessionEmail] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      const saved = window.localStorage.getItem(SESSION_EMAIL_KEY);
      return saved && saved.includes('@') ? saved.trim().toLowerCase() : null;
    } catch {
      return null;
    }
  });
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [user, setUser] = useState<UserAccount>(GUEST_USER);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [suspendedInfo, setSuspendedInfo] = useState<{ law: string; reason: string } | null>(null);
  const [firestoreError, setFirestoreError] = useState<string | null>(null);

  const [novels, setNovels] = useState<Novel[]>(INITIAL_NOVELS);
  const [founders, setFounders] = useState<FounderAuthor[]>(FOUNDER_AUTHORS);
  const [library, setLibrary] = useState<LibraryEntry[]>(INITIAL_LIBRARY);
  const [writingProject, setWritingProject] = useState<WritingProject>(INITIAL_WRITING_PROJECT);
  const [schedule, setSchedule] = useState<ScheduledRelease[]>(INITIAL_SCHEDULE);
  const [liveRooms, setLiveRooms] = useState<LiveRoom[]>(INITIAL_LIVE_ROOMS);
  const [userNotificationsMap, setUserNotificationsMap] = useState<Record<string, AppNotification[]>>({});
  const [creatorNotifications, setCreatorNotifications] = useState<AppNotification[]>(INITIAL_NOTIFICATIONS);
  const [creatorEmail, setCreatorEmail] = useState<string>(DEFAULT_CREATOR_EMAIL);
  const [usersDirectory, setUsersDirectory] = useState<UserAccount[]>(INITIAL_USERS_DIRECTORY);
  const [founderCodes, setFounderCodes] = useState<FounderCode[]>(INITIAL_FOUNDER_CODES);
  const [reports, setReports] = useState<ModerationReport[]>(INITIAL_REPORTS);
  const [platformConfig, setPlatformConfig] = useState<PlatformConfig>(INITIAL_PLATFORM_CONFIG);
  const [awards, setAwards] = useState<AwardCategory[]>(INITIAL_AWARDS);
  const [fanClubPosts, setFanClubPosts] = useState<FanClubPost[]>(INITIAL_FAN_CLUB_POSTS);
  const [highlights, setHighlights] = useState<TextHighlight[]>([]);
  const [downloadedNovelIds, setDownloadedNovelIds] = useState<string[]>([]);
  const [readingProgress, setReadingProgress] = useState<Record<string, number>>({});
  const [reviews, setReviews] = useState<BookReview[]>(INITIAL_REVIEWS);
  const [readingStreak, setReadingStreak] = useState<ReadingStreakState>(INITIAL_READING_STREAK);
  const [bookmarks, setBookmarks] = useState<Record<string, ReadingBookmark>>({});
  const [privateNotes, setPrivateNotes] = useState<Record<string, string>>({});
  const [chapterReactions, setChapterReactions] = useState<ChapterReactionsMap>(
    INITIAL_CHAPTER_REACTIONS,
  );
  const [readingLists, setReadingLists] = useState<ReadingList[]>(INITIAL_READING_LISTS);
  const [followingFounderIds, setFollowingFounderIds] = useState<string[]>([]);
  const [savedQuoteCards, setSavedQuoteCards] = useState<SavedQuoteCard[]>([]);
  const [helpMessages, setHelpMessages] = useState<HelpInboxMessage[]>([]);

  // Active overlays
  const [readerTarget, setReaderTarget] = useState<{ novel: Novel; chapterIdx: number } | null>(null);
  const [studioNovelId, setStudioNovelId] = useState<string | null>(null);
  const [reviewsTargetNovel, setReviewsTargetNovel] = useState<Novel | null>(null);
  const [sharedListTarget, setSharedListTarget] = useState<ReadingList | null>(null);
  const [showNotifications, setShowNotifications] = useState(false);
  const [activeVisualAlert, setActiveVisualAlert] = useState<InAppVisualAlertPayload | null>(null);
  const [showCreatorPanel, setShowCreatorPanel] = useState(false);
  const [creatorPanelInitialTab, setCreatorPanelInitialTab] = useState<'usuarias' | 'avisos'>('usuarias');
  const [showHelpCenter, setShowHelpCenter] = useState(false);
  const [gmailSession, setGmailSession] = useState<GmailSessionState>({
    connected: false,
    email: null,
  });
  const [gmailBusy, setGmailBusy] = useState(false);
  const [gmailStatusMsg, setGmailStatusMsg] = useState<string | null>(null);
  const gmailRelayApprovedRef = React.useRef(false);
  const [reportTarget, setReportTarget] = useState<{
    type: 'chapter' | 'profile' | 'comment';
    id: string;
    title: string;
  } | null>(null);

  const [hydrated, setHydrated] = useState(false);
  const platformLoadedRef = React.useRef(false);
  const launchCleanedRef = React.useRef(false);
  const seededInitialNovelsRef = React.useRef(false);
  const seededPublicDomainRef = React.useRef(false);
  const isRemoteWorkspaceUpdateRef = React.useRef(false);
  const workspaceLoadedForEmailRef = React.useRef<string | null>(null);
  const initialListSlugCheckedRef = React.useRef(false);

  useEffect(() => {
    return initGmailAuthListener((nextState) => {
      setGmailSession(nextState);
      if (!nextState.connected) {
        gmailRelayApprovedRef.current = false;
      }
    });
  }, []);

  useEffect(() => {
    let dismissTimer: number | null = null;
    const onVisualAlert = (evt: Event) => {
      const custom = evt as CustomEvent<InAppVisualAlertPayload>;
      if (!custom.detail) return;
      setActiveVisualAlert(custom.detail);
      if (dismissTimer) {
        window.clearTimeout(dismissTimer);
      }
      dismissTimer = window.setTimeout(() => {
        setActiveVisualAlert(null);
      }, 5500);
    };
    window.addEventListener(IN_APP_VISUAL_ALERT_EVENT, onVisualAlert);
    return () => {
      window.removeEventListener(IN_APP_VISUAL_ALERT_EVENT, onVisualAlert);
      if (dismissTimer) {
        window.clearTimeout(dismissTimer);
      }
    };
  }, []);

  // Boot Firestore connection test + offline-only device state (downloaded books + URL query flags)
  useEffect(() => {
    let active = true;
    testFirestoreConnection().then((res) => {
      if (!active) return;
      if (!res.ok && res.error && !res.error.includes('Missing or insufficient permissions')) {
        setFirestoreError(res.error);
      }
    });

    Promise.all([
      loadOfflineState<string[]>('downloaded_ids', []),
      loadOfflineState<SwPushNotificationRecord[]>(PENDING_SW_PUSH_KEY, []),
    ]).then(([savedDownloaded]) => {
      if (!active) return;
      setDownloadedNovelIds(savedDownloaded);

      const urlParams = new URLSearchParams(window.location.search);
      const refParam = urlParams.get('ref');
      if (refParam && refParam.trim()) {
        setShowAuthModal(true);
      }
      if (urlParams.get('notif') === '1' && sessionEmail) {
        setShowNotifications(true);
      }
      setHydrated(true);
    });

    return () => {
      active = false;
    };
  }, [sessionEmail]);

  // Real-time Firestore onSnapshot subscriptions for shared collections across all devices
  useEffect(() => {
    const onPermErr = (msg: string) => {
      if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('insufficient')) {
        setFirestoreError(
          'Firestore rechazó la lectura/escritura por reglas de seguridad. Revisá las reglas de Firestore en tu proyecto "noctaboos".',
        );
      }
    };

    const unsubPlatform = subscribeToDocument<PlatformDocData>(
      COLLECTIONS.PLATFORM,
      'config',
      (data) => {
        platformLoadedRef.current = true;
        if (data) {
          launchCleanedRef.current = Boolean(data.launchCleaned);
          if (data.config) setPlatformConfig(data.config);
          if (data.creatorEmail) setCreatorEmail(data.creatorEmail.trim().toLowerCase());
        } else {
          saveDocToFirestore(COLLECTIONS.PLATFORM, 'config', {
            config: INITIAL_PLATFORM_CONFIG,
            creatorEmail: DEFAULT_CREATOR_EMAIL,
            launchCleaned: false,
          }).catch(() => {});
        }
      },
      onPermErr,
    );

    const unsubNovels = subscribeToCollection<Novel>(
      COLLECTIONS.NOVELS,
      (items, empty) => {
        if (empty && !launchCleanedRef.current && !seededInitialNovelsRef.current) {
          seededInitialNovelsRef.current = true;
          seededPublicDomainRef.current = true;
          INITIAL_NOVELS.forEach((n) => {
            saveDocToFirestore(COLLECTIONS.NOVELS, n.id, n as unknown as Record<string, unknown>).catch(
              () => {},
            );
          });
          setNovels(INITIAL_NOVELS);
          return;
        }

        const syncOrUpgradeNovel = (novelId: string) => {
          const localNovel = INITIAL_NOVELS.find((n) => n.id === novelId);
          if (!localNovel) return;
          const idx = items.findIndex((i) => i.id === novelId);
          if (idx === -1) {
            saveDocToFirestore(COLLECTIONS.NOVELS, localNovel.id, localNovel as unknown as Record<string, unknown>).catch(() => {});
            items.push(localNovel);
          } else if ((items[idx].chapters?.length ?? 0) !== (localNovel.chapters?.length ?? 0)) {
            saveDocToFirestore(COLLECTIONS.NOVELS, localNovel.id, localNovel as unknown as Record<string, unknown>).catch(() => {});
            items[idx] = localNovel;
          }
        };

        syncOrUpgradeNovel('novel_orgullo_prejuicio');
        syncOrUpgradeNovel('novel_carmilla_pdf');
        syncOrUpgradeNovel('novel_dracula_pdf');
        syncOrUpgradeNovel('novel_cumbres_pdf');
        syncOrUpgradeNovel('novel_frankenstein_pdf');
        syncOrUpgradeNovel('novel_principito_pdf');



        const classicIds = new Set([
          'classic_cumbres_borrascosas',
          'classic_carmilla',
          'classic_dracula',
          'classic_frankenstein',
          'classic_dorian_gray',
        ]);

        const filteredItems = items.filter((item) => {
          if (classicIds.has(item.id)) {
            deleteDocFromFirestore(COLLECTIONS.NOVELS, item.id).catch(() => {});
            return false;
          }
          return true;
        });

        let mergedItems = [...filteredItems];

        INITIAL_NOVELS.forEach((local) => {
          if (!mergedItems.some((m) => m.id === local.id)) {
            mergedItems.push(local);
          }
        });

        const normalized = mergedItems
          .map((n) => {
            const local = INITIAL_NOVELS.find((l) => l.id === n.id);
            const useLocalChapters = Boolean(
              local &&
              (local.chapters?.length ?? 0) > 0 &&
              ((n.chapters?.length ?? 0) === 0 ||
               (n.chapters?.[0]?.paragraphs?.length ?? 0) === 0 ||
               (local.chapters?.length ?? 0) >= (n.chapters?.length ?? 0))
            );
            const chapters = useLocalChapters && local ? local.chapters : (n.chapters ?? []);

            return {
              ...n,
              coverUrl: resolveSafeCoverUrl(n.coverUrl, n.title, n.authorName, n.category),
              characters: (n.characters ?? []).map((ch) => ({
                ...ch,
                portraitUrl: resolveSafePortraitUrl(ch.portraitUrl, ch.attributes, 'frontal'),
                profilePortraitUrl: ch.profilePortraitUrl
                  ? resolveSafePortraitUrl(ch.profilePortraitUrl, ch.attributes, 'perfil')
                  : ch.profilePortraitUrl,
              })),
              relations: n.relations ?? [],
              chapters,
            };
          })
          .sort((a, b) => (b.publishedAt || '').localeCompare(a.publishedAt || ''));

        setNovels(normalized);
        setReaderTarget((prev) => {
          if (!prev) return prev;
          const updated = normalized.find((n) => n.id === prev.novel.id);
          return updated ? { ...prev, novel: updated } : prev;
        });
      },
      onPermErr,
    );

    const unsubLiveRooms = subscribeToCollection<LiveRoom>(
      COLLECTIONS.LIVE_ROOMS,
      (items) => {
        const activeRooms = items
          .filter((r) => r.status !== 'Finalizada')
          .sort((a, b) => (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0));
        setLiveRooms(activeRooms);
      },
      onPermErr,
    );

    const unsubReviews = subscribeToCollection<BookReview>(
      COLLECTIONS.REVIEWS,
      (items) => {
        setReviews(items);
      },
      onPermErr,
    );

    const unsubUsers = subscribeToCollection<UserAccount>(
      COLLECTIONS.USERS,
      (items) => {
        const seenEmails = new Set<string>();
        const synced: UserAccount[] = [];
        for (const u of items) {
          const emailKey = (u.email || '').trim().toLowerCase();
          if (!emailKey || seenEmails.has(emailKey)) continue;
          seenEmails.add(emailKey);
          const isCreatorAccount = isCreatorEmailMatch(emailKey, creatorEmail);
          synced.push({
            ...u,
            email: emailKey,
            isCreator: isCreatorAccount,
            isFounder: isCreatorAccount || Boolean(u.isFounder),
            hasPlus: isCreatorAccount || Boolean(u.hasPlus),
            hasAdminDelegation: isCreatorAccount || Boolean(u.hasAdminDelegation),
            role: isCreatorAccount
              ? 'Creador/a de Noctabooks'
              : u.role === 'Creador/a de Noctabooks'
                ? 'Lector/a y Escritor/a'
                : u.role || 'Lector/a y Escritor/a',
            referralCode: u.referralCode || generateReferralCode(u.name || 'Nocta'),
            referredEmails: u.referredEmails ?? [],
          });
        }
        setUsersDirectory(synced);
      },
      onPermErr,
    );

    const unsubFounders = subscribeToCollection<FounderAuthor>(
      COLLECTIONS.FOUNDERS,
      (items) => {
        setFounders(items);
      },
      onPermErr,
    );

    const unsubReadingLists = subscribeToCollection<ReadingList>(
      COLLECTIONS.READING_LISTS,
      (items) => {
        setReadingLists(items);
        if (!initialListSlugCheckedRef.current && typeof window !== 'undefined') {
          const listSlug = new URLSearchParams(window.location.search).get('lista');
          if (listSlug) {
            const foundList = items.find((l) => l.shareSlug === listSlug && l.isPublic);
            if (foundList) {
              setSharedListTarget(foundList);
              initialListSlugCheckedRef.current = true;
            }
          } else {
            initialListSlugCheckedRef.current = true;
          }
        }
      },
      onPermErr,
    );

    const unsubReports = subscribeToCollection<ModerationReport>(
      COLLECTIONS.REPORTS,
      (items) => {
        setReports(items.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')));
      },
      onPermErr,
    );

    const unsubFounderCodes = subscribeToCollection<FounderCode>(
      COLLECTIONS.FOUNDER_CODES,
      (items) => {
        setFounderCodes(items.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')));
      },
      onPermErr,
    );

    const unsubFanClub = subscribeToCollection<FanClubPost>(
      COLLECTIONS.FAN_CLUB,
      (items) => {
        setFanClubPosts(items);
      },
      onPermErr,
    );

    const unsubAwards = subscribeToCollection<AwardCategory>(
      COLLECTIONS.AWARDS,
      (items) => {
        setAwards(items);
      },
      onPermErr,
    );

    const unsubSchedules = subscribeToCollection<ScheduledRelease>(
      COLLECTIONS.SCHEDULES,
      (items) => {
        setSchedule(items);
      },
      onPermErr,
    );

    const unsubReactions = subscribeToCollection<{
      chapterId: string;
      counts: Record<ChapterReactionKey, number>;
    }>(
      COLLECTIONS.CHAPTER_REACTIONS,
      (items) => {
        let localChoices: Record<string, ChapterReactionKey> = {};
        try {
          const raw = window.localStorage.getItem(MY_REACTIONS_STORAGE_KEY);
          if (raw) localChoices = JSON.parse(raw) as Record<string, ChapterReactionKey>;
        } catch {
          // Ignore parse errors
        }
        const nextMap: ChapterReactionsMap = {};
        for (const item of items) {
          if (!item.chapterId) continue;
          nextMap[item.chapterId] = {
            counts: item.counts ?? {
              destroyed: 0,
              fire: 0,
              shocked: 0,
              next_now: 0,
              love_hate: 0,
            },
            userReaction: localChoices[item.chapterId],
          };
        }
        setChapterReactions(nextMap);
      },
      onPermErr,
    );

    const unsubCreatorNotifs = subscribeToCollection<AppNotification>(
      COLLECTIONS.CREATOR_NOTIFICATIONS,
      (items) => {
        setCreatorNotifications(items);
      },
      onPermErr,
    );

    const unsubHelpMessages = subscribeToCollection<HelpInboxMessage>(
      COLLECTIONS.HELP_MESSAGES,
      (items) => {
        setHelpMessages(
          [...items].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')),
        );
      },
      onPermErr,
    );

    return () => {
      unsubPlatform();
      unsubNovels();
      unsubLiveRooms();
      unsubReviews();
      unsubUsers();
      unsubFounders();
      unsubReadingLists();
      unsubReports();
      unsubFounderCodes();
      unsubFanClub();
      unsubAwards();
      unsubSchedules();
      unsubReactions();
      unsubCreatorNotifs();
      unsubHelpMessages();
    };
  }, [creatorEmail]);

  // Real-time Firestore subscriptions for the explicitly signed-in user's profile, notifications, and workspace
  useEffect(() => {
    setFirestoreErrorSessionEmail(sessionEmail);
    if (!sessionEmail) {
      setIsAuthenticated(false);
      setUser(GUEST_USER);
      setFollowingFounderIds([]);
      setSavedQuoteCards([]);
      workspaceLoadedForEmailRef.current = null;
      return;
    }

    const cleanEmail = sessionEmail.trim().toLowerCase();
    try {
      const rawFollowing = window.localStorage.getItem(`siguiendo_${cleanEmail}`);
      if (rawFollowing) {
        const parsed = JSON.parse(rawFollowing);
        if (Array.isArray(parsed)) {
          setFollowingFounderIds(parsed);
        } else {
          setFollowingFounderIds([]);
        }
      } else {
        setFollowingFounderIds([]);
      }
    } catch {
      setFollowingFounderIds([]);
    }

    const userDocId = emailToDocId(cleanEmail);

    const unsubUser = subscribeToDocument<UserAccount>(
      COLLECTIONS.USERS,
      userDocId,
      (cloudUser) => {
        if (!cloudUser) return;
        if (cloudUser.suspended) {
          markSuspendedLocal(
            cleanEmail,
            'Cuenta cerrada por incumplimiento de las Leyes de Noctabooks.',
            'Leyes de Noctabooks',
          );
          setSuspendedInfo({
            law: 'Leyes de Noctabooks',
            reason: 'Cuenta suspendida permanentemente.',
          });
          setIsAuthenticated(false);
          return;
        }
        const localSusp = getSuspendedRecordLocal(cleanEmail);
        if (localSusp) {
          setSuspendedInfo(localSusp);
        }
        const isCreatorAccount = isCreatorEmailMatch(cleanEmail, creatorEmail);
        const syncedUser: UserAccount = {
          ...cloudUser,
          email: cleanEmail,
          isCreator: isCreatorAccount,
          isFounder: isCreatorAccount || Boolean(cloudUser.isFounder),
          hasPlus: isCreatorAccount || Boolean(cloudUser.hasPlus),
          hasAdminDelegation: isCreatorAccount || Boolean(cloudUser.hasAdminDelegation),
          role: isCreatorAccount
            ? 'Creador/a de Noctabooks'
            : cloudUser.role === 'Creador/a de Noctabooks'
              ? 'Lector/a y Escritor/a'
              : cloudUser.role || 'Lector/a y Escritor/a',
          notificationPreferences: {
            ...DEFAULT_NOTIFICATION_PREFERENCES,
            ...(cloudUser.notificationPreferences ?? {}),
          },
          referralCode: cloudUser.referralCode || generateReferralCode(cloudUser.name || 'Nocta'),
          referredEmails: cloudUser.referredEmails ?? [],
        };
        setUser(syncedUser);
        setIsAuthenticated(true);
        try {
          const emailKey = `siguiendo_${cleanEmail}`;
          const idKey = `siguiendo_${syncedUser.id}`;
          if (!window.localStorage.getItem(emailKey)) {
            const rawById = window.localStorage.getItem(idKey);
            if (rawById) {
              const parsedById = JSON.parse(rawById);
              if (Array.isArray(parsedById)) {
                setFollowingFounderIds(parsedById);
              }
            }
          }
        } catch {
          // ignore
        }
      },
    );

    const unsubUserNotifs = subscribeToDocument<{ items?: AppNotification[] }>(
      COLLECTIONS.USER_NOTIFICATIONS,
      userDocId,
      (docData) => {
        const list = Array.isArray(docData?.items) ? docData.items : [];
        setUserNotificationsMap((prev) => ({
          ...prev,
          [cleanEmail]: list,
        }));
      },
    );

    const unsubWorkspace = subscribeToDocument<UserWorkspaceDoc>(
      COLLECTIONS.USER_WORKSPACES,
      userDocId,
      (ws) => {
        workspaceLoadedForEmailRef.current = cleanEmail;
        if (!ws) return;
        isRemoteWorkspaceUpdateRef.current = true;
        if (Array.isArray(ws.library)) {
          const todayIso = new Date().toISOString().slice(0, 10);
          setLibrary(
            ws.library
              .filter((l): l is LibraryEntry => Boolean(l && typeof l === 'object'))
              .map((l, idx) => ({
                ...l,
                id: typeof l.id === 'string' && l.id ? l.id : `lib_${idx}`,
                title: typeof l.title === 'string' && l.title ? l.title : 'Obra sin título',
                author: typeof l.author === 'string' && l.author ? l.author : 'Autor/a',
                authorColor:
                  typeof l.authorColor === 'string' && l.authorColor.startsWith('#')
                    ? l.authorColor
                    : '#D4AF37',
                rating: Number.isFinite(Number(l.rating)) ? Number(l.rating) : 4.5,
                exactDate:
                  typeof l.exactDate === 'string' && l.exactDate ? l.exactDate : todayIso,
                seriesLabel:
                  typeof l.seriesLabel === 'string' && l.seriesLabel
                    ? l.seriesLabel
                    : 'Autoconclusivo',
                personalNotes: typeof l.personalNotes === 'string' ? l.personalNotes : '',
                coverUrl:
                  l.coverUrl && isPollinationsOrBrokenUrl(l.coverUrl)
                    ? getUnsplashBookCoverUrl(l.title || 'Libro')
                    : l.coverUrl,
              })),
          );
        }
        if (ws.readingStreak && typeof ws.readingStreak === 'object') {
          setReadingStreak({
            ...INITIAL_READING_STREAK,
            ...ws.readingStreak,
            unlockedBadges: Array.isArray(ws.readingStreak.unlockedBadges)
              ? ws.readingStreak.unlockedBadges
              : [],
            dailyMinutes: ws.readingStreak.dailyMinutes ?? {},
            monthlyMinutes: ws.readingStreak.monthlyMinutes ?? {},
          });
        }
        if (ws.bookmarks && typeof ws.bookmarks === 'object') setBookmarks(ws.bookmarks);
        if (ws.privateNotes && typeof ws.privateNotes === 'object') setPrivateNotes(ws.privateNotes);
        if (Array.isArray(ws.highlights)) setHighlights(ws.highlights);
        if (ws.readingProgress && typeof ws.readingProgress === 'object') {
          setReadingProgress(ws.readingProgress);
        }
        if (ws.writingProject && typeof ws.writingProject === 'object') {
          setWritingProject(ws.writingProject);
        }
        if (Array.isArray(ws.followingFounderIds)) {
          setFollowingFounderIds(ws.followingFounderIds);
        }
        if (Array.isArray(ws.savedCards)) {
          setSavedQuoteCards(
            ws.savedCards
              .filter((c): c is SavedQuoteCard => Boolean(c && typeof c === 'object'))
              .map((c, idx) => ({
                ...c,
                id: typeof c.id === 'string' && c.id ? c.id : `qcard_${idx}`,
                design: {
                  ...DEFAULT_QUOTE_CARD_DESIGN,
                  ...(c.design && typeof c.design === 'object' ? c.design : {}),
                },
              })),
          );
        }
        setTimeout(() => {
          isRemoteWorkspaceUpdateRef.current = false;
        }, 50);
      },
    );

    return () => {
      unsubUser();
      unsubUserNotifs();
      unsubWorkspace();
    };
  }, [sessionEmail, creatorEmail]);

  // Register sw-push.js and bridge incoming Service Worker Push messages into Noctabooks' centralized bell
  useEffect(() => {
    if (!hydrated) return;
    registerPushServiceWorker().then(() => {
      if (isAuthenticated && user.email) {
        syncPushSubscriptionEmail(user.email);
      }
    });

    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    const handleSwMessage = (event: MessageEvent) => {
      const data = event.data as
        | { type?: string; notification?: SwPushNotificationRecord }
        | undefined;
      if (!data) return;

      if (data.type === 'NOCTABOOKS_PUSH_RECEIVED' && data.notification) {
        const swNotif = data.notification;
        const targetKey = (
          swNotif.targetEmail ||
          (isAuthenticated && user.email ? user.email : '')
        )
          .trim()
          .toLowerCase();
        const swType = swNotif.type || 'chapter';
        const activePrefs = {
          ...DEFAULT_NOTIFICATION_PREFERENCES,
          ...(user.notificationPreferences ?? {}),
        };
        const allowedForUser =
          targetKey !== user.email.trim().toLowerCase() ||
          (swType === 'chapter'
            ? activePrefs.newChapters
            : swType === 'reply'
              ? activePrefs.commentsOnOwnWorks
              : activePrefs.systemAlerts);
        if (targetKey && allowedForUser) {
          setUserNotificationsMap((prev) => {
            const list = prev[targetKey] ?? [];
            const alreadyPresent = list.some(
              (n) =>
                n.id === swNotif.id ||
                (n.title === swNotif.title && n.detail === swNotif.detail),
            );
            if (alreadyPresent) return prev;
            const nextList = [
              {
                id: swNotif.id,
                type: swType,
                title: swNotif.title,
                detail: swNotif.detail,
                timeAgo: 'Ahora',
                read: false,
              },
              ...list,
            ];
            saveUserNotifications(targetKey, nextList).catch(() => {});
            return {
              ...prev,
              [targetKey]: nextList,
            };
          });
        }
        saveOfflineState(PENDING_SW_PUSH_KEY, []);
      } else if (data.type === 'NOCTABOOKS_PUSH_OPENED') {
        if (isAuthenticated) {
          setShowNotifications(true);
        } else {
          setShowAuthModal(true);
        }
      }
    };

    navigator.serviceWorker.addEventListener('message', handleSwMessage);
    return () => {
      navigator.serviceWorker.removeEventListener('message', handleSwMessage);
    };
  }, [hydrated, isAuthenticated, user.email, user.notificationPreferences]);

  // Persist offline downloaded book IDs locally (strictly for offline-without-internet mode)
  useEffect(() => {
    if (!hydrated) return;
    saveOfflineState('downloaded_ids', downloadedNovelIds);
  }, [downloadedNovelIds, hydrated]);

  // Persist personal workspace (library, streak, bookmarks, notes, highlights, progress, writingProject) to Firestore
  useEffect(() => {
    if (!hydrated || !isAuthenticated || !user.email) return;
    const cleanEmail = user.email.trim().toLowerCase();
    if (workspaceLoadedForEmailRef.current !== cleanEmail) return;
    if (isRemoteWorkspaceUpdateRef.current) return;

    const timer = window.setTimeout(() => {
      saveUserWorkspace(cleanEmail, {
        library,
        readingStreak,
        bookmarks,
        privateNotes,
        highlights,
        readingProgress,
        writingProject,
        followingFounderIds,
        savedCards: savedQuoteCards,
      }).catch(() => {});
    }, 350);

    return () => window.clearTimeout(timer);
  }, [
    hydrated,
    isAuthenticated,
    user.email,
    library,
    readingStreak,
    bookmarks,
    privateNotes,
    highlights,
    readingProgress,
    writingProject,
    followingFounderIds,
    savedQuoteCards,
  ]);

  const isPrimaryCreator =
    isAuthenticated && isCreatorEmailMatch(user.email, creatorEmail);
  const canAccessCreatorPanel =
    isPrimaryCreator || (isAuthenticated && Boolean(user.hasAdminDelegation));

  const handleLogout = () => {
    try {
      window.localStorage.removeItem(SESSION_EMAIL_KEY);
    } catch {
      // ignore
    }
    setFirestoreErrorSessionEmail(null);
    setSessionEmail(null);
    setIsAuthenticated(false);
    setUser(GUEST_USER);
    setLibrary(INITIAL_LIBRARY);
    setReadingStreak(INITIAL_READING_STREAK);
    setBookmarks({});
    setPrivateNotes({});
    setHighlights([]);
    setReadingProgress({});
    setWritingProject(INITIAL_WRITING_PROJECT);
    setFollowingFounderIds([]);
    setSavedQuoteCards([]);
    setReaderTarget(null);
    setStudioNovelId(null);
    setShowCreatorPanel(false);
    setActiveNav('inicio');
  };

  const activeUserEmailKey = isAuthenticated && user.email ? user.email.trim().toLowerCase() : '';
  const notifications: AppNotification[] = activeUserEmailKey
    ? userNotificationsMap[activeUserEmailKey] ?? []
    : [];

  const isNotificationAllowed = useCallback(
    (targetEmail: string, type: AppNotification['type']) => {
      const key = targetEmail.trim().toLowerCase();
      const targetUser =
        key === user.email.trim().toLowerCase()
          ? user
          : usersDirectory.find((u) => u.email.trim().toLowerCase() === key);
      const prefs = {
        ...DEFAULT_NOTIFICATION_PREFERENCES,
        ...(targetUser?.notificationPreferences ?? {}),
      };
      if (type === 'goal') return true;
      if (type === 'chapter') return prefs.newChapters;
      if (type === 'reply') return prefs.commentsOnOwnWorks;
      return prefs.systemAlerts;
    },
    [user, usersDirectory],
  );

  const getNotificationCategoryLabel = (type: AppNotification['type']): string => {
    switch (type) {
      case 'report':
        return 'Denuncia / Moderación';
      case 'help_inbox':
        return 'Pedidos y Propuestas';
      case 'founder_app':
        return 'Postulación Fundador/a';
      case 'new_user':
        return 'Nuevo Registro +18';
      case 'chapter':
        return 'Nuevo Capítulo';
      case 'reply':
        return 'Comentario / Reseña';
      case 'follower':
        return 'Nuevo Seguidor';
      default:
        return 'Aviso de Noctabooks';
    }
  };

  const forwardNotificationToCreatorGmail = useCallback(
    async (
      entry: AppNotification,
      meta?: { senderName?: string; replyToEmail?: string },
    ) => {
      const targetEmail = (gmailSession.email || creatorEmail || DEFAULT_CREATOR_EMAIL)
        .trim()
        .toLowerCase();
      if (!targetEmail || !targetEmail.includes('@')) return false;
      const res = await sendCreatorNotificationViaFormSubmit({
        toEmail: targetEmail,
        title: entry.title,
        detail: entry.detail,
        categoryLabel: getNotificationCategoryLabel(entry.type),
        timeLabel: entry.timeAgo || new Date().toLocaleString('es-AR'),
        senderName: meta?.senderName || 'Noctabooks Plataforma',
        replyToEmail: meta?.replyToEmail || targetEmail,
      });
      if (res.ok) {
        setCreatorNotifications((prev) =>
          prev.map((item) =>
            item.id === entry.id ? { ...item, gmailForwarded: true } : item,
          ),
        );
        updateDocInFirestore(COLLECTIONS.CREATOR_NOTIFICATIONS, entry.id, {
          gmailForwarded: true,
        }).catch(() => {});
        return true;
      }
      if (res.needsActivation && res.error) {
        setGmailStatusMsg(res.error);
      }
      return false;
    },
    [creatorEmail, gmailSession.email],
  );

  // Handlers
  const enqueueNotificationForEmail = useCallback(
    (
      targetEmail: string,
      n: Omit<AppNotification, 'id' | 'timeAgo' | 'read'>,
      options?: { fromCreatorAlert?: boolean },
    ) => {
      const key = targetEmail.trim().toLowerCase();
      if (!key) return;
      if (!isNotificationAllowed(key, n.type)) return;
      const entry: AppNotification = {
        ...n,
        id: `not_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        timeAgo: 'Ahora',
        read: false,
        createdAtMs: Date.now(),
      };
      setUserNotificationsMap((prev) => {
        const nextList = [entry, ...(prev[key] ?? [])];
        saveUserNotifications(key, nextList).catch(() => {});
        return {
          ...prev,
          [key]: nextList,
        };
      });
      if (
        getInAppAlertsEnabled() &&
        key === (user.email || '').trim().toLowerCase()
      ) {
        triggerInAppVisualAlert({
          title: entry.title,
          detail: entry.detail,
          type: entry.type,
          playSound: true,
        });
      }
      if (!options?.fromCreatorAlert && isCreatorEmailMatch(key, creatorEmail)) {
        forwardNotificationToCreatorGmail(entry).catch(() => {});
      }
    },
    [creatorEmail, forwardNotificationToCreatorGmail, isNotificationAllowed, user.email],
  );

  const pushNotification = (n: Omit<AppNotification, 'id' | 'timeAgo' | 'read'>) => {
    if (!user.email) return;
    enqueueNotificationForEmail(user.email, n);
  };

  const pushCreatorAlert = (
    n: Omit<AppNotification, 'id' | 'timeAgo' | 'read'>,
    options?: { skipCreatorBell?: boolean; senderName?: string; replyToEmail?: string },
  ) => {
    const entry: AppNotification = {
      ...n,
      id: `cr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      timeAgo: 'Ahora',
      read: false,
      gmailForwarded: false,
      createdAtMs: Date.now(),
    };
    setCreatorNotifications((prev) => [entry, ...prev]);
    saveDocToFirestore(
      COLLECTIONS.CREATOR_NOTIFICATIONS,
      entry.id,
      entry as unknown as Record<string, unknown>,
    ).catch(() => {});
    if (!options?.skipCreatorBell) {
      enqueueNotificationForEmail(creatorEmail, n, { fromCreatorAlert: true });
    }
    forwardNotificationToCreatorGmail(entry, {
      senderName: options?.senderName || (isAuthenticated ? user.name : undefined),
      replyToEmail: options?.replyToEmail || (isAuthenticated ? user.email : undefined),
    }).catch(() => {});
    dispatchWebPushAlert({
      title: n.title,
      body: n.detail,
      targetAudience: 'creator',
      actorEmail: user.email || undefined,
      type: n.type,
      critical: n.type === 'report' || n.type === 'founder_app',
      notificationId: entry.id,
    });
  };

  const handleConnectCreatorGmail = async () => {
    setGmailBusy(true);
    setGmailStatusMsg(null);
    try {
      const hint = user.email && isCreatorEmailMatch(user.email, creatorEmail) ? user.email : creatorEmail;
      const connected = await connectCreatorGmail(hint);
      gmailRelayApprovedRef.current = true;
      setGmailSession({ connected: true, email: connected.email });
      setGmailStatusMsg(
        `Gmail conectado (${connected.email}). A partir de ahora todas las notificaciones se envían automáticamente vía FormSubmit.`,
      );
    } catch (err) {
      setGmailStatusMsg(
        err instanceof Error
          ? err.message
          : 'No se pudo completar la conexión con Google Gmail.',
      );
    } finally {
      setGmailBusy(false);
    }
  };

  const handleDisconnectCreatorGmail = async () => {
    setGmailBusy(true);
    gmailRelayApprovedRef.current = false;
    await disconnectCreatorGmail();
    setGmailSession({ connected: false, email: null });
    setGmailStatusMsg('Sesión de cuenta secundaria cerrada. FormSubmit sigue activo para tu Gmail de Creadora.');
    setGmailBusy(false);
  };

  const handleSendPendingNotificationsToGmail = async () => {
    const pending = creatorNotifications.filter((n) => !n.gmailForwarded);
    if (pending.length === 0) {
      setGmailStatusMsg('No tenés notificaciones pendientes por enviar a Gmail.');
      return;
    }
    setGmailBusy(true);
    setGmailStatusMsg(null);
    let sent = 0;
    let activationMsg: string | null = null;
    for (const item of pending.slice(0, 25)) {
      const targetEmail = (gmailSession.email || creatorEmail || DEFAULT_CREATOR_EMAIL)
        .trim()
        .toLowerCase();
      const res = await sendCreatorNotificationViaFormSubmit({
        toEmail: targetEmail,
        title: item.title,
        detail: item.detail,
        categoryLabel: getNotificationCategoryLabel(item.type),
        timeLabel: item.timeAgo || new Date().toLocaleString('es-AR'),
      });
      if (res.ok) {
        sent++;
        setCreatorNotifications((prev) =>
          prev.map((n) => (n.id === item.id ? { ...n, gmailForwarded: true } : n)),
        );
        updateDocInFirestore(COLLECTIONS.CREATOR_NOTIFICATIONS, item.id, {
          gmailForwarded: true,
        }).catch(() => {});
      } else if (res.needsActivation && res.error) {
        activationMsg = res.error;
        break;
      }
    }
    setGmailBusy(false);
    setGmailStatusMsg(
      activationMsg
        ? activationMsg
        : sent > 0
          ? `Se enviaron ${sent} notificación(es) pendiente(s) a ${gmailSession.email || creatorEmail} vía FormSubmit.`
          : 'No se pudieron enviar las notificaciones pendientes. Intentá nuevamente en unos segundos.',
    );
  };

  const handleSendTestNotificationToGmail = async () => {
    setGmailBusy(true);
    setGmailStatusMsg(null);
    const targetEmail = (gmailSession.email || creatorEmail || DEFAULT_CREATOR_EMAIL)
      .trim()
      .toLowerCase();
    const res = await sendCreatorNotificationViaFormSubmit({
      toEmail: targetEmail,
      title: 'Prueba de notificaciones de Noctabooks (FormSubmit)',
      detail:
        'Tu Gmail de Creadora está configurado sin claves ni SMTP. Cada nuevo registro, novela o capítulo, denuncia y mensaje de Pedidos y Propuestas llegará automáticamente a esta casilla.',
      categoryLabel: 'Verificación de Gmail',
      timeLabel: new Date().toLocaleString('es-AR'),
      senderName: 'Noctabooks Creadora',
      replyToEmail: targetEmail,
    });
    setGmailBusy(false);
    if (res.ok) {
      setGmailStatusMsg(`Correo de prueba enviado a ${targetEmail} vía FormSubmit ✓`);
    } else {
      setGmailStatusMsg(res.error || 'No se pudo enviar el correo de prueba.');
    }
  };

  const persistReadingState = useCallback(
    (targetNovel: Novel, chapterIndex: number, paragraphIndex?: number) => {
      if (!isAuthenticated || !user.email || targetNovel.chapters.length === 0) return;
      const clampedIdx = Math.max(0, Math.min(chapterIndex, targetNovel.chapters.length - 1));
      const ch = targetNovel.chapters[clampedIdx];
      if (!ch) return;
      const nowMs = Date.now();
      const progressPercent = computeReadingProgressPercent(
        clampedIdx,
        targetNovel.chapters.length,
        paragraphIndex,
        ch.paragraphs.length,
      );
      saveReadingState({
        userEmail: user.email,
        novelId: targetNovel.id,
        novelTitle: targetNovel.title,
        authorName: targetNovel.authorName,
        coverUrl: targetNovel.coverUrl,
        chapterIndex: clampedIdx,
        chapterNumber: ch.number,
        chapterTitle: ch.title,
        totalChapters: targetNovel.chapters.length,
        paragraphIndex,
        progressPercent,
        lastReadAt: new Date(nowMs).toLocaleString('es-AR', {
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        }),
        lastReadAtMs: nowMs,
      }).catch(() => {});
    },
    [isAuthenticated, user.email],
  );

  const handleSaveBookmark = useCallback(
    (bm: ReadingBookmark) => {
      setBookmarks((prev) => ({ ...prev, [bm.novelId]: bm }));
      const targetNovel =
        readerTarget?.novel.id === bm.novelId
          ? readerTarget.novel
          : novels.find((n) => n.id === bm.novelId);
      if (targetNovel) {
        persistReadingState(targetNovel, bm.chapterIndex, bm.paragraphIndex);
      }
    },
    [novels, persistReadingState, readerTarget],
  );

  const handleUpdatePrivateNote = useCallback((novelId: string, text: string) => {
    setPrivateNotes((prev) => ({ ...prev, [novelId]: text }));
  }, []);

  const handleRecordReadingMinutes = useCallback((minutes: number, isMidnight: boolean) => {
    const today = new Date().toISOString().slice(0, 10);
    const monthKey = today.slice(0, 7);
    setReadingStreak((prev) => {
      let nextNights = prev.consecutiveNights;
      if (prev.lastReadDate !== today) {
        const lastMs = Date.parse(`${prev.lastReadDate}T00:00:00Z`);
        const todayMs = Date.parse(`${today}T00:00:00Z`);
        const diffDays = Number.isFinite(lastMs) ? Math.round((todayMs - lastMs) / 86400000) : 0;
        nextNights = diffDays === 1 ? prev.consecutiveNights + 1 : 1;
      }
      const nextMidnight = prev.midnightMinutes + (isMidnight ? minutes : 0);
      const nextTotal = prev.totalReadingMinutes + minutes;
      const nextDaily = {
        ...(prev.dailyMinutes ?? {}),
        [today]: (prev.dailyMinutes?.[today] ?? 0) + minutes,
      };
      const nextMonthly = {
        ...(prev.monthlyMinutes ?? {}),
        [monthKey]: (prev.monthlyMinutes?.[monthKey] ?? 0) + minutes,
      };
      const badgeSet = new Set(prev.unlockedBadges);
      if (nextMidnight >= 60) badgeSet.add('Búho de Medianoche');
      if (nextNights >= 7) badgeSet.add('Centinela Nocturno/a');
      if (nextNights >= 14) badgeSet.add('Llama de Obsidiana');
      return {
        consecutiveNights: nextNights,
        lastReadDate: today,
        midnightMinutes: nextMidnight,
        totalReadingMinutes: nextTotal,
        unlockedBadges: Array.from(badgeSet),
        dailyMinutes: nextDaily,
        monthlyMinutes: nextMonthly,
      };
    });
  }, []);

  const handleUpdateReadingGoal = useCallback(
    (nextGoal: ReadingGoal) => {
      const today = new Date().toISOString().slice(0, 10);
      const monthKey = today.slice(0, 7);
      const currentMinutes =
        nextGoal.period === 'daily'
          ? readingStreak.dailyMinutes?.[today] ?? 0
          : readingStreak.monthlyMinutes?.[monthKey] ??
            (readingStreak.lastReadDate?.startsWith(monthKey)
              ? readingStreak.totalReadingMinutes
              : 0);

      const sanitizedGoal: ReadingGoal = {
        period: nextGoal.period,
        targetMinutes: nextGoal.targetMinutes,
        lastCelebratedPeriodKey:
          currentMinutes < nextGoal.targetMinutes
            ? undefined
            : nextGoal.lastCelebratedPeriodKey,
      };

      setUser((prev) => {
        const updated = { ...prev, readingGoal: sanitizedGoal };
        if (updated.email) {
          saveDocToFirestore(
            COLLECTIONS.USERS,
            emailToDocId(updated.email),
            updated as unknown as Record<string, unknown>,
          ).catch(() => {});
        }
        return updated;
      });
    },
    [
      readingStreak.dailyMinutes,
      readingStreak.lastReadDate,
      readingStreak.monthlyMinutes,
      readingStreak.totalReadingMinutes,
    ],
  );

  // Send a congratulatory notification when the user's daily or monthly reading minute goal is reached
  useEffect(() => {
    if (!hydrated || !isAuthenticated || !user.email) return;
    const goal = user.readingGoal ?? { period: 'daily' as const, targetMinutes: 30 };
    if (goal.targetMinutes <= 0) return;

    const today = new Date().toISOString().slice(0, 10);
    const monthKey = today.slice(0, 7);
    const periodKey = goal.period === 'daily' ? today : monthKey;
    const currentMinutes =
      goal.period === 'daily'
        ? readingStreak.dailyMinutes?.[today] ?? 0
        : readingStreak.monthlyMinutes?.[monthKey] ??
          (readingStreak.lastReadDate?.startsWith(monthKey)
            ? readingStreak.totalReadingMinutes
            : 0);

    if (currentMinutes >= goal.targetMinutes && goal.lastCelebratedPeriodKey !== periodKey) {
      const celebratedGoal: ReadingGoal = {
        ...goal,
        lastCelebratedPeriodKey: periodKey,
      };
      setUser((prev) => {
        const updated = { ...prev, readingGoal: celebratedGoal };
        if (updated.email) {
          saveDocToFirestore(
            COLLECTIONS.USERS,
            emailToDocId(updated.email),
            updated as unknown as Record<string, unknown>,
          ).catch(() => {});
        }
        return updated;
      });
      enqueueNotificationForEmail(user.email, {
        type: 'goal',
        title:
          goal.period === 'daily'
            ? '¡Felicitaciones! Meta diaria de lectura cumplida'
            : '¡Felicitaciones! Meta mensual de lectura cumplida',
        detail: `Alcanzaste ${currentMinutes} minutos de tu objetivo de ${goal.targetMinutes} min (${goal.period === 'daily' ? 'hoy' : 'este mes'}). ¡Seguí disfrutando de tus noches de lectura!`,
      });
    }
  }, [
    hydrated,
    isAuthenticated,
    user.email,
    user.readingGoal,
    readingStreak.dailyMinutes,
    readingStreak.monthlyMinutes,
    readingStreak.lastReadDate,
    readingStreak.totalReadingMinutes,
    enqueueNotificationForEmail,
  ]);

  const handleAddReview = (newReview: Omit<BookReview, 'id' | 'createdAt'>) => {
    const created: BookReview = {
      ...newReview,
      id: `rev_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      createdAt: 'Ahora',
    };
    const updatedList = [created, ...reviews];
    setReviews(updatedList);
    saveDocToFirestore(
      COLLECTIONS.REVIEWS,
      created.id,
      created as unknown as Record<string, unknown>,
    ).catch(() => {});
    const novelReviews = updatedList.filter((r) => r.novelId === newReview.novelId);
    if (novelReviews.length > 0) {
      const avg =
        Math.round(
          (novelReviews.reduce((acc, r) => acc + r.rating, 0) / novelReviews.length) * 10,
        ) / 10;
      setNovels((nPrev) =>
        nPrev.map((n) => (n.id === newReview.novelId ? { ...n, rating: avg } : n)),
      );
      updateDocInFirestore(COLLECTIONS.NOVELS, newReview.novelId, { rating: avg }).catch(() => {});
    }
  };

  const handleOpenReader = (novelId: string, chapterIdx?: number) => {
    if (!isAuthenticated) {
      setShowAuthModal(true);
      return;
    }
    const found = novels.find((n) => n.id === novelId);
    if (!found) return;
    if (found.copyrightHidden && !canAccessCreatorPanel) {
      pushNotification({
        type: 'report',
        title: 'Obra en revisión por copyright',
        detail: `"${found.title}" fue ocultada preventivamente hasta que el/la Creador/a verifique la denuncia de derechos de autor.`,
      });
      return;
    }
    const savedChapterIdx = bookmarks[novelId]?.chapterIndex ?? 0;
    const resolvedIdx = Math.min(chapterIdx ?? savedChapterIdx, Math.max(0, found.chapters.length - 1));
    setReaderTarget({ novel: found, chapterIdx: resolvedIdx });
  };

  const handleOpenLibraryEntryInReader = (entry: LibraryEntry) => {
    if (!isAuthenticated) {
      setShowAuthModal(true);
      return;
    }
    if (entry.novelId) {
      handleOpenReader(entry.novelId);
      return;
    }
    if (entry.importedChapters && entry.importedChapters.length > 0) {
      const tempNovel: Novel = {
        id: entry.id,
        title: entry.title,
        authorId: 'local_file',
        authorName: entry.author,
        authorIsFounder: false,
        category: 'Misterio',
        isAdult: false,
        synopsis: entry.personalNotes,
        coverUrl: resolveSafeCoverUrl(entry.coverUrl, entry.title, entry.author),
        rating: entry.rating,
        readsCount: 1,
        publishedAt: entry.exactDate,
        chapters: entry.importedChapters,
        characters: [],
        relations: [],
      };
      const savedIdx = Math.min(
        bookmarks[entry.id]?.chapterIndex ?? 0,
        Math.max(0, entry.importedChapters.length - 1),
      );
      setReaderTarget({ novel: tempNovel, chapterIdx: savedIdx });
    }
  };

  const handleDownloadOffline = (novel: Novel) => {
    if (!isAuthenticated) {
      setShowAuthModal(true);
      return;
    }
    setDownloadedNovelIds((prev) => (prev.includes(novel.id) ? prev : [...prev, novel.id]));
    saveOfflineState(`offline_novel_${novel.id}`, novel);
    pushNotification({
      type: 'chapter',
      title: 'Descarga offline completada',
      detail: `"${novel.title}" está guardada en tu dispositivo para leer sin conexión.`,
    });
  };

  const handleAddHighlight = (hl: TextHighlight) => {
    setHighlights((prev) => [...prev, hl]);
  };

  const handleToggleChapterReaction = useCallback(
    (chapterId: string, reactionKey: ChapterReactionKey) => {
      setChapterReactions((prev) => {
        const current = prev[chapterId] ?? {
          counts: { destroyed: 0, fire: 0, shocked: 0, next_now: 0, love_hate: 0 },
        };
        const prevChoice = current.userReaction;
        const nextCounts = { ...current.counts };

        let nextChoice: ChapterReactionKey | undefined;
        if (prevChoice === reactionKey) {
          nextCounts[reactionKey] = Math.max(0, (nextCounts[reactionKey] ?? 0) - 1);
          nextChoice = undefined;
        } else {
          if (prevChoice) {
            nextCounts[prevChoice] = Math.max(0, (nextCounts[prevChoice] ?? 0) - 1);
          }
          nextCounts[reactionKey] = (nextCounts[reactionKey] ?? 0) + 1;
          nextChoice = reactionKey;
        }

        try {
          const raw = window.localStorage.getItem(MY_REACTIONS_STORAGE_KEY);
          const localChoices = raw ? (JSON.parse(raw) as Record<string, ChapterReactionKey>) : {};
          if (nextChoice) {
            localChoices[chapterId] = nextChoice;
          } else {
            delete localChoices[chapterId];
          }
          window.localStorage.setItem(MY_REACTIONS_STORAGE_KEY, JSON.stringify(localChoices));
        } catch {
          // ignore
        }

        saveDocToFirestore(COLLECTIONS.CHAPTER_REACTIONS, chapterId, {
          chapterId,
          counts: nextCounts,
        }).catch(() => {});

        return {
          ...prev,
          [chapterId]: { counts: nextCounts, userReaction: nextChoice },
        };
      });
    },
    [],
  );

  const handleCreateReadingList = (
    input: Omit<ReadingList, 'id' | 'shareSlug' | 'likesCount' | 'createdAt'>,
  ) => {
    const baseSlug = input.title
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    const created: ReadingList = {
      ...input,
      id: `list_${Date.now()}`,
      shareSlug: `${baseSlug || 'estanteria'}-${Math.random().toString(36).slice(2, 6)}`,
      likesCount: 1,
      likedByMe: true,
      createdAt: new Date().toISOString().slice(0, 10),
    };
    setReadingLists((prev) => [created, ...prev]);
    saveDocToFirestore(
      COLLECTIONS.READING_LISTS,
      created.id,
      created as unknown as Record<string, unknown>,
    ).catch(() => {});
  };

  const handleToggleLikeReadingList = (listId: string) => {
    setReadingLists((prev) =>
      prev.map((l) => {
        if (l.id !== listId) return l;
        const nextLiked = !l.likedByMe;
        const updatedList = {
          ...l,
          likedByMe: nextLiked,
          likesCount: nextLiked ? l.likesCount + 1 : Math.max(0, l.likesCount - 1),
        };
        updateDocInFirestore(COLLECTIONS.READING_LISTS, listId, {
          likesCount: updatedList.likesCount,
        }).catch(() => {});
        return updatedList;
      }),
    );
    setSharedListTarget((prev) => {
      if (!prev || prev.id !== listId) return prev;
      const nextLiked = !prev.likedByMe;
      return {
        ...prev,
        likedByMe: nextLiked,
        likesCount: nextLiked ? prev.likesCount + 1 : Math.max(0, prev.likesCount - 1),
      };
    });
  };

  const handleAddComment = (
    novelId: string,
    chapterId: string,
    paragraphIndex: number,
    text: string,
    quoteSnippet?: string,
    isSpoilerOrReread?: boolean,
  ) => {
    const newComment = {
      id: `com_${Date.now()}`,
      paragraphIndex,
      authorName: user.name,
      text,
      quoteSnippet,
      isSpoilerOrReread,
      createdAt: 'Ahora',
    };
    const applyComment = (n: Novel): Novel =>
      n.id !== novelId
        ? n
        : {
            ...n,
            chapters: n.chapters.map((c) =>
              c.id === chapterId ? { ...c, comments: [...c.comments, newComment] } : c,
            ),
          };
    setNovels((prev) =>
      prev.map((n) => {
        if (n.id !== novelId) return n;
        const updatedNovel = applyComment(n);
        saveDocToFirestore(
          COLLECTIONS.NOVELS,
          novelId,
          updatedNovel as unknown as Record<string, unknown>,
        ).catch(() => {});
        return updatedNovel;
      }),
    );
    setReaderTarget((prev) =>
      prev && prev.novel.id === novelId ? { ...prev, novel: applyComment(prev.novel) } : prev,
    );

    const commentedNovel = novels.find((n) => n.id === novelId);
    if (commentedNovel) {
      const targetChapter = commentedNovel.chapters.find((c) => c.id === chapterId);
      const authorAccount = usersDirectory.find(
        (u) =>
          u.id === commentedNovel.authorId ||
          u.name.trim().toLowerCase() === commentedNovel.authorName.trim().toLowerCase(),
      );
      const recipientEmails = new Set<string>();
      if (authorAccount?.email) recipientEmails.add(authorAccount.email.trim().toLowerCase());
      if (commentedNovel.coAuthorEmail) {
        recipientEmails.add(commentedNovel.coAuthorEmail.trim().toLowerCase());
      }
      recipientEmails.forEach((recipient) => {
        if (recipient !== user.email.trim().toLowerCase()) {
          enqueueNotificationForEmail(recipient, {
            type: 'reply',
            title: `Nuevo comentario en "${commentedNovel.title}"`,
            detail: `${user.name} comentó en ${targetChapter?.title || 'un capítulo'}: "${text.slice(0, 90)}"`,
          });
        }
      });
    }
  };

  const handleVotePoll = (novelId: string, chapterId: string, optionId: string) => {
    const applyVote = (n: Novel): Novel =>
      n.id !== novelId
        ? n
        : {
            ...n,
            chapters: n.chapters.map((c) => {
              if (c.id !== chapterId || !c.poll) return c;
              if (c.poll.userVotedOptionId) return c;
              return {
                ...c,
                poll: {
                  ...c.poll,
                  userVotedOptionId: optionId,
                  options: c.poll.options.map((o) =>
                    o.id === optionId ? { ...o, votes: o.votes + 1 } : o,
                  ),
                },
              };
            }),
          };
    setNovels((prev) =>
      prev.map((n) => {
        if (n.id !== novelId) return n;
        const updatedNovel = applyVote(n);
        saveDocToFirestore(
          COLLECTIONS.NOVELS,
          novelId,
          updatedNovel as unknown as Record<string, unknown>,
        ).catch(() => {});
        return updatedNovel;
      }),
    );
    setReaderTarget((prev) =>
      prev && prev.novel.id === novelId ? { ...prev, novel: applyVote(prev.novel) } : prev,
    );
  };

  const handleAddCharacter = (
    novelId: string,
    char: CharacterProfile,
    relation?: CharacterRelation,
  ) => {
    setNovels((prev) =>
      prev.map((n) => {
        if (n.id !== novelId) return n;
        const updatedNovel: Novel = {
          ...n,
          characters: [...n.characters, char],
          relations: relation ? [...n.relations, relation] : n.relations,
        };
        saveDocToFirestore(
          COLLECTIONS.NOVELS,
          novelId,
          updatedNovel as unknown as Record<string, unknown>,
        ).catch(() => {});
        return updatedNovel;
      }),
    );
  };

  const handleAddRelation = (novelId: string, rel: CharacterRelation) => {
    setNovels((prev) =>
      prev.map((n) => {
        if (n.id !== novelId) return n;
        const updatedNovel: Novel = { ...n, relations: [...n.relations, rel] };
        saveDocToFirestore(
          COLLECTIONS.NOVELS,
          novelId,
          updatedNovel as unknown as Record<string, unknown>,
        ).catch(() => {});
        return updatedNovel;
      }),
    );
  };

  const handleUpdateCharacterPortraits = (
    novelId: string,
    characterId: string,
    frontalUrl?: string,
    profileUrl?: string,
  ) => {
    setNovels((prev) =>
      prev.map((n) => {
        if (n.id !== novelId) return n;
        const updatedNovel: Novel = {
          ...n,
          characters: n.characters.map((c) =>
            c.id === characterId
              ? {
                  ...c,
                  portraitUrl: frontalUrl ?? c.portraitUrl,
                  profilePortraitUrl: profileUrl ?? c.profilePortraitUrl,
                }
              : c,
          ),
        };
        saveDocToFirestore(
          COLLECTIONS.NOVELS,
          novelId,
          updatedNovel as unknown as Record<string, unknown>,
        ).catch(() => {});
        return updatedNovel;
      }),
    );
  };

  const handlePublishChapter = (
    novelTitle: string,
    chapterTitle: string,
    content: string,
    category: Exclude<NovelCategory, 'Todas'>,
    extras?: {
      soundtrack?: string;
      sceneDivider?: SceneDividerStyle;
      tropes?: string[];
      triggerWarnings?: string[];
      coAuthorName?: string;
      coAuthorEmail?: string;
    },
  ) => {
    const paragraphs = content
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);
    const wordCount = content.trim().split(/\s+/).filter(Boolean).length;

    setNovels((prev) => {
      const existing = prev.find((n) => n.title.toLowerCase() === novelTitle.toLowerCase());
      if (existing) {
        const nextNum = existing.chapters.length + 1;
        const updatedNovel: Novel = {
          ...existing,
          tropes: extras?.tropes && extras.tropes.length > 0 ? extras.tropes : existing.tropes,
          triggerWarnings:
            extras?.triggerWarnings && extras.triggerWarnings.length > 0
              ? extras.triggerWarnings
              : existing.triggerWarnings,
          sceneDivider: extras?.sceneDivider ?? existing.sceneDivider,
          coAuthorName: extras?.coAuthorName ?? existing.coAuthorName,
          coAuthorEmail: extras?.coAuthorEmail ?? existing.coAuthorEmail,
          chapters: [
            ...existing.chapters,
            {
              id: `ch_${Date.now()}`,
              number: nextNum,
              title: chapterTitle,
              paragraphs: paragraphs.length > 0 ? paragraphs : [content],
              publishedAt: new Date().toISOString().slice(0, 10),
              wordCount,
              reads: 1,
              soundtrack: extras?.soundtrack,
              sceneDivider: extras?.sceneDivider,
              comments: [],
            },
          ],
        };
        saveDocToFirestore(
          COLLECTIONS.NOVELS,
          updatedNovel.id,
          updatedNovel as unknown as Record<string, unknown>,
        ).catch(() => {});
        return prev.map((n) => (n.id === existing.id ? updatedNovel : n));
      }
      const createdNovel: Novel = {
        id: `novel_${Date.now()}`,
        title: novelTitle,
        authorId: user.id,
        authorName: user.name,
        authorIsFounder: user.isFounder,
        coAuthorName: extras?.coAuthorName,
        coAuthorEmail: extras?.coAuthorEmail,
        category,
        isAdult: category === '+18' || category === 'Dark Romance',
        tropes: extras?.tropes ?? writingProject.tropes,
        triggerWarnings: extras?.triggerWarnings ?? writingProject.triggerWarnings,
        sceneDivider: extras?.sceneDivider ?? writingProject.sceneDivider ?? 'luna',
        synopsis: paragraphs[0]?.slice(0, 220) || 'Nueva obra estrenada en Noctabooks.',
        coverUrl: getUnsplashBookCoverUrl(novelTitle, category),
        rating: 5.0,
        readsCount: 1,
        publishedAt: new Date().toISOString().slice(0, 10),
        chapters: [
          {
            id: `ch_${Date.now()}`,
            number: 1,
            title: chapterTitle,
            paragraphs: paragraphs.length > 0 ? paragraphs : [content],
            publishedAt: new Date().toISOString().slice(0, 10),
            wordCount,
            reads: 1,
            soundtrack: extras?.soundtrack,
            sceneDivider: extras?.sceneDivider ?? writingProject.sceneDivider,
            comments: [],
          },
        ],
        characters: [],
        relations: [],
        glossary: writingProject.glossary.map((g) => ({
          id: g.id,
          term: g.term,
          category: g.category,
          definition: g.description,
        })),
      };
      saveDocToFirestore(
        COLLECTIONS.NOVELS,
        createdNovel.id,
        createdNovel as unknown as Record<string, unknown>,
      ).catch(() => {});
      return [createdNovel, ...prev];
    });

    pushNotification({
      type: 'chapter',
      title: `Capítulo publicado: ${chapterTitle}`,
      detail: `Publicaste "${chapterTitle}" en "${novelTitle}" (${category}).`,
    });

    if (
      extras?.coAuthorEmail &&
      extras.coAuthorEmail.trim().toLowerCase() !== user.email.trim().toLowerCase()
    ) {
      const coTitle = `Nuevo capítulo en coautoría: ${chapterTitle}`;
      const coDetail = `${user.name} publicó "${chapterTitle}" en "${novelTitle}" (${category}).`;
      enqueueNotificationForEmail(extras.coAuthorEmail, {
        type: 'chapter',
        title: coTitle,
        detail: coDetail,
      });
      dispatchWebPushAlert({
        title: coTitle,
        body: coDetail,
        targetAudience: 'user',
        targetEmail: extras.coAuthorEmail,
        type: 'chapter',
        critical: false,
      });
    }

    if (isPrimaryCreator) {
      dispatchWebPushAlert({
        title: `Nuevo capítulo en ${novelTitle}`,
        body: `${user.name} publicó "${chapterTitle}" en Noctabooks.`,
        targetAudience: 'all',
        actorEmail: user.email,
        type: 'chapter',
      });
    }

    pushCreatorAlert(
      {
        type: 'chapter',
        title: 'Nueva obra o capítulo publicado',
        detail: `${user.name}${extras?.coAuthorName ? ` & ${extras.coAuthorName}` : ''} publicó "${chapterTitle}" en "${novelTitle}" (${category}).`,
      },
      { senderName: user.name, replyToEmail: user.email },
    );
  };

  const handleAccountSuspended = (law: string, reason: string) => {
    markSuspendedLocal(user.email, reason, law);
    if (user.email) {
      updateDocInFirestore(COLLECTIONS.USERS, emailToDocId(user.email), { suspended: true }).catch(
        () => {},
      );
    }
    setSuspendedInfo({ law, reason });
    pushCreatorAlert({
      type: 'report',
      title: 'Suspensión automática por Moderación IA',
      detail: `Cuenta de ${user.name} bloqueada por incumplir ${law}.`,
    });
  };

  const handleReportSubmitted = (
    targetType: 'chapter' | 'profile' | 'comment',
    targetId: string,
    title: string,
    reason: string,
  ) => {
    const newRep: ModerationReport = {
      id: `rep_${Date.now()}`,
      targetType,
      targetId,
      targetTitle: title,
      reporterEmail: user.email,
      reason,
      createdAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
      status: 'Pendiente',
    };
    setReports((prev) => [newRep, ...prev]);
    saveDocToFirestore(
      COLLECTIONS.REPORTS,
      newRep.id,
      newRep as unknown as Record<string, unknown>,
    ).catch(() => {});

    const lowerReason = reason.toLowerCase();
    const isCopyrightInfringement =
      targetType !== 'comment' &&
      (lowerReason.includes('copyright') ||
        lowerReason.includes('pirateada') ||
        lowerReason.includes('plagio') ||
        lowerReason.includes('copiada'));

    if (isCopyrightInfringement) {
      setNovels((prev) =>
        prev.map((n) => {
          const matchesNovel =
            n.id === targetId || n.chapters.some((c) => c.id === targetId);
          if (!matchesNovel) return n;
          const updatedNovel: Novel = {
            ...n,
            copyrightHidden: true,
            copyrightReportReason: reason,
          };
          saveDocToFirestore(
            COLLECTIONS.NOVELS,
            updatedNovel.id,
            updatedNovel as unknown as Record<string, unknown>,
          ).catch(() => {});
          return updatedNovel;
        }),
      );
    }

    // Identify target author account so she receives the real report notification in her bell
    let targetAuthorEmail: string | null = null;
    if (targetType === 'chapter') {
      const targetNovel = novels.find(
        (n) => n.id === targetId || n.chapters.some((c) => c.id === targetId),
      );
      if (targetNovel) {
        const matchedAuthor = usersDirectory.find(
          (u) =>
            u.id === targetNovel.authorId ||
            u.name.toLowerCase() === targetNovel.authorName.toLowerCase(),
        );
        if (matchedAuthor?.email) {
          targetAuthorEmail = matchedAuthor.email.toLowerCase();
        }
      }
    } else if (targetType === 'comment') {
      const commentAuthorMatch = title.match(/^Comentario de\s+([^:]+):/i);
      const commentAuthorName = commentAuthorMatch ? commentAuthorMatch[1].trim().toLowerCase() : '';
      if (commentAuthorName) {
        const matchedCommentUser = usersDirectory.find(
          (u) => u.name.toLowerCase() === commentAuthorName,
        );
        if (matchedCommentUser?.email) {
          targetAuthorEmail = matchedCommentUser.email.toLowerCase();
        }
      }
    } else {
      const cleanProfileName = title.replace(/^Perfil de\s+/i, '').trim().toLowerCase();
      const matchedProfileUser = usersDirectory.find(
        (u) => u.id === targetId || u.name.toLowerCase() === cleanProfileName,
      );
      if (matchedProfileUser?.email) {
        targetAuthorEmail = matchedProfileUser.email.toLowerCase();
      }
    }

    if (targetAuthorEmail) {
      const notifTitle = isCopyrightInfringement
        ? 'Denuncia de copyright recibida'
        : targetType === 'comment'
          ? 'Denuncia recibida sobre un comentario'
          : 'Denuncia recibida sobre tu contenido';
      const notifDetail = `Se registró una denuncia sobre "${title}": ${reason}`;
      enqueueNotificationForEmail(targetAuthorEmail, {
        type: 'report',
        title: notifTitle,
        detail: notifDetail,
      });
      dispatchWebPushAlert({
        title: notifTitle,
        body: notifDetail,
        targetAudience: 'user',
        targetEmail: targetAuthorEmail,
        type: 'report',
        critical: true,
      });
    }

    pushCreatorAlert(
      {
        type: 'report',
        title: isCopyrightInfringement
          ? 'Denuncia de copyright · Obra ocultada preventivamente'
          : targetType === 'comment'
            ? 'Nueva denuncia de comentario'
            : 'Nueva denuncia recibida',
        detail: `Reporte sobre "${title}" por ${user.name}: ${reason}`,
      },
      { senderName: user.name, replyToEmail: user.email },
    );

    if (
      isCopyrightInfringement &&
      user.email.toLowerCase() !== targetAuthorEmail &&
      !isPrimaryCreator
    ) {
      pushNotification({
        type: 'report',
        title: 'Obra ocultada preventivamente por copyright',
        detail: `"${title}" quedó oculta del catálogo público hasta que el/la Creador/a revise la denuncia.`,
      });
    }
  };

  const handleReportComment = (commentId: string, authorName: string, excerpt: string) => {
    if (!isAuthenticated) {
      setShowAuthModal(true);
      return;
    }
    const cleanExcerpt = excerpt.trim().slice(0, 80);
    setReportTarget({
      type: 'comment',
      id: commentId,
      title: `Comentario de ${authorName}: "${cleanExcerpt}${excerpt.trim().length > 80 ? '...' : ''}"`,
    });
  };

  const handleSendHelpMessage = async (payload: {
    category: HelpInboxCategory;
    subject: string;
    message: string;
  }) => {
    if (!isAuthenticated || !user.email) {
      setShowAuthModal(true);
      return;
    }
    const nowLabel = new Date().toISOString().slice(0, 16).replace('T', ' ');
    const newMsg: HelpInboxMessage = {
      id: `help_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      senderName: user.name,
      senderEmail: user.email.trim().toLowerCase(),
      category: payload.category,
      subject: payload.subject,
      message: payload.message,
      createdAt: nowLabel,
      createdAtMs: Date.now(),
      status: 'Pendiente',
    };
    setHelpMessages((prev) => [newMsg, ...prev]);
    await saveDocToFirestore(
      COLLECTIONS.HELP_MESSAGES,
      newMsg.id,
      newMsg as unknown as Record<string, unknown>,
    ).catch(() => {});

    const catTag =
      payload.category === 'funcion'
        ? 'Pedido de función'
        : payload.category === 'error'
          ? 'Reporte de error'
          : payload.category === 'colaboracion'
            ? 'Propuesta'
            : 'Mensaje directo';

    pushCreatorAlert(
      {
        type: 'help_inbox',
        title: `Pedidos y Propuestas (${catTag}): ${payload.subject}`,
        detail: `De ${user.name} (${user.email}): "${payload.message}"`,
      },
      { senderName: user.name, replyToEmail: user.email },
    );
  };

  const handleReplyHelpMessage = (msgId: string, replyText: string) => {
    const target = helpMessages.find((m) => m.id === msgId);
    if (!target) return;
    const repliedAt = new Date().toISOString().slice(0, 16).replace('T', ' ');
    setHelpMessages((prev) =>
      prev.map((m) =>
        m.id === msgId
          ? { ...m, status: 'Respondido', creatorReply: replyText, repliedAt }
          : m,
      ),
    );
    updateDocInFirestore(COLLECTIONS.HELP_MESSAGES, msgId, {
      status: 'Respondido',
      creatorReply: replyText,
      repliedAt,
    }).catch(() => {});

    if (target.senderEmail) {
      const replyTitle = `Respuesta de la Creadora: ${target.subject}`;
      enqueueNotificationForEmail(target.senderEmail, {
        type: 'help_inbox',
        title: replyTitle,
        detail: replyText,
      });
      dispatchWebPushAlert({
        title: replyTitle,
        body: replyText,
        targetAudience: 'user',
        targetEmail: target.senderEmail,
        type: 'help_inbox',
        critical: false,
      });
    }
  };

  const handleGenerateFounderCode = (): FounderCode => {
    const randomPart = Math.random().toString(36).substring(2, 6).toUpperCase();
    const created: FounderCode = {
      id: `fc_${Date.now()}`,
      code: `NOCTA-FUND-${randomPart}`,
      createdAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
    };
    setFounderCodes((prev) => [created, ...prev]);
    saveDocToFirestore(
      COLLECTIONS.FOUNDER_CODES,
      created.id,
      created as unknown as Record<string, unknown>,
    ).catch(() => {});
    return created;
  };

  const handleRedeemFounderCode = (rawCode: string): { ok: boolean; message: string } => {
    const normalized = rawCode.trim().toUpperCase();
    const match = founderCodes.find((fc) => fc.code === normalized);
    if (!match) {
      return { ok: false, message: 'Código no válido. Verificá los caracteres enviados por el/la Creador/a.' };
    }
    if (match.redeemedByEmail) {
      return { ok: false, message: `Este código ya fue canjeado por ${match.redeemedByName}.` };
    }
    const nowLabel = new Date().toISOString().slice(0, 16).replace('T', ' ');
    const redeemedCode: FounderCode = {
      ...match,
      redeemedByName: user.name,
      redeemedByEmail: user.email,
      redeemedAt: nowLabel,
    };
    setFounderCodes((prev) =>
      prev.map((fc) => (fc.id === match.id ? redeemedCode : fc)),
    );
    saveDocToFirestore(
      COLLECTIONS.FOUNDER_CODES,
      redeemedCode.id,
      redeemedCode as unknown as Record<string, unknown>,
    ).catch(() => {});

    const updatedUser: UserAccount = { ...user, isFounder: true };
    setUser(updatedUser);
    if (updatedUser.email) {
      saveDocToFirestore(
        COLLECTIONS.USERS,
        emailToDocId(updatedUser.email),
        updatedUser as unknown as Record<string, unknown>,
      ).catch(() => {});
    }
    setUsersDirectory((prev) =>
      prev.map((u) =>
        u.email.toLowerCase() === user.email.toLowerCase() ? { ...u, isFounder: true } : u,
      ),
    );
    setFounders((prev) => {
      if (prev.some((f) => f.name.toLowerCase() === user.name.toLowerCase())) return prev;
      const newFounder: FounderAuthor = {
        id: `auth_${user.id}`,
        name: user.name,
        specialty: 'Autor/a Fundador/a Noctabooks',
        bio: user.bio || 'Escritor/a verificado/a con insignia dorada de Noctabooks.',
        followers: 0,
        novelsCount: novels.filter((n) => n.authorName === user.name).length,
        isFollowing: false,
      };
      saveDocToFirestore(
        COLLECTIONS.FOUNDERS,
        newFounder.id,
        newFounder as unknown as Record<string, unknown>,
      ).catch(() => {});
      return [newFounder, ...prev];
    });
    pushCreatorAlert({
      type: 'founder_app',
      title: 'Código de Autor/a Fundador/a canjeado',
      detail: `${user.name} activó la insignia dorada con el código ${normalized} y ya figura en Inicio.`,
    });
    return {
      ok: true,
      message: '¡Insignia de Autor/a Fundador/a activada! Ya aparecés en la sección destacada de Inicio.',
    };
  };

  const handleConfigureCreatorAccess = (newEmail: string, newName?: string) => {
    if (!isPrimaryCreator) return;
    const cleanEmail = newEmail.trim().toLowerCase();
    setCreatorEmail(cleanEmail);
    saveDocToFirestore(COLLECTIONS.PLATFORM, 'config', {
      config: platformConfig,
      creatorEmail: cleanEmail,
      launchCleaned: launchCleanedRef.current,
    }).catch(() => {});

    const existingMatch = usersDirectory.find(
      (u) => u.email.toLowerCase() === cleanEmail,
    );
    const resolvedId =
      existingMatch?.id ??
      (usersDirectory.some((u) => u.id === user.id && u.email.toLowerCase() !== cleanEmail)
        ? `usr_creator_${Date.now()}`
        : user.id);

    const updatedUser: UserAccount = {
      ...user,
      id: resolvedId,
      email: cleanEmail,
      name: newName?.trim() || existingMatch?.name || user.name,
      isCreator: true,
      isFounder: true,
      hasAdminDelegation: true,
      hasPlus: true,
      role: 'Creador/a de Noctabooks',
    };
    setUser(updatedUser);
    saveDocToFirestore(
      COLLECTIONS.USERS,
      emailToDocId(cleanEmail),
      updatedUser as unknown as Record<string, unknown>,
    ).catch(() => {});

    try {
      window.localStorage.setItem(SESSION_EMAIL_KEY, cleanEmail);
    } catch {
      // ignore
    }
    setSessionEmail(cleanEmail);

    setUsersDirectory((prev) => {
      const exists = prev.some((u) => u.email.toLowerCase() === cleanEmail);
      const mapped = prev.map((u) => {
        const lower = u.email.toLowerCase();
        if (lower === cleanEmail || PRIMARY_CREATOR_EMAILS.has(lower)) {
          return {
            ...u,
            name: lower === cleanEmail ? updatedUser.name : u.name,
            isCreator: true,
            isFounder: true,
            hasAdminDelegation: true,
            hasPlus: true,
          };
        }
        if (u.isCreator) {
          updateDocInFirestore(COLLECTIONS.USERS, emailToDocId(lower), { isCreator: false }).catch(
            () => {},
          );
        }
        return { ...u, isCreator: false };
      });
      return exists ? mapped : [updatedUser, ...mapped];
    });
  };

  const handleToggleUserDelegation = async (userId: string) => {
    if (!isPrimaryCreator) return;
    let targetAccount: UserAccount | undefined;
    let nextGrant = false;
    setUsersDirectory((prev) =>
      prev.map((u) => {
        if (u.id !== userId || u.isCreator) return u;
        nextGrant = !u.hasAdminDelegation;
        targetAccount = { ...u, hasAdminDelegation: nextGrant };
        return targetAccount;
      }),
    );
    if (targetAccount) {
      updateDocInFirestore(COLLECTIONS.USERS, emailToDocId(targetAccount.email), {
        hasAdminDelegation: nextGrant,
      }).catch(() => {});
      try {
        await fetch('/api/platform/delegate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            actorEmail: creatorEmail,
            targetEmail: targetAccount.email,
            grant: nextGrant,
          }),
        });
      } catch {
        // Static Vercel deployment relies on Firestore
      }
      pushCreatorAlert({
        type: 'report',
        title: nextGrant ? 'Permiso de moderación otorgado' : 'Permiso de moderación revocado',
        detail: `${targetAccount.name} ${nextGrant ? 'recibió permiso explícito de moderación del/de la Creador/a.' : 'ya no tiene acceso de moderación.'}`,
      });
    }
  };

  const handleRestoreCopyrightNovel = (novelId: string) => {
    if (!canAccessCreatorPanel) return;
    const targetNovel = novels.find((n) => n.id === novelId);
    setNovels((prev) =>
      prev.map((n) =>
        n.id === novelId
          ? { ...n, copyrightHidden: false, copyrightReportReason: '' }
          : n,
      ),
    );
    updateDocInFirestore(COLLECTIONS.NOVELS, novelId, {
      copyrightHidden: false,
      copyrightReportReason: '',
    }).catch(() => {});

    const actionNote = 'Obra verificada y restaurada por el/la Creador/a.';
    setReports((prev) =>
      prev.map((r) => {
        const matches =
          r.targetId === novelId || targetNovel?.chapters.some((c) => c.id === r.targetId);
        if (!matches) return r;
        updateDocInFirestore(COLLECTIONS.REPORTS, r.id, {
          status: 'Resuelta',
          actionNote,
        }).catch(() => {});
        return { ...r, status: 'Resuelta', actionNote };
      }),
    );
  };

  const handleSendGlobalPush = async (title: string, body: string) => {
    if (!isPrimaryCreator) {
      return { ok: false, error: 'Solo el/la Creador/a principal puede emitir avisos globales.' };
    }
    const result = await dispatchWebPushAlert({
      title,
      body,
      targetAudience: 'all',
      actorEmail: creatorEmail,
      type: 'chapter',
      critical: true,
    });
    if (result.ok) {
      const allEmails = new Set<string>([
        creatorEmail.toLowerCase(),
        ...usersDirectory.map((u) => u.email.trim().toLowerCase()).filter(Boolean),
      ]);
      allEmails.forEach((em) => {
        enqueueNotificationForEmail(em, {
          type: 'chapter',
          title,
          detail: body,
        });
      });
    }
    return result;
  };

  const handleReportQuickAction = (reportId: string, action: ReportQuickAction) => {
    const target = reports.find((r) => r.id === reportId);
    if (!target) return;

    const timestamp = new Date().toISOString().slice(0, 16).replace('T', ' ');

    if (action === 'advertencia') {
      const actionNote = `Advertencia interna enviada (${timestamp}).`;
      setReports((prev) =>
        prev.map((r) =>
          r.id === reportId
            ? { ...r, status: 'Advertida', actionNote }
            : r,
        ),
      );
      updateDocInFirestore(COLLECTIONS.REPORTS, reportId, {
        status: 'Advertida',
        actionNote,
      }).catch(() => {});

      const targetOwnerEmail = (() => {
        if (target.targetType === 'chapter') {
          const ownerNovel = novels.find(
            (n) => n.id === target.targetId || n.chapters.some((c) => c.id === target.targetId),
          );
          if (!ownerNovel) return null;
          return (
            usersDirectory.find(
              (u) =>
                u.id === ownerNovel.authorId ||
                u.name.toLowerCase() === ownerNovel.authorName.toLowerCase(),
            )?.email ?? null
          );
        }
        if (target.targetType === 'comment') {
          const commentAuthorMatch = target.targetTitle.match(/^Comentario de\s+([^:]+):/i);
          const commentAuthorName = commentAuthorMatch
            ? commentAuthorMatch[1].trim().toLowerCase()
            : '';
          if (!commentAuthorName) return null;
          return (
            usersDirectory.find((u) => u.name.toLowerCase() === commentAuthorName)?.email ?? null
          );
        }
        const cleanName = target.targetTitle.replace(/^Perfil de\s+/i, '').trim().toLowerCase();
        return (
          usersDirectory.find(
            (u) => u.id === target.targetId || u.name.toLowerCase() === cleanName,
          )?.email ?? null
        );
      })();
      if (targetOwnerEmail) {
        const warnTitle = 'Advertencia recibida por denuncia';
        const warnDetail = `La moderación emitió una advertencia sobre "${target.targetTitle}": ${target.reason}`;
        enqueueNotificationForEmail(targetOwnerEmail, {
          type: 'report',
          title: warnTitle,
          detail: warnDetail,
        });
        dispatchWebPushAlert({
          title: warnTitle,
          body: warnDetail,
          targetAudience: 'user',
          targetEmail: targetOwnerEmail,
          type: 'report',
          critical: true,
        });
      }
      pushCreatorAlert({
        type: 'report',
        title: 'Advertencia interna aplicada',
        detail: `Se emitió un aviso interno por "${target.targetTitle}".`,
      });
      return;
    }

    if (action === 'eliminar_contenido') {
      if (target.targetType === 'chapter') {
        setNovels((prev) =>
          prev
            .map((n) => {
              const hasChapter = n.chapters.some((c) => c.id === target.targetId);
              if (!hasChapter) return n;
              const remainingChapters = n.chapters.filter((c) => c.id !== target.targetId);
              if (remainingChapters.length === 0) {
                deleteDocFromFirestore(COLLECTIONS.NOVELS, n.id).catch(() => {});
              } else {
                updateDocInFirestore(COLLECTIONS.NOVELS, n.id, {
                  chapters: remainingChapters,
                }).catch(() => {});
              }
              return {
                ...n,
                chapters: remainingChapters,
              };
            })
            .filter((n) => n.chapters.length > 0),
        );
      } else {
        const cleanName = target.targetTitle.replace(/^Perfil de\s+/i, '').trim().toLowerCase();
        setNovels((prev) => {
          prev.forEach((n) => {
            if (n.authorId === target.targetId || n.authorName.toLowerCase() === cleanName) {
              deleteDocFromFirestore(COLLECTIONS.NOVELS, n.id).catch(() => {});
            }
          });
          return prev.filter(
            (n) =>
              n.authorId !== target.targetId &&
              n.authorName.toLowerCase() !== cleanName,
          );
        });
      }

      const actionNote = `Contenido retirado por Moderación (${timestamp}).`;
      setReports((prev) =>
        prev.map((r) =>
          r.id === reportId
            ? { ...r, status: 'Contenido eliminado', actionNote }
            : r,
        ),
      );
      updateDocInFirestore(COLLECTIONS.REPORTS, reportId, {
        status: 'Contenido eliminado',
        actionNote,
      }).catch(() => {});
      pushCreatorAlert({
        type: 'report',
        title: 'Contenido eliminado',
        detail: `Se retiró "${target.targetTitle}" tras revisión de denuncia.`,
      });
      return;
    }

    if (action === 'suspender_usuario') {
      const cleanName = target.targetTitle.replace(/^Perfil de\s+/i, '').trim().toLowerCase();
      let matchedAuthorName = cleanName;
      if (target.targetType === 'chapter') {
        const ownerNovel = novels.find((n) => n.chapters.some((c) => c.id === target.targetId));
        if (ownerNovel) {
          matchedAuthorName = ownerNovel.authorName.toLowerCase();
        }
      } else if (target.targetType === 'comment') {
        const commentAuthorMatch = target.targetTitle.match(/^Comentario de\s+([^:]+):/i);
        if (commentAuthorMatch) {
          matchedAuthorName = commentAuthorMatch[1].trim().toLowerCase();
        }
      }

      setUsersDirectory((prev) =>
        prev.map((u) => {
          if (u.isCreator) return u;
          const matchesId = u.id === target.targetId;
          const matchesName = u.name.toLowerCase() === matchedAuthorName;
          if (matchesId || matchesName) {
            markSuspendedLocal(u.email, `Suspensión desde Gestión de Denuncias: ${target.reason}`, 'Moderación de Creador/a');
            updateDocInFirestore(COLLECTIONS.USERS, emailToDocId(u.email), {
              suspended: true,
            }).catch(() => {});
            if (u.email.toLowerCase() === user.email.toLowerCase()) {
              setSuspendedInfo({
                law: 'Moderación de Creador/a',
                reason: `Cuenta suspendida por reporte: ${target.reason}`,
              });
            }
            return { ...u, suspended: true };
          }
          return u;
        }),
      );

      setFounders((prev) => {
        prev.forEach((f) => {
          if (f.id === target.targetId || f.name.toLowerCase() === matchedAuthorName) {
            deleteDocFromFirestore(COLLECTIONS.FOUNDERS, f.id).catch(() => {});
          }
        });
        return prev.filter(
          (f) => f.id !== target.targetId && f.name.toLowerCase() !== matchedAuthorName,
        );
      });

      const actionNote = `Usuario/a suspendido/a permanentemente (${timestamp}).`;
      setReports((prev) =>
        prev.map((r) =>
          r.id === reportId
            ? { ...r, status: 'Usuario suspendido', actionNote }
            : r,
        ),
      );
      updateDocInFirestore(COLLECTIONS.REPORTS, reportId, {
        status: 'Usuario suspendido',
        actionNote,
      }).catch(() => {});
      pushCreatorAlert({
        type: 'report',
        title: 'Usuario/a suspendido/a',
        detail: `Cuenta asociada a "${target.targetTitle}" suspendida por el/la Creador/a.`,
      });
      return;
    }

    setReports((prev) =>
      prev.map((r) => (r.id === reportId ? { ...r, status: 'Resuelta' } : r)),
    );
    updateDocInFirestore(COLLECTIONS.REPORTS, reportId, { status: 'Resuelta' }).catch(() => {});
  };

  const handleUpdatePlatformConfig = useCallback(
    async (next: PlatformConfig, options?: { silent?: boolean }) => {
      if (!isPrimaryCreator) return;
      setPlatformConfig(next);
      saveDocToFirestore(COLLECTIONS.PLATFORM, 'config', {
        config: next,
        creatorEmail,
        launchCleaned: launchCleanedRef.current,
      }).catch(() => {});
      try {
        await fetch('/api/platform/config', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            actorEmail: creatorEmail,
            creatorEmail,
            publicRegistrationEnabled: next.publicRegistrationEnabled,
            maintenanceMessage: next.maintenanceMessage,
            lawsText: next.lawsText,
          }),
        });
      } catch {
        // Static Vercel deployment relies on Firestore
      }
      if (!options?.silent) {
        pushCreatorAlert({
          type: 'report',
          title: 'Configuración de plataforma actualizada',
          detail: next.publicRegistrationEnabled
            ? 'Registro público activo y Leyes de Noctabooks actualizadas.'
            : 'Modo Mantenimiento activado: registro público pausado.',
        });
      }
    },
    [creatorEmail, isPrimaryCreator],
  );

  const handleClearTestData = useCallback(() => {
    if (!isPrimaryCreator) return;
    launchCleanedRef.current = true;
    setNovels([]);
    setFounders([]);
    setAwards([]);
    setLibrary([]);
    setLiveRooms([]);
    setSchedule([]);
    setReports([]);
    setReviews([]);
    setFanClubPosts([]);
    setHighlights([]);
    setBookmarks({});
    setPrivateNotes({});
    setDownloadedNovelIds([]);
    setReadingProgress({});
    setReadingLists([]);
    setChapterReactions({});
    setFounderCodes([]);
    setCreatorNotifications([]);
    setHelpMessages([]);
    setUserNotificationsMap({});
    setReadingStreak(INITIAL_READING_STREAK);
    setWritingProject(INITIAL_WRITING_PROJECT);

    const creatorEntry = usersDirectory.find(
      (u) =>
        u.email.toLowerCase() === user.email.toLowerCase() ||
        isCreatorEmailMatch(u.email, creatorEmail),
    );
    const baseCreator: UserAccount = creatorEntry
      ? {
          ...creatorEntry,
          isCreator: true,
          isFounder: true,
          hasAdminDelegation: true,
          hasPlus: true,
          referredEmails: [],
        }
      : {
          ...user,
          isCreator: true,
          isFounder: true,
          hasAdminDelegation: true,
          hasPlus: true,
          referredEmails: [],
        };

    setUsersDirectory([baseCreator]);
    setUser((prev) => ({ ...prev, referredEmails: [] }));

    saveDocToFirestore(COLLECTIONS.PLATFORM, 'config', {
      config: platformConfig,
      creatorEmail,
      launchCleaned: true,
    }).catch(() => {});

    clearCloudCollections([
      COLLECTIONS.NOVELS,
      COLLECTIONS.FOUNDERS,
      COLLECTIONS.AWARDS,
      COLLECTIONS.LIVE_ROOMS,
      COLLECTIONS.SCHEDULES,
      COLLECTIONS.REPORTS,
      COLLECTIONS.REVIEWS,
      COLLECTIONS.FAN_CLUB,
      COLLECTIONS.READING_LISTS,
      COLLECTIONS.CHAPTER_REACTIONS,
      COLLECTIONS.FOUNDER_CODES,
      COLLECTIONS.CREATOR_NOTIFICATIONS,
      COLLECTIONS.USER_NOTIFICATIONS,
      COLLECTIONS.USER_WORKSPACES,
      COLLECTIONS.READING_STATES,
      COLLECTIONS.HELP_MESSAGES,
      COLLECTIONS.USERS,
    ])
      .then(() =>
        saveDocToFirestore(
          COLLECTIONS.USERS,
          emailToDocId(baseCreator.email),
          baseCreator as unknown as Record<string, unknown>,
        ),
      )
      .catch(() => {});

    saveOfflineState('launch_cleanup_v1', true);
  }, [creatorEmail, isPrimaryCreator, platformConfig, user, usersDirectory]);

  const unreadCount = notifications.filter((n) => !n.read).length;
  const studioNovel = studioNovelId ? novels.find((n) => n.id === studioNovelId) ?? null : null;

  const themeAccentBg =
    user.themePreference === 'burdeos'
      ? 'bg-[#12090C]'
      : user.themePreference === 'pergamino'
        ? 'bg-[#100D0B]'
        : 'bg-[#0B090A]';

  // Fullscreen Reader Mode (solo usuarias autenticadas +18)
  if (readerTarget && isAuthenticated) {
    return (
      <div className="min-h-screen bg-[#0B090A] text-[#F5EFE6]">
        <OfflineIndicator />
        <ReaderView
          novel={readerTarget.novel}
          initialChapterIndex={readerTarget.chapterIdx}
          highlights={highlights}
          chapterReactions={chapterReactions}
          isOfflineDownloaded={downloadedNovelIds.includes(readerTarget.novel.id)}
          readerName={user.name}
          isPlusUser={Boolean(user.hasPlus)}
          plusWaitlistJoined={user.plusWaitlistJoined}
          savedBookmark={bookmarks[readerTarget.novel.id]}
          privateNote={privateNotes[readerTarget.novel.id] ?? ''}
          readingStreak={readingStreak}
          reviewsCount={reviews.filter((r) => r.novelId === readerTarget.novel.id).length}
          onBack={() => setReaderTarget(null)}
          onJoinPlusWaitlist={() => {
            setUser((prev) => ({ ...prev, plusWaitlistJoined: true }));
            if (user.email) {
              updateDocInFirestore(COLLECTIONS.USERS, emailToDocId(user.email), {
                plusWaitlistJoined: true,
              }).catch(() => {});
            }
            setUsersDirectory((prev) =>
              prev.map((u) =>
                u.email.toLowerCase() === user.email.toLowerCase()
                  ? { ...u, plusWaitlistJoined: true }
                  : u,
              ),
            );
          }}
          onGoToReferrals={() => {
            setReaderTarget(null);
            setActiveNav('perfil');
            setTimeout(() => {
              document.getElementById('referidos-plus')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }, 120);
          }}
          onChapterProgress={(nId, chNum) => {
            setReadingProgress((prev) => ({
              ...prev,
              [nId]: Math.max(prev[nId] ?? 1, chNum),
            }));
            const targetNovel =
              readerTarget?.novel.id === nId
                ? readerTarget.novel
                : novels.find((n) => n.id === nId);
            if (targetNovel) {
              const chIdx = Math.max(
                0,
                targetNovel.chapters.findIndex((c) => c.number === chNum),
              );
              const matchedBm = bookmarks[nId];
              persistReadingState(
                targetNovel,
                chIdx,
                matchedBm?.chapterIndex === chIdx ? matchedBm.paragraphIndex : undefined,
              );
            }
          }}
          onSaveBookmark={handleSaveBookmark}
          onUpdatePrivateNote={handleUpdatePrivateNote}
          onRecordReadingMinutes={handleRecordReadingMinutes}
          onOpenReviews={(novel) => setReviewsTargetNovel(novel)}
          onToggleChapterReaction={handleToggleChapterReaction}
          onDownloadOffline={handleDownloadOffline}
          onAddHighlight={handleAddHighlight}
          onAddComment={handleAddComment}
          onVotePoll={handleVotePoll}
          onSaveQuoteCard={(card) => {
            setSavedQuoteCards((prev) => {
              const exists = prev.some((c) => c.id === card.id);
              return exists ? prev.map((c) => (c.id === card.id ? card : c)) : [card, ...prev];
            });
          }}
          onOpenCharacterStudio={(nId) => setStudioNovelId(nId)}
          onReportChapter={(cId, cTitle) =>
            setReportTarget({ type: 'chapter', id: cId, title: cTitle })
          }
          onReportComment={handleReportComment}
          onAccountSuspended={handleAccountSuspended}
        />

        {studioNovel && (
          <CharacterStudioModal
            novel={studioNovel}
            currentReadingChapter={readingProgress[studioNovel.id] ?? 1}
            onClose={() => setStudioNovelId(null)}
            onAddCharacter={handleAddCharacter}
            onAddRelation={handleAddRelation}
            onUpdateCharacterPortraits={handleUpdateCharacterPortraits}
          />
        )}

        {reviewsTargetNovel && (
          <BookReviewsModal
            novel={reviewsTargetNovel}
            reviews={reviews}
            readerName={user.name}
            onClose={() => setReviewsTargetNovel(null)}
            onAddReview={handleAddReview}
            onReportComment={handleReportComment}
            onAccountSuspended={handleAccountSuspended}
          />
        )}

        {reportTarget && (
          <ReportModal
            targetType={reportTarget.type}
            targetId={reportTarget.id}
            targetTitle={reportTarget.title}
            reporterEmail={user.email}
            onClose={() => setReportTarget(null)}
            onSubmitted={(title, reason) =>
              handleReportSubmitted(reportTarget.type, reportTarget.id, title, reason)
            }
          />
        )}
      </div>
    );
  }

  return (
    <div className={`min-h-screen ${themeAccentBg} text-[#F5EFE6] pb-24 transition-colors`}>
      <OfflineIndicator />

      {/* Minimalist Top Bar (3 zones) */}
      <header className="sticky top-0 z-30 border-b border-[#3B161E] bg-[#0B090A]/92 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 min-h-14 py-2 flex flex-wrap items-center justify-between gap-2 sm:gap-4">
          {/* Zone 1: Brand Wordmark */}
          <button
            onClick={() => setActiveNav('inicio')}
            className="flex items-center gap-2 whitespace-nowrap shrink-0 text-left"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#D4AF37]/50 bg-[#5C1624]">
              <Moon className="w-4 h-4 text-[#D4AF37]" />
            </span>
            <span className="font-display text-xl sm:text-2xl font-semibold tracking-tight text-[#F5EFE6]">
              Noctabooks
            </span>
          </button>

          {/* Zone 2: Quiet Editorial Context */}
          <div className="hidden lg:flex items-center gap-6 text-xs text-[#C9BFAF]">
            <span>Literatura Nocturna</span>
            <span aria-hidden="true">·</span>
            <span>
              {!isAuthenticated
                ? 'Modo Visitante · Iniciá sesión para leer y escribir'
                : isPrimaryCreator
                  ? 'Creador/a de Noctabooks'
                  : 'Lector/a y Escritor/a +18'}
            </span>
          </div>

          {/* Zone 3: Actions */}
          <div className="flex flex-wrap items-center justify-end gap-2 ml-auto">
            <PWAInstallButton />

            <button
              type="button"
              onClick={() => setShowHelpCenter(true)}
              className="flex items-center gap-1.5 rounded-lg border border-[#3B161E] bg-[#140F11] px-2.5 sm:px-3 py-1.5 sm:py-2 text-xs font-medium text-[#E3D8CA] hover:border-[#D4AF37] hover:text-[#D4AF37] whitespace-nowrap min-h-[38px]"
              title="Centro de Ayuda, Normas, Pedidos y Propuestas"
            >
              <LifeBuoy className="w-4 h-4 text-[#D4AF37] shrink-0" />
              <span className="hidden md:inline">Centro de Ayuda</span>
              <span className="md:hidden">Ayuda</span>
            </button>

            {canAccessCreatorPanel && (
              <button
                type="button"
                onClick={() => {
                  setCreatorPanelInitialTab('usuarias');
                  setShowCreatorPanel(true);
                }}
                className="flex items-center gap-1.5 rounded-lg border border-[#D4AF37] bg-[#5C1624] px-2.5 sm:px-3 py-1.5 sm:py-2 text-xs font-semibold text-[#D4AF37] hover:bg-[#701B2D] whitespace-nowrap min-h-[38px] shadow-[0_0_12px_rgba(212,175,55,0.2)]"
                title="Abrir Panel Exclusivo de Creador/a para editar la app"
              >
                <Crown className="w-4 h-4 shrink-0 fill-[#D4AF37]/25" />
                <span>Panel de Creador/a</span>
              </button>
            )}

            <button
              onClick={() => setShowAuthModal(true)}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs whitespace-nowrap min-h-[40px] ${
                isAuthenticated
                  ? 'border border-[#3B161E] bg-[#140F11] font-medium text-[#C9BFAF] hover:border-[#D4AF37] hover:text-[#F5EFE6]'
                  : 'bg-[#D4AF37] font-semibold text-[#0B090A] hover:bg-[#E0BE4C]'
              }`}
              title="Registro obligatorio (+18) y Leyes de Noctabooks"
            >
              <ShieldCheck className={`w-4 h-4 ${isAuthenticated ? 'text-[#D4AF37]' : 'text-[#0B090A]'}`} />
              <span className="hidden sm:inline">
                {isAuthenticated ? 'Cuenta / Leyes' : 'Iniciar sesión / Crear cuenta'}
              </span>
            </button>

            <button
              onClick={() => setShowNotifications(true)}
              className="relative p-2.5 rounded-lg border border-[#3B161E] bg-[#140F11] text-[#D4AF37] hover:border-[#D4AF37] min-h-[40px] min-w-[40px] flex items-center justify-center"
              aria-label="Centro de notificaciones"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#D4AF37] px-1 text-[10px] font-bold text-[#0B090A] font-mono-tabular">
                  {unreadCount}
                </span>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 pt-6">
        {firestoreError && (
          <div className="mb-4 rounded-xl border border-[#8E2438] bg-[#1A0D11] px-4 py-3 text-xs text-[#F5EFE6] flex items-center justify-between gap-3">
            <span>{firestoreError}</span>
            <button
              type="button"
              onClick={() => setFirestoreError(null)}
              className="text-[#D4AF37] font-semibold hover:underline shrink-0"
            >
              Cerrar
            </button>
          </div>
        )}

        {activeNav === 'inicio' && (
          <ExploreView
            novels={novels}
            searchQuery={exploreSearchQuery}
            onSearchChange={setExploreSearchQuery}
            founders={founders.map((f) => ({
              ...f,
              isFollowing: followingFounderIds.includes(f.id),
            }))}
            awards={awards}
            downloadedNovelIds={downloadedNovelIds}
            reviews={reviews}
            readingStreak={readingStreak}
            bookmarks={bookmarks}
            readingLists={readingLists}
            isAuthenticated={isAuthenticated}
            canAccessCreatorPanel={canAccessCreatorPanel}
            onOpenCreatorPanel={() => setShowCreatorPanel(true)}
            onRequireAuth={() => setShowAuthModal(true)}
            onOpenReader={(novelId) => handleOpenReader(novelId)}
            onOpenReviews={(novel) => {
              if (!isAuthenticated) {
                setShowAuthModal(true);
                return;
              }
              setReviewsTargetNovel(novel);
            }}
            onOpenSharedList={(list) => setSharedListTarget(list)}
            onToggleLikeReadingList={(listId) => {
              if (!isAuthenticated) {
                setShowAuthModal(true);
                return;
              }
              handleToggleLikeReadingList(listId);
            }}
            onOpenCharacterStudio={(nId) => {
              if (!isAuthenticated) {
                setShowAuthModal(true);
                return;
              }
              setStudioNovelId(nId);
            }}
            onDownloadOffline={handleDownloadOffline}
            onToggleFollowFounder={(fId) => {
              if (!isAuthenticated) {
                setShowAuthModal(true);
                return;
              }
              const isCurrentlyFollowing = followingFounderIds.includes(fId);
              const nextFollowing = isCurrentlyFollowing
                ? followingFounderIds.filter((id) => id !== fId)
                : [...followingFounderIds, fId];
              setFollowingFounderIds(nextFollowing);
              if (user.email) {
                try {
                  window.localStorage.setItem(
                    `siguiendo_${user.email.trim().toLowerCase()}`,
                    JSON.stringify(nextFollowing),
                  );
                  if (user.id) {
                    window.localStorage.setItem(
                      `siguiendo_${user.id}`,
                      JSON.stringify(nextFollowing),
                    );
                  }
                } catch {}
              }
              setFounders((prev) =>
                prev.map((f) => {
                  if (f.id !== fId) return f;
                  const nextFollowers = Math.max(0, f.followers + (isCurrentlyFollowing ? -1 : 1));
                  const updatedFounder: FounderAuthor = {
                    ...f,
                    followers: nextFollowers,
                  };
                  saveDocToFirestore(
                    COLLECTIONS.FOUNDERS,
                    fId,
                    updatedFounder as unknown as Record<string, unknown>,
                  ).catch(() => {});
                  return updatedFounder;
                }),
              );
            }}
            onVoteAward={(catId, nomId) => {
              if (!isAuthenticated) {
                setShowAuthModal(true);
                return;
              }
              setAwards((prev) =>
                prev.map((cat) => {
                  if (cat.id !== catId || cat.votedNomineeId === nomId) return cat;
                  const updatedCat: AwardCategory = {
                    ...cat,
                    votedNomineeId: nomId,
                    nominees: cat.nominees.map((nom) => {
                      if (nom.id === nomId) return { ...nom, votes: nom.votes + 1 };
                      if (nom.id === cat.votedNomineeId) return { ...nom, votes: nom.votes - 1 };
                      return nom;
                    }),
                  };
                  saveDocToFirestore(
                    COLLECTIONS.AWARDS,
                    catId,
                    updatedCat as unknown as Record<string, unknown>,
                  ).catch(() => {});
                  return updatedCat;
                }),
              );
            }}
            onReportProfile={(aId, aName) => {
              if (!isAuthenticated) {
                setShowAuthModal(true);
                return;
              }
              setReportTarget({ type: 'profile', id: aId, title: `Perfil de ${aName}` });
            }}
            onReportNovel={(nId, nTitle) => {
              if (!isAuthenticated) {
                setShowAuthModal(true);
                return;
              }
              setReportTarget({ type: 'chapter', id: nId, title: nTitle });
            }}
            onApplyFounder={(pitch, sampleTitle) => {
              if (!isAuthenticated) {
                setShowAuthModal(true);
                return;
              }
              pushCreatorAlert({
                type: 'founder_app',
                title: 'Nueva postulación a Fundador/a',
                detail: `${user.name} se postuló con "${sampleTitle}": ${pitch.slice(0, 100)}`,
              });
            }}
            onGoToWrite={() => setActiveNav('escribir')}
          />
        )}

        {activeNav !== 'inicio' && !isAuthenticated && (
          <section className="max-w-xl mx-auto my-10 rounded-2xl border border-[#D4AF37]/45 bg-[#140F11] p-7 sm:p-8 text-center space-y-4">
            <div className="mx-auto w-12 h-12 rounded-xl border border-[#D4AF37]/50 bg-[#5C1624] flex items-center justify-center">
              <Lock className="w-6 h-6 text-[#D4AF37]" />
            </div>
            <p className="text-xs uppercase tracking-widest text-[#D4AF37] font-semibold">
              Acceso Exclusivo · Verificación +18 y Derechos de Autor
            </p>
            <h2 className="font-display text-3xl font-semibold text-[#F5EFE6]">
              Iniciá sesión o creá tu cuenta gratis
            </h2>
            <p className="text-xs leading-relaxed text-[#C9BFAF]">
              Para acceder a Mi Biblioteca privada, entrar a Escribir, participar en Salas En Vivo o leer capítulos completos debés verificar ser mayor de 18 años y aceptar las Leyes y Derechos de Autor de Noctabooks.
            </p>
            <button
              type="button"
              onClick={() => setShowAuthModal(true)}
              className="rounded-xl bg-[#D4AF37] px-6 py-3 text-xs font-semibold text-[#0B090A] hover:bg-[#E0BE4C]"
            >
              Iniciá sesión o creá tu cuenta gratis para continuar
            </button>
          </section>
        )}

        {activeNav === 'biblioteca' && isAuthenticated && (
          <LibraryView
            entries={library}
            novels={novels}
            readingLists={readingLists}
            savedCards={savedQuoteCards}
            readingStreak={readingStreak}
            readingGoal={user.readingGoal}
            currentUserName={user.name}
            onUpdateReadingGoal={handleUpdateReadingGoal}
            onAddEntry={(entry) => setLibrary((prev) => [entry, ...prev])}
            onUpdateEntry={(updated) =>
              setLibrary((prev) => prev.map((e) => (e.id === updated.id ? updated : e)))
            }
            onDeleteEntry={(id) =>
              setLibrary((prev) => prev.filter((e) => e.id !== id))
            }
            onOpenEntryInReader={handleOpenLibraryEntryInReader}
            onCreateReadingList={handleCreateReadingList}
            onDeleteReadingList={(listId) => {
              setReadingLists((prev) => prev.filter((l) => l.id !== listId));
              deleteDocFromFirestore(COLLECTIONS.READING_LISTS, listId).catch(() => {});
            }}
            onToggleListPublic={(listId) =>
              setReadingLists((prev) =>
                prev.map((l) => {
                  if (l.id !== listId) return l;
                  const nextPublic = !l.isPublic;
                  updateDocInFirestore(COLLECTIONS.READING_LISTS, listId, {
                    isPublic: nextPublic,
                  }).catch(() => {});
                  return { ...l, isPublic: nextPublic };
                }),
              )
            }
            onOpenSharedList={(list) => setSharedListTarget(list)}
            onToggleLikeReadingList={handleToggleLikeReadingList}
            onSaveQuoteCard={(card) => {
              setSavedQuoteCards((prev) => {
                const exists = prev.some((c) => c.id === card.id);
                return exists ? prev.map((c) => (c.id === card.id ? card : c)) : [card, ...prev];
              });
            }}
            onDuplicateQuoteCard={(card) => {
              const duplicated: SavedQuoteCard = {
                ...card,
                id: `qcard_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
              };
              setSavedQuoteCards((prev) => [duplicated, ...prev]);
            }}
            onDeleteQuoteCard={(cardId) => {
              setSavedQuoteCards((prev) => prev.filter((c) => c.id !== cardId));
            }}
          />
        )}

        {activeNav === 'escribir' && isAuthenticated && (
          <WriteView
            project={writingProject}
            authorName={user.name}
            authorEmail={user.email}
            onUpdateProject={setWritingProject}
            onPublishChapter={handlePublishChapter}
            onScheduleRelease={(rel) => {
              setSchedule((prev) => [rel, ...prev]);
              saveDocToFirestore(
                COLLECTIONS.SCHEDULES,
                rel.id,
                rel as unknown as Record<string, unknown>,
              ).catch(() => {});
              pushNotification({
                type: 'chapter',
                title: 'Estreno programado',
                detail: `${rel.chapterTitle} se estrenará el ${rel.scheduledFor}.`,
              });
            }}
            onAccountSuspended={handleAccountSuspended}
          />
        )}

        {activeNav === 'envivo' && isAuthenticated && (
          <LiveView
            rooms={liveRooms}
            novels={novels}
            initialMessages={INITIAL_LIVE_MESSAGES}
            userName={user.name}
            userEmail={user.email}
            userIsFounder={user.isFounder}
            isCreator={canAccessCreatorPanel}
            onCreateRoom={(room) => {
              setLiveRooms((prev) => [room, ...prev]);
              saveDocToFirestore(
                COLLECTIONS.LIVE_ROOMS,
                room.id,
                room as unknown as Record<string, unknown>,
              ).catch(() => {});
            }}
            onEndRoom={(roomId) => {
              setLiveRooms((prev) => prev.filter((r) => r.id !== roomId));
              updateDocInFirestore(COLLECTIONS.LIVE_ROOMS, roomId, {
                status: 'Finalizada',
              }).catch(() => {});
            }}
            onReportComment={handleReportComment}
            onAccountSuspended={handleAccountSuspended}
          />
        )}

        {activeNav === 'perfil' && isAuthenticated && (
          <ProfileView
            user={user}
            canAccessCreatorPanel={canAccessCreatorPanel}
            publishedNovels={novels}
            schedule={schedule}
            fanClubPosts={fanClubPosts}
            readingStreak={readingStreak}
            library={library}
            onUpdateUser={(updated) => {
              setUser(updated);
              if (updated.email) {
                saveDocToFirestore(
                  COLLECTIONS.USERS,
                  emailToDocId(updated.email),
                  updated as unknown as Record<string, unknown>,
                ).catch(() => {});
              }
              setUsersDirectory((prev) =>
                prev.map((u) =>
                  u.email.toLowerCase() === updated.email.toLowerCase()
                    ? {
                        ...u,
                        bio: updated.bio,
                        themePreference: updated.themePreference,
                        notificationPreferences: updated.notificationPreferences,
                        plusWaitlistJoined: updated.plusWaitlistJoined,
                      }
                    : u,
                ),
              );
            }}
            onOpenReader={(nId, chIdx) => handleOpenReader(nId, chIdx)}
            onOpenCharacterStudio={(nId) => setStudioNovelId(nId)}
            onAddFanClubPost={(post) => {
              setFanClubPosts((prev) => [post, ...prev]);
              saveDocToFirestore(
                COLLECTIONS.FAN_CLUB,
                post.id,
                post as unknown as Record<string, unknown>,
              ).catch(() => {});
            }}
            onVoteFanClubPoll={(postId, optionId) => {
              setFanClubPosts((prev) =>
                prev.map((p) => {
                  if (p.id !== postId || !p.pollOptions || p.votedOptionId) return p;
                  const updatedPost: FanClubPost = {
                    ...p,
                    votedOptionId: optionId,
                    pollOptions: p.pollOptions.map((o) =>
                      o.id === optionId ? { ...o, votes: o.votes + 1 } : o,
                    ),
                  };
                  saveDocToFirestore(
                    COLLECTIONS.FAN_CLUB,
                    postId,
                    updatedPost as unknown as Record<string, unknown>,
                  ).catch(() => {});
                  return updatedPost;
                }),
              );
            }}
            onOpenCreatorPanel={() => setShowCreatorPanel(true)}
            onOpenHelpCenter={() => setShowHelpCenter(true)}
            onReportComment={handleReportComment}
            onAccountSuspended={handleAccountSuspended}
            onRedeemFounderCode={handleRedeemFounderCode}
            onLogout={handleLogout}
          />
        )}

        {/* Official Legal & Copyright Footer */}
        <footer className="mt-12 pt-6 pb-4 border-t border-[#3B161E]/80 text-center space-y-1.5">
          <p className="text-[11px] leading-relaxed text-[#A89A8E] max-w-3xl mx-auto">
            © 2026 Noctabooks. Todos los derechos reservados sobre el diseño, marca y estructura de la plataforma. Cada obra publicada pertenece exclusivamente a su autor/a registrado/a.
          </p>
        </footer>
      </main>

      {/* Fixed 5-Section Bottom Navigation Bar */}
      <nav
        aria-label="Navegación principal"
        className="fixed bottom-0 left-0 right-0 z-40 border-t border-[#5C1624] bg-[#0B090A]/95 backdrop-blur-md"
      >
        <div className="max-w-3xl mx-auto grid grid-cols-5 h-16 items-center">
          {[
            { id: 'inicio', label: 'Inicio', icon: Compass },
            { id: 'biblioteca', label: 'Mi Biblioteca', icon: BookMarked },
            { id: 'escribir', label: 'Escribir', icon: Feather },
            { id: 'envivo', label: 'En Vivo', icon: Radio },
            { id: 'perfil', label: 'Perfil', icon: User },
          ].map((item) => {
            const Icon = item.icon;
            const active = activeNav === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveNav(item.id as NavSection)}
                className={`flex flex-col items-center justify-center h-full px-1 transition-colors ${
                  active ? 'text-[#D4AF37]' : 'text-[#A89A8E] hover:text-[#F5EFE6]'
                }`}
              >
                <Icon className={`w-5 h-5 ${active ? 'stroke-[2.25]' : ''}`} />
                <span className="text-[10px] sm:text-[11px] font-medium mt-1 truncate max-w-full">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Modals & Drawers */}
      {studioNovel && (
        <CharacterStudioModal
          novel={studioNovel}
          currentReadingChapter={readingProgress[studioNovel.id] ?? 1}
          onClose={() => setStudioNovelId(null)}
          onAddCharacter={handleAddCharacter}
          onAddRelation={handleAddRelation}
          onUpdateCharacterPortraits={handleUpdateCharacterPortraits}
        />
      )}

      {reviewsTargetNovel && (
        <BookReviewsModal
          novel={reviewsTargetNovel}
          reviews={reviews}
          readerName={user.name}
          onClose={() => setReviewsTargetNovel(null)}
          onAddReview={handleAddReview}
          onReportComment={handleReportComment}
          onAccountSuspended={handleAccountSuspended}
        />
      )}

      {sharedListTarget && (
        <SharedListModal
          list={sharedListTarget}
          novels={novels}
          onClose={() => setSharedListTarget(null)}
          onOpenReader={(novelId) => handleOpenReader(novelId)}
          onToggleLike={handleToggleLikeReadingList}
        />
      )}

      <NotificationsDrawer
        open={showNotifications}
        notifications={notifications}
        userEmail={isAuthenticated ? user.email : undefined}
        isCreator={isPrimaryCreator}
        gmailConnected={true}
        gmailEmail={gmailSession.email || creatorEmail}
        onOpenCreatorGmailSettings={() => {
          setShowNotifications(false);
          setCreatorPanelInitialTab('avisos');
          setShowCreatorPanel(true);
        }}
        onClose={() => setShowNotifications(false)}
        onMarkAllRead={() => {
          if (!activeUserEmailKey) return;
          setUserNotificationsMap((prev) => {
            const nextList = (prev[activeUserEmailKey] ?? []).map((n) => ({
              ...n,
              read: true,
            }));
            saveUserNotifications(activeUserEmailKey, nextList).catch(() => {});
            return {
              ...prev,
              [activeUserEmailKey]: nextList,
            };
          });
        }}
      />

      {reportTarget && isAuthenticated && (
        <ReportModal
          targetType={reportTarget.type}
          targetId={reportTarget.id}
          targetTitle={reportTarget.title}
          reporterEmail={user.email}
          onClose={() => setReportTarget(null)}
          onSubmitted={(title, reason) =>
            handleReportSubmitted(reportTarget.type, reportTarget.id, title, reason)
          }
        />
      )}

      <HelpCenterModal
        open={showHelpCenter}
        user={user}
        isAuthenticated={isAuthenticated}
        platformConfig={platformConfig}
        userMessages={helpMessages.filter(
          (m) =>
            isAuthenticated &&
            (m.senderEmail || '').toLowerCase() === user.email.trim().toLowerCase(),
        )}
        onClose={() => setShowHelpCenter(false)}
        onRequireAuth={() => {
          setShowHelpCenter(false);
          setShowAuthModal(true);
        }}
        onSendHelpMessage={handleSendHelpMessage}
      />

      {showCreatorPanel && canAccessCreatorPanel && (
        <CreatorPanelModal
          creatorEmail={creatorEmail}
          isPrimaryCreator={isPrimaryCreator}
          usersDirectory={usersDirectory}
          novels={novels}
          reports={reports}
          founderCodes={founderCodes}
          creatorNotifications={creatorNotifications}
          helpMessages={helpMessages}
          platformConfig={platformConfig}
          initialTab={creatorPanelInitialTab}
          gmailSession={gmailSession}
          gmailBusy={gmailBusy}
          gmailStatusMsg={gmailStatusMsg}
          onConnectCreatorGmail={handleConnectCreatorGmail}
          onDisconnectCreatorGmail={handleDisconnectCreatorGmail}
          onSendPendingNotificationsToGmail={handleSendPendingNotificationsToGmail}
          onSendTestNotificationToGmail={handleSendTestNotificationToGmail}
          onClose={() => setShowCreatorPanel(false)}
          onUpdateCreatorEmail={(email) => handleConfigureCreatorAccess(email)}
          onToggleUserPlus={(userId) => {
            if (!isPrimaryCreator) return;
            const target = usersDirectory.find((u) => u.id === userId);
            if (!target) return;
            const nextPlus = !target.hasPlus;
            setUsersDirectory((prev) =>
              prev.map((u) => (u.id === userId ? { ...u, hasPlus: nextPlus } : u)),
            );
            updateDocInFirestore(COLLECTIONS.USERS, emailToDocId(target.email), {
              hasPlus: nextPlus,
            }).catch(() => {});
            if (target.email.toLowerCase() === user.email.toLowerCase()) {
              setUser((curr) => ({ ...curr, hasPlus: nextPlus }));
            }
          }}
          onToggleUserFounder={(userId) => {
            if (!isPrimaryCreator) return;
            const target = usersDirectory.find((u) => u.id === userId);
            if (!target) return;
            const nextFounder = !target.isFounder;
            setUsersDirectory((prev) =>
              prev.map((u) => (u.id === userId ? { ...u, isFounder: nextFounder } : u)),
            );
            updateDocInFirestore(COLLECTIONS.USERS, emailToDocId(target.email), {
              isFounder: nextFounder,
            }).catch(() => {});
            if (target.email.toLowerCase() === user.email.toLowerCase()) {
              setUser((curr) => ({ ...curr, isFounder: nextFounder }));
            }
            if (nextFounder) {
              setFounders((fPrev) => {
                if (fPrev.some((f) => f.name.toLowerCase() === target.name.toLowerCase())) {
                  return fPrev;
                }
                const newFounder: FounderAuthor = {
                  id: `auth_${target.id}`,
                  name: target.name,
                  specialty: 'Escritor/a Fundador/a',
                  bio: target.bio,
                  followers: 0,
                  novelsCount: novels.filter((n) => n.authorName === target.name).length,
                  isFollowing: false,
                };
                saveDocToFirestore(
                  COLLECTIONS.FOUNDERS,
                  newFounder.id,
                  newFounder as unknown as Record<string, unknown>,
                ).catch(() => {});
                return [newFounder, ...fPrev];
              });
            }
          }}
          onToggleUserDelegation={handleToggleUserDelegation}
          onToggleUserSuspend={(userId) => {
            const target = usersDirectory.find((u) => u.id === userId);
            if (!target) return;
            const nextSuspended = !target.suspended;
            setUsersDirectory((prev) =>
              prev.map((u) => (u.id === userId ? { ...u, suspended: nextSuspended } : u)),
            );
            updateDocInFirestore(COLLECTIONS.USERS, emailToDocId(target.email), {
              suspended: nextSuspended,
            }).catch(() => {});
          }}
          onToggleNovelFeatured={(novelId) => {
            const targetNovel = novels.find((n) => n.id === novelId);
            if (!targetNovel) return;
            const nextFeatured = !targetNovel.isFeatured;
            setNovels((prev) =>
              prev.map((n) => (n.id === novelId ? { ...n, isFeatured: nextFeatured } : n)),
            );
            updateDocInFirestore(COLLECTIONS.NOVELS, novelId, {
              isFeatured: nextFeatured,
            }).catch(() => {});
          }}
          onRestoreCopyrightNovel={handleRestoreCopyrightNovel}
          onDeleteNovel={(novelId) => {
            setNovels((prev) => prev.filter((n) => n.id !== novelId));
            deleteDocFromFirestore(COLLECTIONS.NOVELS, novelId).catch(() => {});
          }}
          onReportQuickAction={handleReportQuickAction}
          onReplyHelpMessage={handleReplyHelpMessage}
          onGenerateFounderCode={handleGenerateFounderCode}
          onUpdatePlatformConfig={handleUpdatePlatformConfig}
          onClearTestData={handleClearTestData}
          onSendGlobalPush={handleSendGlobalPush}
        />
      )}

      {(showAuthModal || suspendedInfo) && (
        <AuthGateModal
          suspendedInfo={suspendedInfo}
          platformConfig={platformConfig}
          creatorEmail={creatorEmail}
          usersDirectory={usersDirectory}
          canDismiss={!suspendedInfo}
          onClose={() => setShowAuthModal(false)}
          onAuthenticated={(newUser, referralCodeUsed) => {
            const cleanNewEmail = newUser.email.trim().toLowerCase();
            const canonicalizeEmail = (em: string) => {
              const [local, domain] = em.trim().toLowerCase().split('@');
              if (!domain) return em.trim().toLowerCase();
              return `${local.split('+')[0]}@${domain}`;
            };
            const canonicalNewEmail = canonicalizeEmail(cleanNewEmail);
            const isMatchingCreator = isCreatorEmailMatch(cleanNewEmail, creatorEmail);
            const existingAccount = usersDirectory.find(
              (u) => u.email.toLowerCase() === cleanNewEmail,
            );
            const idCollides =
              !existingAccount && usersDirectory.some((u) => u.id === newUser.id);
            const uniqueNewId = idCollides
              ? `usr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
              : newUser.id;

            const enrichedUser: UserAccount = existingAccount
              ? {
                  ...existingAccount,
                  name: newUser.name.trim() || existingAccount.name,
                  legalFirstName: newUser.legalFirstName?.trim() || existingAccount.legalFirstName,
                  legalLastName: newUser.legalLastName?.trim() || existingAccount.legalLastName,
                  securityQuestion: newUser.securityQuestion || existingAccount.securityQuestion,
                  securityAnswerHash:
                    newUser.securityAnswerHash || existingAccount.securityAnswerHash,
                  recoveryCodeHash: newUser.recoveryCodeHash || existingAccount.recoveryCodeHash,
                  gmailVerified: newUser.gmailVerified ?? existingAccount.gmailVerified,
                  passwordHash: newUser.passwordHash || existingAccount.passwordHash,
                  acceptedCopyrightDeclaration: true,
                  isCreator: isMatchingCreator,
                  isFounder: isMatchingCreator || existingAccount.isFounder,
                  hasPlus: isMatchingCreator || existingAccount.hasPlus,
                  hasAdminDelegation:
                    isMatchingCreator || Boolean(existingAccount.hasAdminDelegation),
                  role: isMatchingCreator
                    ? 'Creador/a de Noctabooks'
                    : existingAccount.role === 'Creador/a de Noctabooks'
                      ? 'Lector/a y Escritor/a'
                      : existingAccount.role,
                }
              : isMatchingCreator
                ? {
                    ...newUser,
                    id: uniqueNewId,
                    email: cleanNewEmail,
                    isCreator: true,
                    isFounder: true,
                    hasPlus: true,
                    hasAdminDelegation: true,
                    role: 'Creador/a de Noctabooks',
                  }
                : {
                    ...newUser,
                    id: uniqueNewId,
                    email: cleanNewEmail,
                    isCreator: false,
                    isFounder: false,
                    hasPlus: false,
                    hasAdminDelegation: false,
                    role: 'Lector/a y Escritor/a',
                  };

            // Process referral reward only for genuinely new distinct emails (anti-cheat)
            const normalizedRef = referralCodeUsed?.trim().toUpperCase();
            let unlockedInviterName: string | null = null;
            let unlockedInviterEmail: string | null = null;
            let inviterProgressMsg: string | null = null;

            const updatedDirWithNew = existingAccount
              ? usersDirectory.map((u) =>
                  u.email.toLowerCase() === cleanNewEmail ? enrichedUser : u,
                )
              : [enrichedUser, ...usersDirectory];

            const finalDirectory =
              !existingAccount && normalizedRef
                ? updatedDirWithNew.map((u) => {
                    if ((u.referralCode || '').toUpperCase() !== normalizedRef) return u;
                    if (canonicalizeEmail(u.email) === canonicalNewEmail) return u;
                    const existingRefs = u.referredEmails ?? [];
                    if (existingRefs.some((em) => canonicalizeEmail(em) === canonicalNewEmail)) {
                      return u;
                    }
                    const nextRefs = [...existingRefs, cleanNewEmail];
                    const unlockedNow = nextRefs.length >= 3 && !u.hasPlus;
                    if (unlockedNow) {
                      unlockedInviterName = u.name;
                      unlockedInviterEmail = u.email;
                    } else {
                      inviterProgressMsg = `${u.name} sumó 1 persona invitada con su código (${Math.min(3, nextRefs.length)}/3).`;
                    }
                    return {
                      ...u,
                      referredEmails: nextRefs,
                      hasPlus: u.hasPlus || nextRefs.length >= 3,
                    };
                  })
                : updatedDirWithNew;

            try {
              window.localStorage.setItem(SESSION_EMAIL_KEY, cleanNewEmail);
            } catch {
              // ignore
            }
            setFirestoreErrorSessionEmail(cleanNewEmail);
            setSessionEmail(cleanNewEmail);
            setUsersDirectory(finalDirectory);
            setUser(enrichedUser);
            setIsAuthenticated(true);
            setShowAuthModal(false);

            saveDocToFirestore(
              COLLECTIONS.USERS,
              emailToDocId(cleanNewEmail),
              enrichedUser as unknown as Record<string, unknown>,
            ).catch(() => {});

            if (!existingAccount && normalizedRef) {
              finalDirectory.forEach((u) => {
                if (
                  u.email.toLowerCase() !== cleanNewEmail &&
                  (u.referralCode || '').toUpperCase() === normalizedRef
                ) {
                  saveDocToFirestore(
                    COLLECTIONS.USERS,
                    emailToDocId(u.email),
                    u as unknown as Record<string, unknown>,
                  ).catch(() => {});
                }
              });
            }

            const hasExistingBellItems = (userNotificationsMap[cleanNewEmail] ?? []).length > 0;
            if (!existingAccount || !hasExistingBellItems) {
              enqueueNotificationForEmail(cleanNewEmail, {
                type: 'new_user',
                title: 'Cuenta +18 verificada en Noctabooks',
                detail: `¡Te damos la bienvenida, ${enrichedUser.name}! Verificaste tu mayoría de edad (+18) y aceptaste las Leyes y Derechos de Autor.`,
              });
            }

            if (!existingAccount) {
              pushCreatorAlert(
                {
                  type: 'new_user',
                  title: 'Nuevo usuario/a registrado/a (+18)',
                  detail: `${enrichedUser.name} creó una cuenta nueva y aceptó las Leyes y Derechos de Autor de Noctabooks.${inviterProgressMsg ? ` ${inviterProgressMsg}` : ''}`,
                },
                { senderName: enrichedUser.name, replyToEmail: cleanNewEmail },
              );
            }

            if (unlockedInviterName && unlockedInviterEmail) {
              const unlockTitle = '¡Felicitaciones! Noctabooks Plus desbloqueado gratis';
              const unlockDetail = `¡Felicitaciones, ${unlockedInviterName}! Alcanzaste 3 amigos o amigas invitados con tu código y activaste Noctabooks Plus GRATIS con tu insignia dorada.`;
              enqueueNotificationForEmail(unlockedInviterEmail, {
                type: 'follower',
                title: unlockTitle,
                detail: unlockDetail,
              });
              dispatchWebPushAlert({
                title: unlockTitle,
                body: unlockDetail,
                targetAudience: 'user',
                targetEmail: unlockedInviterEmail,
                type: 'follower',
                critical: true,
              });
            }
          }}
        />
      )}

      {activeVisualAlert && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-4 right-4 z-[80] w-[calc(100%-2rem)] max-w-sm rounded-2xl border border-[#D4AF37]/60 bg-[#170B10]/95 p-4 shadow-2xl backdrop-blur-md"
        >
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#D4AF37]/50 bg-[#5C1624] text-[#D4AF37]">
              <Volume2 className="w-4 h-4" />
            </div>
            <div
              className="min-w-0 flex-1 cursor-pointer"
              onClick={() => {
                setActiveVisualAlert(null);
                setShowNotifications(true);
              }}
            >
              <p className="text-[10px] uppercase tracking-widest text-[#D4AF37] font-semibold">
                Alerta Noctabooks
              </p>
              <p className="text-xs font-semibold text-[#F5EFE6] mt-0.5 truncate">
                {activeVisualAlert.title}
              </p>
              <p className="text-[11px] text-[#E3D8CA] mt-1 line-clamp-2 leading-relaxed">
                {activeVisualAlert.detail}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveVisualAlert(null)}
              className="p-1 text-[#A89A8E] hover:text-[#F5EFE6]"
              aria-label="Cerrar alerta visual"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
