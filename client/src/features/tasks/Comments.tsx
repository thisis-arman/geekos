import { type CommentInput, type CommentView, type PersonSummary } from '@geekos/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { QueryView } from '@/components/ui/Feedback';
import { Textarea } from '@/components/ui/Field';
import { Avatar } from '@/components/ui/Layout';
import { api } from '@/lib/api';
import { useBoot, useLookups, useMe } from '@/lib/boot';
import { formatRelative } from '@/lib/format';
import { toastError } from '@/lib/forms';

const commentsKey = (taskId: string) => ['tasks', 'comments', taskId];

function useComments(taskId: string) {
  return useQuery({
    queryKey: commentsKey(taskId),
    queryFn: () => api.get<CommentView[]>(`/tasks/${taskId}/comments`),
  });
}

function useCommentWrite<T>(taskId: string, write: (input: T) => Promise<unknown>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: write,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: commentsKey(taskId) }),
  });
}

/** TASK-09: comments with @mentions; edited comments say so. */
export function Comments({ taskId }: { taskId: string }) {
  const comments = useComments(taskId);
  const add = useCommentWrite(taskId, (input: CommentInput) =>
    api.post<CommentView>(`/tasks/${taskId}/comments`, input),
  );
  return (
    <Card>
      <h2 className="mb-3 font-semibold">Comments</h2>
      <QueryView query={comments}>
        {(list) => (
          <ul className="mb-4 space-y-4">
            {list.map((comment) => (
              <CommentItem key={comment.id} taskId={taskId} comment={comment} />
            ))}
            {list.length === 0 && <li className="text-sm text-ink-muted">No comments yet.</li>}
          </ul>
        )}
      </QueryView>
      <MentionBox
        submitLabel="Comment"
        loading={add.isPending}
        onSubmit={(input, reset) => add.mutate(input, { onSuccess: reset, onError: toastError })}
      />
    </Card>
  );
}

function CommentItem({ taskId, comment }: { taskId: string; comment: CommentView }) {
  const me = useMe();
  const author = useLookups().people.get(comment.authorId);
  const [editing, setEditing] = useState(false);
  const edit = useCommentWrite(taskId, (input: CommentInput) =>
    api.patch<CommentView>(`/comments/${comment.id}`, input),
  );
  const remove = useCommentWrite(taskId, () => api.delete<void>(`/comments/${comment.id}`));
  return (
    <li className="flex gap-3">
      {author && <Avatar initials={author.initials} name={author.name} size="sm" />}
      <div className="min-w-0 flex-1">
        <p className="text-xs text-ink-muted">
          <span className="font-semibold text-ink">{author?.name}</span> ·{' '}
          {formatRelative(comment.createdAt, me.timeZone)}
          {comment.editedAt && ' · edited'}
        </p>
        {editing ? (
          <MentionBox
            initial={comment.body}
            submitLabel="Save"
            loading={edit.isPending}
            onCancel={() => setEditing(false)}
            onSubmit={(input) =>
              edit.mutate(input, { onSuccess: () => setEditing(false), onError: toastError })
            }
          />
        ) : (
          <p className="text-sm whitespace-pre-wrap break-words">{comment.body}</p>
        )}
        {!editing && (comment.canEdit || comment.canDelete) && (
          <div className="mt-1 flex gap-3 text-xs">
            {comment.canEdit && (
              <button
                type="button"
                className="text-ink-muted hover:text-ink"
                onClick={() => setEditing(true)}
              >
                Edit
              </button>
            )}
            {comment.canDelete && (
              <button
                type="button"
                className="text-ink-muted hover:text-bad"
                onClick={() => remove.mutate(undefined, { onError: toastError })}
              >
                Delete
              </button>
            )}
          </div>
        )}
      </div>
    </li>
  );
}

/**
 * A textarea that suggests people after "@". Picking one inserts "@Name" and remembers the
 * id; only names still present in the text are sent as mentions.
 */
function MentionBox({
  initial = '',
  submitLabel,
  loading,
  onSubmit,
  onCancel,
}: {
  initial?: string;
  submitLabel: string;
  loading: boolean;
  onSubmit: (input: CommentInput, reset: () => void) => void;
  onCancel?: () => void;
}) {
  const boot = useBoot();
  const [body, setBody] = useState(initial);
  const [picked, setPicked] = useState<PersonSummary[]>([]);
  const [query, setQuery] = useState<string | null>(null);
  const ref = useRef<HTMLTextAreaElement>(null);
  const suggestions = useMemo(() => {
    if (query === null) return [];
    return boot.people
      .filter(
        (person) => person.status === 'active' && person.name.toLowerCase().includes(query.toLowerCase()),
      )
      .slice(0, 5);
  }, [boot.people, query]);

  const onChange = (value: string, caret: number) => {
    setBody(value);
    const match = /@([\p{L}\s]{0,20})$/u.exec(value.slice(0, caret));
    setQuery(match && !match[1]?.includes('  ') ? (match[1] ?? '') : null);
  };
  const pick = (person: PersonSummary) => {
    const caret = ref.current?.selectionStart ?? body.length;
    const before = body.slice(0, caret).replace(/@[\p{L}\s]{0,20}$/u, `@${person.name} `);
    setBody(before + body.slice(caret));
    setPicked((current) => [...current.filter((item) => item.id !== person.id), person]);
    setQuery(null);
    ref.current?.focus();
  };
  const submit = () => {
    if (!body.trim()) return;
    const mentionIds = picked.filter((person) => body.includes(`@${person.name}`)).map((person) => person.id);
    onSubmit({ body, mentionIds }, () => {
      setBody('');
      setPicked([]);
    });
  };

  return (
    <div className="relative">
      <Textarea
        ref={ref}
        aria-label="Comment"
        placeholder="Write a comment. Type @ to mention someone."
        value={body}
        onChange={(event) => onChange(event.target.value, event.target.selectionStart)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) submit();
          if (event.key === 'Escape') setQuery(null);
        }}
      />
      {suggestions.length > 0 && (
        <ul
          role="listbox"
          aria-label="People"
          className="absolute z-20 mt-1 w-64 rounded-xl border border-line bg-card p-1 shadow-lg"
        >
          {suggestions.map((person) => (
            <li key={person.id} role="option" aria-selected={false}>
              <button
                type="button"
                className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-canvas"
                onMouseDown={(event) => {
                  event.preventDefault();
                  pick(person);
                }}
              >
                <Avatar initials={person.initials} name={person.name} size="sm" /> {person.name}
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-2 flex justify-end gap-2">
        {onCancel && (
          <Button variant="ghost" size="sm" onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button size="sm" loading={loading} disabled={!body.trim()} onClick={submit}>
          {submitLabel}
        </Button>
      </div>
    </div>
  );
}
