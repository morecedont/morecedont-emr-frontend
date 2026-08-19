import { db } from "./db"

export async function ensurePersistentStorage(): Promise<boolean> {
  if (!navigator.storage?.persist) return false

  let persisted = await navigator.storage.persisted()
  if (!persisted) {
    persisted = await navigator.storage.persist()
  }

  await db.meta.put({ key: "storagePersisted", value: persisted })
  return persisted
}
