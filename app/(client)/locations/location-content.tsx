import "server-only";
import Link from "next/link";
import { getAllProjects, getPublishedSeoPages, getPublishedServices } from "@/queries";
import { getLocationMarket } from "@/constants/locations";
import { getLiveLocations, locationLanguages } from "@/lib/locations/read";
import type { LocationContent } from "@/lib/locations/schema";
import { StructuredData } from "@/lib/seo/StructuredData";
import { breadcrumbJsonLd, localBusinessJsonLd, webPageJsonLd } from "@/lib/seo/jsonLd";
import { buildPageMetadata } from "@/lib/seo/metadata";
import { SITE_NAME } from "@/lib/seo/site";
import { locationAlternateLanguages } from "@/lib/seo/locationAlternates";
import { LocationBody } from "./[country]/_components/LocationBody";
import { LocationHero } from "./[country]/_components/LocationHero";
import { ArticleBody } from "@/app/(client)/blog/[slug]/ArticleBody";
import { VisualSection, sectionClass } from "@/components/locations/VisualSection";

export async function getPublicLocation(path: string) {
  return (await getLiveLocations()).find((page) => page.path === path);
}

export async function getLocationMetadata(path: string) {
  const pages = await getLiveLocations();
  const page = pages.find((item) => item.path === path);
  if (!page) return {};
  const metadata = buildPageMetadata({
    title: page.content.metaTitle,
    description: page.content.metaDescription,
    path: `/locations/${path}`,
    image: page.content.ogImage,
  });
  const isRegionalAlternate = Object.values(locationAlternateLanguages).some((url) => url.endsWith(`/locations/${path}`));
  return !isRegionalAlternate ? metadata : {
    ...metadata,
    alternates: { ...metadata.alternates, languages: locationLanguages(pages) },
  };
}

export async function LocationContentView({ path, content, preview = false }: {
  path: string;
  content: LocationContent;
  preview?: boolean;
}) {
  const [country, city] = path.split("/");
  const url = `/locations/${path}`;
  const [[servicesResult, projectsResult, seoResult], locations] = await Promise.all([
    Promise.allSettled([getPublishedServices(), getAllProjects(), getPublishedSeoPages()]),
    getLiveLocations(),
  ]);
  const parent = city ? locations.find((page) => page.path === country) : undefined;
  const cities = city ? [] : locations.filter((page) => page.path.startsWith(`${country}/`));
  const locationPaths = new Set(locations.map((page) => `/locations/${page.path}`));
  const market = {
    ...content,
    slug: country,
    crossMarketLinks: content.crossMarketLinks?.filter(({ href }) =>
      !href.startsWith("/locations/") || locationPaths.has(href)),
  };
  const studio = path === "uganda" ? getLocationMarket("uganda") : null;
  const services = servicesResult.status === "fulfilled" ? servicesResult.value : [];
  const bodyProps = {
    services: services.filter((service) => content.serviceFocus.includes(service.id)),
    projects: projectsResult.status === "fulfilled" ? projectsResult.value : [],
    seoPages: seoResult.status === "fulfilled" && !city ? seoResult.value.filter((page) => page.countryCode?.toUpperCase() === content.countryCode) : [],
    servicesUnavailable: servicesResult.status === "rejected",
    projectsUnavailable: projectsResult.status === "rejected",
  };
  const story = (body = content.body) => body?.length ? <section className="location-section" aria-label="About this location"><div className="location-container location-rich-content"><ArticleBody blocks={body} richParagraphs /></div></section> : null;
  const cityLinks = <section className="location-section" aria-label="Cities we serve"><div className="location-container"><h2>Cities we serve</h2><ul>{cities.map((page) => <li key={page.path}><Link className="location-text-link" href={`/locations/${page.path}`}>{page.content.countryName}</Link></li>)}</ul></div></section>;
  return (
    <>
      {!preview && <>
        <StructuredData data={webPageJsonLd({ name: content.metaTitle, description: content.metaDescription, path: url })} />
        <StructuredData data={breadcrumbJsonLd([
          { name: "Home", href: "/" },
          { name: "Locations", href: "/locations" },
          ...(parent ? [{ name: parent.content.countryName, href: `/locations/${parent.path}` }] : []),
          { name: content.countryName, href: url },
        ])} />
        {studio && <StructuredData data={localBusinessJsonLd({
          name: SITE_NAME,
          description: content.metaDescription,
          path: url,
          schemaType: studio.schemaType,
          areaServed: studio.areaServed,
          addressLocality: studio.addressLocality,
          addressCountry: studio.addressCountry,
        })} />}
      </>}
      <div data-location-section={preview ? "hero" : undefined}>
        <LocationHero layout={content.heroLayout} market={market} parent={parent && { name: parent.content.countryName, href: `/locations/${parent.path}` }} />
      </div>
      {content.sections ? content.sections.filter((section) => !section.hidden).map((section) => (
        <div key={section.id} data-location-section={preview ? section.id : undefined} id={"section-" + section.id}>
          {section.type === "existing" ? <div className={sectionClass(section)}>
            {section.source === "story" ? story(section.content?.body ?? content.body) : section.source === "cities" ? (cities.length > 0 ? cityLinks : null) :
              <LocationBody {...bodyProps} services={services.filter((service) => (section.content?.serviceFocus ?? content.serviceFocus).includes(service.id))} market={{ ...market, ...section.content }} section={section.source} idPrefix={section.id + "-"} />}
          </div> : <VisualSection section={section} />}
        </div>
      )) : <>
      {content.body?.length ? (
        <section className="location-section" aria-label="About this location">
          <div className="location-container location-rich-content"><ArticleBody blocks={content.body} richParagraphs /></div>
        </section>
      ) : null}
      {cities.length > 0 && (
        <section className="location-section" aria-labelledby="location-cities">
          <div className="location-container">
            <h2 id="location-cities">Cities we serve</h2>
            <ul>{cities.map((page) => (
              <li key={page.path}><Link className="location-text-link" href={`/locations/${page.path}`}>{page.content.countryName}</Link></li>
            ))}</ul>
          </div>
        </section>
      )}
      <LocationBody
        market={market}
        {...bodyProps}
      />
      </>}
    </>
  );
}
