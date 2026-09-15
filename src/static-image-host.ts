import http from 'node:http';
import { randomUUID } from 'node:crypto';
import { HostedImage, ImageHost } from './image-host';
import { ImageHostConfig } from './config';

/**
 * Images only need to outlive a single publish, since Meta downloads them while
 * the container is being created. The TTL caps memory use if a publish crashes
 * before releasing its image.
 */
const IMAGE_TTL_IN_MS = 15 * 60 * 1000;
const MEDIA_PATH_PREFIX = '/media/';

/**
 * Serves generated cards from the bot process itself, over the port the hosting
 * platform routes public traffic to. Images live in memory only: nothing is
 * written to disk, and a restart simply drops whatever was pending.
 */
export class StaticImageHost implements ImageHost {
  private readonly images = new Map<string, Buffer>();
  private readonly expirations = new Map<string, NodeJS.Timeout>();
  private server: http.Server | null = null;

  constructor(private readonly config: ImageHostConfig) {}

  start(): Promise<void> {
    if (this.server) {
      return Promise.resolve();
    }

    const server = http.createServer((request, response) =>
      this.handleRequest(request, response),
    );

    return new Promise((resolve, reject) => {
      const onError = (error: Error) => reject(error);
      server.once('error', onError);
      server.listen(this.config.port, this.config.bindAddress, () => {
        server.removeListener('error', onError);
        this.server = server;
        console.log(
          `Image host listening on ${this.config.bindAddress}:${this.config.port}, public origin ${this.config.publicBaseUrl}`,
        );
        resolve();
      });
    });
  }

  async host(image: Buffer): Promise<HostedImage> {
    await this.start();

    // An unguessable name keeps the endpoint from being enumerable.
    const name = `${randomUUID()}.png`;
    this.images.set(name, image);

    const expiration = setTimeout(() => this.release(name), IMAGE_TTL_IN_MS);
    expiration.unref();
    this.expirations.set(name, expiration);

    return {
      url: `${this.config.publicBaseUrl}${MEDIA_PATH_PREFIX}${name}`,
      release: () => this.release(name),
    };
  }

  async close(): Promise<void> {
    for (const name of [...this.images.keys()]) {
      this.release(name);
    }

    const server = this.server;
    if (!server) {
      return;
    }

    this.server = null;
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }

  private release(name: string): void {
    const expiration = this.expirations.get(name);
    if (expiration) {
      clearTimeout(expiration);
      this.expirations.delete(name);
    }
    this.images.delete(name);
  }

  private handleRequest(
    request: http.IncomingMessage,
    response: http.ServerResponse,
  ): void {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      response.writeHead(405, { Allow: 'GET, HEAD' }).end();
      return;
    }

    const { pathname } = new URL(request.url ?? '/', 'http://localhost');

    // Lets the public origin be verified without waiting for a scheduled post.
    if (pathname === '/health') {
      response.writeHead(200, { 'Content-Type': 'text/plain' }).end('ok');
      return;
    }

    const image = pathname.startsWith(MEDIA_PATH_PREFIX)
      ? this.images.get(pathname.slice(MEDIA_PATH_PREFIX.length))
      : undefined;

    if (!image) {
      response.writeHead(404).end();
      return;
    }

    response.writeHead(200, {
      'Content-Type': 'image/png',
      'Content-Length': image.length,
      'Cache-Control': 'no-store',
    });
    response.end(request.method === 'HEAD' ? undefined : image);
  }
}
