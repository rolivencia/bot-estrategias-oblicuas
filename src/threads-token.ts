import fs from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { ThreadsConfig } from './config';

interface StoredToken {
  accessToken: string;
  /** Epoch milliseconds, or 0 when the expiry is unknown. */
  expiresAt: number;
  /** Identifies the THREADS_ACCESS_TOKEN this token was derived from. */
  seedHash: string;
}

/**
 * Long-lived Threads tokens last 60 days and die for good if they are not
 * refreshed in time, so the refresh starts well before the deadline: the bot
 * only wakes up once a day, and a refresh can only be done after the token is
 * 24 hours old.
 */
const REFRESH_WINDOW_IN_MS = 10 * 24 * 60 * 60 * 1000;

const hashSeed = (token: string): string =>
  createHash('sha256').update(token).digest('hex');

const isFileNotFound = (error: unknown): boolean =>
  (error as NodeJS.ErrnoException)?.code === 'ENOENT';

/**
 * Keeps the Threads access token alive across runs. THREADS_ACCESS_TOKEN seeds
 * the store, and every refreshed token is written back to disk: the environment
 * variable is never updated by itself, so the bot would stop publishing 60 days
 * after that token was issued if refreshes were not persisted.
 */
export class ThreadsTokenStore {
  private token: StoredToken | null = null;

  constructor(private readonly config: ThreadsConfig) {}

  async getAccessToken(): Promise<string> {
    const token = this.token ?? (await this.load());
    this.token = token;

    if (token.expiresAt - Date.now() > REFRESH_WINDOW_IN_MS) {
      return token.accessToken;
    }

    try {
      const refreshed = await this.refresh(token.accessToken);
      this.token = refreshed;
      await this.persist(refreshed);
      return refreshed.accessToken;
    } catch (error) {
      // A token younger than 24 hours cannot be refreshed yet; the next run retries.
      console.warn(
        'Could not refresh the Threads access token, using the current one.',
        error,
      );
      return token.accessToken;
    }
  }

  private async load(): Promise<StoredToken> {
    const seedHash = hashSeed(this.config.accessToken);

    try {
      const contents = await fs.readFile(this.config.tokenFile, 'utf8');
      const stored = JSON.parse(contents) as Partial<StoredToken>;

      if (
        stored.seedHash === seedHash &&
        stored.accessToken &&
        typeof stored.expiresAt === 'number'
      ) {
        return {
          accessToken: stored.accessToken,
          expiresAt: stored.expiresAt,
          seedHash,
        };
      }

      console.warn(
        `Ignoring ${this.config.tokenFile}: it was stored for a different THREADS_ACCESS_TOKEN.`,
      );
    } catch (error) {
      if (!isFileNotFound(error)) {
        console.warn(`Could not read ${this.config.tokenFile}.`, error);
      }
    }

    // Seeded from the environment: the expiry is unknown, so refresh right away.
    return { accessToken: this.config.accessToken, expiresAt: 0, seedHash };
  }

  private async persist(token: StoredToken): Promise<void> {
    try {
      await fs.writeFile(
        this.config.tokenFile,
        `${JSON.stringify(token, null, 2)}\n`,
        { mode: 0o600 },
      );
    } catch (error) {
      console.warn(
        `Could not persist the refreshed Threads token to ${this.config.tokenFile}. ` +
          'It will be lost on restart: point THREADS_TOKEN_FILE at persistent storage.',
        error,
      );
    }
  }

  private async refresh(accessToken: string): Promise<StoredToken> {
    const url = new URL('/refresh_access_token', this.config.apiBaseUrl);
    url.searchParams.set('grant_type', 'th_refresh_token');
    url.searchParams.set('access_token', accessToken);

    const response = await fetch(url);
    const payload = (await response.text()).replaceAll(
      accessToken,
      '<redacted>',
    );

    if (!response.ok) {
      throw new Error(
        `Threads token refresh failed with ${response.status}: ${payload}`,
      );
    }

    const refreshed = JSON.parse(payload) as {
      access_token: string;
      expires_in: number;
    };

    console.log(
      `Refreshed the Threads access token, valid for ${Math.round(refreshed.expires_in / 86400)} more days.`,
    );

    return {
      accessToken: refreshed.access_token,
      expiresAt: Date.now() + refreshed.expires_in * 1000,
      seedHash: hashSeed(this.config.accessToken),
    };
  }
}
