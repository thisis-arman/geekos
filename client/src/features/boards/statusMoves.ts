/**
 * Which task action moves a card from one Kanban column to another. The server still decides
 * the final status (for example, "Mark done" may land in review when a reviewer is set).
 */
import { type TaskAction, type TaskStatus } from '@geekos/shared';

const MOVES: Partial<Record<`${TaskStatus}>${TaskStatus}`, TaskAction>> = {
  'todo>in_progress': 'start',
  'in_progress>todo': 'unstart',
  'todo>in_review': 'complete',
  'in_progress>in_review': 'complete',
  'todo>done': 'complete',
  'in_progress>done': 'complete',
  'in_review>done': 'approve',
  'in_review>in_progress': 'send_back',
  'in_review>todo': 'send_back',
  'done>in_progress': 'reopen',
  'done>todo': 'reopen',
};

export function actionForMove(from: TaskStatus, to: TaskStatus): TaskAction | null {
  return MOVES[`${from}>${to}`] ?? null;
}
