/** Tasks module (TASK-01–15). Other modules use the service hooks, never the model directly for writes. */
export { commentsRouter, reviewRouter, tasksRouter } from './tasks.routes';
export { addReviewSource, staleReviewCount } from './review.service';
export { Task, type TaskDoc, LIVE } from './task.model';
export {
  createTask,
  getVisibleTask,
  onTaskClosed,
  setLoggedMinutesSource,
  visibilityFilter,
  applyAction,
} from './tasks.service';
export { toTaskSummary } from './tasks.serializer';
