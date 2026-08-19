import Dexie, { type Table } from "dexie"
import type { MedicalHistoryDocument } from "./types"

export type SyncState = "synced" | "dirty" | "syncing" | "error"

export interface LocalClinic {
  id: string
  name: string
  updatedAt: string
}

export interface LocalPatient {
  id: string
  doctorId: string
  documentId: string | null
  firstName: string
  lastName: string
  phone: string | null
  email: string | null
  syncState: SyncState
  createdLocally: boolean
  updatedAt: string
}

export interface LocalMedicalHistory {
  id: string
  patientId: string
  clinicId: string | null
  status: "draft" | "active"
  doc: MedicalHistoryDocument
  syncState: SyncState
  createdLocally: boolean
  updatedAt: string
  syncedAt: string | null
}

export interface OutboxEntry {
  entityKey: string
  entityType: "patient" | "medical_history"
  entityId: string
  attempts: number
  nextAttemptAt: string
  lastError: string | null
  state: "pending" | "in_flight" | "failed"
  createdAt: string
}

class MorecedontDB extends Dexie {
  clinics!: Table<LocalClinic, string>
  patients!: Table<LocalPatient, string>
  medicalHistories!: Table<LocalMedicalHistory, string>
  outbox!: Table<OutboxEntry, string>
  meta!: Table<{ key: string; value: unknown }, string>

  constructor() {
    super("morecedont")
    this.version(1).stores({
      clinics: "id, name, updatedAt",
      patients: "id, doctorId, documentId, lastName, syncState, updatedAt",
      medicalHistories: "id, patientId, status, syncState, updatedAt",
      outbox: "entityKey, entityType, state, nextAttemptAt",
      meta: "key",
    })
  }
}

export const db = new MorecedontDB()
