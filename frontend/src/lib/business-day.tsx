import { createContext, useContext, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api/client";
import { ErrorState } from "@/components/shared/error-state";
import { LoadingState } from "@/components/shared/loading-state";

const DateContext = createContext("");
export function useBusinessDate() { return useContext(DateContext); }

export function BusinessDayProvider({ children }: { children: ReactNode }) {
  const query = useQuery({
    queryKey: ["business-day"],
    queryFn: async () => (await apiClient.get<{ date: string; refreshInMillis: number }>("/api/v1/business-day")).data,
    refetchOnWindowFocus: "always",
    refetchInterval: q => q.state.data ? Math.max(250, Math.min(60_000, q.state.data.refreshInMillis)) : 5_000,
  });
  if (query.isPending) return <LoadingState />;
  if (!query.data) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  return <DateContext.Provider value={query.data.date}>{children}</DateContext.Provider>;
}
