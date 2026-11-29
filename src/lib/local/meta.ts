import { nanoid } from "nanoid";
import { db, type MetaRow } from "./dexie";

/**
 * Small device-level metadata (deviceId, lastSyncAt, localOnly). Keys are
 * stable strings; values are primitives so Dexie never needs to clone objects.
 */
const KEY_DEVICE_ID = "deviceId";
const KEY_LAST_SYNC_AT = "lastSyncAt";
const KEY_LOCAL_ONLY = "localOnly";

async function read(key: string): Promise<MetaRow | undefined> {
  return db.meta.get(key);
}

export async function getDeviceId(): Promise<string> {
  const row = await read(KEY_DEVICE_ID);
  if (row?.value && typeof row.value === "string") {
    return row.value;
  }
  const id = nanoid();
  await db.meta.put({ key: KEY_DEVICE_ID, value: id });
  return id;
}

export async function getLastSyncAt(): Promise<number | null> {
  const row = await read(KEY_LAST_SYNC_AT);
  return typeof row?.value === "number" ? row.value : null;
}

export async function setLastSyncAt(timestamp: number): Promise<void> {
  await db.meta.put({ key: KEY_LAST_SYNC_AT, value: timestamp });
}

export async function getLocalOnly(): Promise<boolean> {
  const row = await read(KEY_LOCAL_ONLY);
  return row?.value === true;
}

export async function setLocalOnly(localOnly: boolean): Promise<void> {
  await db.meta.put({ key: KEY_LOCAL_ONLY, value: localOnly });
}
