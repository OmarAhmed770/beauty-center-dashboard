import { useQuery } from "@tanstack/react-query";
import { requestInitialSetupStatus } from "@/lib/api/auth";

export function useOfflinePassword() {
  return useQuery({ queryKey: ["setup", "status"], queryFn: requestInitialSetupStatus, retry: false }).data?.offlinePassword === true;
}
