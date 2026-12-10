import type { MetadataRoute } from "next";
import { SITE_URL } from "@/server/site";

export default function sitemap(): MetadataRoute.Sitemap {
  return ["", "/shop", "/store/sign-in", "/deals/store", "/privacy", "/terms"].map((p) => ({
    url: `${SITE_URL}${p}`,
  }));
}
