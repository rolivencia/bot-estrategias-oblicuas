import { Card } from '../cards';

/**
 * A social platform the bot can post a card to. Adding a platform means adding
 * an implementation and registering it, without touching the bot itself.
 */
export interface Publisher {
  readonly name: string;
  /** Acquires whatever the publisher needs, so misconfiguration surfaces at startup. */
  start?(): Promise<void>;
  publish(card: Card, image: Buffer): Promise<void>;
  close?(): Promise<void>;
}
