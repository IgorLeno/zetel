type PdfJs = typeof import('pdfjs-dist');

let pdfjsPromise: Promise<PdfJs> | null = null;

/**
 * Carrega o pdf.js só no cliente (D1). O worker roda num Web Worker empacotado
 * pelo Next a partir do próprio pacote — nenhum script externo.
 */
export function loadPdfJs(): Promise<PdfJs> {
  if (!pdfjsPromise) {
    pdfjsPromise = import('pdfjs-dist').then((pdfjs) => {
      if (!pdfjs.GlobalWorkerOptions.workerPort) {
        pdfjs.GlobalWorkerOptions.workerPort = new Worker(
          new URL('../components/pdf-worker.ts', import.meta.url),
          { type: 'module' },
        );
      }
      return pdfjs;
    });
  }
  return pdfjsPromise;
}
