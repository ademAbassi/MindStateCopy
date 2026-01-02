import React, { useEffect, useRef } from "react";
import Sidebar from "./Sidebar";
import "./Layout.css";

interface LayoutProps {
  children: React.ReactNode;
}

export default function Layout({ children }: LayoutProps) {
  const footerRef = useRef<HTMLDivElement>(null);
  const hideSidebar = location.pathname === "/workspacesDefault";
  useEffect(() => {
    const updateHeights = () => {
      footerRef.current &&
        document.documentElement.style.setProperty("--footer-height", `${footerRef.current.offsetHeight}px`);
    };

    updateHeights();
    window.addEventListener("resize", updateHeights);
    const ro = new ResizeObserver(updateHeights);
    footerRef.current && ro.observe(footerRef.current);

    return () => {
      ro.disconnect();
      window.removeEventListener("resize", updateHeights);
    };
  }, []);

  return (
    <div className="min-h-screen w-full flex relative bg-[#FCFCFC]">
      {/* Sidebar */}
      {!hideSidebar && <Sidebar />}

      {/* Main Content Area */}
      <div
        className={`flex-1 flex flex-col layout-content-wrapper ${
          hideSidebar ? "no-sidebar" : ""
        }`}
      >
        <main className="flex-1 bg-white relative z-10">{children}</main>
      </div>
    </div>
  );
}