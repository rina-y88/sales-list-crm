"use client";

interface Props {
  companyName: string;
  address?: string | null;
  size?: "sm" | "md";
}

interface SearchLink {
  label: string;
  title: string;
  href: string;
  color: string;
}

export function QuickSearchButtons({ companyName, address, size = "md" }: Props) {
  const q = encodeURIComponent(companyName);
  const mapQ = encodeURIComponent(address ? `${companyName} ${address}` : companyName);

  const links: SearchLink[] = [
    {
      label: "GBP",
      title: "Google ビジネスプロフィールを検索",
      href: `https://www.google.com/maps/search/${mapQ}`,
      color: "bg-green-600 hover:bg-green-700 text-white",
    },
    {
      label: "Google",
      title: "Google で会社名を検索",
      href: `https://www.google.com/search?q=${q}`,
      color: "bg-blue-600 hover:bg-blue-700 text-white",
    },
    {
      label: "地図",
      title: "Google マップで住所を検索",
      href: `https://www.google.com/maps/search/${mapQ}`,
      color: "bg-orange-500 hover:bg-orange-600 text-white",
    },
  ];

  const base =
    size === "sm"
      ? "inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-medium transition-colors"
      : "inline-flex items-center px-2.5 py-1 rounded text-xs font-medium transition-colors";

  return (
    <div className="flex items-center gap-1.5 flex-wrap">
      {links.map((link) => (
        <a
          key={link.label}
          href={link.href}
          target="_blank"
          rel="noopener noreferrer"
          title={link.title}
          className={`${base} ${link.color}`}
        >
          {link.label}
        </a>
      ))}
    </div>
  );
}
