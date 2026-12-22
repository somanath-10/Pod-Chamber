import { randomBytes } from "node:crypto";

// The random part is the only thing protecting a recording, so treat a key like a password:
// never list keys, and never write them to logs.
const RECORDING_KEY_PATTERN = /^recording-\d+-[a-f0-9]{32}\.webm$/;

export function createRecordingKey() {
    return `recording-${Date.now()}-${randomBytes(16).toString("hex")}.webm`;
}

export function isRecordingKey(value: unknown): value is string {
    return typeof value === "string" && RECORDING_KEY_PATTERN.test(value);
}
