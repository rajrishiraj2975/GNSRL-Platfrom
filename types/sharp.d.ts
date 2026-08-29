declare module "sharp" {
  type SharpResult = {
    data: Buffer;
    info: { width: number; height: number };
  };
  type SharpPipeline = {
    rotate(): SharpPipeline;
    flatten(options: { background: string }): SharpPipeline;
    resize(options: Record<string, unknown>): SharpPipeline;
    png(options: Record<string, unknown>): SharpPipeline;
    toBuffer(options: { resolveWithObject: true }): Promise<SharpResult>;
  };
  const sharp: (input: Buffer, options?: Record<string, unknown>) => SharpPipeline;
  export default sharp;
}
