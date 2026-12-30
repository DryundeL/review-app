import { useQuery } from "@tanstack/react-query";
import { fetchUltimate, ULTIMATE_QUERY_KEY } from "@/entities/ultimate";
import { useAuthSession } from "@/features/auth";

/** The signed-in person without a subscription; null for guests, subscribers and until it is known. */
export function useUltimatePromo() {
  const { profile } = useAuthSession();
  const { data } = useQuery({
    queryKey: ULTIMATE_QUERY_KEY,
    queryFn: ({ signal }) => fetchUltimate(signal),
    enabled: profile !== null,
    staleTime: 5 * 60_000,
  });
  return data?.active === false ? profile : null;
}
