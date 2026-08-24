/**
 * Minimal `chrome` stub so modules that reach for the extension APIs at import
 * time can be loaded in Node.
 *
 * Deliberately not a full mock. The tests here target pure logic -- date
 * bucketing, run-length encoding, stats arithmetic -- and anything that needs
 * real extension behaviour belongs in manual browser verification instead.
 */
const storage = new Map<string, unknown>();

(globalThis as any).chrome = {
  storage: {
    local: {
      get: async (keys: string | string[]) => {
        const list = Array.isArray(keys) ? keys : [keys];
        const result: Record<string, unknown> = {};
        for (const key of list) {
          if (storage.has(key)) result[key] = storage.get(key);
        }
        return result;
      },
      set: async (items: Record<string, unknown>) => {
        for (const [key, value] of Object.entries(items)) storage.set(key, value);
      },
      remove: async (keys: string | string[]) => {
        for (const key of Array.isArray(keys) ? keys : [keys]) storage.delete(key);
      },
    },
  },
  runtime: {
    getURL: (path: string) => `chrome-extension://test/${path}`,
    lastError: undefined,
    onMessage: { addListener: () => {} },
    sendMessage: async () => undefined,
  },
};

export {};
