import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  copyList,
  deleteList,
  isOwnerView,
  publishList,
  setListVisibility,
  unpublishList,
  type ListKind,
  type Result,
  type Template,
  type Visibility,
} from "@/entities/list";
import { ApiError } from "@/shared/api";
import { ActionSheet, Button, Input, Modal, type SheetAction } from "@/shared/ui";
import { ownerActionMessage, type OwnerAction } from "../model/errorMessage";
import {
  ownerActionLayout,
  toggleVisibilityLabel,
  type OwnerActionId,
} from "../model/ownerActionLayout";
import "./OwnerActions.css";
import { tr } from "@/shared/i18n";

type OwnerActionsProps = {
  kind: ListKind;
  object: Template | Result;
};

const queryKeyFor = (kind: ListKind, id: string) =>
  [kind === "templates" ? "list-template" : "list-result", id] as const;

export function OwnerActions({ kind, object }: OwnerActionsProps) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [publishOpen, setPublishOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [visibility, setVisibility] = useState<Visibility>(object.visibility ?? "public");
  const [error, setError] = useState<string | null>(null);
  /** Буфер обмена недоступен: ссылку показываем для ручного копирования. */
  const [manualUrl, setManualUrl] = useState<string | null>(null);

  const key = queryKeyFor(kind, object.id);

  const onFail = (action: OwnerAction) => (err: unknown) => {
    // Ревизия устарела: перезапрос, чтобы повтор ушёл со свежей.
    if (
      err instanceof ApiError &&
      err.status === 409 &&
      err.code === "REVISION_CONFLICT"
    ) {
      void queryClient.invalidateQueries({ queryKey: key });
    }
    setError(
      err instanceof ApiError
        ? ownerActionMessage(err, action)
        : tr("Не удалось выполнить действие", "Could not complete the action"),
    );
  };

  /** После мутации объект из ответа — источник правды (тот же вид, что GET автору). */
  const applyResponse = async (next: Template | Result) => {
    setError(null);
    queryClient.setQueryData(key, next);
    await queryClient.invalidateQueries({ queryKey: ["lists"] });
  };

  const publish = useMutation({
    mutationFn: () => publishList(kind, object.id, object.revision ?? 0, visibility),
    onSuccess: async (next) => {
      setPublishOpen(false);
      await applyResponse(next);
    },
    onError: onFail("publish"),
  });
  const unpublish = useMutation({
    mutationFn: () => unpublishList(kind, object.id),
    onSuccess: applyResponse,
    onError: onFail("other"),
  });
  const toggleVisibility = useMutation({
    mutationFn: () =>
      setListVisibility(
        kind,
        object.id,
        object.visibility === "unlisted" ? "public" : "unlisted",
      ),
    onSuccess: applyResponse,
    onError: onFail("other"),
  });
  const copy = useMutation({
    mutationFn: () => copyList(kind, object.id),
    onSuccess: async (next) => {
      await queryClient.invalidateQueries({ queryKey: ["lists"] });
      navigate(`/list-${kind}/${next.id}/edit`);
    },
    onError: onFail("other"),
  });
  const remove = useMutation({
    mutationFn: () => deleteList(kind, object.id),
    onSuccess: async () => {
      setDeleteOpen(false);
      queryClient.removeQueries({ queryKey: key });
      await queryClient.invalidateQueries({ queryKey: ["lists"] });
      navigate("/my-lists");
    },
    onError: (err) => {
      setDeleteOpen(false);
      onFail("other")(err);
    },
  });

  if (!isOwnerView(object)) return null;

  const busy =
    publish.isPending ||
    unpublish.isPending ||
    toggleVisibility.isPending ||
    copy.isPending ||
    remove.isPending;

  const layout = ownerActionLayout(object.status === "published" ? "published" : "draft");
  const openPublish = () => {
    setError(null);
    setPublishOpen(true);
  };
  const openDelete = () => {
    setError(null);
    setDeleteOpen(true);
  };

  const sheetActions: Record<
    Exclude<OwnerActionId, "edit" | "publish" | "share">,
    SheetAction
  > = {
    toggleVisibility: {
      id: "toggleVisibility",
      label: toggleVisibilityLabel(object.visibility ?? "public"),
      onSelect: () => toggleVisibility.mutate(),
    },
    unpublish: {
      id: "unpublish",
      label: tr("Снять с публикации", "Unpublish"),
      onSelect: () => unpublish.mutate(),
    },
    copy: {
      id: "copy",
      label: tr("Сделать копию", "Make a copy"),
      onSelect: () => copy.mutate(),
    },
    delete: {
      id: "delete",
      label: tr("Удалить", "Delete"),
      danger: true,
      onSelect: openDelete,
    },
  };

  return (
    <div className="owner-actions">
      <div className="owner-actions__row">
        {layout.primary.map((action) =>
          action === "edit" ? (
            <Button key={action} asChild variant="secondary">
              <Link to={`/list-${kind}/${object.id}/edit`}>
                {tr("Редактировать", "Edit")}
              </Link>
            </Button>
          ) : action === "publish" ? (
            <Button key={action} type="button" disabled={busy} onClick={openPublish}>
              {tr("Опубликовать", "Publish")}
            </Button>
          ) : action === "share" ? (
            <ShareButton
              key={action}
              path={`/list-${kind}/${object.id}`}
              onManual={setManualUrl}
            />
          ) : null,
        )}
        <ActionSheet
          title={tr("Действия", "Actions")}
          disabled={busy}
          actions={layout.more.flatMap((action) =>
            action in sheetActions
              ? [sheetActions[action as keyof typeof sheetActions]]
              : [],
          )}
        />
      </div>
      {manualUrl ? (
        <div className="owner-actions__share">
          <Input
            readOnly
            aria-label={tr("Ссылка на страницу", "Page link")}
            value={manualUrl}
            onFocus={(event) => event.currentTarget.select()}
          />
          <Button type="button" variant="ghost" onClick={() => setManualUrl(null)}>
            {tr("Скрыть", "Hide")}
          </Button>
        </div>
      ) : null}
      {error ? (
        <p className="owner-actions__error" role="alert">
          {error}
        </p>
      ) : null}

      <Modal
        open={publishOpen}
        onOpenChange={setPublishOpen}
        title={tr("Опубликовать", "Publish")}
      >
        <fieldset className="owner-actions__radios">
          <legend className="owner-actions__legend">
            {tr("Кто увидит", "Who can see it")}
          </legend>
          <label>
            <input
              type="radio"
              name="list-visibility"
              checked={visibility === "public"}
              onChange={() => setVisibility("public")}
            />
            <span>{tr("Всем", "Everyone")}</span>
          </label>
          <label>
            <input
              type="radio"
              name="list-visibility"
              checked={visibility === "unlisted"}
              onChange={() => setVisibility("unlisted")}
            />
            <span>{tr("По ссылке", "Link only")}</span>
          </label>
        </fieldset>
        {error ? (
          <p className="owner-actions__error" role="alert">
            {error}
          </p>
        ) : null}
        <div className="owner-actions__modal-buttons">
          <Button
            type="button"
            variant="secondary"
            disabled={publish.isPending}
            onClick={() => setPublishOpen(false)}
          >
            {tr("Отмена", "Cancel")}
          </Button>
          <Button
            type="button"
            disabled={publish.isPending}
            onClick={() => publish.mutate()}
          >
            {tr("Опубликовать", "Publish")}
          </Button>
        </div>
      </Modal>

      <Modal
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={tr("Удалить", "Delete")}
      >
        <p>{tr("Удалить без возможности восстановления?", "Delete permanently?")}</p>
        <div className="owner-actions__modal-buttons">
          <Button
            type="button"
            variant="secondary"
            disabled={remove.isPending}
            onClick={() => setDeleteOpen(false)}
          >
            {tr("Отмена", "Cancel")}
          </Button>
          <Button
            type="button"
            className="owner-actions__danger-solid"
            disabled={remove.isPending}
            onClick={() => remove.mutate()}
          >
            {tr("Удалить", "Delete")}
          </Button>
        </div>
      </Modal>
    </div>
  );
}

/** Копирует ссылку; где буфер недоступен (WebView, http), показывает её для ручного копирования. */
function ShareButton({
  path,
  onManual,
}: {
  path: string;
  onManual: (url: string) => void;
}) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  async function share() {
    const url = new URL(path, window.location.origin).href;
    try {
      if (!navigator.clipboard) throw new Error("clipboard unavailable");
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      onManual(url);
    }
  }

  return (
    <Button type="button" onClick={() => void share()}>
      {copied ? tr("Ссылка скопирована", "Link copied") : tr("Поделиться", "Share")}
    </Button>
  );
}
