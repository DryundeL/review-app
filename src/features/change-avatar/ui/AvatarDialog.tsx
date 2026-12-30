import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ULTIMATE_QUERY_KEY } from "@/entities/ultimate";
import { refreshSessionProfile } from "@/features/auth";
import { compressImage, uploadErrorMessage, uploadImage } from "@/features/upload-media";
import { ApiError } from "@/shared/api";
import { tr } from "@/shared/i18n";
import { Button, Modal } from "@/shared/ui";
import { removeAvatar, setAvatar } from "../api/avatarApi";
import { cropSquare, MAX_ZOOM, moveCrop, type CropView } from "../model/crop";
import { useCanChangeAvatar } from "../model/useCanChangeAvatar";
import "./AvatarDialog.css";

/** Limits of the server for an avatar. */
const AVATAR_SIDE = 512;
const AVATAR_BYTES = 102_400;
const START: CropView = { zoom: 1, x: 0.5, y: 0.5 };
const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-0.05, 0],
  ArrowRight: [0.05, 0],
  ArrowUp: [0, -0.05],
  ArrowDown: [0, 0.05],
};

type AvatarDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  hasCustomAvatar?: boolean;
};

export function AvatarDialog({ open, onOpenChange, hasCustomAvatar }: AvatarDialogProps) {
  return (
    <Modal open={open} onOpenChange={onOpenChange} title={tr("Аватарка", "Avatar")}>
      <AvatarForm hasCustomAvatar={hasCustomAvatar} onDone={() => onOpenChange(false)} />
    </Modal>
  );
}

function drawCrop(
  canvas: HTMLCanvasElement,
  image: ImageBitmap,
  view: CropView,
  size: number,
) {
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) return;
  context.imageSmoothingQuality = "high";
  const { sx, sy, side } = cropSquare(image, view);
  context.drawImage(image, sx, sy, side, side, 0, 0, size, size);
}

async function saveAvatar(image: ImageBitmap, view: CropView) {
  const canvas = document.createElement("canvas");
  drawCrop(canvas, image, view, Math.min(AVATAR_SIDE, cropSquare(image, view).side));
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/png"),
  );
  const file = new File([blob ?? ""], "avatar.png", { type: "image/png" });
  const { id } = await uploadImage(await compressImage(file, AVATAR_BYTES, true));
  await setAvatar(id);
}

function AvatarForm({
  hasCustomAvatar,
  onDone,
}: {
  hasCustomAvatar?: boolean;
  onDone: () => void;
}) {
  const queryClient = useQueryClient();
  const canChange = useCanChangeAvatar();
  const zoomId = useId();
  const fileRef = useRef<HTMLInputElement>(null);
  const frameRef = useRef<HTMLCanvasElement>(null);
  const dragRef = useRef({ x: 0, y: 0 });
  const [image, setImage] = useState<ImageBitmap | null>(null);
  const [view, setView] = useState(START);
  const [openError, setOpenError] = useState("");

  useEffect(() => () => image?.close(), [image]);
  useLayoutEffect(() => {
    if (image && frameRef.current) drawCrop(frameRef.current, image, view, AVATAR_SIDE);
  }, [image, view]);

  const change = useMutation({
    mutationFn: (action: () => Promise<void>) => action(),
    onSuccess: () => {
      refreshSessionProfile();
      // The avatar is in almost every list.
      void queryClient.invalidateQueries();
      onDone();
    },
    onError: (error) => {
      if (isUltimateRequired(error))
        void queryClient.invalidateQueries({ queryKey: ULTIMATE_QUERY_KEY });
    },
  });

  async function open(file: File) {
    setOpenError("");
    change.reset();
    try {
      setImage(await createImageBitmap(file, { imageOrientation: "from-image" }));
      setView(START);
    } catch {
      setOpenError(
        tr(
          "Не удалось открыть фото, выберите другое.",
          "Could not open the photo, choose another one.",
        ),
      );
    }
  }

  const needsUltimate = !canChange || isUltimateRequired(change.error);
  const error =
    openError ||
    (change.error && !isUltimateRequired(change.error) ? message(change.error) : "");
  const busy = change.isPending;

  return (
    <div className="avatar-dialog">
      {image ? (
        <>
          <div className="avatar-dialog__photo">
            <canvas
              ref={frameRef}
              className="avatar-dialog__frame"
              tabIndex={0}
              role="application"
              aria-label={tr(
                "Кадр аватарки, двигайте стрелками",
                "Avatar frame, move it with the arrow keys",
              )}
              onPointerDown={(event) => {
                event.currentTarget.setPointerCapture(event.pointerId);
                dragRef.current = { x: event.clientX, y: event.clientY };
              }}
              onPointerMove={(event) => {
                if (busy || !event.currentTarget.hasPointerCapture(event.pointerId))
                  return;
                // Not movementX: iOS reports zero there for touches.
                const from = dragRef.current;
                const to = { x: event.clientX, y: event.clientY };
                dragRef.current = to;
                const { width } = event.currentTarget.getBoundingClientRect();
                setView((current) =>
                  moveCrop(
                    image,
                    current,
                    (from.x - to.x) / width,
                    (from.y - to.y) / width,
                  ),
                );
              }}
              onKeyDown={(event) => {
                const step = ARROWS[event.key];
                if (!step || busy) return;
                event.preventDefault();
                setView((current) => moveCrop(image, current, ...step));
              }}
            />
          </div>
          <p className="avatar-dialog__hint">
            {tr(
              "Двигайте фото, чтобы выбрать кадр",
              "Drag the photo to choose the frame",
            )}
          </p>
          <label className="avatar-dialog__zoom" htmlFor={zoomId}>
            {tr("Увеличение", "Zoom")}
            <input
              id={zoomId}
              type="range"
              min={1}
              max={MAX_ZOOM}
              step={0.01}
              value={view.zoom}
              disabled={busy}
              onChange={(event) => setView({ ...view, zoom: Number(event.target.value) })}
            />
          </label>
        </>
      ) : canChange ? (
        <p className="avatar-dialog__hint">
          {tr(
            "Выберите JPEG, PNG или WebP. Аватарку увидят все.",
            "Choose a JPEG, PNG or WebP. Everyone will see the avatar.",
          )}
        </p>
      ) : null}

      {needsUltimate ? (
        <p className="avatar-dialog__hint" role={change.error ? "alert" : undefined}>
          {tr(
            "Своя аватарка доступна с review-hub ultimate.",
            "Your own avatar is available with review-hub ultimate.",
          )}{" "}
          <Link to="/ultimate">{tr("Подробнее", "Learn more")}</Link>
        </p>
      ) : null}
      {error ? (
        <p className="avatar-dialog__error" role="alert">
          {error}
        </p>
      ) : null}

      <input
        ref={fileRef}
        type="file"
        hidden
        accept="image/jpeg,image/png,image/webp"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void open(file);
        }}
      />
      <div className="avatar-dialog__buttons">
        {canChange || image ? (
          <Button
            variant={image ? "secondary" : "primary"}
            disabled={busy}
            onClick={() => fileRef.current?.click()}
          >
            {image
              ? tr("Другое фото", "Another photo")
              : tr("Выбрать фото", "Choose a photo")}
          </Button>
        ) : null}
        {image ? (
          <Button
            disabled={busy}
            aria-busy={busy}
            onClick={() => change.mutate(() => saveAvatar(image, view))}
          >
            {busy ? tr("Сохраняем…", "Saving…") : tr("Сохранить", "Save")}
          </Button>
        ) : null}
        {hasCustomAvatar ? (
          <Button
            variant="ghost"
            className="avatar-dialog__remove"
            disabled={busy}
            onClick={() => change.mutate(removeAvatar)}
          >
            {tr("Убрать моё фото", "Remove my photo")}
          </Button>
        ) : null}
      </div>
    </div>
  );
}

function isUltimateRequired(error: unknown): boolean {
  return error instanceof ApiError && error.code === "ULTIMATE_REQUIRED";
}

function message(error: unknown): string {
  if (error instanceof ApiError && error.status === 422)
    return tr(
      "Фото не подошло, выберите другое.",
      "This photo does not fit, choose another one.",
    );
  return uploadErrorMessage(error);
}
