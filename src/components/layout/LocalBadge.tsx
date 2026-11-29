"use client";

import { Badge } from "@/components/ui/badge";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

export function LocalBadge() {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Badge variant="outline" className="cursor-default border-border text-muted-foreground">
          Local-first
        </Badge>
      </TooltipTrigger>
      <TooltipContent>
        The model, the compiler and your progress stay on this device. Only your identity and synced
        progress reach the server.
      </TooltipContent>
    </Tooltip>
  );
}
