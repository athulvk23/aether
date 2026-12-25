/// <reference types="vite/client" />

declare module '*/lib/scan.js' {
  export function webScanner(): Promise<boolean>
  export function scanCode(opts?: { moduleWaitMs?: number }): Promise<{ value: string; fmt: string } | null>
  export function importCodeFromImage(file: File): Promise<{ value: string; fmt: string } | null>
}

declare module '*/lib/qr.js' {
  export function canRenderFmt(fmt: string): boolean
  export function normalizeFmt(fmt: string): string
  export function renderQrToCanvas(
    canvas: HTMLCanvasElement | null,
    value: string,
    opts?: { on?: string; off?: string }
  ): Promise<number>
}
