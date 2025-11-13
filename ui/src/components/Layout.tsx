import Header from "./Header";

export default function Layout({ children }) {
  return (
    <div className="min-h-screen w-full">
      <Header />
      <main>{children}</main>
    </div>
  );
}
