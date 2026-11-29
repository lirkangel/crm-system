import { useState } from "react";
import { useTranslation } from "react-i18next";

import { AuthorizedImage } from "@/components/AuthorizedImage";
import { Button } from "@/components/ui/button";

interface Props {
  /** Staff path of the photo (see stayGuestScanPath / preArrivalScanPath). */
  path: string;
  name: string;
}

/** Identity photos load only on request and live in an object URL that dies with the image. */
export function IdPhoto({ path, name }: Props) {
  const { t } = useTranslation();
  const [shown, setShown] = useState(false);
  return (
    <div className="grid gap-2">
      <Button type="button" size="sm" variant="outline" className="w-fit" onClick={() => setShown((s) => !s)}>
        {t(shown ? "hotel.detail.stayGuests.hidePhoto" : "hotel.detail.stayGuests.showPhoto")}
      </Button>
      {shown && (
        <AuthorizedImage
          path={path}
          alt={t("hotel.detail.stayGuests.photoAlt", { name })}
          notFoundText={t("hotel.detail.noPhoto")}
          className="max-h-64 w-fit rounded-md border"
        />
      )}
    </div>
  );
}
