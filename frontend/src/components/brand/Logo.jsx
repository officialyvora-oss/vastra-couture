import { Link } from "react-router-dom";
import { LOGO_URL } from "@/lib/api";
import { useLang } from "@/lib/i18n";

export const Logo = ({ compact = false }) => {
  const { t } = useLang();
  return (
    <Link to="/" className="group flex flex-col items-center leading-none" aria-label="Vastra Couture — home" data-testid="header-logo-link">
      <span className={`block overflow-hidden ${compact ? "h-[46px] w-[88px]" : "h-[54px] w-[104px]"}`}>
        <img src={LOGO_URL} alt="वस्त्र Vastra Couture logo" width="1600" height="1600"
          className="h-full w-full object-cover mix-blend-multiply" style={{ objectPosition: "50% 44%" }} />
      </span>
      <span className="mt-0.5 whitespace-nowrap text-[11px] italic text-[var(--gold-deep)] h-sub" data-testid="header-tagline">
        {t("tagline")}
      </span>
    </Link>
  );
};
