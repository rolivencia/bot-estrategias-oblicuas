import { ThreadsConfig } from './config';
import { ThreadsTokenStore } from './threads-token';

export interface ThreadsImagePost {
  imageUrl: string;
  text?: string;
  altText?: string;
}

type ContainerStatus =
  | 'EXPIRED'
  | 'ERROR'
  | 'FINISHED'
  | 'IN_PROGRESS'
  | 'PUBLISHED';

const API_VERSION = 'v1.0';
const CONTAINER_POLL_INTERVAL_IN_MS = 5_000;
const CONTAINER_READY_TIMEOUT_IN_MS = 5 * 60 * 1_000;
const CONTAINER_FALLBACK_WAIT_IN_MS = 30_000;

const delay = (milliseconds: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));

/**
 * Publishing on Threads takes two calls: a container that points Meta at the
 * image URL, and, once Meta has downloaded and processed it, the publish call
 * that turns that container into a post.
 */
export class ThreadsClient {
  constructor(
    private readonly config: ThreadsConfig,
    private readonly tokens: ThreadsTokenStore,
  ) {}

  async createImageContainer({
    imageUrl,
    text,
    altText,
  }: ThreadsImagePost): Promise<string> {
    const { id } = await this.post<{ id: string }>(
      `/${this.config.userId}/threads`,
      {
        media_type: 'IMAGE',
        image_url: imageUrl,
        ...(text ? { text } : {}),
        ...(altText ? { alt_text: altText } : {}),
      },
    );

    return id;
  }

  /** Blocks until the container can be published, or throws if it never can. */
  async waitForContainer(containerId: string): Promise<void> {
    const deadline = Date.now() + CONTAINER_READY_TIMEOUT_IN_MS;

    for (;;) {
      const { status, error_message } = await this.get<{
        status?: ContainerStatus;
        error_message?: string;
      }>(`/${containerId}`, { fields: 'status,error_message' });

      if (!status) {
        // API versions that do not report a status leave nothing to poll, so
        // fall back to the fixed wait Meta documents.
        await delay(CONTAINER_FALLBACK_WAIT_IN_MS);
        return;
      }

      if (status === 'FINISHED' || status === 'PUBLISHED') {
        return;
      }

      if (status === 'ERROR' || status === 'EXPIRED') {
        throw new Error(
          `Threads container ${containerId} ended as ${status}: ${error_message ?? 'no error message'}`,
        );
      }

      if (Date.now() >= deadline) {
        throw new Error(
          `Threads container ${containerId} was still ${status} after ${CONTAINER_READY_TIMEOUT_IN_MS / 1_000}s`,
        );
      }

      await delay(CONTAINER_POLL_INTERVAL_IN_MS);
    }
  }

  async publishContainer(creationId: string): Promise<string> {
    const { id } = await this.post<{ id: string }>(
      `/${this.config.userId}/threads_publish`,
      { creation_id: creationId },
    );

    return id;
  }

  private async post<T>(
    path: string,
    params: Record<string, string>,
  ): Promise<T> {
    const body = new URLSearchParams({
      ...params,
      access_token: await this.tokens.getAccessToken(),
    });

    return this.parse<T>(
      await fetch(this.url(path), { method: 'POST', body }),
      'POST',
      path,
    );
  }

  private async get<T>(
    path: string,
    params: Record<string, string>,
  ): Promise<T> {
    const url = this.url(path);
    for (const [name, value] of Object.entries(params)) {
      url.searchParams.set(name, value);
    }
    url.searchParams.set('access_token', await this.tokens.getAccessToken());

    return this.parse<T>(await fetch(url), 'GET', path);
  }

  private url(path: string): URL {
    return new URL(`/${API_VERSION}${path}`, this.config.apiBaseUrl);
  }

  private async parse<T>(
    response: Response,
    method: string,
    path: string,
  ): Promise<T> {
    const payload = await response.text();

    if (!response.ok) {
      // Only the path is reported: the query string carries the access token.
      throw new Error(
        `Threads API ${method} ${path} failed with ${response.status}: ${payload}`,
      );
    }

    return JSON.parse(payload) as T;
  }
}
