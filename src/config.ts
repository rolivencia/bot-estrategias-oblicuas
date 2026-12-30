// Environment
import * as dotenv from 'dotenv';
dotenv.config({ path: `.env` });

const intervalEnv = process.env.post_interval_in_hours;
export const config: AppConfig = {
  threads: {
    userId: process.env.THREADS_USER_ID ?? '',
    accessToken: process.env.THREADS_ACCESS_TOKEN ?? '',
    tokenFile: process.env.THREADS_TOKEN_FILE ?? '.threads-token.json',
    imageHost: process.env.RAILWAY_PUBLIC_DOMAIN ?? '',
  },
  intervalEnv: process.env.post_interval_in_hours,
  postIntervalInHours: intervalEnv ? parseInt(intervalEnv) : 24,
};

export interface AppConfig {
  threads: {
    userId: string;
    accessToken: string;
    tokenFile: string;
    imageHost: string;
  };
  intervalEnv: string | undefined;
  postIntervalInHours: number;
}
