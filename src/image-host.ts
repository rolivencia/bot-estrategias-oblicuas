/** A PNG reachable at a public URL until it is released. */
export interface HostedImage {
  url: string;
  release: () => void;
}

/**
 * Publishes an image at a URL Meta's servers can download: the Threads API
 * takes an `image_url` and has no binary upload.
 */
export interface ImageHost {
  start(): Promise<void>;
  host(image: Buffer): Promise<HostedImage>;
  close(): Promise<void>;
}
