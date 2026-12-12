import type { SVGProps } from "react";

export type NavIconName = "home" | "chat" | "code" | "activity" | "model" | "compare" | "image" | "video" | "marketplace" | "sparkle" | "terminal" | "memory" | "settings" | "project" | "search" | "plus" | "document" | "audio" | "microphone" | "microphone-off" | "headset" | "clock" | "stop" | "arrow-right" | "arrow-up-right" | "chevron-left" | "chevron-right" | "refresh" | "close" | "more" | "sidebar";

export function NavIcon({ name, ...props }: { name: NavIconName } & SVGProps<SVGSVGElement>) {
  const common = { fill: "none", stroke: "currentColor", strokeLinecap: "round" as const, strokeLinejoin: "round" as const, strokeWidth: 1.65 };
  let content: React.ReactNode;
  switch (name) {
    case "home": content = <><path {...common} d="m3.5 10 8.5-7 8.5 7" /><path {...common} d="M5.5 9v11h13V9M9.5 20v-6h5v6" /></>; break;
    case "chat": content = <><path {...common} d="M4 4.5h16v10H9l-4.5 4v-4H4z" /><path {...common} d="M8 8.5h8M8 11.5h5" /></> ; break;
    case "code": content = <><path {...common} d="m8 6-5 6 5 6M16 6l5 6-5 6M14 3l-4 18" /></> ; break;
    case "activity": content = <path {...common} d="M3 12h3l2.3-5.5L12 18l2.7-7 1.8 3H21" />; break;
    case "model": content = <><circle {...common} cx="12" cy="12" r="7.5" /><path {...common} d="M12 4.5v15M4.5 12h15" /><circle {...common} cx="12" cy="12" r="2" /></> ; break;
    case "compare": content = <><rect {...common} x="3.5" y="4" width="7" height="16" rx="1.5" /><rect {...common} x="13.5" y="4" width="7" height="16" rx="1.5" /><path {...common} d="M7 8h.01M7 12h.01M17 8h.01M17 12h.01" /></> ; break;
    case "image": content = <><rect {...common} x="3" y="4" width="18" height="16" rx="2" /><circle {...common} cx="8" cy="9" r="1.5" /><path {...common} d="m4 17 5-5 3 3 2-2 6 5" /></> ; break;
    case "video": content = <><rect {...common} x="3" y="5" width="13" height="14" rx="2" /><path {...common} d="m16 10 5-3v10l-5-3z" /></>; break;
    case "marketplace": content = <><path {...common} d="M4 9 5.5 4h13L20 9" /><path {...common} d="M5 9v11h14V9M9 20v-6h6v6" /><path {...common} d="M4 9a2.5 2.5 0 0 0 5 0 2.5 2.5 0 0 0 5 0 2.5 2.5 0 0 0 5 0" /></> ; break;
    case "sparkle": content = <><path {...common} d="m12 3 1.4 5.6L19 10l-5.6 1.4L12 17l-1.4-5.6L5 10l5.6-1.4z" /><path {...common} d="m19 16 .6 2.4L22 19l-2.4.6L19 22l-.6-2.4L16 19l2.4-.6z" /></> ; break;
    case "terminal": content = <><path {...common} d="m4 6 6 6-6 6M13 18h7" /></> ; break;
    case "memory": content = <><ellipse {...common} cx="12" cy="6" rx="7" ry="3" /><path {...common} d="M5 6v6c0 1.7 3.1 3 7 3s7-1.3 7-3V6M5 12v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6" /></> ; break;
    case "settings": content = <><circle {...common} cx="12" cy="12" r="3" /><path {...common} d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-1.7 1.7-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6v.1h-2.4v-.1a1.7 1.7 0 0 0-1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1L8 17l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.6-1H6.7v-2.4h.1a1.7 1.7 0 0 0 1.6-1 1.7 1.7 0 0 0-.3-1.9L8 8.6l1.7-1.7.1.1a1.7 1.7 0 0 0 1.9.3 1.7 1.7 0 0 0 1-1.6v-.1h2.4v.1a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3l.1-.1 1.7 1.7-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.6 1h.1V14h-.1a1.7 1.7 0 0 0-1.6 1Z" /></> ; break;
    case "project": content = <><path {...common} d="M3.5 7.5h6l1.8 2h9.2v9.2a1.8 1.8 0 0 1-1.8 1.8H5.3a1.8 1.8 0 0 1-1.8-1.8z" /><path {...common} d="M3.5 7.5V5.8A1.8 1.8 0 0 1 5.3 4h4l1.8 2h7.6a1.8 1.8 0 0 1 1.8 1.8v1.7" /></> ; break;
    case "search": content = <><circle {...common} cx="10.8" cy="10.8" r="6.8" /><path {...common} d="m16 16 4.5 4.5" /></> ; break;
    case "plus": content = <path {...common} d="M12 5v14M5 12h14" />; break;
    case "document": content = <><path {...common} d="M7 3.8h7l4 4V20a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 6 20V5.3A1.5 1.5 0 0 1 7.5 3.8Z" /><path {...common} d="M14 4v4h4M9 12h6M9 15.5h6" /></>; break;
    case "audio": content = <><path {...common} d="M4 10v4M8 7v10M12 4v16M16 7v10M20 10v4" /></>; break;
    case "clock": content = <><circle {...common} cx="12" cy="12" r="8.5" /><path {...common} d="M12 7v5l3.5 2" /></>; break;
    case "microphone": content = <><rect {...common} x="9" y="3" width="6" height="12" rx="3" /><path {...common} d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3M9 21h6" /></>; break;
    case "microphone-off": content = <><rect {...common} x="9" y="3" width="6" height="12" rx="3" /><path {...common} d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3M9 21h6M4 4l16 16" /></>; break;
    case "headset": content = <><path {...common} d="M4 13v-1a8 8 0 0 1 16 0v1" /><rect {...common} x="3.5" y="12" width="4" height="7" rx="1.6" /><rect {...common} x="16.5" y="12" width="4" height="7" rx="1.6" /><path {...common} d="M20.5 18a4 4 0 0 1-4 3H14" /></>; break;
    case "stop": content = <rect fill="currentColor" x="5" y="5" width="14" height="14" rx="2.5" />; break;
    case "arrow-right": content = <><path {...common} d="M4 12h15" /><path {...common} d="m13 6 6 6-6 6" /></> ; break;
    case "arrow-up-right": content = <><path {...common} d="M5 19 19 5" /><path {...common} d="M8 5h11v11" /></> ; break;
    case "chevron-left": content = <path {...common} d="m16 5-9 7 9 7" />; break;
    case "chevron-right": content = <path {...common} d="m8 5 9 7-9 7" />; break;
    case "refresh": content = <><path {...common} d="M20 11a8 8 0 0 0-14.8-4L3 10" /><path {...common} d="M3 5v5h5" /><path {...common} d="M4 13a8 8 0 0 0 14.8 4L21 14" /><path {...common} d="M21 19v-5h-5" /></>; break;
    case "close": content = <><path {...common} d="m5 5 14 14" /><path {...common} d="m19 5-14 14" /></>; break;
    case "more": content = <><circle fill="currentColor" cx="4.5" cy="12" r="1.65" /><circle fill="currentColor" cx="12" cy="12" r="1.65" /><circle fill="currentColor" cx="19.5" cy="12" r="1.65" /></>; break;
    case "sidebar": content = <><rect {...common} x="3" y="4" width="18" height="16" rx="2" /><path {...common} d="M9 4v16" /></>; break;
  }
  return <svg className="nav-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false" {...props}>{content}</svg>;
}
