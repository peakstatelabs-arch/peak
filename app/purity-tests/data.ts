/** The lab that issued the current reports. */
export const LAB_NAME = "Hyte Research Division";

export interface PurityTest {
  slug: string;
  name: string;
  amount: string;
  title: string;
  /** HPLC purity exactly as printed on the report. */
  purity: string;
  /** Page previews, in order. */
  images: string[];
  /** The whole report as one file, built from the same page images. */
  pdf: string;
}

export const PURITY_TESTS: Record<string, PurityTest> = {
  reta: {
    slug: "reta",
    name: "Retatrutide",
    amount: "20mg",
    title: "Retatrutide 20mg Lab Report",
    purity: "99.86%",
    images: ["/lab-reports/reta-202606RT20-1.png", "/lab-reports/reta-202606RT20-2.png"],
    pdf: "/lab-reports/reta-202606RT20.pdf",
  },
  "cjc-ipa": {
    slug: "cjc-ipa",
    name: "CJC-1295 + Ipamorelin",
    amount: "10mg Blend",
    title: "CJC-1295 + Ipamorelin 10mg Blend Lab Report",
    purity: "99.87%",
    images: ["/lab-reports/cjc-ipa-202605CI10-1.png", "/lab-reports/cjc-ipa-202605CI10-2.png"],
    pdf: "/lab-reports/cjc-ipa-202605CI10.pdf",
  },
  "bpc-tb": {
    slug: "bpc-tb",
    name: "BPC-157 + TB-500",
    amount: "20mg Blend",
    title: "BPC-157 + TB-500 20mg Blend Lab Report",
    purity: "99.74%",
    images: ["/lab-reports/bpc-tb-202610BB20-1.png", "/lab-reports/bpc-tb-202610BB20-2.png"],
    pdf: "/lab-reports/bpc-tb-202610BB20.pdf",
  },
  ghkcu: {
    slug: "ghkcu",
    name: "GHK-Cu",
    amount: "50mg",
    title: "GHK-Cu 50mg Lab Report",
    purity: "99.96%",
    images: ["/lab-reports/ghkcu-RC00018.png"],
    pdf: "/lab-reports/ghkcu-RC00018.pdf",
  },
  kpv: {
    slug: "kpv",
    name: "KPV",
    amount: "10mg",
    title: "KPV 10mg Lab Report",
    purity: "99.64%",
    images: ["/lab-reports/kpv-202608KPV10-1.png", "/lab-reports/kpv-202608KPV10-2.png"],
    pdf: "/lab-reports/kpv-202608KPV10.pdf",
  },
  nad: {
    slug: "nad",
    name: "NAD+",
    amount: "500mg",
    title: "NAD+ 500mg Lab Report",
    purity: "99.13%",
    images: ["/lab-reports/nad-202607NAD500-1.png", "/lab-reports/nad-202607NAD500-2.png"],
    pdf: "/lab-reports/nad-202607NAD500.pdf",
  },
};
