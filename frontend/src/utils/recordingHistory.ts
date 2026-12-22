// Recording keys act like passwords, so the server never lists them.
// Each browser remembers the ones it took part in. Recordings expire after 24 hours by default.
const STORAGE_KEY = "podchamber.recordings";
const MAX_KEYS = 50;

export const getRecordingKeys = (): string[] => {
    try {
        const keys: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "[]");
        return Array.isArray(keys) ? keys.filter((key): key is string => typeof key === "string") : [];
    } catch {
        return [];
    }
};

export const rememberRecordingKey = (key: string) => {
    const keys = [key, ...getRecordingKeys().filter((existing) => existing !== key)].slice(0, MAX_KEYS);
    try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(keys));
    } catch {
        // Storage can be full or blocked. The key is still shown on screen to copy.
    }
};
