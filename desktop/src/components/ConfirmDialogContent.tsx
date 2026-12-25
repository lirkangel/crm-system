import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import {
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface Props {
  title: string;
  body: string;
  /** The way out that changes nothing. */
  keepLabel: string;
  onKeep: () => void;
  /** The button that does it, normally a `Button` that is disabled while the write runs. */
  action: ReactNode;
  /** Shown between the question and the buttons: the error of a refused try. */
  children?: ReactNode;
}

/** The inside of an "are you sure?" dialog. Each dialog owns its write, its errors and its action button. */
export function ConfirmDialogContent({ title, body, keepLabel, onKeep, action, children }: Props) {
  return (
    <DialogContent>
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{body}</DialogDescription>
      </DialogHeader>
      {children}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onKeep}>
          {keepLabel}
        </Button>
        {action}
      </DialogFooter>
    </DialogContent>
  );
}
