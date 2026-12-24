import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { useApi } from "@/api/ApiProvider";
import { ApiError } from "@/api/client";
import { describeError } from "@/api/errors";

interface AuthorizedImageProps {
  path: string;
  alt: string;
  className?: string;
  /** Shown instead of the error when the server answers 404 (nothing stored). */
  notFoundText?: string;
}

/**
 * Shows an image that needs the bearer token. The bytes live only in an object
 * URL, revoked when the image unmounts or `path` changes: never persisted.
 * One download per showing: the dental server audits every photo view, so nothing
 * else (the language, a token refresh) may trigger another.
 */
export function AuthorizedImage({ path, alt, className, notFoundText }: AuthorizedImageProps) {
  const api = useApi();
  const { t } = useTranslation();
  // Keyed by path so a stale result is never shown for a new path.
  const [state, setState] = useState<{ path: string; src?: string; error?: unknown } | null>(null);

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
        if (!cancelled) setState({ path, error: err });
      });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [api, path]);

  const current = state?.path === path ? state : null;
  const src = current?.src;
  const error = current?.error;
  if (error instanceof ApiError && error.status === 404 && notFoundText) {
    return (
      <p role="status" className={className}>
        {notFoundText}
      </p>
    );
  }

  if (error !== undefined) {
    return (
      <p role="alert" className={className}>
        {t("common.imageLoadFailed")}: {describeError(error, t)}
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
