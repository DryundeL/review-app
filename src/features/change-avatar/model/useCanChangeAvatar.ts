import { useQuery } from "@tanstack/react-query";
import { fetchUltimate, ULTIMATE_QUERY_KEY } from "@/entities/ultimate";

/** False only for a known inactive subscription: otherwise the server decides. */
export function useCanChangeAvatar(): boolean {
  const { data, isError } = useQuery({
    queryKey: ULTIMATE_QUERY_KEY,
    queryFn: ({ signal }) => fetchUltimate(signal),
  });
  return isError || data?.active !== false;
}
