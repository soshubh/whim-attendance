import Image from "next/image";
import Link from "next/link";
import { LandingAnchor } from "./landing-anchor";

import logoImage from "@/public/brand/FBFLogo-OR.png";
import wordmarkImage from "@/public/brand/wordmark/WordMark.svg";
import { Button } from "@/components/ui/button";

export function Navigation() {
  return (
    <header className="marketing-topbar">
      <Brand />

      <div className="marketing-topbar-actions">
        <Button asChild variant="primary" className="marketing-topbar-cta">
          <Link href="/get-access">Start free</Link>
        </Button>
      </div>
    </header>
  );
}

export function Brand({ onLandingPage = false }: { onLandingPage?: boolean }) {
  const props = { className: "marketing-brand", "aria-label": "WHIM home" };
  const artwork = (
    <>
      <span className="marketing-brand-icon-wrap" aria-hidden="true">
        <Image src={logoImage} alt="WHIM logo" fill sizes="30px" priority />
      </span>
      <span className="marketing-brand-wordmark-wrap" aria-hidden="true">
        <Image
          src={wordmarkImage}
          alt="WHIM"
          fill
          sizes="(max-width: 720px) 72px, 96px"
          priority
        />
      </span>
    </>
  );

  return onLandingPage ? (
    <LandingAnchor href="#top" {...props}>
      {artwork}
    </LandingAnchor>
  ) : (
    <Link href="/" {...props}>
      {artwork}
    </Link>
  );
}
