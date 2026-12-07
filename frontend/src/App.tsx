import { useCallback, useEffect, useState } from "react";
import { Dashboard } from "./pages/Dashboard";
import { LandingPage } from "./pages/LandingPage";

export function App() {
  const [pathname, setPathname] = useState<string>(() => window.location.pathname || "/");

  useEffect(() => {
    const onPopState = () => {
      setPathname(window.location.pathname || "/");
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const navigate = useCallback((path: string) => {
    if (window.location.pathname !== path) {
      window.history.pushState({}, "", path);
      setPathname(path);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }, []);

  if (pathname.startsWith("/app")) {
    return <Dashboard onNavigate={navigate} />;
  }
  return <LandingPage onNavigate={navigate} />;
}

export default App;
