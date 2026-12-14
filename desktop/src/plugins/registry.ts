import { dentalPlugin } from "@/plugins/dental";
import { hotelPlugin } from "@/plugins/hotel";
import type { DesktopPlugin } from "@/plugins/types";

/** Registered desktop plugins, in nav order. */
export const plugins: DesktopPlugin[] = [hotelPlugin, dentalPlugin];
