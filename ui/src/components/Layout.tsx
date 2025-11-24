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
      if (headerRef.current) {
        const h = headerRef.current.offsetHeight;
        document.documentElement.style.setProperty("--header-height", `${h}px`);
      }
      if (footerRef.current) {
        const f = footerRef.current.offsetHeight;
        document.documentElement.style.setProperty("--footer-height", `${f}px`);
      }
    };

    updateHeights();

    const headerObserver = new ResizeObserver(updateHeights);
    const footerObserver = new ResizeObserver(updateHeights);

    if (headerRef.current) headerObserver.observe(headerRef.current);
    if (footerRef.current) footerObserver.observe(footerRef.current);

    return () => {
      headerObserver.disconnect();
      footerObserver.disconnect();
    };
  }, []);

  return (
    <div className="min-h-screen w-full flex flex-col overflow-hidden">

      {/* HEADER */}
      <div ref={headerRef}>
        <Header />
      </div>

      {/* MAIN AREA */}
      <div className="flex-1 overflow-hidden">
        <main className="h-full overflow-hidden">
          {children}
        </main>
      </div>

      {/* FOOTER */}
        <footer className="w-full py-6 text-center text-white
    bg-[linear-gradient(135deg,#FF6B9D_0%,#E73C7E_50%,#C471ED_75%,#A855F7_100%)]">
            © 2025 MindState AI — All rights reserved
        </footer>
    </div>
  );
}
