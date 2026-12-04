import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { reportList, type ListKind } from "@/entities/list";
import { useAuthSession } from "@/features/auth";
import {
  fallbackReportReasons,
  listReportReasons,
  localizeReportReasons,
} from "@/features/report-review";
import { ApiError } from "@/shared/api";
import { Button, Modal } from "@/shared/ui";
import "./ReportListControl.css";
import { tr } from "@/shared/i18n";

type ReportListControlProps = {
  kind: ListKind;
  id: string;
};

/** Кнопка-треугольник и диалог жалобы. */
export function ReportListControl({ kind, id }: ReportListControlProps) {
  const [open, setOpen] = useState(false);
  const [forbidden, setForbidden] = useState(false);
  if (forbidden) return null;
  return (
    <>
      <button
        type="button"
        className="report-list__trigger"
        aria-label={tr("Пожаловаться", "Report")}
        onClick={() => setOpen(true)}
      >
        <WarningTriangleIcon />
      </button>
      <ReportListDialog
        kind={kind}
        id={id}
        open={open}
        onOpenChange={setOpen}
        onForbidden={() => setForbidden(true)}
      />
    </>
  );
}

type ReportListDialogProps = ReportListControlProps & {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** 403: жаловаться нельзя (например, свой объект). */
  onForbidden?: () => void;
};

/** Диалог жалобы без своей кнопки: открывается откуда угодно, например из меню «⋯». */
export function ReportListDialog({
  kind,
  id,
  open,
  onOpenChange,
  onForbidden,
}: ReportListDialogProps) {
  const { profile } = useAuthSession();
  const setOpen = onOpenChange;
  const [reasonCode, setReasonCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [alreadyReported, setAlreadyReported] = useState(false);

  const reasonsQuery = useQuery({
    queryKey: ["report-reasons"],
    queryFn: ({ signal }) => listReportReasons(signal),
    enabled: open && Boolean(profile),
    staleTime: 60_000,
    retry: false,
  });

  const reasons = useMemo(
    () =>
      reasonsQuery.data?.items.length
        ? localizeReportReasons(reasonsQuery.data).items
        : fallbackReportReasons().items,
    [reasonsQuery.data],
  );

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (!reasonCode && reasons[0]) setReasonCode(reasons[0].code);
  }, [open, reasonCode, reasons]);

  const reportMutation = useMutation({
    mutationFn: () => reportList(kind, id, reasonCode),
    onSuccess: () => {
      setAlreadyReported(true);
      setError(null);
      setOpen(false);
    },
    onError: (err) => {
      if (
        err instanceof ApiError &&
        err.status === 409 &&
        err.code === "ALREADY_REPORTED"
      ) {
        setAlreadyReported(true);
        setError(null);
        return;
      }
      if (err instanceof ApiError && err.status === 403) {
        setOpen(false);
        onForbidden?.();
        return;
      }
      setError(
        err instanceof ApiError
          ? err.message
          : tr("Не удалось отправить жалобу", "Could not send the report"),
      );
    },
  });

  return (
    <Modal open={open} onOpenChange={setOpen} title={tr("Пожаловаться", "Report")}>
      {!profile ? (
        <>
          <p className="report-list__hint">
            {tr("Войдите, чтобы отправить жалобу.", "Sign in to send a report.")}
          </p>
          <Button asChild>
            <Link to="/profile">{tr("Войти", "Sign in")}</Link>
          </Button>
        </>
      ) : alreadyReported ? (
        <>
          <p className="report-list__hint" role="status">
            {tr("Жалоба уже отправлена", "The report has already been sent")}
          </p>
          <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
            {tr("Понятно", "Got it")}
          </Button>
        </>
      ) : (
        <>
          <p className="report-list__hint">
            {tr(
              "Выберите причину. Жалоба анонимна для автора.",
              "Choose a reason. The author will not see who reported it.",
            )}
          </p>
          <label className="report-list__select">
            <span className="sr-only">{tr("Причина жалобы", "Report reason")}</span>
            <select
              value={reasonCode}
              aria-label={tr("Причина жалобы", "Report reason")}
              disabled={reportMutation.isPending}
              onChange={(event) => {
                setReasonCode(event.target.value);
                setError(null);
              }}
            >
              {reasons.map((item) => (
                <option key={item.code} value={item.code}>
                  {item.label}
                </option>
              ))}
            </select>
            <span className="report-list__select-face" aria-hidden>
              {reasons.find((item) => item.code === reasonCode)?.label ??
                tr("Выберите причину", "Choose a reason")}
            </span>
          </label>
          {error ? (
            <p className="report-list__error" role="alert">
              {error}
            </p>
          ) : null}
          <div className="report-list__actions">
            <Button
              type="button"
              variant="secondary"
              disabled={reportMutation.isPending}
              onClick={() => setOpen(false)}
            >
              {tr("Отмена", "Cancel")}
            </Button>
            <Button
              type="button"
              disabled={reportMutation.isPending || !reasonCode}
              onClick={() => reportMutation.mutate()}
            >
              {tr("Отправить", "Send")}
            </Button>
          </div>
        </>
      )}
    </Modal>
  );
}

function WarningTriangleIcon() {
  return (
    <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden focusable="false">
      <path
        d="M10 2.4 18.2 16.6H1.8L10 2.4Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path
        d="M10 7.4v4.2"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <circle cx="10" cy="14.2" r="1" fill="currentColor" />
    </svg>
  );
}
