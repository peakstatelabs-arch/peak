// Link-preview image (iMessage, social) for the sale pages.
export const SALE_SHARE_IMAGE = {
  url: "/og/cyber-monday.png",
  width: 1200,
  height: 630,
  alt: "Cyber Monday — up to 60% off stacks at Peak State Labs",
};

export function saleShareMeta(title: string, description?: string) {
  return {
    openGraph: { title, description, images: [SALE_SHARE_IMAGE], siteName: "Peak State Labs", type: "website" as const },
    twitter: { card: "summary_large_image" as const, title, description, images: [SALE_SHARE_IMAGE.url] },
  };
}

type PageMeta = { title: string; description?: string };

/**
 * Page metadata that follows the site phase: the Cyber Monday titles and
 * link-preview image during the sale, plain everyday titles after it.
 * Use as `export const generateMetadata = phaseMetadata(sale, everyday)`.
 */
export function phaseMetadata(sale: PageMeta & { noindex?: boolean }, everyday: PageMeta) {
  return async () => {
    const { getSalePhase } = await import("./salePhaseServer");
    if ((await getSalePhase()) === "new") {
      return {
        title: everyday.title,
        description: everyday.description,
        openGraph: { title: everyday.title, description: everyday.description, siteName: "Peak State Labs", type: "website" as const },
      };
    }
    return {
      title: sale.title,
      description: sale.description,
      ...(sale.noindex ? { robots: { index: false } } : {}),
      ...saleShareMeta(sale.title, sale.description),
    };
  };
}
