import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { ApiError } from "@/api/client";
import { describeError, isVersionConflict } from "@/api/errors";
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
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ErrorNotice, StaleDataNotice } from "@/plugins/hotel/ErrorNotice";
import { failedWithoutData } from "@/plugins/hotel/queryState";
import { useCreatePatient, usePatientSearch, useUpdatePatient } from "../hooks";
import type { PatientSearch, PatientView } from "../types";
import { PatientForm } from "./PatientForm";
import {
  EMPTY_PATIENT,
  PATIENT_FIELDS,
  patientFormValue,
  toPatientRequest,
  validatePatient,
  type PatientFormErrors,
  type PatientFormValue,
} from "./patientFormModel";

/** yyyy-MM-dd to dd/MM/yyyy; a plain calendar date, so no time zone is involved. */
const showDate = (d: string) => d.split("-").reverse().join("/");

export function PatientsPage() {
  const { t } = useTranslation();
  const { currentUser } = useCurrentUser();
  const canWrite = hasPermission(currentUser, "dental.patients.write");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [query, setQuery] = useState<PatientSearch | null>(null);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<PatientView | null>(null);
  const patients = usePatientSearch(query ?? {}, query !== null);

  const canSearch = name.trim() !== "" || phone.trim() !== "";
  const search = (e: FormEvent) => {
    e.preventDefault();
    if (!canSearch) return;
    setQuery({
      ...(phone.trim() ? { phone: phone.trim() } : {}),
      ...(name.trim() ? { q: name.trim() } : {}),
    });
  };

  const rows = patients.data ?? [];
  return (
    <div className="grid gap-4 p-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">{t("dental.patients.title")}</h1>
        {canWrite && <Button onClick={() => setCreating(true)}>{t("dental.patients.add")}</Button>}
      </div>
      <form onSubmit={search} className="flex flex-wrap items-end gap-3" role="search">
        <div className="grid gap-1">
          <Label htmlFor="patient-search-name">{t("dental.patients.searchName")}</Label>
          <Input id="patient-search-name" value={name} onChange={(e) => setName(e.target.value)} className="w-64" />
        </div>
        <div className="grid gap-1">
          <Label htmlFor="patient-search-phone">{t("dental.patients.searchPhone")}</Label>
          <Input
            id="patient-search-phone"
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="w-48"
          />
        </div>
        <Button type="submit" disabled={!canSearch}>
          {t("dental.patients.search")}
        </Button>
      </form>
      {query === null ? (
        <p className="text-muted-foreground text-sm">{t("dental.patients.searchHint")}</p>
      ) : (
        <>
          <StaleDataNotice query={patients} />
          {failedWithoutData(patients) ? (
            <ErrorNotice error={patients.error} onReload={() => void patients.refetch()} />
          ) : patients.isLoading ? (
            <div role="status" className="text-muted-foreground text-sm">{t("common.loading")}</div>
          ) : rows.length === 0 ? (
            <p className="text-muted-foreground text-sm">{t("dental.patients.empty")}</p>
          ) : (
            <Table aria-label={t("dental.patients.title")}>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("dental.patients.fullName")}</TableHead>
                  <TableHead>{t("dental.patients.phone")}</TableHead>
                  <TableHead>{t("dental.patients.dateOfBirth")}</TableHead>
                  <TableHead>{t("dental.patients.idNumber")}</TableHead>
                  {canWrite && <TableHead />}
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell className="font-medium">{p.fullName}</TableCell>
                    <TableCell>{p.phone}</TableCell>
                    <TableCell>{showDate(p.dateOfBirth)}</TableCell>
                    <TableCell>{p.idNumber ?? ""}</TableCell>
                    {canWrite && (
                      <TableCell className="text-right">
                        <Button size="sm" variant="outline" onClick={() => setEditing(p)}>
                          {t("common.edit")}
                        </Button>
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </>
      )}
      <Dialog open={creating} onOpenChange={setCreating}>
        {creating && <PatientDialog onClose={() => setCreating(false)} />}
      </Dialog>
      <Dialog open={editing !== null} onOpenChange={(open) => !open && setEditing(null)}>
        {editing && (
          <PatientDialog
            patient={editing}
            onClose={() => setEditing(null)}
            onReload={() => void patients.refetch()}
          />
        )}
      </Dialog>
    </div>
  );
}

interface PatientDialogProps {
  /** Present when editing. */
  patient?: PatientView;
  onClose: () => void;
  /** Refetches the list after a stale-version conflict. */
  onReload?: () => void;
}

function PatientDialog({ patient, onClose, onReload }: PatientDialogProps) {
  const { t } = useTranslation();
  const create = useCreatePatient();
  const update = useUpdatePatient();
  const [value, setValue] = useState<PatientFormValue>(patient ? patientFormValue(patient) : EMPTY_PATIENT);
  const [error, setError] = useState<unknown>(null);
  const [localErrors, setLocalErrors] = useState<PatientFormErrors>({});

  const fieldName = error instanceof ApiError ? error.field : null;
  const serverField = PATIENT_FIELDS.find((f) => f === fieldName);
  const errors: PatientFormErrors = {
    ...(serverField ? { [serverField]: describeError(error, t) } : {}),
    ...localErrors,
  };
  const conflict = isVersionConflict(error);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const errs = validatePatient(value, t("dental.patients.required"));
    setLocalErrors(errs);
    if (Object.keys(errs).length > 0) return;
    setError(null);
    try {
      const body = toPatientRequest(value);
      if (patient) {
        await update.mutateAsync({ patientId: patient.id, body, version: patient.version });
      } else {
        await create.mutateAsync(body);
      }
      toast.success(t(patient ? "dental.patients.updated" : "dental.patients.created"));
      onClose();
    } catch (err) {
      setError(err);
    }
  };

  return (
    <DialogContent aria-describedby={undefined}>
      <DialogHeader>
        <DialogTitle>{t(patient ? "dental.patients.edit" : "dental.patients.add")}</DialogTitle>
      </DialogHeader>
      <form onSubmit={submit} className="grid gap-3" noValidate>
        {error != null && (!serverField || conflict) && (
          <ErrorNotice
            error={error}
            onReload={
              conflict
                ? () => {
                    onReload?.();
                    onClose();
                  }
                : undefined
            }
          />
        )}
        <PatientForm value={value} onChange={setValue} errors={errors} />
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button type="submit" disabled={create.isPending || update.isPending}>
            {t("common.save")}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}
