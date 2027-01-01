import { collection, query, where, orderBy, limit as fLimit, getDocs, doc, setDoc, updateDoc, deleteDoc } from 'firebase/firestore';
import { db as firestoreDb } from './firebase';
import { OfflineQueueService } from './offlineQueue';

// Caching mechanism removed as per user request to rely purely on Firestore.

// ============================================================
// CLEAN UNDEFINED VALUES FOR FIRESTORE
// ============================================================
const cleanUndefined = (obj: any): any => {
  if (obj === undefined) return null;
  if (obj === null) return null;
  if (typeof obj !== 'object') return obj;
  if (obj instanceof Date) return obj.toISOString();
  if (Array.isArray(obj)) return obj.map(cleanUndefined);
  const out: any = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value !== undefined) {
      out[key] = cleanUndefined(value);
    }
  }
  return out;
};

// ============================================================
// FIRESTORE QUERY BUILDER
// ============================================================

class FirestoreQueryBuilder {
  private tableName: string;
  private filters: { field: string; op: any; value: any }[] = [];
  private orderClauses: { field: string; dir: 'asc' | 'desc' }[] = [];
  private limitCount?: number;
  private actionType: 'select' | 'insert' | 'update' | 'delete' = 'select';
  private actionData: any = null;

  constructor(tableName: string) {
    this.tableName = tableName;
  }

  select(columns: string = '*') {
    return this;
  }

  eq(column: string, value: any) {
    const snakeColumn = column.replace(/[A-Z]/g, l => `_${l.toLowerCase()}`);
    this.filters.push({ field: snakeColumn, op: '==', value });
    return this;
  }

  order(column: string, options?: { ascending?: boolean }) {
    const snakeColumn = column.replace(/[A-Z]/g, l => `_${l.toLowerCase()}`);
    this.orderClauses.push({ field: snakeColumn, dir: options?.ascending === false ? 'desc' : 'asc' });
    return this;
  }

  limit(num: number) {
    this.limitCount = num;
    return this;
  }

  async single() {
    this.limitCount = 1;
    const res = await this.execute();
    if (res.error) return { data: null, error: res.error };
    return { data: res.data ? res.data[0] || null : null, error: null };
  }

  then(onfulfilled?: (value: any) => any) {
    return this.execute().then(onfulfilled);
  }

  update(values: any) {
    this.actionType = 'update';
    this.actionData = values;
    return this;
  }

  delete() {
    this.actionType = 'delete';
    return this;
  }

  insert(values: any) {
    this.actionType = 'insert';
    this.actionData = values;
    return this;
  }

  async execute() {
    try {
      if (this.actionType === 'select') {
        const colRef = collection(firestoreDb, this.tableName);
        let q: any = colRef;
        
        for (const f of this.filters) {
          q = query(q, where(f.field, f.op, f.value));
        }
        for (const o of this.orderClauses) {
          q = query(q, orderBy(o.field, o.dir));
        }
        if (this.limitCount) {
          q = query(q, fLimit(this.limitCount));
        }
        
        try {
          const snapshot = await getDocs(q);
          const data = snapshot.docs.map(doc => ({ id: doc.id, ...(doc.data() as object) }));
          return { data, error: null };
        } catch (err: any) {
          console.warn(`[FirestoreDB] Network fetch failed for ${this.tableName}.`);
          return { data: null, error: err };
        }
      } 
      else if (this.actionType === 'insert') {
        const colRef = collection(firestoreDb, this.tableName);
        const cleanedData = cleanUndefined(this.actionData);
        if (Array.isArray(cleanedData)) {
           const results = [];
           for (const item of cleanedData) {
              const docId = item.id ? String(item.id) : String(Date.now() + Math.floor(Math.random() * 1000));
              const docRef = doc(firestoreDb, this.tableName, docId);
              
              const online = await OfflineQueueService.isOnline();
              if (!online) {
                await OfflineQueueService.enqueue('insert', this.tableName, docId, { ...item, id: docId });
              }
              
              await setDoc(docRef, { ...item, id: docId });
              results.push({ id: docId, ...item });
           }
           return { data: results, error: null };
        } else {
           const docId = cleanedData.id ? String(cleanedData.id) : String(Date.now() + Math.floor(Math.random() * 1000));
           const docRef = doc(firestoreDb, this.tableName, docId);
           
           const online = await OfflineQueueService.isOnline();
           if (!online) {
             await OfflineQueueService.enqueue('insert', this.tableName, docId, { ...cleanedData, id: docId });
           }
           
           await setDoc(docRef, { ...cleanedData, id: docId });
           return { data: { id: docId, ...cleanedData }, error: null };
        }
      } 
      else if (this.actionType === 'update') {
        const cleanedData = cleanUndefined(this.actionData);
        const idFilter = this.filters.find(f => f.field === 'id');
        if (idFilter) {
            const docRef = doc(firestoreDb, this.tableName, String(idFilter.value));
            
            const online = await OfflineQueueService.isOnline();
            if (!online) {
              await OfflineQueueService.enqueue('update', this.tableName, String(idFilter.value), cleanedData);
            }
            
            await updateDoc(docRef, cleanedData);
            return { data: null, error: null };
        } else {
            const colRef = collection(firestoreDb, this.tableName);
            let q: any = colRef;
            for (const f of this.filters) { q = query(q, where(f.field, f.op, f.value)); }
            const snapshot = await getDocs(q);
            for (const d of snapshot.docs) {
               const online = await OfflineQueueService.isOnline();
               if (!online) {
                 await OfflineQueueService.enqueue('update', this.tableName, d.id, cleanedData);
               }
               await updateDoc(d.ref, cleanedData);
            }
            return { data: null, error: null };
        }
      }
      else if (this.actionType === 'delete') {
        const idFilter = this.filters.find(f => f.field === 'id');
        if (idFilter) {
           const docRef = doc(firestoreDb, this.tableName, String(idFilter.value));
           
           const online = await OfflineQueueService.isOnline();
           if (!online) {
             await OfflineQueueService.enqueue('delete', this.tableName, String(idFilter.value), null);
           }
           
           await deleteDoc(docRef);
           return { data: null, error: null };
        } else {
           const colRef = collection(firestoreDb, this.tableName);
           let q: any = colRef;
           for (const f of this.filters) { q = query(q, where(f.field, f.op, f.value)); }
           const snapshot = await getDocs(q);
           for (const d of snapshot.docs) {
              const online = await OfflineQueueService.isOnline();
              if (!online) {
                await OfflineQueueService.enqueue('delete', this.tableName, d.id, null);
              }
              await deleteDoc(d.ref);
           }
           return { data: null, error: null };
        }
      }
    } catch (err: any) {
      console.error(`[FirestoreDB] Error executing ${this.actionType} on ${this.tableName}:`, err);
      return { data: null, error: err };
    }
    return { data: null, error: new Error('Unknown action type') };
  }
}

// ============================================================
// DATABASE CLIENT
// ============================================================

export const dbAdmin = {
  from: (tableName: string) => new FirestoreQueryBuilder(tableName),
};
