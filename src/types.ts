export type NavSection = 'inicio' | 'biblioteca' | 'escribir' | 'envivo' | 'perfil';

export type NovelCategory =
  | 'Todas'
  | 'Romance'
  | 'Dark Romance'
  | 'Fantasía'
  | 'Thriller'
  | 'Misterio'
  | 'Paranormal'
  | 'Terror'
  | '+18'
  | 'Poesía';

export interface NotificationPreferences {
  newChapters: boolean;
  commentsOnOwnWorks: boolean;
  systemAlerts: boolean;
}

export interface ReadingGoal {
  period: 'daily' | 'monthly';
  targetMinutes: number;
  lastCelebratedPeriodKey?: string;
}

export interface UserAccount {
  id: string;
  name: string;
  email: string;
  dob: string;
  acceptedLaws: boolean;
  isFounder: boolean;
  isCreator?: boolean;
  hasAdminDelegation?: boolean;
  hasPlus?: boolean;
  suspended?: boolean;
  acceptedCopyrightDeclaration?: boolean;
  bio: string;
  role: string;
  createdAt: string;
  themePreference?: 'obsidiana' | 'burdeos' | 'pergamino';
  notificationPreferences?: NotificationPreferences;
  readingGoal?: ReadingGoal;
  plusWaitlistJoined?: boolean;
  referralCode?: string;
  referredByCode?: string;
  referredEmails?: string[];
  passwordHash?: string;
  legalFirstName?: string;
  legalLastName?: string;
  gmailVerified?: boolean;
  securityQuestion?: string;
  securityAnswerHash?: string;
  recoveryCodeHash?: string;
}

export type SceneDividerStyle = 'luna' | 'daga' | 'rosa' | 'estrellas';

export interface PlatformConfig {
  lawsTitle: string;
  lawsText: string;
  lawsConfirmationLabel: string;
  publicRegistrationEnabled: boolean;
  maintenanceMessage: string;
}

export interface FounderCode {
  id: string;
  code: string;
  createdAt: string;
  redeemedByName?: string;
  redeemedByEmail?: string;
  redeemedAt?: string;
}

export interface ModerationReport {
  id: string;
  targetType: 'chapter' | 'profile' | 'comment';
  targetId: string;
  targetTitle: string;
  reporterEmail: string;
  reason: string;
  createdAt: string;
  status:
    | 'Pendiente'
    | 'Advertida'
    | 'Contenido eliminado'
    | 'Usuario suspendido'
    | 'Resuelta'
    | 'Bloqueada';
  actionNote?: string;
}

export interface FounderAuthor {
  id: string;
  name: string;
  specialty: string;
  bio: string;
  followers: number;
  novelsCount: number;
  isFollowing?: boolean;
}

export interface ParagraphComment {
  id: string;
  paragraphIndex: number;
  authorName: string;
  text: string;
  quoteSnippet?: string;
  isSpoilerOrReread?: boolean;
  createdAt: string;
}

export type ChapterReactionKey = 'destroyed' | 'fire' | 'shocked' | 'next_now' | 'love_hate';

export interface ChapterReactionState {
  counts: Record<ChapterReactionKey, number>;
  userReaction?: ChapterReactionKey;
}

export type ChapterReactionsMap = Record<string, ChapterReactionState>;

export interface NovelGlossaryTerm {
  id: string;
  term: string;
  category: string;
  definition: string;
}

export interface ChapterPoll {
  id: string;
  question: string;
  options: Array<{
    id: string;
    label: string;
    votes: number;
  }>;
  userVotedOptionId?: string;
}

export interface Chapter {
  id: string;
  number: number;
  title: string;
  paragraphs: string[];
  publishedAt: string;
  wordCount: number;
  reads: number;
  soundtrack?: string;
  sceneDivider?: SceneDividerStyle;
  poll?: ChapterPoll;
  comments: ParagraphComment[];
}

export interface BookReview {
  id: string;
  novelId: string;
  authorName: string;
  rating: number;
  comment: string;
  vibes: string[];
  containsSpoilers: boolean;
  createdAt: string;
}

export interface ReadingStreakState {
  consecutiveNights: number;
  lastReadDate: string;
  midnightMinutes: number;
  totalReadingMinutes: number;
  unlockedBadges: string[];
  dailyMinutes?: Record<string, number>;
  monthlyMinutes?: Record<string, number>;
}

export interface ReadingBookmark {
  novelId: string;
  chapterIndex: number;
  chapterId: string;
  paragraphIndex: number;
  scrollY: number;
  excerpt?: string;
  updatedAt: string;
}

export interface ReadingStateRecord {
  id: string;
  userEmail: string;
  novelId: string;
  novelTitle: string;
  authorName: string;
  coverUrl?: string;
  chapterIndex: number;
  chapterNumber: number;
  chapterTitle: string;
  totalChapters: number;
  paragraphIndex?: number;
  progressPercent: number;
  lastReadAt: string;
  lastReadAtMs: number;
}

export type HighlightColor = 'gold' | 'burgundy' | 'mint' | 'sky' | 'pink';

export interface TextHighlight {
  id: string;
  novelId: string;
  chapterId: string;
  paragraphIndex: number;
  text: string;
  color: HighlightColor;
  createdAt: string;
}

export interface CharacterAttributes {
  gender: string;
  build: string;
  ageGroup: string;
  skinTone: string;
  faceShape: string;
  expression: string;
  hairStyle: string;
  hairLength: string;
  hairColor: string;
  eyeShape: string;
  eyeColor: string;
  specialTraits: string[];
  wardrobe: string;
  atmosphere: string;
}

export interface CharacterSecret {
  id: string;
  unlockChapter: number;
  title: string;
  description: string;
}

export interface CharacterProfile {
  id: string;
  novelId: string;
  name: string;
  role: string;
  age: number;
  height: string;
  personality: string;
  portraitUrl: string;
  profilePortraitUrl?: string;
  attributes: CharacterAttributes;
  secrets: CharacterSecret[];
  position: { x: number; y: number };
}

export type RelationType = 'Padres' | 'Hermanos' | 'Pareja' | 'Aliados' | 'Rivales';

export interface CharacterRelation {
  id: string;
  fromId: string;
  toId: string;
  type: RelationType;
  label?: string;
}

export interface Novel {
  id: string;
  title: string;
  authorId: string;
  authorName: string;
  authorIsFounder: boolean;
  coAuthorName?: string;
  coAuthorEmail?: string;
  isFeatured?: boolean;
  category: Exclude<NovelCategory, 'Todas'>;
  secondaryCategories?: Array<Exclude<NovelCategory, 'Todas'>>;
  isAdult: boolean;
  isPublicDomain?: boolean;
  publisherLabel?: string;
  tropes?: string[];
  triggerWarnings?: string[];
  sceneDivider?: SceneDividerStyle;
  synopsis: string;
  coverUrl: string;
  seriesName?: string;
  rating: number;
  readsCount: number;
  chapters: Chapter[];
  characters: CharacterProfile[];
  relations: CharacterRelation[];
  glossary?: NovelGlossaryTerm[];
  copyrightHidden?: boolean;
  copyrightReportReason?: string;
  originalityDeclared?: boolean;
  publishedAt: string;
}

export interface ReadingList {
  id: string;
  title: string;
  description: string;
  curatorName: string;
  novelIds: string[];
  shareSlug: string;
  isPublic: boolean;
  likesCount: number;
  likedByMe?: boolean;
  createdAt: string;
}

export type LibraryStatus = 'Terminado' | 'Leyendo' | 'Pendiente' | 'Abandonado';

export interface LibraryEntry {
  id: string;
  novelId?: string;
  title: string;
  author: string;
  authorColor: string;
  status: LibraryStatus;
  rating: number;
  exactDate: string;
  seriesLabel: string;
  personalNotes: string;
  coverUrl?: string;
  isbn?: string;
  category?: Exclude<NovelCategory, 'Todas'>;
  importedChapters?: Chapter[];
  sourceFormat?: 'Noctabooks' | 'PDF' | 'DOCX' | 'TXT' | 'EPUB' | 'ISBN' | 'Manual';
}

export interface SceneCard {
  id: string;
  chapterTitle: string;
  summary: string;
  pov: string;
  tension: 'Alta' | 'Media' | 'Clímax';
  done: boolean;
}

export interface GlossaryNote {
  id: string;
  term: string;
  category: 'Lugar' | 'Linaje' | 'Magia / Regla' | 'Objeto';
  description: string;
}

export interface VersionSnapshot {
  id: string;
  chapterTitle: string;
  wordCount: number;
  timestamp: string;
  authorshipHash: string;
  excerpt: string;
}

export interface BetaInvite {
  id: string;
  readerName: string;
  accessCode: string;
  status: 'Activo' | 'Revisado';
  feedback?: string;
}

export interface ScheduledRelease {
  id: string;
  novelTitle: string;
  chapterTitle: string;
  scheduledFor: string;
  status: 'Programado' | 'Publicado';
}

export interface WritingProject {
  id: string;
  title: string;
  category: Exclude<NovelCategory, 'Todas'>;
  tropes?: string[];
  triggerWarnings?: string[];
  coAuthorName?: string;
  coAuthorEmail?: string;
  sceneDivider?: SceneDividerStyle;
  dailyWordGoal: number;
  todayWordsWritten: number;
  chapters: Array<{
    id: string;
    number: number;
    title: string;
    content: string;
    soundtrack?: string;
    reads: number;
    highlightsCount: number;
    commentsCount: number;
    updatedAt: string;
  }>;
  scenes: SceneCard[];
  glossary: GlossaryNote[];
  versions: VersionSnapshot[];
  betaInvites: BetaInvite[];
}

export interface LiveRoom {
  id: string;
  title: string;
  bookTitle?: string;
  hostName: string;
  hostEmail?: string;
  hostIsFounder: boolean;
  mode: 'Video' | 'Audio';
  privacy: 'Pública' | 'Club de Fans';
  status: 'En Vivo' | 'Programada' | 'Finalizada';
  scheduledTime?: string;
  viewersCount: number;
  topic: string;
  createdAtMs?: number;
}

export interface LiveMessage {
  id: string;
  roomId: string;
  authorName: string;
  authorBadge?: string;
  text: string;
  isQuestion: boolean;
  isHighlighted: boolean;
  createdAt: string;
  createdAtMs?: number;
}

export interface AppNotification {
  id: string;
  type: 'follower' | 'chapter' | 'reply' | 'report' | 'founder_app' | 'new_user' | 'goal' | 'help_inbox';
  title: string;
  detail: string;
  timeAgo: string;
  read: boolean;
  gmailForwarded?: boolean;
  createdAtMs?: number;
}

export interface AwardCategory {
  id: string;
  period: 'mensual' | 'anual';
  genre: Exclude<NovelCategory, 'Todas'>;
  awardType: 'novela' | 'escritora';
  title: string;
  nominees: Array<{
    id: string;
    novelTitle: string;
    authorName: string;
    votes: number;
  }>;
  votedNomineeId?: string;
}

export interface FanClubPost {
  id: string;
  type: 'debate' | 'adelanto' | 'encuesta';
  authorName: string;
  title: string;
  body: string;
  createdAt: string;
  repliesCount: number;
  pollOptions?: Array<{ id: string; label: string; votes: number }>;
  votedOptionId?: string;
}

export type QuoteCardFormat = '1:1' | '4:5' | '9:16' | '16:9';

export type QuoteCardFontFamily = 'lora' | 'cormorant' | 'sans' | 'georgia' | 'mono';

export type QuoteCardAlign = 'left' | 'center' | 'right';

export type QuoteCardVerticalPosition = 'top' | 'center' | 'bottom';

export type QuoteCardFrameStyle = 'editorial' | 'doble' | 'esquinas' | 'resplandor' | 'ninguno';

export type QuoteCardBackgroundType = 'solid' | 'gradient' | 'template' | 'image';

export interface QuoteCardDesignConfig {
  format: QuoteCardFormat;
  fontFamily: QuoteCardFontFamily;
  fontSize: number;
  textAlign: QuoteCardAlign;
  lineHeight: number;
  letterSpacing: number;
  padding: number;
  verticalPosition: QuoteCardVerticalPosition;
  frameStyle: QuoteCardFrameStyle;
  frameColor: string;
  textColor: string;
  accentColor: string;
  backgroundType: QuoteCardBackgroundType;
  backgroundColor: string;
  backgroundGradient: string;
  templateId?: string;
  customImageUrl?: string;
  imagePosX: number;
  imagePosY: number;
  overlayOpacity: number;
  imageContrast: number;
  showChapter: boolean;
}

export interface SavedQuoteCard {
  id: string;
  novelId?: string;
  chapterId?: string;
  quoteText: string;
  novelTitle: string;
  chapterTitle: string;
  authorName: string;
  design: QuoteCardDesignConfig;
  createdAt: string;
  updatedAt: string;
}

export type HelpInboxCategory = 'mensaje' | 'funcion' | 'error' | 'colaboracion';

export interface HelpInboxMessage {
  id: string;
  category: HelpInboxCategory;
  subject: string;
  message: string;
  senderName: string;
  senderEmail?: string;
  createdAt: string;
  createdAtMs: number;
  status: 'Pendiente' | 'Respondido';
  creatorReply?: string;
  repliedAt?: string;
}


