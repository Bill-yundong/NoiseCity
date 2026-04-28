import type { HistoryRecord, SoundMonitoringPoint } from '@/types'

const DB_NAME = 'NoiseCityDB'
const DB_VERSION = 1
const STORE_NAME = 'historyRecords'
const CHUNK_SIZE = 100

interface DBRecord {
  id: string
  timestamp: number
  chunkIndex: number
  totalChunks: number
  monitoringPoints: SoundMonitoringPoint[]
  contourData?: unknown
}

class IndexedDBService {
  private db: IDBDatabase | null = null
  private isInitialized = false
  private initPromise: Promise<void> | null = null

  async init(): Promise<void> {
    if (this.isInitialized && this.db) return
    
    if (this.initPromise) {
      return this.initPromise
    }

    this.initPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION)

      request.onerror = () => {
        reject(new Error('无法打开 IndexedDB 数据库'))
      }

      request.onsuccess = () => {
        this.db = request.result
        this.isInitialized = true
        resolve()
      }

      request.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result
        
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' })
          store.createIndex('timestamp', 'timestamp')
          store.createIndex('chunkIndex', 'chunkIndex')
        }
      }
    })

    return this.initPromise
  }

  async saveRecord(record: HistoryRecord): Promise<void> {
    await this.init()
    
    const totalChunks = Math.ceil(record.monitoringPoints.length / CHUNK_SIZE)
    
    const transaction = this.db!.transaction(STORE_NAME, 'readwrite')
    const store = transaction.objectStore(STORE_NAME)

    for (let i = 0; i < totalChunks; i++) {
      const start = i * CHUNK_SIZE
      const end = start + CHUNK_SIZE
      
      const chunkRecord: DBRecord = {
        id: `${record.id}_chunk_${i}`,
        timestamp: record.timestamp,
        chunkIndex: i,
        totalChunks,
        monitoringPoints: record.monitoringPoints.slice(start, end),
        contourData: i === 0 ? record.contourData : undefined
      }
      
      store.put(chunkRecord)
    }

    return new Promise((resolve, reject) => {
      transaction.oncomplete = () => resolve()
      transaction.onerror = () => reject(transaction.error)
    })
  }

  async getRecord(id: string): Promise<HistoryRecord | null> {
    await this.init()
    
    const transaction = this.db!.transaction(STORE_NAME, 'readonly')
    const store = transaction.objectStore(STORE_NAME)

    const firstChunk = await this.getChunk(store, `${id}_chunk_0`)
    if (!firstChunk) return null

    const allMonitoringPoints: SoundMonitoringPoint[] = [...firstChunk.monitoringPoints]
    
    for (let i = 1; i < firstChunk.totalChunks; i++) {
      const chunk = await this.getChunk(store, `${id}_chunk_${i}`)
      if (chunk) {
        allMonitoringPoints.push(...chunk.monitoringPoints)
      }
    }

    return {
      id,
      timestamp: firstChunk.timestamp,
      monitoringPoints: allMonitoringPoints,
      contourData: firstChunk.contourData as HistoryRecord['contourData']
    }
  }

  private getChunk(store: IDBObjectStore, id: string): Promise<DBRecord | null> {
    return new Promise((resolve, reject) => {
      const request = store.get(id)
      request.onsuccess = () => resolve(request.result || null)
      request.onerror = () => reject(request.error)
    })
  }

  async getRecordsByTimeRange(
    startTime: number,
    endTime: number
  ): Promise<HistoryRecord[]> {
    await this.init()
    
    const transaction = this.db!.transaction(STORE_NAME, 'readonly')
    const store = transaction.objectStore(STORE_NAME)
    const index = store.index('timestamp')

    const range = IDBKeyRange.bound(startTime, endTime)
    const request = index.openCursor(range)

    const chunkRecords: DBRecord[] = []

    return new Promise((resolve, reject) => {
      request.onsuccess = () => {
        const cursor = request.result
        if (cursor) {
          if (cursor.value.chunkIndex === 0) {
            chunkRecords.push(cursor.value)
          }
          cursor.continue()
        } else {
          this.assembleRecords(chunkRecords).then(resolve).catch(reject)
        }
      }
      request.onerror = () => reject(request.error)
    })
  }

  private async assembleRecords(firstChunks: DBRecord[]): Promise<HistoryRecord[]> {
    const records: HistoryRecord[] = []
    
    for (const firstChunk of firstChunks) {
      const baseId = firstChunk.id.replace('_chunk_0', '')
      const record = await this.getRecord(baseId)
      if (record) {
        records.push(record)
      }
    }
    
    return records.sort((a, b) => a.timestamp - b.timestamp)
  }

  async deleteRecord(id: string): Promise<void> {
    await this.init()
    
    const firstChunk = await this.getChunkById(`${id}_chunk_0`)
    if (!firstChunk) return

    const transaction = this.db!.transaction(STORE_NAME, 'readwrite')
    const store = transaction.objectStore(STORE_NAME)

    for (let i = 0; i < firstChunk.totalChunks; i++) {
      store.delete(`${id}_chunk_${i}`)
    }

    return new Promise((resolve, reject) => {
      transaction.oncomplete = () => resolve()
      transaction.onerror = () => reject(transaction.error)
    })
  }

  private async getChunkById(id: string): Promise<DBRecord | null> {
    await this.init()
    
    const transaction = this.db!.transaction(STORE_NAME, 'readonly')
    const store = transaction.objectStore(STORE_NAME)

    return new Promise((resolve, reject) => {
      const request = store.get(id)
      request.onsuccess = () => resolve(request.result || null)
      request.onerror = () => reject(request.error)
    })
  }

  async getAllRecords(limit?: number): Promise<HistoryRecord[]> {
    await this.init()
    
    const transaction = this.db!.transaction(STORE_NAME, 'readonly')
    const store = transaction.objectStore(STORE_NAME)
    const index = store.index('timestamp')

    const request = index.openCursor(null, 'prev')
    const firstChunks: DBRecord[] = []
    let count = 0

    return new Promise((resolve, reject) => {
      request.onsuccess = () => {
        const cursor = request.result
        if (cursor && (!limit || count < limit)) {
          if (cursor.value.chunkIndex === 0) {
            firstChunks.push(cursor.value)
            count++
          }
          cursor.continue()
        } else {
          this.assembleRecords(firstChunks).then(resolve).catch(reject)
        }
      }
      request.onerror = () => reject(request.error)
    })
  }

  async getRecordCount(): Promise<number> {
    await this.init()
    
    const transaction = this.db!.transaction(STORE_NAME, 'readonly')
    const store = transaction.objectStore(STORE_NAME)

    return new Promise((resolve, reject) => {
      const request = store.count()
      request.onsuccess = () => {
        const totalChunks = request.result
        resolve(Math.ceil(totalChunks / (CHUNK_SIZE / 100)))
      }
      request.onerror = () => reject(request.error)
    })
  }

  async clearAll(): Promise<void> {
    await this.init()
    
    const transaction = this.db!.transaction(STORE_NAME, 'readwrite')
    const store = transaction.objectStore(STORE_NAME)
    store.clear()

    return new Promise((resolve, reject) => {
      transaction.oncomplete = () => resolve()
      transaction.onerror = () => reject(transaction.error)
    })
  }

  async saveRecordsIncrementally(records: HistoryRecord[]): Promise<void> {
    for (const record of records) {
      await this.saveRecord(record)
    }
  }

  async getRecordsIncrementally(
    startTime: number,
    endTime: number,
    onProgress?: (loaded: number, total: number) => void
  ): Promise<HistoryRecord[]> {
    await this.init()
    
    const transaction = this.db!.transaction(STORE_NAME, 'readonly')
    const store = transaction.objectStore(STORE_NAME)
    const index = store.index('timestamp')

    const range = IDBKeyRange.bound(startTime, endTime)
    const countRequest = index.count(range)

    return new Promise((resolve, reject) => {
      countRequest.onsuccess = async () => {
        const records = await this.getRecordsByTimeRange(startTime, endTime)
        
        if (onProgress) {
          onProgress(records.length, records.length)
        }
        
        resolve(records)
      }
      countRequest.onerror = () => reject(countRequest.error)
    })
  }
}

export const indexedDBService = new IndexedDBService()
