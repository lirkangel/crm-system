import type { RoomTypeView } from "../types";

/** Localised room type name, falling back to Vietnamese, any name, then the code. */
export function roomTypeName(rt: Pick<RoomTypeView, "code" | "nameI18n">, lang: string): string {
  const short = lang.split("-")[0];
  return rt.nameI18n[short] ?? rt.nameI18n.vi ?? Object.values(rt.nameI18n)[0] ?? rt.code;
}
