import { openDB } from 'idb';

const DB_NAME = 'LinenDeliveryDB';
const STORE_NAME = 'AppState';

export async function getDB() {
  return openDB(DB_NAME, 1, {
    upgrade(db) {
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    },
  });
}

export async function saveToDB(key: string, val: any) {
  try {
    const db = await getDB();
    await db.put(STORE_NAME, val, key);
  } catch (error) {
    console.error('Failed to save to IndexedDB', error);
  }
}

export async function getFromDB(key: string) {
  try {
    const db = await getDB();
    return await db.get(STORE_NAME, key);
  } catch (error) {
    console.error('Failed to read from IndexedDB', error);
    return null;
  }
}

export async function clearDB() {
  try {
    const db = await getDB();
    const tx = db.transaction(STORE_NAME, 'readwrite');
    await tx.objectStore(STORE_NAME).clear();
    await tx.done;
  } catch (error) {
    console.error('Failed to clear IndexedDB', error);
  }
}
