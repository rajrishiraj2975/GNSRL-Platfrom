/**
 * Approved v3.4.0 interface values, exposed without applying or changing them.
 * Sources: app/styles/release-standards.css and docs/UI-STANDARDS.md.
 */
export const fontFamily = {
  display: '"Manrope Variable", Manrope, Inter, sans-serif',
  body: '"Inter Variable", Inter, "Segoe UI", sans-serif',
} as const;

export const fontSize = {
  12: "12px",
  13: "13px",
  14: "14px",
  15: "15px",
  16: "16px",
  18: "18px",
  20: "20px",
  24: "24px",
  32: "32px",
  36: "36px",
  48: "48px",
} as const;

export const typography = {
  heroHeadline: {
    fontFamily: fontFamily.display,
    desktopSize: fontSize[48],
    mobileSize: fontSize[36],
    supportedWeights: [600, 700],
    lineHeight: 1.08,
  },
  sectionHeading: {
    fontFamily: fontFamily.display,
    desktopSize: fontSize[36],
    mobileSize: fontSize[32],
    supportedWeights: [550, 650],
    lineHeight: 1.15,
  },
  navigationAndButton: {
    fontFamily: fontFamily.display,
    desktopSize: fontSize[16],
    mobileSize: fontSize[15],
    fontWeight: 600,
    lineHeight: 1.2,
  },
  body: {
    fontFamily: fontFamily.body,
    desktopSize: fontSize[16],
    mobileSize: fontSize[15],
    fontWeight: 400,
    lineHeight: 1.65,
  },
  contentHeading: {
    fontFamily: fontFamily.display,
    desktopSize: fontSize[24],
    mobileSize: fontSize[20],
    fontWeight: 600,
    lineHeight: 1.3,
  },
  contentSubheading: {
    fontFamily: fontFamily.display,
    desktopSize: fontSize[20],
    mobileSize: fontSize[18],
    fontWeight: 600,
    lineHeight: 1.35,
  },
  cardTitle: {
    fontFamily: fontFamily.display,
    desktopSize: fontSize[20],
    mobileSize: fontSize[18],
    fontWeight: 600,
    lineHeight: 1.3,
  },
  cardDescription: {
    fontFamily: fontFamily.body,
    desktopSize: fontSize[15],
    mobileSize: fontSize[15],
    supportedWeights: [400, 500],
    lineHeight: 1.6,
  },
  eyebrow: {
    fontFamily: fontFamily.body,
    desktopSize: fontSize[14],
    mobileSize: fontSize[13],
    fontWeight: 700,
    lineHeight: 1.2,
  },
  linkAndAction: {
    fontFamily: fontFamily.display,
    desktopSize: fontSize[14],
    mobileSize: fontSize[14],
    fontWeight: 600,
    lineHeight: 1.3,
  },
} as const;

export const color = {
  eyebrow: "#ffb24a",
  ink: "#071731",
  muted: "#536079",
  dark: "#00152d",
  darkText: "#ffffff",
  darkMuted: "#d9e5f4",
} as const;

export const layout = {
  contentMaxWidth: "1180px",
  tabletGutter: "24px",
  mobileGutter: "16px",
  adminControlHeight: "42px",
  adminCompactActionSize: "34px",
  adminControlRadius: "7px",
} as const;
