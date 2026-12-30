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
