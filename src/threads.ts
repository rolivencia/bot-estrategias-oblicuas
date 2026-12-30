import http from 'node:http';
import fs from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { config } from './config';

const { userId, accessToken, tokenFile, imageHost } = config.threads;

// Threads takes no uploads: Meta downloads the image from this server.
let currentImage: Buffer;
http
  .createServer((_, response) =>
    response.setHeader('Content-Type', 'image/png').end(currentImage),
  )
  .listen(process.env.PORT ?? 8080);

const request = async (
  method: 'GET' | 'POST',
  path: string,
  params: Record<string, string>,
) => {
  const query = new URLSearchParams(params).toString();
  const response = await fetch(`https://graph.threads.net/${path}?${query}`, {
    method,
  });
  if (!response.ok) {
    throw new Error(`Threads ${path}: ${await response.text()}`);
  }
  return (await response.json()) as { id: string; access_token: string };
};

// Tokens die after 60 days unless refreshed. The file maps the configured token
// to its latest refresh, so configuring a new token discards the old one.
const refreshToken = async (): Promise<string> => {
  const saved = await fs
    .readFile(tokenFile, 'utf8')
    .then((json) => JSON.parse(json) as Record<string, string>)
    .catch((): Record<string, string> => ({}));
  const token = saved[accessToken] ?? accessToken;
  try {
    const refreshed = await request('GET', 'refresh_access_token', {
      grant_type: 'th_refresh_token',
      access_token: token,
    });
    await fs.writeFile(
      tokenFile,
      JSON.stringify({ [accessToken]: refreshed.access_token }),
    );
    return refreshed.access_token;
  } catch (error) {
    // Meta refuses to refresh tokens younger than 24 hours.
    console.warn('Threads token not refreshed', error);
    return token;
  }
};

export const publishImage = async (image: Buffer, altText: string) => {
  currentImage = image;
  const access_token = await refreshToken();
  const container = await request('POST', `v1.0/${userId}/threads`, {
    media_type: 'IMAGE',
    image_url: `https://${imageHost}/${Date.now()}.png`,
    alt_text: altText,
    access_token,
  });
  // Meta recommends this wait so it can process the image.
  await delay(30_000);
  await request('POST', `v1.0/${userId}/threads_publish`, {
    creation_id: container.id,
    access_token,
  });
};
