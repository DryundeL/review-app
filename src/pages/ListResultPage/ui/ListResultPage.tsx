import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  isMixedType,
  isOwnerView,
  layoutFromResult,
  listTypeLabel,
  reportList,
  useResultQuery,
  useTemplateQuery,
  viewResult,
  voteResult,
  type Result,
} from "@/entities/list";
import { useAuthSession } from "@/features/auth";
import { ArrangeAndPublish, OwnerActions } from "@/features/manage-list";
import { ReportListDialog } from "@/features/report-list";
import { ApiError } from "@/shared/api";
import { usePageMeta } from "@/shared/hooks";
import { loginPath } from "@/shared/lib/returnPath";
import { getVisitorId } from "@/shared/lib/visitorId";
import { truncateMeta, type PageMeta } from "@/shared/lib/pageMeta";
import {
  ActionSheet,
  Button,
  DislikeIcon,
  LikeIcon,
  UserAvatar,
  UserName,
  VoteCounts,
  type SheetAction,
} from "@/shared/ui";
import { formatLabel } from "@/widgets/ListCard";
import { ListBoard } from "@/widgets/ListBoard";
import { ReviewComments } from "@/widgets/ReviewComments/ReviewComments";
import "./ListResultPage.css";
import { tr } from "@/shared/i18n";

export function ListResultPage() {
  const { resultId } = useParams();
  const { profile, phase } = useAuthSession();
  const query = useResultQuery(resultId, profile?.id ?? null);
  const result = query.data;
  const layout = useMemo(() => (result ? layoutFromResult(result) : null), [result]);

  const pageMeta = useMemo((): PageMeta => {
    const path = `/list-results/${resultId ?? ""}`;
    if (!result) return { path, title: tr("Топ", "Top"), noindex: true };
    return {
      path,
      title: result.title,
      description: truncateMeta(
        result.description || `${result.title} · ${result.template.title}`,
      ),
      image: result.coverUrl,
      noindex:
        isOwnerView(result) &&
        (result.status !== "published" || result.visibility === "unlisted"),
    };
  }, [resultId, result]);
  usePageMeta(pageMeta);

  // Реакции принимает только открытый результат. Не-автор получает лишь открытые,
  // автору сервер присылает статус и модерацию.
  const isOpen = Boolean(
    result &&
    (!isOwnerView(result) ||
      (result.status === "published" && result.moderation !== "hidden")),
  );
  const isOwn = Boolean(result && profile && result.author.id === profile.id);
  const queryClient = useQueryClient();
  // Как на странице обзора: +1 локально; без commentsCount с бэка кэш не трогаем.
  const onCommentCreated = () => {
    queryClient.setQueryData<Result>(["list-result", resultId], (previous) =>
      previous && previous.commentsCount !== undefined
        ? { ...previous, commentsCount: previous.commentsCount + 1 }
        : previous,
    );
  };
  const navigate = useNavigate();
  // Привязка к id: после публикации своего варианта страница та же, а топ уже другой.
  const [arrangingFor, setArrangingFor] = useState<string | null>(null);
  const arranging = Boolean(resultId) && arrangingFor === resultId;
  const [reportOpen, setReportOpen] = useState(false);
  /** Сервер ответил 403 на жалобу: пункт убираем и объясняем почему. */
  const [reportForbidden, setReportForbidden] = useState(false);

  const viewerId = profile?.id ?? null;
  const isGuest = phase === "anonymous";

  useEffect(() => {
    if (!resultId || !isOpen || isOwn) return;
    // Пока сессия не определилась, не шлём ничего, чтобы не засчитать гостя и пользователя.
    let visitorId: string | undefined;
    if (!viewerId) {
      if (!isGuest) return;
      visitorId = getVisitorId() ?? undefined;
      if (!visitorId) return;
    }
    void viewResult(resultId, { visitorId }).catch(() => {
      // просмотр не критичен для чтения: ошибку не показываем и не повторяем
    });
  }, [viewerId, isGuest, resultId, isOpen, isOwn]);

  if (query.isLoading) {
    return (
      <section className="result-page screen" aria-busy="true">
        <p className="muted">{tr("Загрузка…", "Loading…")}</p>
      </section>
    );
  }
  if (query.isError || !result || !layout) {
    return (
      <section className="result-page screen">
        <h1>
          {query.error instanceof ApiError && query.error.status === 404
            ? tr("Не найдено", "Not found")
            : tr("Ошибка загрузки", "Loading error")}
        </h1>
        <Link to="/lists">{tr("К топам", "Back to tops")}</Link>
      </section>
    );
  }

  const owner = isOwnerView(result);
  const typeLabel = listTypeLabel(result.typeCode);
  const template = result.template;
  const canOpenTemplate = result.canCreateOwn && Boolean(template.id);
  const moreActions: SheetAction[] = [];
  if (canOpenTemplate && template.id) {
    const templateId = template.id;
    moreActions.push({
      id: "template",
      label: `${tr("Шаблон", "Template")} «${template.title}»`,
      onSelect: () => navigate(`/list-templates/${templateId}`),
    });
  }
  if (!reportForbidden) {
    moreActions.push({
      id: "report",
      label: tr("Пожаловаться", "Report"),
      onSelect: () => setReportOpen(true),
    });
  }

  return (
    <article className="result-page screen">
      {owner ? (
        <div className="result-page__banners">
          {result.moderation === "hidden" ? (
            <p className="result-page__banner result-page__banner--danger">
              {tr("Скрыто модератором", "Hidden by a moderator")}
            </p>
          ) : null}
          {result.status === "draft" ? (
            <p className="result-page__banner">{tr("Черновик", "Draft")}</p>
          ) : null}
          {result.visibility === "unlisted" ? (
            <p className="result-page__banner">
              {tr("Доступно по ссылке", "Available via link")}
            </p>
          ) : null}
        </div>
      ) : null}
      <header className="result-page__head">
        <p className="result-page__badges">
          <span className="result-page__badge">{formatLabel(result.format)}</span>
          {typeLabel ? <span className="result-page__badge">{typeLabel}</span> : null}
        </p>
        <h1 className="result-page__title">{result.title}</h1>
        <div className="result-page__author-row">
          <Link className="result-page__author" to={`/profiles/${result.author.id}`}>
            <UserAvatar
              className="result-page__avatar"
              label={result.author.username}
              photoUrl={result.author.photoUrl}
              frameUrl={result.author.avatarFrame}
            />
            <UserName nameplate={result.author.nameplate} badge={result.author.badge}>
              {result.author.username}
            </UserName>
          </Link>
          {!owner ? (
            <ActionSheet title={tr("Ещё", "More")} actions={moreActions} />
          ) : null}
        </div>
        {reportForbidden ? (
          <p className="result-page__notice" role="status">
            {tr("Пожаловаться на этот топ нельзя", "This top cannot be reported")}
          </p>
        ) : null}
        {result.description ? (
          <p className="result-page__description">{result.description}</p>
        ) : null}
        {isOpen ? (
          <p className="result-page__stats">
            <VoteCounts
              likes={result.likesCount}
              dislikes={result.dislikesCount}
              views={result.viewsCount}
              comments={result.commentsCount}
            />
          </p>
        ) : null}
      </header>

      {owner ? <OwnerActions kind="results" object={result} /> : null}

      <ListBoard
        format={result.format}
        tiers={result.tiers}
        items={result.items}
        layout={layout}
        showItemTypes={isMixedType(result.typeCode)}
      />
      {template.id && template.hasRating ? (
        <Link
          className="result-page__rating"
          to={`/list-templates/${template.id}?tab=rating`}
        >
          {tr("Общий рейтинг", "Common rating")}
        </Link>
      ) : null}

      {(isOpen && profile && !isOwn) || (canOpenTemplate && !owner && !arranging) ? (
        <div className="result-page__actions">
          {isOpen && profile && !isOwn ? <ResultVote result={result} /> : null}
          {canOpenTemplate && !owner && !arranging ? (
            profile ? (
              <Button type="button" onClick={() => setArrangingFor(resultId ?? null)}>
                {tr("Собрать свой вариант", "Make your own version")}
              </Button>
            ) : (
              <Button asChild>
                <Link to={loginPath(`/list-results/${result.id}`)}>
                  {tr("Войти и собрать свой", "Sign in and make your own")}
                </Link>
              </Button>
            )
          ) : null}
        </div>
      ) : null}

      {arranging && !owner && template.id ? (
        <OwnArrangement templateId={template.id} />
      ) : null}
      {!owner ? (
        <ReportListDialog
          submit={(reason) => reportList("results", result.id, reason)}
          open={reportOpen}
          onOpenChange={setReportOpen}
          onForbidden={() => setReportForbidden(true)}
        />
      ) : null}
      {isOpen ? (
        <ReviewComments
          key={result.id}
          reviewId={result.id}
          target="list-results"
          onCommentCreated={onCommentCreated}
        />
      ) : null}
    </article>
  );
}

function ResultVote({ result }: { result: Result }) {
  const queryClient = useQueryClient();
  /** Optimistic override; источник правды — result.viewerIsLike с бэка. */
  const [override, setOverride] = useState<boolean | null>(null);
  const voteMutation = useMutation({
    mutationFn: (isLike: boolean) => voteResult(result.id, isLike),
    onMutate: (isLike) => {
      const previous = override;
      setOverride(isLike);
      return { previous };
    },
    onError: (_error, _isLike, context) => setOverride(context?.previous ?? null),
    onSuccess: async () => {
      setOverride(null);
      await queryClient.invalidateQueries({ queryKey: ["list-result", result.id] });
    },
  });

  const myVote = override ?? result.viewerIsLike ?? null;
  return (
    <div
      className="result-page__vote"
      role="group"
      aria-label={tr("Оценка топа", "Rate the top")}
    >
      <Button
        type="button"
        className="result-page__vote-btn"
        variant={myVote === true ? "primary" : "secondary"}
        aria-label={tr("Нравится", "Like")}
        aria-pressed={myVote === true}
        aria-busy={voteMutation.isPending}
        disabled={voteMutation.isPending}
        onClick={() => voteMutation.mutate(true)}
      >
        <LikeIcon size={20} />
        <span>{result.likesCount}</span>
      </Button>
      <Button
        type="button"
        className="result-page__vote-btn result-page__vote-dislike"
        variant="secondary"
        aria-label={tr("Не нравится", "Dislike")}
        aria-pressed={myVote === false}
        aria-busy={voteMutation.isPending}
        disabled={voteMutation.isPending}
        onClick={() => voteMutation.mutate(false)}
      >
        <DislikeIcon size={20} />
        <span>{result.dislikesCount}</span>
      </Button>
    </div>
  );
}

/** «Собрать свой вариант»: расстановка по шаблону прямо под чужим топом. */
function OwnArrangement({ templateId }: { templateId: string }) {
  const { profile } = useAuthSession();
  const query = useTemplateQuery(templateId, profile?.id ?? null);
  const template = query.data;
  if (query.isLoading) {
    return (
      <p className="muted" aria-busy="true">
        {tr("Загрузка…", "Loading…")}
      </p>
    );
  }
  if (query.isError && !(query.error instanceof ApiError && query.error.status === 404)) {
    return (
      <div className="result-page__notice" role="alert">
        <p>{tr("Не удалось загрузить набор", "Could not load the set")}</p>
        <Button
          type="button"
          variant="secondary"
          disabled={query.isFetching}
          onClick={() => void query.refetch()}
        >
          {tr("Повторить", "Retry")}
        </Button>
      </div>
    );
  }
  if (!template || !template.canCreateResult) {
    return (
      <p className="result-page__notice">
        {tr("Этот набор сейчас недоступен", "This set is currently unavailable")}
      </p>
    );
  }
  return (
    <section className="result-page__own" aria-label={tr("Свой вариант", "Your version")}>
      <h2 className="result-page__own-title">{tr("Свой вариант", "Your version")}</h2>
      <ArrangeAndPublish template={template} />
    </section>
  );
}
