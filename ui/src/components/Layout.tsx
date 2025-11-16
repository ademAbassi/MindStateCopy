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
      <footer
        ref={footerRef}
        className="w-full text-center py-4 bg-[color:var(--white)] text-[color:var(--black-soft)] border-t border-[color:var(--orange)] font-medium"
      >
        <span className="text-sm">© MindState AI — From Strategy to State of Mind</span>
      </footer>
    </div>
  );
}
