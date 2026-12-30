import { CronJob } from 'cron';
import { Card, getCard } from './cards';
import { config } from './config';
import { generateImage } from './image-generator';
import { createPublishers, Publisher } from './publishers';

const CRON_EXPRESSION = '30 10 * * *';
const TIME_ZONE = 'America/Argentina/Buenos_Aires';

// The hosting platform may take a few seconds to route public traffic to a new
// process. Publishing before that makes Meta's download of the card fail.
const START_PUBLISH_DELAY_IN_MS = 30_000;

const publishCard = async (publishers: Publisher[]): Promise<void> => {
  const card: Card = getCard();
  console.log(
    `Publishing strategy ${card.id}: ${card.quote} - ${new Date().toString()}`,
  );
  const image: Buffer = await generateImage(card);

  // One platform being down must not keep the others from publishing.
  await Promise.all(
    publishers.map(async (publisher) => {
      try {
        await publisher.publish(card, image);
      } catch (error) {
        console.error(
          `[${publisher.name}] could not publish card ${card.id}`,
          error,
        );
      }
    }),
  );
};

const publishers = createPublishers();
await Promise.all(
  publishers.map((publisher) => publisher.start?.() ?? Promise.resolve()),
);

const job = new CronJob(
  CRON_EXPRESSION,
  () => publishCard(publishers),
  null,
  true,
  TIME_ZONE,
);

console.log(
  `Publishing to ${publishers.map((publisher) => publisher.name).join(', ')} on schedule "${CRON_EXPRESSION}" (${TIME_ZONE}).`,
);

if (config.publishOnStart) {
  console.log(
    `PUBLISH_ON_START is on: publishing a card in ${START_PUBLISH_DELAY_IN_MS / 1_000}s. Remove it once verified, or every restart will post again.`,
  );
  setTimeout(() => publishCard(publishers), START_PUBLISH_DELAY_IN_MS);
}

const shutdown = async () => {
  job.stop();
  await Promise.all(
    publishers.map((publisher) => publisher.close?.() ?? Promise.resolve()),
  );
  process.exit(0);
};

process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
