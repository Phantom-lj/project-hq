import "./globals.css";
import "./workspace-ui.css";

export const metadata = {
  title: "Project HQ",
  description: "Manage projects, tasks, and team knowledge.",
  icons: { icon: "/hq/favicon.ico" },
};
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
