import {useQuery} from "@tanstack/react-query";
import {apiClient} from "@/lib/api/client";
export function RetainedDebtBadge({date}:{date:string}){return usePurgedMonths().data?.includes(date.slice(0,7))?"محتفظ بها لوجود مديونية":null;}
export function usePurgedMonths(){
  return useQuery({queryKey:["purged-months"],queryFn:async()=>(await apiClient.get<string[]>("/api/v1/closings/monthly/record/purged-months")).data});
}
