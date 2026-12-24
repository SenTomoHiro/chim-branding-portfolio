import type { ContentData } from "../../../lib/types";
export type Connected = { platform: object; content: ContentData; login: string; canPublish: boolean };
export function connectDesk(
  auth: string,
  options: {
    asset: (s: string) => string;
    media: (s: string) => string;
    reload: () => void;
    edit?: string;
    newCase?: boolean;
  },
): Promise<Connected>;
