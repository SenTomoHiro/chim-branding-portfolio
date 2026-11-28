export function getContentOrigin() {
  return (process.env.NEXT_PUBLIC_CONTENT_ORIGIN || "https://raw.githubusercontent.com/SenTomoHiro/chim-branding-portfolio/main").replace(/\/$/, "");
}

export const pdfOrigin = (process.env.NEXT_PUBLIC_PDF_ORIGIN || "https://github.com/SenTomoHiro/chim-branding-portfolio/releases/download/pdf-cache").replace(/\/$/, "");
