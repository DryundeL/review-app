import { useCallback, useEffect, useRef, useState } from "react";
import { BATTLE_IMAGE_BYTES, compressImage, uploadImage } from "@/features/upload-media";
import type { UploadedImage } from "@/features/upload-media";
import { isAbortError } from "@/shared/api";

type Handlers = {
  onUploaded: (key: string, image: UploadedImage) => void;
  onFailed: (key: string, error: unknown) => void;
};

/** Загрузки фото по вариантам: у каждого не больше одной, новая отменяет прежнюю. */
export function useOptionUploads({ onUploaded, onFailed }: Handlers) {
  const controllers = useRef(new Map<string, AbortController>());
  const [pending, setPending] = useState<ReadonlySet<string>>(new Set());

  useEffect(() => {
    const active = controllers.current;
    return () => active.forEach((controller) => controller.abort());
  }, []);

  const finish = useCallback((key: string) => {
    controllers.current.delete(key);
    setPending((keys) => {
      const next = new Set(keys);
      next.delete(key);
      return next;
    });
  }, []);

  const cancel = useCallback(
    (key: string) => {
      const controller = controllers.current.get(key);
      if (!controller) return;
      controller.abort();
      finish(key);
    },
    [finish],
  );

  async function upload(key: string, file: File) {
    controllers.current.get(key)?.abort();
    const controller = new AbortController();
    const { signal } = controller;
    controllers.current.set(key, controller);
    setPending((keys) => new Set(keys).add(key));
    try {
      const compressed = await compressImage(file, BATTLE_IMAGE_BYTES);
      signal.throwIfAborted();
      const image = await uploadImage(compressed, signal);
      if (!signal.aborted) onUploaded(key, image);
    } catch (error) {
      if (!signal.aborted && !isAbortError(error)) onFailed(key, error);
    } finally {
      // Отменённую загрузку уже сменила другая или убрал cancel.
      if (!signal.aborted) finish(key);
    }
  }

  return { pending, upload, cancel };
}
