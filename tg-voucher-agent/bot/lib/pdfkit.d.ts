declare module "pdfkit" {
  import { Readable } from "node:stream";

  type TextOptions = {
    align?: "left" | "center" | "right";
    width?: number;
    lineGap?: number;
  };

  class PDFDocument extends Readable {
    constructor(opts?: { size?: string; margin?: number });
    page: { width: number; height: number };
    y: number;
    x: number;
    font(name: string): this;
    fontSize(n: number): this;
    fillColor(c: string): this;
    text(
      s: string,
      x?: number | TextOptions,
      y?: number | TextOptions,
      opts?: TextOptions & { lineBreak?: boolean; link?: string; underline?: boolean },
    ): this;
    widthOfString(s: string): number;
    image(src: string, x?: number, y?: number, opts?: { width?: number; height?: number; fit?: [number, number] }): this;
    registerFont(name: string, path: string): this;
    moveDown(n?: number): this;
    moveTo(x: number, y: number): this;
    lineTo(x: number, y: number): this;
    strokeColor(c: string): this;
    stroke(): this;
    end(): void;
  }

  export default PDFDocument;
}
