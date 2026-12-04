import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import {
  formatHint,
  MIXED_TYPE_CODE,
  mixedTypeLabel,
  createTemplate,
  type Format,
} from "@/entities/list";
import { fetchReviewTypes, reviewTypeLabel } from "@/entities/settings";
import { ApiError } from "@/shared/api";
import { Button, Input, Modal } from "@/shared/ui";
import { formatLabel } from "@/widgets/ListCard";
import { tr } from "@/shared/i18n";

const FORMATS: Format[] = ["tiers", "ranked", "collection"];
const TITLE_MAX = 150;

function errorText(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 422 && error.code === "QUOTA_EXCEEDED") {
      return tr("Достигнут лимит: 50 шаблонов", "Limit reached: 50 templates");
    }
    return error.message;
  }
  return tr("Не удалось создать шаблон.", "Could not create the template.");
}

export function CreateTemplateModal({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [typeCode, setTypeCode] = useState("");
  const [format, setFormat] = useState<Format>("tiers");
  const [title, setTitle] = useState("");

  const typesQuery = useQuery({
    queryKey: ["review-types"],
    queryFn: ({ signal }) => fetchReviewTypes(signal),
    staleTime: 5 * 60 * 1000,
    enabled: open,
  });
  const types = typesQuery.data ?? [];
  const selectedType = typeCode || types[0]?.code || "";

  const mutation = useMutation({
    mutationFn: () =>
      createTemplate({
        typeCode: selectedType,
        format,
        title: title.trim() || undefined,
      }),
    onSuccess: async (template) => {
      await queryClient.invalidateQueries({ queryKey: ["lists"] });
      onOpenChange(false);
      navigate(`/list-templates/${template.id}/edit`);
    },
  });

  function handleOpenChange(next: boolean) {
    if (!next) mutation.reset();
    onOpenChange(next);
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!selectedType || mutation.isPending) return;
    mutation.mutate();
  }

  return (
    <Modal
      open={open}
      onOpenChange={handleOpenChange}
      title={tr("Свой набор", "Your own set")}
    >
      <form className="my-lists-page__form" onSubmit={handleSubmit}>
        <p className="my-lists-page__intro">
          {tr(
            "Соберите произведения, затем расставьте их — получится ваш топ. По набору смогут собрать свой и другие.",
            "Collect titles, then arrange them — that's your top. Others can make their own from the same set.",
          )}
        </p>
        <label className="my-lists-page__field">
          {tr("Тип произведения", "Media type")}
          <select
            className="my-lists-page__select"
            value={selectedType}
            onChange={(event) => setTypeCode(event.target.value)}
            disabled={types.length === 0}
          >
            {types.map((item) => (
              <option key={item.code} value={item.code}>
                {reviewTypeLabel(item)}
              </option>
            ))}
            <option value={MIXED_TYPE_CODE}>
              {mixedTypeLabel()} —{" "}
              {tr("любые типы вперемешку", "any types mixed together")}
            </option>
          </select>
        </label>

        <fieldset className="my-lists-page__field my-lists-page__formats">
          <legend>{tr("Формат", "Format")}</legend>
          {FORMATS.map((item) => (
            <label key={item} className="my-lists-page__radio">
              <input
                type="radio"
                name="template-format"
                value={item}
                checked={format === item}
                onChange={() => setFormat(item)}
              />
              <span>
                {formatLabel(item)}
                <span className="my-lists-page__format-hint">{formatHint(item)}</span>
              </span>
            </label>
          ))}
        </fieldset>

        <label className="my-lists-page__field">
          {tr("Название (необязательно)", "Title (optional)")}
          <Input
            maxLength={TITLE_MAX}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
          />
        </label>

        {typesQuery.isError ? (
          <p className="my-lists-page__error" role="alert">
            {tr("Не удалось загрузить типы.", "Could not load types.")}
          </p>
        ) : null}
        {mutation.isError ? (
          <p className="my-lists-page__error" role="alert">
            {errorText(mutation.error)}
          </p>
        ) : null}

        <Button type="submit" disabled={mutation.isPending || !selectedType}>
          {mutation.isPending ? tr("Создаём…", "Creating…") : tr("Создать", "Create")}
        </Button>
      </form>
    </Modal>
  );
}
