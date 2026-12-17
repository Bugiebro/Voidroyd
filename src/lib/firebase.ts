import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type { CharacterId } from '../game/types.ts';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();

export const OperationType = {
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write',
} as const;

export type OperationTypeValue = (typeof OperationType)[keyof typeof OperationType];

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationTypeValue;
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
  operationType: OperationTypeValue,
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
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export interface LeaderboardRecord {
  uid: string;
  displayName: string;
  favoriteClass: CharacterId;
  matchesWon: number;
  matchesPlayed: number;
  roundsWon: number;
  kills: number;
  deaths: number;
}

export function subscribeAuth(cb: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, cb);
}

export async function signInWithGoogle(): Promise<User> {
  const res = await signInWithPopup(auth, googleProvider);
  return res.user;
}

export async function signOutPlayer(): Promise<void> {
  await signOut(auth);
}

export async function fetchGlobalLeaderboard(): Promise<LeaderboardRecord[]> {
  const path = 'leaderboard';
  try {
    const q = query(
      collection(db, path),
      orderBy('matchesWon', 'desc'),
      limit(25)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        uid: String(data.uid ?? d.id),
        displayName: String(data.displayName ?? 'Fighter'),
        favoriteClass: (data.favoriteClass as CharacterId) ?? 'cleric',
        matchesWon: Number(data.matchesWon ?? 0),
        matchesPlayed: Number(data.matchesPlayed ?? 0),
        roundsWon: Number(data.roundsWon ?? 0),
        kills: Number(data.kills ?? 0),
        deaths: Number(data.deaths ?? 0),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function recordMatchStatsToCloud(stats: {
  displayName: string;
  favoriteClass: CharacterId;
  wonMatch: boolean;
  roundsWon: number;
  kills: number;
  deaths: number;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;

  const docPath = `leaderboard/${user.uid}`;
  const ref = doc(db, 'leaderboard', user.uid);
  const safeName = (stats.displayName || user.displayName || 'Fighter')
    .trim()
    .slice(0, 32) || 'Fighter';

  try {
    const existingSnap = await getDoc(ref);
    if (!existingSnap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        displayName: safeName,
        favoriteClass: stats.favoriteClass,
        matchesWon: stats.wonMatch ? 1 : 0,
        matchesPlayed: 1,
        roundsWon: Math.max(0, Math.floor(stats.roundsWon)),
        kills: Math.max(0, Math.floor(stats.kills)),
        deaths: Math.max(0, Math.floor(stats.deaths)),
        updatedAt: serverTimestamp(),
      });
    } else {
      const cur = existingSnap.data();
      await updateDoc(ref, {
        displayName: safeName,
        favoriteClass: stats.favoriteClass,
        matchesWon: Number(cur.matchesWon ?? 0) + (stats.wonMatch ? 1 : 0),
        matchesPlayed: Number(cur.matchesPlayed ?? 0) + 1,
        roundsWon: Number(cur.roundsWon ?? 0) + Math.max(0, Math.floor(stats.roundsWon)),
        kills: Number(cur.kills ?? 0) + Math.max(0, Math.floor(stats.kills)),
        deaths: Number(cur.deaths ?? 0) + Math.max(0, Math.floor(stats.deaths)),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

const LOCAL_STATS_KEY = 'skyforge_local_stats_v1';

export function saveLocalMatchStats(stats: {
  displayName: string;
  favoriteClass: CharacterId;
  wonMatch: boolean;
  roundsWon: number;
  kills: number;
  deaths: number;
}): LeaderboardRecord {
  const existing = loadLocalMatchStats();
  const next: LeaderboardRecord = {
    uid: 'local',
    displayName: stats.displayName.trim().slice(0, 32) || 'Local Fighter',
    favoriteClass: stats.favoriteClass,
    matchesWon: (existing?.matchesWon ?? 0) + (stats.wonMatch ? 1 : 0),
    matchesPlayed: (existing?.matchesPlayed ?? 0) + 1,
    roundsWon: (existing?.roundsWon ?? 0) + Math.max(0, Math.floor(stats.roundsWon)),
    kills: (existing?.kills ?? 0) + Math.max(0, Math.floor(stats.kills)),
    deaths: (existing?.deaths ?? 0) + Math.max(0, Math.floor(stats.deaths)),
  };
  try {
    localStorage.setItem(LOCAL_STATS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  return next;
}

export function loadLocalMatchStats(): LeaderboardRecord | null {
  try {
    const raw = localStorage.getItem(LOCAL_STATS_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as LeaderboardRecord;
  } catch {
    return null;
  }
}
