"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { navigationItems } from "../data/homeContent";
import { LoadingImage } from "./LoadingImage";

export const SiteHeader = () => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const pathname = usePathname();
  const isCurrentPage = (href: string) =>
    pathname === href || pathname.startsWith(`${href}/`);

  return (
    <header className="siteHeader shell">
      <Link className="brandMark" href="/" aria-label="GNSRL home">
        <LoadingImage priority src="/images/shared/brand/gnsrl-primary-logo.png" alt="GNSRL" />
        <span className="brandNeuronField" aria-hidden="true">
          <svg viewBox="0 0 110 111" role="presentation">
            <defs>
              <filter id="brandNeuronGlow" x="-80%" y="-80%" width="260%" height="260%">
                <feGaussianBlur stdDeviation="3.2" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
              <clipPath id="brandBrainClip">
                <path d="M7 34 C9 14 27 2 54 2 C83 2 101 16 103 39 C104 47 99 55 90 59 C78 65 68 67 58 70 C51 72 45 77 40 84 L32 83 C33 72 28 66 20 61 C11 55 5 46 7 34 Z" />
              </clipPath>
            </defs>
            <g clipPath="url(#brandBrainClip)" filter="url(#brandNeuronGlow)">
              <path className="brandNeuronPath pathOne" pathLength="100" d="M18 38 C29 22 42 52 52 32 S73 19 91 35" />
              <path className="brandNeuronPath pathTwo" pathLength="100" d="M16 49 C31 60 39 26 56 48 S76 61 96 43" />
              <path className="brandNeuronPath pathThree" pathLength="100" d="M29 14 C38 29 60 18 65 38 S75 55 87 62" />
              <path className="brandNeuronPath pathFour" pathLength="100" d="M11 31 C25 39 27 13 44 20 S55 50 71 29 S89 19 101 45" />
              <circle className="brandNeuronSpark sparkOne" cx="18" cy="38" r="3.2" />
              <circle className="brandNeuronSpark sparkTwo" cx="16" cy="49" r="3" />
              <circle className="brandNeuronSpark sparkThree" cx="29" cy="14" r="2.8" />
              <circle className="brandNeuronSpark sparkFour" cx="11" cy="31" r="2.9" />
            </g>
          </svg>
        </span>
      </Link>
      <button
        className="menuButton"
        onClick={() => setIsMenuOpen((currentValue) => !currentValue)}
        aria-expanded={isMenuOpen}
        aria-label="Toggle navigation"
      >
        ☰
      </button>
      <nav className={isMenuOpen ? "navigation open" : "navigation"}>
        {navigationItems.map(({ label, href }) => (
          <a
            className={isCurrentPage(href) ? "active" : undefined}
            href={href}
            key={label}
            aria-current={isCurrentPage(href) ? "page" : undefined}
          >
            {label}
          </a>
        ))}
      </nav>
      <a
        className={`joinLink topJoinLink${isCurrentPage("/join") ? " active" : ""}`}
        href="/join"
        aria-current={isCurrentPage("/join") ? "page" : undefined}
      >
        Join GNSRL
      </a>
    </header>
  );
};
