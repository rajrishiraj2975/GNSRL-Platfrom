import Link from "next/link";

const pulsePath = "M5 36 H24 C30 36 30 15 36 15 C42 15 47 60 53 60 C59 60 59 36 66 36 H95";

export const CallToActionSection = () => (
  <section className="callToAction" id="join">
    <div className="shell callToActionInner">
      <h2>Bring your question.<br />Build what comes next.</h2>
      <div className="pulse" aria-hidden="true">
        <svg viewBox="0 0 100 72" role="presentation">
          <path className="pulseLine" d={pulsePath} />
          <circle className="pulseRunner" r="3.4">
            <animateMotion
              calcMode="linear"
              dur="4.55s"
              keyPoints="0;1;1"
              keyTimes="0;0.78;1"
              path={pulsePath}
              repeatCount="indefinite"
            />
            <animate
              attributeName="opacity"
              dur="4.55s"
              keyTimes="0;0.78;0.787;1"
              repeatCount="indefinite"
              values="1;1;0;0"
            />
          </circle>
        </svg>
      </div>
      <Link className="button primaryButton" href="/join">Join GNSRL</Link>
      <Link className="button secondaryButton" href="/partnerships">Partner with us</Link>
      <Link className="button secondaryButton" href="/publications">Explore publications</Link>
    </div>
  </section>
);
