"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import type { MouseEventHandler } from "react";
import "./landing.css";
import { SampleDashboard } from "./sample-dashboard";

const paths = {
  arrow: "M4 12h16m-6-6 6 6-6 6",
  play: "M6 4l13 8-13 8z",
  check: "M21 12a9 9 0 1 1-5-8M8 11l4 4 10-11",
  book: "M12 6Q8 3 2 5v15q6-2 10 1 4-3 10-1V5q-6-2-10 1v15",
  spark: "M10 3Q10 12 2 13Q10 14 10 22Q11 14 19 13Q11 12 10 3ZM19 2v6M16 5h6",
};

function Icon({ name }: { name: keyof typeof paths }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"
    strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]} /></svg>;
}

const proposal = [
  { title: "Review the onboarding flow", type: "Task" },
  { title: "Invite beta testers", type: "Task" },
  { title: "Orion beta launch", type: "Milestone" },
];

function ExamplePlan() {
  const [selection, setSelection] = useState([true, true, true]);
  const [created, setCreated] = useState(false);
  const selected = selection.filter(Boolean).length;

  return <div className="phq-plan">
    <div className="phq-bubble">Plan a four-week beta launch for Orion, our new mobile app.</div>
    <div className="phq-panel">
      <div className="phq-line phq-violet">
        <Icon name="spark" /><b>Orion Mobile</b><small className="phq-end">{created ? "Example project" : "Draft plan"}</small>
      </div>
      <fieldset className="phq-plan-items" disabled={created}>
        <legend className="phq-sr">Choose records for the sample project</legend>
        {proposal.map((item, index) => (
          <label className="phq-line phq-item phq-option" key={item.title}>
            <input type="checkbox" checked={selection[index]}
              onChange={(event) => setSelection(selection.map((value, at) => at === index ? event.target.checked : value))} />
            <Icon name="check" /><span>{item.title}</span><small className="phq-end">{item.type}</small>
          </label>
        ))}
      </fieldset>
      <div className="phq-row phq-plan-actions">
        <small role="status">{created ? `Example created with ${selected} ${selected === 1 ? "record" : "records"}` : `${selected} selected`}</small>
        {created ? <button className="phq-btn" type="button" onClick={() => { setSelection([true, true, true]); setCreated(false); }}>
          Reset example
        </button> : <button className="phq-btn phq-primary" type="button" disabled={!selected} onClick={() => setCreated(true)}>
          Create example project <Icon name="arrow" />
        </button>}
      </div>
    </div>
  </div>;
}

const features = [
  { icon: "check", title: "Plan the day", text: "See what’s due, what’s blocked, and which deadline comes next." },
  { icon: "book", title: "Keep decisions close", text: "Save research and the reasoning behind each choice alongside the work." },
  { icon: "spark", title: "Ask your project", text: "Get a briefing from project records and turn suggestions into tasks you approve." },
] as const;

export function ProjectLanding({ signInHref, startHref, onAuthStart, signInFailed, connectionError, githubHref }: {
  signInHref?: string;
  startHref: string;
  onAuthStart?: MouseEventHandler<HTMLAnchorElement>;
  signInFailed?: boolean;
  connectionError?: boolean;
  githubHref?: string;
}) {
  const landing = useRef<HTMLElement>(null);
  const startLabel = githubHref ? "Try live demo" : "Get started";
  const secondaryLabel = githubHref ? "View on GitHub" : "Sign in";

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !window.IntersectionObserver) return;
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.animate(
          [{ opacity: 0.75, transform: "translateY(12px)" }, { opacity: 1, transform: "none" }],
          { duration: 380, easing: "ease-out" },
        );
        observer.unobserve(entry.target);
      }
    }, { threshold: 0.12 });
    landing.current?.querySelectorAll("[data-reveal]").forEach((item) => observer.observe(item));
    return () => observer.disconnect();
  }, []);

  return <main className="phqDesign" ref={landing} id="top">
    <div className="phq-land">
      <div className="phq-wrap">
        <a className="phq-skip" href="#intro">Skip to content</a>
        <nav aria-label="Main navigation">
          <a href="#top"><Image className="phq-logo" src="/hq/logo-on-dark.svg" alt="Project HQ" width={143} height={27} priority /></a>
          <div className="phq-line phq-hide">
            <a href="#product">Product</a><a href="#how">How it works</a><a href="#features">Features</a>
          </div>
          <div className="phq-line">
            <a href={githubHref ?? signInHref} onClick={onAuthStart}>{secondaryLabel}</a>
            <a className="phq-btn phq-hide" href={startHref} onClick={onAuthStart}>{startLabel}</a>
          </div>
        </nav>
        <section className="phq-hero" aria-labelledby="intro">
          {(connectionError || signInFailed) && <p role="alert" className="phq-signin-error">{connectionError
            ? "Sign-in service is unavailable. Please try again when it reconnects."
            : "Sign-in could not be completed. Please try again."}</p>}
          <h1 className="phq-big" id="intro" tabIndex={-1}>Turn ideas into<br /><span>working projects.</span></h1>
          <p>Describe your idea. Copilot drafts the tasks and milestones. You decide what goes on the board.</p>
          {githubHref && <p className="phq-muted">Interactive portfolio demo with sample projects and simulated Copilot.</p>}
          <div className="phq-hero-actions">
            <a className="phq-btn phq-primary" href={startHref} onClick={onAuthStart}>{startLabel} <Icon name="arrow" /></a>
            <a className="phq-btn" href="#product"><Icon name="play" /> Preview dashboard</a>
          </div>
        </section>
        <figure className="phq-show" id="product" tabIndex={-1} role="img"
          aria-label="Sample dashboard for Northstar Studio with projects, upcoming milestones and a Copilot briefing">
          <SampleDashboard />
        </figure>
        <section className="phq-story" id="how" aria-labelledby="planning-title" data-reveal>
          <div>
            <div className="phq-label">01 / Project planning</div>
            <h2 id="planning-title">One idea.<br />A plan you control.</h2>
            <p>Start with a sentence. Edit the plan, leave out what you don’t need, and approve the rest.</p>
            <ol className="phq-steps">
              <li>01 &nbsp; Describe your project</li>
              <li><b>02 &nbsp; Review the proposal</b></li>
              <li>03 &nbsp; Create the project</li>
            </ol>
          </div>
          <ExamplePlan />
        </section>
        <section className="phq-features" id="features" aria-labelledby="features-title" data-reveal>
          <div className="phq-label">02 / Inside Project HQ</div>
          <h2 id="features-title">Keep the work and the why together.</h2>
          <div className="phq-tiles">
            {features.map((feature) => (
              <article className="phq-panel" key={feature.title}>
                <Icon name={feature.icon} /><h3>{feature.title}</h3><p>{feature.text}</p>
              </article>
            ))}
          </div>
        </section>
      </div>
      <div className="phq-close">
        <h2>What will you build?</h2>
        <a className="phq-btn phq-primary" href={startHref} onClick={onAuthStart}>{startLabel} <Icon name="arrow" /></a>
      </div>
      <footer className="phq-wrap phq-row phq-foot">
        <a href="#top"><Image className="phq-logo" src="/hq/logo-on-dark.svg" alt="Project HQ" width={143} height={27} /></a>
        <a className="phq-muted" href={githubHref ?? signInHref} onClick={onAuthStart}>{secondaryLabel}</a>
      </footer>
    </div>
  </main>;
}
