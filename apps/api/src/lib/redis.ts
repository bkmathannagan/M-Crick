import { EventEmitter } from "node:events";
import Redis from "ioredis";
import type { MatchState } from "@m-crick/cricket-engine";

export interface MatchBroadcaster {
  publish(matchId: string, state: MatchState): Promise<void>;
  subscribe(matchId: string, onUpdate: (state: MatchState) => void): () => void;
  close(): Promise<void>;
}

const channelName = (matchId: string) => `mcrick:match:${matchId}`;

/**
 * Redis Pub/Sub broadcaster for horizontal scaling across API instances,
 * with automatic fallback to local EventEmitter when Redis is unavailable.
 */
export function createMatchBroadcaster(redisUrl?: string): MatchBroadcaster {
  const localBus = new EventEmitter();
  localBus.setMaxListeners(500);

  if (!redisUrl) {
    return {
      async publish(matchId, state) {
        localBus.emit(channelName(matchId), state);
      },
      subscribe(matchId, onUpdate) {
        const ch = channelName(matchId);
        localBus.on(ch, onUpdate);
        return () => {
          localBus.off(ch, onUpdate);
        };
      },
      async close() {
        localBus.removeAllListeners();
      },
    };
  }

  const pub = new Redis(redisUrl, { lazyConnect: true, maxRetriesPerRequest: 2 });
  const sub = new Redis(redisUrl, { lazyConnect: true, maxRetriesPerRequest: 2 });
  let redisReady = false;

  const init = async () => {
    try {
      await Promise.all([pub.connect(), sub.connect()]);
      redisReady = true;
    } catch {
      redisReady = false;
    }
  };
  void init();

  sub.on("message", (channel, message) => {
    try {
      const parsed = JSON.parse(message) as MatchState;
      localBus.emit(channel, parsed);
    } catch {
      // Ignore malformed payloads
    }
  });

  const subscribedChannels = new Map<string, number>();

  return {
    async publish(matchId, state) {
      const ch = channelName(matchId);
      if (redisReady) {
        try {
          await pub.publish(ch, JSON.stringify(state));
          return;
        } catch {
          // Fall through to local bus
        }
      }
      localBus.emit(ch, state);
    },
    subscribe(matchId, onUpdate) {
      const ch = channelName(matchId);
      localBus.on(ch, onUpdate);

      const prevCount = subscribedChannels.get(ch) ?? 0;
      subscribedChannels.set(ch, prevCount + 1);
      if (prevCount === 0 && redisReady) {
        void sub.subscribe(ch).catch(() => {});
      }

      return () => {
        localBus.off(ch, onUpdate);
        const nextCount = (subscribedChannels.get(ch) ?? 1) - 1;
        if (nextCount <= 0) {
          subscribedChannels.delete(ch);
          if (redisReady) {
            void sub.unsubscribe(ch).catch(() => {});
          }
        } else {
          subscribedChannels.set(ch, nextCount);
        }
      };
    },
    async close() {
      localBus.removeAllListeners();
      await Promise.allSettled([pub.quit(), sub.quit()]);
    },
  };
}
