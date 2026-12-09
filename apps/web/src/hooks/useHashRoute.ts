import { useEffect, useState } from "react";

export type AppTab = "deploys" | "logs" | "env" | "build";

export type Route = { name: "apps" } | { name: "new" } | { name: "app"; slug: string; tab: AppTab };

const TABS: readonly AppTab[] = ["deploys", "logs", "env", "build"];

function parse(hash: string): Route {
  const [first, slug, tab] = hash.replace(/^#\/?/, "").split("/");
  if (first === "new") return { name: "new" };
  if (first === "apps" && slug) {
    return { name: "app", slug: decodeURIComponent(slug), tab: TABS.find((known) => known === tab) ?? "deploys" };
  }
  return { name: "apps" };
}

export function hrefFor(route: Route): string {
  if (route.name === "new") return "#/new";
  if (route.name === "app") return `#/apps/${encodeURIComponent(route.slug)}/${route.tab}`;
  return "#/";
}

export function navigate(route: Route): void {
  window.location.hash = hrefFor(route);
}

export function useHashRoute(): Route {
  const [route, setRoute] = useState(() => parse(window.location.hash));
  useEffect(() => {
    const onChange = () => setRoute(parse(window.location.hash));
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);
  return route;
}
