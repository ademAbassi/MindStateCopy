import React, { useEffect, useRef } from "react";
import Header from "./Header";

interface LayoutProps {
  children: React.ReactNode;
}

export default function Layout({ children }: LayoutProps) {
  const headerRef = useRef<HTMLDivElement>(null);
  const footerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const updateHeights = () => {
      headerRef.current &&
        document.documentElement.style.setProperty("--header-height", `${headerRef.current.offsetHeight}px`);
      footerRef.current &&
        document.documentElement.style.setProperty("--footer-height", `${footerRef.current.offsetHeight}px`);
    };

    updateHeights();
    window.addEventListener("resize", updateHeights);
    const ro = new ResizeObserver(updateHeights);
    headerRef.current && ro.observe(headerRef.current);
    footerRef.current && ro.observe(footerRef.current);

    return () => {
      ro.disconnect();
      window.removeEventListener("resize", updateHeights);
    };
  }, []);

  return (
    <div className="min-h-screen w-full flex flex-col relative bg-white">
      {/* Header */}
      <div ref={headerRef} className="flex-shrink-0 relative z-50">
        <Header />
      </div>

      {/* Main Content - flex-1 with min-h to fill remaining space */}
      <main className="flex-1 bg-white relative z-10">{children}</main>

      {/* Footer - positioned relative to stay in document flow */}
      <footer ref={footerRef} className="relative isolate py-8 overflow-hidden flex-shrink-0 z-40">
        {/* Background + glassmorphism */}
        <div className="absolute inset-0 bg-gradient-to-r from-purple-900/20 via-pink-900/20 to-purple-900/20 backdrop-blur-2xl" />
        <div className="absolute inset-0 bg-black/50" />
        
        {/* Subtle light line at top */}
        <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-purple-400 to-transparent" />

        <div className="relative max-w-7xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-6 text-sm">

          {/* Copyright */}
          <div className="text-center sm:text-left">
            <p className="font-semibold text-white">
              © 2025 <span className="text-purple-300">MindState AI</span> — All rights reserved
            </p>
          </div>

          {/* Links */}
          <div className="flex flex-col sm:flex-row items-center gap-6 sm:gap-8">
            {/* Website */}
            <a
              href="https://www.mindstate.tech"
              target="_blank"
              rel="noopener noreferrer"
              className="text-gray-300 hover:text-white transition-colors duration-300 flex items-center gap-2"
            >
              <span className="sr-only">Site Web</span>
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9c1.657 0 3-4.03 3-9s-1.343-9-3-9m0 18c-1.657 0-3-4.03-3-9s1.343-9 3-9m-9 9a9 9 0 019-9" />
              </svg>
              www.mindstate.tech
            </a>

            {/* Email */}
            <a
              href="mailto:support@mindstate.tech"
              className="text-gray-300 hover:text-white transition-colors duration-300 flex items-center gap-2"
            >
              <span className="sr-only">Email</span>
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
              </svg>
              support@mindstate.tech
            </a>

            {/* LinkedIn */}
            <a
              href="https://www.linkedin.com/company/mindstate-ai"
              target="_blank"
              rel="noopener noreferrer"
              className="text-gray-300 hover:text-white transition-colors duration-300 flex items-center gap-2"
            >
              <span className="sr-only">LinkedIn</span>
              <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
                <path d="M19 0h-14c-2.761 0-5 2.239-5 5v14c0 2.761 2.239 5 5 5h14c2.762 0 5-2.239 5-5v-14c0-2.761-2.238-5-5-5zm-11 19h-3v-11h3v11zm-1.5-12.268c-.966 0-1.75-.79-1.75-1.764s.784-1.764 1.75-1.764 1.75.79 1.75 1.764-.783 1.764-1.75 1.764zm13.5 12.268h-3v-5.604c0-3.368-4-3.113-4 0v5.604h-3v-11h3v1.765c1.396-2.586 7-2.777 7 2.476v6.759z"/>
              </svg>
              LinkedIn
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}