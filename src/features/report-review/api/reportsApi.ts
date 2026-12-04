import { apiClient, ApiError } from "@/shared/api";
import type { ReportReasonsList, ReviewReport } from "../model/types";
import { parseReportReasonsText, parseReviewReportText } from "./parseReports";
import { getLocale, tr } from "@/shared/i18n";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const REASON_CODE = /^[a-z0-9_]{1,64}$/i;

/** Fallback, если GET /report-reasons недоступен. */
export function fallbackReportReasons(): ReportReasonsList {
  return {
    items: [
      { code: "spam", label: tr("Спам", "Spam") },
      { code: "abuse", label: tr("Оскорбления / токсичность", "Abuse / toxicity") },
      { code: "spoiler", label: tr("Спойлеры без предупреждения", "Unmarked spoilers") },
      {
        code: "wrong_title",
        label: tr("Неверный тайтл / обман", "Wrong title / misleading"),
      },
      { code: "illegal", label: tr("Запрещённый контент", "Illegal content") },
      { code: "other", label: tr("Другое", "Other") },
    ],
  };
}

/**
 * Справочник причин на сервере хранится по-русски. Для английского интерфейса
 * подписи известных кодов берём локальные; неизвестные коды — как есть.
 */
export function localizeReportReasons(list: ReportReasonsList): ReportReasonsList {
  if (getLocale() !== "en") return list;
  const local = new Map(
    fallbackReportReasons().items.map((item) => [item.code, item.label]),
  );
  return {
    ...list,
    items: list.items.map((item) => ({
      ...item,
      label: local.get(item.code) ?? item.label,
    })),
  };
}

function assertUuid(value: string): string {
  if (!UUID.test(value)) {
    throw new ApiError(404, "NOT_FOUND", tr("Не найдено.", "Not found."));
  }
  return value;
}

function assertReasonCode(value: string): string {
  const code = value.trim();
  if (!REASON_CODE.test(code)) {
    throw new ApiError(
      422,
      "VALIDATION_ERROR",
      tr("Выберите причину жалобы.", "Choose a reason for the report."),
    );
  }
  return code;
}

export function listReportReasons(signal?: AbortSignal): Promise<ReportReasonsList> {
  return apiClient("/v1/report-reasons", {
    method: "GET",
    auth: false,
    signal,
    parse: parseReportReasonsText,
  });
}

export function createReviewReport(
  reviewId: string,
  reasonCode: string,
  signal?: AbortSignal,
): Promise<ReviewReport> {
  return apiClient(`/v1/reviews/${assertUuid(reviewId)}/reports`, {
    method: "POST",
    body: { reasonCode: assertReasonCode(reasonCode) },
    signal,
    parse: parseReviewReportText,
  });
}
