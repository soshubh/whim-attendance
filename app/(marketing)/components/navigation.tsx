import Image from "next/image";
import Link from "next/link";
import { LandingAnchor } from "./landing-anchor";

import logoImage from "@/public/brand/FBFLogo-OR.png";
import wordmarkImage from "@/public/brand/wordmark/WordMark.svg";

export function Navigation({
  onLandingPage = false,
  hasUpdates = false,
}: {
  onLandingPage?: boolean;
  hasUpdates?: boolean;
}) {
  return (
    <header>
      <Brand onLandingPage={onLandingPage} />
      <nav aria-label="Main">
        {onLandingPage ? (
          <>
            <LandingAnchor href="#how-it-works">How it works</LandingAnchor>
            <LandingAnchor href="#product">Features</LandingAnchor>
            <LandingAnchor href="#setup">Set up</LandingAnchor>
            {hasUpdates && <LandingAnchor href="#updates">Updates</LandingAnchor>}
            <LandingAnchor href="#faq">FAQ</LandingAnchor>
          </>
        ) : (
          <Link href="/#setup">Set up</Link>
        )}
        <Link href="/get-access">Sign in</Link>
      </nav>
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
