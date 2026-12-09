import { Shell } from "./components/layout/Shell.tsx";
import { useHashRoute } from "./hooks/useHashRoute.ts";
import { useSession } from "./hooks/useSession.ts";
import { AppPage } from "./pages/AppPage.tsx";
import { AppsPage } from "./pages/AppsPage.tsx";
import { LoginPage } from "./pages/LoginPage.tsx";
import { NewAppPage } from "./pages/NewAppPage.tsx";

export function App() {
  const session = useSession();
  const route = useHashRoute();

  if (session.state === "checking") return null;
  if (session.state === "out") return <LoginPage />;

  return (
    <Shell onLogOut={session.leave}>
      {route.name === "apps" ? <AppsPage /> : null}
      {route.name === "new" ? <NewAppPage /> : null}
      {route.name === "app" ? <AppPage key={route.slug} slug={route.slug} tab={route.tab} /> : null}
    </Shell>
  );
}
