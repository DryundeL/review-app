import { apiClient } from "@/shared/api";

export function setAvatar(imageId: string): Promise<void> {
  return apiClient("/v1/profile/avatar", {
    method: "PUT",
    body: { imageId },
    parse: () => undefined,
  });
}

export function removeAvatar(): Promise<void> {
  return apiClient("/v1/profile/avatar", { method: "DELETE", parse: () => undefined });
}
