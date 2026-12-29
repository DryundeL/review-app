import { lazy, Suspense, useEffect, useRef, useState, type ComponentProps } from "react";
import {
  useInfiniteQuery,
  useQueryClient,
  type InfiniteData,
} from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { z } from "zod";
import {
  listComments,
  mergeComments,
  replaceComment,
  type CommentPage,
  type CommentTarget,
  type RemoteComment,
} from "@/entities/review";
import { useAuthSession } from "@/features/auth";
import { ApiError } from "@/shared/api";
import { Button, UserAvatar, UserName } from "@/shared/ui";
import { intlLocale, tr } from "@/shared/i18n";

// TipTap и ProseMirror — самая тяжёлая часть клиента, поэтому редактор
// грузится отдельным чанком. До монтирования (SSR и гидратация) всегда
// рисуется одна и та же заглушка: lazy на сервере дал бы разный HTML у
// холодного и прогретого процесса и ошибку гидратации #419.
const LazyCommentComposer = lazy(() =>
  import("./CommentComposer").then((m) => ({ default: m.CommentComposer })),
);

const composerPlaceholder = (
  <div className="comment-composer" aria-busy="true">
    <div className="comment-composer__canvas" />
  </div>
);

function CommentComposer(props: ComponentProps<typeof LazyCommentComposer>) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return composerPlaceholder;
  return (
    <Suspense fallback={composerPlaceholder}>
      <LazyCommentComposer {...props} />
    </Suspense>
  );
}

import "./ReviewComments.css";

type ReplyTarget = { id: string; username: string };

export function ReviewComments({
  reviewId,
  target = "reviews",
  onCommentCreated,
}: {
  reviewId: string;
  target?: CommentTarget;
  /** Вызывается после каждого созданного комментария или ответа. */
  onCommentCreated?: () => void;
}) {
  const [params, setParams] = useSearchParams();
  const rawTarget = params.get("commentId");
  const rawParent = params.get("parentCommentId");
  const targetId = z.string().uuid().safeParse(rawTarget).success ? rawTarget : null;
  const parentId =
    targetId && z.string().uuid().safeParse(rawParent).success ? rawParent : null;
  const { profile } = useAuthSession();
  const [reply, setReply] = useState<ReplyTarget | null>(null);
  const [created, setCreated] = useState<RemoteComment[]>([]);
  const [unavailable, setUnavailable] = useState(false);
  const onCreated = (comment: RemoteComment) => {
    setCreated((previous) => [...previous, comment]);
    setReply(null);
    onCommentCreated?.();
  };
  const onEdited = (comment: RemoteComment) =>
    setCreated((previous) => replaceComment(previous, comment));
  const branchProps = {
    reviewId,
    target,
    targetId,
    profileId: profile?.id ?? null,
    reply,
    setReply,
    created,
    onCreated,
    onEdited,
    onUnavailable: () => setUnavailable(true),
  };

  return (
    <section className="review-comments" aria-labelledby="comments-title" id="comments">
      <header className="review-comments__header">
        <h2 id="comments-title">{tr("Обсуждение", "Discussion")}</h2>
        <span>{tr("Делитесь впечатлениями", "Share your impressions")}</span>
      </header>
      {unavailable ? (
        <p role="alert">
          {tr("Обсуждение недоступно.", "The discussion is unavailable.")}
        </p>
      ) : (
        <>
          {!profile ? (
            <p className="review-comments__signin">
              <Link to="/profile">{tr("Войдите", "Sign in")}</Link>
              {tr(", чтобы присоединиться к обсуждению.", " to join the discussion.")}
            </p>
          ) : null}
          <CommentComposer
            reviewId={reviewId}
            target={target}
            parentId={null}
            canSubmit={Boolean(profile)}
            onCreated={onCreated}
          />
          {parentId ? (
            <div className="review-comments__context">
              <span>{tr("Ответы из уведомления", "Replies from the notification")}</span>
              <button
                type="button"
                onClick={() =>
                  setParams(
                    (previous) => {
                      const next = new URLSearchParams(previous);
                      next.delete("commentId");
                      next.delete("parentCommentId");
                      return next;
                    },
                    { replace: true },
                  )
                }
              >
                {tr("Все комментарии", "All comments")}
              </button>
            </div>
          ) : null}
          <CommentBranch
            key={parentId ?? "roots"}
            {...branchProps}
            parentId={parentId}
            depth={0}
          />
        </>
      )}
    </section>
  );
}

type BranchProps = {
  reviewId: string;
  target: CommentTarget;
  parentId: string | null;
  targetId: string | null;
  profileId: string | null;
  reply: ReplyTarget | null;
  setReply: (value: ReplyTarget | null) => void;
  created: RemoteComment[];
  onCreated: (comment: RemoteComment) => void;
  /** Обновляет локально созданные комментарии после правки. */
  onEdited: (comment: RemoteComment) => void;
  onUnavailable: () => void;
  depth: number;
};

type ItemProps = BranchProps & {
  comment: RemoteComment;
  /** Заменяет комментарий в загруженных страницах своей ветки. */
  onSaved: (comment: RemoteComment) => void;
  /** Перезагружает ветку, когда правка отклонена (403/404). */
  onStale: () => void;
};

const dateFormat: Intl.DateTimeFormatOptions = {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
};

function CommentBranch(props: BranchProps) {
  const { reviewId, target, parentId, targetId, profileId, created, depth } = props;
  const queryClient = useQueryClient();
  const queryKey = ["review-comments", target, reviewId, parentId, profileId];
  const query = useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam, signal }) =>
      listComments(reviewId, parentId, pageParam, signal, target),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    retry: false,
  });
  const items = mergeComments([
    ...(query.data?.pages.map((page) => page.items) ?? []),
    created.filter((item) => item.parentId === parentId),
  ]);
  const found = items.some((item) => item.id === targetId);
  const searching = Boolean(targetId && depth === 0 && !found);
  const { fetchNextPage, hasNextPage, isFetching, isError } = query;
  useEffect(() => {
    if (searching && hasNextPage && !isFetching && !isError) void fetchNextPage();
  }, [searching, hasNextPage, isFetching, isError, fetchNextPage]);
  const notFound = query.error instanceof ApiError && query.error.status === 404;
  const { onUnavailable, onEdited } = props;
  // Порядок и hasReplies от правки не меняются: достаточно заменить элемент
  // по id, не сбрасывая курсоры и не перезагружая ветку.
  const onSaved = (comment: RemoteComment) => {
    queryClient.setQueryData<InfiniteData<CommentPage, string | undefined>>(
      queryKey,
      (data) =>
        data && {
          ...data,
          pages: data.pages.map((page) => ({
            ...page,
            items: replaceComment(page.items, comment),
          })),
        },
    );
    onEdited(comment);
  };
  const onStale = () => void query.refetch();
  useEffect(() => {
    if (notFound) onUnavailable();
  }, [notFound, onUnavailable]);

  return (
    <div className="review-comments__branch" aria-busy={query.isFetching}>
      {query.isPending ? (
        <p className="muted" role="status">
          {tr("Загрузка комментариев…", "Loading comments…")}
        </p>
      ) : null}
      {query.isError && !notFound ? (
        <div role="alert">
          <p>{tr("Не удалось загрузить комментарии.", "Could not load comments.")}</p>
          <Button
            variant="ghost"
            onClick={() =>
              void (query.isFetchNextPageError ? query.fetchNextPage() : query.refetch())
            }
          >
            {tr("Повторить", "Retry")}
          </Button>
        </div>
      ) : null}
      {query.isSuccess && items.length === 0 ? (
        <p className="muted">
          {parentId
            ? tr("Ответов пока нет.", "No replies yet.")
            : tr(
                "Здесь пока тихо. Оставьте первый комментарий.",
                "It's quiet here. Leave the first comment.",
              )}
        </p>
      ) : null}
      {items.map((comment) => (
        <CommentItem
          key={comment.id}
          {...props}
          comment={comment}
          onSaved={onSaved}
          onStale={onStale}
        />
      ))}
      {hasNextPage ? (
        <Button
          variant="ghost"
          disabled={isFetching}
          onClick={() => void fetchNextPage()}
        >
          {isFetching
            ? tr("Загрузка…", "Loading…")
            : parentId
              ? tr("Ещё ответы", "More replies")
              : tr("Ещё комментарии", "More comments")}
        </Button>
      ) : null}
      {searching && query.isSuccess && !hasNextPage && !isFetching ? (
        <p role="status" className="muted">
          {tr(
            "Комментарий из уведомления не найден.",
            "The comment from the notification was not found.",
          )}
        </p>
      ) : null}
    </div>
  );
}

function CommentItem(props: ItemProps) {
  const { comment, profileId, reply, setReply, targetId, created, depth } = props;
  const { onSaved, onStale, ...branchProps } = props;
  const [expanded, setExpanded] = useState(false);
  const [editing, setEditing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const isAuthor = profileId !== null && comment.author.id === profileId;
  const ref = useRef<HTMLElement>(null);
  const highlighted = comment.id === targetId;
  useEffect(() => {
    if (highlighted) {
      ref.current?.scrollIntoView({ block: "center", behavior: "instant" });
      ref.current?.focus({ preventScroll: true });
    }
  }, [highlighted]);
  const hasReplies =
    comment.hasReplies || created.some((item) => item.parentId === comment.id);
  const replying = reply?.id === comment.id;
  return (
    <article
      ref={ref}
      tabIndex={highlighted ? -1 : undefined}
      id={`comment-${comment.id}`}
      className={`review-comment${highlighted ? " review-comment--highlighted" : ""}`}
    >
      <header className="review-comment__header">
        <Link to={`/profiles/${comment.author.id}`} className="review-comment__author">
          <UserAvatar
            label={comment.author.username || tr("Автор", "Author")}
            photoUrl={comment.author.photoUrl}
            frameUrl={comment.author.avatarFrame}
            className="review-comment__avatar"
          />
          <UserName nameplate={comment.author.nameplate} badge={comment.author.badge}>
            {comment.author.username
              ? `@${comment.author.username}`
              : tr("Автор", "Author")}
          </UserName>
        </Link>
        <span className="review-comment__meta">
          <time dateTime={comment.createdAt}>
            {new Date(comment.createdAt).toLocaleString(intlLocale(), dateFormat)}
          </time>
          {comment.editedAt ? (
            <time
              className="review-comment__edited"
              dateTime={comment.editedAt}
              title={`${tr("Изменено", "Edited")} ${new Date(
                comment.editedAt,
              ).toLocaleString(intlLocale(), dateFormat)}`}
            >
              {tr("изменено", "edited")}
            </time>
          ) : null}
        </span>
      </header>
      {editing ? (
        <CommentComposer
          reviewId={props.reviewId}
          target={props.target}
          parentId={comment.parentId}
          canSubmit={isAuthor}
          editing={comment}
          onCancel={() => setEditing(false)}
          onEdited={(edited) => {
            setEditing(false);
            onSaved(edited);
          }}
          onEditRejected={(error) => {
            setEditing(false);
            setNotice(
              error.status === 403
                ? tr(
                    "Изменять можно только свои комментарии.",
                    "You can only edit your own comments.",
                  )
                : tr(
                    "Комментарий больше недоступен для правки.",
                    "The comment is no longer available for editing.",
                  ),
            );
            onStale();
          }}
        />
      ) : (
        <p className="review-comment__body">{comment.body}</p>
      )}
      {notice ? (
        <p className="review-comment__notice" role="status">
          {notice}
        </p>
      ) : null}
      {!editing && (hasReplies || profileId) ? (
        <div className="review-comment__actions">
          {hasReplies ? (
            <button
              type="button"
              className="review-comment__toggle"
              aria-expanded={expanded}
              onClick={() => setExpanded((value) => !value)}
            >
              {expanded
                ? tr("Скрыть ответы ↑", "Hide replies ↑")
                : tr("Показать ответы ↓", "Show replies ↓")}
            </button>
          ) : null}
          {profileId ? (
            <div className="review-comment__buttons">
              <button
                type="button"
                className="review-comment__action"
                aria-pressed={replying}
                onClick={() =>
                  setReply(
                    replying
                      ? null
                      : { id: comment.id, username: comment.author.username },
                  )
                }
              >
                {tr("Ответить", "Reply")}
              </button>
              {isAuthor ? (
                <button
                  type="button"
                  className="review-comment__action"
                  onClick={() => {
                    setNotice(null);
                    setEditing(true);
                  }}
                >
                  {tr("Редактировать", "Edit")}
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
      {replying ? (
        <CommentComposer
          reviewId={props.reviewId}
          target={props.target}
          parentId={comment.id}
          canSubmit={Boolean(profileId)}
          replyTo={reply.username}
          onCancel={() => setReply(null)}
          onCreated={(newComment) => {
            setExpanded(true);
            props.onCreated(newComment);
          }}
        />
      ) : null}
      {expanded ? (
        <div
          className={
            depth < 2
              ? "review-comment__replies"
              : "review-comment__replies review-comment__replies--flat"
          }
        >
          <CommentBranch
            {...branchProps}
            parentId={comment.id}
            targetId={null}
            depth={depth + 1}
          />
        </div>
      ) : null}
    </article>
  );
}
