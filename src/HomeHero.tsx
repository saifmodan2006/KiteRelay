import type { ReactNode } from "react";
import { MapPin, ShieldCheck } from "lucide-react";
import illustration from "./uttarayan.webp";
import mobile from "./uttarayan-mobile.webp";
import { useText } from "./translate";

export function HomeHero({
  children,
  description,
  notice,
}: {
  children: ReactNode;
  description: string;
  notice: string;
}) {
  const tx = useText();
  return (
    <section className="hero">
      <div className="wrap">
        <div className="intro">
          <small>
            <MapPin />
            {tx(" Ahmedabad, Gujarat ")}
            <span />
            {tx(" Uttarayan ")}
          </small>
          <h1>
            {tx("A lifeline for ")}
            <br />
            <em>{tx("injured birds.")}</em>
          </h1>
          <p>{description}</p>
          <div className="actions">{children}</div>
          <div className="notice">
            <ShieldCheck />
            {notice}
          </div>
        </div>
        <picture style={{ display: "contents" }}>
          <source media="(max-width: 820px)" srcSet={mobile} />
          <img
            src={illustration}
            fetchPriority="high"
            width="1536"
            height="1024"
            alt={tx(
              "A black kite soars above Ahmedabad rooftops and paper kites at sunset",
            )}
          />
        </picture>
      </div>
    </section>
  );
}
