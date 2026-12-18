export type AxeMediaAsset = {
  src: string;
  alt: string;
  position?: string;
};

export const axeMedia = {
  excavatorsWide: {
    src: "/media/PXL_20260714_191313681.jpg",
    alt: "Two CAT excavators on an active Axe Build construction site",
    position: "center 52%",
  },
  crewRebar: {
    src: "/media/site/about/crew.webp",
    alt: "Construction crew working around rebar grid and concrete formwork",
    position: "center 18%",
  },
  gradedSite: {
    src: "/media/site/what-we-do/construction-site.webp",
    alt: "Graded construction site with compact equipment at work",
    position: "center 55%",
  },
  excavatorsPortrait: {
    src: "/media/site/home/life-01.webp",
    alt: "Excavators positioned on a dirt construction site",
    position: "center 48%",
  },
  telehandlerEntry: {
    src: "/media/site/careers/page-hero.webp",
    alt: "Axe Build-branded telehandler entering an industrial building",
    position: "center 56%",
  },
  telehandlerDetail: {
    src: "/media/site/shared/telehandler-detail.webp",
    alt: "Axe Build branding on heavy equipment at work",
    position: "center 48%",
  },
  liftsRaised: {
    src: "/media/PXL_20260714_190517710.jpg",
    alt: "Raised scissor lifts inside a large industrial work bay",
    position: "center 36%",
  },
  liftsBay: {
    src: "/media/site/home/life-02.webp",
    alt: "Access equipment lined up inside a long industrial bay",
    position: "center 42%",
  },
  fabricatedBeam: {
    src: "/media/site/what-we-do/structural-beam.webp",
    alt: "Large fabricated steel beam and worker inside the Axe Build shop",
    position: "center 48%",
  },
  shopWide: {
    src: "/media/site/about/fabrication-shop.webp",
    alt: "Wide Axe Build fabrication shop with machinery, steel, and material-handling equipment",
    position: "center 54%",
  },
  plasmaCutting: {
    src: "/media/site/careers/hiring-process.webp",
    alt: "Plasma cutting torch actively cutting a steel plate",
    position: "center 52%",
  },
  steelMachine: {
    src: "/media/site/careers/machine-operation.webp",
    alt: "Large automated steel processing machine inside the Axe Build shop",
    position: "center 46%",
  },
  steelStock: {
    src: "/media/site/home/life-04.webp",
    alt: "Long structural steel members staged for production",
    position: "center 55%",
  },
  weldingEquipment: {
    src: "/media/site/home/life-05.webp",
    alt: "Axe Build welding equipment ready for shop work",
    position: "center 50%",
  },
} satisfies Record<string, AxeMediaAsset>;
