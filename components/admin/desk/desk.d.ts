export type DeskHandle = { dirty: () => boolean; submitting: () => boolean; dispose: () => void };
export function mountDesk(root: HTMLElement, platform: object): DeskHandle;
