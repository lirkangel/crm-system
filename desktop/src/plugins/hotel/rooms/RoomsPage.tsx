import { useState } from "react";
import { useTranslation } from "react-i18next";

import { hasPermission } from "@/auth/permissions";
import { useCurrentUser } from "@/auth/useCurrentUser";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatVnd } from "@/lib/format/currency";
import { ErrorNotice, StaleDataNotice } from "../ErrorNotice";
import { failedWithoutData } from "../queryState";
import { useRooms, useRoomTypes } from "../hooks";
import type { RoomTypeView, RoomView } from "../types";
import { RoomDialog } from "./RoomDialog";
import { RoomTypeDialog } from "./RoomTypeDialog";
import { roomTypeName } from "./roomTypeName";

export function RoomsPage() {
  const { t, i18n } = useTranslation();
  const { currentUser } = useCurrentUser();
  const canManage = hasPermission(currentUser, "hotel.rooms.manage");
  const types = useRoomTypes();
  const rooms = useRooms();
  const [typeDialog, setTypeDialog] = useState<{ open: boolean; item?: RoomTypeView }>({ open: false });
  const [roomDialog, setRoomDialog] = useState<{ open: boolean; item?: RoomView }>({ open: false });

  const reload = () => {
    void types.refetch();
    void rooms.refetch();
  };
  const typeById = new Map((types.data ?? []).map((rt) => [rt.id, rt]));

  return (
    <div className="grid gap-8 p-6">
      <section className="grid gap-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">{t("hotel.rooms.typesTitle")}</h2>
          {canManage && (
            <Button size="sm" onClick={() => setTypeDialog({ open: true })}>
              {t("hotel.rooms.addType")}
            </Button>
          )}
        </div>
        <StaleDataNotice query={types} />
        {failedWithoutData(types) ? (
          <ErrorNotice error={types.error} onReload={reload} />
        ) : types.isLoading ? (
          <div role="status" className="text-muted-foreground text-sm">{t("common.loading")}</div>
        ) : (types.data ?? []).length === 0 ? (
          <p className="text-muted-foreground text-sm">{t("hotel.rooms.noTypes")}</p>
        ) : (
          <Table aria-label={t("hotel.rooms.typesTitle")}>
            <TableHeader>
              <TableRow>
                <TableHead>{t("hotel.rooms.name")}</TableHead>
                <TableHead>{t("hotel.rooms.capacity")}</TableHead>
                <TableHead>{t("hotel.rooms.nightlyRate")}</TableHead>
                <TableHead>{t("hotel.rooms.status")}</TableHead>
                {canManage && <TableHead />}
              </TableRow>
            </TableHeader>
            <TableBody>
              {(types.data ?? []).map((rt) => (
                <TableRow key={rt.id}>
                  <TableCell className="font-medium">{roomTypeName(rt, i18n.language)}</TableCell>
                  <TableCell>{rt.maxGuests}</TableCell>
                  <TableCell>{formatVnd(rt.nightlyRateGrossVnd)}</TableCell>
                  <TableCell>
                    <Badge variant={rt.active ? "default" : "secondary"}>
                      {t(rt.active ? "hotel.rooms.active" : "hotel.rooms.inactive")}
                    </Badge>
                  </TableCell>
                  {canManage && (
                    <TableCell className="text-right">
                      <Button size="sm" variant="outline" onClick={() => setTypeDialog({ open: true, item: rt })}>
                        {t("common.edit")}
                      </Button>
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>

      <section className="grid gap-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">{t("hotel.rooms.roomsTitle")}</h2>
          {canManage && (
            <Button size="sm" onClick={() => setRoomDialog({ open: true })} disabled={(types.data ?? []).length === 0}>
              {t("hotel.rooms.addRoom")}
            </Button>
          )}
        </div>
        <StaleDataNotice query={rooms} />
        {failedWithoutData(rooms) ? (
          <ErrorNotice error={rooms.error} onReload={reload} />
        ) : rooms.isLoading ? (
          <div role="status" className="text-muted-foreground text-sm">{t("common.loading")}</div>
        ) : (rooms.data ?? []).length === 0 ? (
          <p className="text-muted-foreground text-sm">{t("hotel.rooms.noRooms")}</p>
        ) : (
          <Table aria-label={t("hotel.rooms.roomsTitle")}>
            <TableHeader>
              <TableRow>
                <TableHead>{t("hotel.rooms.number")}</TableHead>
                <TableHead>{t("hotel.rooms.type")}</TableHead>
                <TableHead>{t("hotel.rooms.floor")}</TableHead>
                <TableHead>{t("hotel.rooms.status")}</TableHead>
                {canManage && <TableHead />}
              </TableRow>
            </TableHeader>
            <TableBody>
              {(rooms.data ?? []).map((room) => {
                const rt = typeById.get(room.roomTypeId);
                return (
                  <TableRow key={room.id}>
                    <TableCell className="font-medium">{room.number}</TableCell>
                    <TableCell>{rt ? roomTypeName(rt, i18n.language) : "—"}</TableCell>
                    <TableCell>{room.floor ?? "—"}</TableCell>
                    <TableCell>
                      <Badge variant={room.inService ? "default" : "secondary"}>
                        {t(room.inService ? "hotel.rooms.inService" : "hotel.rooms.outOfService")}
                      </Badge>
                    </TableCell>
                    {canManage && (
                      <TableCell className="text-right">
                        <Button size="sm" variant="outline" onClick={() => setRoomDialog({ open: true, item: room })}>
                          {t("common.edit")}
                        </Button>
                      </TableCell>
                    )}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </section>

      <RoomTypeDialog
        open={typeDialog.open}
        roomType={typeDialog.item}
        onOpenChange={(open) => setTypeDialog((s) => ({ ...s, open }))}
        onReload={reload}
      />
      <RoomDialog
        open={roomDialog.open}
        room={roomDialog.item}
        roomTypes={types.data ?? []}
        onOpenChange={(open) => setRoomDialog((s) => ({ ...s, open }))}
        onReload={reload}
      />
    </div>
  );
}
