import { Link } from "react-router-dom";
import { ArrowRight, CheckCircle2, Globe2, Play, ShieldCheck, Sparkles, TestTube2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/components/auth";

export default function LandingPage() {
  const { user } = useAuth();
  return (
    <div className="min-h-screen bg-[#f7f4ee] text-[#302a25]">
      <header className="mx-auto flex max-w-7xl items-center justify-between px-6 py-6">
        <Link to="/" className="font-display text-2xl font-bold">
          FlowCheck<span className="text-[#a18e78]">.</span>
        </Link>
        <nav className="hidden items-center gap-7 text-sm text-[#706458] md:flex">
          <a href="#features" className="hover:text-[#302a25]">
            Capabilities
          </a>
          <a href="#how" className="hover:text-[#302a25]">
            How it works
          </a>
          <Link to="/login" className="hover:text-[#302a25]">
            Sign in
          </Link>
        </nav>
        <Button asChild variant={user ? "default" : "outline"}>
          <Link to={user ? "/app" : "/register"}>
            {user ? "Open dashboard" : "Get started"}
            <ArrowRight className="h-4 w-4" />
          </Link>
        </Button>
      </header>
      <main>
        <section className="mx-auto grid max-w-7xl items-center gap-12 px-6 pb-24 pt-16 lg:grid-cols-[1.1fr_.9fr] lg:pt-24">
          <div className="fade-in">
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-[#ded4c7] bg-[#fffdf9] px-3 py-1 text-xs font-medium text-[#806f5e]">
              <Sparkles className="h-3.5 w-3.5" />
              Website quality, from the visitor’s perspective
            </div>
            <h1 className="font-display max-w-3xl text-5xl font-semibold leading-[1.05] sm:text-6xl lg:text-7xl">
              Know when your website stops working.
              <br />
              <span className="text-[#9a8168]">Before your customers do.</span>
            </h1>
            <p className="mt-7 max-w-xl text-lg leading-8 text-[#706458]">
              FlowCheck combines HTTP monitoring, real browser journeys, visual recording, and actionable
              reports in one independent workspace.
            </p>
            <div className="mt-9 flex flex-wrap gap-3">
              <Button asChild size="lg">
                <Link to={user ? "/app" : "/register"}>
                  Start monitoring
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <a href="#features">
                  <Play className="h-4 w-4" />
                  Explore capabilities
                </a>
              </Button>
            </div>
            <p className="mt-5 text-xs text-[#948577]">Self-hosted · Apache-2.0 · Your infrastructure</p>
          </div>
          <div className="relative mx-auto w-full max-w-md">
            <div className="absolute -inset-5 rounded-[2rem] bg-[#e9dfd2] opacity-60 blur-2xl" />
            <div className="surface relative overflow-hidden rounded-3xl p-5 soft-shadow">
              <div className="flex items-center justify-between border-b border-[#eee7dd] pb-4">
                <div>
                  <p className="text-xs uppercase tracking-[0.18em] text-[#9a8b7c]">Website monitoring</p>
                  <h2 className="mt-1 font-display text-xl font-semibold">Your storefront</h2>
                </div>
                <span className="rounded-full bg-[#edf5ed] px-3 py-1 text-xs font-medium text-[#35633d]">
                  Capabilities
                </span>
              </div>
              <div className="mt-5 space-y-3">
                {[
                  ["Homepage", "HTTP availability checks"],
                  ["Checkout journey", "Real browser evidence"],
                  ["SSL certificate", "Certificate monitoring"],
                  ["Internal links", "Broken-link detection"],
                ].map(([name, detail], index) => (
                  <div
                    key={name}
                    className="flex items-center gap-3 rounded-xl border border-[#eee7dd] bg-[#faf7f1] p-3"
                  >
                    <div
                      className={`flex h-8 w-8 items-center justify-center rounded-lg ${index === 1 ? "bg-[#eee8de]" : "bg-[#edf5ed]"}`}
                    >
                      {index === 1 ? (
                        <TestTube2 className="h-4 w-4 text-[#806f5e]" />
                      ) : (
                        <CheckCircle2 className="h-4 w-4 text-[#35633d]" />
                      )}
                    </div>
                    <div>
                      <p className="text-sm font-medium">{name}</p>
                      <p className="mt-0.5 text-xs text-[#8a7c6e]">{detail}</p>
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-5 rounded-xl bg-[#302a25] p-4 text-[#fffdf9]">
                <p className="text-xs text-[#d8cec0]">A clear next step</p>
                <p className="mt-1 text-sm">Run a browser journey before your next release.</p>
              </div>
            </div>
          </div>
        </section>
        <section id="features" className="border-y border-[#e5ded3] bg-[#fffdf9] px-6 py-20">
          <div className="mx-auto max-w-7xl">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#9a8168]">
                One execution engine
              </p>
              <h2 className="mt-3 font-display text-4xl font-semibold">
                From a failed request to a clear answer.
              </h2>
              <p className="mt-4 leading-7 text-[#706458]">
                Technical teams get traces and locators. Business teams get plain-language condition reports.
                Both use the same persisted execution history.
              </p>
            </div>
            <div className="mt-12 grid gap-5 md:grid-cols-3">
              {[
                {
                  icon: Globe2,
                  title: "Monitor what visitors receive",
                  text: "HTTP status, timing, redirects, SSL validity, bounded link crawls, and measured on-page SEO signals.",
                },
                {
                  icon: TestTube2,
                  title: "Replay real browser journeys",
                  text: "Playwright navigation, accessible locators, assertions, screenshots, logs, and traces in isolated workers.",
                },
                {
                  icon: ShieldCheck,
                  title: "Act without guessing",
                  text: "Scheduled checks, email and signed webhooks, historical reports, and controlled share links.",
                },
              ].map(({ icon: Icon, title, text }) => (
                <div key={title} className="rounded-2xl border border-[#e5ded3] bg-[#faf7f1] p-6">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#eee8de]">
                    <Icon className="h-5 w-5 text-[#806f5e]" />
                  </div>
                  <h3 className="mt-5 font-display text-xl font-semibold">{title}</h3>
                  <p className="mt-3 text-sm leading-6 text-[#706458]">{text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
        <section id="how" className="mx-auto max-w-7xl px-6 py-20">
          <div className="grid gap-8 md:grid-cols-3">
            {[
              ["01", "Add a website", "Choose a production or explicitly approved test target."],
              [
                "02",
                "Run checks or record a journey",
                "Use ready-made checks or create an accessible browser test visually.",
              ],
              [
                "03",
                "Review evidence and get alerts",
                "See actual results, failure evidence, trends, and delivery history.",
              ],
            ].map(([number, title, text]) => (
              <div key={number} className="border-t border-[#cfc2b2] pt-5">
                <span className="text-xs font-semibold text-[#9a8168]">{number}</span>
                <h3 className="mt-3 font-display text-2xl font-semibold">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-[#706458]">{text}</p>
              </div>
            ))}
          </div>
          <div className="mt-16 rounded-3xl bg-[#302a25] px-8 py-12 text-center text-[#fffdf9]">
            <h2 className="font-display text-4xl font-semibold">Make your next outage a test result.</h2>
            <p className="mx-auto mt-4 max-w-xl text-[#d8cec0]">
              Bring your own infrastructure. FlowCheck is independently usable and open source.
            </p>
            <Button asChild size="lg" variant="secondary" className="mt-7">
              <Link to={user ? "/app" : "/register"}>
                Open FlowCheck
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </div>
        </section>
      </main>
      <footer className="border-t border-[#e5ded3] px-6 py-8">
        <div className="mx-auto flex max-w-7xl flex-col justify-between gap-3 text-xs text-[#8a7c6e] sm:flex-row">
          <span>FlowCheck · Created by Sceneio Studio</span>
          <span>Know when your website stops working. Before your customers do.</span>
        </div>
      </footer>
    </div>
  );
}
