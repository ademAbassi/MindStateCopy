import Header from "./Header";
import { ReactNode } from "react";

export default function Layout({ children }: { children: ReactNode }) {

  return (
    <div className="min-h-screen w-full">
      <Header />
      <main>{children}</main>
    </div>
  );
}
