import { Badge } from "@/components/ui/badge";
import { Check, FileText, EyeOff } from "lucide-react";

export function LocationStatus({ published, parentLive = true }: { published: boolean; parentLive?: boolean }) {
  const live = published && parentLive;
  return <Badge variant="outline" className={live ? "border-emerald-700/25 bg-emerald-700/10 text-emerald-800" : published ? "border-amber-700/25 bg-amber-700/10 text-amber-800" : "border-slate-500/25 bg-slate-500/10 text-slate-700"}>
    {live ? <Check className="size-3" aria-hidden="true" /> : published ? <EyeOff className="size-3" aria-hidden="true" /> : <FileText className="size-3" aria-hidden="true" />}
    {live ? "Published" : published ? "Hidden with parent" : "Draft"}
  </Badge>;
}
