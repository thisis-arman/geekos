import { type LocalDay } from '../domain/localDay';
import { type NoteKind } from '../constants/library';
import { type Recurrence } from '../schemas/library';
import { type TaskPriority } from '../constants/tasks';

export interface SopStep {
  title: string;
  required: boolean;
  estimateMinutes: number | null;
}

export interface SopSummary {
  id: string;
  title: string;
  category: string;
  version: number;
  ownerId: string;
  departmentId: string | null;
  status: 'draft' | 'live';
  summary: string;
  stepCount: number;
  usedCount: number;
  updatedAt: string;
}

export interface SopView extends SopSummary {
  body: string;
  steps: SopStep[];
  canEdit: boolean;
  canDelete: boolean;
  /** SOP-03: earlier versions, newest first. */
  versions: { version: number; editedById: string; createdAt: string }[];
}

export interface SopVersionView {
  version: number;
  title: string;
  body: string;
  steps: SopStep[];
  editedById: string;
  createdAt: string;
}

export interface TemplateView {
  id: string;
  title: string;
  sopId: string | null;
  steps: SopStep[];
  departmentId: string;
  siteId: string | null;
  ownerId: string;
  reviewerId: string | null;
  priority: TaskPriority;
  estimateMinutes: number | null;
  recurrence: Recurrence;
  nextRunDay: LocalDay | null;
  active: boolean;
  canEdit: boolean;
}

export interface NoteView {
  id: string;
  authorId: string;
  kind: NoteKind;
  title: string;
  body: string;
  url: string | null;
  pinned: boolean;
  createdAt: string;
  updatedAt: string;
  canEdit: boolean;
}
