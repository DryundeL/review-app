import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  arrangeHint,
  createResult,
  isMixedType,
  layoutFromResult,
  publishList,
  saveResult,
  type Layout,
  type Template,
  type Visibility,
} from "@/entities/list";
import { LayoutEditor } from "@/features/arrange-list";
import { isOnUnsavedGuardEntry, useUnsavedChangesGuard } from "@/shared/hooks";
import { Button, Input, Modal } from "@/shared/ui";
import {
  DraftLeftBehind,
  publishArrangement,
  publishErrorText,
  type ArrangementDeps,
} from "../model/publishArrangement";
import "./OwnerActions.css";
import "./ArrangeAndPublish.css";
import { tr } from "@/shared/i18n";

const TITLE_MAX = 150;

const deps: ArrangementDeps = {
  createResult: (templateId) => createResult(templateId),
  saveResult: (id, input) => saveResult(id, input),
  publishResult: (id, revision, visibility) =>
    publishList("results", id, revision, visibility),
};

/**
 * Свой топ по шаблону: расставить и опубликовать одним шагом.
 * Пока не нажато «Опубликовать», на сервере ничего не создаётся.
 */
export function ArrangeAndPublish({ template }: { template: Template }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [layout, setLayout] = useState<Layout>(() =>
    layoutFromResult({ ...template, entries: [] }),
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [title, setTitle] = useState(template.title.slice(0, TITLE_MAX));
  const [visibility, setVisibility] = useState<Visibility>("public");

  const publish = useMutation({
    mutationFn: () => publishArrangement(deps, { template, layout, title, visibility }),
    onSuccess: async (result) => {
      setDialogOpen(false);
      await queryClient.invalidateQueries({ queryKey: ["lists"] });
      navigate(`/list-results/${result.id}`, { replace: isOnUnsavedGuardEntry() });
    },
    onError: (error) => {
      if (error instanceof DraftLeftBehind)
        void queryClient.invalidateQueries({ queryKey: ["lists"] });
    },
  });

  const error = publish.error;
  // Черновик уже создан: повтор создал бы второй, поэтому ведём в созданный.
  const draft = error instanceof DraftLeftBehind ? error : null;
  const placed = [...layout.groups.values()].some((ids) => ids.length > 0);
  const busy = publish.isPending;
  useUnsavedChangesGuard(placed && !publish.isSuccess && !draft);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || draft) return;
    publish.mutate();
  }

  const errorBlock = error ? (
    <p className="owner-actions__error" role="alert">
      {publishErrorText(error)}
      {draft ? (
        <>
          .{" "}
          <Link to={`/list-results/${draft.resultId}/edit`}>
            {tr("Открыть черновик", "Open draft")}
          </Link>
        </>
      ) : null}
    </p>
  ) : null;

  return (
    <section
      className="arrange-publish"
      aria-label={tr("Свой топ по шаблону", "Your top from the template")}
    >
      {/* Как раскладывать, LayoutEditor объясняет сам; здесь — только про приватность. */}
      {placed ? (
        <p className="arrange-publish__hint">{arrangeHint(template.format, true)}</p>
      ) : null}
      <LayoutEditor
        format={template.format}
        tiers={template.tiers}
        items={template.items}
        layout={layout}
        selectedId={selectedId}
        onSelect={setSelectedId}
        onChange={setLayout}
        disabled={busy}
        showItemTypes={isMixedType(template.typeCode)}
      />
      <div className="arrange-publish__footer">
        <Button
          type="button"
          disabled={busy || Boolean(draft)}
          onClick={() => {
            publish.reset();
            setDialogOpen(true);
          }}
        >
          {tr("Опубликовать", "Publish")}
        </Button>
        {!dialogOpen ? errorBlock : null}
      </div>

      <Modal
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        title={tr("Опубликовать топ", "Publish the top")}
      >
        <form className="arrange-publish__form" onSubmit={submit}>
          <label className="arrange-publish__field">
            {tr("Название", "Title")}
            <Input
              maxLength={TITLE_MAX}
              value={title}
              disabled={busy}
              onChange={(event) => setTitle(event.target.value)}
            />
          </label>
          <fieldset className="owner-actions__radios" disabled={busy}>
            <legend className="owner-actions__legend">
              {tr("Кто увидит", "Who can see it")}
            </legend>
            <label>
              <input
                type="radio"
                name="arrange-visibility"
                checked={visibility === "public"}
                onChange={() => setVisibility("public")}
              />
              <span>{tr("Всем", "Everyone")}</span>
            </label>
            <label>
              <input
                type="radio"
                name="arrange-visibility"
                checked={visibility === "unlisted"}
                onChange={() => setVisibility("unlisted")}
              />
              <span>{tr("По ссылке", "Link only")}</span>
            </label>
          </fieldset>
          {errorBlock}
          <div className="owner-actions__modal-buttons">
            <Button
              type="button"
              variant="secondary"
              disabled={busy}
              onClick={() => setDialogOpen(false)}
            >
              {tr("Отмена", "Cancel")}
            </Button>
            <Button type="submit" disabled={busy || Boolean(draft)}>
              {busy ? tr("Публикуем…", "Publishing…") : tr("Опубликовать", "Publish")}
            </Button>
          </div>
        </form>
      </Modal>
    </section>
  );
}
