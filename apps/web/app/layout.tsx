import "./globals.css";
export const metadata = { title: "Project HQ", description: "Project operating system" };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
