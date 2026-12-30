import { useQuery } from "@tanstack/react-query";
import { fetchUltimate, ULTIMATE_QUERY_KEY } from "@/entities/ultimate";
import { useAuthSession } from "@/features/auth";

/** True only for a known inactive subscription: otherwise the server decides. */
export function useWithoutUltimate(): boolean {
  const { phase } = useAuthSession();
  const { data, isError } = useQuery({
    queryKey: ULTIMATE_QUERY_KEY,
    queryFn: ({ signal }) => fetchUltimate(signal),
    enabled: phase === "authenticated",
    // A subscription bought in another tab must lift the limits without a reload.
    refetchOnWindowFocus: "always",
  });
  return !isError && data?.active === false;
}
