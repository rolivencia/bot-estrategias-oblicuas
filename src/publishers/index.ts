import { config, findMissingSettings } from '../config';
import { StaticImageHost } from '../static-image-host';
import { ThreadsClient } from '../threads-client';
import { ThreadsTokenStore } from '../threads-token';
import { Publisher } from './publisher';
import { ThreadsPublisher } from './threads-publisher';

const createThreadsPublisher = (): Publisher => {
  const missing = findMissingSettings({
    THREADS_USER_ID: config.threads.userId,
    THREADS_ACCESS_TOKEN: config.threads.accessToken,
    'IMAGE_HOST_PUBLIC_URL (or RAILWAY_PUBLIC_DOMAIN)':
      config.imageHost.publicBaseUrl,
  });

  if (missing.length > 0) {
    throw new Error(`missing settings: ${missing.join(', ')}`);
  }

  return new ThreadsPublisher(
    new ThreadsClient(config.threads, new ThreadsTokenStore(config.threads)),
    new StaticImageHost(config.imageHost),
  );
};

const publisherFactories: Record<string, () => Publisher> = {
  threads: createThreadsPublisher,
};

/** Builds the publishers named by ENABLED_PLATFORMS. */
export const createPublishers = (): Publisher[] =>
  config.enabledPlatforms.map((platform) => {
    const factory = publisherFactories[platform];

    if (!factory) {
      throw new Error(
        `Unknown platform "${platform}". Supported platforms: ${Object.keys(publisherFactories).join(', ')}.`,
      );
    }

    try {
      return factory();
    } catch (error) {
      throw new Error(
        `Cannot publish to "${platform}": ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  });

export { type Publisher } from './publisher';
