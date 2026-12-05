import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "নাচোল ২০ লিটার জার পানি",
    short_name: "জার পানি",
    description: "নাচোলে ২০ লিটার জারের খাবার পানি অর্ডার ও ডেলিভারি",
    start_url: "/",
    display: "standalone",
    background_color: "#f0f9ff",
    theme_color: "#0284c7",
    lang: "bn",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }],
  };
}
