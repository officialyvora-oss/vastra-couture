import { Link } from "react-router-dom";
import { useLang } from "@/lib/i18n";

export const LOGO_GOLD = "/logo-gold.png";

export const Logo = ({ compact = false }) => {
  const { t } = useLang();
  return (
    <Link to="/" className="group flex flex-col items-center leading-none" aria-label="Vastra Couture — home" data-testid="header-logo-link">
      <img src={LOGO_GOLD} alt="वस्त्र Vastra Couture logo" width="520" height="378"
        className={compact ? "h-[44px] w-auto" : "h-[50px] w-auto"} />
      <span className="tagline mt-1 whitespace-nowrap text-[13px]" data-testid="header-tagline">{t("tagline")}</span>
    </Link>
  );
};
