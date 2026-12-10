import type { MetadataRoute } from "next";
import { SITE_URL } from "@/server/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/store/"] },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
