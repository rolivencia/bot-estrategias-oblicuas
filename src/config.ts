// Environment
import * as dotenv from 'dotenv';
dotenv.config({ path: `.env` });

export interface ThreadsConfig {
  userId: string;
  accessToken: string;
  apiBaseUrl: string;
  tokenFile: string;
}

export interface ImageHostConfig {
  /**
   * Public origin the generated PNG is reachable at, e.g. https://bot.example.com.
   * Meta downloads `image_url` from its own servers, so this must resolve from
   * outside the machine running the bot.
   */
  publicBaseUrl: string;
  bindAddress: string;
  port: number;
}

export interface AppConfig {
  enabledPlatforms: string[];
  /**
   * Publishes one extra card per process start, on top of the daily schedule.
   * Every restart or redeploy posts again while it is on, so it is meant to be
   * enabled only to verify a deployment.
   */
  publishOnStart: boolean;
  threads: ThreadsConfig;
  imageHost: ImageHostConfig;
}

const parsePlatforms = (value: string | undefined): string[] =>
  (value ?? 'threads')
    .split(',')
    .map((platform) => platform.trim().toLowerCase())
    .filter(Boolean);

const parsePort = (value: string | undefined, fallback: number): number => {
  const port = value ? Number.parseInt(value, 10) : Number.NaN;
  return Number.isInteger(port) ? port : fallback;
};

const stripTrailingSlash = (value: string): string => value.replace(/\/+$/, '');

/**
 * Railway exposes the service under RAILWAY_PUBLIC_DOMAIN once a domain is
 * generated, so the public origin needs no manual configuration there.
 */
const resolvePublicBaseUrl = (): string => {
  const explicitUrl = process.env.IMAGE_HOST_PUBLIC_URL;
  if (explicitUrl) {
    return stripTrailingSlash(explicitUrl);
  }

  const railwayDomain = process.env.RAILWAY_PUBLIC_DOMAIN;
  return railwayDomain ? `https://${railwayDomain}` : '';
};

export const config: AppConfig = {
  enabledPlatforms: parsePlatforms(process.env.ENABLED_PLATFORMS),
  publishOnStart: process.env.PUBLISH_ON_START?.trim().toLowerCase() === 'true',
  threads: {
    userId: process.env.THREADS_USER_ID ?? '',
    accessToken: process.env.THREADS_ACCESS_TOKEN ?? '',
    apiBaseUrl: stripTrailingSlash(
      process.env.THREADS_API_BASE_URL ?? 'https://graph.threads.net',
    ),
    tokenFile: process.env.THREADS_TOKEN_FILE ?? '.threads-token.json',
  },
  imageHost: {
    publicBaseUrl: resolvePublicBaseUrl(),
    bindAddress: process.env.IMAGE_HOST_BIND_ADDRESS ?? '0.0.0.0',
    // PORT is what Railway routes public traffic to.
    port: parsePort(process.env.IMAGE_HOST_PORT ?? process.env.PORT, 8080),
  },
};

/** Returns the names of the entries whose value is empty, for fail-fast startup checks. */
export const findMissingSettings = (
  settings: Record<string, string>,
): string[] =>
  Object.entries(settings)
    .filter(([, value]) => !value)
    .map(([name]) => name);
