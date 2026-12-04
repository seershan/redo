import { Component, input } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { Invoice } from '../../models/invoice.model';

@Component({
  selector: 'app-invoice-preview',
  imports: [CurrencyPipe, DatePipe],
  templateUrl: './invoice-preview.html',
  styleUrl: './invoice-preview.css',
})
export class InvoicePreview {
  readonly invoice = input.required<Invoice>();
  readonly subtotal = input.required<number>();
  readonly taxAmount = input.required<number>();
  readonly grandTotal = input.required<number>();
}