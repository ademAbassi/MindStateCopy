import React, {useEffect, useRef} from "react";
import Sidebar from "./Sidebar";
import "./Layout.css";

interface LayoutProps {
    children: React.ReactNode;
}

export default function Layout({children}: LayoutProps) {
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
        <div className="min-h-screen w-full flex flex-row bg-[#FCFCFC] relative">  {/* ← always flex-row */}
            {/* Sidebar */}
            {!hideSidebar && <Sidebar/>}

            {/* Main Content */}
            <div className={`flex-1 flex flex-col layout-content-wrapper min-w-0 ${hideSidebar ? "no-sidebar" : ""}`}>
                <main className="flex-1 relative z-10 overflow-x-hidden p-2">{children}</main>
            </div>
        </div>
    );
}