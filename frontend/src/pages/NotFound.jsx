import { Link } from "react-router-dom";
import { useLang } from "@/lib/i18n";
import { HangerIcon } from "@/components/brand/BrandIcons";

export default function NotFound() {
  const { t } = useLang();
  return (
    <div className="relative mx-auto flex min-h-[60vh] max-w-xl flex-col items-center justify-center px-5 py-20 text-center" data-testid="not-found-page">
      <HangerIcon size={44} className="text-[var(--gold-rich)]" />
      <p className="eyebrow mt-4">404</p>
      <h1 className="h-display mt-2 text-4xl text-[var(--wine)]">{t("notFound")}</h1>
      <p className="mt-3 text-[var(--muted)]">{t("notFoundSub")}</p>
      <Link to="/" className="btn-gold mt-8" data-testid="not-found-home-btn">{t("goHome")}</Link>
    </div>
  );
}
