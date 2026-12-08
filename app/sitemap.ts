import { MetadataRoute } from "next";
import {
  getAllProjects,
  getPublishedBlogs,
  getPublishedSeoServices,
  getPublishedSeoPages,
} from "@/queries";
import { getLiveLocations } from "@/lib/locations/read";
import { pageUrl } from "@/lib/seo/site";

// Regenerate hourly so URLs and DB-driven lastmod values track the database
// instead of freezing at build time.
export const revalidate = 3600;

/**
 * Last-modified dates for pages whose content lives in code. Update a date
 * only when that page's content actually changes, so lastmod stays truthful.
 */
const STATIC_PAGE_LASTMOD: Record<string, string> = {
  "/": "2026-10-20",
  "/locations": "2026-10-20",
  "/work": "2026-10-20",
  "/services": "2026-10-20",
  "/contact": "2026-10-20",
  "/about": "2026-10-20",
  "/start": "2026-10-20",
  "/blog": "2026-10-20",
  "/seo": "2026-10-20",
  "/privacy-policy": "2026-10-20",
};

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // Fail loudly rather than publish a partial sitemap: if any query throws,
  // revalidation keeps serving the last complete sitemap.
  const [serviceRows, projectRows, blogRows, seoPageRows, locationRows] = await Promise.all([
    getPublishedSeoServices(),
    getAllProjects(),
    getPublishedBlogs(),
    getPublishedSeoPages(),
    getLiveLocations(),
  ]);

  const staticUrls = Object.entries(STATIC_PAGE_LASTMOD).map(
    ([path, date]) => ({
      url: pageUrl(path),
      lastModified: date,
    }),
  );

  const serviceUrls = serviceRows
    .filter((service) => service.slug)
    .map((service) => ({
      url: pageUrl(`/services/${service.slug}`),
      lastModified: service.updatedAt,
    }));

  const locationUrls = locationRows.map(({ path, publishedAt }) => ({
    url: pageUrl(`/locations/${path}`),
    lastModified: publishedAt ?? undefined,
  }));

  const seoPageUrls = seoPageRows.map((page) => ({
    url: pageUrl(`/seo/${page.slug}`),
    lastModified: page.updatedAt,
  }));

  const projectUrls = projectRows.map((project) => ({
    url: pageUrl(`/work/${project.slug}`),
    lastModified: project.updatedAt,
  }));

  const blogUrls = blogRows.map((post) => ({
    url: pageUrl(`/blog/${post.slug}`),
    lastModified: post.updatedAt,
  }));

  return [
    ...staticUrls,
    ...serviceUrls,
    ...locationUrls,
    ...seoPageUrls,
    ...projectUrls,
    ...blogUrls,
  ];
}
