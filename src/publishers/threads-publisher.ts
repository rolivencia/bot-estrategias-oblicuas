import { Card } from '../cards';
import { ImageHost } from '../image-host';
import { ThreadsClient } from '../threads-client';
import { Publisher } from './publisher';

export class ThreadsPublisher implements Publisher {
  readonly name = 'threads';

  constructor(
    private readonly client: ThreadsClient,
    private readonly imageHost: ImageHost,
  ) {}

  start(): Promise<void> {
    return this.imageHost.start();
  }

  async publish(card: Card, image: Buffer): Promise<void> {
    const hosted = await this.imageHost.host(image);

    try {
      const containerId = await this.client.createImageContainer({
        imageUrl: hosted.url,
        altText: card.quote,
      });
      await this.client.waitForContainer(containerId);
      const postId = await this.client.publishContainer(containerId);

      console.log(`Published card ${card.id} on Threads as post ${postId}`);
    } finally {
      hosted.release();
    }
  }

  close(): Promise<void> {
    return this.imageHost.close();
  }
}
