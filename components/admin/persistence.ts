import type { AdminUploadProvenance, ContentData, MediaType, PortfolioCase } from "@/lib/types";

export type UploadedMedia = { type: MediaType; src: string; provenance: AdminUploadProvenance; note?: string };

export type AdminPersistence = {
  saveCase: (item: PortfolioCase, isEdit: boolean) => Promise<void>;
  deleteCase: (item: PortfolioCase) => Promise<void>;
  saveOrder: (order: string[], type: "branding" | "photography") => Promise<void>;
  upload: (file: File, caseId: string) => Promise<UploadedMedia>;
};
