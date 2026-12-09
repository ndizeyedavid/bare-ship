interface Tab {
  label: string;
  href: string;
  active: boolean;
}

export function Tabs({ tabs }: { tabs: Tab[] }) {
  return (
    <nav className="tabs">
      {tabs.map((tab) => (
        <a key={tab.href} href={tab.href} className={tab.active ? "tab active" : "tab"} aria-current={tab.active ? "page" : undefined}>
          {tab.label}
        </a>
      ))}
    </nav>
  );
}
