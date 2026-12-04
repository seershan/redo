import { Component } from '@angular/core';
import { InvoiceEditor } from './components/invoice-editor/invoice-editor';

@Component({
  selector: 'app-root',
  imports: [InvoiceEditor],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {}