import { generateImage } from './image-generator';
import { Card, getCard } from './cards';
import { publishImage } from './threads';
import { CronJob } from 'cron';

const publishCard = async () => {
  const card: Card = getCard();
  const image: Buffer = await generateImage(card);
  await publishImage(image, card.quote);
  console.log(
    `Published strategy ${card.id}: ${card.quote} - ${new Date().toString()}`,
  );
};

new CronJob(
  '30 10 * * *',
  async function () {
    await publishCard();
  },
  null,
  true,
  'America/Argentina/Buenos_Aires',
);

// To check a deployment: posts again on every restart while it is on. The delay
// lets Railway route traffic here, or Meta could not download the card.
if (process.env.PUBLISH_ON_START === 'true') {
  setTimeout(() => publishCard().catch(console.error), 30_000);
}

// Railway stops the bot with SIGTERM on every deploy and reports a crash unless
// it exits with 0. The `exec` in the start script lets the signal get here.
process.once('SIGTERM', () => process.exit());
