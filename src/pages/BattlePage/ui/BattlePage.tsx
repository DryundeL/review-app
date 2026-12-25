import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { deleteBattle, fetchBattle, reportBattle } from "@/entities/battle";
import { useAuthSession } from "@/features/auth";
import { ReportListDialog } from "@/features/report-list";
import { ApiError } from "@/shared/api";
import { appConfig } from "@/shared/config";
import { usePageMeta } from "@/shared/hooks";
import { tr } from "@/shared/i18n";
import { mediaObjectPath } from "@/shared/lib/mediaObject";
import { truncateMeta, type PageMeta } from "@/shared/lib/pageMeta";
import { ActionSheet, Button, Modal, type SheetAction } from "@/shared/ui";
import { BattleAuthorLink, BattleCard } from "@/widgets/BattleCard";
import "./BattlePage.css";

export function BattlePage() {
  const { battleId = "" } = useParams();
  const { profile } = useAuthSession();
  const query = useQuery({
    queryKey: ["battle", battleId],
    queryFn: ({ signal }) => fetchBattle(battleId, signal),
    retry: false,
    // SSR отдаёт гостевой вид без результатов: вошедшему нужен свой ответ.
    refetchOnMount: profile ? "always" : true,
  });
  const battle = query.data;

  const pageMeta = useMemo((): PageMeta => {
    const path = `/battles/${battleId}`;
    if (!battle) return { path, title: tr("Битва мнений", "Battle"), noindex: true };
    const titles = battle.options.map((option) => option.title);
    const imageUrl = battle.options[0]?.imageUrl;
    return {
      path,
      title: battle.question,
      description: truncateMeta(
        `${titles.join(tr(" или ", " or "))}? ${tr(
          "Голосуйте в битве мнений на Review Hub.",
          "Vote in the battle on Review Hub.",
        )}`,
      ),
      // Своё фото лежит по относительному пути, а og:image нужен полный адрес.
      image: imageUrl ? new URL(imageUrl, appConfig.siteUrl).href : undefined,
      noindex: battle.moderation === "hidden",
    };
  }, [battleId, battle]);
  usePageMeta(pageMeta);

  const [reportOpen, setReportOpen] = useState(false);
  /** Сервер ответил 403 на жалобу: пункт убираем. */
  const [reportForbidden, setReportForbidden] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  if (query.isLoading) {
    return (
      <section className="battle-page screen" aria-busy="true">
        <p className="muted">{tr("Загрузка…", "Loading…")}</p>
      </section>
    );
  }
  // 404 важнее кеша: битву могли удалить или скрыть, пока она была в памяти.
  const notFound = query.error instanceof ApiError && query.error.status === 404;
  if (!battle || notFound) {
    return (
      <section className="battle-page screen">
        <h1>
          {notFound
            ? tr("Битва больше недоступна", "This battle is no longer available")
            : tr("Ошибка загрузки", "Loading error")}
        </h1>
        {notFound ? null : (
          <Button variant="secondary" onClick={() => void query.refetch()}>
            {tr("Повторить", "Retry")}
          </Button>
        )}
        <Link to="/battles">{tr("Ко всем битвам", "All battles")}</Link>
      </section>
    );
  }

  const isOwn = profile?.id === battle.author.id;
  const hidden = battle.moderation === "hidden";
  const works = battle.options.flatMap(({ id, title, mediaObject }) =>
    mediaObject ? [{ id, title, path: mediaObjectPath(mediaObject) }] : [],
  );
  const actions: SheetAction[] = isOwn
    ? [
        {
          id: "delete",
          label: tr("Удалить", "Delete"),
          danger: true,
          onSelect: () => setDeleteOpen(true),
        },
      ]
    : reportForbidden
      ? []
      : [
          {
            id: "report",
            label: tr("Пожаловаться", "Report"),
            onSelect: () => setReportOpen(true),
          },
        ];

  return (
    <section className="battle-page screen">
      <div className="battle-page__author">
        <BattleAuthorLink author={battle.author} />
        <ActionSheet title={tr("Действия", "Actions")} actions={actions} />
      </div>
      {hidden ? (
        <p className="battle-hidden">
          {tr("Скрыто модератором", "Hidden by a moderator")}
        </p>
      ) : null}
      <BattleCard key={battle.id} battle={battle} page closed={hidden} />

      {works.length > 0 ? (
        <nav
          className="battle-page__works"
          aria-label={tr("Произведения в каталоге", "Titles in the catalog")}
        >
          <h2 className="battle-page__works-title">
            {tr("Подробнее о произведениях", "More about the titles")}
          </h2>
          <ul>
            {works.map((work) => (
              <li key={work.id}>
                <Link to={work.path}>{work.title}</Link>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}
      <Link className="battle-page__all" to="/battles">
        {tr("Ко всем битвам", "All battles")}
      </Link>

      {isOwn ? (
        <DeleteBattleDialog
          battleId={battle.id}
          open={deleteOpen}
          onOpenChange={setDeleteOpen}
        />
      ) : (
        <ReportListDialog
          key={`report:${battle.id}`}
          submit={(reason) => reportBattle(battle.id, reason)}
          open={reportOpen}
          onOpenChange={setReportOpen}
          onForbidden={() => setReportForbidden(true)}
        />
      )}
    </section>
  );
}

function DeleteBattleDialog({
  battleId,
  open,
  onOpenChange,
}: {
  battleId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const remove = useMutation({
    mutationFn: () => deleteBattle(battleId),
    onSuccess: () => {
      onOpenChange(false);
      navigate("/battles", { replace: true });
      // Помечаем устаревшим, но не перезапрашиваем: страница ещё не размонтирована.
      void queryClient.invalidateQueries({
        queryKey: ["battle", battleId],
        refetchType: "none",
      });
      void queryClient.invalidateQueries({ queryKey: ["feed"] });
      void queryClient.invalidateQueries({ queryKey: ["battles"] });
    },
  });

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={tr("Удалить битву?", "Delete the battle?")}
    >
      <p className="battle-page__confirm-text">
        {tr(
          "Битва и все голоса исчезнут. Восстановить их нельзя.",
          "The battle and all its votes will be gone. This cannot be undone.",
        )}
      </p>
      {remove.isError ? (
        <p className="battle-page__error" role="alert">
          {tr(
            "Не удалось удалить битву. Попробуйте ещё раз.",
            "Could not delete the battle. Please try again.",
          )}
        </p>
      ) : null}
      <div className="battle-page__confirm">
        <Button
          variant="secondary"
          disabled={remove.isPending}
          onClick={() => onOpenChange(false)}
        >
          {tr("Отмена", "Cancel")}
        </Button>
        <Button
          className="battle-page__danger"
          disabled={remove.isPending}
          onClick={() => remove.mutate()}
        >
          {tr("Удалить", "Delete")}
        </Button>
      </div>
    </Modal>
  );
}
