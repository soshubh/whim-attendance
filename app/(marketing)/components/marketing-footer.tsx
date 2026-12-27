import Link from "next/link";
import { LandingAnchor } from "./landing-anchor";

export function MarketingFooter({
  onLandingPage = false,
}: {
  onLandingPage?: boolean;
}) {
  return (
    <footer>
      <span>© {new Date().getFullYear()} WHIM</span>
      {onLandingPage ? (
        <>
          <LandingAnchor href="#how-it-works">How it works</LandingAnchor>
          <LandingAnchor href="#product">Product</LandingAnchor>
        </>
      ) : (
        <>
          <Link href="/#how-it-works">How it works</Link>
          <Link href="/#product">Product</Link>
        </>
      )}
      <Link href="/privacy">Privacy</Link>
      <Link href="/terms">Terms</Link>
      <a href="https://www.instagram.com/shubhforux/">@shubhforux</a>
    </footer>
  );
}
