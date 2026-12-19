import Image from "next/image";
import type { ReactNode } from "react";
import "./onboarding.css";

export function OnboardingFrame({ title, description, children }: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return <main className="hq-onboarding">
    <aside className="hq-onboarding-art">
      <Image src="/hq/logo-on-dark.svg" width={176} height={33} alt="Project HQ" priority />
      <div>
        <p className="hq-onboarding-art-title">Great ideas start here.</p>
        <p className="hq-onboarding-art-note">Give your projects, decisions and next steps one place to live.</p>
      </div>
    </aside>
    <section className="hq-onboarding-main" aria-labelledby="hq-onboarding-title">
      <h1 id="hq-onboarding-title">{title}</h1>
      <p className="hq-onboarding-description">{description}</p>
      {children}
    </section>
  </main>;
}
