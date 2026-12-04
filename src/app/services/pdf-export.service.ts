import { Injectable } from '@angular/core';
import * as html2canvasNs from 'html2canvas';
import { jsPDF } from 'jspdf';

@Injectable({
  providedIn: 'root',
})
export class PdfExportService {
  async exportElementToPdf(element: HTMLElement, filename: string): Promise<void> {
    element.classList.add('pdf-capturing');

    try {
      const html2canvas =
        (html2canvasNs as unknown as { default?: typeof html2canvasNs }).default ?? html2canvasNs;

      const canvas = await (html2canvas as unknown as (
        el: HTMLElement,
        opts: Record<string, unknown>
      ) => Promise<HTMLCanvasElement>)(element, {
        scale: 2,
        useCORS: true,
        backgroundColor: '#ffffff',
        logging: false,
      });

      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4',
      });

      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      const margin = 10;
      const contentWidth = pageWidth - margin * 2;
      const contentHeight = (canvas.height * contentWidth) / canvas.width;

      let heightLeft = contentHeight;
      let position = margin;

      pdf.addImage(imgData, 'PNG', margin, position, contentWidth, contentHeight, undefined, 'FAST');
      heightLeft -= pageHeight - margin * 2;

      while (heightLeft > 0) {
        position = heightLeft - contentHeight + margin;
        pdf.addPage();
        pdf.addImage(imgData, 'PNG', margin, position, contentWidth, contentHeight, undefined, 'FAST');
        heightLeft -= pageHeight - margin * 2;
      }

      pdf.save(`${filename}.pdf`);
    } finally {
      element.classList.remove('pdf-capturing');
    }
  }
}