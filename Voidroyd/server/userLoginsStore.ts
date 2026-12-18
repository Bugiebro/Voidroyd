import path from 'path';
import fs from 'fs';

export interface StoredUser {
  username: string;
  usernameLower: string;
  salt: string;
  passwordHash: string;
  createdAt: number;
  createdAtIso?: string;
  lastLoginAt?: number;
  lastLoginAtIso?: string;
  loginCount?: number;
}

export interface AccountsIndexEntry {
  username: string;
  createdAtIso: string;
  lastLoginAtIso: string;
  loginCount: number;
}

const VALID_USERNAME_KEY = /^[a-z0-9_]{3,18}$/;

export function createUserLoginsStore(dataDir: string) {
  const userLoginsDir = path.resolve(dataDir, 'user-logins');
  const accountsIndexFile = path.resolve(userLoginsDir, 'accounts.json');

  function ensureDir(): void {
    if (!fs.existsSync(userLoginsDir)) {
      fs.mkdirSync(userLoginsDir, { recursive: true });
    }
  }

  function resolveUserFilePath(usernameLower: string): string | null {
    const normalized = usernameLower.trim().toLowerCase();
    if (!VALID_USERNAME_KEY.test(normalized)) {
      return null;
    }
    const target = path.resolve(userLoginsDir, `${normalized}.json`);
    if (!target.startsWith(userLoginsDir + path.sep)) {
      return null;
    }
    return target;
  }

  function normalizeUser(raw: StoredUser): StoredUser {
    const createdAt = typeof raw.createdAt === 'number' ? raw.createdAt : Date.now();
    const lastLoginAt = typeof raw.lastLoginAt === 'number' ? raw.lastLoginAt : createdAt;
    const loginCount = typeof raw.loginCount === 'number' && raw.loginCount >= 0 ? raw.loginCount : 1;
    return {
      username: raw.username,
      usernameLower: raw.usernameLower.toLowerCase(),
      salt: raw.salt,
      passwordHash: raw.passwordHash,
      createdAt,
      createdAtIso: raw.createdAtIso || new Date(createdAt).toISOString(),
      lastLoginAt,
      lastLoginAtIso: raw.lastLoginAtIso || new Date(lastLoginAt).toISOString(),
      loginCount,
    };
  }

  function syncAccountsIndex(users: Record<string, StoredUser>): void {
    try {
      ensureDir();
      const accounts: AccountsIndexEntry[] = Object.values(users)
        .map((u) => {
          const norm = normalizeUser(u);
          return {
            username: norm.username,
            createdAtIso: norm.createdAtIso!,
            lastLoginAtIso: norm.lastLoginAtIso!,
            loginCount: norm.loginCount!,
          };
        })
        .sort((a, b) => a.username.localeCompare(b.username));

      const payload = {
        totalAccounts: accounts.length,
        updatedAtIso: new Date().toISOString(),
        accounts,
      };
      fs.writeFileSync(accountsIndexFile, JSON.stringify(payload, null, 2), 'utf8');
    } catch (err) {
      console.error('Failed to sync data/user-logins/accounts.json:', err);
    }
  }

  function saveUserFile(user: StoredUser): void {
    const filePath = resolveUserFilePath(user.usernameLower);
    if (!filePath) return;
    try {
      ensureDir();
      const normalized = normalizeUser(user);
      fs.writeFileSync(filePath, JSON.stringify(normalized, null, 2), 'utf8');
    } catch (err) {
      console.error(`Failed to write user login file for ${user.usernameLower}:`, err);
    }
  }

  function loadAllUsers(legacyUsers?: Record<string, StoredUser>): Record<string, StoredUser> {
    const users: Record<string, StoredUser> = {};
    ensureDir();

    if (legacyUsers) {
      for (const [key, u] of Object.entries(legacyUsers)) {
        if (u && typeof u.username === 'string' && VALID_USERNAME_KEY.test(key)) {
          users[key] = normalizeUser(u);
        }
      }
    }

    try {
      const files = fs.readdirSync(userLoginsDir);
      for (const file of files) {
        if (!file.endsWith('.json') || file === 'accounts.json') continue;
        const baseKey = file.slice(0, -5).toLowerCase();
        const filePath = resolveUserFilePath(baseKey);
        if (!filePath) continue;
        try {
          const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8')) as StoredUser;
          if (
            parsed &&
            typeof parsed.username === 'string' &&
            typeof parsed.salt === 'string' &&
            typeof parsed.passwordHash === 'string'
          ) {
            const norm = normalizeUser({
              ...parsed,
              usernameLower: baseKey,
            });
            users[baseKey] = norm;
          }
        } catch {
          // ignore malformed user file
        }
      }
    } catch {
      // ignore directory read errors
    }

    // Ensure every loaded user has a dedicated file & accounts.json stays current
    for (const user of Object.values(users)) {
      const filePath = resolveUserFilePath(user.usernameLower);
      if (filePath && !fs.existsSync(filePath)) {
        saveUserFile(user);
      }
    }
    syncAccountsIndex(users);

    return users;
  }

  function saveUserAndIndex(users: Record<string, StoredUser>, user: StoredUser): void {
    const normalized = normalizeUser(user);
    users[normalized.usernameLower] = normalized;
    saveUserFile(normalized);
    syncAccountsIndex(users);
  }

  return {
    userLoginsDir,
    accountsIndexFile,
    loadAllUsers,
    saveUserAndIndex,
  };
}
