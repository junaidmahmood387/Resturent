"use client";

import Image from "next/image";
import { useState } from "react";

import { HeroFire } from "@/components/three/HeroFire";
import { CopperButton } from "@/components/ui/CopperButton";
import { images } from "@/data/images";
import { site } from "@/data/site";
import { formatUsd } from "@/lib/money";

import "./hero.css";

const headline = ["Dinner,", "held", "to", "the", "pace", "of", "the"];

export function Hero() {
  const [live, setLive] = useState(false);

  return (
    <section className="hero" aria-label="Welcome">
      <div className={live ? "hero-media live" : "hero-media"}>
        <Image
          src={images.table}
          alt="A plate being served at a candlelit table"
          fill
          preload
          sizes="100vw"
          quality={75}
          className="hero-photo"
        />
        <HeroFire src={images.table.replace(/w=\d+/, "w=2000")} onReady={() => setLive(true)} />
        <div className="hero-shade" aria-hidden="true" />
      </div>

      <div className="hero-copy">
        <span className="hero-eyebrow">
          <i aria-hidden="true" />
          {site.neighborhood}, {site.city}
        </span>
        <h1>
          {headline.map((w, i) => (
            <span key={i}>
              <span className="hw">
                <span style={{ animationDelay: `${0.2 + i * 0.07}s` }}>{w}</span>
              </span>{" "}
            </span>
          ))}
          <span className="hw">
            <span style={{ animationDelay: `${0.2 + headline.length * 0.07}s` }}>
              <em>fire</em>.
            </span>
          </span>
        </h1>
        <p className="hero-lede">
          Twelve tables on Bedford Street. An open hearth, a short list of bottles, and an evening that is
          not rushed out the door.
        </p>
        <div className="hero-cta">
          <CopperButton href="/reserve">Reserve a table</CopperButton>
          <CopperButton href="/menu" variant="outlined">Read the menu</CopperButton>
        </div>
      </div>

      <div className="hero-facts">
        <dl>
          <div>
            <dt>Open</dt>
            <dd>Tuesday to Sunday, from 5 pm</dd>
          </div>
          <div>
            <dt>Tasting menu</dt>
            <dd>{formatUsd(site.tastingPrice)} · pairing {formatUsd(site.pairingPrice)}</dd>
          </div>
          <div>
            <dt>Find us</dt>
            <dd>
              <a href={site.mapUrl} target="_blank" rel="noopener noreferrer">{site.address[0]}</a>
            </dd>
          </div>
        </dl>
        <a className="hero-scroll" href="#after-hero" aria-label="Scroll to the rest of the page">
          <span />
        </a>
      </div>
      <span id="after-hero" className="hero-anchor" />
    </section>
  );
}
