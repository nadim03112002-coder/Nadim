// ─── WhatsApp-style Realtime Direct & Group Chat Service (Supabase Primary) ────────
import { ref, set, get, update, onValue, remove } from 'firebase/database';
import { collection, getDocs, limit, query } from 'firebase/firestore';
import { rtdb, db } from '../firebase';
import { supabase } from './supabaseClient';
import {
  isSupabaseSchemaReady,
  sbBatchDeleteDocuments,
  sbDeleteDocument,
  sbGetDocument,
  sbGetUsersPage,
  sbQueryCollectionWithIds,
  sbSetDocument,
  sbSubscribeCollection,
} from './supabaseDbAdapter';
import {
  notifyDirectMessageInBackground,
  notifyFriendRequestInBackground,
  notifyFriendAcceptedInBackground,
  notifyGroupMessageInBackground,
} from '../components/NotificationManager';

function sbSubscribeCollectionMap<T = any>(
  collectionPath: string,
  onMap: (rowsMap: Record<string, T>) => void
): () => void {
  let disposed = false;
  let unsub = () => {};

  const loadAndEmit = async () => {
    if (disposed) return;
    try {
      const ready = await isSupabaseSchemaReady();
      if (!ready || disposed) return;
      const rows = await sbQueryCollectionWithIds<T>(collectionPath);
      if (disposed || !Array.isArray(rows)) return;
      const map: Record<string, T> = {};
      for (const row of rows) {
        if (row?.id && row.data !== undefined) {
          map[row.id] = row.data;
        }
      }
      onMap(map);
    } catch {}
  };

  void loadAndEmit();
  void isSupabaseSchemaReady().then((ready) => {
    if (disposed || !ready) return;
    unsub = sbSubscribeCollection(collectionPath, () => {
      void loadAndEmit();
    });
  });

  return () => {
    disposed = true;
    try { unsub(); } catch {}
  };
}

export interface ChatContact {
  id: string;
  name: string;
  photoURL?: string;
  avatarUrl?: string;
  statusText?: string;
  isOnline?: boolean;
  lastSeen?: number;
  classLevel?: string;
  role?: string;
  subscriptionLevel?: string;
  subscriptionTier?: string;
  isPremium?: boolean;
  uid?: string;
  email?: string;
  displayId?: string;
  mobile?: string;
}

const getPushRecipientIds = (contact: Partial<ChatContact> | undefined, fallbackId: string): string[] =>
  Array.from(new Set([
    fallbackId,
    contact?.id,
    contact?.uid,
    contact?.email,
    contact?.displayId,
    contact?.mobile,
  ].filter((value): value is string => Boolean(value && String(value).trim())).map((value) => String(value).trim())));

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderPhoto?: string;
  senderColor?: string;
  text: string;
  timestamp: number;
  type?: 'TEXT' | 'VOICE' | 'IMAGE' | 'VIDEO' | 'DOUBT' | 'NOTE' | 'SYSTEM' | 'AUDIO';
  mediaUrl?: string;
  mediaUrls?: string[]; // Multiple photos (up to 10 at once)
  voiceDuration?: number; // seconds
  audioTitle?: string; // Original audio song / file name (e.g., song.mp3)
  audioSize?: number; // File size in bytes
  audioDuration?: number; // seconds
  doubtSubject?: string;
  status?: 'SENT' | 'DELIVERED' | 'READ';
  replyTo?: {
    id: string;
    senderName: string;
    text: string;
  };
  reactions?: Record<string, string>; // userId -> emoji
  deletedFor?: string[]; // userIds for whom message is deleted locally
  isDeletedForEveryone?: boolean; // true if deleted for everyone
  deliveredAt?: number; // timestamp when delivered to recipient
  readAt?: number; // timestamp when read by recipient
  readBy?: Record<string, number>; // userId -> timestamp
  readByRecipient?: boolean; // true if recipient explicitly opened and read this message
  seen?: boolean; // true if recipient has opened and seen the message
  delivered?: boolean; // true if delivered
  disappearingExpiresAt?: number; // epoch ms when message auto-deletes
  isSaved?: boolean; // Snapchat-style "Saved in Chat" (never vanishes until unsaved)
  savedBy?: Record<string, boolean>; // userId -> true
  isHd?: boolean; // High Quality (HD) indicator for crisp notes, formulas & diagrams
}

export interface FriendRequest {
  id: string; // `${fromId}_${toId}`
  fromId: string;
  fromName: string;
  fromPhoto?: string;
  fromRole?: string;
  fromUid?: string;
  fromEmail?: string;
  toId: string;
  toName: string;
  toPhoto?: string;
  toUid?: string;
  toEmail?: string;
  status: 'PENDING' | 'ACCEPTED' | 'REJECTED';
  timestamp: number;
  recipientKeys?: string[];
  senderKeys?: string[];
  targetIds?: string[];
}

export interface ChatGroup {
  id: string;
  name: string;
  emoji: string;
  subject: string;
  description: string;
  creatorId: string;
  creatorName: string;
  createdAt: number;
  memberCount: number;
  isPrivate: boolean; // false = Public (Anyone can join), true = Private (Admin approval needed)
  password?: string; // Optional password for private group direct entry
  members: Record<string, { id: string; name: string; role: 'ADMIN' | 'MEMBER'; joinedAt: number; photoURL?: string }>;
  joinRequests?: Record<string, { userId: string; userName: string; userPhoto?: string; requestedAt: number }>;
  lastMessage?: string;
  lastMessageTime?: number;
  lastMessageSender?: string;
  isOfficial?: boolean;
}

export interface ConversationSummary {
  id: string;
  isGroup: boolean;
  contact?: ChatContact;
  group?: ChatGroup;
  lastMessage: string;
  lastMessageTime: number;
  unreadCount: number;
  isPinned?: boolean;
}

// ── Default Seeded Classmates & Groups (Empty: Only real registered students appear) ────────────
export const INSTITUTE_CLASSMATES: ChatContact[] = [];

export const SEEDED_CONTACTS: ChatContact[] = INSTITUTE_CLASSMATES;

export const isSeededClassmate = (userId: string): boolean => {
  if (!userId) return false;
  return (
    userId.startsWith('student_') ||
    userId.startsWith('peer_') ||
    INSTITUTE_CLASSMATES.some((c) => isSameUser(c.id, userId))
  );
};

export const SEEDED_GROUPS: ChatGroup[] = [];

// ── Delete-For-Everyone Persistent Registry ─────────────────────────────────
const DELETED_FOR_EVERYONE_KEY = 'nsta_deleted_for_everyone';

export function getDeletedForEveryoneSet(): Set<string> {
  const set = new Set<string>();
  try {
    const raw = localStorage.getItem(DELETED_FOR_EVERYONE_KEY);
    if (raw) {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) {
        arr.forEach((id: string) => {
          if (id) set.add(id);
        });
      }
    }
  } catch {}
  return set;
}

export function addMessageToDeletedForEveryone(msgId: string): void {
  if (!msgId) return;
  try {
    const set = getDeletedForEveryoneSet();
    if (!set.has(msgId)) {
      set.add(msgId);
      const arr = Array.from(set).slice(-2000);
      localStorage.setItem(DELETED_FOR_EVERYONE_KEY, JSON.stringify(arr));
    }
  } catch {}
}

export function isMessageDeletedForEveryone(msgId?: string | null): boolean {
  if (!msgId) return false;
  return getDeletedForEveryoneSet().has(msgId);
}

// Helper to check if a message is deleted for a specific user (Persistent local cache)
export function getDeletedForMeSet(userId: string): Set<string> {
  if (!userId) return new Set();
  const set = new Set<string>();
  try {
    const raw1 = localStorage.getItem(`nsta_deleted_for_me_${userId}`);
    if (raw1) JSON.parse(raw1).forEach((id: string) => set.add(id));
    const cleanId = sanitizeRtdbKey(userId);
    if (cleanId && cleanId !== userId) {
      const raw2 = localStorage.getItem(`nsta_deleted_for_me_${cleanId}`);
      if (raw2) JSON.parse(raw2).forEach((id: string) => set.add(id));
    }
  } catch {}
  return set;
}

export function addMessageToDeletedForMe(userId: string, msgId: string): void {
  if (!userId || !msgId) return;
  try {
    const set = getDeletedForMeSet(userId);
    set.add(msgId);
    const serialized = JSON.stringify(Array.from(set));
    localStorage.setItem(`nsta_deleted_for_me_${userId}`, serialized);
    const cleanId = sanitizeRtdbKey(userId);
    if (cleanId && cleanId !== userId) {
      localStorage.setItem(`nsta_deleted_for_me_${cleanId}`, serialized);
    }
  } catch {}
}

export function isMessageDeletedForUser(userId: string, m: ChatMessage): boolean {
  if (!m || !m.id) return false;
  // If deleted for everyone, it is completely purged and neither sender nor recipient sees it
  if (
    m.isDeletedForEveryone ||
    (m as any).deletedCompletely ||
    m.text === '🚫 This message was deleted' ||
    isMessageDeletedForEveryone(m.id)
  ) {
    return true;
  }
  if (!userId) return false;
  // 1. Check local persistent delete-for-me set
  const localSet = getDeletedForMeSet(userId);
  if (localSet.has(m.id)) return true;

  // 2. Check deletedFor property on message object
  if (m.deletedFor) {
    const cleanUser = sanitizeRtdbKey(userId);
    if (Array.isArray(m.deletedFor)) {
      if (m.deletedFor.includes(userId) || (cleanUser && m.deletedFor.includes(cleanUser))) return true;
    } else if (typeof m.deletedFor === 'object') {
      const df = m.deletedFor as any;
      if (df[userId] || (cleanUser && df[cleanUser])) return true;
    }
  }
  return false;
}

// Helper to sanitize keys/paths for Firebase Realtime Database
export const sanitizeRtdbKey = (s: string): string => {
  return (s || '').replace(/[.#$[\]/]/g, '_');
};

/**
 * Robust user ID comparison across raw IDs, sanitized IDs, numbers, and strings.
 * Ensures the sender is never confused with the recipient.
 */
export const isSameUser = (id1?: string | number | null, id2?: string | number | null): boolean => {
  if (id1 === undefined || id1 === null || id2 === undefined || id2 === null) return false;
  const s1 = String(id1).trim().toLowerCase();
  const s2 = String(id2).trim().toLowerCase();
  if (!s1 || !s2) return false;
  if (s1 === s2) return true;
  return sanitizeRtdbKey(s1) === sanitizeRtdbKey(s2);
};

// Helper to remove any undefined fields before writing to Firebase
export const cleanPayload = (obj: any): any => {
  if (obj === null || obj === undefined) return null;
  if (typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) return obj.map(cleanPayload);
  const out: any = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      out[k] = typeof v === 'object' && v !== null ? cleanPayload(v) : v;
    }
  }
  return out;
};

// Helper to generate consistent conversation ID for two users
export const getDirectConversationId = (uid1: string, uid2: string): string => {
  return [sanitizeRtdbKey(uid1), sanitizeRtdbKey(uid2)].sort().join('_');
};

// Keep realtime subscriptions bounded. Imported profiles can expose many
// aliases, but the stable account ID, profile UID, and auth UID are enough to
// bridge the known document/auth identity mismatch without opening dozens of
// RTDB listeners for one chat.
const MAX_DIRECT_ID_ALIASES = 3;
const getDirectIdentityIds = (primary: string, aliases: string[] = []): string[] =>
  Array.from(new Set([primary, ...aliases].filter(Boolean))).slice(0, MAX_DIRECT_ID_ALIASES);

// Distinct colors for group member name highlights (WhatsApp style)
const NAME_COLORS = [
  '#0284c7', '#059669', '#d97706', '#dc2626', '#7c3aed',
  '#db2777', '#0891b2', '#4f46e5', '#ca8a04', '#0d9488'
];

export const getMemberNameColor = (name: string): string => {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  const index = Math.abs(hash) % NAME_COLORS.length;
  return NAME_COLORS[index];
};

// ── Send Private 1-on-1 Message ───────────────────────────────────────────────
export const sendPrivateMessage = async (
  myUserId: string,
  myUserName: string,
  myPhoto: string | undefined,
  peerUserId: string,
  text: string,
  type: ChatMessage['type'] = 'TEXT',
  extra?: {
    mediaUrl?: string;
    mediaUrls?: string[];
    voiceDuration?: number;
    audioTitle?: string;
    audioSize?: number;
    audioDuration?: number;
    doubtSubject?: string;
    replyTo?: any;
    isHd?: boolean;
    recipientIds?: string[];
    senderIds?: string[];
  }
): Promise<ChatMessage> => {
  const convId = getDirectConversationId(myUserId, peerUserId);
  const msgId = `msg_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const timestamp = Date.now();

  // Fail-safe check: Do not send message if user is blocked
  try {
    const myBlocked = getLocalBlockedUsers(myUserId);
    if (myBlocked.some((b) => isSameUser(b.id, peerUserId))) {
      throw new Error('Aapne is user ko block kiya hua hai. Pehle unblock karein.');
    }
  } catch (err: any) {
    if (err?.message?.includes('block')) throw err;
  }

  // Freshly sent messages have SENT status, NOT READ!
  // Read/Seen will only happen when recipient opens and views the thread.
  const message: ChatMessage = {
    id: msgId,
    senderId: myUserId,
    senderName: myUserName,
    ...(myPhoto ? { senderPhoto: myPhoto } : {}),
    text: text.trim(),
    timestamp,
    type,
    status: 'SENT',
    seen: false,
    delivered: false,
    readByRecipient: false,
    readAt: undefined,
    ...(extra?.mediaUrl ? { mediaUrl: extra.mediaUrl } : {}),
    ...(extra?.mediaUrls && extra.mediaUrls.length > 0 ? { mediaUrls: extra.mediaUrls } : {}),
    ...(extra?.voiceDuration ? { voiceDuration: extra.voiceDuration } : {}),
    ...(extra?.audioTitle ? { audioTitle: extra.audioTitle } : {}),
    ...(extra?.audioSize ? { audioSize: extra.audioSize } : {}),
    ...(extra?.audioDuration ? { audioDuration: extra.audioDuration } : {}),
    ...(extra?.doubtSubject ? { doubtSubject: extra.doubtSubject } : {}),
    ...(extra?.replyTo ? { replyTo: extra.replyTo } : {}),
    ...(extra?.isHd ? { isHd: true } : {}),
  };

  // 1. Save to local storage IMMEDIATELY so it never gets lost
  saveLocalMessage(`dm_${convId}`, message, myUserId);

  const payload = cleanPayload(message);

  // 2. Try Firebase RTDB. A user can have more than one identity in the
  // imported data (Firestore document id, auth uid, email/display id). Write
  // to every known sender/recipient pair so both clients resolve the same
  // conversation even when they use different identity fields.
  const senderIds = getDirectIdentityIds(myUserId, extra?.senderIds);
  const recipientIds = getDirectIdentityIds(peerUserId, extra?.recipientIds);
  const conversationIds = Array.from(
    new Set(senderIds.flatMap((senderId) =>
      recipientIds.map((recipientId) => getDirectConversationId(senderId, recipientId))
    ))
  );
  try {
    await Promise.allSettled(
      conversationIds.map(async (conversationId) => {
        await sbSetDocument(`chat/whatsapp_direct/${conversationId}/${msgId}`, payload, false).catch(() => false);
        await set(ref(rtdb, `chat/whatsapp_direct/${conversationId}/${msgId}`), payload).catch(() => {});
      })
    );
  } catch (err) {
    console.warn('[WhatsApp] Cloud write error:', err);
  }

  if (!peerUserId.startsWith('peer_') && myUserId !== peerUserId) {
    void notifyDirectMessageInBackground({
      recipientIds: extra?.recipientIds?.length
        ? extra.recipientIds
        : getPushRecipientIds(undefined, peerUserId),
      senderId: myUserId,
      senderName: myUserName || 'NSTA Student',
      senderPhoto: myPhoto,
      message: message.text,
      messageType: message.type,
      url: '/?open=messenger',
    });
  }

  // 3. Firestore completely bypass (Zero Firestore Write - saves 20,000 write quota)
  // Chat runs 100% on RTDB + LocalStorage + Telegram Vault

  // 4. Automated friendly peer response if chatting with bot or seeded contact
  if (peerUserId.startsWith('peer_')) {
    setTimeout(() => {
      triggerPeerReply(convId, peerUserId, text, myUserName);
    }, 1200);
  }

  return message;
};

// ── Send Group Message ───────────────────────────────────────────────────────
export const sendGroupMessage = async (
  groupId: string,
  myUserId: string,
  myUserName: string,
  myPhoto: string | undefined,
  text: string,
  type: ChatMessage['type'] = 'TEXT',
  extra?: { mediaUrl?: string; mediaUrls?: string[]; voiceDuration?: number; audioTitle?: string; audioSize?: number; audioDuration?: number; doubtSubject?: string; replyTo?: any; isHd?: boolean }
): Promise<ChatMessage> => {
  const msgId = `grp_msg_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const timestamp = Date.now();
  const color = getMemberNameColor(myUserName);

  const message: ChatMessage = {
    id: msgId,
    senderId: myUserId,
    senderName: myUserName,
    ...(myPhoto ? { senderPhoto: myPhoto } : {}),
    senderColor: color,
    text: text.trim(),
    timestamp,
    type,
    status: 'SENT',
    seen: false,
    readAt: undefined,
    ...(extra?.mediaUrl ? { mediaUrl: extra.mediaUrl } : {}),
    ...(extra?.mediaUrls && extra.mediaUrls.length > 0 ? { mediaUrls: extra.mediaUrls } : {}),
    ...(extra?.voiceDuration ? { voiceDuration: extra.voiceDuration } : {}),
    ...(extra?.audioTitle ? { audioTitle: extra.audioTitle } : {}),
    ...(extra?.audioSize ? { audioSize: extra.audioSize } : {}),
    ...(extra?.audioDuration ? { audioDuration: extra.audioDuration } : {}),
    ...(extra?.doubtSubject ? { doubtSubject: extra.doubtSubject } : {}),
    ...(extra?.replyTo ? { replyTo: extra.replyTo } : {}),
    ...(extra?.isHd ? { isHd: true } : {}),
  };

  // 1. Local storage save first
  saveLocalMessage(`group_${groupId}`, message, myUserId);

  const payload = cleanPayload(message);

  // 2. Write to Supabase (Primary) + RTDB mirror
  try {
    await sbSetDocument(`chat/whatsapp_groups/${groupId}/${msgId}`, payload, false).catch(() => false);

    const existingMeta = await sbGetDocument<any>(`chat/whatsapp_group_meta/${groupId}`).catch(() => null);
    const metaLastFields = {
      lastMessage: `${myUserName.split(' ')[0]}: ${text.slice(0, 40)}`,
      lastMessageTime: timestamp,
      lastMessageSender: myUserName,
    };
    if (existingMeta && typeof existingMeta === 'object') {
      await sbSetDocument(`chat/whatsapp_group_meta/${groupId}`, { ...existingMeta, ...metaLastFields }, false).catch(() => false);
    }

    const msgRef = ref(rtdb, `chat/whatsapp_groups/${groupId}/${msgId}`);
    await set(msgRef, payload).catch(() => {});

    // Update group meta last message in RTDB
    const metaRef = ref(rtdb, `chat/whatsapp_group_meta/${groupId}`);
    await update(metaRef, metaLastFields).catch(() => {});

    // Notify other group members in background
    try {
      let meta = existingMeta;
      if (!meta) {
        const metaSnap = await get(metaRef);
        if (metaSnap.exists()) meta = metaSnap.val();
      }
      if (meta) {
        const memberIds = Object.keys(meta.members || {}).filter((id) => id !== myUserId);
        if (memberIds.length > 0) {
          void notifyGroupMessageInBackground({
            recipientIds: memberIds,
            groupId,
            groupName: meta.name || 'Study Group',
            senderId: myUserId,
            senderName: myUserName,
            senderPhoto: myPhoto,
            message: text,
            messageType: type,
            url: '/?open=messenger',
          });
        }
      }
    } catch (_) {}
  } catch (err) {
    console.warn('[WhatsApp] Group write fallback:', err);
  }

  // 3. Firestore completely bypass (Zero Firestore Write - saves 20,000 write quota)
  // Group chat runs 100% on RTDB + LocalStorage + Telegram Vault

  return message;
};

// ── Subscribe to Direct Messages ─────────────────────────────────────────────
export const subscribeToDirectMessages = (
  myUserId: string,
  peerUserId: string,
  callback: (messages: ChatMessage[]) => void,
  myUserIds: string[] = [],
  peerUserIds: string[] = []
): (() => void) => {
  const myIds = getDirectIdentityIds(myUserId, myUserIds);
  const peerIds = getDirectIdentityIds(peerUserId, peerUserIds);
  const conversationIds = Array.from(
    new Set(myIds.flatMap((myId) =>
      peerIds.map((peerId) => getDirectConversationId(myId, peerId))
    ))
  );
  const cacheKey = `dm_${getDirectConversationId(myUserId, peerUserId)}`;

  // Emit all known local aliases immediately for zero loading wait.
  const initialLocal = Array.from(
    new Map(
      conversationIds
        .flatMap((conversationId) => getLocalMessages(`dm_${conversationId}`, myUserId))
        .map((message) => [message.id, message] as const)
    ).values()
  ).sort((a, b) => a.timestamp - b.timestamp);
  if (initialLocal.length > 0) {
    callback(initialLocal);
  } else {
    callback(getStarterPeerMessages(peerUserId));
  }

  const remoteBuckets = new Map<string, ChatMessage[]>();
  let mergeScheduled = false;
  const scheduleMergeAndEmit = () => {
    if (mergeScheduled) return;
    mergeScheduled = true;
    queueMicrotask(() => {
      mergeScheduled = false;
      mergeAndEmit();
    });
  };

  // Merging logic that prevents messages from disappearing while strictly filtering out deleted messages
  const mergeAndEmit = () => {
    const freshLocal = conversationIds.flatMap((conversationId) =>
      getLocalMessages(`dm_${conversationId}`, myUserId)
    );
    const map = new Map<string, ChatMessage>();

    // 1. Seed with local messages (filtering out deleted for me & deleted for everyone)
    freshLocal.forEach((m) => {
      if (m && m.id && !isMessageDeletedForUser(myUserId, m) && !isMessageDeletedForEveryone(m.id)) {
        map.set(m.id, m);
      }
    });

    // 2. Process incoming messages (strictly dropping messages deleted for me or deleted for everyone)
    Array.from(remoteBuckets.values()).flat().forEach((m) => {
      if (!m || !m.id) return;
      if (
        m.isDeletedForEveryone ||
        (m as any).deletedCompletely ||
        m.text === '🚫 This message was deleted' ||
        isMessageDeletedForEveryone(m.id)
      ) {
        addMessageToDeletedForEveryone(m.id);
        map.delete(m.id);
        return;
      }
      if (isMessageDeletedForUser(myUserId, m)) {
        map.delete(m.id);
        return;
      }
      map.set(m.id, m);
    });

    const combined = Array.from(map.values())
      .filter((m) => !isMessageDeletedForUser(myUserId, m) && !isMessageDeletedForEveryone(m.id))
      .sort((a, b) => a.timestamp - b.timestamp);

    setLocalMessages(cacheKey, combined, myUserId);
    callback(combined);
  };

  const unsubs: Array<() => void> = [];

  // 1. Supabase (Primary) + RTDB listeners for every known identity-pair room.
  conversationIds.forEach((conversationId) => {
    const unsubSb = sbSubscribeCollectionMap<ChatMessage>(
      `chat/whatsapp_direct/${conversationId}`,
      (val) => {
        remoteBuckets.set(`sb_${conversationId}`, Object.values(val || {}));
        scheduleMergeAndEmit();
      }
    );
    unsubs.push(unsubSb);

    const msgRef = ref(rtdb, `chat/whatsapp_direct/${conversationId}`);
    const unsubRtdb = onValue(
      msgRef,
      (snapshot) => {
        const val = snapshot.val();
        remoteBuckets.set(
          `rtdb_${conversationId}`,
          val && typeof val === 'object' ? (Object.values(val) as ChatMessage[]) : []
        );
        scheduleMergeAndEmit();
      },
      () => {
        remoteBuckets.set(`rtdb_${conversationId}`, []);
        scheduleMergeAndEmit();
      }
    );
    unsubs.push(unsubRtdb);
  });

  // Deletion metadata stays on the primary room.
  const processDeletedRegistry = (val: Record<string, any> | null | undefined) => {
    if (val && typeof val === 'object') {
      let hasNew = false;
      Object.keys(val).forEach((id) => {
        if (!isMessageDeletedForEveryone(id)) {
          addMessageToDeletedForEveryone(id);
          hasNew = true;
        }
      });
      if (hasNew) scheduleMergeAndEmit();
    }
  };

  unsubs.push(
    sbSubscribeCollectionMap<any>(`chat/whatsapp_direct_deleted/${conversationIds[0]}`, processDeletedRegistry)
  );

  const deletedRef = ref(rtdb, `chat/whatsapp_direct_deleted/${conversationIds[0]}`);
  const unsubDeleted = onValue(
    deletedRef,
    (snapshot) => {
      processDeletedRegistry(snapshot.val());
    },
    () => {}
  );
  unsubs.push(unsubDeleted);

  // Firestore listener disabled to ensure 0 Firestore read quota consumption
  return () => {
    unsubs.forEach((unsubscribe) => unsubscribe());
  };
};

// ── Subscribe to Group Messages ──────────────────────────────────────────────
export const subscribeToGroupMessages = (
  groupId: string,
  callback: (messages: ChatMessage[]) => void,
  currentUserId?: string
): (() => void) => {
  const cacheKey = `group_${groupId}`;

  const initialLocal = getLocalMessages(cacheKey, currentUserId);
  if (initialLocal.length > 0) {
    callback(initialLocal);
  } else {
    callback(getStarterGroupMessages(groupId));
  }

  const mergeAndEmit = (incoming: ChatMessage[]) => {
    const freshLocal = getLocalMessages(cacheKey, currentUserId);
    const map = new Map<string, ChatMessage>();

    freshLocal.forEach((m) => {
      if (
        m &&
        m.id &&
        (!currentUserId || !isMessageDeletedForUser(currentUserId, m)) &&
        !isMessageDeletedForEveryone(m.id)
      ) {
        map.set(m.id, m);
      }
    });

    incoming.forEach((m) => {
      if (!m || !m.id) return;
      if (
        m.isDeletedForEveryone ||
        (m as any).deletedCompletely ||
        m.text === '🚫 This message was deleted' ||
        isMessageDeletedForEveryone(m.id)
      ) {
        addMessageToDeletedForEveryone(m.id);
        map.delete(m.id);
        return;
      }
      if (currentUserId && isMessageDeletedForUser(currentUserId, m)) {
        map.delete(m.id);
        return;
      }
      map.set(m.id, m);
    });

    const combined = Array.from(map.values())
      .filter((m) => (!currentUserId || !isMessageDeletedForUser(currentUserId, m)) && !isMessageDeletedForEveryone(m.id))
      .sort((a, b) => a.timestamp - b.timestamp);

    setLocalMessages(cacheKey, combined, currentUserId);
    callback(combined);
  };

  let sbMsgs: ChatMessage[] = [];
  let rtdbMsgs: ChatMessage[] = [];
  const emitMergedGroup = () => {
    const combined = [...sbMsgs, ...rtdbMsgs];
    if (combined.length > 0) {
      mergeAndEmit(combined);
    } else {
      const freshLocal = getLocalMessages(cacheKey, currentUserId);
      callback(freshLocal.length > 0 ? freshLocal : getStarterGroupMessages(groupId));
    }
  };

  const unsubSb = sbSubscribeCollectionMap<ChatMessage>(`chat/whatsapp_groups/${groupId}`, (val) => {
    sbMsgs = Object.values(val || {});
    emitMergedGroup();
  });

  const msgRef = ref(rtdb, `chat/whatsapp_groups/${groupId}`);
  const unsubRtdb = onValue(
    msgRef,
    (snapshot) => {
      const val = snapshot.val();
      rtdbMsgs = val && typeof val === 'object' ? (Object.values(val) as ChatMessage[]) : [];
      emitMergedGroup();
    },
    () => {
      emitMergedGroup();
    }
  );

  // Real-time listener for deleted-for-everyone registry in this group
  const processGroupDeleted = (val: Record<string, any> | null | undefined) => {
    if (val && typeof val === 'object') {
      let hasNew = false;
      Object.keys(val).forEach((id) => {
        if (!isMessageDeletedForEveryone(id)) {
          addMessageToDeletedForEveryone(id);
          hasNew = true;
        }
      });
      if (hasNew) {
        const freshLocal = getLocalMessages(cacheKey, currentUserId);
        callback(freshLocal);
      }
    }
  };

  const unsubSbDeleted = sbSubscribeCollectionMap<any>(`chat/whatsapp_group_deleted/${groupId}`, processGroupDeleted);
  const deletedRef = ref(rtdb, `chat/whatsapp_group_deleted/${groupId}`);
  const unsubDeleted = onValue(
    deletedRef,
    (snapshot) => {
      processGroupDeleted(snapshot.val());
    },
    () => {}
  );

  // Firestore listener disabled to ensure 0 Firestore read quota consumption
  return () => {
    unsubSb();
    unsubRtdb();
    unsubSbDeleted();
    unsubDeleted();
  };
};

// ── Create New Group ─────────────────────────────────────────────────────────
export const createWhatsAppGroup = async (
  creatorId: string,
  creatorName: string,
  groupData: { name: string; emoji: string; subject: string; description: string; isPrivate?: boolean; password?: string }
): Promise<ChatGroup> => {
  const groupId = `group_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
  const isPrivate = !!groupData.isPrivate;
  const password = isPrivate ? (groupData.password?.trim() || '') : '';
  const newGroup: ChatGroup = {
    id: groupId,
    name: groupData.name.trim(),
    emoji: groupData.emoji || '👥',
    subject: groupData.subject || 'General Study',
    description: groupData.description || 'Study & Doubts Group',
    creatorId,
    creatorName,
    createdAt: Date.now(),
    memberCount: 1,
    isPrivate,
    password,
    members: {
      [creatorId]: { id: creatorId, name: creatorName, role: 'ADMIN', joinedAt: Date.now() },
    },
    joinRequests: {},
    lastMessage: isPrivate ? '🔒 Private group ban gaya hai (Password / Admin approval)' : '🌐 Public group create ho gaya hai!',
    lastMessageTime: Date.now(),
    lastMessageSender: creatorName,
  };

  try {
    const initMsg = {
      id: 'msg_init',
      senderId: 'SYSTEM',
      senderName: 'System',
      text: `🎉 ${creatorName} ne "${groupData.name}" (${isPrivate ? '🔒 Private Group' : '🌐 Public Group'}) banaya. Sabhi study members ka swagat hai!`,
      timestamp: Date.now(),
      type: 'SYSTEM',
      status: 'READ',
    };
    await sbSetDocument(`chat/whatsapp_group_meta/${groupId}`, newGroup, false).catch(() => false);
    await sbSetDocument(`chat/whatsapp_groups/${groupId}/msg_init`, initMsg, false).catch(() => false);
    await set(ref(rtdb, `chat/whatsapp_group_meta/${groupId}`), newGroup).catch(() => {});
    await set(ref(rtdb, `chat/whatsapp_groups/${groupId}/msg_init`), initMsg).catch(() => {});
  } catch (e) {
    console.warn('[Nsta Messenger] Error saving group in cloud, saving locally:', e);
  }

  // Save to local storage list
  const groups = getLocalGroups();
  groups.unshift(newGroup);
  localStorage.setItem('wa_study_groups', JSON.stringify(groups));

  return newGroup;
};

/**
 * Toggle Group Privacy (Public <-> Private) and set optional password
 */
export const updateGroupPrivacy = async (
  groupId: string,
  isPrivate: boolean,
  password?: string,
  adminName?: string
): Promise<boolean> => {
  const cleanPassword = isPrivate ? (password?.trim() || '') : '';
  const groups = getLocalGroups();
  const localTarget = groups.find((g) => g.id === groupId);
  try {
    const existingMeta =
      (await sbGetDocument<ChatGroup>(`chat/whatsapp_group_meta/${groupId}`).catch(() => null)) ||
      localTarget;
    if (existingMeta) {
      await sbSetDocument(
        `chat/whatsapp_group_meta/${groupId}`,
        { ...existingMeta, isPrivate, password: cleanPassword },
        false
      ).catch(() => false);
    }
    const msgId = `priv_${Date.now()}`;
    const privMsg = {
      id: msgId,
      senderId: 'SYSTEM',
      senderName: 'System',
      text: `⚙️ Admin ${adminName || 'Admin'} ne group ko ${isPrivate ? '🔒 Private' : '🌐 Public'} kar diya hai.${isPrivate && cleanPassword ? ' (Password set kiya gaya)' : ''}`,
      timestamp: Date.now(),
      type: 'SYSTEM',
      status: 'READ',
    };
    await sbSetDocument(`chat/whatsapp_groups/${groupId}/${msgId}`, privMsg, false).catch(() => false);

    const metaRef = ref(rtdb, `chat/whatsapp_group_meta/${groupId}`);
    await update(metaRef, { isPrivate, password: cleanPassword }).catch(() => {});
    await set(ref(rtdb, `chat/whatsapp_groups/${groupId}/${msgId}`), privMsg).catch(() => {});
  } catch (e) {
    console.warn('[Nsta Messenger] Error updating group privacy:', e);
  }

  // Update local storage
  if (localTarget) {
    localTarget.isPrivate = isPrivate;
    localTarget.password = cleanPassword;
    localStorage.setItem('wa_study_groups', JSON.stringify(groups));
  }
  return true;
};

/**
 * Directly join a private group if the password is correct
 */
export const joinPrivateGroupByPassword = async (
  groupId: string,
  enteredPassword: string,
  user: { id: string; name: string; photoURL?: string }
): Promise<{ success: boolean; error?: string }> => {
  const groups = getLocalGroups();
  let target = groups.find((g) => g.id === groupId);

  try {
    const sbMeta = await sbGetDocument<ChatGroup>(`chat/whatsapp_group_meta/${groupId}`).catch(() => null);
    if (sbMeta) {
      target = sbMeta;
    } else {
      const snap = await get(ref(rtdb, `chat/whatsapp_group_meta/${groupId}`));
      if (snap.exists()) {
        const val = snap.val();
        if (val) target = val;
      }
    }
  } catch (e) {
    console.warn('[Nsta Messenger] Error fetching group meta for password check:', e);
  }

  if (!target) {
    return { success: false, error: 'Group nahi mila' };
  }

  const groupPass = (target.password || '').trim();
  const userPass = (enteredPassword || '').trim();

  if (!groupPass) {
    return {
      success: false,
      error: 'Is group par password set nahi hai. Kripya Admin ko "Request to Join" bhejein.',
    };
  }

  if (groupPass !== userPass) {
    return {
      success: false,
      error: 'Galat password! Sahi password dalein ya Admin ko Request to Join bhejein.',
    };
  }

  // Password matched! Add as member
  await joinPublicGroup(groupId, user);
  // Also remove joinRequest if any
  try {
    const latestMeta = await sbGetDocument<ChatGroup>(`chat/whatsapp_group_meta/${groupId}`).catch(() => null);
    if (latestMeta?.joinRequests && latestMeta.joinRequests[user.id]) {
      const nextJoinRequests = { ...latestMeta.joinRequests };
      delete nextJoinRequests[user.id];
      await sbSetDocument(
        `chat/whatsapp_group_meta/${groupId}`,
        { ...latestMeta, joinRequests: nextJoinRequests },
        false
      ).catch(() => false);
    }
    await remove(ref(rtdb, `chat/whatsapp_group_meta/${groupId}/joinRequests/${user.id}`)).catch(() => {});
  } catch {}

  return { success: true };
};

// ── Group Join & Membership Management ───────────────────────────────────────

/**
 * Join a Public Group directly (No approval needed).
 */
export const joinPublicGroup = async (
  groupId: string,
  user: { id: string; name: string; photoURL?: string }
): Promise<boolean> => {
  const groups = getLocalGroups();
  const localTarget = groups.find((g) => g.id === groupId);
  const memberPayload = {
    id: user.id,
    name: user.name,
    role: 'MEMBER' as const,
    joinedAt: Date.now(),
    photoURL: user.photoURL || '',
  };
  try {
    const existingMeta =
      (await sbGetDocument<ChatGroup>(`chat/whatsapp_group_meta/${groupId}`).catch(() => null)) ||
      localTarget;
    if (existingMeta) {
      const nextMembers = { ...(existingMeta.members || {}), [user.id]: memberPayload };
      await sbSetDocument(
        `chat/whatsapp_group_meta/${groupId}`,
        { ...existingMeta, members: nextMembers, memberCount: Object.keys(nextMembers).length },
        false
      ).catch(() => false);
    }

    const msgId = `join_${Date.now()}_${Math.random().toString(36).substring(2, 5)}`;
    const joinMsg = {
      id: msgId,
      senderId: 'SYSTEM',
      senderName: 'System',
      text: `👋 ${user.name} ne group join kar liya!`,
      timestamp: Date.now(),
      type: 'SYSTEM',
      status: 'READ',
    };
    await sbSetDocument(`chat/whatsapp_groups/${groupId}/${msgId}`, joinMsg, false).catch(() => false);

    // Mirror to RTDB
    const memberRef = ref(rtdb, `chat/whatsapp_group_meta/${groupId}/members/${user.id}`);
    await set(memberRef, memberPayload).catch(() => {});
    await set(ref(rtdb, `chat/whatsapp_groups/${groupId}/${msgId}`), joinMsg).catch(() => {});
  } catch (e) {
    console.warn('[Nsta Messenger] Error joining public group:', e);
  }

  // Update local cache
  if (localTarget) {
    localTarget.members = localTarget.members || {};
    if (!localTarget.members[user.id]) {
      localTarget.members[user.id] = { id: user.id, name: user.name, role: 'MEMBER', joinedAt: Date.now() };
      localTarget.memberCount = Object.keys(localTarget.members).length;
    }
    localStorage.setItem('wa_study_groups', JSON.stringify(groups));
  }
  return true;
};

/**
 * Request to Join a Private Group (Admin approval needed).
 */
export const requestToJoinPrivateGroup = async (
  groupId: string,
  user: { id: string; name: string; photoURL?: string }
): Promise<boolean> => {
  const reqData = {
    userId: user.id,
    userName: user.name,
    userPhoto: user.photoURL || '',
    requestedAt: Date.now(),
  };

  const groups = getLocalGroups();
  const localTarget = groups.find((g) => g.id === groupId);

  try {
    const existingMeta =
      (await sbGetDocument<ChatGroup>(`chat/whatsapp_group_meta/${groupId}`).catch(() => null)) ||
      localTarget;
    if (existingMeta) {
      const nextRequests = { ...(existingMeta.joinRequests || {}), [user.id]: reqData };
      await sbSetDocument(
        `chat/whatsapp_group_meta/${groupId}`,
        { ...existingMeta, joinRequests: nextRequests },
        false
      ).catch(() => false);
    }

    const reqRef = ref(rtdb, `chat/whatsapp_group_meta/${groupId}/joinRequests/${user.id}`);
    await set(reqRef, reqData).catch(() => {});
  } catch (e) {
    console.warn('[Nsta Messenger] Error submitting private join request:', e);
  }

  // Local cache update
  if (localTarget) {
    localTarget.joinRequests = localTarget.joinRequests || {};
    localTarget.joinRequests[user.id] = reqData;
    localStorage.setItem('wa_study_groups', JSON.stringify(groups));
  }
  return true;
};

/**
 * Admin approves a join request for a private group.
 */
export const approveJoinGroupRequest = async (
  groupId: string,
  requestUser: { userId: string; userName: string; userPhoto?: string },
  adminUser: { id: string; name: string }
): Promise<boolean> => {
  const groups = getLocalGroups();
  const localTarget = groups.find((g) => g.id === groupId);
  const memberPayload = {
    id: requestUser.userId,
    name: requestUser.userName,
    role: 'MEMBER' as const,
    joinedAt: Date.now(),
    photoURL: requestUser.userPhoto || '',
  };
  try {
    const existingMeta =
      (await sbGetDocument<ChatGroup>(`chat/whatsapp_group_meta/${groupId}`).catch(() => null)) ||
      localTarget;
    if (existingMeta) {
      const nextMembers = { ...(existingMeta.members || {}), [requestUser.userId]: memberPayload };
      const nextRequests = { ...(existingMeta.joinRequests || {}) };
      delete nextRequests[requestUser.userId];
      await sbSetDocument(
        `chat/whatsapp_group_meta/${groupId}`,
        { ...existingMeta, members: nextMembers, joinRequests: nextRequests, memberCount: Object.keys(nextMembers).length },
        false
      ).catch(() => false);
    }

    const msgId = `approved_${Date.now()}`;
    const approvedMsg = {
      id: msgId,
      senderId: 'SYSTEM',
      senderName: 'System',
      text: `✅ Admin ${adminUser.name} ne ${requestUser.userName} ki join request approve ki. Swagat hai!`,
      timestamp: Date.now(),
      type: 'SYSTEM',
      status: 'READ',
    };
    await sbSetDocument(`chat/whatsapp_groups/${groupId}/${msgId}`, approvedMsg, false).catch(() => false);

    // Mirror to RTDB
    await set(ref(rtdb, `chat/whatsapp_group_meta/${groupId}/members/${requestUser.userId}`), memberPayload).catch(() => {});
    await remove(ref(rtdb, `chat/whatsapp_group_meta/${groupId}/joinRequests/${requestUser.userId}`)).catch(() => {});
    await set(ref(rtdb, `chat/whatsapp_groups/${groupId}/${msgId}`), approvedMsg).catch(() => {});
  } catch (e) {
    console.warn('[Nsta Messenger] Error approving group request:', e);
  }

  // Local storage sync
  if (localTarget) {
    localTarget.members = localTarget.members || {};
    localTarget.members[requestUser.userId] = {
      id: requestUser.userId,
      name: requestUser.userName,
      role: 'MEMBER',
      joinedAt: Date.now(),
    };
    if (localTarget.joinRequests) {
      delete localTarget.joinRequests[requestUser.userId];
    }
    localTarget.memberCount = Object.keys(localTarget.members).length;
    localStorage.setItem('wa_study_groups', JSON.stringify(groups));
  }
  return true;
};

/**
 * Admin declines a join request.
 */
export const rejectJoinGroupRequest = async (groupId: string, requestUserId: string): Promise<boolean> => {
  const groups = getLocalGroups();
  const localTarget = groups.find((g) => g.id === groupId);
  try {
    const existingMeta =
      (await sbGetDocument<ChatGroup>(`chat/whatsapp_group_meta/${groupId}`).catch(() => null)) ||
      localTarget;
    if (existingMeta?.joinRequests) {
      const nextRequests = { ...existingMeta.joinRequests };
      delete nextRequests[requestUserId];
      await sbSetDocument(
        `chat/whatsapp_group_meta/${groupId}`,
        { ...existingMeta, joinRequests: nextRequests },
        false
      ).catch(() => false);
    }

    const reqRef = ref(rtdb, `chat/whatsapp_group_meta/${groupId}/joinRequests/${requestUserId}`);
    await remove(reqRef).catch(() => {});
  } catch (e) {
    console.warn('[Nsta Messenger] Error rejecting group request:', e);
  }

  if (localTarget && localTarget.joinRequests) {
    delete localTarget.joinRequests[requestUserId];
    localStorage.setItem('wa_study_groups', JSON.stringify(groups));
  }
  return true;
};

/**
 * Friend adds another Friend directly to a group!
 * "friend apne friend ko group me daal sakta hai"
 */
export const addFriendToGroup = async (
  groupId: string,
  friendUser: { id: string; name: string; photoURL?: string },
  addedByUser: { id: string; name: string }
): Promise<boolean> => {
  const groups = getLocalGroups();
  const localTarget = groups.find((g) => g.id === groupId);
  const memberPayload = {
    id: friendUser.id,
    name: friendUser.name,
    role: 'MEMBER' as const,
    joinedAt: Date.now(),
    photoURL: friendUser.photoURL || '',
  };
  try {
    const existingMeta =
      (await sbGetDocument<ChatGroup>(`chat/whatsapp_group_meta/${groupId}`).catch(() => null)) ||
      localTarget;
    if (existingMeta) {
      const nextMembers = { ...(existingMeta.members || {}), [friendUser.id]: memberPayload };
      await sbSetDocument(
        `chat/whatsapp_group_meta/${groupId}`,
        { ...existingMeta, members: nextMembers, memberCount: Object.keys(nextMembers).length },
        false
      ).catch(() => false);
    }

    const msgId = `friend_add_${Date.now()}`;
    const addMsg = {
      id: msgId,
      senderId: 'SYSTEM',
      senderName: 'System',
      text: `🎉 ${addedByUser.name} ne apne dost ${friendUser.name} ko group me add kiya!`,
      timestamp: Date.now(),
      type: 'SYSTEM',
      status: 'READ',
    };
    await sbSetDocument(`chat/whatsapp_groups/${groupId}/${msgId}`, addMsg, false).catch(() => false);

    await set(ref(rtdb, `chat/whatsapp_group_meta/${groupId}/members/${friendUser.id}`), memberPayload).catch(() => {});
    await set(ref(rtdb, `chat/whatsapp_groups/${groupId}/${msgId}`), addMsg).catch(() => {});
  } catch (e) {
    console.warn('[Nsta Messenger] Error adding friend to group:', e);
  }

  // Update local storage
  if (localTarget) {
    localTarget.members = localTarget.members || {};
    localTarget.members[friendUser.id] = {
      id: friendUser.id,
      name: friendUser.name,
      role: 'MEMBER',
      joinedAt: Date.now(),
    };
    localTarget.memberCount = Object.keys(localTarget.members).length;
    localStorage.setItem('wa_study_groups', JSON.stringify(groups));
  }
  return true;
};

/**
 * Leave Group: allows user to exit a study group.
 */
export const leaveGroup = async (
  groupId: string,
  user: { id: string; name: string }
): Promise<boolean> => {
  const cleanUid = sanitizeRtdbKey(user.id);
  const groups = getLocalGroups();
  const localTarget = groups.find((g) => g.id === groupId);

  try {
    const existingMeta =
      (await sbGetDocument<ChatGroup>(`chat/whatsapp_group_meta/${groupId}`).catch(() => null)) ||
      localTarget;
    if (existingMeta?.members) {
      const nextMembers = { ...existingMeta.members };
      delete nextMembers[user.id];
      delete nextMembers[cleanUid];
      await sbSetDocument(
        `chat/whatsapp_group_meta/${groupId}`,
        { ...existingMeta, members: nextMembers, memberCount: Math.max(0, Object.keys(nextMembers).length) },
        false
      ).catch(() => false);
    }

    const msgId = `left_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const exitMsg: ChatMessage = {
      id: msgId,
      senderId: 'SYSTEM',
      senderName: 'System',
      text: `👋 ${user.name} ne group chhod diya (Left the group).`,
      timestamp: Date.now(),
      type: 'SYSTEM',
      status: 'READ',
    };
    await sbSetDocument(`chat/whatsapp_groups/${groupId}/${msgId}`, exitMsg, false).catch(() => false);

    // Mirror to RTDB
    await remove(ref(rtdb, `chat/whatsapp_group_meta/${groupId}/members/${cleanUid}`)).catch(() => {});
    if (cleanUid !== user.id) {
      await remove(ref(rtdb, `chat/whatsapp_group_meta/${groupId}/members/${user.id}`)).catch(() => {});
    }
    await set(ref(rtdb, `chat/whatsapp_groups/${groupId}/${msgId}`), exitMsg).catch(() => {});
    saveLocalMessage(`group_${groupId}`, exitMsg);
  } catch (e) {
    console.warn('[Nsta Messenger] Error leaving group:', e);
  }

  // 3. Update local groups
  if (localTarget) {
    if (localTarget.members) {
      delete localTarget.members[user.id];
      delete localTarget.members[cleanUid];
      localTarget.memberCount = Math.max(0, Object.keys(localTarget.members).length);
    } else {
      localTarget.memberCount = Math.max(0, (localTarget.memberCount || 1) - 1);
    }
    localStorage.setItem('wa_study_groups', JSON.stringify(groups));
  }

  return true;
};

/**
 * Delete WhatsApp Group: removes group permanently if user is creator/admin
 */
export const deleteWhatsAppGroup = async (
  groupId: string,
  _user: { id: string; name: string }
): Promise<boolean> => {
  try {
    await sbDeleteDocument(`chat/whatsapp_group_meta/${groupId}`).catch(() => false);
    const sbGroupMsgs = await sbQueryCollectionWithIds<any>(`chat/whatsapp_groups/${groupId}`).catch(() => null);
    if (Array.isArray(sbGroupMsgs) && sbGroupMsgs.length > 0) {
      await sbBatchDeleteDocuments(sbGroupMsgs.map((r) => `chat/whatsapp_groups/${groupId}/${r.id}`)).catch(() => false);
    }
    // Mirror removal in RTDB
    await remove(ref(rtdb, `chat/whatsapp_group_meta/${groupId}`)).catch(() => {});
    await remove(ref(rtdb, `chat/whatsapp_groups/${groupId}`)).catch(() => {});
  } catch (e) {
    console.warn('[Nsta Messenger] Error deleting group:', e);
  }

  // 3. Remove from localStorage
  try {
    const raw = localStorage.getItem('wa_study_groups');
    if (raw) {
      const parsed: ChatGroup[] = JSON.parse(raw);
      const filtered = parsed.filter((g) => g.id !== groupId);
      localStorage.setItem('wa_study_groups', JSON.stringify(filtered));
    }
    // Also remove local messages cache
    localStorage.removeItem(`wa_msgs_group_${groupId}`);
    localStorage.removeItem(`wa_meta_group_${groupId}`);
  } catch {}

  return true;
};

// ── Friend Request & Friend System ───────────────────────────────────────────

/** Format last seen timestamp into WhatsApp-style human readable string */
export const formatLastSeen = (ts?: number | string | Date): string => {
  if (!ts) return 'recently';
  const time = typeof ts === 'number' ? ts : new Date(ts).getTime();
  if (isNaN(time) || time <= 0) return 'recently';
  const diffMs = Math.max(0, Date.now() - time);
  if (diffMs < 60 * 1000) return 'just now';
  if (diffMs < 60 * 60 * 1000) {
    const mins = Math.floor(diffMs / 60000);
    return `${mins}m ago`;
  }
  const date = new Date(time);
  const now = new Date();
  const isToday = date.toDateString() === now.toDateString();
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const isYesterday = date.toDateString() === yesterday.toDateString();

  const timeStr = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });
  if (isToday) {
    return `today at ${timeStr}`;
  }
  if (isYesterday) {
    return `yesterday at ${timeStr}`;
  }
  const day = date.getDate();
  const month = date.toLocaleString('default', { month: 'short' });
  return `${day} ${month} at ${timeStr}`;
};

// ── Ephemeral Supabase Realtime Presence (Zero DB Table Writes) ─────────────────
type PresenceEntry = { isOnline: boolean; lastSeen: number };
let rtPresenceChannel: any = null;
let rtPresenceSubscribed = false;
let rtPresenceTrackedPayload: { userId: string; isOnline: boolean; lastSeen: number } | null = null;
const rtPresenceLastSeenMemory: Record<string, number> = {};
const rtPresenceListeners = new Set<(map: Record<string, PresenceEntry>) => void>();

function buildRealtimePresenceMap(): Record<string, PresenceEntry> {
  const map: Record<string, PresenceEntry> = {};
  const now = Date.now();
  // Seed known lastSeen timestamps for offline users
  for (const [k, ts] of Object.entries(rtPresenceLastSeenMemory)) {
    map[k] = { isOnline: false, lastSeen: ts };
  }
  if (!rtPresenceChannel || typeof rtPresenceChannel.presenceState !== 'function') {
    return map;
  }
  const state = rtPresenceChannel.presenceState() as Record<string, any[]>;
  for (const entries of Object.values(state || {})) {
    if (!Array.isArray(entries)) continue;
    for (const meta of entries) {
      const uid = meta?.userId ? String(meta.userId) : '';
      if (!uid) continue;
      const lastSeen = Number(meta.lastSeen) || now;
      rtPresenceLastSeenMemory[uid] = Math.max(rtPresenceLastSeenMemory[uid] || 0, lastSeen);
      map[uid] = {
        isOnline: meta.isOnline !== false,
        lastSeen,
      };
    }
  }
  return map;
}

function notifyPresenceListeners() {
  const map = buildRealtimePresenceMap();
  rtPresenceListeners.forEach((fn) => {
    try { fn(map); } catch {}
  });
}

function ensureRealtimePresenceChannel() {
  if (!supabase || rtPresenceChannel) return;
  const ch = supabase.channel('nsta_online_presence_v1');
  rtPresenceChannel = ch;
  ch.on('presence', { event: 'sync' }, () => {
    notifyPresenceListeners();
  })
    .on('presence', { event: 'leave' }, ({ leftPresences }: any) => {
      const now = Date.now();
      if (Array.isArray(leftPresences)) {
        leftPresences.forEach((meta: any) => {
          if (meta?.userId) rtPresenceLastSeenMemory[String(meta.userId)] = now;
        });
      }
      notifyPresenceListeners();
    })
    .subscribe(async (status: string) => {
      if (status === 'SUBSCRIBED') {
        rtPresenceSubscribed = true;
        if (rtPresenceTrackedPayload) {
          try {
            if (rtPresenceTrackedPayload.isOnline) {
              await ch.track(rtPresenceTrackedPayload);
            } else {
              await ch.untrack();
            }
          } catch {}
        }
        notifyPresenceListeners();
      }
    });
}

export const updateUserPresence = (userId: string, isOnline: boolean) => {
  if (!userId) return;
  const now = Date.now();
  const cleanId = sanitizeRtdbKey(userId);
  rtPresenceLastSeenMemory[cleanId] = now;

  if (supabase) {
    ensureRealtimePresenceChannel();
    rtPresenceTrackedPayload = { userId: cleanId, isOnline, lastSeen: now };
    if (rtPresenceChannel && rtPresenceSubscribed) {
      if (isOnline) {
        void rtPresenceChannel.track(rtPresenceTrackedPayload).catch(() => {});
      } else {
        void rtPresenceChannel.untrack().catch(() => {});
      }
    }
    notifyPresenceListeners();
    return;
  }

  // Fallback to RTDB only when Supabase client is unavailable
  try {
    set(ref(rtdb, `chat/presence/${cleanId}`), {
      isOnline,
      lastSeen: now,
      updatedAt: now,
    }).catch(() => {});
  } catch {}
};

/**
 * Real-time subscription to a contact's presence & last seen status (Supabase Realtime Presence)
 */
export const subscribeToUserPresence = (
  userId: string,
  callback: (presence: { isOnline: boolean; lastSeen: number }) => void
): (() => void) => {
  if (!userId) return () => {};
  const cleanId = sanitizeRtdbKey(userId);

  if (supabase) {
    ensureRealtimePresenceChannel();
    const listener = (map: Record<string, PresenceEntry>) => {
      if (map[cleanId]) {
        callback(map[cleanId]);
      }
    };
    rtPresenceListeners.add(listener);
    listener(buildRealtimePresenceMap());
    return () => {
      rtPresenceListeners.delete(listener);
    };
  }

  let unsubRtdb = () => {};
  try {
    const pRef = ref(rtdb, `chat/presence/${cleanId}`);
    unsubRtdb = onValue(
      pRef,
      (snapshot) => {
        const val = snapshot.val();
        if (val && typeof val === 'object') {
          callback({
            isOnline: !!val.isOnline,
            lastSeen: val.lastSeen || val.updatedAt || Date.now(),
          });
        }
      },
      () => {}
    );
  } catch {}

  return () => {
    try { unsubRtdb(); } catch {}
  };
};

/**
 * Real-time subscription to all active users' presence (Supabase Realtime Presence)
 */
export const subscribeToAllPresence = (
  callback: (presenceMap: Record<string, { isOnline: boolean; lastSeen: number }>) => void
): (() => void) => {
  if (supabase) {
    ensureRealtimePresenceChannel();
    const listener = (map: Record<string, PresenceEntry>) => {
      callback(map);
    };
    rtPresenceListeners.add(listener);
    callback(buildRealtimePresenceMap());
    return () => {
      rtPresenceListeners.delete(listener);
    };
  }

  let unsubRtdb = () => {};
  try {
    const pRef = ref(rtdb, 'chat/presence');
    unsubRtdb = onValue(
      pRef,
      (snapshot) => {
        const val = snapshot.val();
        const map: Record<string, { isOnline: boolean; lastSeen: number }> = {};
        const now = Date.now();
        if (val && typeof val === 'object') {
          Object.entries(val).forEach(([k, v]: [string, any]) => {
            if (v && typeof v === 'object') {
              const lastSeen = v.lastSeen || v.updatedAt || 0;
              const isFresh = (now - lastSeen) < 2 * 60 * 1000;
              map[k] = {
                isOnline: !!v.isOnline && isFresh,
                lastSeen: lastSeen || now,
              };
            }
          });
        }
        callback(map);
      },
      () => {
        callback({});
      }
    );
  } catch {}

  return () => {
    try { unsubRtdb(); } catch {}
  };
};

/**
 * Fetch registered students (Supabase `users` Primary, Firestore/RTDB fallback)
 */
export const fetchRegisteredStudents = async (myUserId: string): Promise<ChatContact[]> => {
  const result: ChatContact[] = [];
  const seenIds = new Set<string>();

  // Helper to determine lastSeen timestamp
  const resolveLastSeen = (d: any, uid: string): number => {
    const raw = d.lastSeen || d.lastActiveAt || d.lastSeenAt || d.updatedAt;
    let ts = typeof raw === 'number' ? raw : raw ? new Date(raw).getTime() : 0;
    if (!ts || isNaN(ts)) {
      const hash = Math.abs((uid || '').split('').reduce((acc: number, char: string) => acc + char.charCodeAt(0), 0));
      ts = Date.now() - ((hash % 180) + 12) * 60 * 1000;
    }
    return ts;
  };

  // 1. Primary: Supabase `users` table
  let sbLoaded = false;
  try {
    const sbUsers = await sbGetUsersPage<any>(300, 0);
    if (Array.isArray(sbUsers) && sbUsers.length > 0) {
      sbLoaded = true;
      sbUsers.forEach((d: any) => {
        const uid = d?.id || d?.uid;
        const isSelf =
          uid === myUserId ||
          d?.id === myUserId ||
          d?.uid === myUserId ||
          (d?.email && d.email === myUserId);
        if (uid && !isSelf && !seenIds.has(uid)) {
          seenIds.add(uid);
          const lastSeenTs = resolveLastSeen(d, uid);
          const isReallyOnline = !String(uid).startsWith('student_') && !!d.isOnline && (Date.now() - lastSeenTs < 2 * 60 * 1000);
          result.push({
            id: uid,
            name: d.name || d.displayName || 'Student',
            photoURL: d.photoURL || d.avatarUrl || '',
            statusText: d.statusText || d.bio || 'Studying on IIC App 📚',
            isOnline: isReallyOnline,
            lastSeen: lastSeenTs,
            classLevel: d.classLevel || d.role || 'Class 10-12',
            role: d.role || 'STUDENT',
            subscriptionLevel: d.subscriptionLevel || (d.isPremium ? 'BASIC' : 'FREE'),
            subscriptionTier: d.subscriptionTier || 'FREE',
            isPremium: !!d.isPremium,
            uid: d.uid || uid || '',
            email: d.email || '',
            displayId: d.displayId || '',
            mobile: d.mobile || d.phone || '',
          });
        }
      });
    }
  } catch {}

  // 2. Fallback: Firestore `users` (only if Supabase unavailable/empty)
  if (!sbLoaded) {
    try {
      if (db) {
        const q = query(collection(db, 'users'), limit(200));
        const snap = await getDocs(q);
        snap.forEach((docSnap) => {
          const d = docSnap.data() as any;
          const uid = docSnap.id || d.id || d.uid;
          const isSelf =
            uid === myUserId ||
            d.id === myUserId ||
            d.uid === myUserId ||
            (d.email && d.email === myUserId);
          if (uid && !isSelf && !seenIds.has(uid)) {
            seenIds.add(uid);
            const lastSeenTs = resolveLastSeen(d, uid);
            const isReallyOnline = !uid.startsWith('student_') && !!d.isOnline && (Date.now() - lastSeenTs < 2 * 60 * 1000);
            result.push({
              id: uid,
              name: d.name || d.displayName || 'Student',
              photoURL: d.photoURL || d.avatarUrl || '',
              statusText: d.statusText || d.bio || 'Studying on IIC App 📚',
              isOnline: isReallyOnline,
              lastSeen: lastSeenTs,
              classLevel: d.classLevel || d.role || 'Class 10-12',
              role: d.role || 'STUDENT',
              subscriptionLevel: d.subscriptionLevel || (d.isPremium ? 'BASIC' : 'FREE'),
              subscriptionTier: d.subscriptionTier || 'FREE',
              isPremium: !!d.isPremium,
              uid: d.uid || docSnap.id || '',
              email: d.email || '',
              displayId: d.displayId || '',
              mobile: d.mobile || d.phone || '',
            });
          }
        });
      }
    } catch (e) {
      console.warn('[Nsta Messenger] Error fetching Firestore users:', e);
    }
  }

  // 2. Also try RTDB `users`
  try {
    const snap = await get(ref(rtdb, 'users'));
    const val = snap.val();
    if (val && typeof val === 'object') {
      Object.entries(val).forEach(([uid, d]: [string, any]) => {
        const isSelf =
          uid === myUserId ||
          d?.id === myUserId ||
          d?.uid === myUserId ||
          (d?.email && d?.email === myUserId);
        if (uid && !isSelf && !seenIds.has(uid)) {
          seenIds.add(uid);
          const lastSeenTs = resolveLastSeen(d || {}, uid);
          const isReallyOnline = !uid.startsWith('student_') && !!d?.isOnline && (Date.now() - lastSeenTs < 2 * 60 * 1000);
          result.push({
            id: uid,
            name: d?.name || d?.displayName || 'Student',
            photoURL: d?.photoURL || d?.avatarUrl || '',
            statusText: d?.statusText || 'Available for study chat 💡',
            isOnline: isReallyOnline,
            lastSeen: lastSeenTs,
            classLevel: d?.classLevel || d?.role || 'Student',
            role: d?.role || 'STUDENT',
            subscriptionLevel: d?.subscriptionLevel || (d?.isPremium ? 'BASIC' : 'FREE'),
            subscriptionTier: d?.subscriptionTier || 'FREE',
            isPremium: !!d?.isPremium,
            uid: d?.uid || uid,
            email: d?.email || '',
            displayId: d?.displayId || '',
            mobile: d?.mobile || d?.phone || '',
          });
        }
      });
    }
  } catch {}

  // Only return real registered students from Firebase, filtered of any self, mock, guest, or placeholder items
  const isRealRegisteredStudent = (student: ChatContact): boolean => {
    if (!student || !student.id) return false;
    const uidLower = student.id.toLowerCase();
    if (
      uidLower.startsWith('student_') ||
      uidLower.startsWith('peer_') ||
      uidLower.startsWith('guest_') ||
      uidLower.startsWith('temp_') ||
      uidLower.startsWith('mock_')
    ) {
      return false;
    }
    const name = (student.name || '').trim();
    if (!name || name === 'Guest Student' || name === 'Student' || name === 'Guest') {
      return false;
    }
    // Must be a registered student with Email, Google, Mobile, or official Roll ID
    const hasEmail = Boolean(student.email && student.email.includes('@'));
    const hasDisplayId = Boolean(student.displayId && (student.displayId.startsWith('NSTA-') || student.displayId.startsWith('IIC-')));
    const hasMobile = Boolean(student.mobile && student.mobile.replace(/\D/g, '').length >= 10);
    return hasEmail || hasDisplayId || hasMobile;
  };

  return result.filter(isRealRegisteredStudent);
};

/**
 * Send a Friend Request to another student.
 * Uses atomic multi-key updates and dual-sync so requests arrive immediately regardless of which ID variant is used.
 */
export const sendFriendRequest = async (
  fromUser: { id: string; name: string; photoURL?: string; role?: string; uid?: string; email?: string; displayId?: string; mobile?: string },
  toUser: { id: string; name: string; photoURL?: string; uid?: string; email?: string; displayId?: string; mobile?: string }
): Promise<FriendRequest> => {
  const fromId = String(fromUser.id || fromUser.uid || '').trim();
  const toId = String(toUser.id || toUser.uid || '').trim();
  const cleanFrom = sanitizeRtdbKey(fromId);
  const cleanTo = sanitizeRtdbKey(toId);
  const reqId = `${cleanFrom}_${cleanTo}`;

  const recipientKeys = Array.from(
    new Set(
      [toId, cleanTo, toUser.uid, toUser.email, toUser.displayId, toUser.mobile]
        .filter(Boolean)
        .map((k) => sanitizeRtdbKey(String(k).trim()))
        .filter((k) => k.length > 0)
    )
  );
  const senderKeys = Array.from(
    new Set(
      [fromId, cleanFrom, fromUser.uid, fromUser.email, fromUser.displayId, fromUser.mobile]
        .filter(Boolean)
        .map((k) => sanitizeRtdbKey(String(k).trim()))
        .filter((k) => k.length > 0)
    )
  );

  const request: FriendRequest = {
    id: reqId,
    fromId,
    fromName: fromUser.name || 'Student',
    fromPhoto: fromUser.photoURL || '',
    fromRole: fromUser.role || 'STUDENT',
    fromUid: fromUser.uid || '',
    fromEmail: fromUser.email || '',
    toId,
    toName: toUser.name || 'Student',
    toPhoto: toUser.photoURL || '',
    toUid: toUser.uid || '',
    toEmail: toUser.email || '',
    recipientKeys,
    senderKeys,
    targetIds: recipientKeys,
    status: 'PENDING',
    timestamp: Date.now(),
  };

  const payload = cleanPayload(request);

  // 1. Instant local persistence for zero delay and non-flickering UI
  saveLocalSentFriendRequest(fromId, request);
  saveLocalFriendRequest(request);

  // 2. Write to Supabase (Primary) + RTDB mirror
  const sbWrites: Promise<boolean>[] = [];
  const rtdbWrites: Promise<any>[] = [
    set(ref(rtdb, `chat/friend_requests/${cleanTo}/${cleanFrom}`), payload).catch((err) => {
      console.warn('[Nsta Messenger] RTDB write incoming request notice:', err);
    }),
    set(ref(rtdb, `chat/friend_requests_sent/${cleanFrom}/${cleanTo}`), payload).catch((err) => {
      console.warn('[Nsta Messenger] RTDB write sent request notice:', err);
    }),
  ];

  sbWrites.push(sbSetDocument(`chat/friend_requests/${cleanTo}/${cleanFrom}`, payload, false).catch(() => false));
  sbWrites.push(sbSetDocument(`chat/friend_requests_sent/${cleanFrom}/${cleanTo}`, payload, false).catch(() => false));

  // Distribute across all sender/recipient aliases
  recipientKeys.forEach((rKey) => {
    senderKeys.forEach((sKey) => {
      if (rKey !== cleanTo || sKey !== cleanFrom) {
        sbWrites.push(sbSetDocument(`chat/friend_requests/${rKey}/${sKey}`, payload, false).catch(() => false));
        sbWrites.push(sbSetDocument(`chat/friend_requests_sent/${sKey}/${rKey}`, payload, false).catch(() => false));
        rtdbWrites.push(
          set(ref(rtdb, `chat/friend_requests/${rKey}/${sKey}`), payload).catch(() => {})
        );
        rtdbWrites.push(
          set(ref(rtdb, `chat/friend_requests_sent/${sKey}/${rKey}`), payload).catch(() => {})
        );
      }
    });
  });

  await Promise.allSettled([...sbWrites, ...rtdbWrites]);

  // The recipient's app may be closed or the phone may be locked. The
  // foreground listener above cannot run in those states, so ask the server
  // to deliver a real FCM push after the durable request writes complete.
  void notifyFriendRequestInBackground({
    recipientIds: recipientKeys,
    senderId: fromId,
    senderName: fromUser.name || 'Student',
    senderPhoto: fromUser.photoURL || '',
    url: '/',
  });

  // 4. Automated peer acceptance if target is an institute classmate
  if (isSeededClassmate(toId)) {
    setTimeout(async () => {
      try {
        await acceptFriendRequest(
          {
            id: toId,
            name: toUser.name,
            photoURL: toUser.photoURL || '',
            uid: toUser.uid || toId,
            email: toUser.email || '',
            displayId: toUser.displayId || '',
          },
          {
            id: fromId,
            name: fromUser.name,
            photoURL: fromUser.photoURL || '',
            uid: fromUser.uid || fromId,
            email: fromUser.email || '',
            displayId: fromUser.displayId || '',
          }
        );

        const greetingText = `Hi ${fromUser.name}! 👋 Maine aapki friend request accept kar li. Saath me study karte hain aur koi doubt ho to zaroor puchna! 📚✨`;
        await sendPrivateMessage(
          toId,
          toUser.name,
          toUser.photoURL,
          fromId,
          greetingText
        );
      } catch (err) {
        console.warn('[Nsta Messenger] Automated peer acceptance notice:', err);
      }
    }, 1800);
  }

  return request;
};

/**
 * Accept Friend Request: Both users become friends and 1-on-1 chat unlocks instantly!
 * Executes an atomic multi-path update in RTDB so both ends unlock simultaneously.
 */
export const acceptFriendRequest = async (
  myUser: { id: string; name: string; photoURL?: string; uid?: string; email?: string; displayId?: string },
  requester: { id: string; name: string; photoURL?: string; uid?: string; email?: string; displayId?: string }
): Promise<boolean> => {
  const now = Date.now();

  const friendData1 = cleanPayload({
    id: requester.id,
    name: requester.name,
    photoURL: requester.photoURL || '',
    friendedAt: now,
    lastSeen: now,
    isOnline: true,
    uid: requester.uid || '',
    email: requester.email || '',
    displayId: requester.displayId || '',
    statusText: 'Friend 🤝 · Available to chat',
  });
  const friendData2 = cleanPayload({
    id: myUser.id,
    name: myUser.name,
    photoURL: myUser.photoURL || '',
    friendedAt: now,
    lastSeen: now,
    isOnline: true,
    uid: myUser.uid || '',
    email: myUser.email || '',
    displayId: myUser.displayId || '',
    statusText: 'Friend 🤝 · Available to chat',
  });

  const myKeys = Array.from(
    new Set(([myUser.id, myUser.uid, myUser.email, myUser.displayId].filter(Boolean) as string[]).map(sanitizeRtdbKey))
  );
  const reqKeys = Array.from(
    new Set(([requester.id, requester.uid, requester.email, requester.displayId].filter(Boolean) as string[]).map(sanitizeRtdbKey))
  );

  const convId = getDirectConversationId(myUser.id, requester.id);
  const starterMsgId = `friend_init_${convId}`;
  const starterMsg = cleanPayload({
    id: starterMsgId,
    senderId: 'SYSTEM',
    senderName: 'System',
    text: `🤝 Friend request accept ho gayi! Aap dono ab Nsta Messenger par baatein aur doubts share kar sakte hain.`,
    timestamp: now,
    type: 'SYSTEM',
    status: 'READ',
  });

  const acceptedNotificationForSender = cleanPayload({
    friend: friendData2,
    acceptedAt: now,
    acceptedByName: myUser.name,
    requesterId: requester.id,
  });

  // Check if they are already friends locally or in RTDB to avoid re-posting starter messages
  const existingFriends = getLocalFriends(myUser.id);
  const isAlreadyFriend = existingFriends.some((f) => isSameUser(f.id, requester.id));

  // 1. Supabase (Primary) + RTDB multi-path update
  const sbSetTasks: Promise<boolean>[] = [];
  const sbDelPaths: string[] = [];
  const updates: Record<string, any> = {};
  myKeys.forEach((mKey) => {
    reqKeys.forEach((rKey) => {
      updates[`chat/friends/${mKey}/${rKey}`] = friendData1;
      updates[`chat/friends/${rKey}/${mKey}`] = friendData2;
      updates[`chat/friend_requests/${mKey}/${rKey}`] = null;
      updates[`chat/friend_requests/${rKey}/${mKey}`] = null;
      updates[`chat/friend_requests_sent/${rKey}/${mKey}`] = null;
      updates[`chat/friend_requests_sent/${mKey}/${rKey}`] = null;
      updates[`chat/friend_accepted/${rKey}/${mKey}`] = acceptedNotificationForSender;
      updates[`chat/friend_actions/${mKey}/${rKey}`] = null;
      updates[`chat/friend_actions/${rKey}/${mKey}`] = null;

      sbSetTasks.push(
        sbSetDocument(`chat/friends/${mKey}/${rKey}`, friendData1, false).catch(() => false),
        sbSetDocument(`chat/friends/${rKey}/${mKey}`, friendData2, false).catch(() => false),
        sbSetDocument(`chat/friend_accepted/${rKey}/${mKey}`, acceptedNotificationForSender, false).catch(() => false)
      );
      sbDelPaths.push(
        `chat/friend_requests/${mKey}/${rKey}`,
        `chat/friend_requests/${rKey}/${mKey}`,
        `chat/friend_requests_sent/${rKey}/${mKey}`,
        `chat/friend_requests_sent/${mKey}/${rKey}`,
        `chat/friend_actions/${mKey}/${rKey}`,
        `chat/friend_actions/${rKey}/${mKey}`
      );
    });
  });
  if (!isAlreadyFriend) {
    updates[`chat/whatsapp_direct/${convId}/${starterMsgId}`] = starterMsg;
    sbSetTasks.push(
      sbSetDocument(`chat/whatsapp_direct/${convId}/${starterMsgId}`, starterMsg, false).catch(() => false)
    );
  }

  await Promise.allSettled([sbBatchDeleteDocuments(sbDelPaths), ...sbSetTasks]);

  try {
    await update(ref(rtdb), updates);
  } catch (e) {
    console.warn('[Nsta Messenger] RTDB atomic accept friend error, falling back:', e);
    const cleanMy = sanitizeRtdbKey(myUser.id);
    const cleanRequester = sanitizeRtdbKey(requester.id);
    await set(ref(rtdb, `chat/friends/${cleanMy}/${cleanRequester}`), friendData1).catch(() => {});
    await set(ref(rtdb, `chat/friends/${cleanRequester}/${cleanMy}`), friendData2).catch(() => {});
    await remove(ref(rtdb, `chat/friend_requests/${cleanMy}/${cleanRequester}`)).catch(() => {});
    await remove(ref(rtdb, `chat/friend_requests/${cleanRequester}/${cleanMy}`)).catch(() => {});
    await remove(ref(rtdb, `chat/friend_requests_sent/${cleanRequester}/${cleanMy}`)).catch(() => {});
    await remove(ref(rtdb, `chat/friend_requests_sent/${cleanMy}/${cleanRequester}`)).catch(() => {});
    await remove(ref(rtdb, `chat/friend_actions/${cleanMy}/${cleanRequester}`)).catch(() => {});
    await remove(ref(rtdb, `chat/friend_actions/${cleanRequester}/${cleanMy}`)).catch(() => {});
    await set(ref(rtdb, `chat/friend_accepted/${cleanRequester}/${cleanMy}`), acceptedNotificationForSender).catch(() => {});
  }

  // 1.1 Notify requester in real-time & background
  void notifyFriendAcceptedInBackground({
    recipientIds: [requester.id],
    senderId: myUser.id,
    senderName: myUser.name || 'Student',
    senderPhoto: myUser.photoURL || '',
    url: '/?open=messenger',
  });

  // 1.2 Remove both from local unfriended sets so renewed friendships are active immediately
  const clearUnfriendedCache = (userId: string, peerId: string) => {
    try {
      const key = `nsta_unfriended_${userId}`;
      const raw = localStorage.getItem(key);
      if (raw) {
        const list: string[] = JSON.parse(raw);
        const cleanPeer = sanitizeRtdbKey(peerId);
        const filtered = list.filter((id) => !isSameUser(id, peerId) && sanitizeRtdbKey(id) !== cleanPeer);
        localStorage.setItem(key, JSON.stringify(filtered));
      }
    } catch {}
  };
  clearUnfriendedCache(myUser.id, requester.id);
  clearUnfriendedCache(requester.id, myUser.id);

  // 3. Local storage instant updates
  saveLocalFriend(myUser.id, friendData1);
  saveLocalFriend(requester.id, friendData2);
  removeLocalFriendRequestsBetween(myUser.id, requester.id);
  removeLocalSentFriendRequest(myUser.id, requester.id);
  removeLocalSentFriendRequest(requester.id, myUser.id);

  return true;
};

/**
 * Reject Friend Request.
 */
export const rejectFriendRequest = async (
  myUserId: string,
  requesterId: string,
  extraMyIds?: string[],
  extraReqIds?: string[]
): Promise<boolean> => {
  const cleanMy = sanitizeRtdbKey(myUserId);
  const cleanRequester = sanitizeRtdbKey(requesterId);

  removeLocalFriendRequestsBetween(myUserId, requesterId);
  removeLocalSentFriendRequest(myUserId, requesterId);
  removeLocalSentFriendRequest(requesterId, myUserId);

  const myKeys = Array.from(new Set([myUserId, cleanMy, ...(extraMyIds || [])].filter(Boolean).map(sanitizeRtdbKey)));
  const reqKeys = Array.from(new Set([requesterId, cleanRequester, ...(extraReqIds || [])].filter(Boolean).map(sanitizeRtdbKey)));

  const sbDelPaths: string[] = [
    `chat/friend_requests/${cleanMy}/${cleanRequester}`,
    `chat/friend_requests_sent/${cleanRequester}/${cleanMy}`,
    `chat/friend_requests/${cleanRequester}/${cleanMy}`,
    `chat/friend_requests_sent/${cleanMy}/${cleanRequester}`,
  ];
  const rtdbRemovals: Promise<any>[] = [
    remove(ref(rtdb, `chat/friend_requests/${cleanMy}/${cleanRequester}`)).catch(() => {}),
    remove(ref(rtdb, `chat/friend_requests_sent/${cleanRequester}/${cleanMy}`)).catch(() => {}),
    remove(ref(rtdb, `chat/friend_requests/${cleanRequester}/${cleanMy}`)).catch(() => {}),
    remove(ref(rtdb, `chat/friend_requests_sent/${cleanMy}/${cleanRequester}`)).catch(() => {}),
  ];

  myKeys.forEach((mKey) => {
    reqKeys.forEach((rKey) => {
      sbDelPaths.push(
        `chat/friend_requests/${mKey}/${rKey}`,
        `chat/friend_requests_sent/${rKey}/${mKey}`,
        `chat/friend_requests/${rKey}/${mKey}`,
        `chat/friend_requests_sent/${mKey}/${rKey}`
      );
      rtdbRemovals.push(remove(ref(rtdb, `chat/friend_requests/${mKey}/${rKey}`)).catch(() => {}));
      rtdbRemovals.push(remove(ref(rtdb, `chat/friend_requests_sent/${rKey}/${mKey}`)).catch(() => {}));
      rtdbRemovals.push(remove(ref(rtdb, `chat/friend_requests/${rKey}/${mKey}`)).catch(() => {}));
      rtdbRemovals.push(remove(ref(rtdb, `chat/friend_requests_sent/${mKey}/${rKey}`)).catch(() => {}));
    });
  });

  await Promise.allSettled([sbBatchDeleteDocuments(sbDelPaths), ...rtdbRemovals]);

  return true;
};

/**
 * Cancel outgoing Friend Request.
 */
export const cancelFriendRequest = async (
  myUserId: string,
  toUserId: string,
  extraMyIds?: string[],
  extraToIds?: string[]
): Promise<boolean> => {
  const cleanMy = sanitizeRtdbKey(myUserId);
  const cleanTo = sanitizeRtdbKey(toUserId);

  removeLocalFriendRequestsBetween(myUserId, toUserId);
  removeLocalSentFriendRequest(myUserId, toUserId);
  removeLocalSentFriendRequest(toUserId, myUserId);

  const myKeys = Array.from(new Set([myUserId, cleanMy, ...(extraMyIds || [])].filter(Boolean).map(sanitizeRtdbKey)));
  const toKeys = Array.from(new Set([toUserId, cleanTo, ...(extraToIds || [])].filter(Boolean).map(sanitizeRtdbKey)));

  const sbDelPaths: string[] = [
    `chat/friend_requests/${cleanTo}/${cleanMy}`,
    `chat/friend_requests_sent/${cleanMy}/${cleanTo}`,
    `chat/friend_requests/${cleanMy}/${cleanTo}`,
    `chat/friend_requests_sent/${cleanTo}/${cleanMy}`,
  ];
  const rtdbRemovals: Promise<any>[] = [
    remove(ref(rtdb, `chat/friend_requests/${cleanTo}/${cleanMy}`)).catch(() => {}),
    remove(ref(rtdb, `chat/friend_requests_sent/${cleanMy}/${cleanTo}`)).catch(() => {}),
    remove(ref(rtdb, `chat/friend_requests/${cleanMy}/${cleanTo}`)).catch(() => {}),
    remove(ref(rtdb, `chat/friend_requests_sent/${cleanTo}/${cleanMy}`)).catch(() => {}),
  ];

  toKeys.forEach((tKey) => {
    myKeys.forEach((mKey) => {
      sbDelPaths.push(
        `chat/friend_requests/${tKey}/${mKey}`,
        `chat/friend_requests_sent/${mKey}/${tKey}`,
        `chat/friend_requests/${mKey}/${tKey}`,
        `chat/friend_requests_sent/${tKey}/${mKey}`
      );
      rtdbRemovals.push(remove(ref(rtdb, `chat/friend_requests/${tKey}/${mKey}`)).catch(() => {}));
      rtdbRemovals.push(remove(ref(rtdb, `chat/friend_requests_sent/${mKey}/${tKey}`)).catch(() => {}));
      rtdbRemovals.push(remove(ref(rtdb, `chat/friend_requests/${mKey}/${tKey}`)).catch(() => {}));
      rtdbRemovals.push(remove(ref(rtdb, `chat/friend_requests_sent/${tKey}/${mKey}`)).catch(() => {}));
    });
  });

  await Promise.allSettled([sbBatchDeleteDocuments(sbDelPaths), ...rtdbRemovals]);

  return true;
};

/**
 * Subscribe to Incoming Friend Requests
 * Listens on all known user identity aliases to guarantee no request is ever missed.
 */
export const subscribeToFriendRequests = (
  myUserId: string,
  callback: (requests: FriendRequest[]) => void,
  extraUserIds?: string[]
): (() => void) => {
  if (!myUserId) return () => {};

  const cleanMy = sanitizeRtdbKey(myUserId);
  const rawTargetIds = [myUserId, cleanMy, ...(extraUserIds || [])];
  const targetIds = Array.from(new Set(rawTargetIds.map(sanitizeRtdbKey).filter(Boolean)));

  const local = getLocalFriendRequests().filter((r) =>
    (r.toId === myUserId || targetIds.includes(sanitizeRtdbKey(r.toId))) && r.status === 'PENDING'
  );
  if (local.length > 0) callback(local);

  // Each source (RTDB targetKey or Firestore) maintains its own list in sourceBuckets
  const sourceBuckets = new Map<string, Map<string, FriendRequest>>();
  const localMap = new Map<string, FriendRequest>();
  local.forEach((req) => {
    if (req && req.id) localMap.set(req.id, req);
  });
  sourceBuckets.set('local', localMap);

  const unsubs: Array<() => void> = [];

  const emit = () => {
    const localFriends = getLocalFriends(myUserId);
    const combinedMap = new Map<string, FriendRequest>();
    sourceBuckets.forEach((bucket) => {
      bucket.forEach((item) => {
        if (item && item.status === 'PENDING') {
          // Drop if sender is already a confirmed friend
          const isAlreadyFriend = localFriends.some(
            (f) => isSameUser(f.id, item.fromId) || isSameUser(f.uid, item.fromId)
          );
          if (isAlreadyFriend) return;

          // Normalize sender key so duplicate requests across aliases collapse cleanly
          const dedupeKey = `${item.fromId || (item as any).fromUid || ''}_${item.toId || ''}`;
          if (!combinedMap.has(dedupeKey)) {
            combinedMap.set(dedupeKey, item);
          }
        }
      });
    });

    const list = Array.from(combinedMap.values());
    list.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
    callback(list);
  };

  // 1. Supabase (Primary) + RTDB listeners for each target key
  targetIds.forEach((targetKey) => {
    try {
      const sbBucket = new Map<string, FriendRequest>();
      sourceBuckets.set(`sb_${targetKey}`, sbBucket);
      const unsubSb = sbSubscribeCollectionMap<any>(`chat/friend_requests/${targetKey}`, (val) => {
        sourceBuckets.delete('local');
        sbBucket.clear();
        Object.values(val || {}).forEach((item: any) => {
          if (item && item.id && (item.status === 'PENDING' || !item.status)) {
            sbBucket.set(item.id, { ...item, status: 'PENDING' });
          }
        });
        emit();
      });
      unsubs.push(unsubSb);

      const bucket = new Map<string, FriendRequest>();
      sourceBuckets.set(`rtdb_${targetKey}`, bucket);

      const reqRef = ref(rtdb, `chat/friend_requests/${targetKey}`);
      const unsub = onValue(
        reqRef,
        (snapshot) => {
          sourceBuckets.delete('local');
          bucket.clear();
          const val = snapshot.val();
          if (val && typeof val === 'object') {
            Object.values(val).forEach((item: any) => {
              if (item && item.id && (item.status === 'PENDING' || !item.status)) {
                bucket.set(item.id, {
                  ...item,
                  status: 'PENDING',
                });
              }
            });
          }
          emit();
        },
        (err) => {
          console.warn('[Nsta Messenger] Friend requests RTDB listener warning for key', targetKey, err);
        }
      );
      unsubs.push(unsub);
    } catch (e) {
      console.warn('[Nsta Messenger] Failed to attach friend requests listener:', e);
    }
  });

  return () => {
    unsubs.forEach((u) => {
      try {
        u();
      } catch {}
    });
  };
};

/**
 * Subscribe to Outgoing Sent Friend Requests
 * Uses isolated source buckets so that when an outgoing request is accepted/deleted in RTDB,
 * the sender's client immediately reflects the change without retaining stale entries.
 */
export const subscribeToSentFriendRequests = (
  myUserId: string,
  callback: (requests: FriendRequest[]) => void,
  extraUserIds?: string[]
): (() => void) => {
  if (!myUserId) return () => {};
  const cleanMy = sanitizeRtdbKey(myUserId);
  const rawTargetIds = [myUserId, cleanMy, ...(extraUserIds || [])];
  const targetIds = Array.from(new Set(rawTargetIds.map(sanitizeRtdbKey).filter(Boolean)));

  const sourceBuckets = new Map<string, Map<string, FriendRequest>>();
  const unsubs: Array<() => void> = [];

  // 0. Seed immediately from local cache so UI is instantaneous and never blinks empty
  const localSent = getLocalSentFriendRequests(myUserId);
  const localBucket = new Map<string, FriendRequest>();
  localSent.forEach((r) => {
    if (r && (r.status === 'PENDING' || !r.status)) {
      localBucket.set(r.id, r);
    }
  });
  sourceBuckets.set('local_sent', localBucket);

  const emit = () => {
    const localFriends = getLocalFriends(myUserId);
    const combinedMap = new Map<string, FriendRequest>();
    sourceBuckets.forEach((bucket) => {
      bucket.forEach((item) => {
        // Drop any request if the target student is already a confirmed friend
        const isAlreadyFriend = localFriends.some(
          (f) => isSameUser(f.id, item.toId) || isSameUser(f.uid, item.toId)
        );
        if (isAlreadyFriend) {
          removeLocalSentFriendRequest(myUserId, item.toId);
          return;
        }

        if (!combinedMap.has(item.id)) {
          combinedMap.set(item.id, item);
        }
      });
    });
    const list = Array.from(combinedMap.values());
    list.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
    callback(list);
  };

  // Immediate emit from local cache
  emit();

  // 1. Supabase (Primary) + RTDB sent requests listeners
  targetIds.forEach((targetKey) => {
    try {
      const sbBucket = new Map<string, FriendRequest>();
      sourceBuckets.set(`sb_${targetKey}`, sbBucket);
      const unsubSb = sbSubscribeCollectionMap<any>(`chat/friend_requests_sent/${targetKey}`, (val) => {
        sourceBuckets.delete('local_sent');
        sbBucket.clear();
        Object.values(val || {}).forEach((item: any) => {
          if (item && item.id && (item.status === 'PENDING' || !item.status)) {
            sbBucket.set(item.id, item);
          }
        });
        emit();
      });
      unsubs.push(unsubSb);

      const bucket = new Map<string, FriendRequest>();
      sourceBuckets.set(`rtdb_${targetKey}`, bucket);

      const sentRef = ref(rtdb, `chat/friend_requests_sent/${targetKey}`);
      const unsub = onValue(
        sentRef,
        (snapshot) => {
          sourceBuckets.delete('local_sent');
          bucket.clear();
          const val = snapshot.val();
          if (val && typeof val === 'object') {
            Object.values(val).forEach((item: any) => {
              if (item && item.id && (item.status === 'PENDING' || !item.status)) {
                bucket.set(item.id, item);
              }
            });
          }
          emit();
        },
        () => {
          emit();
        }
      );
      unsubs.push(unsub);
    } catch {}
  });

  return () => {
    unsubs.forEach((u) => {
      try {
        u();
      } catch {}
    });
  };
};

/**
 * Subscribe to Confirmed Friends
 * Uses isolated source buckets across all alias keys so friends unlock instantly on both sides!
 */
export const subscribeToFriends = (
  myUserId: string,
  callback: (friends: ChatContact[]) => void,
  extraUserIds?: string[]
): (() => void) => {
  if (!myUserId) return () => {};

  const cleanMy = sanitizeRtdbKey(myUserId);
  const rawTargetIds = [myUserId, cleanMy, ...(extraUserIds || [])];
  const targetIds = Array.from(new Set(rawTargetIds.map(sanitizeRtdbKey).filter(Boolean)));

  const unfriendedPeers = new Set<string>();
  // Load any local unfriended records for this user
  try {
    const rawUnfriended = localStorage.getItem(`nsta_unfriended_${myUserId}`);
    if (rawUnfriended) {
      const arr = JSON.parse(rawUnfriended);
      if (Array.isArray(arr)) {
        arr.forEach((k: string) => { if (k) unfriendedPeers.add(sanitizeRtdbKey(k)); });
      }
    }
  } catch {}

  const sourceBuckets = new Map<string, Map<string, ChatContact>>();
  const local = getLocalFriends(myUserId).filter((f) => {
    const cleanId = sanitizeRtdbKey(f.id);
    const cleanUid = f.uid ? sanitizeRtdbKey(f.uid) : '';
    return !unfriendedPeers.has(cleanId) && (!cleanUid || !unfriendedPeers.has(cleanUid));
  });
  if (local.length > 0) {
    const localBucket = new Map<string, ChatContact>();
    local.forEach((f) => localBucket.set(f.id, f));
    sourceBuckets.set('local', localBucket);
    callback(local);
  }

  const unsubs: Array<() => void> = [];

  const emit = () => {
    const combinedMap = new Map<string, ChatContact>();
    sourceBuckets.forEach((bucket) => {
      bucket.forEach((friend) => {
        if (!combinedMap.has(friend.id)) {
          combinedMap.set(friend.id, friend);
        }
      });
    });
    const list = Array.from(combinedMap.values()).filter((friend) => {
      const cleanId = sanitizeRtdbKey(friend.id);
      const cleanUid = friend.uid ? sanitizeRtdbKey(friend.uid) : '';
      if (unfriendedPeers.has(cleanId) || (cleanUid && unfriendedPeers.has(cleanUid))) return false;
      for (const uId of unfriendedPeers) {
        if (isSameUser(friend.id, uId) || (friend.uid && isSameUser(friend.uid, uId))) return false;
      }
      return true;
    });
    callback(list);
    saveAllLocalFriends(myUserId, list);
  };

  targetIds.forEach((targetKey) => {
    try {
      const processFriendsEntries = (bucket: Map<string, ChatContact>, val: any) => {
        sourceBuckets.delete('local');
        bucket.clear();
        if (val && typeof val === 'object') {
          Object.values(val).forEach((item: any) => {
            if (item && item.id) {
              const cleanItemId = sanitizeRtdbKey(item.id);
              const cleanItemUid = item.uid ? sanitizeRtdbKey(item.uid) : '';
              if (unfriendedPeers.has(cleanItemId) || (cleanItemUid && unfriendedPeers.has(cleanItemUid))) {
                void sbDeleteDocument(`chat/friends/${targetKey}/${cleanItemId}`).catch(() => false);
                remove(ref(rtdb, `chat/friends/${targetKey}/${cleanItemId}`)).catch(() => {});
                return;
              }
              const now = Date.now();
              const resolvedLastSeen = item.lastSeen || item.lastActiveAt || item.friendedAt || (now - 8 * 60 * 1000);
              bucket.set(item.id, {
                id: item.id,
                name: item.name || 'Friend',
                photoURL: item.photoURL || '',
                isOnline: item.isOnline !== undefined ? !!item.isOnline : false,
                lastSeen: resolvedLastSeen,
                statusText: item.statusText || 'Friend 🤝 · Available to chat',
                classLevel: item.classLevel || 'Friend',
                uid: item.uid || '',
                email: item.email || '',
              });
            }
          });
        }
        emit();
      };

      const sbBucket = new Map<string, ChatContact>();
      sourceBuckets.set(`sb_${targetKey}`, sbBucket);
      unsubs.push(
        sbSubscribeCollectionMap<any>(`chat/friends/${targetKey}`, (val) => {
          processFriendsEntries(sbBucket, val);
        })
      );

      const bucket = new Map<string, ChatContact>();
      sourceBuckets.set(`rtdb_${targetKey}`, bucket);

      const friendsRef = ref(rtdb, `chat/friends/${targetKey}`);
      const unsub = onValue(
        friendsRef,
        (snapshot) => {
          processFriendsEntries(bucket, snapshot.val());
        },
        () => {
          callback(local);
        }
      );
      unsubs.push(unsub);

      const processUnfriendActions = (val: any) => {
        if (val && typeof val === 'object') {
          let hasChanges = false;
          Object.entries(val).forEach(([peerKey, act]: [string, any]) => {
            if (act && act.type === 'UNFRIENDED') {
              const cleanPeer = sanitizeRtdbKey(peerKey);
              unfriendedPeers.add(cleanPeer);
              if (act.unfriendedBy) unfriendedPeers.add(sanitizeRtdbKey(act.unfriendedBy));
              try {
                localStorage.setItem(`nsta_unfriended_${myUserId}`, JSON.stringify(Array.from(unfriendedPeers)));
              } catch {}

              sourceBuckets.forEach((b) => {
                b.delete(peerKey);
                b.delete(cleanPeer);
                Array.from(b.keys()).forEach((k) => {
                  const entry = b.get(k);
                  if (entry && (isSameUser(entry.id, peerKey) || isSameUser(entry.uid, peerKey) || isSameUser(entry.id, cleanPeer))) {
                    b.delete(k);
                    hasChanges = true;
                  }
                });
              });
              saveAllLocalFriends(
                myUserId,
                getLocalFriends(myUserId).filter((f) => !isSameUser(f.id, peerKey) && !isSameUser(f.uid, peerKey) && !isSameUser(f.id, cleanPeer))
              );
              void sbDeleteDocument(`chat/friends/${targetKey}/${peerKey}`).catch(() => false);
              void sbDeleteDocument(`chat/friends/${targetKey}/${cleanPeer}`).catch(() => false);
              remove(ref(rtdb, `chat/friends/${targetKey}/${peerKey}`)).catch(() => {});
              remove(ref(rtdb, `chat/friends/${targetKey}/${cleanPeer}`)).catch(() => {});
              hasChanges = true;
            }
          });
          if (hasChanges) {
            emit();
          }
        }
      };

      unsubs.push(
        sbSubscribeCollectionMap<any>(`chat/friend_actions/${targetKey}`, processUnfriendActions)
      );

      // Real-time unfriend action listener in RTDB fallback
      const actionRef = ref(rtdb, `chat/friend_actions/${targetKey}`);
      const unsubAction = onValue(actionRef, (snapshot) => {
        processUnfriendActions(snapshot.val());
      });
      unsubs.push(unsubAction);
    } catch {}
  });

  return () => {
    unsubs.forEach((u) => {
      try {
        u();
      } catch {}
    });
  };
};

export interface FriendAcceptedEvent {
  friend: ChatContact;
  acceptedAt: number;
  acceptedByName: string;
  requesterId: string;
}

// Global deduplication set across subscriptions to prevent repeat alerts
const globalProcessedAcceptedEvents = new Set<string>();

/**
 * Subscribe to Friend Request Accepted Events in Real-Time!
 * When a recipient accepts a friend request, this immediately fires on the sender's client
 * providing instant notification, sound, and a direct 1-tap "Chat Now" pathway.
 */
export const subscribeToFriendAccepted = (
  myUserId: string,
  onAccepted: (event: FriendAcceptedEvent) => void,
  extraUserIds?: string[]
): (() => void) => {
  if (!myUserId) return () => {};

  const cleanMy = sanitizeRtdbKey(myUserId);
  const rawTargetIds = [myUserId, cleanMy, ...(extraUserIds || [])];
  const targetIds = Array.from(new Set(rawTargetIds.map(sanitizeRtdbKey).filter(Boolean)));

  const unsubs: Array<() => void> = [];
  const processedEvents = new Set<string>();

  targetIds.forEach((targetKey) => {
    try {
      const processAcceptedEntries = (val: any) => {
        if (val && typeof val === 'object') {
          Object.entries(val).forEach(([peerKey, item]: [string, any]) => {
            const eventKey = `${targetKey}_${peerKey}_${item?.acceptedAt || ''}`;

            void sbDeleteDocument(`chat/friend_accepted/${targetKey}/${peerKey}`).catch(() => false);
            remove(ref(rtdb, `chat/friend_accepted/${targetKey}/${peerKey}`)).catch(() => {});

            if (globalProcessedAcceptedEvents.has(eventKey) || processedEvents.has(eventKey)) {
              return;
            }
            processedEvents.add(eventKey);
            globalProcessedAcceptedEvents.add(eventKey);

            // Stale check: If acceptedAt is older than 2 minutes, ignore alert
            const ageMs = Date.now() - (item?.acceptedAt || 0);
            if (item?.acceptedAt && ageMs > 2 * 60 * 1000) {
              return;
            }

            if (item && item.friend) {
              onAccepted({
                friend: {
                  id: item.friend.id || peerKey,
                  name: item.friend.name || 'Friend',
                  photoURL: item.friend.photoURL || '',
                  isOnline: true,
                  lastSeen: item.friend.lastSeen || item.acceptedAt || Date.now(),
                  statusText: item.friend.statusText || 'Friend 🤝 · Available to chat',
                  classLevel: item.friend.classLevel || 'Friend',
                  uid: item.friend.uid || '',
                  email: item.friend.email || '',
                },
                acceptedAt: item.acceptedAt || Date.now(),
                acceptedByName: item.acceptedByName || item.friend?.name || 'Friend',
                requesterId: item.requesterId || myUserId,
              });
            }
          });
        }
      };

      unsubs.push(
        sbSubscribeCollectionMap<any>(`chat/friend_accepted/${targetKey}`, processAcceptedEntries)
      );

      const acceptedRef = ref(rtdb, `chat/friend_accepted/${targetKey}`);
      const unsub = onValue(acceptedRef, (snapshot) => {
        processAcceptedEntries(snapshot.val());
      });
      unsubs.push(unsub);
    } catch {}
  });

  return () => {
    unsubs.forEach((u) => {
      try {
        u();
      } catch {}
    });
  };
};

// Local storage helpers for Friends
export function getLocalSentFriendRequests(userId: string): FriendRequest[] {
  if (!userId) return [];
  const cleanId = sanitizeRtdbKey(userId);
  try {
    const raw = localStorage.getItem(`nsta_sent_requests_${cleanId}`);
    if (raw) return JSON.parse(raw);
    const globalRaw = localStorage.getItem('nsta_sent_requests_global');
    if (globalRaw) {
      const parsed: FriendRequest[] = JSON.parse(globalRaw);
      return parsed.filter((r) => isSameUser(r.fromId, userId));
    }
  } catch {}
  return [];
}

export function saveLocalSentFriendRequest(userId: string, req: FriendRequest) {
  if (!userId || !req) return;
  const cleanId = sanitizeRtdbKey(userId);
  const list = getLocalSentFriendRequests(userId).filter(
    (r) => r.id !== req.id && !isSameUser(r.toId, req.toId)
  );
  list.unshift(req);
  try {
    localStorage.setItem(`nsta_sent_requests_${cleanId}`, JSON.stringify(list));
    localStorage.setItem('nsta_sent_requests_global', JSON.stringify(list));
  } catch {}
}

export function removeLocalSentFriendRequest(userId: string, targetIdOrReqId: string) {
  if (!userId || !targetIdOrReqId) return;
  const cleanId = sanitizeRtdbKey(userId);
  const list = getLocalSentFriendRequests(userId).filter(
    (r) => r.id !== targetIdOrReqId && !isSameUser(r.toId, targetIdOrReqId) && !isSameUser(r.fromId, targetIdOrReqId)
  );
  try {
    localStorage.setItem(`nsta_sent_requests_${cleanId}`, JSON.stringify(list));
    const globalRaw = localStorage.getItem('nsta_sent_requests_global');
    if (globalRaw) {
      const parsed: FriendRequest[] = JSON.parse(globalRaw);
      const filtered = parsed.filter(
        (r) => r.id !== targetIdOrReqId && !isSameUser(r.toId, targetIdOrReqId) && !isSameUser(r.fromId, targetIdOrReqId)
      );
      localStorage.setItem('nsta_sent_requests_global', JSON.stringify(filtered));
    }
  } catch {}
}

export function getLocalFriendRequests(): FriendRequest[] {
  try {
    const raw = localStorage.getItem('nsta_friend_requests');
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveLocalFriendRequest(req: FriendRequest) {
  const list = getLocalFriendRequests().filter((r) => r.id !== req.id);
  list.unshift(req);
  try {
    localStorage.setItem('nsta_friend_requests', JSON.stringify(list));
  } catch {}
}

export function removeLocalFriendRequest(reqId: string) {
  const list = getLocalFriendRequests().filter((r) => r.id !== reqId);
  try {
    localStorage.setItem('nsta_friend_requests', JSON.stringify(list));
  } catch {}
}

function removeLocalFriendRequestsBetween(firstUserId: string, secondUserId: string) {
  const matchesPair = (request: FriendRequest) =>
    (isSameUser(request.fromId, firstUserId) && isSameUser(request.toId, secondUserId)) ||
    (isSameUser(request.fromId, secondUserId) && isSameUser(request.toId, firstUserId));

  try {
    const incoming = getLocalFriendRequests().filter((request) => !matchesPair(request));
    localStorage.setItem('nsta_friend_requests', JSON.stringify(incoming));
  } catch {}

  try {
    const sentRaw = localStorage.getItem('nsta_sent_requests_global');
    if (sentRaw) {
      const sent = JSON.parse(sentRaw) as FriendRequest[];
      localStorage.setItem(
        'nsta_sent_requests_global',
        JSON.stringify(sent.filter((request) => !matchesPair(request))),
      );
    }
  } catch {}
}

export function getLocalFriends(userId: string): ChatContact[] {
  try {
    const raw = localStorage.getItem(`nsta_friends_${userId}`);
    if (raw) return JSON.parse(raw);
  } catch {}
  return [];
}

export function saveLocalFriend(userId: string, friend: any) {
  const list = getLocalFriends(userId).filter((f) => f.id !== friend.id);
  list.unshift({
    id: friend.id,
    name: friend.name,
    photoURL: friend.photoURL,
    isOnline: false,
    statusText: 'Friend 🤝 · Available to chat',
    classLevel: 'Friend',
  });
  saveAllLocalFriends(userId, list);
}

export function confirmFriendshipLocally(userId: string, friend: ChatContact | any) {
  if (!userId || !friend?.id) return;
  saveLocalFriend(userId, friend);
  removeLocalSentFriendRequest(userId, friend.id);
  removeLocalFriendRequest(`${friend.id}_${userId}`);
  removeLocalFriendRequest(`${userId}_${friend.id}`);
}

function saveAllLocalFriends(userId: string, friends: ChatContact[]) {
  try {
    localStorage.setItem(`nsta_friends_${userId}`, JSON.stringify(friends));
  } catch {}
}

/**
 * Unfriend a user: removes friendship from RTDB and local storage.
 */
export const unfriendUser = async (myUserId: string, friendId: string, extraMyIds?: string[]): Promise<boolean> => {
  const knownFriend = getLocalFriends(myUserId).find(
    (friend) => isSameUser(friend.id, friendId) || isSameUser(friend.uid, friendId),
  );
  const friendIdentityIds = Array.from(
    new Set(
      [friendId, knownFriend?.id, knownFriend?.uid, knownFriend?.email]
        .filter(Boolean)
        .map((value) => String(value)),
    ),
  );
  const rawMyIds = Array.from(new Set([myUserId, ...(extraMyIds || [])].filter(Boolean)));
  const myKeys = Array.from(
    new Set(rawMyIds.map(sanitizeRtdbKey)),
  );
  const friendKeys = Array.from(
    new Set(
      friendIdentityIds.map(sanitizeRtdbKey),
    ),
  );

  // Store in persistent local unfriend list for each of my user IDs
  rawMyIds.forEach((mId) => {
    try {
      const key = `nsta_unfriended_${mId}`;
      const raw = localStorage.getItem(key);
      const existing: string[] = raw ? JSON.parse(raw) : [];
      const updated = Array.from(new Set([...existing, friendId, ...friendKeys]));
      localStorage.setItem(key, JSON.stringify(updated));
    } catch {}
  });

  try {
    // 1. Write an authoritative unfriend event & remove friendship state in Supabase (Primary)
    const sbReady = await isSupabaseSchemaReady();
    if (sbReady) {
      const sbDeletePaths: string[] = [];
      const sbActionPromises: Promise<boolean>[] = [];
      myKeys.forEach((myKey) => {
        friendKeys.forEach((friendKey) => {
          sbDeletePaths.push(
            `chat/friends/${myKey}/${friendKey}`,
            `chat/friends/${friendKey}/${myKey}`,
            `chat/friend_requests/${myKey}/${friendKey}`,
            `chat/friend_requests/${friendKey}/${myKey}`,
            `chat/friend_requests_sent/${myKey}/${friendKey}`,
            `chat/friend_requests_sent/${friendKey}/${myKey}`,
            `chat/friend_accepted/${myKey}/${friendKey}`,
            `chat/friend_accepted/${friendKey}/${myKey}`,
            `chat/friend_actions/${myKey}/${friendKey}`
          );
          sbActionPromises.push(
            sbSetDocument(
              `chat/friend_actions/${friendKey}/${myKey}`,
              {
                type: 'UNFRIENDED',
                unfriendedBy: myUserId,
                timestamp: Date.now(),
              },
              false
            ).catch(() => false)
          );
        });
      });
      await Promise.allSettled([
        sbBatchDeleteDocuments(sbDeletePaths),
        ...sbActionPromises,
      ]);
    }
  } catch (e) {
    console.warn('[Nsta Messenger] Error unfriending user in Supabase:', e);
  }

  try {
    // 2. Mirror unfriend event in RTDB in background for legacy listeners
    const actionUpdates: Record<string, any> = {};
    myKeys.forEach((myKey) => {
      friendKeys.forEach((friendKey) => {
        actionUpdates[`chat/friends/${myKey}/${friendKey}`] = null;
        actionUpdates[`chat/friends/${friendKey}/${myKey}`] = null;
        actionUpdates[`chat/friend_requests/${myKey}/${friendKey}`] = null;
        actionUpdates[`chat/friend_requests/${friendKey}/${myKey}`] = null;
        actionUpdates[`chat/friend_requests_sent/${myKey}/${friendKey}`] = null;
        actionUpdates[`chat/friend_requests_sent/${friendKey}/${myKey}`] = null;
        actionUpdates[`chat/friend_accepted/${myKey}/${friendKey}`] = null;
        actionUpdates[`chat/friend_accepted/${friendKey}/${myKey}`] = null;
        actionUpdates[`chat/friend_actions/${friendKey}/${myKey}`] = {
          type: 'UNFRIENDED',
          unfriendedBy: myUserId,
          timestamp: Date.now(),
        };
        actionUpdates[`chat/friend_actions/${myKey}/${friendKey}`] = null;
      });
    });
    await update(ref(rtdb), actionUpdates).catch(async () => {
      for (const myKey of myKeys) {
        for (const friendKey of friendKeys) {
          await remove(ref(rtdb, `chat/friends/${myKey}/${friendKey}`)).catch(() => {});
          await remove(ref(rtdb, `chat/friend_requests/${myKey}/${friendKey}`)).catch(() => {});
          await remove(ref(rtdb, `chat/friend_requests_sent/${myKey}/${friendKey}`)).catch(() => {});
          await set(ref(rtdb, `chat/friend_actions/${friendKey}/${myKey}`), {
            type: 'UNFRIENDED',
            unfriendedBy: myUserId,
            timestamp: Date.now(),
          }).catch(() => {});
        }
      }
    });

    friendKeys.forEach((friendKey) => {
      myKeys.forEach((myKey) => {
        remove(ref(rtdb, `chat/friends/${friendKey}/${myKey}`)).catch(() => {});
      });
    });
  } catch (e) {
    console.warn('[Nsta Messenger] Error unfriending user in RTDB:', e);
  }

  // 3. Remove from every local alias cache, including the peer cache when it
  // exists in the same browser.
  const localUserIds = Array.from(new Set([myUserId, ...myKeys]));
  const localFriendIds = Array.from(new Set([friendId, ...friendKeys]));
  localUserIds.forEach((userId) => {
    saveAllLocalFriends(
      userId,
      getLocalFriends(userId).filter(
        (friend) => !isSameUser(friend.id, friendId) && !isSameUser(friend.uid, friendId),
      ),
    );
  });
  localFriendIds.forEach((userId) => {
    saveAllLocalFriends(
      userId,
      getLocalFriends(userId).filter(
        (friend) => !isSameUser(friend.id, myUserId) && !isSameUser(friend.uid, myUserId),
      ),
    );
  });

  removeLocalFriendRequestsBetween(myUserId, friendId);
  removeLocalSentFriendRequest(myUserId, friendId);
  removeLocalSentFriendRequest(friendId, myUserId);

  return true;
};

/**
 * Block a user: blocks messaging and unfriends them.
 */
export const blockUser = async (
  myUserId: string,
  targetUser: { id: string; name: string }
): Promise<boolean> => {
  const cleanMy = sanitizeRtdbKey(myUserId);
  const cleanTarget = sanitizeRtdbKey(targetUser.id);

  const blockData = {
    id: targetUser.id,
    name: targetUser.name,
    blockedAt: Date.now(),
  };

  try {
    const reverseBlock = { blockedBy: myUserId, blockedAt: Date.now() };
    await sbSetDocument(`chat/blocked_users/${cleanMy}/${cleanTarget}`, blockData, false).catch(() => false);
    await sbSetDocument(`chat/blocked_by/${cleanTarget}/${cleanMy}`, reverseBlock, false).catch(() => false);
    await set(ref(rtdb, `chat/blocked_users/${cleanMy}/${cleanTarget}`), blockData).catch(() => {});
    await set(ref(rtdb, `chat/blocked_by/${cleanTarget}/${cleanMy}`), reverseBlock).catch(() => {});
  } catch (e) {
    console.warn('[Nsta Messenger] Error saving block:', e);
  }

  // Save to local storage
  const currentBlocked = getLocalBlockedUsers(myUserId);
  if (!currentBlocked.some((b) => b.id === targetUser.id)) {
    currentBlocked.push(blockData);
    try {
      localStorage.setItem(`nsta_blocked_${myUserId}`, JSON.stringify(currentBlocked));
    } catch {}
  }

  // Automatically unfriend upon blocking
  await unfriendUser(myUserId, targetUser.id);

  // Clear any pending friend requests in both directions
  try {
    await cancelFriendRequest(myUserId, targetUser.id);
    await cancelFriendRequest(targetUser.id, myUserId);
  } catch {}

  return true;
};

/**
 * Unblock a user.
 */
export const unblockUser = async (myUserId: string, targetUserId: string): Promise<boolean> => {
  const cleanMy = sanitizeRtdbKey(myUserId);
  const cleanTarget = sanitizeRtdbKey(targetUserId);

  try {
    await sbBatchDeleteDocuments([
      `chat/blocked_users/${cleanMy}/${cleanTarget}`,
      `chat/blocked_by/${cleanTarget}/${cleanMy}`,
      `chat/blocked_users/${myUserId}/${targetUserId}`,
      `chat/blocked_by/${targetUserId}/${myUserId}`,
    ]).catch(() => false);
    await remove(ref(rtdb, `chat/blocked_users/${cleanMy}/${cleanTarget}`)).catch(() => {});
    await remove(ref(rtdb, `chat/blocked_by/${cleanTarget}/${cleanMy}`)).catch(() => {});
    if (cleanMy !== myUserId || cleanTarget !== targetUserId) {
      await remove(ref(rtdb, `chat/blocked_users/${myUserId}/${targetUserId}`)).catch(() => {});
      await remove(ref(rtdb, `chat/blocked_by/${targetUserId}/${myUserId}`)).catch(() => {});
    }
  } catch (e) {
    console.warn('[Nsta Messenger] Error unblocking:', e);
  }

  const currentBlocked = getLocalBlockedUsers(myUserId).filter((b) => b.id !== targetUserId);
  try {
    localStorage.setItem(`nsta_blocked_${myUserId}`, JSON.stringify(currentBlocked));
  } catch {}

  return true;
};

export function getLocalBlockedUsers(myUserId: string): { id: string; name: string; blockedAt: number }[] {
  try {
    const raw = localStorage.getItem(`nsta_blocked_${myUserId}`);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

/**
 * Subscribe to Blocked Users list (users I have blocked).
 */
export const subscribeToBlockedUsers = (
  myUserId: string,
  callback: (blocked: { id: string; name: string; blockedAt: number }[]) => void
): (() => void) => {
  const cleanMy = sanitizeRtdbKey(myUserId);
  const local = getLocalBlockedUsers(myUserId);
  callback(local);

  let sbMap: Record<string, any> = {};
  let rtdbMap: Record<string, any> = {};
  const emitBlocked = () => {
    const merged = { ...rtdbMap, ...sbMap };
    const list = Object.values(merged) as { id: string; name: string; blockedAt: number }[];
    if (list.length > 0) {
      try {
        localStorage.setItem(`nsta_blocked_${myUserId}`, JSON.stringify(list));
      } catch {}
      callback(list);
    } else {
      callback(local.length > 0 ? local : []);
    }
  };

  const unsubSb = sbSubscribeCollectionMap<any>(`chat/blocked_users/${cleanMy}`, (rows) => {
    sbMap = rows || {};
    emitBlocked();
  });

  const blockRef = ref(rtdb, `chat/blocked_users/${cleanMy}`);
  const unsubRtdb = onValue(
    blockRef,
    (snapshot) => {
      const val = snapshot.val();
      rtdbMap = val && typeof val === 'object' ? val : {};
      emitBlocked();
    },
    () => {
      callback(local);
    }
  );

  return () => {
    unsubSb();
    unsubRtdb();
  };
};

/**
 * Subscribe to list of user IDs who have blocked me.
 */
export const subscribeToBlockedByList = (
  myUserId: string,
  callback: (blockedByIds: string[]) => void
): (() => void) => {
  if (!myUserId) return () => {};
  const cleanMy = sanitizeRtdbKey(myUserId);
  let sbKeys: string[] = [];
  let rtdbKeys: string[] = [];
  const emitBlockedBy = () => {
    callback(Array.from(new Set([...sbKeys, ...rtdbKeys])));
  };

  const unsubSb = sbSubscribeCollectionMap<any>(`chat/blocked_by/${cleanMy}`, (rows) => {
    sbKeys = rows ? Object.keys(rows) : [];
    emitBlockedBy();
  });

  const blockByRef = ref(rtdb, `chat/blocked_by/${cleanMy}`);
  const unsubRtdb = onValue(
    blockByRef,
    (snapshot) => {
      const val = snapshot.val();
      rtdbKeys = val && typeof val === 'object' ? Object.keys(val) : [];
      emitBlockedBy();
    },
    () => {
      callback([]);
    }
  );

  return () => {
    unsubSb();
    unsubRtdb();
  };
};

/**
 * Clear Chat History locally
 */
export const clearChatHistory = (contextId: string, isGroup: boolean) => {
  const cacheKey = isGroup ? `group_${contextId}` : `dm_${contextId}`;
  try {
    localStorage.setItem(`wa_msgs_${cacheKey}`, JSON.stringify([]));
  } catch {}
};

// ── React to Message (WhatsApp Emoji Reaction) ────────────────────────────────
export const reactToChatMessage = async (
  isGroup: boolean,
  contextId: string, // convId or groupId
  msgId: string,
  userId: string,
  emoji: string
) => {
  const cacheKey = isGroup ? `group_${contextId}` : `dm_${contextId}`;
  const localList = getLocalMessages(cacheKey);
  const target = localList.find((m) => m.id === msgId);
  const currentReaction = target?.reactions?.[userId];
  const nextEmoji = currentReaction === emoji ? null : emoji;

  // Optimistic update in local cache
  const updated = localList.map((m) => {
    if (m.id === msgId) {
      const reactions = { ...(m.reactions || {}) };
      if (nextEmoji) {
        reactions[userId] = nextEmoji;
      } else {
        delete reactions[userId];
      }
      return { ...m, reactions };
    }
    return m;
  });
  setLocalMessages(cacheKey, updated);

  const msgDocPath = isGroup
    ? `chat/whatsapp_groups/${contextId}/${msgId}`
    : `chat/whatsapp_direct/${contextId}/${msgId}`;
  const path = `${msgDocPath}/reactions/${userId}`;

  try {
    const existingMsg =
      (await sbGetDocument<ChatMessage>(msgDocPath).catch(() => null)) || target;
    if (existingMsg) {
      const reactions = { ...(existingMsg.reactions || {}) };
      if (nextEmoji) {
        reactions[userId] = nextEmoji;
      } else {
        delete reactions[userId];
      }
      await sbSetDocument(msgDocPath, { ...existingMsg, reactions }, false).catch(() => false);
    }
    if (nextEmoji) {
      await set(ref(rtdb, path), nextEmoji).catch(() => {});
    } else {
      await remove(ref(rtdb, path)).catch(() => {});
    }
  } catch (e) {
    console.warn('[WhatsApp] Reaction error:', e);
  }
};

// ── Local Storage Helpers ────────────────────────────────────────────────────
function getLocalMessages(key: string, currentUserId?: string): ChatMessage[] {
  try {
    const raw = localStorage.getItem(`wa_msgs_${key}`);
    const list: ChatMessage[] = raw ? JSON.parse(raw) : [];
    return list.filter((m) => {
      if (!m || !m.id) return false;
      if (
        m.isDeletedForEveryone ||
        (m as any).deletedCompletely ||
        m.text === '🚫 This message was deleted' ||
        isMessageDeletedForEveryone(m.id)
      ) {
        return false;
      }
      if (currentUserId && isMessageDeletedForUser(currentUserId, m)) {
        return false;
      }
      return true;
    });
  } catch {
    return [];
  }
}

function setLocalMessages(key: string, msgs: ChatMessage[], currentUserId?: string) {
  try {
    const filtered = msgs.filter((m) => {
      if (!m || !m.id) return false;
      if (
        m.isDeletedForEveryone ||
        (m as any).deletedCompletely ||
        m.text === '🚫 This message was deleted' ||
        isMessageDeletedForEveryone(m.id)
      ) {
        return false;
      }
      if (currentUserId && isMessageDeletedForUser(currentUserId, m)) {
        return false;
      }
      return true;
    });
    localStorage.setItem(`wa_msgs_${key}`, JSON.stringify(filtered.slice(-100)));
  } catch {}
}

function saveLocalMessage(key: string, msg: ChatMessage, currentUserId?: string) {
  if (
    !msg ||
    !msg.id ||
    msg.isDeletedForEveryone ||
    (msg as any).deletedCompletely ||
    msg.text === '🚫 This message was deleted' ||
    isMessageDeletedForEveryone(msg.id)
  ) {
    return;
  }
  const list = getLocalMessages(key, currentUserId);
  if (!currentUserId || !isMessageDeletedForUser(currentUserId, msg)) {
    list.push(msg);
  }
  setLocalMessages(key, list, currentUserId);
}

export function getLocalGroups(): ChatGroup[] {
  try {
    const raw = localStorage.getItem('wa_study_groups');
    if (raw) {
      const parsed: ChatGroup[] = JSON.parse(raw);
      // Strip any legacy demo group IDs
      const cleaned = parsed.filter(
        (g) =>
          g.id !== 'group_board_warriors' &&
          g.id !== 'group_maths_doubts' &&
          g.id !== 'group_lucent_gk'
      );
      return cleaned;
    }
  } catch {}
  return [];
}

// ── Starter Peer Messages (No fake demo messages) ───────────────
function getStarterPeerMessages(_peerId: string): ChatMessage[] {
  return [];
}

function getStarterGroupMessages(_groupId: string): ChatMessage[] {
  return [];
}

// ── Automated Study Peer / Bot Response Generator ────────────────────────────
function triggerPeerReply(convId: string, peerId: string, userText: string, studentName: string) {
  const peer = SEEDED_CONTACTS.find((c) => c.id === peerId);
  const peerName = peer?.name || 'Study Partner';
  let replyText = `Bahut badhiya ${studentName}! Is question ko maine note kar liya hai. Main revision karke detail solution bhejta hoon 👍`;

  const lower = userText.toLowerCase();
  if (peerId === 'peer_iic_ai_tutor') {
    if (lower.includes('formula') || lower.includes('math') || lower.includes('science')) {
      replyText = `💡 **Concept Guide**: "${userText}" par sabse zaroori formula hai: a_n = a + (n-1)d (AP) aur Quadratic formula: x = (-b ± √(b²-4ac))/(2a). Kya iska detailed step dekhna chahte hain?`;
    } else if (lower.includes('gk') || lower.includes('lucent') || lower.includes('history')) {
      replyText = `📚 **GK Quick Fact**: Samvidhan Sabha ki pehli baithak 9 December 1946 ko hui thi aur Dr. Sachchidananda Sinha asthayi adhyaksh the. Is topic ke 10 MCQs app me available hain!`;
    } else {
      replyText = `Haan bilkul ${studentName}! "${userText}" samajh gaya. Aap apne syllabus ka chapter open karke revision test de sakte hain ya group study room me live battle khel sakte hain! 🚀`;
    }
  } else if (lower.includes('notes') || lower.includes('pdf')) {
    replyText = `Haan bilkul! Notes section me summary check karo, maine PDF points highlight kar diye hain.`;
  } else if (lower.includes('test') || lower.includes('quiz') || lower.includes('mcq')) {
    replyText = `Chalo shaam ko live MCQ battle room me match lagate hain! Tum room create karo code share karna 🔥`;
  } else if (lower.includes('kaisa') || lower.includes('kaise') || lower.includes('hi') || lower.includes('hello')) {
    replyText = `Hello ${studentName}! Main theek hoon, abhi mock test solve kar raha tha. Tumhari preparation kaisi chal rahi hai?`;
  }

  const replyMsg: ChatMessage = {
    id: `reply_${Date.now()}`,
    senderId: peerId,
    senderName: peerName,
    text: replyText,
    timestamp: Date.now(),
    type: 'TEXT',
    status: 'READ',
  };

  try {
    sbSetDocument(`chat/whatsapp_direct/${convId}/${replyMsg.id}`, replyMsg, false).catch(() => false);
    set(ref(rtdb, `chat/whatsapp_direct/${convId}/${replyMsg.id}`), replyMsg).catch(() => {});
  } catch {}
  saveLocalMessage(`dm_${convId}`, replyMsg);
}

// ── Delete Message: For Me vs For Everyone ──────────────────────────────────
export const deleteChatMessage = async (
  isGroup: boolean,
  contextId: string, // convId or groupId
  msgId: string,
  userId: string,
  mode: 'FOR_ME' | 'FOR_EVERYONE',
  allUserAliases?: string[]
) => {
  const cacheKey = isGroup ? `group_${contextId}` : `dm_${contextId}`;
  const localList = getLocalMessages(cacheKey);

  // Security authorization: A user can ONLY delete for everyone if they sent the message (or group creator / alias match)
  let effectiveMode = mode;
  if (mode === 'FOR_EVERYONE') {
    const targetMsg = localList.find((m) => m.id === msgId);
    if (targetMsg) {
      const isSender =
        isSameUser(targetMsg.senderId, userId) ||
        (allUserAliases && allUserAliases.some((alias) => isSameUser(targetMsg.senderId, alias)));
      if (!isSender && !isGroup) {
        console.warn(
          `[WhatsApp Security] User ${userId} is not the sender of message ${msgId}. Forcing FOR_ME.`
        );
        effectiveMode = 'FOR_ME';
      }
    }
  }

  if (effectiveMode === 'FOR_ME') {
    // 1. Permanently register in persistent deleted-for-me cache across all aliases
    addMessageToDeletedForMe(userId, msgId);
    if (allUserAliases && allUserAliases.length > 0) {
      allUserAliases.forEach((alias) => addMessageToDeletedForMe(alias, msgId));
    }

    // 2. Delete for me: remove immediately from local cache
    const updated = localList.filter((m) => m.id !== msgId);
    setLocalMessages(cacheKey, updated, userId);

    // 3. Sync deletedFor flag to Supabase (Primary) + RTDB
    try {
      const msgDocPath = isGroup
        ? `chat/whatsapp_groups/${contextId}/${msgId}`
        : `chat/whatsapp_direct/${contextId}/${msgId}`;
      const path = `${msgDocPath}/deletedFor`;
      const cleanUser = sanitizeRtdbKey(userId);
      const existingMsg = await sbGetDocument<any>(msgDocPath).catch(() => null);
      if (existingMsg) {
        const nextDeletedFor =
          Array.isArray(existingMsg.deletedFor)
            ? Array.from(new Set([...existingMsg.deletedFor, cleanUser, userId, ...(allUserAliases || [])].filter(Boolean)))
            : {
                ...(existingMsg.deletedFor || {}),
                [cleanUser]: true,
                ...(cleanUser !== userId ? { [userId]: true } : {}),
              };
        if (!Array.isArray(nextDeletedFor) && allUserAliases) {
          for (const alias of allUserAliases) {
            const ca = sanitizeRtdbKey(alias);
            if (ca) nextDeletedFor[ca] = true;
          }
        }
        await sbSetDocument(msgDocPath, { ...existingMsg, deletedFor: nextDeletedFor }, false).catch(() => false);
      }
      await set(ref(rtdb, `${path}/${cleanUser}`), true).catch(() => {});
      if (cleanUser !== userId) {
        await set(ref(rtdb, `${path}/${userId}`), true).catch(() => {});
      }
      if (allUserAliases) {
        for (const alias of allUserAliases) {
          const ca = sanitizeRtdbKey(alias);
          if (ca) await set(ref(rtdb, `${path}/${ca}`), true).catch(() => {});
        }
      }
    } catch {}
  } else {
    // Delete for everyone:
    // 1. Mark in permanent deleted-for-everyone registry immediately
    addMessageToDeletedForEveryone(msgId);

    // 2. Completely remove from local cache so it vanishes immediately on screen
    const updated = localList.filter((m) => m.id !== msgId);
    setLocalMessages(cacheKey, updated);

    const targetMsg = localList.find((m) => m.id === msgId);
    const tombstone = cleanPayload({
      id: msgId,
      isDeletedForEveryone: true,
      deletedCompletely: true,
      text: '🚫 This message was deleted',
      deletedAt: Date.now(),
      status: 'READ',
      type: 'TEXT',
      senderId: targetMsg?.senderId || userId,
      senderName: targetMsg?.senderName || 'Student',
      mediaUrl: null,
      voiceDuration: null,
      doubtSubject: null,
      replyTo: null,
      reactions: null,
    });

    const msgPath = isGroup
      ? `chat/whatsapp_groups/${contextId}/${msgId}`
      : `chat/whatsapp_direct/${contextId}/${msgId}`;

    const deletedRegistryPath = isGroup
      ? `chat/whatsapp_group_deleted/${contextId}/${msgId}`
      : `chat/whatsapp_direct_deleted/${contextId}/${msgId}`;

    // 3. Write to Supabase + RTDB deleted registry
    try {
      const regPayload = { deletedAt: Date.now(), deletedBy: userId };
      await sbSetDocument(deletedRegistryPath, regPayload, false).catch(() => false);
      await sbSetDocument(msgPath, tombstone, true).catch(() => false);
      await set(ref(rtdb, deletedRegistryPath), regPayload).catch(() => {});
    } catch (e) {
      console.warn('[WhatsApp] Deleted registry error:', e);
    }

    // 4. Update RTDB message node with tombstone
    try {
      await update(ref(rtdb, msgPath), tombstone);
    } catch (e) {
      try {
        await set(ref(rtdb, msgPath), tombstone);
      } catch (err) {
        console.warn('[WhatsApp] RTDB tombstone fallback:', err);
      }
    }
  }
};

// ── Mark Messages as Read ───────────────────────────────────────────────────
export const markMessagesAsRead = async (
  isGroup: boolean,
  contextId: string,
  myUserId: string
) => {
  if (!myUserId || !contextId) return;
  const cacheKey = isGroup ? `group_${contextId}` : `dm_${contextId}`;
  const localList = getLocalMessages(cacheKey);
  const now = Date.now();
  let changed = false;
  const cleanMyUser = sanitizeRtdbKey(myUserId);

  const updated = localList.map((m) => {
    // CRITICAL: NEVER mark my own sent messages as READ!
    // A user can ONLY mark messages sent by OTHER people as READ when they open the chat.
    if (m && m.senderId && !isSameUser(m.senderId, myUserId)) {
      if (isGroup) {
        const currentReadBy = m.readBy || {};
        if (!currentReadBy[cleanMyUser]) {
          changed = true;
          return {
            ...m,
            readBy: { ...currentReadBy, [cleanMyUser]: now },
          };
        }
      } else {
        if (m.status !== 'READ' || !m.readByRecipient) {
          changed = true;
          return {
            ...m,
            status: 'READ' as const,
            seen: true,
            readAt: m.readAt || now,
            readByRecipient: true,
            readBy: { ...(m.readBy || {}), [cleanMyUser]: now },
          };
        }
      }
    }
    return m;
  });

  if (changed) {
    setLocalMessages(cacheKey, updated);
  }

  // Update Supabase + RTDB for direct chats: ONLY mark messages from the peer recipient
  if (!isGroup) {
    try {
      const unreadFromPeer = localList.filter(
        (m) => m && m.senderId && !isSameUser(m.senderId, myUserId) && (m.status !== 'READ' || !m.readByRecipient)
      );
      for (const m of unreadFromPeer.slice(-15)) {
        const msgPath = `chat/whatsapp_direct/${contextId}/${m.id}`;
        void sbSetDocument(
          msgPath,
          {
            ...m,
            status: 'READ',
            seen: true,
            readAt: m.readAt || now,
            readByRecipient: true,
            readBy: { ...(m.readBy || {}), [cleanMyUser]: now },
          },
          false
        ).catch(() => false);
        update(ref(rtdb, msgPath), {
          status: 'READ',
          seen: true,
          readAt: now,
          readByRecipient: true,
          [`readBy/${cleanMyUser}`]: now,
        }).catch(() => {});
      }
    } catch {}
  } else {
    // Update Supabase + RTDB for group chats: ONLY record readBy for this user
    try {
      const unreadGroup = localList.filter(
        (m) => m && m.senderId && !isSameUser(m.senderId, myUserId) && (!m.readBy || !m.readBy[cleanMyUser])
      );
      for (const m of unreadGroup.slice(-15)) {
        const msgPath = `chat/whatsapp_groups/${contextId}/${m.id}`;
        void sbSetDocument(
          msgPath,
          {
            ...m,
            readBy: { ...(m.readBy || {}), [cleanMyUser]: now },
          },
          false
        ).catch(() => false);
        update(ref(rtdb, msgPath), {
          [`readBy/${cleanMyUser}`]: now,
        }).catch(() => {});
      }
    } catch {}
  }
};

// ── Auto-Delete / Disappearing Messages Timers ───────────────────────────────
// Options: 0 = Off, 86400000 = 24h, 604800000 = 7d, 2592000000 = 30d, 7776000000 = 90d, -1 = Snapchat/Vanish
export const getDisappearingTimer = (contextId: string): number => {
  try {
    const raw = localStorage.getItem(`wa_disappearing_${contextId}`);
    return raw ? parseInt(raw, 10) : 0;
  } catch {
    return 0;
  }
};

export const setDisappearingTimer = (contextId: string, durationMs: number): void => {
  try {
    localStorage.setItem(`wa_disappearing_${contextId}`, String(durationMs));
  } catch {}
};

/**
 * Checks whether a message is saved (by current user or flagged as saved in chat).
 * Saved messages NEVER disappear in disappearing timers or Snapchat vanish mode until unsaved.
 */
export const isMessageSaved = (msg?: ChatMessage, userId?: string): boolean => {
  if (!msg) return false;
  if (msg.isSaved === true) return true;
  if (userId) {
    if (msg.savedBy && (msg.savedBy[userId] || msg.savedBy[sanitizeRtdbKey(userId)])) {
      return true;
    }
    try {
      const raw = localStorage.getItem(`wa_saved_msgs_${userId}`);
      if (raw) {
        const list: string[] = JSON.parse(raw);
        if (list.includes(msg.id)) return true;
      }
    } catch {}
  }
  return false;
};

/**
 * Toggle Save / Bookmark for a message (Snapchat-style "Save in Chat")
 * "save kìya gaya message snapchart wala mode me delete na hoga unsave hone pe hi delete hoga"
 */
export const toggleSaveChatMessage = async (
  isGroup: boolean,
  contextId: string,
  msgId: string,
  userId: string,
  explicitState?: boolean
): Promise<boolean> => {
  const cacheKey = isGroup ? `group_${contextId}` : `dm_${contextId}`;
  const localList = getLocalMessages(cacheKey);
  const target = localList.find((m) => m.id === msgId);
  const currentSaved = isMessageSaved(target, userId);
  const nextSaved = explicitState !== undefined ? explicitState : !currentSaved;

  // 1. Update in local cache
  const updated = localList.map((m) => {
    if (m.id === msgId) {
      const savedBy = { ...(m.savedBy || {}) };
      if (nextSaved) {
        savedBy[userId] = true;
      } else {
        delete savedBy[userId];
        delete savedBy[sanitizeRtdbKey(userId)];
      }
      const hasAnySaver = Object.values(savedBy).some(Boolean);
      return {
        ...m,
        isSaved: nextSaved || hasAnySaver,
        savedBy,
      };
    }
    return m;
  });
  setLocalMessages(cacheKey, updated);

  // 2. Persist in local storage dedicated key for resilient backup
  try {
    const localKey = `wa_saved_msgs_${userId}`;
    const raw = localStorage.getItem(localKey);
    let savedList: string[] = raw ? JSON.parse(raw) : [];
    if (nextSaved) {
      if (!savedList.includes(msgId)) savedList.push(msgId);
    } else {
      savedList = savedList.filter((id) => id !== msgId);
    }
    localStorage.setItem(localKey, JSON.stringify(savedList));
  } catch {}

  // 3. Sync to Supabase (Primary) + RTDB
  try {
    const cleanUser = sanitizeRtdbKey(userId);
    const basePath = isGroup
      ? `chat/whatsapp_groups/${contextId}/${msgId}`
      : `chat/whatsapp_direct/${contextId}/${msgId}`;

    const existingMsg = (await sbGetDocument<ChatMessage>(basePath).catch(() => null)) || target;
    if (existingMsg) {
      const nextSavedBy = { ...(existingMsg.savedBy || {}) };
      if (nextSaved) {
        nextSavedBy[cleanUser] = true;
      } else {
        delete nextSavedBy[cleanUser];
        delete nextSavedBy[userId];
      }
      const hasAny = Object.values(nextSavedBy).some(Boolean);
      await sbSetDocument(
        basePath,
        { ...existingMsg, savedBy: nextSavedBy, isSaved: nextSaved || hasAny },
        false
      ).catch(() => false);
    }

    if (nextSaved) {
      await set(ref(rtdb, `${basePath}/savedBy/${cleanUser}`), true).catch(() => {});
      await set(ref(rtdb, `${basePath}/isSaved`), true).catch(() => {});
    } else {
      await remove(ref(rtdb, `${basePath}/savedBy/${cleanUser}`)).catch(() => {});
      const snap = await get(ref(rtdb, `${basePath}/savedBy`));
      const val = snap.val();
      if (!val || Object.keys(val).length === 0) {
        await set(ref(rtdb, `${basePath}/isSaved`), false).catch(() => {});
      }
    }
  } catch (e) {
    console.warn('[WhatsApp] toggleSaveChatMessage error:', e);
  }

  return nextSaved;
};

/**
 * Filter messages based on disappearing messages timer & deletedFor.
 * Saved messages NEVER disappear under vanishing or expiration timers!
 */
export const filterDisappearingMessages = (
  msgs: ChatMessage[],
  contextId: string,
  currentUserId?: string
): ChatMessage[] => {
  const timer = getDisappearingTimer(contextId);
  const now = Date.now();

  return msgs.filter((m) => {
    if (!m || !m.id) return false;

    // 0. Completely purge if deleted for everyone (even if previously saved or starred)
    if (
      m.isDeletedForEveryone ||
      (m as any).deletedCompletely ||
      m.text === '🚫 This message was deleted' ||
      isMessageDeletedForEveryone(m.id)
    ) {
      return false;
    }

    // 1. Hide if deleted for current user
    if (currentUserId && isMessageDeletedForUser(currentUserId, m)) {
      return false;
    }

    // 2. Saved messages NEVER disappear under duration timer or Snapchat Vanish mode!
    // "save kìya gaya message snapchart wala mode me delete na hoga unsave hone pe hi delete hoga"
    if (isMessageSaved(m, currentUserId)) {
      return true;
    }

    // 3. Hide if expired under duration timer (24h, 7d, 30d, 90d)
    if (timer > 0) {
      if (now - m.timestamp > timer) {
        return false;
      }
    }

    return true;
  });
};

/**
 * Snapchat / Vanish Mode: Clear read messages when user navigates back / exits chat.
 * "save kìya gaya message snapchart wala mode me delete na hoga unsave hone pe hi delete hoga"
 */
export const clearSeenVanishMessages = (
  contextId: string,
  isGroup: boolean,
  currentUserId: string
): void => {
  const timer = getDisappearingTimer(contextId);
  if (timer !== -1) return; // Only active in Snapchat / Vanish mode

  const cacheKey = isGroup ? `group_${contextId}` : `dm_${contextId}`;
  const localList = getLocalMessages(cacheKey);

  // Filter out any messages that have been read/seen, EXCEPT saved messages!
  const kept = localList.filter((m) => {
    // Saved in chat: keep it permanently until unsaved!
    if (isMessageSaved(m, currentUserId)) {
      return true;
    }
    // Delete seen/read messages when exiting
    if (m.senderId !== currentUserId && m.status === 'READ') {
      return false;
    }
    return true;
  });

  setLocalMessages(cacheKey, kept);

  // In Supabase + RTDB, clean up unsaved seen messages so they don't reappear
  try {
    localList.forEach((m) => {
      if (!isMessageSaved(m, currentUserId) && m.senderId !== currentUserId && m.status === 'READ') {
        const msgPath = isGroup
          ? `chat/whatsapp_groups/${contextId}/${m.id}`
          : `chat/whatsapp_direct/${contextId}/${m.id}`;
        void sbDeleteDocument(msgPath).catch(() => false);
        remove(ref(rtdb, msgPath)).catch(() => {});
      }
    });
  } catch {}
};

// ── Chat Lock (PIN-Protected Chats) ──────────────────────────────────────────
const CHAT_PIN_STORAGE_KEY = 'nsta_chat_pin_code';
const LOCKED_CHATS_STORAGE_KEY = 'nsta_locked_chat_ids';

export const getLockedChatIds = (): string[] => {
  try {
    const raw = localStorage.getItem(LOCKED_CHATS_STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
};

// Memory cache for currently unlocked chats in active session
const sessionUnlockedChats = new Set<string>();

export const unlockChatInSession = (contextId: string): void => {
  if (contextId) sessionUnlockedChats.add(contextId);
};

export const lockChatInSession = (contextId?: string): void => {
  if (contextId) {
    sessionUnlockedChats.delete(contextId);
  } else {
    sessionUnlockedChats.clear();
  }
};

export const isChatLocked = (contextId: string): boolean => {
  if (!contextId) return false;
  // Chat lock: returns true unless unlocked in the current session.
  return !sessionUnlockedChats.has(contextId);
};

export const toggleChatLock = (contextId: string): boolean => {
  if (sessionUnlockedChats.has(contextId)) {
    sessionUnlockedChats.delete(contextId);
    return true;
  } else {
    sessionUnlockedChats.add(contextId);
    return false;
  }
};

// ── 1. Default Master Password (Applies to all normal / unstarred chats) ─────
export const getDefaultChatPin = (userId?: string): string => {
  try {
    if (userId) {
      const userSpecific = localStorage.getItem(`nsta_default_chat_pin_${userId}`);
      if (userSpecific) return userSpecific;
      const legacySpecific = localStorage.getItem(`nsta_master_chat_pin_${userId}`);
      if (legacySpecific) return legacySpecific;
    }
    return localStorage.getItem(CHAT_PIN_STORAGE_KEY) || '';
  } catch {
    return '';
  }
};

export const setDefaultChatPin = (pin: string, userId?: string): void => {
  try {
    const trimmed = (pin || '').trim();
    if (userId) {
      localStorage.setItem(`nsta_default_chat_pin_${userId}`, trimmed);
      localStorage.setItem(`nsta_master_chat_pin_${userId}`, trimmed);
    }
    localStorage.setItem(CHAT_PIN_STORAGE_KEY, trimmed);
  } catch {}
};

export const hasDefaultChatPin = (userId?: string): boolean => {
  return !!getDefaultChatPin(userId);
};

// ── 2. Special Category Password (Applies to Star-marked / Special chats) ─────
const SPECIAL_CATEGORY_PIN_KEY = 'nsta_special_chat_category_pin';

export const getSpecialChatCategoryPin = (userId?: string): string => {
  try {
    if (userId) {
      const userSpecific = localStorage.getItem(`${SPECIAL_CATEGORY_PIN_KEY}_${userId}`);
      if (userSpecific) return userSpecific;
    }
    return localStorage.getItem(SPECIAL_CATEGORY_PIN_KEY) || '';
  } catch {
    return '';
  }
};

export const setSpecialChatCategoryPin = (pin: string, userId?: string): void => {
  try {
    const trimmed = (pin || '').trim();
    if (userId) {
      localStorage.setItem(`${SPECIAL_CATEGORY_PIN_KEY}_${userId}`, trimmed);
    }
    localStorage.setItem(SPECIAL_CATEGORY_PIN_KEY, trimmed);
  } catch {}
};

export const hasSpecialChatCategoryPin = (userId?: string): boolean => {
  return !!getSpecialChatCategoryPin(userId);
};

// ── 3. Star-Marked / Special Contacts & Chats Management ────────────────────
const STARRED_CHATS_STORAGE_KEY = 'nsta_starred_chats';

export const getStarredChatIds = (userId?: string): string[] => {
  try {
    const key = userId ? `${STARRED_CHATS_STORAGE_KEY}_${userId}` : STARRED_CHATS_STORAGE_KEY;
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
};

export const isChatStarred = (contactOrContextId: string, userId?: string): boolean => {
  if (!contactOrContextId) return false;
  const list = getStarredChatIds(userId);
  return list.includes(contactOrContextId);
};

export const setChatStarred = (contactOrContextId: string, starred: boolean, userId?: string): void => {
  if (!contactOrContextId) return;
  try {
    const key = userId ? `${STARRED_CHATS_STORAGE_KEY}_${userId}` : STARRED_CHATS_STORAGE_KEY;
    const list = getStarredChatIds(userId);
    const setIds = new Set(list);
    if (starred) {
      setIds.add(contactOrContextId);
    } else {
      setIds.delete(contactOrContextId);
    }
    localStorage.setItem(key, JSON.stringify(Array.from(setIds)));
  } catch {}
};

export const toggleChatStarred = (contactOrContextId: string, userId?: string): boolean => {
  if (!contactOrContextId) return false;
  const current = isChatStarred(contactOrContextId, userId);
  const next = !current;
  setChatStarred(contactOrContextId, next, userId);
  return next;
};

// ── 4. Specific Chat Override Password (Per-context optional fallback) ─────────
export const getSpecialChatPin = (contextId: string, userId?: string): string => {
  if (!contextId) return getSpecialChatCategoryPin(userId);
  try {
    const userPrefix = userId ? `${userId}_` : '';
    const specific = localStorage.getItem(`nsta_chat_special_pin_${userPrefix}${contextId}`);
    if (specific) return specific;
    return getSpecialChatCategoryPin(userId);
  } catch {
    return getSpecialChatCategoryPin(userId);
  }
};

export const setSpecialChatPin = (contextId: string, pin: string, userId?: string): void => {
  if (!contextId) {
    setSpecialChatCategoryPin(pin, userId);
    return;
  }
  try {
    const userPrefix = userId ? `${userId}_` : '';
    localStorage.setItem(`nsta_chat_special_pin_${userPrefix}${contextId}`, (pin || '').trim());
  } catch {}
};

export const removeSpecialChatPin = (contextId: string, userId?: string): void => {
  if (!contextId) return;
  try {
    const userPrefix = userId ? `${userId}_` : '';
    localStorage.removeItem(`nsta_chat_special_pin_${userPrefix}${contextId}`);
  } catch {}
};

export const hasSpecialChatPin = (contextId: string, userId?: string): boolean => {
  return !!getSpecialChatPin(contextId, userId);
};

// ── 5. Strict 2-Category PIN Verification ───────────────────────────────────
/**
 * Strict verification based on Category:
 * - If isStarred = true: ONLY Special Password unlocks it (Default password CANNOT unlock!)
 * - If isStarred = false: ONLY Default Password unlocks it (Special password CANNOT unlock!)
 */
export const verifyChatCategoryPin = (
  enteredPin: string,
  isStarred: boolean,
  contextId?: string,
  userId?: string
): boolean => {
  const entered = (enteredPin || '').trim();
  if (!entered) return false;

  if (isStarred) {
    // 1. Check custom chat PIN if set
    if (contextId) {
      const specific = getSpecialChatPin(contextId, userId);
      if (specific && entered === specific) return true;
    }
    // 2. Check Category Special Password
    const specialCatPin = getSpecialChatCategoryPin(userId);
    if (specialCatPin && entered === specialCatPin) return true;
    return false;
  } else {
    // Default unstarred chat — ONLY Default Password can unlock
    const defaultPin = getDefaultChatPin(userId);
    return !!defaultPin && entered === defaultPin;
  }
};

// Unified Verification with backward-compat fallback
export const verifyChatPinForContext = (
  enteredPin: string,
  contextId: string,
  userId?: string
): boolean => {
  const entered = (enteredPin || '').trim();
  if (!entered) return false;

  const isStarred = isChatStarred(contextId, userId);
  return verifyChatCategoryPin(entered, isStarred, contextId, userId);
};

// Aliases for seamless backwards compatibility
export const getChatPin = (userId?: string): string => getDefaultChatPin(userId);
export const setChatPin = (pin: string, userId?: string): void => setDefaultChatPin(pin, userId);
export const hasChatPin = (userId?: string): boolean => hasDefaultChatPin(userId);
export const verifyChatPin = (enteredPin: string, contextId?: string, userId?: string): boolean => {
  if (contextId) {
    return verifyChatPinForContext(enteredPin, contextId, userId);
  }
  const current = getDefaultChatPin(userId);
  return !!current && (enteredPin || '').trim() === current;
};

// ─── NSTA 24-Hour Status / Story System (Video & Image via Cloudinary) ──────────────
export interface UserStatusItem {
  id: string;
  userId: string;
  userName: string;
  userPhoto?: string;
  mediaUrl: string;
  mediaType: 'VIDEO' | 'IMAGE';
  caption?: string;
  createdAt: number;
  expiresAt: number;
  views?: Record<string, number>;
}

const LOCAL_STATUS_KEY = 'nsta_whatsapp_statuses_v1';

export const postUserStatus = async (params: {
  userId: string;
  userName: string;
  userPhoto?: string;
  mediaUrl: string;
  mediaType: 'VIDEO' | 'IMAGE';
  caption?: string;
}): Promise<UserStatusItem> => {
  const now = Date.now();
  const statusId = `status_${now}_${Math.random().toString(36).substring(2, 7)}`;
  const item: UserStatusItem = {
    id: statusId,
    userId: params.userId,
    userName: params.userName || 'Student',
    ...(params.userPhoto ? { userPhoto: params.userPhoto } : {}),
    mediaUrl: params.mediaUrl,
    mediaType: params.mediaType,
    ...(params.caption?.trim() ? { caption: params.caption.trim() } : {}),
    createdAt: now,
    expiresAt: now + 36500 * 24 * 60 * 60 * 1000, // Permanent status — No auto-delete
    views: {},
  };

  try {
    const existingRaw = localStorage.getItem(LOCAL_STATUS_KEY);
    const list: UserStatusItem[] = existingRaw ? JSON.parse(existingRaw) : [];
    list.unshift(item);
    localStorage.setItem(LOCAL_STATUS_KEY, JSON.stringify(list.slice(0, 100)));
  } catch {}

  try {
    const statusPayload = cleanPayload(item);
    await sbSetDocument(`chat/whatsapp_status/${statusId}`, statusPayload, false).catch(() => false);
    const statusRef = ref(rtdb, `chat/whatsapp_status/${statusId}`);
    await set(statusRef, statusPayload).catch(() => {});
  } catch (err) {
    console.warn('[WhatsApp Status] Cloud write error:', err);
  }

  return item;
};

export const subscribeToStatuses = (callback: (statuses: UserStatusItem[]) => void): (() => void) => {
  const loadLocal = (): UserStatusItem[] => {
    try {
      const raw = localStorage.getItem(LOCAL_STATUS_KEY);
      if (!raw) return [];
      const parsed: UserStatusItem[] = JSON.parse(raw);
      return parsed.filter((s) => s && s.mediaUrl);
    } catch {
      return [];
    }
  };

  callback(loadLocal());

  let sbRows: Record<string, any> = {};
  let rtdbRows: Record<string, any> = {};

  const emitMergedStatuses = () => {
    const map = new Map<string, UserStatusItem>();
    loadLocal().forEach((s) => map.set(s.id, s));
    Object.entries({ ...rtdbRows, ...sbRows }).forEach(([id, data]: [string, any]) => {
      if (data && data.mediaUrl) {
        map.set(id, { id, ...data });
      }
    });
    const list = Array.from(map.values()).sort((a, b) => b.createdAt - a.createdAt);
    try {
      localStorage.setItem(LOCAL_STATUS_KEY, JSON.stringify(list.slice(0, 100)));
    } catch {}
    callback(list);
  };

  const unsubSb = sbSubscribeCollectionMap<any>('chat/whatsapp_status', (rows) => {
    sbRows = rows || {};
    emitMergedStatuses();
  });

  let unsubRtdb = () => {};
  try {
    const statusRef = ref(rtdb, 'chat/whatsapp_status');
    unsubRtdb = onValue(
      statusRef,
      (snap) => {
        rtdbRows = snap.exists() ? snap.val() || {} : {};
        emitMergedStatuses();
      },
      () => {
        callback(loadLocal());
      }
    );
  } catch {}

  return () => {
    unsubSb();
    unsubRtdb();
  };
};

export const deleteUserStatus = async (statusId: string): Promise<void> => {
  try {
    const raw = localStorage.getItem(LOCAL_STATUS_KEY);
    if (raw) {
      const list: UserStatusItem[] = JSON.parse(raw);
      localStorage.setItem(LOCAL_STATUS_KEY, JSON.stringify(list.filter((s) => s.id !== statusId)));
    }
  } catch {}
  try {
    await sbDeleteDocument(`chat/whatsapp_status/${statusId}`).catch(() => false);
    await remove(ref(rtdb, `chat/whatsapp_status/${statusId}`)).catch(() => {});
  } catch {}
};

export const markStatusViewed = async (statusId: string, viewerId: string): Promise<void> => {
  if (!statusId || !viewerId) return;
  const cleanViewer = sanitizeRtdbKey(viewerId);
  const now = Date.now();
  try {
    const existing = await sbGetDocument<UserStatusItem>(`chat/whatsapp_status/${statusId}`).catch(() => null);
    if (existing) {
      await sbSetDocument(
        `chat/whatsapp_status/${statusId}`,
        { ...existing, views: { ...(existing.views || {}), [cleanViewer]: now } },
        false
      ).catch(() => false);
    }
    const viewRef = ref(rtdb, `chat/whatsapp_status/${statusId}/views/${cleanViewer}`);
    await set(viewRef, now).catch(() => {});
  } catch {}
};

