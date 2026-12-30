import { useMemo } from "react";
import { Link, useParams } from "react-router-dom";
import {
  isMixedType,
  isOwnerView,
  listTypeLabel,
  reportList,
  useTemplateQuery,
} from "@/entities/list";
import { useAuthSession } from "@/features/auth";
import {
  ArrangeAndPublish,
  CreateResultButton,
  OwnerActions,
} from "@/features/manage-list";
import { ReportListControl } from "@/features/report-list";
import { ApiError } from "@/shared/api";
import { usePageMeta } from "@/shared/hooks";
import { truncateMeta, type PageMeta } from "@/shared/lib/pageMeta";
import { UserAvatar, UserName } from "@/shared/ui";
import { formatLabel } from "@/widgets/ListCard";
import { ListBoard } from "@/widgets/ListBoard";
import { TemplateTabs } from "./TemplateTabs";
import "./ListTemplatePage.css";
import { tr } from "@/shared/i18n";

export function ListTemplatePage() {
  const { templateId } = useParams();
  const { profile } = useAuthSession();
  const query = useTemplateQuery(templateId, profile?.id ?? null);
  const template = query.data;

  const pageMeta = useMemo((): PageMeta => {
    const path = `/list-templates/${templateId ?? ""}`;
    if (!template) return { path, title: tr("Шаблон", "Template"), noindex: true };
    return {
      path,
      title: template.title,
      description: truncateMeta(template.description || template.title),
      image: template.coverUrl,
      noindex:
        isOwnerView(template) &&
        (template.status !== "published" || template.visibility === "unlisted"),
    };
  }, [templateId, template]);
  usePageMeta(pageMeta);

  if (query.isLoading) {
    return (
      <section className="list-page screen" aria-busy="true">
        <p className="muted">{tr("Загрузка…", "Loading…")}</p>
      </section>
    );
  }
  if (query.isError || !template) {
    return (
      <section className="list-page screen">
        <h1>
          {query.error instanceof ApiError && query.error.status === 404
            ? tr("Не найдено", "Not found")
            : tr("Ошибка загрузки", "Loading error")}
        </h1>
        <Link to="/lists?tab=templates">{tr("К шаблонам", "Back to templates")}</Link>
      </section>
    );
  }

  const owner = isOwnerView(template);
  const typeLabel = listTypeLabel(template.typeCode);

  return (
    <article className="list-page screen">
      {owner ? (
        <div className="list-page__banners">
          {template.moderation === "hidden" ? (
            <p className="list-page__banner list-page__banner--danger">
              {tr("Скрыто модератором", "Hidden by a moderator")}
            </p>
          ) : null}
          {template.status === "draft" ? (
            <p className="list-page__banner">{tr("Черновик", "Draft")}</p>
          ) : null}
          {template.visibility === "unlisted" ? (
            <p className="list-page__banner">
              {tr("Доступно по ссылке", "Available via link")}
            </p>
          ) : null}
        </div>
      ) : null}
      <header className="list-page__head">
        <p className="list-page__badges">
          <span className="list-page__badge">{formatLabel(template.format)}</span>
          {typeLabel ? <span className="list-page__badge">{typeLabel}</span> : null}
        </p>
        <h1 className="list-page__title">{template.title}</h1>
        <div className="list-page__author-row">
          <Link className="list-page__author" to={`/profiles/${template.author.id}`}>
            <UserAvatar
              className="list-page__avatar"
              label={template.author.username}
              photoUrl={template.author.photoUrl}
              frameUrl={template.author.avatarFrame}
            />
            <UserName nameplate={template.author.nameplate} badge={template.author.badge}>
              {template.author.username}
            </UserName>
          </Link>
          {!owner ? (
            <ReportListControl
              submit={(reason) => reportList("templates", template.id, reason)}
            />
          ) : null}
        </div>
        {template.description ? (
          <p className="list-page__description">{template.description}</p>
        ) : null}
      </header>

      {owner ? <OwnerActions kind="templates" object={template} /> : null}

      <TemplateTabs key={template.id} template={template}>
        {template.canCreateResult && profile ? (
          <ArrangeAndPublish template={template} />
        ) : template.canCreateResult ? (
          <section
            className="list-page__cta"
            aria-label={tr("Свой топ по шаблону", "Your top from the template")}
          >
            <p className="list-page__cta-text">
              {tr(
                "Войдите, чтобы расставить элементы по-своему и опубликовать свой топ.",
                "Sign in to arrange the items your way and publish your own top.",
              )}
            </p>
            <CreateResultButton
              templateId={template.id}
              label={tr("Собрать свой вариант", "Make your own version")}
            />
          </section>
        ) : owner && template.status === "draft" ? (
          <p className="list-page__cta-text">
            {tr(
              "Опубликуйте набор, чтобы расставить его и собрать свой топ.",
              "Publish the set to arrange it and make your own top.",
            )}
          </p>
        ) : null}

        {template.canCreateResult && profile ? null : (
          <ListBoard
            format={template.format}
            tiers={template.tiers}
            items={template.items}
            showItemTypes={isMixedType(template.typeCode)}
          />
        )}
      </TemplateTabs>
    </article>
  );
}
