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
