import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { useApi } from "@/api/ApiProvider";
import { describeError } from "@/api/errors";

interface AuthorizedImageProps {
  path: string;
  alt: string;
  className?: string;
}

/**
 * Shows an image that needs the bearer token. The bytes live only in an object
 * URL, revoked when the image unmounts or `path` changes: never persisted.
 */
export function AuthorizedImage({ path, alt, className }: AuthorizedImageProps) {
  const api = useApi();
  const { t } = useTranslation();
  // Keyed by path so a stale result is never shown for a new path.
  const [state, setState] = useState<{ path: string; src?: string; error?: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    let url: string | null = null;
    api
      .blob(path)
      .then((blob) => {
        if (cancelled) return;
        url = URL.createObjectURL(blob);
        setState({ path, src: url });
      })
      .catch((err: unknown) => {
        if (!cancelled) setState({ path, error: describeError(err, t) });
      });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [api, path, t]);

  const current = state?.path === path ? state : null;
  const src = current?.src;
  const error = current?.error;

  if (error) {
    return (
      <p role="alert" className={className}>
        {t("common.imageLoadFailed")}: {error}
      </p>
    );
  }
  if (!src) {
    return (
      <div role="status" aria-label={t("common.loading")} className={className}>
        {t("common.loading")}
      </div>
    );
  }
  return <img src={src} alt={alt} className={className} />;
}
