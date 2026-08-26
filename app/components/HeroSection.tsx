import { SiteHeader } from "./SiteHeader";
import { homeImages } from "../data/imageAssets";
import { ResponsiveImage } from "./ResponsiveImage";

const neuronFirings = [
  { x: 640, y: 290, scale: 0.75, delay: 0, tone: "blue", rotation: -18 },
  { x: 690, y: 185, scale: 0.62, delay: 0.65, tone: "gold", rotation: 12 },
  { x: 735, y: 350, scale: 0.7, delay: 1.3, tone: "blue", rotation: 32 },
  { x: 770, y: 118, scale: 0.68, delay: 1.95, tone: "gold", rotation: -28 },
  { x: 795, y: 252, scale: 0.72, delay: 0.35, tone: "gold", rotation: 18 },
  { x: 845, y: 175, scale: 0.65, delay: 1, tone: "blue", rotation: -10 },
  { x: 855, y: 330, scale: 0.78, delay: 1.65, tone: "gold", rotation: 24 },
  { x: 910, y: 110, scale: 0.66, delay: 2.3, tone: "blue", rotation: -22 },
  { x: 925, y: 235, scale: 0.74, delay: 0.2, tone: "gold", rotation: 15 },
  { x: 960, y: 360, scale: 0.72, delay: 0.85, tone: "blue", rotation: -34 },
  { x: 1000, y: 160, scale: 0.68, delay: 1.5, tone: "gold", rotation: 28 },
  { x: 1040, y: 285, scale: 0.76, delay: 2.15, tone: "blue", rotation: -12 },
];

export const HeroSection = () => (
  <section className="heroSection">
    <ResponsiveImage
      priority
      asset={homeImages.hero}
      className="heroImage"
      sizes="100vw"
      alt=""
    />
    <svg
      className="heroSignals"
      viewBox="0 0 1672 941"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <defs>
        <radialGradient id="heroBrainMaskGradient">
          <stop offset="0" stopColor="#fff" />
          <stop offset="0.62" stopColor="#fff" stopOpacity="0.96" />
          <stop offset="0.88" stopColor="#fff" stopOpacity="0.28" />
          <stop offset="1" stopColor="#000" />
        </radialGradient>
        <mask
          id="heroBrainMask"
          maskUnits="userSpaceOnUse"
          x="-32"
          y="-32"
          width="1736"
          height="1005"
          style={{ maskType: "luminance" }}
        >
          <ellipse cx="870" cy="305" rx="365" ry="305" fill="url(#heroBrainMaskGradient)" />
        </mask>
        <g id="heroNeuronGlyph">
          <path
            className="heroNeuronDendrites"
            d="M0 -2 C-1 -7 -7 -7 -10 -13 M2 -1 C7 -5 9 -11 15 -14 M3 2 C8 4 11 9 17 10 M-2 2 C-7 5 -9 10 -15 14 M0 3 C0 8 4 12 2 18 M-2 -1 C-7 -2 -11 -5 -16 -3"
          />
          <circle className="heroNeuronSoma" r="3.6" />
        </g>
      </defs>
      <image
        className="heroBrainBreathingLayer"
        href={homeImages.hero.fallback}
        width="1672"
        height="941"
        preserveAspectRatio="xMidYMid slice"
        mask="url(#heroBrainMask)"
      />
      {neuronFirings.map(({ x, y, scale, delay, tone, rotation }) => (
        <g
          className={`heroNeuronFire heroNeuronFire${tone === "gold" ? "Gold" : "Blue"}`}
          key={`${x}-${y}`}
          transform={`translate(${x} ${y}) rotate(${rotation}) scale(${scale})`}
        >
          <g opacity="0.1">
            <use href="#heroNeuronGlyph" />
            <animateTransform
              attributeName="transform"
              begin={`${delay}s`}
              dur="2.6s"
              keyTimes="0;0.055;0.14;0.28;1"
              repeatCount="indefinite"
              type="scale"
              values="0.55;1.8;1.05;0.8;0.55"
            />
            <animate
              attributeName="opacity"
              begin={`${delay}s`}
              dur="2.6s"
              keyTimes="0;0.055;0.14;0.28;1"
              repeatCount="indefinite"
              values="0.08;1;0.64;0.2;0.08"
            />
          </g>
        </g>
      ))}
    </svg>
    <SiteHeader />
    <div className="heroContent shell">
      <div className="eyebrow">EXPLORE • QUESTION • SHAPE</div>
      <h1>
        <strong>Where Human Cognition,</strong>
        <br />
        <span>Technology,</span>
        <br />
        <strong>and Society Meet</strong>
      </h1>
      <p>
        An interdisciplinary research community exploring how neuroscience,
        AI and society intersect so we can shape technology that advances
        human potential.
      </p>
      <div className="buttonRow">
        <a className="button primaryButton" href="#research">Explore research</a>
        <a className="button secondaryButton" href="/join">Join the network</a>
      </div>
      <div className="heroTopics">
        <span>✧ <b>Neuro Rights</b></span>
        <span>⌁ <b>AI + Biosensing</b></span>
        <span>◉ <b>Digital Psychology</b></span>
      </div>
    </div>
  </section>
);
