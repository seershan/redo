import { FormArray, FormControl, FormGroup } from '@angular/forms';

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  picture: string;
}

export interface CompanyDetails {
  name: string;
  email: string;
  address: string;
  taxId: string;
  logo: string;
}

export interface LineItem {
  description: string;
  quantity: number;
  unitPrice: number;
}

export interface Invoice {
  company: CompanyDetails;
  invoiceNumber: string;
  clientName: string;
  clientEmail: string;
  issueDate: string;
  dueDate: string;
  taxRate: number;
  items: LineItem[];
}

export interface SavedInvoice extends Invoice {
  id: string;
  updatedAt: string;
  subtotal: number;
  taxAmount: number;
  grandTotal: number;
}

export type CompanyFormGroup = FormGroup<{
  name: FormControl<string>;
  email: FormControl<string>;
  address: FormControl<string>;
  taxId: FormControl<string>;
  logo: FormControl<string>;
}>;

export type LineItemFormGroup = FormGroup<{
  description: FormControl<string>;
  quantity: FormControl<number>;
  unitPrice: FormControl<number>;
}>;

export type InvoiceFormGroup = FormGroup<{
  company: CompanyFormGroup;
  invoiceNumber: FormControl<string>;
  clientName: FormControl<string>;
  clientEmail: FormControl<string>;
  issueDate: FormControl<string>;
  dueDate: FormControl<string>;
  taxRate: FormControl<number>;
  items: FormArray<LineItemFormGroup>;
}>;