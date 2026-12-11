import { type TrashKind } from '../schemas/data';

/** One deleted item in the recycle bin (DATA-04). */
export interface TrashItem {
  kind: TrashKind;
  id: string;
  label: string;
  deletedAt: string;
  /** When the nightly purge removes it for good. */
  purgeAt: string;
}

export interface BackupRecordView {
  id: string;
  kind: 'nightly' | 'manual' | 'pre_restore';
  location: string;
  sizeBytes: number | null;
  status: 'done' | 'failed';
  startedAt: string;
  /** Only pre-restore copies are kept inside the app and can be downloaded again. */
  downloadable: boolean;
}

export interface RestoreResult {
  collections: number;
  documents: number;
  preRestoreBackupId: string;
}

export interface ImportReport {
  applied: boolean;
  created: Record<'departments' | 'people' | 'sites' | 'tasks', number>;
  skipped: Record<'departments' | 'people' | 'sites' | 'tasks', number>;
  problems: string[];
}
