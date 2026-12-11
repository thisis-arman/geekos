import { describe, expect, it } from 'vitest';
import { availableActions, nextStatus, type TransitionContext } from '../src/domain/taskTransitions';

const base: TransitionContext = {
  status: 'todo',
  hasReviewer: false,
  actorCanApprove: false,
  hasOpenRequiredSubtasks: false,
};

describe('task transitions (TASK-03, TASK-04, TASK-06)', () => {
  it('starts and un-starts', () => {
    expect(nextStatus('start', base)).toEqual({ ok: true, to: 'in_progress' });
    expect(nextStatus('unstart', { ...base, status: 'in_progress' })).toEqual({ ok: true, to: 'todo' });
    expect(nextStatus('start', { ...base, status: 'done' }).ok).toBe(false);
  });

  it('sends work with a reviewer to review unless the actor approves', () => {
    expect(nextStatus('complete', { ...base, hasReviewer: true })).toEqual({ ok: true, to: 'in_review' });
    expect(nextStatus('complete', { ...base, hasReviewer: true, actorCanApprove: true })).toEqual({
      ok: true,
      to: 'done',
    });
    expect(nextStatus('complete', base)).toEqual({ ok: true, to: 'done' });
  });

  it('blocks done while a required subtask is open, but still allows sending to review', () => {
    const open = { ...base, hasOpenRequiredSubtasks: true };
    expect(nextStatus('complete', open)).toEqual({ ok: false, reason: 'required_subtasks_open' });
    expect(nextStatus('complete', { ...open, hasReviewer: true })).toEqual({ ok: true, to: 'in_review' });
    expect(nextStatus('approve', { ...open, status: 'in_review', actorCanApprove: true })).toEqual({
      ok: false,
      reason: 'required_subtasks_open',
    });
  });

  it('lets only approvers approve or send back', () => {
    const inReview = { ...base, status: 'in_review' as const };
    expect(nextStatus('approve', inReview).ok).toBe(false);
    expect(nextStatus('approve', { ...inReview, actorCanApprove: true })).toEqual({ ok: true, to: 'done' });
    expect(nextStatus('send_back', inReview).ok).toBe(false);
    expect(nextStatus('send_back', { ...inReview, actorCanApprove: true })).toEqual({
      ok: true,
      to: 'in_progress',
    });
    expect(availableActions({ ...inReview, actorCanApprove: true })).toEqual(['approve', 'send_back']);
  });

  it('reopens done work', () => {
    expect(nextStatus('reopen', { ...base, status: 'done' })).toEqual({ ok: true, to: 'in_progress' });
    expect(availableActions({ ...base, status: 'done' })).toEqual(['reopen']);
  });
});
