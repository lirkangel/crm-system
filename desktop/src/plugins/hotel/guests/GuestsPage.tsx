import { useEffect, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { ApiError } from "@/api/client";
import { describeError } from "@/api/errors";
import { hasPermission } from "@/auth/permissions";
import { useCurrentUser } from "@/auth/useCurrentUser";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ErrorNotice, StaleDataNotice } from "../ErrorNotice";
import { failedWithoutData } from "../queryState";
import { useCreateGuestMutation, useGuests } from "../hooks";
import type { GuestRequest } from "../types";
import { GuestForm, type GuestFormErrors } from "./GuestForm";

const SEARCH_DEBOUNCE_MS = 300;
const EMPTY_GUEST: GuestRequest = { fullName: "", phone: "", email: "" };
const GUEST_FIELDS = ["fullName", "phone", "email"] as const;

export function GuestsPage() {
  const { t } = useTranslation();
  const { currentUser } = useCurrentUser();
  const canManage = hasPermission(currentUser, "hotel.guests.manage");
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  const [creating, setCreating] = useState(false);
  const guests = useGuests(q);

  useEffect(() => {
    const id = setTimeout(() => setQ(text.trim()), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(id);
  }, [text]);

  return (
    <div className="grid gap-4 p-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">{t("hotel.guests.title")}</h1>
        {canManage && <Button onClick={() => setCreating(true)}>{t("hotel.guests.add")}</Button>}
      </div>
      <Input
        type="search"
        value={text}
        placeholder={t("hotel.guests.searchPlaceholder")}
        aria-label={t("hotel.guests.search")}
        onChange={(e) => setText(e.target.value)}
        className="max-w-sm"
      />
      <StaleDataNotice query={guests} />
      {failedWithoutData(guests) ? (
        <ErrorNotice error={guests.error} onReload={() => void guests.refetch()} />
      ) : guests.isLoading ? (
        <div role="status" className="text-muted-foreground text-sm">{t("common.loading")}</div>
      ) : (guests.data ?? []).length === 0 ? (
        <p className="text-muted-foreground text-sm">{t("hotel.guests.empty")}</p>
      ) : (
        <Table aria-label={t("hotel.guests.title")}>
          <TableHeader>
            <TableRow>
              <TableHead>{t("hotel.guests.fullName")}</TableHead>
              <TableHead>{t("hotel.guests.phone")}</TableHead>
              <TableHead>{t("hotel.guests.email")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {(guests.data ?? []).map((g) => (
              <TableRow key={g.id}>
                <TableCell className="font-medium">{g.fullName}</TableCell>
                <TableCell>{g.phone}</TableCell>
                <TableCell>{g.email ?? "—"}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <Dialog open={creating} onOpenChange={setCreating}>
        {creating && <CreateGuestForm onClose={() => setCreating(false)} />}
      </Dialog>
    </div>
  );
}

function CreateGuestForm({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const create = useCreateGuestMutation();
  const [value, setValue] = useState<GuestRequest>(EMPTY_GUEST);
  const [error, setError] = useState<unknown>(null);
  const [localErrors, setLocalErrors] = useState<GuestFormErrors>({});

  const fieldName = error instanceof ApiError ? error.field : null;
  const serverField = GUEST_FIELDS.find((f) => f === fieldName);
  const errors: GuestFormErrors = {
    ...(serverField ? { [serverField]: describeError(error, t) } : {}),
    ...localErrors,
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const errs: GuestFormErrors = {};
    if (!value.fullName.trim()) errs.fullName = t("hotel.guests.required");
    if (!value.phone.trim()) errs.phone = t("hotel.guests.required");
    setLocalErrors(errs);
    if (Object.keys(errs).length > 0) return;
    setError(null);
    try {
      await create.mutateAsync({
        fullName: value.fullName.trim(),
        phone: value.phone.trim(),
        email: value.email?.trim() ? value.email.trim() : null,
      });
      toast.success(t("hotel.guests.created"));
      onClose();
    } catch (err) {
      setError(err);
    }
  };

  return (
    <DialogContent aria-describedby={undefined}>
      <DialogHeader>
        <DialogTitle>{t("hotel.guests.add")}</DialogTitle>
      </DialogHeader>
      <form onSubmit={submit} className="grid gap-3" noValidate>
        {error != null && !serverField && <ErrorNotice error={error} />}
        <GuestForm value={value} onChange={setValue} errors={errors} />
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button type="submit" disabled={create.isPending}>
            {t("common.save")}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}
